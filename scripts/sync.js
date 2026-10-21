#!/usr/bin/env node
// Usage: npm run sync [-- --strict] [-- --config other.config.mjs]
// --strict exits with an error when links or images don't resolve (useful in CI).
// --config uses a different config file, e.g. to preview another vault.

import { ConfigError, loadConfig, runSync } from '../src/sync/index.js';

const args = process.argv.slice(2);
const strict = args.includes('--strict');
const configIndex = args.indexOf('--config');
const configFile = configIndex === -1 ? 'codex.config.mjs' : args[configIndex + 1];

try {
  if (!configFile) throw new ConfigError('--config needs a file path');
  const config = await loadConfig(process.cwd(), configFile);
  console.log(`Syncing ${config.vaultPath}`);
  const r = await runSync(config);

  for (const [id, count] of Object.entries(r.perCollection)) console.log(`  ${id}: ${count} note${count === 1 ? '' : 's'}`);
  console.log(`  media: ${r.media} files`);
  const ex = r.excluded;
  console.log(
    `  kept private: ${ex.private.length} unpublished, ${ex.folder.length} in excluded folders, ` +
      `${ex.spoiler.length} above the spoiler limit, ${ex.layout} non-folder notes`,
  );

  const list = (title, items) => {
    if (!items.length) return;
    console.log(`\n${title} (${items.length})`);
    for (const item of items.slice(0, 20)) console.log(`  - ${item}`);
    if (items.length > 20) console.log(`  … and ${items.length - 20} more`);
  };
  list('Links to unpublished or missing notes, shown as plain text', r.unresolved.map((u) => `${u.note}: [[${u.target}]]`));
  list('Missing images and files', r.missingMedia.map((m) => `${m.note}: ![[${m.target}]]`));
  list('Warnings', r.warnings);

  if (strict && (r.unresolved.length || r.missingMedia.length)) process.exit(1);
} catch (err) {
  console.error(err instanceof ConfigError ? `\n${err.message}\n` : err);
  process.exit(1);
}
