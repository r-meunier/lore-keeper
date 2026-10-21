# Lorekeeper

Turn an Obsidian worldbuilding vault into a reader-facing codex site, with spoiler levels and without publishing your private notes.

> **Status: Day 2 of 3.** The vault sync and the Astro site (generic pages, two themes, callouts) work. Reader-side spoilers, search and a fuller example vault come next.
> Lorekeeper works with Obsidian vaults; it isn't affiliated with Obsidian.

## How it works

`npm run sync` reads your vault (it never writes to it) and produces:

| Output | What's in it |
|---|---|
| `src/content/<collection>/<slug>.md` | One file per published note, with `[[links]]` rewritten to site URLs |
| `public/media/…` | Only the images and files your published notes actually embed |
| `src/data/link-map.json` | Every note name and alias → its URL |
| `src/data/site.json` | Site name, spoiler levels and collections, for the site to build from |

All three are generated, so they're gitignored.

## Setup

```sh
npm install
npm run dev           # syncs ./example-vault, then serves the site at localhost:4321
npm run build         # syncs, then builds a static site into dist/
npm test
```

`npm run sync -- --config other.config.mjs` syncs with a different config file, handy for previewing a second vault.

## The site

- **Home:** site name, tagline and a tile per collection.
- **`/<collection>/`:** a card grid, grouped by subfolder when the collection has `groupBy: 'subfolder'`. The card subtitle is the collection's first `infobox` field.
- **`/<collection>/<entry>/`:** the note, plus an infobox built from the collection's `infobox` fields (portrait from `portrait`, `image` or `cover`, aliases and spoiler level). Values that were `[[links]]` in frontmatter stay links.
- **Callouts:** `> [!note]`, `> [!warning] Title`, foldable `[!info]-` / `[!info]+`, and `> [!spoiler 2]` (collapsed, labelled with the level name).

### Themes

Set `theme` in `codex.config.mjs` to `gothic` (gold on black) or `parchment` (ink on paper). A theme is just a block of CSS variables in [`src/styles/themes.css`](src/styles/themes.css): copy one to make your own.

The site is built for the domain root (Netlify, Vercel, Cloudflare Pages, a custom domain). Hosting under a sub-path such as `username.github.io/codex/` isn't supported yet.

Point it at your own vault in [`codex.config.mjs`](codex.config.mjs), or for one run:

```sh
VAULT_PATH="/path/to/your/vault" npm run sync
```

`npm run sync -- --strict` exits with an error if any links or images don't resolve, which is useful in CI.

## What gets published

Only notes inside a configured collection folder, and of those:

- **`publish: false`** in a note's frontmatter keeps it private. Set `publish.requireFlag: true` to flip this, so only notes with `publish: true` go out.
- **Excluded folders** (`Drafts`, `Private`, `Templates` by default) never go out.
- **`layout: 'folder-note'`** publishes only `Name/Name.md`, so scratch notes next to an entry stay private.
- **`%% comments %%`** and **Dataview blocks** are stripped from every note.
- **Images** are copied only when a published note embeds them.
- Links to anything unpublished become plain text, so the name shows but no URL leaks.

## Spoilers

List your levels in the config (`['Book 1', 'Book 2', …]`). Then:

- `spoiler: 2` or `spoiler: Book 2` in frontmatter marks a whole note.
- A `> [!spoiler 2]` callout marks a passage.
- `spoilers.buildUpTo: 'Book 1'` leaves everything above Book 1 **out of the build entirely**. An unreadable level counts as the highest, so a typo can't leak a twist.

Reader-side hiding ("I've read up to Book 2") is coming with the site. Content hidden that way is still in the page's HTML, so use `buildUpTo` for anything that must stay secret.

## Supported Obsidian syntax

`[[Note]]`, `[[Note|shown text]]`, `[[Note#Heading]]`, `[[#Heading]]`, `[[Folder/Note]]`, links by alias or by any field in `linkKeys`, `![[image.png]]` (shortest path, relative or full vault path), `![[image.png|300]]` sizes, `![[image.png|caption]]`, unquoted `species: [[Vampire]]` in frontmatter, and nested frontmatter.

Not yet: note transclusion (`![[Note]]` becomes a link), block references (`[[Note#^id]]` links to the note), Dataview query results, and Canvas.

## License

MIT
