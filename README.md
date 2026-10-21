# Lorekeeper

Turn an Obsidian worldbuilding vault into a reader-facing codex site, with spoiler levels for readers and without publishing your private notes.

[![Deploy to Netlify](https://www.netlify.com/img/deploy/button.svg)](https://app.netlify.com/start/deploy?repository=https://github.com/r-meunier/lore-keeper)

The button deploys the example world, *The Drowned Coast*, so you can see everything working before you point it at your own vault.

> Lorekeeper works with Obsidian vaults; it isn't affiliated with Obsidian.

## Features

- **Your vault stays the source of truth.** Lorekeeper reads it and never writes to it.
- **Private by default where it matters.** `publish: false`, excluded folders, folder-note mode, `%% comments %%` and Dataview blocks never reach the site, and only the images published notes embed are copied.
- **Spoiler levels.** Readers pick how far they've read ("Read up to: Book 2"), and anything beyond that is folded away or hidden behind a notice, including in search results.
- **Obsidian syntax that just works:** wiki-links, aliases, heading links, shortest-path image embeds, callouts.
- **Two themes**, Gothic and Parchment, each a block of CSS variables you can copy.
- **Search** with [Pagefind](https://pagefind.app), built into the static site. No server.

## Quick start

```sh
npm install
npm run dev           # syncs ./example-vault, then serves the site at localhost:4321
npm run build         # syncs, builds the static site into dist/ and indexes it for search
npm run preview       # serves dist/, including search
npm test
```

Search only works after `npm run build`, because Pagefind indexes the built site.

## Use your own vault

1. Edit [`codex.config.mjs`](codex.config.mjs): site name, theme, `vaultPath`, your spoiler levels, and one entry in `collections` per folder you want on the site.
2. Run `npm run dev` and check the sync summary in the terminal. It lists private notes it skipped, links to unpublished notes, and missing images.
3. Deploy.

For a one-off run against another vault: `VAULT_PATH="/path/to/vault" npm run sync`, or `npm run sync -- --config other.config.mjs`. `npm run sync -- --strict` exits with an error if any links or images don't resolve, which is useful in CI.

### Deploying your vault

Netlify builds from your Git repository, so the build needs your vault in the repo, for example as a `vault/` folder with `vaultPath: './vault'`.

> **Keep that repository private.** The site leaves out private notes, but the repository holds the whole vault, drafts and all. Netlify deploys from private repositories fine.

If you'd rather not put your vault in Git at all, build on your own machine and upload the result: run `npm run build`, then drag the `dist/` folder onto [Netlify Drop](https://app.netlify.com/drop).

The site is built for the domain root (Netlify, Vercel, Cloudflare Pages, a custom domain). Hosting under a sub-path such as `username.github.io/codex/` isn't supported yet.

## What gets published

Only notes inside a configured collection folder, and of those:

- **`publish: false`** in a note's frontmatter keeps it private. Set `publish.requireFlag: true` to flip this, so only notes with `publish: true` go out.
- **Excluded folders** (`Drafts`, `Private`, `Templates` by default) never go out.
- **`layout: 'folder-note'`** publishes only `Name/Name.md`, so scratch notes next to an entry stay private.
- **`%% comments %%`** and **Dataview blocks** are stripped from every note.
- **Images** are copied only when a published note embeds them.
- Links to anything unpublished become plain text, so the name shows but no URL leaks.

## Spoilers

List your levels in the config, lowest first (`['Book 1', 'Book 2', 'Book 3']`). Then:

- `spoiler: 2` or `spoiler: Book 2` in frontmatter marks a whole entry. Readers who haven't got that far see a notice with a "Show it anyway" button, and its card shows no excerpt or image.
- A `> [!spoiler 2]` callout marks a passage. It's folded until the reader has read that far.
- Readers choose **Read up to** in the header. New readers start at "Nothing yet", and their choice is remembered in their browser.
- Spoiler passages and spoiler entries are left out of the search index, so result snippets can't give anything away.
- A missing or misspelled level counts as beyond the last level, so a typo hides content instead of revealing it.

Hidden content is still in the page's HTML. For anything that must stay secret, set `spoilers.buildUpTo: 'Book 1'`: everything above that level is **left out of the build entirely**.

## The site

- **Home:** site name, tagline and a tile per collection.
- **`/<collection>/`:** a card grid, grouped by subfolder when the collection has `groupBy: 'subfolder'`. The card subtitle is the collection's first `infobox` field.
- **`/<collection>/<entry>/`:** the note, plus an infobox built from the collection's `infobox` fields (portrait from `portrait`, `image` or `cover`, aliases and spoiler level). Names that were `[[links]]` in frontmatter stay links.
- **`/search/`:** full-text search.
- **Callouts:** `> [!note]`, `> [!warning] Title`, foldable `[!info]-` / `[!info]+`, and spoilers.

### Themes

Set `theme` in `codex.config.mjs` to `gothic` (gold on black) or `parchment` (ink on paper). A theme is a block of CSS variables in [`src/styles/themes.css`](src/styles/themes.css): copy one to make your own.

## How the sync works

`npm run sync` (run for you by `dev` and `build`) produces:

| Output | What's in it |
|---|---|
| `src/content/<collection>/<slug>.md` | One file per published note, with `[[links]]` rewritten to site URLs |
| `public/media/…` | Only the images and files your published notes embed |
| `src/data/link-map.json` | Every note name and alias → its URL |
| `src/data/site.json` | Site name, theme, spoiler levels and collections |

All of it is generated and gitignored.

## Supported Obsidian syntax

`[[Note]]`, `[[Note|shown text]]`, `[[Note#Heading]]`, `[[#Heading]]`, `[[Folder/Note]]`, links by alias or by any field in `linkKeys`, `![[image.png]]` (shortest path, relative or full vault path), `![[image.png|300]]` sizes, `![[image.png|caption]]`, callouts, unquoted `species: [[Vampire]]` in frontmatter, and nested frontmatter.

Not yet: note transclusion (`![[Note]]` becomes a link), block references (`[[Note#^id]]` links to the note), Dataview query results, and Canvas.

## License

MIT
