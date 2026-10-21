import { slug as githubSlug } from 'github-slugger';

// Same algorithm Astro uses for heading ids, so [[Note#Heading]] anchors line up.
export const headingSlug = (heading) => githubSlug(heading);

function shortHash(text) {
  let h = 0;
  for (const ch of text) h = (h * 31 + ch.codePointAt(0)) >>> 0;
  return h.toString(36);
}

/** "Anne-Marie Dupont" → "anne-marie-dupont", "Café Noir" → "cafe-noir". */
export function slugifySegment(text) {
  const slug = String(text)
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/['’]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  // Names with no Latin characters (e.g. 王) still need a stable, unique slug.
  return slug || `n-${shortHash(String(text))}`;
}

export const slugifyPath = (path) =>
  path
    .split(/[\\/]/)
    .filter(Boolean)
    .map(slugifySegment)
    .join('/');

/** Keeps the extension so the served file has the right type: "My Map.PNG" → "my-map.png". */
export function slugifyFilePath(path) {
  const parts = path.split(/[\\/]/).filter(Boolean);
  const file = parts.pop();
  const dot = file.lastIndexOf('.');
  const name = dot > 0 ? file.slice(0, dot) : file;
  const ext = dot > 0 ? file.slice(dot).toLowerCase() : '';
  return [...parts.map(slugifySegment), slugifySegment(name) + ext].join('/');
}
