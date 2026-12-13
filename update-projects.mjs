// Update projects.js to add all 181 kits as testing projects
import {readFileSync, writeFileSync} from 'node:fs';
import {join} from 'node:path';

const gameLibPath = join(process.cwd());
const websitePath = join(process.cwd(), '..', 'website');

// Read toolkits.json to get all games with repositories
const toolkitsData = JSON.parse(readFileSync(join(gameLibPath, 'toolkits.json'), 'utf8'));
const gamesWithRepos = toolkitsData.games.filter(g => g.repository);

console.log(`Found ${gamesWithRepos.length} games with repositories`);

// Read current projects.js
const projectsJsPath = join(websitePath, 'concepts', 'projects.js');
const projectsContent = readFileSync(projectsJsPath, 'utf8');

// Find the end of the base array (line with just "];")
const lines = projectsContent.split('\n');
let baseEndLine = -1;
for (let i = 12; i < lines.length; i++) {
  if (lines[i].trim() === '];') {
    baseEndLine = i;
    break;
  }
}

if (baseEndLine === -1) {
  console.error('Could not find end of base array');
  process.exit(1);
}

console.log(`Found base array end at line ${baseEndLine + 1}`);

// Generate new project entries
const newProjects = gamesWithRepos.map(game => {
  const [owner, repoName] = game.repository.split('/');
  const id = game.id;
  
  // Create a slug for the project ID from repo name
  const projectSlug = repoName
    .replace(/-toolkit$/, '')
    .replace(/[^a-z0-9-]/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
  
  // Escape single quotes in game name
  const gameName = game.game.replace(/'/g, "\\'");
  
  return `  {
    id: '${projectSlug}',
    name: '${gameName} · Co-op prototype',
    testingId: '${id}',
    repository: '${game.repository}',
    branch: 'main',
    summary: 'In Development. ${gameName} co-op kit needs playtesting and improvements. Set up your agent to start contributing.',
    tasks: [
      'Test the kit with a friend and report what works.',
      'Improve the setup instructions in README.md.',
      'Add synthetic tests for edge cases.',
      'Report issues you find during playtesting.'
    ],
    notes: [
      'This is an open community project. No formal release yet.',
      'Bring your own game files. Use a compatible emulator or port.',
      'Check docs/RESEARCH.md for the research provenance.'
    ]
  }`;
}).join(',\n');

// Insert new projects before the closing ];
const newLines = [
  ...lines.slice(0, baseEndLine),
  ...newProjects.split('\n'),
  ...lines.slice(baseEndLine)
];

const updatedContent = newLines.join('\n');

// Write updated projects.js
writeFileSync(projectsJsPath, updatedContent);

console.log(`Updated ${projectsJsPath} with ${gamesWithRepos.length} new project entries`);
console.log(`Total projects in base array: ${gamesWithRepos.length + 5}`);