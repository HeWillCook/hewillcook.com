// Just enough 3D maths to turn the pages without loading three.js.
export type Vec = [number, number, number];
export type Quat = [number, number, number, number];
export type Mat = number[]; // 4×4, column-major, like CSS matrix3d and WebGL

export const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const mix = (a: number, b: number, t: number) => a + (b - a) * t;
export const smooth = (x: number, a: number, b: number) => {
  const t = clamp((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};

export const axisAngle = (axis: Vec, angle: number): Quat => {
  const s = Math.sin(angle / 2);
  return [axis[0] * s, axis[1] * s, axis[2] * s, Math.cos(angle / 2)];
};
export const qmul = (a: Quat, b: Quat): Quat => [
  a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1],
  a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0],
  a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3],
  a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2],
];
export const qinv = (q: Quat): Quat => [-q[0], -q[1], -q[2], q[3]];
/** Pitch about the screen's x axis after yaw about the cube's own y axis. */
export const pitchYaw = (pitch: number, yaw: number, roll = 0): Quat =>
  qmul(axisAngle([1, 0, 0], pitch), qmul(axisAngle([0, 1, 0], yaw), axisAngle([0, 0, 1], roll)));
export const qdot = (a: Quat, b: Quat) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3];
export const angleBetween = (a: Quat, b: Quat) => 2 * Math.acos(clamp(Math.abs(qdot(a, b))));
export function slerp(a: Quat, b: Quat, t: number): Quat {
  let d = qdot(a, b);
  const s = d < 0 ? -1 : 1;
  d = Math.min(1, Math.abs(d));
  const th = Math.acos(d);
  const sn = Math.sin(th);
  const ka = sn < 1e-4 ? 1 - t : Math.sin((1 - t) * th) / sn;
  const kb = (sn < 1e-4 ? t : Math.sin(t * th) / sn) * s;
  const q = a.map((v, i) => v * ka + b[i] * kb) as Quat;
  const l = Math.hypot(...q);
  return q.map((v) => v / l) as Quat;
}

export const compose = (p: Vec, q: Quat, s: Vec = [1, 1, 1]): Mat => {
  const [x, y, z, w] = q;
  return [
    (1 - 2 * (y * y + z * z)) * s[0], 2 * (x * y + z * w) * s[0], 2 * (x * z - y * w) * s[0], 0,
    2 * (x * y - z * w) * s[1], (1 - 2 * (x * x + z * z)) * s[1], 2 * (y * z + x * w) * s[1], 0,
    2 * (x * z + y * w) * s[2], 2 * (y * z - x * w) * s[2], (1 - 2 * (x * x + y * y)) * s[2], 0,
    p[0], p[1], p[2], 1,
  ];
};
export const mul = (a: Mat, b: Mat): Mat => {
  const o = new Array<number>(16);
  for (let c = 0; c < 4; c++)
    for (let r = 0; r < 4; r++)
      o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3];
  return o;
};
export const move = (x: number, y: number, z: number): Mat => [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, y, z, 1];
export const scale = (x: number, y: number, z: number): Mat => [x, 0, 0, 0, 0, y, 0, 0, 0, 0, z, 0, 0, 0, 0, 1];
/** The camera's view matrix, looking from `eye` to `at` with y up. */
export function view(eye: Vec, at: Vec): Mat {
  const n = (v: Vec) => { const l = Math.hypot(...v); return v.map((c) => c / l) as Vec; };
  const cr = (a: Vec, b: Vec): Vec => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const dt = (a: Vec, b: Vec) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const z = n([eye[0] - at[0], eye[1] - at[1], eye[2] - at[2]]);
  const x = n(cr([0, 1, 0], z));
  const y = cr(z, x);
  return [x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0, -dt(x, eye), -dt(y, eye), -dt(z, eye), 1];
}

/** The camera's slow push towards a cube that has just folded, as a size, `u` seconds in. It runs on through the change of page. */
export const push = (u: number) => 1 + (0.045 * u * u) / (u + 0.7);
