import { defineConfig } from 'astro/config';
import { loadSite } from './src/lib/site.js';
import { remarkCallouts } from './src/markdown/callouts.js';

export default defineConfig({
  markdown: {
    remarkPlugins: [[remarkCallouts, { spoilerLevels: loadSite().spoilerLevels }]],
  },
});
