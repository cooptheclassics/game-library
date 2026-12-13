// Create GitHub releases and ZIP assets for all 181 kits
import {readFileSync, writeFileSync, mkdirSync, existsSync, rmSync} from 'node:fs';
import {join} from 'node:path';
import {execFileSync} from 'node:child_process';

const gameLibPath = join(process.cwd(), '..');
const kitsPath = gameLibPath;

// Read toolkits.json to get all games with repositories
const toolkitsData = JSON.parse(readFileSync(join(kitsPath, 'toolkits.json'), 'utf8'));
const gamesWithRepos = toolkitsData.games.filter(g => g.repository);

console.log(`Found ${gamesWithRepos.length} games with repositories`);

// Read current library.json
const libraryData = JSON.parse(readFileSync(join(kitsPath, 'library.json'), 'utf8'));
console.log(`Current library.json has ${libraryData.games.length} games, revision ${libraryData.revision}`);

// For each game, create a release
const newGames = [];

for (const game of gamesWithRepos) {
  const [owner, repoName] = game.repository.split('/');
  console.log(`\nProcessing: ${game.game} (${game.platform})`);
  console.log(`  Repository: ${game.repository}`);
  
  // Check if release already exists
  try {
    const releaseInfo = execFileSync('gh', [
      'release', 'view', 'v0.1.0',
      '--repo', game.repository,
      '--json', 'tagName,assets'
    ], {encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe']});
    
    const release = JSON.parse(releaseInfo);
    console.log(`  Release v0.1.0 already exists`);
    
    // Check if we have the ZIP asset
    const zipAsset = release.assets.find(a => a.name.endsWith('.zip'));
    if (!zipAsset) {
      console.log(`  Warning: No ZIP asset found in release`);
      continue;
    }
    
    console.log(`  ZIP asset: ${zipAsset.name} (${zipAsset.size} bytes)`);
    
    // Add to library.json
    newGames.push({
      id: game.id,
      title: game.game,
      system: game.platform,
      players: [2, 3, 4], // Default, should be customized per game
      edition: 'USA', // Should be customized per game
      mode: game.evidence, // Should be customized per game
      requirements: 'Bring your own game files. Use a compatible emulator or port.',
      repository: repoName,
      tag: 'v0.1.0',
      private: false,
      kits: {
        'windows-x86_64': {
          asset: zipAsset.name,
          sha256: zipAsset.digest.replace('sha256:', ''),
          folder: zipAsset.name.replace('.zip', ''),
          entry: 'Start Co-op.cmd'
        }
      }
    });
    
  } catch (error) {
    console.log(`  No release found, need to create one`);
    // TODO: Create release
  }
}

console.log(`\n\nSummary:`);
console.log(`  Games with releases: ${newGames.length}`);
console.log(`  Games needing releases: ${gamesWithRepos.length - newGames.length}`);

// Write updated library.json
if (newGames.length > 0) {
  const updatedLibrary = {
    schema: 1,
    revision: libraryData.revision + 1,
    games: [...libraryData.games, ...newGames]
  };
  
  writeFileSync(join(kitsPath, 'library.next.json'), JSON.stringify(updatedLibrary, null, 2) + '\n');
  console.log(`\nWrote library.next.json with ${updatedLibrary.games.length} games`);
  console.log(`Review and run: node ../website/launcher/release.mjs catalog library.next.json`);
}