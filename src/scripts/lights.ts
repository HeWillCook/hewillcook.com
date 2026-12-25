// The site is dark, and five lights bring it to life. On Home it starts out black. A light goes along the headline, and
// daylight follows you down the page. One more light wakes up at each heading, and one of them sits on the timeline, at the
// point you are reading. At the end the five lights turn out to be the sides of a cube.
// On every other page they are already awake, and only keep you company.
// The page is all there, in full color, without any of this.
import { COLORS, before, fold, prepare, unfold, type Spot } from './fold';
import { floor, type Light, type Room } from './floor';
import { beat } from './sound';

const root = document.documentElement, home = document.querySelector<HTMLElement>('.home');
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const soft = (x: number) => { const t = clamp(x); return t * t * (3 - 2 * t); };
const remember = (key: string, value?: string) => { try { if (value) localStorage.setItem(key, value); return localStorage.getItem(key); } catch { return 'yes'; } };
const keep = (value?: string) => { try { if (value !== undefined) sessionStorage.setItem('lit', value); return sessionStorage.getItem('lit') ?? ''; } catch { return ''; } };

interface Orb extends Light { k: number; vx: number; vy: number; vz: number; awake: boolean; born: number; dim: number; seat: (() => Spot) | null; /** The seat it has reached */ perch: (() => Spot) | null; el: HTMLElement }

const reading = Boolean(document.querySelector('.post')); // a post is for reading: less light, and calmer
const HUES = [0, 1, 2, 3, 4, 4];
function start() {
  const sheet = document.getElementById('sheet')!, here = Math.max(0, Number(sheet.dataset.here));
  const [back, front] = ['floor', 'dark'].map((name) => {
    const c = document.createElement('canvas');
    c.className = name; c.setAttribute('aria-hidden', 'true');
    return c;
  });
  const ground = floor(back, front, COLORS, '#05080e');
  if (!ground) return null;
  sheet.before(back); sheet.after(front);
  root.classList.add('alive');
  const all = <T extends HTMLElement>(q: string) => [...document.querySelectorAll<T>(q)], squares = home ? all('.last-band .f') : [];
  const heads = all('h1, .home .head');
  const plates = all('[data-plate], .projects li, .posts li, .skills span, .more a, .turn a, main:not(.home) > section, main:not(.home) > .stand, .project > :is(.fp-proj-hero, .fp-learned, .fp-spec-grid)');
  const pictures = all('.home :is(.projects, .bio) img');
  const spaces = home ? all('[data-room]') : [sheet], BUILDING = 3, LAST = spaces.length - 1;
  const rooms: Room[] = spaces.map((_, i) => ({ top: 0, bottom: 0, bright: !home ? (reading ? 0.2 : 0.36) : [0.3][i] ?? 0.62, hue: home ? [0, 1, 2, 3, 4, 4][i] : here }));
  const dots = COLORS.map((_, k) => spaces[k]?.querySelector<HTMLElement>(':is(h1, .head) .stop')); // where each light sleeps
  const life = document.getElementById('life'), reel = life?.querySelector('.reel');
  let netTop = 1e9, mark = { x: 0, y: 0 }, span = { top: 1e9, bottom: 1e9 };
  /** How far down the page something is */
  const down = (_: Element, top: number) => top + scrollY;
  const things = all('.home [data-on]').map((el) => ({ el, y: 0, on: false }));
  let later = 0, W = innerWidth, H = innerHeight, last = 0, clock = 0, hurry = 0, rise = 1, running = false, folding = false, surface = false, dawn = 0, day = -500, flood = false, close = 0, closing = 0, fall = 1e6, slow = 0, mouse: [number, number] = [-1e4, -1e4];

  const orbs: Orb[] = COLORS.map((color, k) => {
    const el = document.createElement('div');
    el.className = 'orb'; el.setAttribute('aria-hidden', 'true'); el.style.setProperty('--c', color); document.body.append(el);
    return { k, x: 0, y: 0, z: 0, power: 0, vx: 0, vy: 0, vz: 0, awake: false, born: 0, dim: 0.6, under: 1, size: 1, seat: null, perch: null, el };
  });
  const period = (el: HTMLElement): { x: number; y: number } => { const b = el.getBoundingClientRect(), size = parseFloat(getComputedStyle(el).fontSize); return { x: b.left + b.width / 2, y: b.bottom - (b.height - size) / 2 - size * 0.2 }; };
  const seats: { x: number; y: number }[] = [];

  function lay() {
    W = root.clientWidth; H = innerHeight;
    if (squares.length) netTop = down(squares[0], squares[0].getBoundingClientRect().top);
    const D = root.scrollHeight;
    spaces.forEach((e, i) => { rooms[i].top = i ? down(e, e.getBoundingClientRect().top) : -600; rooms[i].bottom = D + 600; if (i) rooms[i - 1].bottom = rooms[i].top; });
    COLORS.forEach((_, k) => { seats[k] = { x: W * (k % 2 ? 0.05 : 0.95), y: H * (0.2 + k * 0.15) }; });
    dots.forEach((dot, k) => { if (dot) { const p = period(dot); seats[k] = { x: p.x, y: down(dot, p.y) }; } });
    aim();
    things.forEach((t) => { const b = t.el.getBoundingClientRect(); t.y = down(t.el, b.top) + Math.min(b.height * 0.4, 240); });
    if (home) fall = rooms[LAST].top + H * 0.1;
    ground!.lay(plates, pictures, heads, D, down);
    wake();
  }
  /** Where the open mark of the timeline is */
  function aim() {
    const dot = life?.querySelector('[aria-selected=true] i');
    if (!dot || !reel) return;
    const b = dot.getBoundingClientRect(), a = reel.getBoundingClientRect();
    mark = { x: clamp(b.left + b.width / 2, a.left + 8, a.right - 8), y: b.top + b.height / 2 + scrollY };
    span = { top: a.top + scrollY, bottom: a.bottom + scrollY };
  }
  addEventListener('life-at', aim);
  const save = () => home && keep(JSON.stringify({ front: Math.min(1, day / root.scrollHeight) }));
  function rouse(o: Orb, quick = false) {
    if (o.awake) return;
    o.awake = true; o.born = quick ? -99 : clock;
  }
  // ---- The question, once, out of nowhere ----
  const ask = document.getElementById('ask') ?? document.createElement('aside'), said = ask.querySelector('p')!, choice = ask.querySelector<HTMLElement>('.choice')!, button = document.querySelector<HTMLElement>('.fold-up')!;
  let asked: 'no' | 'asking' | 'over' = !home || location.hash || remember('cube-seen') || remember('cube-asked') ? 'over' : 'no', askedAt = 0;
  function question() {
    asked = 'asking'; askedAt = scrollY;
    remember('cube-asked', '1');
    prepare();
    ask.hidden = false;
    orbs[0].seat = () => { const b = ask.getBoundingClientRect(); return { x: b.left + 26, y: b.top + 30, r: 10 }; };
    setTimeout(() => asked === 'asking' && ask.classList.add('open'), 520);
  }
  function never() {
    if (asked !== 'asking') return;
    asked = 'over';
    choice.hidden = true;
    said.textContent = 'No? Alright, fine… If you change your mind, this button will do it for ya.';
    ask.classList.add('up'); // the words go along to the button
    ask.style.setProperty('--right', `${Math.max(12, innerWidth - button.getBoundingClientRect().right)}px`);
    const seat = () => { const r = button.getBoundingClientRect(); return { x: r.right - 3, y: r.top + 3, r: 7 }; };
    orbs[0].seat = seat;
    setTimeout(() => button.classList.add('nudge'), 620);
    setTimeout(() => { ask.classList.remove('open'); if (orbs[0].seat === seat) orbs[0].seat = null; setTimeout(() => (ask.hidden = true), 400); }, 6200);
  }
  ask.querySelector('[data-no]')?.addEventListener('click', never);
  addEventListener('keydown', (e) => { if (e.key === 'Escape') never(); });

  // The graphics card can drop a page. Then this is a plain page again
  let lost = false;
  for (const c of [back, front]) c.addEventListener('webglcontextlost', () => {
    lost = true;
    root.classList.remove('alive', 'opening');
    back.remove(); front.remove();
    orbs.forEach((o) => o.el.remove());
  });

  let gathered = false;
  function gather(on: boolean) {
    if (on === gathered) return;
    gathered = on;
    if (on) { never(); ask.classList.remove('open'); }
    orbs.forEach((o, n) => setTimeout(() => {
      if (gathered !== on) return;
      o.seat = on ? () => { const b = squares[o.k].getBoundingClientRect(); return { x: b.left + b.width / 2, y: b.top + b.height / 2, r: 9 }; } : null;
      if (on) setTimeout(() => gathered && squares[o.k].classList.add('on'), 620); else squares[o.k].classList.remove('on');
    }, n * 120));
  }

  function wake() { if (!running && !folding) { running = true; last = performance.now(); requestAnimationFrame(frame); } }
  /** The first light sits on the timeline while you can see it */
  const sits = (o: Orb, y: number) => !o.k && Boolean(life) && clock - o.born > 2.8 && span.top > y + 40 && span.bottom < y + H + 20;
  function steer(o: Orb, dt: number, y: number) {
    const n = o.k, t = clock * (0.8 + n * 0.07) + n * 2.4, age = clock - o.born;
    let tx: number, ty: number, tz: number, pull = 9, drag = 4.6, want = reading ? 0.34 : W < 700 ? 0.44 : !home ? 0.56 : 0.66, quick = 3;
    // Asleep it is an ember that you can just about see
    if (!o.awake) { const s = seats[n]; o.x = s.x; o.y = s.y; o.z = 6; o.vx = o.vy = o.vz = 0; o.power = o.dim = (n ? 0.05 : 0.1 * soft(clock / 0.4)) * (1 + 0.35 * Math.sin(clock * 2.6 + n)); return; }
    if (o.seat) { const s = o.seat(); tx = s.x; ty = s.y + y; tz = 14; pull = 46; drag = 11; want = 0.5; }
    else if (sits(o, y)) { tx = mark.x; ty = mark.y; tz = 0; pull = 60; drag = 13; want = 0.46; quick = 4; // under the glass, right below the mark
    } else {
      // Wide, slow loops down either side, crossing behind the words
      const a = Math.sin(t * 0.37), side = Math.sign(a) * Math.abs(a) ** 0.45, tight = W < 700 ? 0.44 : 0.43;
      tx = W / 2 + side * W * tight + Math.sin(t * 1.3) * 26;
      ty = y + H * (0.47 + 0.34 * Math.sin(t * 0.29 + n * 1.26) + 0.05 * Math.sin(t * 0.9));
      // It always goes behind the glass, and a little higher over the open floor
      tz = -34 + 9 * Math.sin(t * 0.7) + 60 * soft((Math.abs(o.x - W / 2) - Math.min(500, W / 2)) / 70);
      // The one whose section this is stays nearer to it
      const focus = y + H * 0.56, room = rooms.findIndex((q) => focus < q.bottom);
      if (rooms[room]?.hue === n) ty += (y + H * (0.42 + 0.18 * Math.sin(t * 0.8)) - ty) * 0.6;
      const mx = mouse[0] - o.x, my = mouse[1] + y - o.y, md = Math.hypot(mx, my);
      if (md < 260 && md > 1) { const w = (1 - md / 260) * 70; tx += (mx / md) * w; ty += (my / md) * w; }
      for (const q of orbs) if (q !== o && q.awake) { const dx = o.x - q.x, dy = o.y - q.y, d = Math.hypot(dx, dy); if (d < 150 && d > 1) { tx += (dx / d) * (150 - d); ty += (dy / d) * (150 - d); } }
      if (home && !n && age < 2.8 && y < H * 0.4) { // the first one goes along the headline like a lantern, so you read it as it passes
        const p = soft(age / 2.3), s = seats[0]; tx = s.x + (W * 0.12 - s.x) * p; ty = s.y - 46 - 26 * Math.sin(p * 9); want = 0.85; }
      const go = soft(age / 2.6);
      pull = 0.6 + 8.4 * go; drag = 3.4 + 1.4 * go;
      if (age < 1.1) ty = Math.min(ty, o.y - 40 * soft(age)); // it lifts off slowly
    }
    // Never more than a window behind
    const behind = y + H / 2 - o.y;
    if (Math.abs(behind) > H * 1.6) o.y = y + H / 2 - Math.sign(behind) * H * 1.6;
    for (let s = 0; s < 2; s++) {
      const h = dt / 2;
      o.vx += ((tx - o.x) * pull - o.vx * drag) * h; o.vy += ((ty - o.y) * pull - o.vy * drag) * h; o.vz += ((tz - o.z) * pull - o.vz * drag) * h;
      o.x += o.vx * h; o.y += o.vy * h; o.z += o.vz * h;
    }
    o.dim += (want - o.dim) * (1 - Math.exp(-dt * quick)); // brighter or dimmer, but never at once
    o.power = o.dim * (1 + 0.42 * beat[n]); // each light follows its own part of the song, a little
  }
  const size = (o: Orb) => (!o.awake ? 0 : o.seat ? o.seat().r : 11.5) * (1 + 0.24 * beat[o.k]);
  const sizes = COLORS.map(() => 0);
  function frame(t: number) {
    if (folding || lost) { running = false; return; }
    const gap = t - last, dt = Math.min(0.034, gap / 1000), y = scrollY;
    last = t; clock += dt * (clock < 5 ? 1 + hurry : 1);
    if (y > 60) hurry = Math.min(2.5, hurry + dt * 3); // scrolling already: no need to wait for the dark
    // A slower machine gets a softer floor, not a slower one
    if (clock > 2) { slow = gap > 21 && gap < 200 ? slow + 1 : Math.max(0, slow - 0.12); if (slow > 24) { ground!.soften(); slow = 0; } }
    if (home) dawn = Math.max(dawn, soft((clock - 1.2) / 2)); else dawn = 1;
    if (home && clock > 0.6) rouse(orbs[0]); // a moment of dark, but nobody should have to wait to read
    if (home) orbs.forEach((o, k) => { if (k && !o.awake && dots[k] && day > seats[k].y + 40 && seats[k].y < y + H * 0.8) rouse(o); });
    if (home && beat.some((b) => b > 0.3)) for (const o of orbs) rouse(o); // music wakes all of them
    for (const o of orbs) steer(o, dt, y);
    // Daylight comes after you, and stays
    const goal = flood ? y + H * 1.6 : y + H * (home ? 1.1 : 0.93);
    if (!home || (orbs[0].awake && clock - orbs[0].born > 0.3)) day = Math.max(day, day + (goal - day) * (1 - Math.exp(-dt * (flood ? 7 : clock < 4 ? 3.2 : 2.6))));
    spaces.forEach((e, i) => { if (rooms[i].top + 80 < day && !e.classList.contains('lit')) { e.classList.add('lit'); save(); } });
    if (home && day > rooms[LAST].top + H * 0.5 && !root.classList.contains('all-lit')) root.classList.add('all-lit');
    for (const q of things) if (!q.on && q.y < day - 60) { q.on = true; q.el.classList.add('on'); }
    if (closing) close = clamp(close + (dt / 0.75) * closing);
    rise = root.dataset.move === 'in' ? 0 : Math.min(1, rise + dt * 5); // on the way in, the title is still flying here
    const how = heads.map(() => rise);
    ground!.draw({ y, front: day, dawn, lights: orbs, rooms, heads: how, time: clock, mouse: [mouse[0], mouse[1] + y], close: soft(close), fall, beat });
    orbs.forEach((o, k) => {
      sizes[k] += (size(o) - sizes[k]) * (1 - Math.exp(-dt * 9));
      const zoom = 1150 / (1150 - o.z), x = W / 2 + (o.x - W / 2) * zoom, yy = H / 2 + (o.y - y - H / 2) * zoom, speed = Math.hypot(o.vx, o.vy);
      // It comes up through the page only where it has somewhere to sit, and slips back under when it leaves
      if (!o.seat) o.perch = null; else if (o.perch !== o.seat) { const at = o.seat(); o.perch = Math.hypot(o.x - at.x, o.y - y - at.y) < 50 ? o.seat : null; }
      const up = o.awake && (surface || Boolean(o.perch));
      o.under = o.awake ? clamp(o.under + (up ? -dt : dt) / 0.22) : 1;
      o.size = sizes[k] / 11.5;
      const s = (sizes[k] * zoom) / 20, q = clamp(speed / 2600, 0, 0.5);
      if (o.under < 1) o.el.style.transform = `translate3d(${x.toFixed(2)}px,${yy.toFixed(2)}px,0) rotate(${Math.atan2(o.vy, o.vx).toFixed(3)}rad) scale(${(s * (1 + q)).toFixed(3)},${(s * (1 - q * 0.45)).toFixed(3)})`;
      const show = (o.awake ? 1 - o.under : 0).toFixed(2);
      if (o.el.style.opacity !== show) o.el.style.opacity = show;
    });
    if (asked === 'no' && rooms[BUILDING].top < y + H * 0.3) question();
    if (asked === 'asking' && Math.abs(y - askedAt) > H * 1.5) never();
    if (home) gather(netTop - y < H * 0.8);
    requestAnimationFrame(frame);
  }
  addEventListener('pointermove', (e) => { if (e.pointerType === 'mouse') mouse = [e.clientX, e.clientY]; }, { passive: true });
  document.documentElement.addEventListener('pointerleave', () => (mouse = [-1e4, -1e4]));
  const again = () => { clearTimeout(later); later = window.setTimeout(() => { later = 0; if (!folding) lay(); }, 120); };
  addEventListener('resize', again);
  new ResizeObserver(again).observe(sheet);

  const wakeAll = () => { dawn = 1; day = 1e7; orbs.forEach((o) => { if (!o.awake) { o.x = orbs[0].x; o.y = orbs[0].y; rouse(o, true); } }); };
  // Folding: the keys come up level with the page, close every gap, and it is one flat sheet
  before.fold = async () => {
    ask.classList.remove('open');
    orbs.forEach((o) => (o.seat = gathered ? o.seat : null));
    if (!orbs[0].awake) rouse(orbs[0], true);
    orbs.forEach((o) => { if (!o.awake) { rouse(o); o.x = orbs[0].x; o.y = orbs[0].y; } });
    flood = surface = true;
    root.classList.add('all-on');
    closing = 1;
    await new Promise((r) => setTimeout(r, 860));
  };
  addEventListener('fold-start', () => {
    folding = true; closing = 0;
    [back, front].forEach((c) => (c.style.display = 'none')); // out of the layout too, or they keep the page long
    ask.classList.remove('open');
    root.classList.add('all-on');
    orbs.forEach((o) => { o.el.style.visibility = 'hidden'; o.under = 0; });
  });
  addEventListener('lights-at', (e) => (e as CustomEvent<Spot[]>).detail.forEach((s, k) => {
    rouse(orbs[k], true); sizes[k] = s.r;
    Object.assign(orbs[k], { x: s.x, y: s.y + scrollY, z: 0, vx: 0, vy: 0, vz: 0 });
  }));
  addEventListener('unfolded', () => {
    flood = folding = surface = false;
    orbs.forEach((o) => { o.el.style.visibility = ''; });
    close = 1; closing = -1;
    [back, front].forEach((c) => { c.style.display = ''; c.style.animation = 'none'; });
    wakeAll(); running = true; lay();
    frame(last = performance.now()); // drawn before anyone sees the page without it
    setTimeout(() => root.classList.remove('all-on'), 900);
  });
  if (root.classList.contains('unfolding')) dispatchEvent(new Event('fold-start'));
  document.fonts.ready.then(() => {
    // The commits are there twice: grey, and in color on top
    const scan = home?.querySelector<SVGElement>('[data-scan] svg');
    if (scan) { const copy = scan.cloneNode(true) as SVGElement; copy.setAttribute('class', 'grey'); copy.removeAttribute('role'); copy.setAttribute('aria-hidden', 'true'); scan.classList.add('color'); scan.after(copy); }
    let was: { front: number } | null = null;
    try { was = JSON.parse(keep() || 'null'); } catch {}
    lay();
    const settle = () => orbs.forEach((o) => { if (o.awake) { o.x = W * (o.k % 2 ? 0.06 : 0.94); o.y = scrollY + H * (0.2 + o.k * 0.14); o.z = 60; } });
    if (!home) { orbs.forEach((o) => rouse(o, true)); day = 1e7; settle(); }
    else if (was?.front && !folding) { // what you lit before is still lit
      dawn = 1; clock = 6; day = Math.max(was.front * root.scrollHeight, H);
      orbs.forEach((o) => { if (seats[o.k].y + 40 < day) rouse(o, true); });
      settle();
    }
    if (home && !was && !folding) root.classList.add('opening'); // the header waits for the light too
    root.classList.remove('dim');
    root.classList.add('going');
    wake();
  });
  return () => orbs.map((o) => { const zoom = 1150 / (1150 - o.z); return { x: W / 2 + (o.x - W / 2) * zoom, y: H / 2 + (o.y - scrollY - H / 2) * zoom, r: 11.5 * zoom }; });
}

let dots: (() => Spot[]) | null = null;
if (!still) try { dots = start(); } catch (e) { console.warn('The lights did not come on', e); root.classList.remove('alive'); }
if (!dots) root.classList.remove('dim');
document.querySelectorAll<HTMLElement>('[data-fold]').forEach((b) => {
  b.addEventListener('click', () => fold(dots));
  b.addEventListener('pointerenter', prepare, { once: true });
});
if (root.classList.contains('unfolding')) unfold();
