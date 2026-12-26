// The site as a cube. Each workspace is one side; the pages themselves are the
// surface, turned with CSS transforms. The Blender scene (scene.ts) is loaded
// afterwards and follows the same pose, so the pages work without it.
import {
  angleBetween, axisAngle, clamp, compose, mix, move, mul, pitchYaw, qinv, qmul, scale, slerp, smooth, view,
  type Mat, type Quat, type Vec,
} from './math';
import { MARGIN, PAGE, SPOTS, TILE } from './panes';

export type Mode = 'page' | 'out' | 'under' | 'puzzle';
export interface Pose {
  q: Quat;
  size: Vec; // the box in scene units: a 4×4×4 cube, or the shape of the window up close
  eye: Vec;
  at: Vec;
  dom: number; // how much of the live page shows over the rendered side
  lift: number; // how far the panes stand off the surface
  page: number; // 1 when a page fills the window
  ring?: number; // 1 when the ring has moved out of view
  live?: number; // the side whose live page is showing
}
/** What the Blender scene has to provide. */
export interface Scene {
  frame(pose: Pose, dt: number, busy: boolean, tiles?: TileState): void;
  resize(): void;
  hit(x: number, y: number): { side: number; tile: number | null; prop: string | null } | null;
  hover(tile: number | null): void;
  [key: string]: any;
}

/** How each pane is standing: pressed in or raised, and how far it has opened over the page. */
export interface TileState { raise: number[]; open: number[]; focus: number; tilt: [number, number] }

const PI = Math.PI;
export const SIDE_NAMES = ['Home', 'Projects', 'Blog', 'Building', 'About', 'Underside'];
/** Outward turn of each side: front, right, back, left, top, bottom. */
export const SIDES: Quat[] = [
  [0, 0, 0, 1], axisAngle([0, 1, 0], PI / 2), axisAngle([0, 1, 0], PI), axisAngle([0, 1, 0], -PI / 2),
  axisAngle([1, 0, 0], -PI / 2), axisAngle([1, 0, 0], PI / 2),
];
const FACE_ON = SIDES.map(qinv);
// A page covers this much of its side; the rest is the frame.
const GRID = (1200 - MARGIN * 2) / 1200;
// How far a page stands off the frame when you are on it, and the glass above its tray.
const REST = 0.1, GLASS = 0.002;
/** An open pane stands this much further forward, clear of the panes behind it. */
export const OPEN = 0.17;
const FOV = 0.286745; // tan(16°)
const S = 4;

const prefersStill = matchMedia('(prefers-reduced-motion: reduce)');
const inOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

export interface CubeOptions {
  viewport: HTMLElement;
  rooms: HTMLElement[];
  start: number;
  onMode?: (mode: Mode, side: number) => void;
  onFacing?: (side: number) => void;
  onLanded?: (side: number) => void;
  onLeave?: () => void;
}

export function createCube(o: CubeOptions) {
  const root = document.documentElement;
  let mode: Mode = 'page';
  let side = o.start;
  let yaw = -0.62, pitch = 0.3, spin = 0, clock = 0, facing = -1;
  let dragging = false, dragged = 0, hoverAim: number | null = null;
  let lean: [number, number] = [0, 0];
  let from: Pose, pose: Pose;
  let t = 1, length = 1, bump = 0, moving = false, raf = 0, last = 0;
  let scene: Scene | null = null;
  let k = 200, P = 1500, W = 0, H = 0, box = new DOMRect();
  let held = false; // the film is playing
  let ease = 1; // the next move takes this many times as long
  let gliding = false; // it is already on its way, so it does not start from a standstill
  let filmed = false; // standing where the film's camera stands, also in a tall window
  let sink = 0; // the puzzle sits a little higher, clear of its buttons
  const panes = SPOTS.map((s) => document.getElementById(s.id)!);
  let inked = false; // the text is drawn on the glass as well
  // With the scene running the live page never travels: redrawing its text in 3D on every frame is what makes a move
  // stutter. The cube has the same text on its glass, so that does the moving and the page is there when it stops.
  const live = { side: o.start, a: 1 };
  const tiles: TileState = { raise: SPOTS.map(() => 0), open: SPOTS.map(() => 0), focus: TILE[SPOTS.find((s) => s.side === o.start)!.id], tilt: [0, 0] };
  const opening = SPOTS.map(() => ({ t: 0, to: 0, wait: 0, done: [] as (() => void)[] }));
  let over = -1, pressed = -1, aim: [number, number] = [0, 0], stirred = 0, skipped = 0, painted = '';
  /** The page stays part of the live cube, except on phones or before the scene has loaded. */
  const deep = () => Boolean(scene) && !phone();

  const phone = () => W <= 860;
  const still = () => prefersStill.matches;

  // ---- Poses ----
  function measure() {
    W = innerWidth;
    H = innerHeight;
    if (phone()) {
      const top = Math.max(0, document.querySelector('.fp-bar')?.getBoundingClientRect().bottom ?? 0);
      box = new DOMRect(12, top + 12, W - 24, H - top - 24);
    } else {
      box = o.viewport.getBoundingClientRect();
    }
    P = H / 2 / (FOV * Math.min(1, (1.6 * H) / W));
    k = Math.sqrt(box.width * box.height) / (S * GRID);
  }
  const near = (): [number, number] => [box.width / k / GRID, box.height / k / GRID];

  function facePose(i: number): Pose {
    const [a, b] = near();
    const size: Vec = i >= 4 ? [a, b, b] : [a, b, a];
    const half = i >= 4 ? size[1] / 2 : i % 2 ? size[0] / 2 : size[2] / 2;
    // Look straight at the side, shifted so it lands exactly on the page area.
    const x = (W / 2 - (box.left + box.width / 2)) / k;
    const y = (box.top + box.height / 2 - H / 2) / k;
    if (!deep()) return { q: FACE_ON[i], size, eye: [x, y, half + P / k], at: [x, y, 0], dom: 1, lift: 0, page: 1 };
    // Lean with the pointer, turning about the middle of the page rather than of the cube.
    const lean = pitchYaw(tiles.tilt[1], tiles.tilt[0]);
    const r = half + REST + GLASS + Math.max(...tiles.open) * OPEN;
    const c: Vec = [2 * (lean[0] * lean[2] + lean[1] * lean[3]) * r, 2 * (lean[1] * lean[2] - lean[0] * lean[3]) * r, (1 - 2 * (lean[0] ** 2 + lean[1] ** 2)) * r];
    return { q: qmul(lean, FACE_ON[i]), size, eye: [x + c[0], y + c[1], c[2] + P / k], at: [x + c[0], y + c[1], c[2] - 1], dom: inked ? 0 : 1, lift: REST, page: 1 };
  }
  function farPose(): Pose {
    const bob = still() ? 0 : 1;
    const q = pitchYaw(pitch + Math.sin(clock * 0.5) * 0.05 * bob, yaw, Math.sin(clock * 0.37) * 0.06 * bob);
    const wide = W / H;
    const reach = wide < 0.9 && !filmed ? 15.6 / Math.min(1, wide * 1.32) : 14.889;
    const eye: Vec = [lean[0] * 1.6, 0.564 - lean[1] * 1.1, reach];
    // Without the Blender scene the live pages stay on the box, in the window's shape.
    const [a, b] = near();
    const bare = !scene;
    const drop = sink;
    return { q, size: bare ? [a, b, a] : [S, S, S], eye: bare ? [eye[0], eye[1], reach * 1.25]  : [eye[0], eye[1] - drop, eye[2]], at: [0, -drop, 0], dom: bare ? 1 : 0, lift: bare ? 0.06 : REST, page: 0 };
  }
  // The machine film's own camera: it drifts in from the closed doors to the burner. Frame 0 is the live view.
  const IN = 3.95;
  function filmEye(): Vec {
    const out = S / 2 / FOV / Math.min(1, (W / H) * 1.02) * 1.12;
    const x = clamp((reel - 30) / 88), e = x * x * x * (x * (x * 6 - 15) + 10), a = (2 * PI * (reel - 120)) / 60 * x;
    return [0.035 * Math.sin(a) * x, -0.1 * x + 0.02 * Math.cos(a) * x, out + (IN - out) * e];
  }
  let reel = 0;
  function underPose(): Pose {
    const [x, y, z] = filmEye();
    return { q: FACE_ON[5], size: [S, S, S], eye: [x, y, 2 + z], at: [x, y, 0], dom: 0, lift: REST, page: 0, ring: 1 };
  }
  const goal = (): Pose => (mode === 'page' ? facePose(side) : mode === 'under' ? underPose() : farPose());

  const lerpVec = (a: Vec, b: Vec, e: number) => a.map((v, i) => mix(v, b[i], e)) as Vec;
  function blend(a: Pose, b: Pose, x: number): Pose {
    const g = x ** 0.85, e = gliding ? g * g * (3 - 2 * g) : inOut(x), hump = Math.sin(PI * e) ** 1.0;
    const eye = lerpVec(a.eye, b.eye, e);
    eye[2] += bump * hump;
    // Live pages hand over to the rendered sides early on the way out, late on the way in.
    const d = b.dom > a.dom ? smooth(e, 0.92, 0.995) : smooth(e, 0.02, 0.18);
    return {
      q: slerp(a.q, b.q, e), size: lerpVec(a.size, b.size, e), eye, at: lerpVec(a.at, b.at, e),
      dom: mix(a.dom, b.dom, d), lift: mix(a.lift, b.lift, e) + (bump ? 0.1 * hump : 0), page: mix(a.page, b.page, e), ring: mix(a.ring ?? 0, b.ring ?? 0, e),
    };
  }

  // ---- Drawing ----
  const flat: Mat = scale(1, 1, 1);
  /** How much of a pane shows: an open one fades in on its way forward. */
  const seen = (i: number) => String(+(live.a * (panes[i].classList.contains('big') && SPOTS[i].id !== 'post' ? smooth(tiles.open[i], 0.36, 0.86) : 1)).toFixed(3));
  const put = (el: HTMLElement, k: 'visibility' | 'opacity' | 'clipPath', v: string) => { if (el.style[k] !== v) el.style[k] = v; };
  function paintPages(p: Pose) {
    const flying = deep();
    if (flying && (mode !== 'page' || moving)) {
      // It stays where it was for the moment it takes to go. The cube has hardly moved by then
      o.rooms.forEach((el, i) => put(el, 'visibility', live.a > 0 && i === live.side ? 'visible' : 'hidden'));
      if (live.a > 0) SPOTS.forEach((s, i) => { if (s.side === live.side) put(panes[i], 'opacity', seen(i)); });
      return;
    }
    const show = p.dom > 0.004;
    const persp = flat.slice();
    persp[11] = -1 / P;
    const cam = mul(mul(persp, mul(move(0, 0, P), scale(k, -k, k))), view(p.eye, p.at));
    const body = mul(cam, compose([0, 0, 0], p.q));
    o.rooms.forEach((el, i) => {
      if ((!show && !flying) || (flying && (i !== side || inked))) { el.style.visibility = 'hidden'; return; }
      const n = i >= 4 ? p.size[1] : i % 2 ? p.size[0] : p.size[2];
      const w = i >= 4 ? p.size[0] : i % 2 ? p.size[2] : p.size[0];
      const h = i >= 4 ? p.size[2] : p.size[1];
      const turned = qmul(p.q, SIDES[i]);
      // Is this side turned towards the camera?
      const m = mul(body, mul(compose([0, 0, 0], SIDES[i]), move(0, 0, n / 2 + (flying ? GLASS : 0))));
      const normal: Vec = [2 * (turned[0] * turned[2] + turned[1] * turned[3]), 2 * (turned[1] * turned[2] - turned[0] * turned[3]), 1 - 2 * (turned[0] ** 2 + turned[1] ** 2)];
      const c: Vec = normal.map((v) => (v * n) / 2) as Vec;
      const towards = normal[0] * (p.eye[0] - c[0]) + normal[1] * (p.eye[1] - c[1]) + normal[2] * (p.eye[2] - c[2]);
      if (towards <= 0.02) { el.style.visibility = 'hidden'; return; }
      const pw = phone() ? box.width : PAGE, ph = phone() ? box.height : PAGE;
      const sx = (w * GRID) / pw, sy = (h * GRID) / ph;
      const full = mul(mul(move(W / 2 - box.left, H / 2 - box.top, 0), m), mul(scale(sx, -sy, 1 / k), move(-pw / 2, -ph / 2, 0)));
      el.style.visibility = 'visible';
      el.style.opacity = flying ? '' : String(p.dom);
      el.style.zIndex = String(Math.round(towards * 10));
      el.style.transform = `matrix3d(${full.map((v) => +v.toFixed(7)).join(',')})`;
    });
    if (!flying) return void root.style.setProperty('--lift', `${(p.lift * k).toFixed(2)}px`);
    SPOTS.forEach((s, i) => {
      if (s.side !== side) return;
      const e = tiles.open[i], z = (p.lift + tiles.raise[i] + e * OPEN + Math.sin(PI * e) * 0.42) * k;
      const el = panes[i];
      if (!el.classList.contains('big')) {
        el.style.transform = `translateZ(${z.toFixed(2)}px)`;
        put(el, 'opacity', live.a < 1 ? seen(i) : '');
        put(el, 'clipPath', '');
        if (s.id === 'post' && el.style.width) grow(el, 0);
        return;
      }
      if (s.id === 'post') {
        // The article never goes away: its pane widens and its words get bigger.
        el.style.transform = `translateZ(${z.toFixed(2)}px)`;
        put(el, 'opacity', seen(i));
        put(el, 'clipPath', '');
        grow(el, e);
        return;
      }
      // An open pane is as wide as the page; shrink it back into its tray.
      const [x, y, w, h] = s.rect;
      const g = mix(w, PAGE, e) / PAGE;
      el.style.transform = `translate3d(${(x * (1 - e)).toFixed(2)}px, ${(y * (1 - e)).toFixed(2)}px, ${z.toFixed(2)}px) scale(${g.toFixed(5)})`;
      put(el, 'opacity', seen(i));
      // The 3D picture makes the trip, and the page's own one takes over once it has stopped.
      // On another picture of the gallery there is nothing to match, so that one fades.
      const first = !/^\s*([2-9]|\d\d)/.test(el.querySelector('.fp-gal-count')?.textContent ?? '');
      el.style.setProperty('--pic', first ? (e > 0.9995 ? '1' : '0') : smooth(e, 0.8, 0.98).toFixed(3));
      const cut = PAGE - mix(h, PAGE, e) / g;
      const clip = cut > 0.5 ? `inset(0 0 ${cut.toFixed(1)}px 0)` : '';
      put(el, 'clipPath', clip);
    });
  }

  let grown = 1, tallWords = 0;
  // Asking for this while the pane is moving would lay the whole post out again for every frame
  { const words = document.querySelector<HTMLElement>('#post .fp-in > *'); if (words) new ResizeObserver(() => { tallWords = words.offsetHeight; }).observe(words); }
  function grow(pane: HTMLElement, e: number) {
    const scroller = pane.querySelector<HTMLElement>('.fp-in')!;
    const by = mix(1, 1.25, e), at = scroller.scrollTop / grown;
    pane.style.width = e ? `${mix(SPOTS[TILE.post].rect[2], PAGE, e).toFixed(2)}px` : '';
    pane.style.setProperty('--by', by.toFixed(5));
    pane.style.setProperty('--extra', `${(tallWords * (by - 1)).toFixed(1)}px`);
    if (by !== grown && at) scroller.scrollTop = at * by;
    grown = by;
  }

  const gizmo = document.querySelector<HTMLElement>('.cube-mini-body');
  function paintGizmo(p: Pose) {
    if (gizmo) {
      // Always a little from above and to one side, so it reads as a cube
      const m = compose([0, 0, 0], qmul(pitchYaw(0.5, -0.6), p.q));
      // y points down in CSS
      gizmo.style.transform = `matrix3d(${[m[0], -m[1], m[2], 0, -m[4], m[5], -m[6], 0, m[8], -m[9], m[10], 0, 0, 0, 0, 1].map((v) => +v.toFixed(4)).join(',')})`;
    }
    let best = 0, top = -2;
    SIDES.forEach((s, i) => {
      const q = qmul(p.q, s);
      const z = 1 - 2 * (q[0] ** 2 + q[1] ** 2);
      if (z > top) { top = z; best = i; }
    });
    if (best !== facing) {
      facing = best;
      gizmo?.querySelectorAll('i').forEach((el, i) => el.classList.toggle('on', i === best));
      o.onFacing?.(best);
    }
  }

  // ---- Clock ----
  function frame(now: number) {
    raf = 0;
    // A frame can carry a time from just before the move began. Then nothing has happened yet, and a step of zero would end it
    if (now <= last) return void wake();
    const resting = mode === 'page' && !moving;
    // With nobody touching anything, space still drifts by, at half the frame rate and then not at all.
    const quiet = now - stirred;
    if (resting && !stirring && !inked && quiet > 1500 && (skipped = 1 - skipped)) return void wake();
    const dt = Math.min((now - last) / 1000, 0.05);
    last = now;
    step(dt);
    if (moving || mode !== 'page' || stirring || inked || (deep() && !still() && quiet < 45000)) wake();
  }
  let stirring = false; // something on the page is still moving
  function springs(dt: number) {
    const snap = still() || dt === 0;
    stirring = false;
    const ease = (now: number, want: number, rate: number) => {
      const d = want - now;
      if (snap || Math.abs(d) < 0.00004) return want;
      stirring = true;
      return now + d * (1 - Math.exp(-dt * rate));
    };
    const reading = opening.some((v) => v.to) || side === 2 ? 0.45 : 1;
    const on = mode === 'page' && !still() ? reading : 0;
    tiles.tilt[0] = ease(tiles.tilt[0], aim[0] * on, 5);
    tiles.tilt[1] = ease(tiles.tilt[1], aim[1] * on, 5);
    SPOTS.forEach((s, i) => {
      const here = mode === 'page' && s.side === side && !opening[i].to;
      const want = here ? (tiles.focus === i ? 0.035 : 0) + (over === i ? 0.012 : 0) - (pressed === i ? 0.04 : 0) : 0;
      tiles.raise[i] = ease(tiles.raise[i], want, 13);
      const v = opening[i];
      if (v.t !== v.to) {
        stirring = true;
        if (v.wait > 0 && !snap) { v.wait -= dt; return; }
        v.t = snap ? v.to : clamp(v.t + (Math.sign(v.to - v.t) * dt) / 0.64);
        if (Math.abs(v.t - v.to) < 0.001) v.t = v.to;
        tiles.open[i] = v.t ** 3 * (v.t * (6 * v.t - 15) + 10);
        if (v.t === v.to) v.done.splice(0).forEach((f) => f());
      }
    });
  }
  /** The live page goes as soon as the camera sets out, and comes back once it has arrived. */
  function handOver(dt: number) {
    const here = mode === 'page' && !moving && !inked;
    if (here && live.side !== side) { live.side = side; live.a = 0; }
    const step = dt === 0 || still() ? 1 : dt / (here ? 0.14 : 0.09);
    live.a = clamp(live.a + (here ? step : -step));
    if (live.a > 0 && live.a < 1) stirring = true;
    pose.dom = live.a;
    pose.live = live.side;
  }
  /** Put each tray where its pane already is. On a phone the page itself fills the window, so its tray stays shut. */
  const seat = () => opening.forEach((v, i) => { if (v.t === v.to) tiles.open[i] = deep() ? v.t : 0; });
  function step(dt: number) {
    clock += dt;
    if (deep()) springs(dt);
    const low = mode === 'puzzle' ? 0.42 : 0;
    sink = still() ? low : sink + (low - sink) * (1 - Math.exp(-dt * 5));
    if (mode === 'out' && !still()) {
      spin *= Math.exp(-dt * 3);
      if (hoverAim !== null) aimAt(hoverAim, dt);
      else if (!dragging && t >= 1) yaw += dt * (0.12 + spin);
    } else if (mode === 'out' && hoverAim !== null) aimAt(hoverAim, 9); // no turning on the way, but it does get there
    if (moving) {
      t = Math.min(1, t + dt / length);
      pose = t < 1 ? blend(from, goal(), t) : goal();
      if (t >= 1) { moving = gliding = filmed = false; settle(); }
    } else pose = goal();
    if (deep()) handOver(dt);
    if (mode !== 'page' || moving) { painted = ''; paintPages(pose); }
    else if (deep()) rest();
    paintGizmo(pose);
    scene?.frame(pose, dt, moving, tiles);
  }
  /** At rest on a page: only touch the document when something has moved. */
  function rest() {
    const now = `${side}|${live.a}|${tiles.tilt.map((v) => v.toFixed(5))}|${tiles.raise.map((v) => v.toFixed(4))}|${tiles.open.map((v) => v.toFixed(4))}|${box.width}|${W}|${H}`;
    if (now === painted) return;
    painted = now;
    paintPages(pose);
  }
  const wake = () => { if (!raf && !held) { raf = requestAnimationFrame(frame); } };
  const stir = () => { stirred = performance.now(); if (!raf) last = stirred - 16; wake(); };

  function aimAt(i: number, dt: number) {
    const wantYaw = i < 4 ? -i * (PI / 2) - 0.32 : yaw;
    const wantPitch = i === 4 ? 1.05 : i === 5 ? -1.05 : 0.24;
    let d = (wantYaw - yaw) % (2 * PI);
    if (d > PI) d -= 2 * PI;
    if (d < -PI) d += 2 * PI;
    const e = 1 - Math.exp(-dt * 5);
    yaw += d * e;
    pitch += (wantPitch - pitch) * e;
  }

  // ---- Moves ----
  let scrolled = 0;
  function lift3d(from = window.scrollY) {
    // Leave normal page flow: every side takes the window's size and joins the cube.
    if (deep() || root.classList.contains('cube-3d')) return void measure();
    measure();
    scrolled = from;
    root.style.setProperty('--room-w', `${phone() ? box.width : PAGE}px`);
    root.style.setProperty('--room-h', `${phone() ? box.height : PAGE}px`);
    root.style.setProperty('--room-x', `${box.left}px`);
    root.style.setProperty('--room-y', `${box.top}px`);
    root.classList.add('cube-3d');
    root.style.setProperty('--room-s', `${phone() ? scrolled : 0}px`);
    if (phone()) o.rooms[side].scrollTop = scrolled;
  }
  function settle() {
    if (mode !== 'page') return;
    if (root.classList.contains('cube-3d')) {
      root.classList.remove('cube-3d');
      o.rooms.forEach((el) => {
        el.style.transform = el.style.opacity = el.style.visibility = el.style.zIndex = '';
        el.scrollTop = 0;
      });
    }
    painted = '';
    if (deep()) rest();
    else panes.forEach((el) => { el.style.transform = el.style.opacity = el.style.clipPath = el.style.width = ''; el.style.removeProperty('--by'); });
    o.onLanded?.(side);
    stir();
  }
  function begin(seconds: number, pull: number) {
    if (!pose) { measure(); pose = facePose(side); }
    from = { ...pose };
    t = 0;
    bump = pull;
    length = still() ? 0.001 : seconds * ease;
    ease = 1;
    moving = true;
    last = performance.now();
    wake();
  }

  function turn(to: number, instant = false, from?: number) {
    const was = mode;
    if (mode === 'page' && side === to && !moving) return;
    if (instant || held) {
      side = to;
      mode = 'page';
      measure();
      pose = facePose(to);
      moving = false;
      t = 1;
      live.side = to;
      live.a = 1;
      pose.live = to;
      settle();
      scene?.frame(pose, 0, false, tiles);
      paintGizmo(pose);
      if (was !== 'page') o.onMode?.(mode, side);
      return;
    }
    o.onLeave?.();
    lift3d(from);
    if (!pose || (mode === 'page' && !moving)) pose = facePose(side);
    side = to;
    mode = 'page';
    const far = angleBetween(pose.q, FACE_ON[to]);
    if (was === 'page') begin(0.78 + 0.3 * (far / PI), (0.3 * P + 0.26 * box.width) / k);
    else begin(1.05, 0);
    if (was !== 'page') o.onMode?.(mode, side);
  }
  function zoomOut(towards = side) {
    if (mode === 'out') return;
    const was = mode;
    o.onLeave?.();
    lift3d();
    if (!pose || (was === 'page' && !moving)) pose = facePose(side);
    if (towards < 4) yaw = -towards * (PI / 2) - 0.5;
    pitch = towards === 4 ? 0.95 : 0.3;
    spin = 0;
    hoverAim = null;
    mode = 'out';
    begin(1.15, 0);
    o.onMode?.(mode, side);
  }
  function under() {
    lift3d();
    if (!pose || (mode === 'page' && !moving)) pose = facePose(side);
    mode = 'under';
    begin(1.2, 0);
    o.onMode?.(mode, 5);
  }

  measure();
  pose = facePose(side);
  paintGizmo(pose);

  const api = {
    get mode() { return mode; },
    get side() { return side; },
    get facing() { return facing; },
    /** How the cube is turned, and where it is seen from. */
    get stand() { return { q: pose.q, eye: pose.eye }; },
    get moving() { return moving; },
    /** Nothing on the page is on its way anywhere. */
    get settled() { return mode === 'page' && !moving && opening.every((v) => v.t === v.to); },
    get scene() { return scene; },
    get held() { return held; },
    turn, zoomOut, under,
    zoomIn(to?: number) { const i = to ?? (facing > 4 ? side : facing); turn(i); return i; },
    /** Rotate the zoomed-out cube by a drag. */
    drag(dx: number, dy: number) {
      const now = performance.now(), took = clamp((now - dragged) / 1000, 0.004, 0.1);
      dragged = now;
      dragging = true;
      hoverAim = null;
      yaw += dx * 0.008;
      spin += ((dx / took) * 0.0067 - spin) * (1 - Math.exp(-took / 0.035)); // as fast as the hand, however often it reports
      pitch = clamp(pitch + dy * 0.006, -1.3, 1.3);
      wake();
    },
    /** `halt`, or a hand that held still first: it stays where it was let go */
    drop(halt = false) { dragging = false; if (halt || performance.now() - dragged > 90) spin = 0; },
    grab() { dragged = performance.now(); },
    nudge(dx: number, dy: number) {
      const now = facing;
      if (dy) return void (hoverAim = dy < 0 ? 4 : now === 4 ? side : 5);
      const ring = now < 4 ? now : side < 4 ? side : 0;
      hoverAim = (ring + dx + 4) % 4;
    },
    aim(i: number | null) { hoverAim = i; wake(); },
    lean(x: number, y: number) { lean = [x, y]; },
    orient: (y: number, p: number) => { yaw = y; pitch = p; },
    angles: () => ({ yaw, pitch }),
    set(next: Mode) { mode = next; o.onMode?.(next, side); wake(); },
    /** The next move is a slower one. */
    slowly(times: number) { ease = times; gliding = true; },
    /** Stop drawing while the film covers the window; start again from an exact pose. */
    hold(on: boolean) { held = on; if (!on) { last = performance.now(); wake(); } },
    /** Zoomed out with this side towards you, exactly where a folded page leaves the cube (scripts/fold.ts). */
    arriveAt(n: number) {
      scene?.begin();
      this.startOut(n < 4 ? -n * (PI / 2) - 0.5 : -0.5, n === 4 ? 0.95 : 0.3);
    },
    get pose() { return pose; },
    startOut(y: number, p: number, film = false) {
      lift3d();
      filmed = film;
      mode = 'out';
      yaw = y;
      pitch = p;
      clock = 0;
      moving = false;
      t = 1;
      live.a = 0;
      pose = farPose();
      o.onMode?.(mode, side);
    },
    attach(s: Scene) {
      scene = s;
      seat(); // a project opened by its own address was open before there was a scene
      if (mode !== 'page' || moving) { from = { ...pose }; begin(0.8, 0); }
      else { pose = facePose(side); s.frame(pose, 0, false, tiles); if (deep()) rest(); stir(); }
    },
    /** Pointer position from the middle of the window, -1 to 1. */
    look(x: number, y: number) { aim = [x * 0.075, y * 0.058]; stir(); },
    stir,
    focus(id: string) { tiles.focus = TILE[id] ?? tiles.focus; stir(); },
    point(id: string | null, down = false) { over = id ? TILE[id] ?? -1 : -1; pressed = down ? over : -1; stir(); },
    /** Bring a pane forward over the page, or put it back. Resolves when it has arrived. */
    open(id: string, on: boolean, instant = false, wait = 0): Promise<void> {
      const i = TILE[id], v = opening[i];
      v.to = on ? 1 : 0;
      v.wait = wait;
      if (instant || !deep() || still() || (mode !== 'page' && !wait)) { v.t = v.to; tiles.open[i] = deep() ? v.to : 0; v.done.splice(0).forEach((f) => f()); painted = ''; stir(); return Promise.resolve(); }
      stir();
      return v.t === v.to ? Promise.resolve() : new Promise((f) => v.done.push(f));
    },
    get deep() { return deep(); },
    /** Which frame of the machine film is showing, so the camera can move with it. Returns the film's camera. */
    film(f: number): Vec {
      reel = f;
      const x = clamp((f - 30) / 88), e = x * x * x * (x * (x * 6 - 15) + 10), a = (2 * PI * (f - 120)) / 60 * x, F0 = (S / 2 / FOV) * 1.12;
      return [0.035 * Math.sin(a) * x, -0.1 * x + 0.02 * Math.cos(a) * x, F0 + (IN - F0) * e];
    },
    /** Draw the text on the glass too, so the water can bend it. */
    ink(on: boolean) { inked = on; painted = ''; stir(); },
    tiles,
    /** The page's layout changed under us: place its panes again. */
    repaint() { painted = ''; stir(); },
    resize() {
      const was = deep();
      measure();
      // The solid parts were last measured on the phone's layout
      if (deep() && !was) for (let i = 0; i < 5; i++) scene!.trays.refresh(i);
      if (was && !deep()) {
        // Nothing moves a pane on a phone's layout, so what was on its way is there
        opening.forEach((v) => { v.t = v.to; v.wait = 0; v.done.splice(0).forEach((f) => f()); });
        panes.forEach((el) => { el.style.transform = el.style.opacity = el.style.clipPath = el.style.width = ''; el.style.removeProperty('--by'); el.style.removeProperty('--extra'); });
        grown = 1;
      }
      if (mode !== 'page' || moving) { if (deep()) root.classList.remove('cube-3d'); else lift3d(); }
      if (root.classList.contains('cube-3d')) {
        root.style.setProperty('--room-w', `${phone() ? box.width : PAGE}px`);
        root.style.setProperty('--room-h', `${phone() ? box.height : PAGE}px`);
        root.style.setProperty('--room-x', `${box.left}px`);
        root.style.setProperty('--room-y', `${box.top}px`);
      }
      scene?.resize();
      seat();
      if (mode === 'page' && !moving) {
        pose = facePose(side);
        painted = '';
        if (deep()) rest();
        else { o.rooms.forEach((el) => { el.style.transform = el.style.visibility = el.style.opacity = ''; }); panes.forEach((el) => { el.style.transform = ''; }); }
        scene?.frame(pose, 0, false, tiles);
        stir();
      }
    },
    step,
    wake,
  };
  prefersStill.addEventListener('change', wake);
  return api;
}
export type Cube = ReturnType<typeof createCube>;
