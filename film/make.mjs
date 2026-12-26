// npm run opening: photograph the site as it is now, and put it into the opening film and the live cube.
// Takes a few minutes on the Mac. Nothing is rendered: the film's frames were made once, with blank screens.
//   npm run opening -- --pictures   only the live cube's small pictures, not the film
import { spawn, execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import puppeteer from 'puppeteer-core';

const HERE = dirname(fileURLToPath(import.meta.url)), ROOT = dirname(HERE), CUBE = join(ROOT, 'public/cube');
const FILM = process.env.FILM_DIR ?? join(homedir(), 'Developer/hewillcook-film');
const small = process.argv.includes('--pictures');
const PORT = 4391, SITE = `http://127.0.0.1:${PORT}/cube`;
const PATHS = ['/', '/projects/', '/blog/', '/building/', '/about/'];
// Without a graphics card (on the Oven) the pictures come out the same, but everything takes its time
const METAL = process.platform === 'darwin', SLOW = METAL ? 1 : 5;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const run = (cmd, args) => execFileSync(cmd, args, { stdio: 'inherit', cwd: HERE });
const stop = (message) => { console.error(message); process.exit(1); };

function browser() {
  const kept = join(homedir(), 'Library/Caches/ms-playwright');
  const found = [
    process.env.CHROME,
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/Applications/Chromium.app/Contents/MacOS/Chromium',
    '/usr/local/bin/google-chrome', '/usr/bin/google-chrome', '/usr/bin/chromium',
    ...(existsSync(kept) ? readdirSync(kept).filter((d) => /^chromium-\d+$/.test(d)).sort().reverse().map((d) => join(kept, d, 'chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing')) : []),
  ].find((p) => p && existsSync(p));
  return found ?? stop('No Chrome found. Install it, or set CHROME to its path.');
}
if (!small && !existsSync(join(FILM, 'quads.npz'))) stop(`The film's frames are not in ${FILM}. Set FILM_DIR, or see film/README.md to render them again.`);

// The film's trays are solid objects, so its panes must still be where they were when it was rendered
const { SPOTS } = await import('../src/cube/panes.ts');
if (!small && JSON.stringify(SPOTS.map((s) => [s.side, ...s.rect])) !== readFileSync(join(HERE, 'scene/panes.json'), 'utf8').trim())
  stop('The panes have moved since the film was rendered. Render it again (see film/README.md), or run this with --pictures.');

const shots = mkdtempSync(join(tmpdir(), 'opening-'));
const server = spawn('npx', ['astro', 'dev', '--port', String(PORT), '--host', '127.0.0.1'], { cwd: ROOT, stdio: 'ignore', detached: true, env: { ...process.env, VITE_CACHE: 'node_modules/.vite-film' } });
const end = () => { try { process.kill(-server.pid); } catch {} rmSync(shots, { recursive: true, force: true }); };
process.on('exit', end);
process.on('SIGINT', () => process.exit(1));

for (let i = 0; ; i++) {
  if (await fetch(SITE + '/').then((r) => r.ok, () => false)) break;
  if (i > 60) stop('The site did not start.');
  await wait(500);
}
const chrome = await puppeteer.launch({ executablePath: browser(), headless: true, args: [...(METAL ? ['--use-angle=metal', '--enable-gpu'] : ['--use-angle=swiftshader', '--enable-unsafe-swiftshader']), '--ignore-gpu-blocklist', '--hide-scrollbars'], protocolTimeout: 180000 * SLOW });
async function side(i, width, height, dpr) {
  const page = await chrome.newPage();
  await page.setViewport({ width, height, deviceScaleFactor: dpr });
  await page.evaluateOnNewDocument(() => { localStorage.setItem('cube-seen', '1'); localStorage.setItem('cube-tip', '1'); });
  for (let tries = 0; ; tries++) {
    await page.goto(SITE + PATHS[i], { waitUntil: 'load' });
    if (await page.waitForFunction(() => document.documentElement.classList.contains('cube-live') && window.__site, { timeout: 20000 * SLOW }).then(() => true, () => false)) break;
    if (tries) stop(`The cube did not start on ${PATHS[i]}`); // the first visit can fail while Vite prepares three.js
  }
  await wait(1400 * SLOW);
  return page;
}
// The text comes first: the live cube has it on its sides in all the other photographs
const desk = {};
for (let i = 0; i < 5; i++) {
  // Only its text, clear everywhere else: the glow behind the words
  const ink = await side(i, 1300, 980, 2);
  // A phone's cube carries this same text, so it needs to know where the buttons, bars and pictures behind it go
  Object.assign(desk, await ink.evaluate(async (i) => {
    const { measure, picture, ringOf } = await import('/src/cube/relief.ts'), { SPOTS } = await import('/src/cube/panes.ts');
    const box = ({ x, y, w, h }) => ({ x, y, w, h }), out = {};
    for (const { id } of SPOTS.filter((s) => s.side === i)) {
      const pane = document.getElementById(id), p = await picture(pane), r = ringOf(pane);
      out[id] = { parts: measure(pane), ...(p && { picture: { ...box(p), crop: p.crop } }), ...(r && { ring: box(r) }) };
    }
    return out;
  }, i));
  await ink.addStyleTag({ content: `.cube-canvas,.cube-sky,.fp-bar,.fp-keys,.fp-pane-act,astro-dev-toolbar,.cube-hud,.fp-app::before{display:none!important}
    html,body,.fp-html,.fp-body,.fp-app{background:none!important}*{animation:none!important;transition:none!important}
    .fp-viewport{left:0!important;top:0!important;margin:0!important;width:800px!important;height:800px!important}
    .fp-room{transform:none!important;left:0!important;top:0!important}.fp-pane{transform:none!important}` });
  await wait(300);
  await ink.screenshot({ path: join(shots, `ink${i}.png`), clip: { x: 0, y: 0, width: 800, height: 800 }, omitBackground: true });
  await ink.close();
}
writeFileSync(join(ROOT, 'src/cube/data/desk.json'), JSON.stringify(desk, (_, v) => (typeof v === 'number' ? Math.round(v * 1e4) / 1e4 : v)) + '\n');
run('uv', ['run', '-q', 'pictures.py', shots, CUBE, '--text']);
for (let i = 0; i < 5; i++) {
  // The whole side, straight on, before its trays open
  const whole = await side(i, 1700, 1140, 1.6);
  await whole.addStyleTag({ content: '.fp-bar,.fp-keys,.fp-pane-act,astro-dev-toolbar,.fp-app::before{display:none!important}' });
  const clip = await whole.evaluate(() => {
    const c = window.__site.cube;
    c.look(0, 0); c.scene.flatten(true); c.tiles.raise.fill(0);
    const { x, y, width, height } = document.getElementById('viewport').getBoundingClientRect();
    return { x, y, width, height };
  });
  await wait(900 * SLOW);
  await whole.screenshot({ path: join(shots, `full${i}.png`), clip });
  await whole.close();
  // The cube from a distance with this side in front, which is where a folded page hands over to it
  for (const [shape, w, h, dpr] of [['', 1600, 1000, 1.2], ['-tall', 390, 844, 2]]) {
    const far = await side(i, w, h, dpr);
    const picture = await far.evaluate((n) => { const c = window.__site.cube; c.arriveAt(n); c.step(0); c.step(0); return document.getElementById('cube-canvas').toDataURL('image/png'); }, i);
    writeFileSync(join(shots, `arrive${i}${shape}.png`), Buffer.from(picture.split(',')[1], 'base64'));
    await far.close();
  }
  console.log(`Photographed ${PATHS[i]}`);
}
await chrome.close();

run('uv', ['run', '-q', 'pictures.py', shots, CUBE]);
if (!small) {
  const frames = join(shots, 'frames');
  mkdirSync(frames);
  run('uv', ['run', '-q', 'compose.py', FILM, shots, frames]);
  run('uv', ['run', '-q', 'sound.py', join(shots, 'sound.wav')]);
  run('ffmpeg', ['-v', 'error', '-y', '-framerate', '30', '-i', join(frames, '%04d.png'), '-i', join(shots, 'sound.wav'), '-vf', 'scale=1600:-2:flags=lanczos,format=yuv420p', '-c:v', 'libx264', '-preset', 'slow', '-crf', '22', '-profile:v', 'high', '-g', '30', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-c:a', 'aac', '-b:a', '160k', '-t', '13.733', '-movflags', '+faststart', join(CUBE, 'opening.mp4')]);
  for (const [frame, still] of [['0000', 'opening'], ['counter', 'counter']]) run('ffmpeg', ['-v', 'error', '-y', '-i', join(frames, `${frame}.png`), '-vf', 'scale=1600:-2', '-q:v', '3', join(CUBE, `${still}.jpg`)]);
}
console.log(small ? 'The live cube has the new pages.' : 'The opening and the live cube have the new pages.');
process.exit(0);
