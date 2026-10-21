import { existsSync } from 'node:fs';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { splitFrontmatter } from '../src/sync/frontmatter.js';
import { normalizeConfig, runSync } from '../src/sync/index.js';

const VAULT = fileURLToPath(new URL('./fixtures/vault', import.meta.url));

let root;
let report;
const read = (p) => readFile(join(root, p), 'utf-8');
const note = async (p) => splitFrontmatter(await read(p));

beforeAll(async () => {
  root = await mkdtemp(join(tmpdir(), 'lorekeeper-'));
  const config = normalizeConfig(
    {
      siteName: 'Test Codex',
      vaultPath: VAULT,
      publish: { excludeFolders: ['Drafts'] },
      spoilers: { levels: ['Book 1', 'Book 2'], buildUpTo: 'Book 1' },
      linkKeys: ['title', 'name', 'aliases', 'full_name'],
      collections: [
        { id: 'characters', label: 'Characters', folder: 'Codex/Characters', layout: 'folder-note', groupBy: 'subfolder' },
        { id: 'places', label: 'Places', folder: 'Codex/Places' },
      ],
    },
    root,
    {},
  );
  report = await runSync(config);
});

afterAll(() => rm(root, { recursive: true, force: true }));

describe('spoiler levels without buildUpTo', () => {
  it('publishes every level and puts unreadable ones above the last named level', async () => {
    const out = await mkdtemp(join(tmpdir(), 'lorekeeper-all-'));
    try {
      await runSync(
        normalizeConfig(
          { vaultPath: VAULT, spoilers: { levels: ['Book 1', 'Book 2'] }, collections: [{ id: 'places', folder: 'Codex/Places' }] },
          out,
          {},
        ),
      );
      const typo = splitFrontmatter(await readFile(join(out, 'src/content/places/typo-spoiler.md'), 'utf-8'));
      expect(typo.data.spoiler).toBe(3);
    } finally {
      await rm(out, { recursive: true, force: true });
    }
  });
});

describe('which notes get published', () => {
  it('publishes folder notes and every note in "all" collections', () => {
    expect(report.perCollection).toEqual({ characters: 2, places: 3 });
    expect(existsSync(join(root, 'src/content/characters/mira-holt.md'))).toBe(true);
    expect(existsSync(join(root, 'src/content/characters/tomas-rook.md'))).toBe(true);
  });

  it('keeps private, draft, spoiler and scratch notes off the site', () => {
    const all = JSON.stringify(report.excluded);
    expect(all).toContain('Secret Plan.md');
    expect(all).toContain('Unfinished.md');
    expect(all).toContain('Late Reveal.md');
    expect(all).toContain('Typo Spoiler.md');
    expect(report.excluded.layout).toBe(1);
    for (const f of ['characters/secret-plan.md', 'characters/late-reveal.md', 'characters/scratch-notes.md', 'places/unfinished.md']) {
      expect(existsSync(join(root, 'src/content', f))).toBe(false);
    }
  });

  it('gives colliding slugs a path-based slug', async () => {
    expect(existsSync(join(root, 'src/content/places/cafe-noir.md'))).toBe(true);
    expect(existsSync(join(root, 'src/content/places/old/cafe-noir.md'))).toBe(true);
  });
});

describe('note body', () => {
  let body;
  beforeAll(async () => {
    body = (await note('src/content/characters/mira-holt.md')).body;
  });

  it('rewrites links, aliases and heading links to site URLs', () => {
    expect(body).toContain('[Tomas](/characters/tomas-rook)');
    expect(body).toContain('[The Lantern Inn › History](/places/the-lantern-inn#history)');
    expect(body).toContain('[Background](#background)');
  });

  it('turns links to unpublished or missing notes into plain text', () => {
    expect(body).toContain('She suspects Secret Plan and Nobody Wrote This Yet.');
    expect(body).toContain('See [Background](#background) and Late Reveal.');
    expect(body).not.toContain('secret-plan');
    expect(report.unresolved).toEqual(
      expect.arrayContaining([expect.objectContaining({ target: 'Secret Plan' }), expect.objectContaining({ target: 'Late Reveal' })]),
    );
  });

  it('resolves shortest-path image embeds and drops missing ones', () => {
    expect(body).toContain('![mira](/media/codex/characters/major/mira-holt/mira.png)');
    expect(body).not.toContain('Ghost');
    expect(report.missingMedia).toEqual([expect.objectContaining({ target: 'Ghost.png' })]);
  });

  it('strips comments, dataview and above-limit spoilers but leaves code alone', () => {
    expect(body).not.toContain('TODO');
    expect(body).not.toContain('TABLE species');
    expect(body).toContain('const notALink = "[[Code Stays]]";');
    expect(body).not.toContain('informant');
    expect(body).toContain('She moved to Paris.');
  });
});

describe('note frontmatter', () => {
  it('keeps nested fields and records link targets in _links', async () => {
    const { data } = await note('src/content/characters/mira-holt.md');
    expect(data).toMatchObject({
      title: 'Mira Holt',
      group: 'Major',
      portrait: '/media/codex/characters/major/mira-holt/mira.png',
      species: 'Human',
      affiliation: 'The Lantern',
      relationships: { allies: [{ character: 'Tomas Rook', nature: 'Colleague: reluctant' }] },
      aliases: ['The Doctor'],
      spoiler: null,
      _links: { 'The Lantern': '/places/the-lantern-inn', 'Tomas Rook': '/characters/tomas-rook' },
    });
  });

  it('handles unquoted links, alias links and image captions in other notes', async () => {
    const tomas = await note('src/content/characters/tomas-rook.md');
    expect(tomas.data).toMatchObject({ species: 'Vampire', group: 'Minor', spoiler: 1 });
    expect(tomas.body).toContain('[The Doctor](/characters/mira-holt)');
    expect(tomas.body).toContain('![The old map](/media/attachments/map.png)');
  });

  it('removes the publish flag from output', async () => {
    const { data } = await note('src/content/places/the-lantern-inn.md');
    expect(data).not.toHaveProperty('publish');
    expect(data.group).toBeNull();
  });
});

describe('media and data files', () => {
  it('copies only referenced attachments', async () => {
    expect(await read('public/media/attachments/map.png')).toContain('fake-png-map');
    expect(await read('public/media/codex/characters/major/mira-holt/mira.png')).toContain('fake-png-mira');
    expect(existsSync(join(root, 'public/media/attachments/unused.png'))).toBe(false);
  });

  it('writes the link map and site data without private notes', async () => {
    const links = JSON.parse(await read('src/data/link-map.json'));
    expect(links).toMatchObject({
      'mira holt': '/characters/mira-holt',
      'the doctor': '/characters/mira-holt',
      'dr. mira holt': '/characters/mira-holt',
    });
    expect(Object.keys(links)).not.toContain('secret plan');
    const site = JSON.parse(await read('src/data/site.json'));
    expect(site.siteName).toBe('Test Codex');
    expect(site.collections.map((c) => [c.id, c.count])).toEqual([
      ['characters', 2],
      ['places', 3],
    ]);
  });
});
