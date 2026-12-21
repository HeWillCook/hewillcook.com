import { defineConfig } from 'astro/config';
import remarkObsidianImages from './src/plugins/remark-obsidian-images.mjs';

export default defineConfig({
  site: 'https://hewillcook.com',
  output: 'static',
  markdown: {
    remarkPlugins: [remarkObsidianImages],
    shikiConfig: {
      theme: 'github-dark-default',
      wrap: false,
    },
  },
});
