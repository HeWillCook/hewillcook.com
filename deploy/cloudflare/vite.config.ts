import { readdirSync, statSync } from 'node:fs';
import { cloudflare } from '@cloudflare/vite-plugin';
import { defineConfig } from 'vite-plus';

const DIST = '../../dist';
const videos = readdirSync(`${DIST}/cube`).filter((name) => name.endsWith('.mp4'));
const sizes = Object.fromEntries(videos.map((name) => [`/cube/${name}`, statSync(`${DIST}/cube/${name}`).size]));

export default defineConfig({ publicDir: DIST, define: { VIDEO_SIZES: JSON.stringify(sizes) }, plugins: [cloudflare()] });
