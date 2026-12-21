import { defineConfig } from 'astro/config';
import remarkObsidianImages from './src/plugins/remark-obsidian-images.mjs';
import rehypeExternalLinks from './src/plugins/rehype-external-links.mjs';

export default defineConfig({
  site: 'https://hewillcook.com',
  output: 'static',
  markdown: {
    remarkPlugins: [remarkObsidianImages],
    rehypePlugins: [rehypeExternalLinks],
    shikiConfig: {
      theme: 'github-dark-default',
      wrap: false,
    },
  },
});
