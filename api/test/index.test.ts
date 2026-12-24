import { env, exports } from 'cloudflare:workers';
import { beforeEach, expect, it } from 'vite-plus/test';

const SITE = 'https://hewillcook.com', API = 'https://api.hewillcook.com';
let visitor = 0;
const call = (path: string, init: RequestInit = {}) => exports.default.fetch(API + path, init);
const post = (body: unknown, headers: Record<string, string> = {}) =>
  call('/comments', { method: 'POST', headers: { origin: SITE, 'content-type': 'application/json', 'cf-connecting-ip': `10.0.0.${visitor}`, ...headers }, body: JSON.stringify(body) });
const mine = (body?: unknown, key = env.REVIEW_KEY) =>
  call('/review', { method: body ? 'POST' : 'GET', headers: { authorization: `Bearer ${key}`, 'cf-connecting-ip': `10.1.0.${visitor}` }, body: body ? JSON.stringify(body) : undefined });
const shown = async () => (await call('/comments')).json() as Promise<{ name: string; text: string; reply: string | null }[]>;

beforeEach(async () => { visitor++; await call('/comments'); await env.DB.exec('DELETE FROM comments'); });

it('keeps a comment hidden until I show it', async () => {
  expect((await post({ name: 'Sam', text: 'Nice cube' })).status).toBe(202);
  expect(await shown()).toEqual([]);
  const [waiting] = (await (await mine()).json()) as { id: number }[];
  await mine({ id: waiting.id, do: 'show', reply: 'Thank you' });
  expect(await shown()).toMatchObject([{ name: 'Sam', text: 'Nice cube', reply: 'Thank you' }]);
  await mine({ id: waiting.id, do: 'hide' });
  expect(await shown()).toEqual([]);
  await mine({ id: waiting.id, do: 'delete' });
  expect(await (await mine()).json()).toEqual([]);
});

it('needs the right key to review', async () => {
  await post({ name: 'Sam', text: 'Hello' });
  expect((await mine(undefined, 'wrong')).status).toBe(401);
  expect((await mine({ id: 1, do: 'show' }, '')).status).toBe(401);
  expect(await (await call('/review')).text()).not.toContain('Hello');
});

it('refuses empty, oversized and foreign posts, and swallows bots', async () => {
  expect((await post({ name: ' ', text: 'x' })).status).toBe(400);
  expect((await post({ name: 'a', text: 'y'.repeat(9000) })).status).toBe(400);
  expect((await post({ name: 'a', text: 'b' }, { origin: 'https://example.com' })).status).toBe(403);
  expect((await post({ name: 'a', text: 'b', website: 'spam' })).status).toBe(202);
  expect(await (await mine()).json()).toEqual([]);
});

it('slows down someone posting over and over', async () => {
  const answers = [];
  for (let i = 0; i < 5; i++) answers.push((await post({ name: 'a', text: `${i}` })).status);
  expect(answers).toEqual([202, 202, 202, 429, 429]);
});

it('lets the site read it and nobody else share it', async () => {
  const ours = await call('/comments', { headers: { origin: SITE } });
  expect(ours.headers.get('access-control-allow-origin')).toBe(SITE);
  expect((await call('/comments', { headers: { origin: 'https://example.com' } })).headers.get('access-control-allow-origin')).toBe(null);
});
