import { existsSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { cloudflare } from '@cloudflare/vite-plugin';
import { defineConfig } from 'vite-plus';

const DIST = '../../dist';
const VIDEO_EXT = /\.(mp4|webm)$/i;

function collectVideoSizes(dir: string, root = dir, out: Record<string, number> = {}): Record<string, number> {
  if (!existsSync(dir)) return out;
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) {
      collectVideoSizes(full, root, out);
    } else if (entry.isFile() && VIDEO_EXT.test(entry.name)) {
      const webPath = '/' + relative(root, full).split('\\').join('/');
      out[webPath] = statSync(full).size;
    }
  }
  return out;
}

const sizes = collectVideoSizes(DIST);

export default defineConfig({ publicDir: DIST, define: { VIDEO_SIZES: JSON.stringify(sizes) }, plugins: [cloudflare()] });
