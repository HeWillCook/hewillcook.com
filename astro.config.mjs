import { defineConfig } from 'astro/config';
import remarkObsidianImages from './src/plugins/remark-obsidian-images.mjs';
import rehypeExternalLinks from './src/plugins/rehype-external-links.mjs';
import blogVideosIntegration from './src/plugins/blog-videos-integration.mjs';

export default defineConfig({
  site: 'https://hewillcook.com',
  output: 'static',
  integrations: [blogVideosIntegration()],
  devToolbar: { enabled: false }, // it sat on top of links at the bottom of the window
  // `npm run opening` starts its own server, and must not disturb one that is already running
  vite: { cacheDir: process.env.VITE_CACHE ?? 'node_modules/.vite' },
  markdown: {
    remarkPlugins: [remarkObsidianImages],
    rehypePlugins: [rehypeExternalLinks],
    shikiConfig: {
      theme: 'github-dark-default',
      wrap: false,
    },
  },
});
