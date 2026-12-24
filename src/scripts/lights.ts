// The site is dark, and five lights bring it to life. On Home it starts out black. One light takes you to Will's story,
// and there the page stands still: you scroll through a timeline, one point at a time. At each point a light wakes up,
// brings out its word, and goes along what there is to read. Then it takes its place on the line and the next one wakes.
// Daylight follows you down the page. At the end the five lights turn out to be the sides of a cube.
// On every other page they are already awake, and only keep you company.
// The page is all there, in full color, without any of this.
import { COLORS, before, fold, prepare, unfold, type Spot } from './fold';
import { floor, type Light, type Room } from './floor';

const root = document.documentElement, home = document.querySelector<HTMLElement>('.home');
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const soft = (x: number) => { const t = clamp(x); return t * t * (3 - 2 * t); };
const remember = (key: string, value?: string) => { try { if (value) localStorage.setItem(key, value); return localStorage.getItem(key); } catch { return 'yes'; } };
const keep = (value?: string) => { try { if (value !== undefined) sessionStorage.setItem('lit', value); return sessionStorage.getItem('lit') ?? ''; } catch { return ''; } };

interface Orb extends Light { k: number; vx: number; vy: number; vz: number; awake: boolean; born: number; dim: number; free: number; seat: (() => Spot) | null; el: HTMLElement }

const reading = Boolean(document.querySelector('.post')); // a post is for reading: less light, and calmer
const HUES = [0, 1, 2, 3, 4, 4];
function start() {
  const sheet = document.getElementById('sheet')!, here = Math.max(0, Number(sheet.dataset.here));
  // Each canvas hangs from a strip that stands still exactly when the timeline does. The browser holds both, so they can't come apart while you scroll
  const [back, front] = ['floor', 'dark'].map((name) => {
    const rail = document.createElement('div'), hold = document.createElement('div'), c = document.createElement('canvas');
    rail.className = name; rail.setAttribute('aria-hidden', 'true'); hold.append(c); rail.append(hold);
    return c;
  }), rails = [back, front].map((c) => c.parentElement!.parentElement!);
  const ground = floor(back, front, COLORS, '#05080e');
  if (!ground) return null;
  sheet.before(rails[0]); sheet.after(rails[1]);
  root.classList.add('alive');
  const all = <T extends HTMLElement>(q: string) => [...document.querySelectorAll<T>(q)], squares = home ? all('.last-band .f') : [];
  const heads = all('h1, .home .band > .in > h2, .beat h2');
  const plates = all('[data-plate], .projects li, .posts li, .home .kit li, .skills span, .more a, .turn a, main:not(.home) > section, main:not(.home) > .stand, .project > :is(.fp-proj-hero, .fp-spec-grid)');
  const pictures = all('.home :is(.projects, .bio) img');
  const spaces = home ? all('[data-room]') : [sheet], BUILDING = 4, LAST = spaces.length - 1;
  const rooms: Room[] = spaces.map((_, i) => ({ top: 0, bottom: 0, bright: !home ? (reading ? 0.2 : 0.36) : [0.26, 0.09][i] ?? 0.62, hue: home ? [0, 1, 1, 2, 3, 4, 4][i] : here }));
  const dot = document.querySelector<HTMLElement>('.hello h1 .stop');
  // ---- The timeline ----
  const track = document.querySelector<HTMLElement>('.story'), stage = document.querySelector<HTMLElement>('.times'), pane = document.querySelector<HTMLElement>('.pane'), thread = document.querySelector<HTMLElement>('.thread');
  const beats = all('.beat').map((el) => {
    const say = el.querySelector<HTMLElement>('p')!;
    if (!say.children.length) say.innerHTML = say.textContent!.trim().split(/\s+/).map((w) => `<span>${w}</span>`).join(' ');
    return { el, say, title: el.querySelector<HTMLElement>('h2')!, knot: el.querySelector<HTMLElement>('.knot')!, who: Number(el.dataset.light), words: [...say.children].map((w) => ({ el: w as HTMLElement, x: 0, on: false })), at: { x: 0, y: 0 }, word: { x: 0, y: 0, w: 0 }, lit: 0, shown: -1 };
  });
  const box = { x: 0, y: 0, w: 0, h: 0 }, turn = (k: number) => beats.findIndex((b) => b.who === k);
  let pin = 0, extra = 0, pinned = false, share = -1, kept = -1, netTop = 1e9, now = -1, its = -1, since = -9, rush = false, most = -1, drawn = 0, open = 0;
  const held = () => Math.min(extra, Math.max(0, scrollY - pin)), place = () => scrollY - held();
  /** How far down something is, on a page that never stood still */
  const down = (el: Element, top: number) => top + scrollY - (stage?.contains(el) ? held() : track && track.compareDocumentPosition(el) & Node.DOCUMENT_POSITION_FOLLOWING && !track.contains(el) ? extra : 0);
  const things = all('.home [data-on]').map((el) => ({ el, y: 0, on: false }));
  let later = 0, W = innerWidth, H = innerHeight, last = 0, clock = 0, hurry = 0, rise = 1, running = false, folding = false, dawn = 0, day = -500, flood = false, close = 0, closing = 0, fall = 1e6, slow = 0, mouse: [number, number] = [-1e4, -1e4];

  const orbs: Orb[] = COLORS.map((color, k) => {
    const el = document.createElement('div');
    el.className = 'orb'; el.setAttribute('aria-hidden', 'true'); el.style.setProperty('--c', color); document.body.append(el);
    return { k, x: 0, y: 0, z: 0, power: 0, vx: 0, vy: 0, vz: 0, awake: false, born: 0, dim: 0.6, free: -99, seat: null, el };
  });
  const period = (el: HTMLElement): { x: number; y: number } => { const b = el.getBoundingClientRect(), size = parseFloat(getComputedStyle(el).fontSize); return { x: b.left + b.width / 2, y: b.bottom - (b.height - size) / 2 - size * 0.2 }; };
  const seats: { x: number; y: number }[] = [];

  function lay() {
    W = root.clientWidth; H = innerHeight;
    if (track && stage && !folding) { extra = Math.max(0, track.offsetHeight - stage.offsetHeight); pinned = extra > 0; pin = track.getBoundingClientRect().top + scrollY; }
    if (kept >= 0 && !folding) { // the window changed shape: stay at the same point of the story
      const to = extra ? pin + kept * extra : beats[Math.min(beats.length - 1, Math.floor(kept * beats.length))].el.getBoundingClientRect().top + scrollY - 90;
      kept = -1; since = clock - 9; scrollTo({ top: to, behavior: 'instant' });
    }
    if (squares.length) netTop = down(squares[0], squares[0].getBoundingClientRect().top);
    rails.forEach((r) => { r.style.top = `${extra ? pin : 0}px`; r.style.height = `${H + extra}px`; (r.firstChild as HTMLElement).style.height = `${H}px`; });
    const D = root.scrollHeight - extra;
    spaces.forEach((e, i) => { rooms[i].top = i ? down(e, e.getBoundingClientRect().top) : -600; rooms[i].bottom = D + 600; if (i) rooms[i - 1].bottom = rooms[i].top; });
    COLORS.forEach((_, k) => { seats[k] = { x: W * (k % 2 ? 0.05 : 0.95), y: H * (0.2 + k * 0.15) }; });
    if (dot) { const p = period(dot); seats[0] = { x: p.x, y: down(dot, p.y) }; }
    if (pane && stage) { // what there is to read lies on the one sheet of glass, whoever says it
      const b = pane.getBoundingClientRect(), a = stage.getBoundingClientRect();
      Object.assign(box, { x: b.left, y: down(pane, b.top), w: b.width, h: b.height });
      for (const [name, v] of [['--px', b.left - a.left], ['--py', b.top - a.top + b.height / 2], ['--pw', b.width]] as const) stage.style.setProperty(name, `${v}px`);
    }
    for (const b of beats) {
      const k = b.knot.getBoundingClientRect(), t = document.createRange(); t.selectNodeContents(b.title); const q = t.getBoundingClientRect();
      b.at = { x: k.left + k.width / 2, y: down(b.knot, k.top) + k.height / 2 };
      b.word = { x: q.left, y: down(b.title, q.top) + q.height / 2, w: q.width };
      b.words.forEach((w) => { const c = w.el.getBoundingClientRect(); w.x = c.left + c.width / 2; });
      if (b.who) seats[b.who] = b.at;
    }
    things.forEach((t) => { const b = t.el.getBoundingClientRect(); t.y = down(t.el, b.top) + Math.min(b.height * 0.4, 240); });
    if (home) fall = rooms[LAST].top + H * 0.1;
    ground!.lay(plates, pictures, heads, D, down);
    wake();
  }
  const save = () => home && keep(JSON.stringify({ front: Math.min(1, day / (root.scrollHeight - extra)), most }));
  function rouse(o: Orb, quick = false) {
    if (o.awake) return;
    o.awake = true; o.born = quick ? -99 : clock;
  }
  /** Is the window on the timeline? A little before the page stops, and a little after it goes on */
  const telling = (y: number) => pinned && y > pin - H * 0.22 && y < pin + H * 0.2;
  const WORD = 0.5, READ = 0.8; // seconds for the light to go along the word, then along the glass
  function tell(y: number, dt: number) {
    if (!later) share = extra && scrollY > pin && scrollY < pin + extra ? held() / extra : -1;
    const on = telling(y), next = on ? Math.min(beats.length - 1, Math.floor((held() / extra) * beats.length)) : y >= pin + H * 0.2 ? beats.length : -1;
    if (next !== now) {
      rush = clock - since < WORD + READ + 0.2; // going through quickly: there is no time to write it out, so it is simply there
      now = next; since = clock;
      if (now > most) { most = now; save(); }
      if (now >= 0) its = Math.min(now, beats.length - 1); // above or below the timeline it stays as you left it
      beats.forEach((b, i) => { b.el.classList.toggle('its', i === its); b.el.classList.toggle('past', i < its); });
    }
    const age = clock - since, far = Math.max(0, its);
    drawn += (far - drawn) * (1 - Math.exp(-dt * 9));
    thread?.style.setProperty('--t', (its < 0 ? 0 : drawn / (beats.length - 1)).toFixed(4));
    // Where the light has got to along the glass. It writes this point's words and wipes the last one's
    const along = (a: number) => (a < WORD ? -1e4 : a > WORD + READ ? 1e5 : box.x - 60 + (box.w + 60) * soft((a - WORD) / READ)), edge = rush ? 1e5 : along(age), gone = rush ? 1e5 : along(age + 0.4);
    open = now > 0 || !pinned ? 1 : now ? open : Math.max(open, clamp((edge - box.x + 90) / box.w, 0, 1));
    beats.forEach((b, i) => {
      const mine = i === its, aim = mine ? (now === its && !rush ? soft((age - 0.15) / (WORD - 0.15)) : 1) : i < its ? 1 : 0;
      b.lit = mine ? Math.max(b.lit, aim) : b.lit + (aim - b.lit) * (1 - Math.exp(-dt * 8));
      if (Math.abs(b.lit - b.shown) > 0.004) { b.shown = b.lit; b.title.style.setProperty('--w', b.lit.toFixed(3)); }
      for (const w of b.words) {
        const on = mine ? w.on || w.x < edge - 20 : w.on && w.x > gone;
        if (on !== w.on) { w.on = on; w.el.classList.toggle('on', on); }
      }
    });
  }

  // ---- The question, once, out of nowhere ----
  const ask = document.getElementById('ask') ?? document.createElement('aside'), said = ask.querySelector('p')!, choice = ask.querySelector<HTMLElement>('.choice')!, button = document.querySelector<HTMLElement>('.fold-up')!;
  let asked: 'no' | 'asking' | 'over' = !home || location.hash || remember('cube-seen') || remember('cube-asked') ? 'over' : 'no', askedAt = 0;
  function question() {
    asked = 'asking'; askedAt = place();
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
    rails.forEach((r) => r.remove());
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
  function steer(o: Orb, dt: number, y: number) {
    const n = o.k, t = clock * (0.8 + n * 0.07) + n * 2.4, age = clock - o.born;
    let tx: number, ty: number, tz: number, pull = 9, drag = 4.6, want = reading ? 0.34 : W < 700 ? 0.44 : !home ? 0.56 : 0.66, quick = 3;
    // Asleep it is an ember that you can just about see
    if (!o.awake) { const s = seats[n]; o.x = s.x; o.y = s.y; o.z = 6; o.vx = o.vy = o.vz = 0; o.power = o.dim = (n ? 0.03 : 0.1 * soft(clock / 0.4)) * (1 + 0.35 * Math.sin(clock * 2.6 + n)); return; }
    const mine = turn(n), told = telling(y) && mine >= 0;
    if (told) o.free = clock;
    if (o.seat) { const s = o.seat(); tx = s.x; ty = s.y + y; tz = 14; pull = 46; drag = 11; want = 0.5; }
    else if (told && mine !== now) { // it has had its turn, or it is not there yet: a mark on the line
      const b = beats[mine]; tx = b.at.x; ty = b.at.y; tz = 12; pull = 34; drag = 10.5; want = mine < now ? 0.13 : 0.05;
    } else if (told) {
      const b = beats[mine], a = clock - since, wide = box.w + 60;
      tz = -16; pull = 90; drag = 16; want = 0.72; quick = 5;
      if (a < 0.12) { tx = b.at.x; ty = b.at.y; }
      else if (a < WORD) { tx = b.at.x + (b.word.x + b.word.w - b.at.x) * soft((a - 0.12) / (WORD - 0.12)); ty = b.word.y; want = 0.46; }
      else if (a < WORD + READ) { tx = box.x + (box.w + 20) * soft((a - WORD) / READ + 0.1); ty = box.y + box.h * (0.5 - 0.16 * Math.sin(((a - WORD) / READ) * Math.PI)); }
      else { tx = box.x + box.w - 14 + Math.cos(t * 0.7) * 20; ty = box.y + box.h * 0.5 + Math.sin(t * 0.9) * box.h * 0.42; pull = 5; drag = 4.2; want = 0.3; quick = 2.2; }
    } else {
      // Off the timeline they leave one after another, the last one first
      const loose = home && mine >= 0 ? clock - o.free - (4 - mine) * 0.45 : 99;
      // Wide, slow loops down either side, crossing behind the words
      const a = Math.sin(t * 0.37), side = Math.sign(a) * Math.abs(a) ** 0.45, tight = W < 700 ? 0.44 : 0.43;
      tx = W / 2 + side * W * tight + Math.sin(t * 1.3) * 26;
      ty = y + H * (0.47 + 0.34 * Math.sin(t * 0.29 + n * 1.26) + 0.05 * Math.sin(t * 0.9));
      // Under the glass, and up over the floor only where there is no glass
      tz = -34 + 9 * Math.sin(t * 0.7) + 180 * soft((Math.abs(o.x - W / 2) - Math.min(500, W / 2)) / 70);
      // The one whose section this is stays nearer to it
      const focus = y + H * 0.56, room = rooms.findIndex((q) => focus < q.bottom);
      if (rooms[room]?.hue === n) ty += (y + H * (0.42 + 0.18 * Math.sin(t * 0.8)) - ty) * 0.6;
      const mx = mouse[0] - o.x, my = mouse[1] + y - o.y, md = Math.hypot(mx, my);
      if (md < 260 && md > 1) { const w = (1 - md / 260) * 70; tx += (mx / md) * w; ty += (my / md) * w; }
      for (const q of orbs) if (q !== o && q.awake) { const dx = o.x - q.x, dy = o.y - q.y, d = Math.hypot(dx, dy); if (d < 150 && d > 1) { tx += (dx / d) * (150 - d); ty += (dy / d) * (150 - d); } }
      if (home && !n && age < 2.8 && y < H * 0.4) { // the first one goes along the headline like a lantern, so you read it as it passes
        const p = soft(age / 2.3), s = seats[0]; tx = s.x + (W * 0.12 - s.x) * p; ty = s.y - 46 - 26 * Math.sin(p * 9); want = 0.85; }
      const go = soft(Math.min(age, loose) / 2.6);
      pull = 0.6 + 8.4 * go; drag = 3.4 + 1.4 * go; if (loose < 3) want *= 0.2 + 0.8 * go;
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
    o.power = o.dim += (want - o.dim) * (1 - Math.exp(-dt * quick)); // brighter or dimmer, but never at once
  }
  const size = (o: Orb) => (!o.awake ? 0 : o.seat ? o.seat().r : telling(place()) && turn(o.k) >= 0 && turn(o.k) !== now ? 6 : 11.5);
  const sizes = COLORS.map(() => 0);
  function frame(t: number) {
    if (folding || lost) { running = false; return; }
    const gap = t - last, dt = Math.min(0.034, gap / 1000), y = place();
    last = t; clock += dt * (clock < 5 ? 1 + hurry : 1);
    if (y > 60) hurry = Math.min(2.5, hurry + dt * 3); // scrolling already: no need to wait for the dark
    // A slower machine gets a softer floor, not a slower one
    if (clock > 2) { slow = gap > 21 && gap < 200 ? slow + 1 : Math.max(0, slow - 0.12); if (slow > 24) { ground!.soften(); slow = 0; } }
    if (home) dawn = Math.max(dawn, soft((clock - 1.2) / 2)); else dawn = 1;
    if (home && clock > 0.6) rouse(orbs[0]); // a moment of dark, but nobody should have to wait to read
    if (home) tell(y, dt);
    beats.forEach((b, i) => { if (b.who && !orbs[b.who].awake && (now > i || (now === i && clock - since > 0.08))) { rouse(orbs[b.who]); } });
    for (const o of orbs) steer(o, dt, y);
    // Daylight comes after you, and stays
    const goal = flood ? y + H * 1.6 : y + H * (telling(y) ? 1.3 : 0.93);
    if (!home || (orbs[0].awake && clock - orbs[0].born > 0.3)) day = Math.max(day, day + (goal - day) * (1 - Math.exp(-dt * (flood ? 7 : clock < 4 ? 3.2 : 2.6))));
    spaces.forEach((e, i) => { if (rooms[i].top + 80 < day && !e.classList.contains('lit')) { e.classList.add('lit'); save(); } });
    if (home && day > rooms[LAST].top + H * 0.5 && !root.classList.contains('all-lit')) root.classList.add('all-lit');
    for (const q of things) if (!q.on && q.y < day - 60) { q.on = true; q.el.classList.add('on'); }
    if (closing) close = clamp(close + (dt / 0.75) * closing);
    rise = root.dataset.move === 'in' ? 0 : Math.min(1, rise + dt * 5); // on the way in, the title is still flying here
    const how = heads.map((h) => { const b = beats.find((q) => q.title === h); return b ? (its === beats.indexOf(b) || !pinned ? b.lit : b.lit * 0.3) : rise; });
    ground!.draw({ y, base: extra ? pin : 0, front: day, dawn, lights: orbs, rooms, heads: how, time: clock, mouse: [mouse[0], mouse[1] + y], close: soft(close), fall, open: folding || closing ? 1 : open });
    orbs.forEach((o, k) => {
      sizes[k] += (size(o) - sizes[k]) * (1 - Math.exp(-dt * 9));
      const zoom = 1150 / (1150 - o.z), x = W / 2 + (o.x - W / 2) * zoom, yy = H / 2 + (o.y - y - H / 2) * zoom, over = o.z > 2, speed = Math.hypot(o.vx, o.vy);
      const s = (sizes[k] * zoom) / 20, q = clamp(speed / 2600, 0, 0.5);
      if (over) o.el.style.transform = `translate3d(${x.toFixed(2)}px,${yy.toFixed(2)}px,0) rotate(${Math.atan2(o.vy, o.vx).toFixed(3)}rad) scale(${(s * (1 + q)).toFixed(3)},${(s * (1 - q * 0.45)).toFixed(3)})`;
      o.under = !over && o.awake;
      const show = over ? 'visible' : 'hidden';
      if (o.el.style.visibility !== show) o.el.style.visibility = show;
    });
    if (asked === 'no' && rooms[BUILDING].top < y + H * 0.3) question();
    if (asked === 'asking' && Math.abs(y - askedAt) > H * 1.5) never();
    if (home) gather(netTop - y < H * 0.8);
    requestAnimationFrame(frame);
  }
  addEventListener('pointermove', (e) => { if (e.pointerType === 'mouse') mouse = [e.clientX, e.clientY]; }, { passive: true });
  document.documentElement.addEventListener('pointerleave', () => (mouse = [-1e4, -1e4]));
  const again = () => { clearTimeout(later); later = window.setTimeout(() => { later = 0; if (!folding) lay(); }, 120); };
  addEventListener('resize', () => { if (!later) kept = share; again(); });
  new ResizeObserver(again).observe(sheet);

  const wakeAll = () => { dawn = 1; most = beats.length; day = 1e7; orbs.forEach((o) => { if (!o.awake) { o.x = orbs[0].x; o.y = orbs[0].y; rouse(o, true); } }); };
  // Folding: the keys come up level with the page, close every gap, and it is one flat sheet
  before.fold = async () => {
    ask.classList.remove('open');
    orbs.forEach((o) => (o.seat = gathered ? o.seat : null));
    if (!orbs[0].awake) rouse(orbs[0], true);
    orbs.forEach((o) => { if (!o.awake) { rouse(o); o.x = orbs[0].x; o.y = orbs[0].y; } });
    flood = true;
    root.classList.add('all-on');
    closing = 1;
    await new Promise((r) => setTimeout(r, 860));
  };
  // The story makes a very long page, and a long page is a thin ribbon when it is seen whole. If it is out of sight, leave it out.
  const tale = track;
  /** The place where the page stands still is only there to scroll through. Take it out without anything moving. */
  const loose = (on: boolean) => {
    if (!track) return;
    const at = place(), after = scrollY - pin >= extra;
    root.style.overflowAnchor = 'none';
    if (on) kept = share;
    track.classList.toggle('loose', on);
    if (on) { extra = 0; scrollTo({ top: at, behavior: 'instant' }); }
    else if (kept < 0) { const more = Math.max(0, track.offsetHeight - stage!.offsetHeight); if (more && scrollY > track.getBoundingClientRect().top + scrollY + 2) scrollTo({ top: scrollY + more, behavior: 'instant' }); }
    return after;
  };
  const tuck = (away: boolean) => {
    if (!tale || (tale.style.display === 'none') === away) return;
    const b = tale.getBoundingClientRect(), above = (away ? b : tale.parentElement!.getBoundingClientRect()).bottom <= H * 0.2; // hidden, it has no place of its own
    if (away && b.top + 40 < H && !above) return;
    root.style.overflowAnchor = 'none'; // or the browser makes up for the change too, and it counts twice
    const was = sheet.offsetHeight, at = scrollY;
    tale.style.display = away ? 'none' : '';
    if (above) scrollTo({ top: at + sheet.offsetHeight - was, behavior: 'instant' });
  };
  addEventListener('fold-start', () => {
    folding = true; closing = 0;
    rails.forEach((c) => (c.style.display = 'none')); // out of the layout too, or they keep the page long
    loose(true); tuck(true);
    ask.classList.remove('open');
    root.classList.add('all-on');
    orbs.forEach((o) => { o.el.style.visibility = 'hidden'; });
  });
  addEventListener('lights-at', (e) => (e as CustomEvent<Spot[]>).detail.forEach((s, k) => Object.assign(orbs[k], { x: s.x, y: s.y + place(), z: 20, vx: 0, vy: 0, vz: 0 })));
  addEventListener('unfolded', () => {
    tuck(false); loose(false);
    flood = false; folding = false; close = 1; closing = -1;
    wakeAll(); lay();
    rails.forEach((c) => (c.style.display = ''));
    setTimeout(() => root.classList.remove('all-on'), 900);
  });
  if (root.classList.contains('unfolding')) dispatchEvent(new Event('fold-start'));
  document.fonts.ready.then(() => {
    // The commits are there twice: grey, and in color on top
    const scan = home?.querySelector<SVGElement>('[data-scan] svg');
    if (scan) { const copy = scan.cloneNode(true) as SVGElement; copy.setAttribute('class', 'grey'); copy.removeAttribute('role'); copy.setAttribute('aria-hidden', 'true'); scan.classList.add('color'); scan.after(copy); }
    let was: { front: number; most: number } | null = null;
    try { was = JSON.parse(keep() || 'null'); } catch {}
    lay();
    const settle = () => orbs.forEach((o) => { if (o.awake) { o.x = W * (o.k % 2 ? 0.06 : 0.94); o.y = place() + H * (0.2 + o.k * 0.14); o.z = 60; } });
    if (!home) { orbs.forEach((o) => rouse(o, true)); day = 1e7; settle(); }
    else if (was?.front && !folding) { // what you lit before is still lit
      dawn = 1; clock = 6; day = Math.max(was.front * (root.scrollHeight - extra), H); most = was.most ?? -1;
      orbs.forEach((o) => { if (!o.k || turn(o.k) <= most) rouse(o, true); });
      settle();
    }
    if (home && !was && !folding) root.classList.add('opening'); // the header waits for the light too
    root.classList.remove('dim');
    root.classList.add('going');
    wake();
  });
  return () => orbs.map((o) => { const zoom = 1150 / (1150 - o.z); return { x: W / 2 + (o.x - W / 2) * zoom, y: H / 2 + (o.y - place() - H / 2) * zoom, r: 11.5 * zoom }; });
}

let dots: (() => Spot[]) | null = null;
if (!still) try { dots = start(); } catch (e) { console.warn('The lights did not come on', e); root.classList.remove('alive'); }
if (!dots) root.classList.remove('dim');
document.querySelectorAll<HTMLElement>('[data-fold]').forEach((b) => {
  b.addEventListener('click', () => fold(dots));
  b.addEventListener('pointerenter', prepare, { once: true });
});
if (root.classList.contains('unfolding')) unfold();
