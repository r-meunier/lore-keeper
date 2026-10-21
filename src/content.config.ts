import { defineCollection, z } from 'astro:content';
import { glob } from 'astro/loaders';
import { loadSite } from './lib/site.js';

// One collection per entry in codex.config.mjs, read from what `npm run sync` produced.
// Only the fields the site relies on are typed; everything else in your frontmatter passes through.
const schema = z
  .object({
    title: z.string(),
    aliases: z.array(z.string()).default([]),
    tags: z.array(z.string()).nullable().optional(),
    spoiler: z.number().nullable().default(null),
    group: z.string().nullable().default(null),
    _links: z.record(z.string()).default({}),
  })
  .passthrough();

export const collections = Object.fromEntries(
  loadSite().collections.map((c) => [
    c.id,
    defineCollection({ loader: glob({ pattern: '**/*.md', base: `./src/content/${c.id}` }), schema }),
  ]),
);
