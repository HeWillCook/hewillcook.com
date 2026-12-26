import { bindings, defineConfig } from 'cf/config';
import * as entrypoint from './video.ts' with { type: 'cf-worker' };

// The site is plain files from ../../dist. Video files go through video.ts
// so Safari can seek with HTTP 206 Partial Content Range requests.
export default defineConfig({
  worker: {
    name: 'hewillcook',
    compatibilityDate: '2026-12-01',
    entrypoint,
    domains: ['hewillcook.com', 'www.hewillcook.com'],
    env: { ASSETS: bindings.assets() },
    assets: { notFoundHandling: '404-page', runWorkerFirst: ['/*.mp4', '/*.webm'] },
  },
});
