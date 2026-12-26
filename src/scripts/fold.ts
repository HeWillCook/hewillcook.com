// The page turns into the cube, and back. The page is a sheet of paper: it pulls back, five dots cut it into six
// pieces, and each piece flips over to show the side of the cube that was on its back.
//   counter  the first time: the net lands on the kitchen counter, exactly where the film begins
//   space    every time after that: the net folds up here and hands over to the live cube
//   unfold   the same thing played backwards
// Every step is a function of time (`place`), sampled once and played by the browser, so it stays smooth.
import { axisAngle, compose, pitchYaw, push, qmul, slerp, type Quat, type Vec } from '../cube/math';
import net from './net.json';

export const COLORS = ['#e84438', '#9bb4ce', '#4f8dff', '#68c7e8', '#9b8aff'];
export interface Spot { x: number; y: number; r: number }
interface Box { x: number; y: number; w: number; h: number }
type Stage = 'counter' | 'space';
type Frame = { cx: number; cy: number; w: number; h: number; turn: number; tilt?: number };

const TAN = 0.286745; // half the height of the picture at a distance of 1, for the film and the live cube alike
const EYE: Vec = [0, 0.564, 14.889];
const SIDE = 4;
// net.json says where each square of the net and each bead lies in the film's first frame, as shares of its height.

const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const inOut = (x: number) => { const t = clamp(x); return t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2; };
const soft = (x: number) => { const t = clamp(x); return t * t * (3 - 2 * t); };
const out = (x: number) => 1 - (1 - clamp(x)) ** 3;
const land = (x: number) => { const t = clamp(x) - 1; return 1 + 1.9 * t ** 3 + 0.9 * t ** 2; }; // a touch too far, then back
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

const ready = new Map<string, Promise<HTMLImageElement>>();
const picture = (src: string) => {
  if (!ready.has(src)) ready.set(src, (async () => { const i = new Image(); i.src = src; await i.decode().catch(() => {}); return i; })());
  return ready.get(src)!;
};
const tall = () => innerWidth / innerHeight < 0.9;
/** Whether this fold plays the opening: the first one, on a window large enough to see it. A phone would cut most of the net off,
 *  and pay for 14 MB of film with its data. src/layouts/FloorPlanLayout.astro asks the same. */
const opens = () => { try { return !localStorage.getItem('cube-seen') && !tall() && innerWidth > 860 && !matchMedia('(pointer: coarse) and (max-height: 500px)').matches && !(navigator as unknown as { connection?: { saveData?: boolean } }).connection?.saveData; } catch { return false; } };
/** Home sets this: the floor comes up and closes into a flat sheet before anything is folded. */
export const before: { fold: (() => Promise<unknown>) | null } = { fold: null };
/** Fetch what the fold needs a little early. */
export const prepare = () => Promise.all([...(opens() ? ['/cube/counter.jpg', '/cube/opening.jpg'] : ['/cube/plate.jpg', '/cube/sides.webp', arrival(here())]).map(picture), last()]);
/** The picture the fold ends on, as text. The cube page opens with it already there (CubeStage.astro), so nothing blinks while it loads. */
const endings = new Map<string, Promise<string | null>>();
const last = () => { const src = opens() ? '/cube/opening.jpg' : arrival(here()); if (!endings.has(src)) endings.set(src, fetch(src).then((r) => r.blob()).then((b) => new Promise<string | null>((done) => {
  const read = new FileReader();
  read.onload = () => done(read.result as string);
  read.onerror = () => done(null);
  read.readAsDataURL(b);
})).catch(() => null)); return endings.get(src)!; };

const here = () => Math.max(0, Number(document.getElementById('sheet')!.dataset.here));
export const arrival = (side: number) => `/cube/arrive${side}${tall() ? '-tall' : ''}.webp`;

/** Where the live cube is when it takes over. `scene.ts` starts from the same place. */
export function pose(side: number): { q: Quat; eye: Vec } {
  const wide = innerWidth / innerHeight;
  const reach = wide < 0.9 ? 15.6 / Math.min(1, wide * 1.32) : EYE[2];
  return { q: pitchYaw(side === 4 ? 0.95 : 0.3, side < 4 ? -side * (Math.PI / 2) - 0.5 : -0.5, 0), eye: [0, EYE[1], reach] };
}

/** Build the whole sequence for this window and this page. Nothing moves until it is played. */
async function build(stage: Stage, from: Spot[] | null, at: { q: Quat; eye: Vec } | null) {
  const W = innerWidth, H = innerHeight, sheet = document.getElementById('sheet')!, mine = here();
  const bands = [...sheet.querySelectorAll<HTMLElement>('.band')];
  const whole = bands.length === 6; // Home has a piece for every side. Any other page is one side of its own.
  const tray = document.createElement('div');
  tray.className = 'folding-tray';
  tray.dataset.stage = stage;
  const under = document.createElement('div');
  under.className = 'folding-under';
  const add = (cls: string, parent: Element = tray, tag = 'div') => { const el = document.createElement(tag); el.className = cls; parent.append(el); return el as HTMLElement; };

  // ---- Where things end up ----
  const cover = { h: Math.max(H, W / 1.6), w: 0, x: 0, y: 0 };
  cover.w = cover.h * 1.6; cover.x = (W - cover.w) / 2; cover.y = (H - cover.h) / 2;
  const s = Math.min(H * 0.23, W * 0.225);
  const flat: [number, number][] = [[0, 0], [1, 0], [2, 0], [-1, 0], [0, -1], [0, 1]];
  const to = (i: number): Box => {
    if (stage === 'counter') { const [x, y, w, h] = net.sides[i]; return { x: cover.x + x * cover.h, y: cover.y + y * cover.h, w: w * cover.h, h: h * cover.h }; }
    return { x: W / 2 + (flat[i][0] - 1) * s, y: H / 2 + (flat[i][1] - 0.5) * s, w: s, h: s };
  };

  // ---- The pieces ----
  const top = sheet.getBoundingClientRect().top, tallness = whole ? sheet.offsetHeight : H;
  const fit = whole ? Math.max(0.09, Math.min((H * 0.88) / tallness, 0.4)) : 0.46;
  const PULL = whole ? 1.3 : 1.05, CUT = whole ? 1.02 : 0.75, FLY = whole ? 1.5 : 1.2, LONG = 1;
  const a0 = whole ? top : 0, a1 = H / 2 - (tallness * fit) / 2;
  const camera = (t: number) => { const z = Math.exp(Math.log(fit) * inOut(t / PULL)); return { z, a: a1 + ((a0 - a1) * (z - fit)) / (1 - fit) }; };
  const order = [0, 3, 1, 4, 5, 2];
  const pieces = [0, 1, 2, 3, 4, 5].map((i) => {
    const el = whole ? bands[i] : i === mine ? sheet : null;
    let natural: Box = { x: 0, y: 0, w: W, h: H };
    if (whole && el) { const r = el.getBoundingClientRect(); natural = { x: r.left, y: r.top, w: r.width, h: r.height }; }
    const back = add('folding-back'), shade = stage === 'counter' ? add('folding-shade') : null;
    const T = to(i), start = FLY + order.indexOf(i) * 0.085;
    back.style.cssText = `width:${T.w}px;height:${T.h}px;`;
    if (stage === 'counter') Object.assign(back.style, { backgroundImage: 'url(/cube/opening.jpg)', backgroundSize: `${cover.w}px ${cover.h}px`, backgroundPosition: `${cover.x - T.x}px ${cover.y - T.y}px` });
    else Object.assign(back.style, { backgroundImage: 'url(/cube/sides.webp)', backgroundSize: '600% 100%', backgroundPosition: `${i * 20}% 0` });
    return { i, el, natural, back, shade, T, start };
  });
  const cutY = (k: number, t: number) => { const c = camera(t); const b = bands[k].getBoundingClientRect(); return c.a + (b.bottom - a0) * c.z; };

  // ---- The dots ----
  const beads = net.beads.map(([x, y]) => ({ x: cover.x + x * cover.h, y: cover.y + y * cover.h }));
  const big = stage === 'counter' ? net.bead * cover.h : Math.max(6, H * 0.011);
  const press = document.querySelector('.fold-up')!.getBoundingClientRect();
  const starts: Spot[] = from ?? COLORS.map(() => ({ x: press.left + 16, y: press.top + press.height / 2, r: 5 }));
  const others = [0, 1, 2, 3, 4, 5].filter((i) => i !== mine);
  const FOLD = FLY + 0.43 + LONG + 0.02, SNAP = FOLD + 1.05, END = stage === 'counter' ? FOLD + 0.22 : SNAP + 0.75;
  const centre = { x: W / 2, y: H / 2 };
  const edge = (whole ? W * fit : W * fit) / 2 + 16;
  function dot(k: number, t: number): Spot {
    const S = starts[k];
    let p: Spot;
    if (whole) {
      // To the left end of its cut, along it, then off to where it comes to rest
      const cut0 = CUT + k * 0.05, y = cutY(k, Math.max(t, cut0));
      const c = inOut((t - cut0) / 0.42), g = inOut((t - k * 0.03) / cut0);
      p = { x: mix(mix(S.x, W / 2 - edge, g), W / 2 + edge, c), y: mix(S.y, y, g), r: mix(S.r, big * 0.8, g) };
    } else {
      // Out to the squares the page does not have
      const T = pieces[others[k]].T, g = inOut((t - 0.15 - k * 0.05) / 0.95);
      p = { x: mix(S.x, T.x + T.w / 2, g), y: mix(S.y, T.y + T.h / 2, g) - Math.sin(Math.PI * g) * 60, r: mix(S.r, big, g) };
    }
    const roll = (whole ? CUT + 0.46 + k * 0.05 : FLY + 0.35) + k * 0.03;
    if (stage === 'counter') {
      const e = out((t - roll) / 1.15), hop = Math.abs(Math.sin(e * Math.PI * 2.5)) * (1 - e) * 46;
      return { x: mix(p.x, beads[k].x, e), y: mix(p.y, beads[k].y, e) - hop, r: mix(p.r, big, e) };
    }
    // In space they circle the net, then drop into the cube as it closes
    const e = inOut((t - roll) / 1.1), a = (k / 5) * Math.PI * 2 + (t - roll) * 2.1, d = clamp((t - (SNAP - 0.5 + k * 0.05)) / 0.36) ** 2;
    const R = Math.min(W, H) * 0.46 * (1 - d);
    return { x: mix(p.x, centre.x + Math.cos(a) * R, e), y: mix(p.y, centre.y + Math.sin(a) * R * 0.72, e), r: mix(p.r, big * (1 - 0.6 * d), e) };
  }

  function place(p: (typeof pieces)[number], t: number): Frame & { lift: number } {
    const f = (t - p.start) / LONG, e = inOut(f), up = Math.sin(Math.PI * clamp(f)), T = p.T;
    let cx: number, cy: number, w: number, h: number, turn = 180 * soft((f - 0.08) / 0.8);
    if (p.el) {
      const c = camera(t), gap = whole ? (p.i - 2.5) * 13 * out((t - CUT - 0.3) / 0.4) : 0;
      const n = p.natural;
      cx = W / 2 + (n.x + n.w / 2 - W / 2) * c.z;
      cy = (whole ? c.a + (n.y - a0 + n.h / 2) * c.z : H / 2) + gap;
      w = n.w * c.z; h = n.h * c.z;
    } else {
      // Unfolds out of its dot
      const k = others.indexOf(p.i), d = dot(k, Math.min(t, FLY + 0.35));
      cx = d.x; cy = d.y; w = h = 4; turn = 90 + 90 * out(f / 0.85);
    }
    const grow = p.el ? e : out(f), lift = 1 + 0.24 * up;
    return {
      cx: mix(cx, T.x + T.w / 2, e), cy: mix(cy, T.y + T.h / 2, e) - up * H * 0.03,
      w: mix(w, T.w, grow) * lift, h: mix(h, T.h, grow) * lift, turn, tilt: up * (p.i % 2 ? 7 : -7), lift: up,
    };
  }

  // ---- Turn all of that into animations the browser can run by itself ----
  const running: Animation[] = [];
  const clean = () => {
    running.forEach((a) => a.cancel());
    tray.remove(); under.remove();
    sheet.style.visibility = '';
    for (const p of pieces) if (p.el) p.el.style.transformOrigin = p.el.style.clipPath = '';
  };
  const N = Math.ceil(END * 40), times = Array.from({ length: N + 1 }, (_, i) => (i / N) * END);
  const play = (el: Element, frames: Keyframe[]) => { const a = el.animate(frames, { duration: END * 1000, fill: 'both', easing: 'linear' }); a.pause(); running.push(a); };
  /** On show from `a` to `b` only. Animating `visibility`, or anything that starts out unseen, has Firefox repaint the whole
   *  page for every frame; this it can play by itself, as long as there is always a trace of it to draw. */
  const show = (el: Element, a: number, b = Infinity) => {
    const at = (t: number) => clamp(t / END), off = 0.001, k: Keyframe[] = [];
    if (a > 0) k.push({ opacity: off, offset: 0 }, { opacity: off, offset: at(a) });
    k.push({ opacity: 1, offset: a > 0 ? at(a) : 0 }, { opacity: 1, offset: at(b) });
    if (b < END) k.push({ opacity: off, offset: at(b) }, { opacity: off, offset: 1 });
    play(el, k);
  };
  const n2 = (v: number) => v.toFixed(2), n4 = (v: number) => v.toFixed(5);
  for (const p of pieces) {
    const path = times.map((t) => place(p, t)), g = p.natural, ox = g.x + g.w / 2, oy = g.y + g.h / 2;
    if (p.el) {
      if (!whole) p.el.style.clipPath = `inset(${n2(-top)}px 0 ${n2(sheet.offsetHeight + top - H)}px 0)`;
      p.el.style.transformOrigin = whole ? '50% 50%' : `${W / 2}px ${H / 2 - top}px`;
      play(p.el, path.map((f) => ({ transform: `translate3d(${n2(f.cx - ox)}px,${n2(f.cy - oy)}px,0) perspective(1100px) rotateZ(${n2(f.tilt!)}deg) rotateY(${n2(f.turn)}deg) scale(${n4(f.w / g.w)},${n4(f.h / g.h)})` })));
    }
    // Halfway through its turn the back takes over from the front. Until then it waits where that will be, so it is never out of view
    const half = p.el ? path.findIndex((f) => f.turn > 90) : Math.ceil((p.start / END) * N);
    if (p.el) show(p.el, 0, times[half]);
    show(p.back, times[half], stage === 'space' ? FOLD : Infinity);
    play(p.back, path.map((_, i) => path[Math.max(i, half)]).map((f) => ({ transform: `translate3d(${n2(f.cx - p.T.w / 2)}px,${n2(f.cy - p.T.h / 2)}px,0) perspective(1100px) rotateZ(${n2(f.tilt!)}deg) rotateY(${n2(f.turn - 180)}deg) scale(${n4(f.w / p.T.w)},${n4(f.h / p.T.h)})` })));
    if (p.shade) play(p.shade, path.map((f) => ({ opacity: n2(0.75 * Math.min(1, f.lift * 1.6)), transform: `translate3d(${n2(f.cx - 50 + 16 * f.lift)}px,${n2(f.cy - 50 + 34 * f.lift)}px,0) scale(${n4((f.w / 100) * 1.25 * Math.max(0.1, Math.abs(Math.cos((f.turn * Math.PI) / 180))))},${n4((f.h / 100) * 1.25)})` })));
  }
  // What the sheet was lying on. The camera pulls back from it with the page.
  const ground = add('folding-ground', under, 'img') as HTMLImageElement;
  ground.src = stage === 'counter' ? '/cube/counter.jpg' : '/cube/plate.jpg';
  const zoom = stage === 'counter' ? 1 : 1.15; // no larger than the window itself, and scaled up from there
  ground.style.cssText = `width:${cover.w}px;height:${cover.h}px;left:${cover.x}px;top:${cover.y}px;`;
  play(ground, times.map((t) => {
    const c = camera(t), z = stage === 'counter' ? c.z / fit : zoom * (1 + 0.35 * (1 - inOut(t / PULL))); // the sky is far away, so it hardly moves
    const y = stage === 'counter' ? c.a - (a1 * c.z) / fit : (H / 2) * (1 - z);
    return { transform: `translate(${n2((W / 2) * (1 - z) - (1 - z) * cover.x)}px,${n2(y - (1 - z) * cover.y)}px) scale(${n4(z)})` };
  }));
  // Where the header was, there is a strip of it on show at once. It fades in there, and out again on the way back
  play(under, [{ opacity: 0.001, offset: 0 }, { opacity: 1, offset: 0.3 / END }, { opacity: 1, offset: 1 }]);
  if (whole) for (let k = 0; k < 5; k++) {
    const line = add('folding-cut'), t0 = CUT + k * 0.05;
    line.style.cssText = `width:${edge * 2}px;background:${COLORS[k]};color:${COLORS[k]};left:${W / 2 - edge}px`;
    show(line, t0, t0 + 0.62);
    play(line, times.map((now) => { const t = Math.max(now, t0), a = inOut((t - t0) / 0.42), b = inOut((t - t0 - 0.2) / 0.42); return { transform: `translate3d(${n2(b * edge * 2)}px,${n2(cutY(k, t))}px,0) scaleX(${n4(Math.max(0.002, a - b))})` }; }));
  }
  let photo: HTMLImageElement | null = null;
  if (stage === 'counter') {
    // The film's first frame. By now it matches what is on show, so nobody can see it arrive.
    photo = add('folding-photo', tray, 'img') as HTMLImageElement;
    photo.src = '/cube/opening.jpg';
    play(photo, times.map((t) => ({ opacity: n4(soft((t - FOLD) / 0.18)) })));
  } else {
    const { q, eye } = at ?? pose(mine);
    const P = H / 2 / (TAN * Math.min(1, (1.6 * H) / W)), far = Math.hypot(...eye), u = P / far, S = SIDE * u;
    const box = add('folding-cube'), core = add('core', box);
    box.style.perspective = `${P}px`;
    core.style.cssText = `width:${S}px;height:${S}px;left:${W / 2 - S / 2}px;top:${H / 2 - S / 2}px`;
    const face = (i: number, parent: HTMLElement, edge = '') => { const hinge = add('hinge ' + edge, parent), f = add('face', hinge); f.style.backgroundPosition = `${i * 20}% 0`; return hinge; };
    face(0, core);
    const right = face(1, core, 'r'), back = face(2, right, 'r'), left = face(3, core, 'l'), up = face(4, core, 'u'), down = face(5, core, 'd');
    // Hinges rise one after another; the last one snaps shut
    const hinge = (el: HTMLElement, axis: 'X' | 'Y', sign: number, wait: number) => play(el, times.map((t) => ({ transform: `rotate${axis}(${n2(sign * 90 * land((t - FOLD - wait) / 0.72))}deg)` })));
    hinge(left, 'Y', -1, 0); hinge(right, 'Y', 1, 0.08); hinge(up, 'X', 1, 0.14); hinge(down, 'X', -1, 0.2); hinge(back, 'Y', 1, 0.3);
    // The live cube's camera looks a little down at it. In CSS, y points down, so turns about x and z change sign.
    const seenAt = qmul(axisAngle([1, 0, 0], Math.atan2(eye[1], eye[2])), qmul(axisAngle([0, 1, 0], -Math.atan2(eye[0], eye[2])), q)), turned: Quat = [-seenAt[0], seenAt[1], -seenAt[2], seenAt[3]];
    play(core, times.map((t) => {
      const e = inOut((t - FOLD) / (SNAP - FOLD)), m = compose([0, 0, 0], slerp([0, 0, 0, 1], turned, e)), g = mix(s / S, 1, e);
      // From lying flat around the middle of the net to turning about the middle of the cube
      const x = -0.5 * s * (1 - e), y = 0, z = (S / 2) * e;
      const pop = 1 + 0.05 * Math.sin(Math.PI * clamp((t - SNAP + 0.12) / 0.3));
      return { transform: `translate3d(${n2(x)}px,${n2(y)}px,0) matrix3d(${m.map(n4)}) scale3d(${n4(g * pop)},${n4(g * pop)},${n4(g * pop)}) translateZ(${n2(z)}px)` };
    }));
    show(box, FOLD);
    // A wave of light leaves the cube as it shuts, and what it passes over is the live scene
    photo = add('folding-photo', tray, 'img') as HTMLImageElement;
    photo.src = at ? sessionStorage.getItem('cube-photo')! : arrival(mine);
    const reachAll = Math.hypot(W, H) / 2 + 80;
    const wave = add('folding-wave');
    const spread = (t: number) => inOut((t - SNAP + 0.02) / 0.72) * reachAll;
    show(photo, SNAP - 0.02); show(wave, SNAP - 0.02);
    play(photo, times.map((t) => ({ clipPath: `circle(${n2(spread(t))}px at 50% 50%)` })));
    play(wave, times.map((t) => ({ transform: `translate(${W / 2 - 500}px,${H / 2 - 500}px) scale(${n4(spread(t) / 480)})` })));
  }
  COLORS.forEach((c, k) => {
    const el = add('folding-dot');
    el.style.setProperty('--c', c);
    show(el, 0, stage === 'space' ? SNAP - 0.14 + k * 0.05 : Infinity);
    play(el, times.map((t) => { const d = dot(k, t); return { transform: `translate3d(${n2(d.x - 20)}px,${n2(d.y - 20)}px,0) scale(${n4(d.r / 20)})` }; }));
  });
  if (stage === 'counter' && photo) tray.append(photo);
  tidy = clean;
  document.body.prepend(under);
  document.body.append(tray);
  const ready = Promise.all([...under.querySelectorAll('img'), ...tray.querySelectorAll('img')].map((i) => i.decode().catch(() => {}))).then(() => true);
  if (!(await Promise.race([ready, wait(2500)]))) { clean(); throw new Error('its pictures are taking too long'); }

  return {
    running, end: END * 1000, snap: SNAP * 1000, gone: (FOLD + 0.1) * 1000, photo, tray, under, clean,
  };
}
const hold = (e: Event) => e.preventDefault();
const hush = (on: boolean) => {
  for (const t of ['wheel', 'touchmove', 'keydown'] as const) on ? addEventListener(t, hold, { passive: false }) : removeEventListener(t, hold);
};
const lock = (on: boolean) => { document.documentElement.classList.toggle('folding', on); hush(on); };

let made: Awaited<ReturnType<typeof build>> | null = null, busy = false, run = 0;
/** Takes away what `build` put on the page, from the moment it is there: Back can come before its pictures are ready */
let tidy: (() => void) | null = null;
/** Something is folding or unfolding right now, or is about to */
export const inMotion = () => busy || document.documentElement.classList.contains('unfolding');
/** Fold this page up and go to the cube. `dots` is where the five dots are now, if the page has them. */
export async function fold(dots: (() => Spot[]) | null = null) {
  if (busy) return;
  busy = true;
  const mine = ++run, left = () => run !== mine; // gone to another page halfway: coming back must not carry on with this
  dispatchEvent(new Event('fold-away')); // the song fades out (Player.astro)
  const first = opens(), to = '/cube' + location.pathname;
  if (still()) return void (location.href = to);
  // There are a few seconds of folding ahead: enough to get the next page. Not the film as well: a second request for a file that
  // is still on its way waits until the first one is done
  const next = document.createElement('link'); next.rel = 'prefetch'; next.href = to; document.head.append(next);
  await Promise.race([prepare(), wait(1500)]);
  if (left()) return;
  hush(true);
  await before.fold?.();
  if (left()) return;
  const from = dots?.() ?? null;
  dispatchEvent(new Event('fold-start')); // everything on the page finishes appearing
  lock(true);
  try {
    const got = await build(first ? 'counter' : 'space', from, null);
    await wait(30);
    if (left()) return got.clean();
    made = got;
    const rate = first ? 1 : 1.18, moves = [...made.running];
    made.running.forEach((a) => { a.playbackRate = rate; a.play(); });
    if (!first && made.photo) {
      setTimeout(() => { if (!left()) document.getElementById('sheet')!.style.visibility = 'hidden'; }, made.gone / rate); // all of it is on the cube by now
      // The camera is moving in before the next page is there, and that page picks it up from here (CubeStage.astro, then cube/site.ts)
      const delay = made.snap / rate, ms = 6000, sizes = Array.from({ length: 61 }, (_, i) => `scale(${push(i / 10).toFixed(5)})`);
      made.running.push(made.photo.animate({ transform: sizes }, { delay, duration: ms, fill: 'both' }));
      try { sessionStorage.setItem('arriving-push', JSON.stringify({ at: Date.now() + delay, ms, sizes })); } catch {}
    }
    await Promise.race([Promise.all(moves.map((a) => a.finished)), wait(made.end / rate + 900)]);
  } catch (e) { if (!left()) console.warn('The fold did not run', e); }
  const end = await Promise.race([last(), wait(300).then(() => null)]);
  if (left()) return;
  try { sessionStorage.setItem(first ? 'play-opening' : 'folding', '1'); if (end) sessionStorage.setItem('arriving', end); } catch {}
  location.href = to;
}
/** Coming back from the cube: the same thing, backwards. The picture of the cube is already on show (see FlatLayout). */
export async function unfold() {
  const cover = document.getElementById('unfolding');
  if (!cover) return;
  const mine = ++run, left = () => run !== mine;
  try {
    const at = JSON.parse(sessionStorage.getItem('cube-pose')!);
    busy = true;
    lock(true);
    await Promise.race([Promise.all([document.fonts.ready, ...['/cube/plate.jpg', '/cube/sides.webp'].map(picture)]), wait(3000)]);
    dispatchEvent(new Event('fold-start'));
    await wait(30);
    // On Home the lights end up hanging over the page, ready to go again
    const W = innerWidth, H = innerHeight, rest = document.querySelector('.home') ? [[0.9, 0.24], [0.07, 0.42], [0.8, 0.7], [0.96, 0.52], [0.14, 0.86]].map(([x, y]) => ({ x: x * W, y: y * H, r: 11 })) : null;
    const got = await build('space', rest, at);
    if (left()) return got.clean();
    made = got;
    if (rest) dispatchEvent(new CustomEvent('lights-at', { detail: rest }));
    const rate = 1.18;
    made.running.forEach((a) => { a.currentTime = got.end; a.playbackRate = -rate; });
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    if (left()) return;
    document.documentElement.classList.remove('unfolding');
    cover.remove();
    made.running.forEach((a) => a.play());
    setTimeout(() => { if (!left()) document.documentElement.classList.add('landing'); }, made.end / rate - 380); // the header comes back as the page arrives
    await Promise.race([Promise.all(made.running.map((a) => a.finished)), wait(made.end / rate + 900)]);
  } catch (e) { if (!left()) console.warn('The cube did not unfold', e); }
  if (left()) return;
  try { sessionStorage.removeItem('cube-photo'); sessionStorage.removeItem('cube-pose'); } catch {}
  document.documentElement.classList.remove('unfolding');
  cover.remove();
  made?.clean(); made = null;
  lock(false);
  document.documentElement.classList.remove('landing');
  busy = false;
  dispatchEvent(new Event('unfolded'));
}
/** The Back button can bring this page back as it was left: folded, or halfway there. */
addEventListener('pagehide', () => run++);
addEventListener('pageshow', (e) => { if (e.persisted && busy) {
  tidy?.(); made = null; busy = false; lock(false);
  document.documentElement.classList.remove('unfolding', 'landing'); document.getElementById('unfolding')?.remove();
  dispatchEvent(new Event('unfolded'));
} });
