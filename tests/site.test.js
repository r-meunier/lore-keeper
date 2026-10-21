import { describe, expect, it } from 'vitest';
import { excerpt, humanize, infoValues, linkify } from '../src/lib/site.js';
import { spoilerCss } from '../src/lib/spoilers.js';

describe('site helpers', () => {
  it('humanizes field names', () => {
    expect(humanize('primary_affiliation')).toBe('Primary affiliation');
    expect(humanize('eyeColor')).toBe('Eye color');
  });

  it('links names inside a longer value', () => {
    expect(linkify('Sela Marr (acting)', { 'Sela Marr': '/characters/sela-marr' })).toEqual([
      { text: 'Sela Marr', href: '/characters/sela-marr' },
      { text: ' (acting)' },
    ]);
    expect(linkify('Nobody', { 'Sela Marr': '/x' })).toEqual([{ text: 'Nobody' }]);
  });

  it('keeps only displayable infobox values', () => {
    expect(infoValues(['a', 2, { nested: true }])).toEqual(['a', '2']);
    expect(infoValues({ nested: true })).toEqual([]);
    expect(infoValues(null)).toEqual([]);
  });

  it('builds excerpts without quotes or callouts, which can hold spoilers', () => {
    const md = 'Intro with [a link](/x).\n\n> [!spoiler 2]\n> The twist.\n\n## Heading\n\nMore text.';
    expect(excerpt(md)).toBe('Intro with a link. More text.');
  });
});

describe('spoiler css', () => {
  it('is empty without levels', () => {
    expect(spoilerCss(0)).toBe('');
  });

  it('hides every level above what the reader chose, including "beyond the last level"', () => {
    const css = spoilerCss(2);
    expect(css).toContain('html[data-read-up-to="0"] [data-spoiler-level="1"]');
    expect(css).toContain('html[data-read-up-to="2"] [data-spoiler-level="3"]');
    expect(css).not.toContain('html[data-read-up-to="1"] [data-spoiler-level="1"]');
    expect(css).not.toContain('html[data-read-up-to="3"]');
  });
});
