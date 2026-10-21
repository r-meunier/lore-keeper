import { existsSync } from 'node:fs';
import { copyFile, mkdir, rm, writeFile } from 'node:fs/promises';
import { dirname, join, relative, isAbsolute } from 'node:path';
import { ConfigError } from './config.js';
import { stringifyNote } from './frontmatter.js';
import { buildLinkIndex, createTransformer } from './transform.js';
import { scanVault } from './vault.js';

export { loadConfig, normalizeConfig, ConfigError } from './config.js';

/** Refuses to delete anything outside the project root. */
function assertInside(root, path) {
  const rel = relative(root, path);
  if (!rel || rel.startsWith('..') || isAbsolute(rel)) {
    throw new ConfigError(`Output path ${path} must be inside the project (${root})`);
  }
}

/**
 * Copies the publishable part of the vault into the site's content folders.
 * @param {import('./config.js').CodexConfig} config
 */
export async function runSync(config) {
  if (!existsSync(config.vaultPath)) throw new ConfigError(`Vault not found at ${config.vaultPath}`);
  const { content, media: mediaDir, data: dataDir } = config.output;
  for (const p of [content, mediaDir, dataDir]) assertInside(config.root, p);

  const scan = await scanVault(config);
  const index = buildLinkIndex(scan.notes, config);
  const report = { unresolved: [], missingMedia: [], warnings: [...scan.warnings, ...index.warnings] };
  const media = new Map(); // vault-relative path → output path under mediaDir
  const { transformNote } = createTransformer({ index, attachments: scan.attachments, config, media, report });
  const outputs = scan.notes.map((note) => ({ note, ...transformNote(note) }));

  // Only clear what the sync owns, so hand-written content in other collections survives.
  for (const c of config.collections) await rm(join(content, c.id), { recursive: true, force: true });
  await rm(mediaDir, { recursive: true, force: true });

  for (const { note, data, body } of outputs) {
    const file = join(content, note.collection.id, `${note.slug}.md`);
    await mkdir(dirname(file), { recursive: true });
    await writeFile(file, stringifyNote(data, body), 'utf-8');
  }
  for (const [vaultRel, out] of media) {
    const file = join(mediaDir, out);
    await mkdir(dirname(file), { recursive: true });
    await copyFile(join(config.vaultPath, vaultRel), file);
  }

  await mkdir(dataDir, { recursive: true });
  const linkMap = Object.fromEntries([...index.byKey].map(([key, note]) => [key, note.url]));
  await writeFile(join(dataDir, 'link-map.json'), JSON.stringify(linkMap, null, 2), 'utf-8');
  const collections = config.collections.map((c) => ({
    ...c,
    count: scan.notes.filter((n) => n.collection === c).length,
  }));
  await writeFile(
    join(dataDir, 'site.json'),
    JSON.stringify(
      { siteName: config.siteName, tagline: config.tagline, theme: config.theme, spoilerLevels: config.spoilers.levels, collections },
      null,
      2,
    ),
    'utf-8',
  );

  return {
    notes: outputs.length,
    perCollection: Object.fromEntries(collections.map((c) => [c.id, c.count])),
    media: media.size,
    excluded: scan.excluded,
    ...report,
  };
}
