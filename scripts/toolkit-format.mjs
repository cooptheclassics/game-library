// SPDX-License-Identifier: 0BSD
// Public data contract shared by the library workflow, website, MCP and launcher.
export const fields = ['id','platform','game','original_mode','target_size','evidence','first_playable','repository'];
export const evidenceTypes = ['4+ documented','Code or tools','Design lead','MP groundwork'];

export async function gameId(platform, game) {
  const input = new TextEncoder().encode(platform + '\0' + game);
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256',input));
  return 'CTC-' + Array.from(digest.slice(0,6), byte => byte.toString(16).padStart(2,'0')).join('');
}

function slug(text) {
  return text.normalize('NFKD').toLowerCase().replace(/\p{M}/gu,'').replace(/['’]/g,'')
    .replace(/[^a-z0-9]+/g,'-').replace(/^-+|-+$/g,'');
}

export function toolkitName({platform,game,id}) {
  const title = slug(game), system = slug(platform);
  const name = title + '-' + system + '-toolkit';
  if (name.length <= 100 && title && system) return name;
  return (title || 'game').slice(0,40).replace(/-$/,'') + '-' + (system || 'system').slice(0,26).replace(/-$/,'') +
    '-' + id.slice(4) + '-toolkit';
}

export function repositoryLink(game) {
  return 'https://github.com/' + (game.repository || 'new?name=' + toolkitName(game));
}

function publicText(text,limit) {
  return typeof text === 'string' && text.length > 0 && text.length <= limit && text === text.trim() &&
    !/^[=+@-]|[\p{C}\p{Zl}\p{Zp}<>\x60]|(?:https?:|www\.|:\/\/)|\b(?:FUN|sub)_[0-9a-f]{6,}|(?:\b(?:0x)?[0-9a-f]{2}[\s,]+){10}|(?:github_pat_|gh[pousr]_|-----BEGIN |data:|\b(?:password|api[_-]?key|token)\s*[:=])|[a-z0-9+/]{64}/iu.test(text);
}

export async function validateGame(game) {
  if (!game || typeof game !== 'object' || Array.isArray(game) || Object.keys(game).length !== fields.length ||
      fields.some(key => !Object.hasOwn(game,key))) throw Error('Use only the eight public profile fields.');
  for (const [key,limit] of Object.entries({platform:40,game:100,original_mode:100,first_playable:240})) {
    if (!publicText(game[key],limit)) throw Error('Use plain public text for ' + key + ' (up to ' + limit + ' characters).');
  }
  const target = game.target_size;
  if (typeof target !== 'string' || !/^[2-8](?:–[3-8])?$/.test(target) ||
      (target.length > 1 && target[0] >= target[2])) throw Error('Enter a target from 2 to 8 or an increasing range.');
  if (!evidenceTypes.includes(game.evidence)) throw Error('Unknown evidence type.');
  if (game.id !== await gameId(game.platform,game.game)) throw Error('Profile ID must match the platform and game.');
  if (game.repository !== null) {
    const [owner,name,...parts] = typeof game.repository === 'string' ? game.repository.split('/') : [];
    if (!owner || !/^[a-z0-9](?:[a-z0-9-]{0,37}[a-z0-9])?$/i.test(owner) || owner.includes('--') ||
        parts.length) throw Error('Use your GitHub username for the repository.');
    if (!name || !/^[a-z0-9](?:[a-z0-9-]{0,98}[a-z0-9])?$/i.test(name) || name.includes('--') ||
        !name.endsWith('-toolkit')) throw Error('Repository name must be a valid slug ending in -toolkit.');
  }
}

export async function validateCatalog(data) {
  if (!data || data.schema !== 1 || Object.keys(data).length !== 2 || !Array.isArray(data.games) ||
      !data.games.length || data.games.length > 5000) throw Error('Unsupported toolkit catalog.');
  await Promise.all(data.games.map(validateGame));
  const ids = new Set(), names = new Set();
  for (const game of data.games) {
    const name = toolkitName(game);
    if (ids.has(game.id) || names.has(name)) throw Error('Duplicate profile ID or toolkit name.');
    ids.add(game.id);
    names.add(name);
  }
  return data;
}
