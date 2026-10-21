// Reads the site data written by `npm run sync` and holds small display helpers.
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const SITE_FILE = join(process.cwd(), 'src/data/site.json');

/**
 * @returns {{ siteName: string, tagline: string, theme: string, spoilerLevels: string[],
 *   collections: { id: string, label: string, groupBy: string | null, infobox: string[], count: number }[] }}
 */
export function loadSite() {
  if (!existsSync(SITE_FILE)) {
    throw new Error('src/data/site.json is missing. Run `npm run sync` (npm run dev and build do this for you).');
  }
  return JSON.parse(readFileSync(SITE_FILE, 'utf-8'));
}

/** "primary_affiliation" → "Primary affiliation" */
export const humanize = (key) => {
  const words = key.replace(/[_-]+/g, ' ').replace(/([a-z])([A-Z])/g, '$1 $2').trim().toLowerCase();
  return words.charAt(0).toUpperCase() + words.slice(1);
};

export const spoilerName = (level, levels) => (level ? (levels[level - 1] ?? `Level ${level}`) : null);

/** Plain-text preview of a markdown body for cards. */
export function excerpt(markdown = '', length = 140) {
  const text = markdown
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/^>\s*\[![^\]]+\].*$/gm, ' ') // callout headers
    .replace(/^\s*>.*$/gm, ' ') // quotes and callout bodies, which may hold spoilers
    .replace(/!\[[^\]]*\]\([^)]*\)/g, ' ')
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/^#+\s.*$/gm, ' ')
    .replace(/[*_`~#>|]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  return text.length > length ? `${text.slice(0, length).replace(/\s+\S*$/, '')}…` : text;
}

/** Frontmatter values worth showing in an infobox: strings, numbers, and lists of them. */
export function infoValues(value) {
  if (value === null || value === undefined || value === '') return [];
  if (Array.isArray(value)) return value.filter((v) => ['string', 'number'].includes(typeof v)).map(String);
  if (value instanceof Date) return [value.toISOString().slice(0, 10)];
  return ['string', 'number', 'boolean'].includes(typeof value) ? [String(value)] : [];
}

/**
 * Splits a value into text and link parts using the entry's `_links`, so
 * "Sela Marr (acting)" links the name and leaves "(acting)" as text.
 * @returns {{ text: string, href?: string }[]}
 */
export function linkify(value, links = {}) {
  const names = Object.keys(links)
    .filter((name) => name && value.includes(name))
    .sort((a, b) => b.length - a.length);
  if (!names.length) return [{ text: value }];
  const escaped = names.map((n) => n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  return value
    .split(new RegExp(`(${escaped.join('|')})`))
    .filter(Boolean)
    .map((part) => (links[part] ? { text: part, href: links[part] } : { text: part }));
}

export const portraitOf =(data) => data.portrait ?? data.image ?? data.cover ?? null;
