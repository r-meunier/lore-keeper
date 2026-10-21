import YAML from 'yaml';

const FRONTMATTER = /^﻿?---[ \t]*\r?\n(?:([\s\S]*?)\r?\n)?---[ \t]*(?:\r?\n|$)/;

/**
 * Splits a note into parsed YAML frontmatter and its body.
 * Invalid YAML doesn't throw: the note keeps its body and reports `error`.
 */
export function splitFrontmatter(text) {
  const match = text.match(FRONTMATTER);
  if (!match) return { data: {}, body: text, error: null };
  const body = text.slice(match[0].length);
  try {
    const parsed = YAML.parse(match[1] ?? '') ?? {};
    const data = typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
    return { data: unwrapBracketArrays(data), body, error: null };
  } catch (err) {
    return { data: {}, body, error: err.message.split('\n')[0] };
  }
}

/**
 * An unquoted `species: [[Vampire]]` is valid YAML for a nested array, [["Vampire"]].
 * Obsidian authors mean a wiki-link, so turn it back into the string "[[Vampire]]".
 */
export function unwrapBracketArrays(value) {
  if (Array.isArray(value)) {
    if (value.length === 1 && Array.isArray(value[0]) && value[0].length === 1 && typeof value[0][0] === 'string') {
      return `[[${value[0][0]}]]`;
    }
    return value.map(unwrapBracketArrays);
  }
  if (value && typeof value === 'object' && !(value instanceof Date)) {
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, unwrapBracketArrays(v)]));
  }
  return value;
}

export function stringifyNote(data, body) {
  return `---\n${YAML.stringify(data, { lineWidth: 0 })}---\n\n${body.trim()}\n`;
}
