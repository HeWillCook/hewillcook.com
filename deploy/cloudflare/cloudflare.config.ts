import { bindings, defineConfig } from 'cf/config';
import * as entrypoint from './video.ts' with { type: 'cf-worker' };

// The site is plain files from ../../dist. Only the two videos go through video.ts.
export default defineConfig({
  worker: {
    name: 'hewillcook',
    compatibilityDate: '2026-12-01',
    entrypoint,
    domains: ['hewillcook.com', 'www.hewillcook.com'],
    env: { ASSETS: bindings.assets() },
    assets: { notFoundHandling: '404-page', runWorkerFirst: ['/cube/*.mp4'] },
  },
});
