import { defineConfig } from 'cf/config';

// Static assets only. `cook publish` deploys dist/ with `cf deploy`.
export default defineConfig({
  worker: {
    name: 'hewillcook',
    compatibilityDate: '2026-12-01',
    domains: ['hewillcook.com', 'www.hewillcook.com'],
    assets: { notFoundHandling: '404-page' },
  },
});
