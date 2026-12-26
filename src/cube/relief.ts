// The solid parts of a page. Each pane is a hollow tray behind glass: text is the live page on
// the glass, while its bars, buttons, cards and pictures are measured here and built with depth.
import type * as THREE from 'three';
import { MARGIN, PAGE, SPOTS, UNIT } from './panes';

/** One page pixel in scene units (a side is 4 units wide). */
export const PX = (UNIT * 4) / 1200;
export const GLASS = 0.002;
export const TRAY = 0.36;

type Kind = 'glow' | 'key' | 'card';
export interface Part { kind: Kind; x: number; y: number; w: number; h: number; color: string; deep: number; id: number }
/** `crop` is the part of the picture that shows: left, bottom, width, height, as fractions of it. */
export interface Picture { x: number; y: number; w: number; h: number; deep: number; crop: number[]; art: HTMLCanvasElement; el: HTMLElement }

// What becomes solid, and how thick it is.
const PARTS: [selector: string, kind: Kind, color: string, deep: number][] = [
  ['.plot .col-bar i', 'glow', '--c', 0.2],
  ['.spark i', 'glow', '--pc', 0.1],
  ['.mlist .track i', 'glow', '--mc', 0.1],
  ['.fp-btn', 'key', '#d2372b', 0.1],
  ['.fp-hire-pill', 'key', '#5a1f1b', 0.05],
  ['.fp-gpa-pill', 'key', '#5a1f1b', 0.05],
  ['.sk-chips span', 'key', '#1d2530', 0.07],
  ['.fp-links li > *', 'card', '#161c24', 0.09],
  ['.kpi', 'card', '#161c24', 0.09],
  ['.fp-essay-row', 'card', '#1a212b', 0.09],
  ['.fp-has-page:not(.big) > .fp-cap', 'card', '#12171e', 0.2],
  ['.fp-xv6:not(.big) > .fp-compact-view > div:first-child', 'card', '#12171e', 0.2],
  ['.fp-comp-bar', 'card', '#12171e', 0.2],
];
const PICTURES = 'img.thumb, .fp-face > img';

/** Rectangle of an element inside its pane, in page pixels, whatever the page's transform is. */
function place(el: HTMLElement, pane: HTMLElement) {
  let x = 0, y = 0;
  let n: HTMLElement | null = el;
  while (n && n !== pane) {
    x += n.offsetLeft;
    y += n.offsetTop;
    const up = n.offsetParent as HTMLElement | null;
    for (let q: HTMLElement | null = n.parentElement; q && q !== up; q = q.parentElement) { x -= q.scrollLeft; y -= q.scrollTop; }
    if (up) { x -= up.scrollLeft; y -= up.scrollTop; if (up !== pane) { x += up.clientLeft; y += up.clientTop; } }
    n = up;
  }
  return { x, y, w: el.offsetWidth, h: el.offsetHeight };
}

/** What a side's solid parts measure on a wide screen. A phone lays its pages out as a list, but the cube's text is the wide page. */
export interface Desk { parts: Part[]; picture?: Pick<Picture, 'x' | 'y' | 'w' | 'h' | 'crop'>; ring?: { x: number; y: number; w: number; h: number } }

export function measure(pane: HTMLElement): Part[] {
  const parts: Part[] = [];
  const [W, H] = [pane.offsetWidth, pane.offsetHeight];
  let id = 1;
  for (const [selector, kind, color, deep] of PARTS) {
    const scope = selector.startsWith('.fp-links') || selector.includes(':not(.big)') ? pane.parentElement! : pane;
    scope.querySelectorAll<HTMLElement>(selector).forEach((el) => {
      if (!pane.contains(el) || !el.offsetWidth) return;
      const r = place(el, pane);
      if (r.y < 2 || r.y + r.h > H - (deep === 0.2 && kind === 'card' ? -1 : 2) || r.x < -1 || r.x + r.w > W + 1 || r.h < 1.5) return;
      el.dataset.part = String(id);
      parts.push({ kind, ...r, deep, id: id++, color: color.startsWith('--') ? getComputedStyle(el).getPropertyValue(color).trim() || '#9bb4ce' : color });
    });
  }
  return parts;
}

/** The part of an image that its box shows, the way the page's CSS fits it. */
function crop(el: HTMLImageElement, bw: number, bh: number) {
  const css = getComputedStyle(el);
  const pad = parseFloat(css.paddingLeft) || 0;
  const [w, h] = [bw - pad * 2, bh - pad * 2];
  const [iw, ih] = [el.naturalWidth || 800, el.naturalHeight || 600];
  const s = css.objectFit === 'contain' ? Math.min(w / iw, h / ih) : css.objectFit === 'cover' ? Math.max(w / iw, h / ih) : w / iw;
  const at = css.objectPosition.split(' ').map((v, i) => (v.endsWith('%') ? (([w - iw * s, h - ih * s][i] * parseFloat(v)) / 100) : parseFloat(v) || 0));
  const [x, y] = [pad + at[0], pad + at[1]];
  const [cw, ch] = [bw / (iw * s), bh / (ih * s)];
  return [-x / (iw * s), 1 + y / (ih * s) - ch, cw, ch];
}

/** Where a tile's picture ends up once its page is open. */
export function hero(pane: HTMLElement) {
  const el = [...pane.querySelectorAll<HTMLImageElement>('.fp-gal-stage img, :scope > img.thumb, .fp-in > img.thumb')].find((i) => i.offsetWidth);
  if (!el) return null;
  const r = place(el, pane);
  return { ...r, crop: crop(el, r.w, r.h) };
}

/** The packet ring: small on its tile, large in the open page. It makes the trip as a drawing of its own. */
export function ringOf(pane: HTMLElement) {
  const svg = [...pane.querySelectorAll<SVGSVGElement>('.fp-ring-svg')].find((s) => s.parentElement!.offsetWidth);
  if (!svg) return null;
  return { svg, ...place(svg.parentElement!, pane) };
}
const RING = 560;
/** Draw the ring as it looks right now, hands and lit slots included. */
export function drawRing(svg: SVGSVGElement, art: HTMLCanvasElement) {
  art.width = art.height = RING;
  const c = art.getContext('2d')!, k = RING / 490; // the hands reach a little past the 470 box
  c.textAlign = 'center';
  for (const el of svg.querySelectorAll<SVGGraphicsElement>('.slot, .hand path, text')) {
    const css = getComputedStyle(el);
    c.setTransform(k, 0, 0, k, 10 * k, 10 * k);
    const hand = el.closest<SVGGElement>('.hand');
    if (hand) {
      const m = new DOMMatrix(getComputedStyle(hand).transform);
      c.translate(235, 235);
      c.transform(m.a, m.b, m.c, m.d, m.e, m.f);
      c.translate(-235, -235);
    }
    c.fillStyle = css.fill;
    if (el instanceof SVGPathElement) c.fill(new Path2D(el.getAttribute('d')!));
    else {
      c.font = `${css.fontWeight} ${css.fontSize} ${css.fontFamily}`;
      c.textBaseline = el.classList.contains('num') ? 'middle' : 'alphabetic';
      c.fillText(el.textContent ?? '', +el.getAttribute('x')!, +el.getAttribute('y')!);
    }
  }
}

/** A page picture, and how the page crops it. */
export async function picture(pane: HTMLElement, desk?: Desk['picture']): Promise<Picture | null> {
  const el = pane.querySelector<HTMLImageElement>(PICTURES);
  if (!el || el.closest('.fp-proj-page')) return null;
  el.loading = 'eager';
  try { await el.decode(); } catch { return null; }
  // An open pane hides its picture; its place on the side is known anyway.
  const spot = SPOTS.find((s) => s.id === pane.id)!.rect;
  const cap = pane.classList.contains('fp-has-page') ? 60 : 0;
  const r = el.offsetWidth && !pane.classList.contains('big') ? place(el, pane) : { x: 0, y: 0, w: spot[2], h: spot[3] - cap };
  const [iw, ih] = [el.naturalWidth || 800, el.naturalHeight || 600];
  const k = Math.min(1, 1100 / iw) * (iw < 1000 ? 1100 / iw : 1);
  const art = document.createElement('canvas');
  art.width = Math.round(iw * k);
  art.height = Math.round(ih * k);
  const c = art.getContext('2d')!;
  c.imageSmoothingQuality = 'high';
  c.fillStyle = '#07090c';
  c.fillRect(0, 0, art.width, art.height);
  c.drawImage(el, 0, 0, art.width, art.height);
  return { ...r, crop: crop(el, r.w, r.h), ...desk, deep: 0.2, art, el };
}

// ---- Geometry ----
const inset = 0.0085;
/** Every solid part of one pane as a single mesh: a bevelled front, and sides that go back into the tray. */
export function solid(T: typeof THREE, parts: Part[], w: number, h: number) {
  const pos: number[] = [], nor: number[] = [], col: number[] = [], info: number[] = [];
  const color = new T.Color();
  for (const p of parts) {
    color.set(p.color).convertLinearToSRGB(); // keep the page's own values; the shader undoes the grading
    const x0 = (p.x - w / 2) * PX, x1 = (p.x + p.w - w / 2) * PX, y1 = (h / 2 - p.y) * PX, y0 = (h / 2 - p.y - p.h) * PX;
    const b = Math.min(inset, (x1 - x0) * 0.3, (y1 - y0) * 0.3), z = 0, zb = -b * 0.9, d = -p.deep;
    const O = [[x0, y0], [x1, y0], [x1, y1], [x0, y1]], I = [[x0 + b, y0 + b], [x1 - b, y0 + b], [x1 - b, y1 - b], [x0 + b, y1 - b]];
    const quad = (v: number[][], n: number[], face: number) => {
      for (const i of [0, 1, 2, 0, 2, 3]) { pos.push(...v[i]); nor.push(...n); col.push(color.r, color.g, color.b); info.push(face, p.kind === 'glow' ? 1 : 0, p.id); }
    };
    quad(I.map(([x, y]) => [x, y, z]), [0, 0, 1], 0);
    const N = [[0, -1], [1, 0], [0, 1], [-1, 0]];
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4;
      quad([[...O[i], zb], [...O[j], zb], [...I[j], z], [...I[i], z]], [N[i][0] * 0.7, N[i][1] * 0.7, 0.7], 1);
      quad([[...O[i], d], [...O[j], d], [...O[j], zb], [...O[i], zb]], [N[i][0], N[i][1], 0], 2);
    }
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new T.Float32BufferAttribute(nor, 3));
  g.setAttribute('tint', new T.Float32BufferAttribute(col, 3));
  g.setAttribute('info', new T.Float32BufferAttribute(info, 3));
  return g;
}

/** A recess with a picture at the back of it, and the picture's edges running up its walls. */
export function well(T: typeof THREE, p: { x: number; y: number; w: number; h: number; deep: number }, w: number, h: number) {
  const x0 = (p.x - w / 2) * PX, x1 = (p.x + p.w - w / 2) * PX, y1 = (h / 2 - p.y) * PX, y0 = (h / 2 - p.y - p.h) * PX;
  const pos: number[] = [], uv: number[] = [], wall: number[] = [];
  // Its walls stand just inside the tray's own walls and just clear of the caption bar. In the same place
  // as either, the two surfaces would flicker through each other.
  const off = 0.003, X = w * PX / 2 - 0.025 - off, Y = h * PX / 2 - 0.025 - off;
  const l = Math.max(x0 + off, -X), r = Math.min(x1 - off, X), b = Math.max(y0 + off, -Y), t = Math.min(y1 - off, Y);
  const u = (x: number) => (x - x0) / (x1 - x0), v = (y: number) => (y - y0) / (y1 - y0);
  const C = [[l, b], [r, b], [r, t], [l, t]], V = C.map(([x, y]) => [u(x), v(y)]);
  const put = (i: number, z: number, edge: number, lit: number) => { pos.push(C[i][0], C[i][1], z); uv.push(V[i][0], V[i][1]); wall.push(edge, lit); };
  for (const i of [0, 1, 2, 0, 2, 3]) put(i, -p.deep, 0, 1);
  const lit = [0.85, 0.75, 0.42, 0.5]; // bottom wall catches the most light, the top one the least
  for (let i = 0; i < 4; i++) {
    const j = (i + 1) % 4;
    for (const [n, z, e] of [[i, -p.deep, 0], [i, 0, 1], [j, 0, 1], [i, -p.deep, 0], [j, 0, 1], [j, -p.deep, 0]]) put(n, z, 0.001 + e, lit[i]);
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  g.setAttribute('wall', new T.Float32BufferAttribute(wall, 2));
  return g;
}

/** A pane's rectangle in scene units, from the middle of its side. */
export function spotOf([x, y, w, h]: number[]) {
  const o = (MARGIN * 4) / 1200 - 2;
  return { x: (x + w / 2) * PX + o, y: -((y + h / 2) * PX + o), w: w * PX, h: h * PX };
}
export const FULL = spotOf([0, 0, PAGE, PAGE]);
