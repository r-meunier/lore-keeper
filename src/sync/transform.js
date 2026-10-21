import { parseSpoilerLevel } from './config.js';
import { headingSlug, slugifyFilePath, slugifyPath, slugifySegment } from './slug.js';
import { IMAGE_EXTENSIONS, WIKILINK, extensionOf, isSizeAlias, noteKey, parseWikiTarget } from './wikilinks.js';

/**
 * Gives every note a slug, URL and group, and builds the name → note lookup for links.
 * @param {any[]} notes from scanVault
 * @param {import('./config.js').CodexConfig} config
 */
export function buildLinkIndex(notes, config) {
  const byKey = new Map();
  const warnings = [];
  const taken = new Map(); // collection id → Set of slugs

  for (const note of notes) {
    const dirs = note.relInCollection.split('/').slice(0, -1);
    // A folder note's own folder isn't a group: "Major/Mira/Mira.md" is in group "Major".
    if (note.collection.layout === 'folder-note') dirs.pop();
    note.group = note.collection.groupBy === 'subfolder' && dirs.length ? dirs[0] : null;

    const used = taken.get(note.collection.id) ?? new Set();
    taken.set(note.collection.id, used);
    let slug = slugifySegment(note.name);
    if (used.has(slug)) slug = slugifyPath([...dirs, note.name].join('/'));
    for (let n = 2; used.has(slug); n++) slug = `${slugifyPath([...dirs, note.name].join('/'))}-${n}`;
    used.add(slug);
    note.slug = slug;
    note.url = `/${note.collection.id}/${slug}`;
    note.title = firstString(note.data.title) ?? firstString(note.data.name) ?? note.name;
  }

  const register = (key, note) => {
    if (typeof key !== 'string' || !key.trim()) return;
    const k = noteKey(key);
    const existing = byKey.get(k);
    if (!existing) byKey.set(k, note);
    else if (existing !== note) warnings.push(`"${key}" names both ${existing.rel} and ${note.rel}; links go to the first`);
  };
  // File names first, so they win over a frontmatter alias that happens to collide.
  for (const note of notes) register(note.name, note);
  for (const note of notes) {
    for (const field of config.linkKeys) {
      const value = note.data[field];
      for (const key of Array.isArray(value) ? value : [value]) register(key, note);
    }
  }
  return { byKey, warnings };
}

const firstString = (v) => (typeof v === 'string' && v.trim() ? v.trim() : null);

/**
 * Resolves Obsidian attachment links the way Obsidian does: an exact vault path,
 * a path relative to the note, then any file with that name (same folder first).
 */
export function resolveAttachment(target, noteRel, attachments) {
  const clean = target.replace(/^\/+/, '');
  const noteDir = noteRel.includes('/') ? noteRel.slice(0, noteRel.lastIndexOf('/')) : '';
  const candidates = attachments.get(clean.split('/').pop().toLowerCase()) ?? [];
  if (!candidates.length) return null;
  const lower = (p) => p.toLowerCase();
  if (clean.includes('/')) {
    return (
      candidates.find((c) => lower(c) === lower(clean)) ??
      candidates.find((c) => lower(c) === lower(`${noteDir}/${clean}`)) ??
      candidates.find((c) => lower(c).endsWith(lower('/' + clean))) ??
      null
    );
  }
  return candidates.find((c) => lower(c) === lower(`${noteDir}/${clean}`) || (!noteDir && lower(c) === lower(clean))) ??
    [...candidates].sort((a, b) => a.length - b.length)[0];
}

const escapeText = (text) => text.replace(/([\[\]])/g, '\\$1');

/**
 * Creates the per-note transformer. `ctx.media` collects the attachments to copy,
 * `ctx.report` collects unresolved links and missing files.
 */
export function createTransformer({ index, attachments, config, media, report }) {
  const mediaUrl = (vaultRel) => {
    const out = slugifyFilePath(vaultRel);
    media.set(vaultRel, out);
    return `${config.output.mediaBase}/${out}`;
  };

  function resolveLink(note, parsed) {
    if (!parsed.target) return { url: parsed.heading ? `#${headingSlug(parsed.heading)}` : null, title: parsed.heading };
    const linked = index.byKey.get(noteKey(parsed.target));
    if (!linked) return null;
    const anchor = parsed.heading ? `#${headingSlug(parsed.heading)}` : '';
    return { url: linked.url + anchor, title: linked.title };
  }

  const displayFor = (parsed, resolvedTitle) =>
    parsed.alias ?? (parsed.target ? parsed.target.split('/').pop().replace(/\.md$/i, '') : resolvedTitle ?? '') + (parsed.target && parsed.heading ? ` › ${parsed.heading}` : '');

  /** Rewrites one embed or link found in prose. */
  function rewrite(note, bang, inner) {
    const parsed = parseWikiTarget(inner);
    const ext = extensionOf(parsed.target);

    if (bang && ext && ext !== '.md') {
      const found = resolveAttachment(parsed.target, note.rel, attachments);
      if (!found) {
        report.missingMedia.push({ note: note.rel, target: parsed.target });
        return '';
      }
      const url = mediaUrl(found);
      const fileName = parsed.target.split('/').pop();
      if (IMAGE_EXTENSIONS.has(ext)) {
        const alt = parsed.alias && !isSizeAlias(parsed.alias) ? parsed.alias : fileName.replace(/\.[^.]+$/, '');
        return `![${escapeText(alt)}](${url})`;
      }
      return `[${escapeText(parsed.alias ?? fileName)}](${url})`;
    }

    // Note links, and note embeds (transclusion isn't supported yet, so they become links).
    const resolved = resolveLink(note, parsed);
    const display = displayFor(parsed, resolved?.title);
    if (!resolved?.url) {
      if (parsed.target) report.unresolved.push({ note: note.rel, target: parsed.target });
      return escapeText(display);
    }
    return `[${escapeText(display)}](${resolved.url})`;
  }

  function transformProse(note, text) {
    let out = text.replace(/%%[\s\S]*?%%/g, ''); // Obsidian comments are private notes-to-self.
    out = stripSpoilerCallouts(out, config.spoilers, note, report);
    return out.replace(WIKILINK, (_, bang, inner) => rewrite(note, bang, inner));
  }

  function transformBody(note) {
    return splitCode(note.body)
      .map((chunk) => (chunk.code ? (chunk.dataview ? '' : chunk.text) : transformProse(note, chunk.text)))
      .join('')
      .replace(/\n{3,}/g, '\n\n');
  }

  /** Frontmatter links become display text, with their URLs kept in `_links` for the infobox. */
  function transformValue(note, value, links) {
    if (typeof value === 'string') {
      const embed = value.trim().match(/^!\[\[([^\]]+)\]\]$/);
      if (embed) {
        const parsed = parseWikiTarget(embed[1]);
        const found = resolveAttachment(parsed.target, note.rel, attachments);
        if (found) return mediaUrl(found);
        report.missingMedia.push({ note: note.rel, target: parsed.target });
        return null;
      }
      return value.replace(WIKILINK, (_, bang, inner) => {
        const parsed = parseWikiTarget(inner);
        const resolved = resolveLink(note, parsed);
        const display = displayFor(parsed, resolved?.title);
        if (resolved?.url) links[display] = resolved.url;
        else if (parsed.target) report.unresolved.push({ note: note.rel, target: parsed.target });
        return display;
      });
    }
    if (Array.isArray(value)) return value.map((v) => transformValue(note, v, links));
    if (value && typeof value === 'object' && !(value instanceof Date)) {
      return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, transformValue(note, v, links)]));
    }
    return value;
  }

  function transformNote(note) {
    const links = {};
    const data = transformValue(note, note.data, links);
    delete data[config.publish.flag];
    const aliases = data.aliases;
    return {
      data: {
        ...data,
        title: note.title,
        aliases: Array.isArray(aliases) ? aliases.filter((a) => typeof a === 'string') : typeof aliases === 'string' ? [aliases] : [],
        spoiler: note.spoiler,
        group: note.group,
        _links: links,
      },
      body: transformBody(note),
    };
  }

  return { transformNote, transformBody };
}

/**
 * Splits markdown into prose and fenced-code chunks so links inside code stay literal.
 * Dataview/DataviewJS blocks are flagged: they're queries over the private vault.
 */
export function splitCode(markdown) {
  const chunks = [];
  let current = { code: false, text: '' };
  let fence = null;
  for (const line of markdown.split(/(?<=\n)/)) {
    const open = line.match(/^ {0,3}(`{3,}|~{3,})\s*([\w-]*)/);
    if (!fence && open) {
      chunks.push(current);
      fence = open[1];
      current = { code: true, dataview: /^dataview(js)?$/i.test(open[2]), text: line };
    } else if (fence && line.trim().startsWith(fence) && line.trim().replace(/[`~]/g, '') === '') {
      current.text += line;
      chunks.push(current);
      fence = null;
      current = { code: false, text: '' };
    } else {
      current.text += line;
    }
  }
  chunks.push(current);
  return chunks.filter((c) => c.text);
}

/** Removes `> [!spoiler N]` callouts above the build level. Unreadable levels count as the highest. */
export function stripSpoilerCallouts(text, spoilers, note, report) {
  if (spoilers.buildUpTo === null) return text;
  const lines = text.split(/(?<=\n)/);
  const out = [];
  let skipping = false;
  for (const line of lines) {
    const head = line.match(/^\s*>\s*\[!spoiler(?:\s+([^\]]+?))?\s*\][-+]?/i);
    if (head) {
      const level = parseSpoilerLevel(head[1], spoilers.levels);
      if (head[1] && level === null) report.warnings.push(`${note.rel}: unknown spoiler level "${head[1]}" in a callout`);
      skipping = (level ?? Infinity) > spoilers.buildUpTo;
      if (skipping) continue;
    } else if (skipping && /^\s*>/.test(line)) {
      continue;
    } else {
      skipping = false;
    }
    out.push(line);
  }
  return out.join('');
}
