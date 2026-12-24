// How Pepper moves. Plain numbers, no three.js: the opening film was baked from this same file, so she moves the same in both.
// She was sculpted standing. A pose turns each bone (in radians) away from that.
// Turning about x: positive swings a leg back or a nose down.

/** name, parent, and the point it turns about */
export const BONES: [string, number, number, number, number][] = [
  ['mid', -1, 0.0, 0.02, -1.95],
  ['chest', 0, 0.0, 0.05, -1.75],
  ['neck', 1, 0.0, 0.02, -0.98],
  ['head', 2, 0.0, -0.03, -0.4],
  ['hips', 0, 0.0, 0.08, -2.25],
  ['tail1', 4, 0.0, 0.12, -3.24],
  ['tail2', 5, 0.0, 0.08, -3.66],
  ['tail3', 6, 0.0, -0.02, -4.1],
  ['armL', 1, 0.33, -0.1, -1.06],
  ['foreL', 8, 0.38, -0.62, -1.3],
  ['handL', 9, 0.345, -1.2, -1.2],
  ['armR', 1, -0.33, -0.1, -1.06],
  ['foreR', 11, -0.38, -0.62, -1.3],
  ['handR', 12, -0.345, -1.2, -1.2],
  ['thighL', 4, 0.25, 0.04, -2.86],
  ['shinL', 14, 0.37, -0.5, -2.5],
  ['footL', 15, 0.33, -0.93, -3.06],
  ['toesL', 16, 0.33, -1.3, -2.98],
  ['thighR', 4, -0.25, 0.04, -2.86],
  ['shinR', 18, -0.37, -0.5, -2.5],
  ['footR', 19, -0.33, -0.93, -3.06],
  ['toesR', 20, -0.33, -1.3, -2.98],
  ['earL', 3, 0.3, 0.2, -0.08],
  ['earR', 3, -0.3, 0.2, -0.08],
];
const N = BONES.length;
const at = Object.fromEntries(BONES.map((b, i) => [b[0], i])) as Record<string, number>;
const ease = (t: number) => { const u = Math.min(1, Math.max(0, t)); return u * u * (3 - 2 * u); };

/** Three turns for each bone, then how far the whole dog moves. */
export type Pose = Float32Array;
const blank = (): Pose => new Float32Array(N * 3 + 3);
const set = (p: Pose, bone: string, x: number, y = 0, z = 0) => { const i = at[bone] * 3; p[i] = x; p[i + 1] = y; p[i + 2] = z; };
const move = (p: Pose, x: number, y: number, z: number) => { p[N * 3] = x; p[N * 3 + 1] = y; p[N * 3 + 2] = z; };
const SIDES = [['L', 1, 0], ['R', -1, Math.PI]] as const;

/** Doggy paddle. One turn of `f` is one stroke with each front leg. */
export function paddle(f: number, hard = 1): Pose {
  const p = blank(), s = Math.sin(f), d = Math.sin(2 * f);
  for (const [k, side, off] of SIDES) {
    const a = f + off, b = a + Math.PI + 0.5;
    set(p, 'arm' + k, -0.04 + 0.56 * hard * Math.sin(a), 0, side * (0.15 + 0.05 * Math.cos(a)));
    set(p, 'fore' + k, -0.70 + 0.52 * hard * Math.cos(a));
    set(p, 'hand' + k, 0.40 - 0.55 * hard * Math.cos(a - 0.6));
    set(p, 'thigh' + k, -0.02 + 0.40 * hard * Math.sin(b), 0, side * 0.08);
    set(p, 'shin' + k, 0.38 - 0.42 * hard * Math.cos(b));
    set(p, 'foot' + k, -0.22 + 0.34 * hard * Math.cos(b));
    set(p, 'toes' + k, 0.55 - 0.35 * hard * Math.cos(b - 0.5));
    set(p, 'ear' + k, 0.10 * Math.sin(2 * f - 0.9), 0, side * (0.14 + 0.16 * Math.sin(2 * f - 1.1)));
  }
  set(p, 'mid', -0.16 + 0.07 * d, 0.03 * s, 0.13 * s); set(p, 'chest', -0.05, 0.08 * s, 0.03 * s); set(p, 'hips', 0.06 + 0.05 * Math.sin(2 * f + 1), -0.12 * s, -0.05 * s);
  set(p, 'neck', -0.12 - 0.02 * d, -0.04 * s, -0.06 * s); set(p, 'head', 0.30 - 0.04 * d, -0.04 * s, -0.06 * s);
  set(p, 'tail1', 0.20 + 0.08 * d); set(p, 'tail2', 0.16 + 0.10 * Math.sin(2 * f - 0.8)); set(p, 'tail3', 0.10 + 0.12 * Math.sin(2 * f - 1.6));
  move(p, 0, 0.06 * d, 0.05 * Math.sin(2 * f + 0.8));
  return p;
}

/** Nothing to push against: everything hangs loose and drifts. */
export function drift(t: number): Pose {
  const p = blank(), w = (r: number, o: number) => Math.sin(t * r + o);
  SIDES.forEach(([k, side], i) => {
    set(p, 'arm' + k, -0.42 + 0.16 * w(0.9, i * 2.2), 0, side * 0.20 + 0.06 * w(0.7, i));
    set(p, 'fore' + k, -0.62 + 0.14 * w(0.8, 1 + i * 1.9)); set(p, 'hand' + k, 0.62 + 0.10 * w(1.1, i));
    set(p, 'thigh' + k, 0.16 + 0.14 * w(0.75, 2 + i * 2), 0, side * 0.16); set(p, 'shin' + k, 0.36 + 0.14 * w(0.85, i * 1.4)); set(p, 'foot' + k, -0.20 + 0.08 * w(0.9, i)); set(p, 'toes' + k, 0.72);
    set(p, 'ear' + k, 0, 0, side * (0.24 + 0.05 * w(1.2, i)));
  });
  set(p, 'mid', -0.12 + 0.05 * w(0.5, 0), 0, 0.13 * w(0.45, 1)); set(p, 'chest', 0.06, 0.05 * w(0.5, 2)); set(p, 'hips', 0.14, 0.07 * w(0.5, 0)); set(p, 'neck', -0.10); set(p, 'head', 0.16, 0, 0.05 * w(0.4, 3));
  set(p, 'tail1', 0.34 + 0.08 * w(0.8, 1)); set(p, 'tail2', 0.22 + 0.08 * w(0.8, 0.4)); set(p, 'tail3', 0.18 + 0.08 * w(0.8, -0.3));
  return p;
}

/** A good sit. `wave` lifts one paw and waves it. */
export function sit(t: number, wave = 0): Pose {
  const p = blank(), up = 0.92;
  for (const [k, side] of SIDES) {
    set(p, 'arm' + k, up - 0.16, 0, side * 0.02); set(p, 'fore' + k, 0.06); set(p, 'hand' + k, -0.04);
    set(p, 'thigh' + k, -0.42, side * 0.10, side * 0.20); set(p, 'shin' + k, 1.22); set(p, 'foot' + k, -1.10); set(p, 'toes' + k, 0.95);
    set(p, 'ear' + k, 0, 0, side * 0.04);
  }
  const hi = Math.sin(t * 6.5);
  const mixIn = (b: string, x: number, z = 0) => { const i = at[b] * 3; p[i] += (x - p[i]) * wave; p[i + 2] += (z - p[i + 2]) * wave; };
  mixIn('armR', 0.30, -0.62 - 0.05 * hi); mixIn('foreR', -1.30 + 0.16 * hi, -0.34 - 0.16 * hi); mixIn('handR', 0.30 + 0.34 * hi);
  set(p, 'mid', -up); set(p, 'chest', 0.06, 0, 0.02 * wave); set(p, 'hips', -0.10); set(p, 'neck', 0.22, 0, 0.05 * wave); set(p, 'head', 0.62 + 0.02 * Math.sin(t * 1.7), 0, 0.10 * wave);
  set(p, 'tail1', 0.82); set(p, 'tail2', 0.12); set(p, 'tail3', -0.12);
  move(p, 0, 0.10, -0.12);
  return p;
}

/** Elbows down, rump up: a dog's way of asking you to play. */
export function bow(t: number): Pose {
  const p = blank(), b = Math.sin(t * 5) * 0.03;
  for (const [k, side] of SIDES) {
    set(p, 'arm' + k, -0.50 + b, 0, side * 0.16); set(p, 'fore' + k, -0.66); set(p, 'hand' + k, 0.10);
    set(p, 'thigh' + k, -0.44, 0, side * 0.08); set(p, 'shin' + k, 0.12); set(p, 'foot' + k, -0.08); set(p, 'toes' + k, 0.1); set(p, 'ear' + k, 0, 0, side * 0.16);
  }
  set(p, 'mid', 0.40 + b); set(p, 'chest', 0.10); set(p, 'hips', 0.04); set(p, 'neck', -0.42); set(p, 'head', -0.12); set(p, 'tail1', 0.62); set(p, 'tail2', 0.34); set(p, 'tail3', 0.16);
  return p;
}

export const blend = (...parts: [Pose, number][]): Pose => {
  const out = blank(); let sum = 0;
  for (const [, w] of parts) sum += w;
  for (const [p, w] of parts) if (w) for (let i = 0; i < out.length; i++) out[i] += (p[i] * w) / sum;
  return out;
};

/** Where she looks (turns of the head), the wag, and a tilt of the head. */
export function live(p: Pose, look: [number, number], wag: number, tilt = 0): Pose {
  const n = at.neck * 3, h = at.head * 3;
  p[n] += look[1] * 0.35; p[n + 1] += look[0] * 0.35; p[h] += look[1] * 0.65; p[h + 1] += look[0] * 0.65; p[h + 2] += tilt;
  p[at.tail1 * 3 + 1] += wag; p[at.tail2 * 3 + 1] += wag * 0.7; p[at.tail3 * 3 + 1] += wag * 0.6; p[at.hips * 3 + 1] -= wag * 0.10;
  return p;
}

// What she does with her time: seconds, then what
const DAY: [number, 'paddle' | 'drift' | 'sit' | 'bow'][] = [[9, 'paddle'], [4, 'drift'], [8, 'sit'], [6, 'paddle'], [4.5, 'bow'], [7, 'paddle'], [6.5, 'drift']];
const LONG = DAY.reduce((a, d) => a + d[0], 0), SOFT = 1.5;
/** Her pose `t` seconds into the day, `stroke` turns into her paddling. */
export function day(t: number, stroke: number, hard = 1): Pose {
  t = ((t % LONG) + LONG) % LONG;
  let i = 0, from = 0;
  while (t >= from + DAY[i][0]) from += DAY[i++][0];
  const one = (k: number): Pose => {
    const [len, what] = DAY[k], u = k === i ? t - from : t - from + len;
    if (what === 'paddle') return paddle(stroke, hard);
    if (what === 'drift') return drift(t);
    if (what === 'bow') return bow(t);
    return sit(t, ease((u - 2.6) / 0.6) * (1 - ease((u - len + 2.2) / 0.7)));
  };
  const in_ = ease((t - from) / SOFT);
  const out = in_ >= 1 ? one(i) : blend([one((i + DAY.length - 1) % DAY.length), 1 - in_], [one(i), in_]);
  // the last drift takes her once around, slowly
  if (i === DAY.length - 1) out[at.mid * 3 + 2] += Math.PI * 2 * ease((t - from) / DAY[i][0]);
  return out;
}

const rot = (o: Float32Array, x: number, y: number, z: number) => {
  // y, then x, then z
  const cx = Math.cos(x), sx = Math.sin(x), cy = Math.cos(y), sy = Math.sin(y), cz = Math.cos(z), sz = Math.sin(z);
  o[0] = cy * cz + sy * sx * sz; o[1] = -cy * sz + sy * sx * cz; o[2] = sy * cx;
  o[3] = cx * sz; o[4] = cx * cz; o[5] = -sx;
  o[6] = -sy * cz + cy * sx * sz; o[7] = sy * sz + cy * sx * cz; o[8] = cy * cx;
};
const R = new Float32Array(9);
/** One 4 by 4 matrix for each bone, by columns: from where a point was sculpted to where it is now. */
export function matrices(p: Pose, out: Float32Array<ArrayBuffer> = new Float32Array(N * 16)): Float32Array<ArrayBuffer> {
  for (let b = 0; b < N; b++) {
    const [, up, ax, ay, az] = BONES[b], o = b * 16; rot(R, p[b * 3], p[b * 3 + 1], p[b * 3 + 2]);
    // move the joint to the middle, turn, and move it back
    const tx = ax - (R[0] * ax + R[1] * ay + R[2] * az) + (up < 0 ? p[N * 3] : 0), ty = ay - (R[3] * ax + R[4] * ay + R[5] * az) + (up < 0 ? p[N * 3 + 1] : 0), tz = az - (R[6] * ax + R[7] * ay + R[8] * az) + (up < 0 ? p[N * 3 + 2] : 0);
    const L = [R[0], R[3], R[6], 0, R[1], R[4], R[7], 0, R[2], R[5], R[8], 0, tx, ty, tz, 1];
    if (up < 0) { out.set(L, o); continue; }
    const q = up * 16;
    for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) out[o + c * 4 + r] = r === 3 ? (c === 3 ? 1 : 0) : out[q + r] * L[c * 4] + out[q + 4 + r] * L[c * 4 + 1] + out[q + 8 + r] * L[c * 4 + 2] + out[q + 12 + r] * L[c * 4 + 3];
  }
  return out;
}
export const HEAD_BONE = at.head;
