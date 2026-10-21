import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { parseSpoilerLevel } from './config.js';
import { splitFrontmatter } from './frontmatter.js';

const SKIP_DIRS = new Set(['.obsidian', '.trash', '.git', 'node_modules']);

/** Every file in the vault as a sorted list of posix vault-relative paths. */
export async function listVaultFiles(vaultPath) {
  const files = [];
  async function walk(dir, rel) {
    const entries = await readdir(dir, { withFileTypes: true });
    for (const entry of entries) {
      if (entry.name.startsWith('.') || SKIP_DIRS.has(entry.name)) continue;
      const childRel = rel ? `${rel}/${entry.name}` : entry.name;
      if (entry.isDirectory()) await walk(join(dir, entry.name), childRel);
      else if (entry.isFile()) files.push(childRel);
    }
  }
  await walk(vaultPath, '');
  return files.sort();
}

const dirOf = (rel) => (rel.includes('/') ? rel.slice(0, rel.lastIndexOf('/')) : '');
const baseName = (rel) => rel.slice(rel.lastIndexOf('/') + 1);

/** Folder names match anywhere in the path; entries containing "/" match a vault-relative prefix. */
export function isExcludedPath(rel, excludeFolders) {
  const dirs = dirOf(rel).split('/');
  return excludeFolders.some((ex) =>
    ex.includes('/')
      ? rel.toLowerCase().startsWith(ex.toLowerCase() + '/')
      : dirs.some((d) => d.toLowerCase() === ex.toLowerCase()),
  );
}

/** The most specific collection whose folder contains this path. */
function collectionFor(rel, collections) {
  let best = null;
  for (const c of collections) {
    if (rel.startsWith(c.folder + '/') && (!best || c.folder.length > best.folder.length)) best = c;
  }
  return best;
}

/**
 * Finds the publishable notes and indexes every attachment.
 * @param {import('./config.js').CodexConfig} config
 */
export async function scanVault(config) {
  const files = await listVaultFiles(config.vaultPath);
  const { publish, spoilers } = config;
  const notes = [];
  const attachments = new Map(); // lowercase file name → vault-relative paths
  const excluded = { private: [], folder: [], spoiler: [], layout: 0 };
  const warnings = [];

  for (const rel of files) {
    if (!rel.toLowerCase().endsWith('.md')) {
      const key = baseName(rel).toLowerCase();
      attachments.set(key, [...(attachments.get(key) ?? []), rel]);
      continue;
    }

    const collection = collectionFor(rel, config.collections);
    if (!collection) continue;

    const relInCollection = rel.slice(collection.folder.length + 1);
    const name = baseName(rel).replace(/\.md$/i, '');
    const parentDir = baseName(dirOf(rel));
    if (collection.layout === 'folder-note' && name.toLowerCase() !== parentDir.toLowerCase()) {
      excluded.layout++;
      continue;
    }
    if (isExcludedPath(rel, publish.excludeFolders)) {
      excluded.folder.push(rel);
      continue;
    }

    const { data, body, error } = splitFrontmatter(await readFile(join(config.vaultPath, rel), 'utf-8'));
    if (error) warnings.push(`${rel}: invalid frontmatter, published without it (${error})`);

    const flag = data[publish.flag];
    if (flag === false || (publish.requireFlag && flag !== true)) {
      excluded.private.push(rel);
      continue;
    }

    const spoiler = parseSpoilerLevel(data.spoiler, spoilers.levels);
    if (data.spoiler !== undefined && data.spoiler !== null && spoiler === null) {
      warnings.push(`${rel}: unknown spoiler level "${data.spoiler}"`);
    }
    // An unreadable level counts as above every named level, so a typo never leaks a spoiler.
    const unreadable = spoiler === null && data.spoiler != null;
    if (spoilers.buildUpTo !== null && (unreadable || (spoiler !== null && spoiler > spoilers.buildUpTo))) {
      excluded.spoiler.push(rel);
      continue;
    }

    // On the site, "above every level" means only readers who chose "show all" see it.
    const level = unreadable ? spoilers.levels.length + 1 : spoiler;
    notes.push({ collection, rel, relInCollection, name, data, body, spoiler: level });
  }

  return { notes, attachments, excluded, warnings };
}
