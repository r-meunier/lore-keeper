import { isAbsolute, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

/**
 * @typedef {{ id: string, label: string, folder: string, layout: 'all' | 'folder-note',
 *   groupBy: 'subfolder' | null, infobox: string[] }} Collection
 * @typedef {{ siteName: string, tagline: string, theme: 'gothic' | 'parchment', root: string, vaultPath: string,
 *   publish: { requireFlag: boolean, flag: string, excludeFolders: string[] },
 *   spoilers: { levels: string[], buildUpTo: number | null },
 *   linkKeys: string[], collections: Collection[],
 *   output: { content: string, media: string, data: string, mediaBase: string } }} CodexConfig
 */

export class ConfigError extends Error {}

export const THEMES = ['gothic', 'parchment'];

const fail = (msg) => {
  throw new ConfigError(`codex.config: ${msg}`);
};

const posix = (p) => p.replace(/\\/g, '/').replace(/^\.?\/+|\/+$/g, '');

/**
 * Turns a spoiler value (number, "2", or a level name) into a 1-based level, or null.
 * @param {unknown} value
 * @param {string[]} levels
 */
export function parseSpoilerLevel(value, levels = []) {
  if (value === null || value === undefined || value === '') return null;
  if (typeof value === 'number') return Number.isInteger(value) && value > 0 ? value : null;
  const text = String(value).trim();
  if (/^\d+$/.test(text)) return Number(text) || null;
  const index = levels.findIndex((l) => l.toLowerCase() === text.toLowerCase());
  return index === -1 ? null : index + 1;
}

/**
 * Validates a raw config object and fills in defaults.
 * @param {any} raw
 * @param {string} root project root that relative paths resolve against
 * @param {NodeJS.ProcessEnv} env
 * @returns {CodexConfig}
 */
export function normalizeConfig(raw, root, env = process.env) {
  if (!raw || typeof raw !== 'object') fail('must export a config object as default');

  const vault = env.VAULT_PATH || raw.vaultPath;
  if (!vault || typeof vault !== 'string') fail('`vaultPath` is required (or set VAULT_PATH)');
  const at = (p) => (isAbsolute(p) ? p : resolve(root, p));

  const publish = raw.publish ?? {};
  const excludeFolders = publish.excludeFolders ?? [];
  if (!Array.isArray(excludeFolders)) fail('`publish.excludeFolders` must be an array');

  const levels = raw.spoilers?.levels ?? [];
  if (!Array.isArray(levels) || levels.some((l) => typeof l !== 'string')) fail('`spoilers.levels` must be an array of names');
  const rawBuildUpTo = raw.spoilers?.buildUpTo ?? null;
  const buildUpTo = parseSpoilerLevel(rawBuildUpTo, levels);
  if (rawBuildUpTo !== null && buildUpTo === null) fail(`\`spoilers.buildUpTo\` "${rawBuildUpTo}" is not a number or one of the levels`);

  if (!Array.isArray(raw.collections) || raw.collections.length === 0) fail('`collections` needs at least one entry');
  const seen = new Set();
  const collections = raw.collections.map((c, i) => {
    const where = `collections[${i}]`;
    if (!c || typeof c !== 'object') fail(`${where} must be an object`);
    if (typeof c.id !== 'string' || !/^[a-z0-9][a-z0-9-]*$/.test(c.id)) fail(`${where}.id must be lowercase letters, digits and dashes`);
    if (seen.has(c.id)) fail(`duplicate collection id "${c.id}"`);
    seen.add(c.id);
    if (typeof c.folder !== 'string' || !posix(c.folder)) fail(`${where}.folder is required`);
    const layout = c.layout ?? 'all';
    if (!['all', 'folder-note'].includes(layout)) fail(`${where}.layout must be "all" or "folder-note"`);
    const groupBy = c.groupBy ?? null;
    if (![null, 'subfolder'].includes(groupBy)) fail(`${where}.groupBy must be "subfolder" or omitted`);
    return {
      id: c.id,
      label: c.label ?? c.id,
      folder: posix(c.folder),
      layout,
      groupBy,
      infobox: Array.isArray(c.infobox) ? c.infobox : [],
    };
  });

  const theme = raw.theme ?? 'gothic';
  if (!THEMES.includes(theme)) fail(`\`theme\` must be one of: ${THEMES.join(', ')}`);

  const output = raw.output ?? {};
  return {
    siteName: raw.siteName ?? 'Codex',
    tagline: raw.tagline ?? '',
    theme,
    root,
    vaultPath: at(vault),
    publish: {
      requireFlag: Boolean(publish.requireFlag),
      flag: publish.flag ?? 'publish',
      excludeFolders: excludeFolders.map(posix).filter(Boolean),
    },
    spoilers: { levels, buildUpTo },
    linkKeys: raw.linkKeys ?? ['title', 'name', 'aliases'],
    collections,
    output: {
      content: at(output.content ?? 'src/content'),
      media: at(output.media ?? 'public/media'),
      data: at(output.data ?? 'src/data'),
      mediaBase: '/' + posix(output.mediaBase ?? 'media'),
    },
  };
}

/** Imports `codex.config.mjs` from the project root and normalizes it. */
export async function loadConfig(root, file = 'codex.config.mjs') {
  let mod;
  try {
    mod = await import(pathToFileURL(resolve(root, file)).href);
  } catch (err) {
    throw new ConfigError(`Could not load ${file}: ${err.message}`);
  }
  return normalizeConfig(mod.default, root);
}
