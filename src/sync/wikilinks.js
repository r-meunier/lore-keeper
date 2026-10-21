export const IMAGE_EXTENSIONS = new Set(['.png', '.jpg', '.jpeg', '.gif', '.webp', '.svg', '.avif', '.bmp']);

export const WIKILINK = /(!?)\[\[([^\[\]\n]+?)\]\]/g;

export const extensionOf = (name) => {
  const dot = name.lastIndexOf('.');
  const slash = Math.max(name.lastIndexOf('/'), name.lastIndexOf('\\'));
  return dot > slash + 1 ? name.slice(dot).toLowerCase() : '';
};

/**
 * Parses the inside of [[...]]: "Note#Heading|Shown text" → parts.
 * A table cell's escaped pipe (`Note\|alias`) counts as a pipe.
 */
export function parseWikiTarget(inner) {
  const text = inner.replace(/\\\|/g, '|');
  const pipe = text.indexOf('|');
  const ref = (pipe === -1 ? text : text.slice(0, pipe)).trim();
  const alias = pipe === -1 ? null : text.slice(pipe + 1).trim() || null;
  const hash = ref.indexOf('#');
  const target = (hash === -1 ? ref : ref.slice(0, hash)).trim();
  let heading = hash === -1 ? null : ref.slice(hash + 1).trim() || null;
  let block = null;
  if (heading?.startsWith('^')) {
    block = heading.slice(1);
    heading = null;
  }
  return { target, heading, block, alias };
}

/** Obsidian image sizes look like aliases: ![[map.png|300]] or ![[map.png|300x200]]. */
export const isSizeAlias = (alias) => alias !== null && /^\d+(x\d+)?$/.test(alias);

/** The note name a link points at: "Folder/Note.md" → "note". */
export const noteKey = (target) =>
  target
    .split('/')
    .pop()
    .replace(/\.md$/i, '')
    .trim()
    .toLowerCase();
