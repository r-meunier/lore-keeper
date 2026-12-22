import { describe, expect, it } from 'vitest';
import { ConfigError, normalizeConfig, parseSpoilerLevel } from '../src/sync/config.js';
import { splitFrontmatter } from '../src/sync/frontmatter.js';
import { headingSlug, slugifyFilePath, slugifyPath, slugifySegment } from '../src/sync/slug.js';
import { resolveAttachment, splitCode, stripComments, stripSpoilerCallouts } from '../src/sync/transform.js';
import { isExcludedPath } from '../src/sync/vault.js';
import { isSizeAlias, noteKey, parseWikiTarget } from '../src/sync/wikilinks.js';

describe('slugs', () => {
  it('slugifies names with accents, apostrophes and punctuation', () => {
    expect(slugifySegment('Anne-Marie Dupont')).toBe('anne-marie-dupont');
    expect(slugifySegment('Café Noir')).toBe('cafe-noir');
    expect(slugifySegment("Dr. O'Neill")).toBe('dr-oneill');
    expect(slugifySegment('1. PEOPLE')).toBe('1-people');
  });

  it('gives non-Latin names a stable fallback slug', () => {
    expect(slugifySegment('王')).toMatch(/^n-[a-z0-9]+$/);
    expect(slugifySegment('王')).toBe(slugifySegment('王'));
    expect(slugifySegment('王')).not.toBe(slugifySegment('李'));
  });

  it('slugifies paths and keeps file extensions', () => {
    expect(slugifyPath('Old/Cafe Noir')).toBe('old/cafe-noir');
    expect(slugifyFilePath('Codex/My Map.PNG')).toBe('codex/my-map.png');
  });

  it('matches Astro heading ids', () => {
    expect(headingSlug('Early Life & Family')).toBe('early-life--family');
  });
});

describe('wiki-link parsing', () => {
  it('splits target, heading, block and alias', () => {
    expect(parseWikiTarget('Note')).toEqual({ target: 'Note', heading: null, block: null, alias: null });
    expect(parseWikiTarget('Note#History|the past')).toEqual({ target: 'Note', heading: 'History', block: null, alias: 'the past' });
    expect(parseWikiTarget('#Background')).toEqual({ target: '', heading: 'Background', block: null, alias: null });
    expect(parseWikiTarget('Note#^abc123')).toEqual({ target: 'Note', heading: null, block: 'abc123', alias: null });
  });

  it('treats a table-escaped pipe as an alias separator', () => {
    expect(parseWikiTarget('Note\\|shown').alias).toBe('shown');
  });

  it('recognises image sizes and note keys', () => {
    expect(isSizeAlias('300')).toBe(true);
    expect(isSizeAlias('300x200')).toBe(true);
    expect(isSizeAlias('A map')).toBe(false);
    expect(noteKey('Folder/Some Note.md')).toBe('some note');
  });
});

describe('frontmatter', () => {
  it('parses nested YAML', () => {
    const { data, body } = splitFrontmatter('---\nrel:\n  allies:\n    - who: "[[A]]"\n      why: "a: b"\n---\nBody');
    expect(data.rel.allies[0]).toEqual({ who: '[[A]]', why: 'a: b' });
    expect(body).toBe('Body');
  });

  it('turns unquoted [[links]] back into strings', () => {
    expect(splitFrontmatter('---\nspecies: [[Vampire]]\nlist:\n  - [[A]]\n---\n').data).toEqual({
      species: '[[Vampire]]',
      list: ['[[A]]'],
    });
  });

  it('handles missing, empty and invalid frontmatter', () => {
    expect(splitFrontmatter('No frontmatter').data).toEqual({});
    expect(splitFrontmatter('---\n---\nBody')).toEqual({ data: {}, body: 'Body', error: null });
    const bad = splitFrontmatter('---\nkey: [unclosed\n---\nBody');
    expect(bad.error).toBeTruthy();
    expect(bad.body).toBe('Body');
  });
});

describe('config', () => {
  const minimal = { vaultPath: './vault', collections: [{ id: 'characters', folder: './Characters/' }] };

  it('fills defaults and resolves paths', () => {
    const c = normalizeConfig(minimal, '/project', {});
    expect(c.collections[0]).toMatchObject({ id: 'characters', label: 'characters', folder: 'Characters', layout: 'all', groupBy: null });
    expect(c.publish).toEqual({ requireFlag: false, flag: 'publish', excludeFolders: [] });
    expect(c.output.mediaBase).toBe('/media');
    expect(c.vaultPath.replace(/\\/g, '/')).toMatch(/\/project\/vault$/);
  });

  it('lets VAULT_PATH override the config', () => {
    expect(normalizeConfig(minimal, '/project', { VAULT_PATH: '/elsewhere' }).vaultPath.replace(/\\/g, '/')).toMatch(/\/elsewhere$/);
  });

  it('accepts a spoiler level name for buildUpTo', () => {
    const c = normalizeConfig({ ...minimal, spoilers: { levels: ['Book 1', 'Book 2'], buildUpTo: 'book 2' } }, '/p', {});
    expect(c.spoilers.buildUpTo).toBe(2);
  });

  it('rejects bad configs with readable errors', () => {
    expect(() => normalizeConfig({ collections: minimal.collections }, '/p', {})).toThrow(/vaultPath/);
    expect(() => normalizeConfig({ vaultPath: 'v', collections: [] }, '/p', {})).toThrow(ConfigError);
    expect(() => normalizeConfig({ vaultPath: 'v', collections: [{ id: 'Bad Id', folder: 'x' }] }, '/p', {})).toThrow(/lowercase/);
    expect(() => normalizeConfig({ vaultPath: 'v', collections: [{ id: 'a', folder: 'x' }, { id: 'a', folder: 'y' }] }, '/p', {})).toThrow(/duplicate/);
    expect(() => normalizeConfig({ ...minimal, spoilers: { levels: ['Book 1'], buildUpTo: 'Book 9' } }, '/p', {})).toThrow(/buildUpTo/);
    expect(() => normalizeConfig({ ...minimal, theme: 'neon' }, '/p', {})).toThrow(/theme/);
  });

  it('parses spoiler levels', () => {
    expect(parseSpoilerLevel(2)).toBe(2);
    expect(parseSpoilerLevel('3')).toBe(3);
    expect(parseSpoilerLevel('Book 2', ['Book 1', 'Book 2'])).toBe(2);
    expect(parseSpoilerLevel('Book 7', ['Book 1'])).toBeNull();
    expect(parseSpoilerLevel(undefined)).toBeNull();
  });
});

describe('vault helpers', () => {
  it('excludes by folder name anywhere or by vault path prefix', () => {
    expect(isExcludedPath('Places/Drafts/x.md', ['Drafts'])).toBe(true);
    expect(isExcludedPath('Places/Drafty.md', ['Drafts'])).toBe(false);
    expect(isExcludedPath('Places/Secret/x.md', ['Places/Secret'])).toBe(true);
    expect(isExcludedPath('Other/Secret/x.md', ['Places/Secret'])).toBe(false);
  });

  it('resolves attachments like Obsidian', () => {
    const attachments = new Map([
      ['map.png', ['Attachments/map.png', 'Places/Paris/map.png']],
      ['solo.png', ['Deep/Down/solo.png']],
    ]);
    expect(resolveAttachment('map.png', 'Places/Paris/Paris.md', attachments)).toBe('Places/Paris/map.png');
    expect(resolveAttachment('map.png', 'Characters/A.md', attachments)).toBe('Attachments/map.png');
    expect(resolveAttachment('Attachments/map.png', 'Places/Paris/Paris.md', attachments)).toBe('Attachments/map.png');
    expect(resolveAttachment('solo.png', 'X.md', attachments)).toBe('Deep/Down/solo.png');
    expect(resolveAttachment('nope.png', 'X.md', attachments)).toBeNull();
  });
});

describe('markdown helpers', () => {
  it('separates code fences from prose and flags dataview', () => {
    const chunks = splitCode('a\n```dataview\nTABLE\n```\nb\n~~~js\n[[x]]\n~~~\n');
    expect(chunks.map((c) => [c.code, Boolean(c.dataview)])).toEqual([
      [false, false],
      [true, true],
      [false, false],
      [true, false],
    ]);
  });

  it('strips spoiler callouts above the build level, including unreadable ones', () => {
    const report = { warnings: [] };
    const text = 'a\n> [!spoiler 1]\n> keep\n\n> [!spoiler 3]\n> drop\n> drop too\n\nb\n> [!spoiler ???]\n> drop\n';
    const out = stripSpoilerCallouts(text, { levels: [], buildUpTo: 2 }, { rel: 'n.md' }, report);
    expect(out).toBe('a\n> [!spoiler 1]\n> keep\n\n\nb\n');
    expect(report.warnings).toHaveLength(1);
  });

  const strip = (text) => stripSpoilerCallouts(text, { levels: [], buildUpTo: 1 }, { rel: 'n.md' }, { warnings: [] });

  it.each([
    ['nested in another callout', '> [!note]\n> > [!spoiler 3]\n> > SECRET\n'],
    ['inside a list item', '- > [!spoiler 3]\n  > SECRET\n'],
    ['continued without ">"', '> [!spoiler 3]\n> first\nSECRET\nSECRET\n'],
    ['continued with fewer ">"', '> > [!spoiler 3]\n> > first\n> SECRET\n'],
    ['holding a lower-level spoiler', '> [!spoiler 3]\n> > [!spoiler 1]\n> > SECRET\n'],
  ])('strips a spoiler callout %s', (_, text) => {
    expect(strip(text)).not.toContain('SECRET');
  });

  it('keeps what follows a removed spoiler callout', () => {
    for (const after of ['\nkeep\n', '## keep\n', '- keep\n', '>\nkeep\n']) {
      expect(strip(`> [!spoiler 3]\n> SECRET\n${after}`)).toContain('keep');
    }
  });

  it.each([
    ['around a code block', 'a\n%%\nSECRET\n```\nSECRET\n```\n%%\nb\n'],
    ['left unclosed', 'a\nb\n%% SECRET\n```\nSECRET\n```\n'],
  ])('strips a comment %s', (_, text) => {
    const out = stripComments(text);
    expect(out).not.toContain('SECRET');
    expect(out).toContain('b');
  });

  it('leaves %% inside code alone', () => {
    const text = 'a `%%` b\n```\n%% x\n```\n> ~~~\n> %%\n> ~~~\nc\n';
    expect(stripComments(text)).toBe(text);
  });
});
