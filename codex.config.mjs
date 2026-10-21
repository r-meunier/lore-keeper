// The one file you edit. Paths are relative to this project unless absolute.
// VAULT_PATH in the environment overrides `vaultPath`, handy for CI or a second machine.

/** @type {import('./src/sync/config.js').CodexConfig} */
export default {
  siteName: 'The Example Codex',
  tagline: 'Maps, people and places of the Drowned Coast',
  // 'gothic' (dark, gold on black) or 'parchment' (light, ink on paper).
  theme: 'gothic',
  vaultPath: './example-vault',

  // Which notes are allowed onto the public site.
  publish: {
    // true: only notes with `publish: true` are published.
    // false: everything in a collection folder is published unless it has `publish: false`.
    requireFlag: false,
    // Folder names (matched anywhere) or vault-relative paths that are never published.
    excludeFolders: ['Drafts', 'Private', 'Templates'],
  },

  // Spoiler levels, lowest first. Notes take `spoiler: 2` or `spoiler: Book 2`;
  // passages use a `> [!spoiler 2]` callout.
  spoilers: {
    levels: ['Book 1', 'Book 2', 'Book 3'],
    // Leave out of the build entirely anything above this level (a number or level name).
    // null publishes every level and lets readers hide spoilers in the browser.
    buildUpTo: null,
  },

  // Frontmatter fields that also count as a note's name for [[wiki-links]].
  linkKeys: ['title', 'name', 'aliases'],

  collections: [
    {
      id: 'characters',
      label: 'Characters',
      folder: 'Characters',
      // 'all': every note in the folder. 'folder-note': only `Name/Name.md`, so
      // scratch notes living next to an entry stay private.
      layout: 'folder-note',
      // Group the index page by the first subfolder (e.g. "Major", "Minor").
      groupBy: 'subfolder',
      infobox: ['species', 'role', 'status', 'affiliation'],
    },
    {
      id: 'places',
      label: 'Places',
      folder: 'Places',
      layout: 'all',
      infobox: ['region', 'ruler'],
    },
  ],
};
