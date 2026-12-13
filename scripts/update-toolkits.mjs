import { execFileSync } from 'node:child_process';
import { lstat, readFile, readdir, writeFile } from 'node:fs/promises';
import { fields, validateCatalog, validateGame } from './toolkit-format.mjs';

const submission = /^submissions\/(CTC-[a-f0-9]{12})(-repo)?\.json$/;
const docs = /^(?:README|CONTRIBUTING|community\/[\w-]+|docs\/(?:[\w-]+\/)*[\w-]+)\.md$/;
const utf8 = new TextDecoder('utf-8', { fatal: true });
const listingLimit = 4096;

function parse(bytes) {
  if (bytes.length > listingLimit) throw Error('Limit each submission to 4 KiB.');
  try {
    const text = utf8.decode(bytes);
    // A flat JSON profile has exactly eight colons outside of strings. Reject hidden
    // duplicate properties before JSON.parse can silently replace their values.
    const tokens = text.match(/"(?:[^"\\]|\\.)*"|:/g) ?? [];
    if (tokens.filter(t => t === ':').length !== fields.length) throw Error();
    return JSON.parse(text);
  } catch {
    throw Error('Use one UTF-8 JSON object with the eight profile fields, once each.');
  }
}

export async function combine(current, merged, candidate) {
  await validateCatalog(current);
  const games = new Map(current.games.map(game => [game.id, game]));
  async function apply([path, bytes], replay) {
    const match = submission.exec(path);
    if (!match) throw Error('Use submissions/<id>.json or submissions/<id>-repo.json.');
    const game = parse(bytes);
    await validateGame(game);
    if (game.id !== match[1]) throw Error('Filename must match the profile ID.');
    const previous = games.get(game.id);
    const sameProfile = previous && fields.every(k => k === 'repository' || previous[k] === game[k]);
    if (match[2]) {
      if (!sameProfile || !game.repository) throw Error('Link an existing profile and change only its repository.');
      if (previous.repository) {
        if (replay && previous.repository === game.repository) return;
        throw Error('The profile already has a repository.');
      }
    } else {
      if (game.evidence !== 'Design lead') throw Error('New submissions must start as Design lead.');
      if (previous) {
        // A later association can already be present in the published index.
        if (replay && sameProfile && (game.repository === previous.repository ||
            (game.repository === null && merged.has('submissions/' + game.id + '-repo.json')))) return;
        throw Error('This game already exists. Link a missing repository with a separate -repo.json file.');
      }
    }
    games.set(game.id, Object.fromEntries(fields.map(key => [key, game[key]])));
  }

  // Apply originals first, independently of filesystem order and back-to-back merges.
  const paths = [...merged.keys()].sort();
  for (const links of [false, true]) {
    for (const path of paths) {
      if (path.endsWith('-repo.json') === links) await apply([path, merged.get(path)], true);
    }
  }
  if (candidate) {
    if (merged.has(candidate[0])) throw Error('Submission files are append-only.');
    await apply(candidate, false);
  }
  return validateCatalog({ schema: 1, games: [...games.values()] });
}

function git(args, limit) {
  try {
    return execFileSync('git', ['--no-replace-objects', '--no-lazy-fetch', '-c', 'core.fsmonitor=false', ...args],
      { stdio: 'pipe', maxBuffer: limit, timeout: 30000, windowsHide: true });
  } catch {
    throw Error('Git comparison failed. Check the commit, merge base and file sizes.');
  }
}

// Only the trusted base is checked out. The PR is inspected as data by object ID.
export function readProposal(head) {
  if (!/^[a-f0-9]{40}$/.test(head)) throw Error('Expected a full GitHub commit SHA.');
  const raw = git(['diff', '--raw', '--no-abbrev', '--no-color', '--no-relative', '--ignore-submodules=none',
    '--no-renames', '--no-ext-diff', '--no-textconv', '-z', 'HEAD...' + head, '--'], 256 * 1024);
  const records = utf8.decode(raw).split('\0').slice(0, -1);
  if (!records.length || records.length > 100) throw Error('Submit one profile or up to 50 documentation files.');
  for (let i = 0; i < records.length; i += 2) {
    const [, mode, , hash, status] = records[i].split(' ');
    const path = records[i + 1];
    if (docs.test(path)) {
      if (status === 'D') continue;
      if (mode !== '100644') throw Error('Use regular Markdown files.');
      const text = utf8.decode(git(['cat-file', 'blob', hash], 128 * 1024));
      if (/[\x00-\x08\x0b-\x0c\x0e-\x1f]|^version https:\/\/git-lfs\.github\.com/im.test(text)) {
        throw Error('Keep binary data and LFS pointers out of documentation.');
      }
      continue;
    }
    if (records.length !== 2 || status !== 'A' || mode !== '100644' || !submission.test(path)) {
      throw Error('Add exactly one submission. Send Markdown separately. Index, signed catalog and workflow edits are reserved for maintainers.');
    }
    return [path, git(['cat-file', 'blob', hash], listingLimit)];
  }
}

async function regular(path, limit) {
  const file = await lstat(path);
  if (!file.isFile() || file.size > limit) throw Error('Expected a small regular data file.');
  return readFile(path);
}

async function main(command, head, ...rest) {
  if (rest.length || !['check-pr', 'publish'].includes(command) || (command === 'publish' && head)) {
    throw Error('Usage: node scripts/update-toolkits.mjs check-pr <head-sha> | publish');
  }
  const proposal = command === 'check-pr' ? readProposal(head) : undefined;
  const current = JSON.parse(utf8.decode(await regular('toolkits.json', 16 * 1024 * 1024)));
  const merged = new Map();
  const dir = await lstat('submissions').catch(error => {
    if (error.code !== 'ENOENT') throw error;
  });
  if (dir) {
    if (!dir.isDirectory()) throw Error('Expected a submissions directory.');
    const files = await readdir('submissions');
    if (files.length > 10000) throw Error('Too many submissions.');
    for (const name of files) {
      const path = 'submissions/' + name;
      if (!submission.test(path)) throw Error('Unexpected file in submissions.');
      merged.set(path, await regular(path, listingLimit));
    }
  }
  const result = await combine(current, merged, proposal);
  if (command === 'publish' && JSON.stringify(result.games) !== JSON.stringify(current.games)) {
    await writeFile('toolkits.json', JSON.stringify(result, null, 2) + '\n');
  }
  console.log('Validated ' + result.games.length + ' profiles. Review provenance and repository ownership separately.');
}

if (import.meta.main) {
  try { await main(...process.argv.slice(2)); }
  catch (error) {
    console.error(error instanceof SyntaxError ? 'Invalid catalog JSON.' : error.message);
    process.exitCode = 1;
  }
}
