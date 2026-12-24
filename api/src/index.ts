import { readCalendar } from '../../src/utils/commits.ts';
import { reviewPage } from './review.ts';

interface Env {
  DB: D1Database;
  POSTING: RateLimit;
  REVIEW: RateLimit;
  REVIEW_KEY: string;
}

const SITES = ['https://hewillcook.com', 'https://www.hewillcook.com'];
const LOCAL = /^http:\/\/(localhost|127\.0\.0\.1):\d+$/;
const TABLE = `CREATE TABLE IF NOT EXISTS comments (
  id INTEGER PRIMARY KEY, name TEXT NOT NULL, text TEXT NOT NULL, at TEXT NOT NULL,
  shown INTEGER NOT NULL DEFAULT 0, reply TEXT)`;
const MOST_WAITING = 500; // a flood stops here, and I clear it out

const json = (body: unknown, status = 200, headers: Record<string, string> = {}) => Response.json(body, { status, headers });
const tidy = (value: unknown, most: number) =>
  typeof value === 'string'
    ? value.replace(/[\u0000-\u0009\u000b-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2066-\u2069]/g, '').replace(/\n{3,}/g, '\n\n').trim().slice(0, most)
    : '';

async function sameKey(given: string, key: string) {
  const [a, b] = await Promise.all([given, key].map((s) => crypto.subtle.digest('SHA-256', new TextEncoder().encode(s))));
  return Boolean(key) && crypto.subtle.timingSafeEqual(a, b);
}

async function readBody(request: Request): Promise<Record<string, unknown> | null> {
  if (Number(request.headers.get('content-length') ?? 0) > 8000) return null;
  try {
    const body = await request.text();
    const value = body.length > 8000 ? null : JSON.parse(body);
    return value && typeof value === 'object' ? value : null;
  } catch { return null; }
}

async function comments(request: Request, env: Env) {
  if (request.method === 'GET') {
    const { results } = await env.DB.prepare('SELECT name, text, at, reply FROM comments WHERE shown = 1 ORDER BY id DESC LIMIT 200').all();
    return json(results, 200, { 'cache-control': 'public, max-age=30' });
  }
  if (request.method !== 'POST') return json({ error: 'Not allowed' }, 405);
  const { success } = await env.POSTING.limit({ key: request.headers.get('cf-connecting-ip') ?? 'none' });
  if (!success) return json({ error: 'Too many comments at once' }, 429);
  const body = await readBody(request);
  const name = tidy(body?.name, 40).replace(/\n/g, ' '), text = tidy(body?.text, 1000);
  if (!name || !text) return json({ error: 'A name and a comment are needed' }, 400);
  // People never see this field, so anything in it came from a bot. Let it think it worked.
  if (body?.website) return json({ ok: true }, 202);
  const waiting = await env.DB.prepare('SELECT COUNT(*) AS n FROM comments WHERE shown = 0').first<number>('n');
  if ((waiting ?? 0) >= MOST_WAITING) return json({ error: 'Full for now' }, 503);
  await env.DB.prepare('INSERT INTO comments (name, text, at) VALUES (?, ?, ?)').bind(name, text, new Date().toISOString()).run();
  return json({ ok: true }, 202);
}

/** My side of it: read what is waiting, then show, answer or delete it. */
async function review(request: Request, env: Env) {
  if (request.method === 'GET' && !request.headers.has('authorization')) return reviewPage();
  const { success } = await env.REVIEW.limit({ key: request.headers.get('cf-connecting-ip') ?? 'none' });
  if (!success) return json({ error: 'Slow down' }, 429);
  if (!(await sameKey(request.headers.get('authorization')?.replace(/^Bearer /, '') ?? '', env.REVIEW_KEY))) return json({ error: 'Wrong key' }, 401);
  if (request.method === 'POST') {
    const body = await readBody(request), id = Number(body?.id);
    if (!Number.isInteger(id)) return json({ error: 'Which comment?' }, 400);
    if (body?.do === 'show') await env.DB.prepare('UPDATE comments SET shown = 1, reply = ? WHERE id = ?').bind(tidy(body.reply, 1000) || null, id).run();
    else if (body?.do === 'hide') await env.DB.prepare('UPDATE comments SET shown = 0 WHERE id = ?').bind(id).run();
    else if (body?.do === 'delete') await env.DB.prepare('DELETE FROM comments WHERE id = ?').bind(id).run();
    else return json({ error: 'Do what?' }, 400);
  }
  const { results } = await env.DB.prepare('SELECT * FROM comments ORDER BY shown, id DESC LIMIT 700').all();
  return json(results, 200, { 'cache-control': 'no-store' });
}

/** GitHub's public calendar, read at most every three hours. Counts only. */
async function commits(ctx: ExecutionContext) {
  const cache = await caches.open('commits'), key = 'https://api.hewillcook.com/commits';
  const kept = await cache.match(key);
  if (kept) return new Response(kept.body, kept);
  // GitHub often turns away Cloudflare's shared addresses, and lets the next try through.
  // If all of them fail, the site keeps the count from its last build.
  let calendar: ReturnType<typeof readCalendar> = null;
  for (let tries = 0; tries < 3 && !calendar; tries++) {
    if (tries) await new Promise((r) => setTimeout(r, 700));
    const page = await fetch('https://github.com/users/HeWillCook/contributions', { headers: { 'user-agent': 'Mozilla/5.0 (compatible; commit-count)' } });
    if (page.ok) calendar = readCalendar(await page.text());
  }
  if (!calendar) return json({ error: 'GitHub did not answer' }, 502);
  const fresh = json(calendar, 200, { 'cache-control': 'public, max-age=10800' });
  ctx.waitUntil(cache.put(key, fresh.clone()));
  return fresh;
}

let made = false;
async function route(request: Request, env: Env, ctx: ExecutionContext) {
  const { pathname } = new URL(request.url);
  if (pathname === '/commits') return commits(ctx);
  if (pathname !== '/comments' && pathname !== '/review') return json({ error: 'Nothing here' }, 404);
  if (!made) { await env.DB.exec(TABLE.replace(/\s+/g, ' ')); made = true; }
  return pathname === '/comments' ? comments(request, env) : review(request, env);
}

export default {
  async fetch(request, env, ctx) {
    const origin = request.headers.get('origin') ?? '', own = new URL(request.url).hostname;
    const known = SITES.includes(origin) || (LOCAL.test(origin) && /^(localhost|127\.0\.0\.1)$/.test(own));
    // Only the site itself may post. Reading is open to anyone.
    if (request.method === 'POST' && origin && !known && new URL(origin).host !== new URL(request.url).host) return json({ error: 'Not from here' }, 403);
    const answer = request.method === 'OPTIONS' ? new Response(null, { status: 204 }) : await route(request, env, ctx).catch((e) => (console.error(e), json({ error: 'Something broke' }, 500)));
    const headers = new Headers(answer.headers);
    headers.set('vary', 'origin');
    headers.set('x-content-type-options', 'nosniff');
    if (known) {
      headers.set('access-control-allow-origin', origin);
      headers.set('access-control-allow-headers', 'content-type');
      headers.set('access-control-max-age', '86400');
    }
    return new Response(answer.body, { status: answer.status, headers });
  },
} satisfies ExportedHandler<Env>;
