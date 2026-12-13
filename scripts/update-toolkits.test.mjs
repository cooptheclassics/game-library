import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdir, mkdtempDisposable, readFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { gameId, toolkitName, validateCatalog } from './toolkit-format.mjs';
import { combine } from './update-toolkits.mjs';

async function profile(game) {
  const platform = 'Example platform';
  return {
    id: await gameId(platform, game), platform, game, original_mode: 'One player',
    target_size: '4–8', evidence: 'Design lead', first_playable: 'Share an invented test room.', repository: null
  };
}
const seed = { ...await profile('Lantern Vale'), evidence: 'MP groundwork' };
const base = { schema: 1, games: [seed] };
const design = await profile('Thistle Meadow');
const attach = game => ({ ...game, repository: 'example-user/' + toolkitName(game) });
const entry = (game, link = false) => ['submissions/' + game.id + (link ? '-repo' : '') + '.json', Buffer.from(JSON.stringify(game))];
const listing = entry(design);
const association = entry(attach(design), true);

test('the shipped index meets the public profile contract', async () => {
  await validateCatalog(JSON.parse(await readFile(new URL('../toolkits.json', import.meta.url), 'utf8')));
});

test('replays both kinds in either order, preserving seeds and existing links', async () => {
  assert.equal(toolkitName(design), 'thistle-meadow-example-platform-toolkit');
  const merged = new Map([association, entry(attach(seed), true), listing]);
  const result = await combine(base, merged);
  assert.deepEqual(result.games, [attach(seed), attach(design)]);
  assert.deepEqual(await combine(result, merged), result);
  assert.deepEqual(await combine(base, new Map([...merged].reverse())), result);
  assert.deepEqual((await combine(base, new Map([listing]), association)).games[1], attach(design));
  assert.deepEqual((await combine(base, new Map(), entry(attach(design)))).games[1], attach(design));
  assert.deepEqual(base.games, [seed]);
});

test('rejects mismatches, collisions, replacement links, unsafe data and duplicate fields', async () => {
  const invalid = [
    entry({ ...design, extra: 'private' }), entry({ ...design, platform: 'Wrong platform' }),
    entry({ ...design, target_size: '7–2' }), entry({ ...design, evidence: 'Code or tools' }),
    entry({ ...design, repository: 'owner/unrelated-repo' }), entry({ ...design, repository: 'https://example.org' }),
    entry({ ...design, first_playable: 'FUN_12345678()' }), entry({ ...design, original_mode: '00 '.repeat(16).trim() }),
    entry({ ...design, first_playable: 'password=example' }), entry(await profile('Lantern-Vale')),
    entry(attach(design), true), entry({ ...attach(seed), target_size: '3' }, true), entry(seed, true),
    ['submissions/' + seed.id + '.json', listing[1]], ['submissions/../a.json', listing[1]],
    [listing[0], Buffer.alloc(4097)], [listing[0], Buffer.from([0xff])],
    [listing[0], Buffer.from('{"game":"hidden",' + listing[1].toString().slice(1))]
  ];
  for (const candidate of invalid) await assert.rejects(combine(base, new Map(), candidate));
  await assert.rejects(combine(base, new Map([listing]), listing), /append-only/);
  await assert.rejects(combine({ schema: 1, games: [attach(seed)] }, new Map(),
    entry({ ...attach(seed), repository: 'other/' + toolkitName(seed) }, true)), /already/);
});

test('trusted base inspects Git objects only, then publishes just the generated index', async () => {
  await using temp = await mkdtempDisposable(join(tmpdir(), 'classics-toolkit-pr-'));
  const cwd = temp.path;
  const env = Object.fromEntries(Object.entries(process.env).filter(([key]) => !/^GIT_/i.test(key)));
  env.GIT_CONFIG_NOSYSTEM = '1';
  env.GIT_CONFIG_GLOBAL = join(cwd, 'no-config');
  const options = { cwd, env, stdio: 'pipe', encoding: 'utf8' };
  const git = (...args) => execFileSync('git', args, options).trim();
  const cli = fileURLToPath(new URL('./update-toolkits.mjs', import.meta.url));
  function run(status, ...args) {
    const result = spawnSync(process.execPath, [cli, ...args], options);
    assert.equal(result.status, status, result.stderr || result.stdout);
    return result.stderr;
  }
  git('init', '--quiet');
  git('config', 'user.name', 'Tester');
  git('config', 'user.email', 'test@example.invalid');
  const index = join(cwd, 'toolkits.json');
  await writeFile(index, JSON.stringify(base));
  for (const path of ['library.json', 'library.json.sig']) await writeFile(join(cwd, path), 'fixture\n');
  git('add', '.');
  git('commit', '-qm', 'Synthetic seed');
  function commit(entries) {
    git('read-tree', 'HEAD');
    for (const [path, input, mode = '100644'] of entries) {
      const hash = execFileSync('git', ['hash-object', '-w', '--stdin'], { ...options, input }).trim();
      git('update-index', '--add', '--cacheinfo', [mode, hash, path].join(','));
    }
    return git('commit-tree', git('write-tree'), '-p', 'HEAD', '-m', 'Proposal');
  }
  run(0, 'check-pr', commit([listing]));
  run(0, 'check-pr', commit([['README.md', 'Documentation'], ['community/thistle-meadow.md', 'Original notes']]));
  for (const entries of [
    [listing, association], [listing, ['README.md', 'Extra']], [['toolkits.json', '{}']],
    [['library.json', '{}']], [['library.json.sig', 'changed']], [['scripts/x.mjs', 'throw Error()']],
    [[listing[0], listing[1], '120000']], [[listing[0], listing[1], '100755']]
  ]) run(1, 'check-pr', commit(entries));
  assert.deepEqual(JSON.parse(await readFile(index, 'utf8')), base);
  await mkdir(join(cwd, 'submissions'));
  for (const [path, bytes] of [association, listing]) await writeFile(join(cwd, path), bytes);
  run(0, 'publish');
  const first = await readFile(index, 'utf8');
  assert.deepEqual(JSON.parse(first).games, [seed, attach(design)]);
  run(0, 'publish');
  assert.equal(await readFile(index, 'utf8'), first);
  for (const path of ['library.json', 'library.json.sig']) assert.equal(await readFile(join(cwd, path), 'utf8'), 'fixture\n');
});
