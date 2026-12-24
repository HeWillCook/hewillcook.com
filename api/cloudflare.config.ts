import { bindings, defineConfig } from 'cf/config';
import * as entrypoint from './src/index.ts' with { type: 'cf-worker' };

// Comments and the live commit count for hewillcook.com. The site itself is plain
// files and deploys on its own, so nothing here can take it down.
export default defineConfig({
  worker: {
    name: 'hewillcook-api',
    compatibilityDate: '2026-12-01',
    entrypoint,
    domains: ['api.hewillcook.com'],
    env: {
      DB: bindings.d1({ name: 'hewillcook-comments' }),
      POSTING: bindings.rateLimit({ namespace: '1001', simple: { limit: 3, period: 60 } }),
      REVIEW: bindings.rateLimit({ namespace: '1002', simple: { limit: 20, period: 60 } }),
      REVIEW_KEY: bindings.secret(),
    },
  },
});
