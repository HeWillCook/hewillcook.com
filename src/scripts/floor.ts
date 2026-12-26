// The floor under Home: a field of dark keys, seen from above, with the page standing on it. Everything the page
// shows lies at height 0, so pictures and headings here are real blocks whose tops line up with the page itself.
// Two canvases. The one behind the page is the floor. The one in front is the dark: it is black wherever no light
// has been yet, so the lights uncover the real page, text and all.
export interface Light { x: number; y: number; z: number; power: number; /** How much of it is under the page, from 0 to 1, and how big it is */ under: number; size: number }
/** A section of the page */
export interface Room { top: number; bottom: number; /** How much daylight there is on the floor once it is lit */ bright: number; /** Which of the five colors its keys have */ hue: number }
/** Daylight has come down as far as `front`. `heads` is how lit each heading is. */
export interface View { y: number; front: number; dawn: number; lights: Light[]; rooms: Room[]; heads: number[]; time: number; mouse: [number, number]; close: number; fall: number; /** The song that is playing, in five parts */ beat: Float32Array }

const EYE = 1150, MARGIN = 150, LAYERS = 18, MARKS = 8;
export const hex = (c: string) => [1, 3, 5].map((i) => (parseInt(c.slice(i, i + 2), 16) / 255) ** 2.2);

const SHARED = `#version 300 es
precision highp float; precision highp int;
uniform vec4 uL[5]; uniform vec3 uC[5]; uniform vec4 uB[8]; uniform vec2 uDoc; uniform float uT, uClose, uDawn, uFront, uBeat[5];
// Daylight follows you down the page. It has a soft edge, and it never comes in a burst
float lit(vec2 p) { return max(1. - smoothstep(uFront - 260., uFront + 170., p.y + 26. * sin(p.x * .004 + uT * .2)), uClose); }
float day(vec2 p) { float m = 0.; for (int i = 0; i < 8; i++) m += uB[i].z * smoothstep(uB[i].x - 170., uB[i].x + 170., p.y) * (1. - smoothstep(uB[i].y - 170., uB[i].y + 170., p.y)); return max(m * lit(p), uClose); }
vec3 hue(float y) { vec3 c = uC[int(uB[0].w)]; for (int i = 1; i < 8; i++) if (y > uB[i].x && uB[i].y > uB[i].x) c = uC[int(uB[i].w)]; return c; }
vec3 dull(vec3 c, float life) { return mix(vec3(dot(c, vec3(.3, .55, .15))) * vec3(.93, .97, 1.06), c, life); }
`;
const PLACE = `
uniform vec2 uEye, uFrom, uSize;
vec4 place(vec3 p) { float w = (${EYE}. - p.z) / ${EYE}.; vec2 q = uEye + (p.xy - uEye) / w; vec2 n = (q - uFrom) / uSize * 2. - 1.; return vec4(n.x * w, -n.y * w, (-p.z - 850.) / 1200. * w, w); }
`;
const SHADE = `
uniform sampler2D uMap;
// Light from the five, with the page's own blocks and letters in the way
vec3 shine(vec3 p, vec3 n, float gloss, float block) {
  vec3 sum = vec3(0.), see = normalize(vec3(uEye, ${EYE}.) - p);
  for (int i = 0; i < 5; i++) {
    if (uL[i].w <= 0.) continue;
    vec3 l = vec3(uL[i].xy, uL[i].z + 34.) - p; float d2 = dot(l, l); vec3 v = l * inversesqrt(d2);
    float fall = uL[i].w / (1. + d2 / 21000. + d2 * d2 / 9e9); fall *= smoothstep(1500000., 200000., d2);
    if (fall < .002) continue;
    float up = smoothstep(4., 60., uL[i].z), k = clamp(-p.z / max(uL[i].z + 34. - p.z, 1.), 0., 1.);
    if (block > 0. && up > 0.) fall *= 1. - .93 * up * block * textureLod(uMap, (p.xy + l.xy * k) / uDoc, clamp(k * 3.2, 0., 3.)).r;
    float dif = max(dot(n, v), 0.), spec = pow(max(dot(n, normalize(v + see)), 0.), gloss);
    sum += mix(uC[i], vec3(1.), .1) * fall * (dif * .62 + spec * gloss * .055);
  }
  return sum;
}
vec3 tone(vec3 c) { c = 1. - exp(-c * 1.35); return pow(c, vec3(1. / 2.2)); }
`;
const KEYS_V = SHARED + PLACE + `
layout(location = 0) in vec3 aP; layout(location = 1) in vec3 aN;
uniform ivec4 uGrid; uniform float uKey; uniform sampler2D uMap; uniform vec3 uMouse; uniform vec2 uFall;
out vec3 vP, vN; out vec2 vU; flat out vec3 vK; flat out float vY; out float vTop;
float hash(vec2 p) { p = fract(p * vec2(.1031, .1130)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x * 7.13); }
void main() {
  vec3 p, n = aN; vTop = aP.z; vY = 0.;
  {
    vec2 cell = vec2(uGrid.x + gl_InstanceID % uGrid.z, uGrid.y + gl_InstanceID / uGrid.z), c = (cell + .5) * uKey;
    vY = c.y; float a = hash(cell), b = hash(cell + 71.3);
    // Awake, the floor rolls like water. Asleep it lies flat and still
    float life = lit(c), swell = sin(c.x * .0062 + uT * .31 + 1.7 * sin(c.y * .0031 - uT * .13)) * .5 + sin(c.y * .0083 - uT * .24 + 1.3 * sin(c.x * .0047 + uT * .17)) * .5;
    float high = -92. + 52. * swell - 13. * a - (b > .95 ? 26. : 0.), z = mix(-104., high, life * (2. - life));
    for (int i = 0; i < 5; i++) {
      float d = distance(c, uL[i].xy) / 74.; z += uL[i].w * (exp(-(d - 1.9) * (d - 1.9)) * 15. - exp(-d * d) * 20.);
    }
    float m = distance(c, uMouse.xy) / 90.; z -= exp(-m * m) * 15. * uMouse.z;
    // Over the last section the floor drops away, key by key, and there is the Earth
    float f = clamp((c.y - uFall.x) / uFall.y * 1.25 - a * .9 + .1, 0., 1.) * (1. - uClose); f *= f;
    z = mix(z, -.6, smoothstep(0., 1., clamp(uClose * 1.7 - a * .7, 0., 1.)));
    float s = uKey * .5 - mix(uKey * .024, -.6, uClose), bev = mix(uKey * .091, 0., uClose);
    p = vec3(sign(aP.xy) * (s - (aP.z > .5 ? bev : 0.)), aP.z > .5 ? 0. : aP.z > 0. ? -bev * .8 : -110.);
    vU = sign(aP.xy) * .5 + .5;
    if (f > 0.) { // it tumbles as it goes
      vec3 ax = normalize(vec3(a - .5, b - .5, .15)); float t = f * 5.; mat3 r; { float C = cos(t), S = sin(t), D = 1. - C; r = mat3(C + ax.x * ax.x * D, ax.y * ax.x * D + ax.z * S, ax.z * ax.x * D - ax.y * S, ax.x * ax.y * D - ax.z * S, C + ax.y * ax.y * D, ax.z * ax.y * D + ax.x * S, ax.x * ax.z * D + ax.y * S, ax.y * ax.z * D - ax.x * S, C + ax.z * ax.z * D); }
      p = r * (p * (1. - .35 * f)); n = r * n;
    }
    p += vec3(c, z - 1700. * f);
    vK = vec3(a, b, f);
    if (f >= .995) { gl_Position = vec4(2., 2., 2., 1.); return; }
  }
  vP = p; vN = n; gl_Position = place(p);
}`;
const KEYS_F = SHARED + PLACE + SHADE + `
in vec3 vP, vN; in vec2 vU; flat in vec3 vK; flat in float vY; in float vTop; uniform sampler2D uMarks; uniform vec3 uGround; out vec4 o;
void main() {
  vec3 n = normalize(vN); float a = vK.x, b = vK.y, fell = vK.z;
  vec3 paint = vec3(.036, .043, .058) * (.7 + .6 * b); float gloss = mix(16., 44., a);
  vec3 glow = vec3(0.); float light = lit(vP.xy);
  float sunny = day(vP.xy); vec3 own = hue(vY);
  paint = mix(paint, own * .34 + .02, step(.915, fract(a * 13.7 + b * 3.1)) * light); // one key in twelve has a color of its own, but not until there is life here
  if (vTop > .5) {
    float pick = fract(a * 57.31);
    if (pick < .2) { // something is cut into it
      float id = floor(fract(b * 91.7) * ${MARKS * MARKS}.); vec2 cell = vec2(mod(id, ${MARKS}.), floor(id / ${MARKS}.));
      vec2 u = (cell + clamp(vU, .02, .98)) / ${MARKS}.; float e = .012 / ${MARKS}. * 1.6;
      float m = texture(uMarks, u).r, mx = texture(uMarks, u + vec2(e, 0.)).r - texture(uMarks, u - vec2(e, 0.)).r, my = texture(uMarks, u + vec2(0., e)).r - texture(uMarks, u - vec2(0., e)).r;
      n = normalize(n + vec3(mx, my, 0.) * .8); paint = mix(paint, vec3(.16, .19, .25), m);
    } else if (pick > .97) { // or a little lamp of the section's color, once there is light here
      vec3 c = own;
      float d = distance(vU, vec2(.5)); float on = min(1., sunny * 2.4) * (.6 + .2 * sin(uT * 1.7 + a * 90.) + .75 * uBeat[int(b * 4.99)]);
      glow = c * (smoothstep(.1, .06, d) * 1.5 + exp(-d * d * 26.) * .16) * on; paint *= 1. - .5 * smoothstep(.17, .13, d);
    }
    vec2 g = abs(vU - .5) * 2.; paint *= 1. - .22 * smoothstep(.4, 1., max(g.x, g.y));
  }
  float side = vTop > 0. ? 1. : mix(.34, .03, clamp(-vTop * 1.4, 0., 1.));
  vec3 c = paint * shine(vP, n, gloss, vP.z < -8. ? 1. : 0.) * 5.2 * side;
  // Daylight, where the lights have been: soft, from the top left, and blocked by whatever stands there
  float sun = max(dot(n, normalize(vec3(-.45, -.6, .72))), 0.);
  float sh = vP.z < -8. ? textureLod(uMap, (vP.xy + vec2(-.42, -.56) * -vP.z) / uDoc, 1.6).r : 0.;
  c += paint * sunny * (vec3(.05, .065, .09) + vec3(.7, .84, 1.) * sun * .3 * (1. - .85 * sh)) * side * exp(min(0., vP.z + 40.) / 190.);
  c += glow;
  c += paint * uDawn * (vec3(.3) + 1. * sun) * side * (1. - light);
  float near = 0.; for (int i = 0; i < 5; i++) { vec2 d = vP.xy - uL[i].xy; near = max(near, min(uL[i].w, 1.) * exp(-dot(d, d) / 60000.)); }
  c = dull(c, max(light, near));
  c = tone(c) * (1. - smoothstep(.05, .9, fell));
  o = vec4(mix(c, uGround, uClose * uClose), 1.) * (1. - smoothstep(.7, .99, fell));
}`;
// Headings are letters with sides: the same letters, stacked
const TEXT_V = SHARED + PLACE + `
layout(location = 0) in vec3 aP; uniform vec4 uRect; uniform float uDeep; out vec2 vU; out vec3 vP; out float vD;
void main() { vec2 u = step(0., aP.xy); float d = 1. - (float(gl_InstanceID) + .5) / ${LAYERS}.; vU = u; vD = d; vP = vec3(uRect.xy + u * uRect.zw, -d * uDeep); gl_Position = place(vP); }`;
const TEXT_F = SHARED + PLACE + SHADE + `
in vec2 vU; in vec3 vP; in float vD; uniform sampler2D uText; uniform vec2 uPx; uniform float uOn; out vec4 o;
void main() {
  float m = texture(uText, vU).r; if (m < .02) discard;
  vec2 e = uPx * 2.; vec2 g = vec2(texture(uText, vU + vec2(e.x, 0.)).r - texture(uText, vU - vec2(e.x, 0.)).r, texture(uText, vU + vec2(0., e.y)).r - texture(uText, vU - vec2(0., e.y)).r);
  vec3 n = normalize(vec3(-g, .16)); float l = lit(vP.xy);
  vec3 c = vec3(.2, .24, .31) * (shine(vP, n, 14., 0.) * 3.4 + l * (.16 + .5 * max(dot(n, normalize(vec3(-.45, -.6, .5))), 0.)) ) * exp(-vD * 1.5);
  o = vec4(tone(c), 1.) * m * uOn * (1. - smoothstep(.0, .5, uClose));
}`;
// Glass. The floor, the lights and their ribbons are drawn first; each plate then looks through at that picture. The
// middle is frosted, so words are easy to read. The rim is thick and clear, and bends whatever passes under it.
const GLASS_V = SHARED + PLACE + `
layout(location = 0) in vec3 aP; uniform vec4 uSlab[48]; out vec2 vP, vU; flat out vec2 vH;
void main() { vec4 s = uSlab[gl_InstanceID]; vH = s.zw * .5; vU = sign(aP.xy) * (vH + 2.); vP = s.xy + vH + vU; gl_Position = place(vec3(vP, 0.)); }`;
const GLASS_F = SHARED + PLACE + `
in vec2 vP, vU; flat in vec2 vH; uniform sampler2D uScene; uniform vec3 uMouse; uniform float uRound; out vec4 o;
vec3 see(vec2 p, float lod) { return textureLod(uScene, vec2((p.x - uFrom.x) / uSize.x, 1. - (p.y - uFrom.y) / uSize.y), lod).rgb; }
void main() {
  float R = min(uRound, vH.y), rim = min(36., vH.y * .62);
  vec2 q = abs(vU) - vH + R; float d = length(max(q, 0.)) + min(max(q.x, q.y), 0.) - R; // below 0 inside
  if (d > 1.) discard;
  vec2 n = sign(vU) * (q.x > 0. && q.y > 0. ? normalize(q) : q.x > q.y ? vec2(1., 0.) : vec2(0., 1.));
  float t = clamp(1. + d / rim, 0., 1.), curve = t * t * t; // 1 at the edge, 0 where the glass goes flat
  // Not quite still, like something poured
  vec2 pour = vec2(sin(vP.y * .021 + uT * .55 + sin(vP.x * .013)), cos(vP.x * .019 - uT * .47 + sin(vP.y * .017))) * 5.;
  vec2 bend = -n * curve * 70. + pour * (1. - t);
  float frost = mix(3.1, .3, smoothstep(.25, .95, t));
  vec3 c = vec3(0.);
  if (frost > 1.) { float w = exp2(frost) * .85; for (int i = 0; i < 9; i++) { float a = float(i) * 2.4, l = sqrt((float(i) + .5) / 9.); c += see(vP + bend + vec2(cos(a), sin(a)) * l * w * 1.8, frost - .6); } c /= 9.; }
  else c = see(vP + bend, frost);
  // The thick edge splits colors a little
  float split = curve * 9.; c = mix(c, vec3(see(vP + bend - n * split, frost).r, c.g, see(vP + bend + n * split, frost).b), smoothstep(.3, .9, t));
  float life = lit(vP);
  c = mix(c / (1. + c * .8), vec3(.026, .036, .054), mix(.6, .1, curve));      // smoke in it, so nothing behind can outshine the words
  c += vec3(.012, .016, .022) * (1. - curve);
  // Light runs along the rim
  float line = smoothstep(-2.6, -1., d) * smoothstep(.6, -.6, d), glow = curve * .3 + line;
  vec3 e = vec3(.62, .74, .92) * (.1 + .5 * pow(max(dot(n, normalize(vec2(-.5, -.8))), 0.), 2.) + .16 * pow(max(dot(n, normalize(vec2(.5, .8))), 0.), 3.)) * (.25 + .75 * life);
  for (int i = 0; i < 5; i++) { vec2 v = uL[i].xy - vP; float m = dot(v, v); e += mix(uC[i], vec3(1.), .25) * uL[i].w * exp(-m / 42000.) * (.35 + 1.1 * abs(dot(n, v * inversesqrt(m + 1.)))); }
  { vec2 v = uMouse.xy - vP; e += vec3(.8, .9, 1.) * uMouse.z * exp(-dot(v, v) / 26000.) * .55; }
  c += e * glow * .62;
  c = mix(c, vec3(.0353, .0549, .0824), uClose * uClose);
  float a = smoothstep(.7, -.7, d);
  o = vec4(c, 1.) * a;
}`;
// Pictures: grey until the light reaches them, and color runs in from where it came
const PIC_V = SHARED + PLACE + `
layout(location = 0) in vec3 aP; uniform vec4 uRect; out vec2 vU; out vec3 vP;
void main() { vU = step(0., aP.xy); vP = vec3(uRect.xy + vU * uRect.zw, 0.); gl_Position = place(vP); }`;
const PIC_F = SHARED + PLACE + SHADE + `
in vec2 vU; in vec3 vP; uniform sampler2D uText; uniform vec4 uCrop, uRect; out vec4 o;
void main() {
  vec2 q = abs(vU - .5) * uRect.zw - uRect.zw * .5 + 12.; float d = length(max(q, 0.)) + min(max(q.x, q.y), 0.) - 12.;
  vec3 c = texture(uText, uCrop.xy + vU * uCrop.zw).rgb; float life = lit(vP.xy);
  vec3 g = dull(c, life); g = mix(g * .8, g, life);
  g += (.05 + c * .35) * (1. - .75 * life) * shine(vP, vec3(0., 0., 1.), 20., 0.);
  o = vec4(g, 1.) * smoothstep(.7, -.7, d) * (1. - smoothstep(.0, .5, uClose));
}`;
// The ribbon each light draws behind it
const TRAIL = 40, TAIL_V = SHARED + PLACE + `
layout(location = 0) in vec3 aP; uniform vec3 uTrail[${TRAIL}]; uniform float uWide; out float vS, vA;
void main() {
  int i = gl_VertexID / 2; float side = float(gl_VertexID % 2) * 2. - 1.; vec3 p = uTrail[i], a = uTrail[max(i - 1, 0)], b = uTrail[min(i + 1, ${TRAIL - 1})];
  vec2 t = b.xy - a.xy; float l = length(t); vec2 n = l > .01 ? vec2(-t.y, t.x) / l : vec2(0.); float f = float(i) / ${TRAIL - 1}.;
  vS = side; vA = (1. - f) * (1. - f) * smoothstep(1., 9., l); gl_Position = place(vec3(p.xy + n * side * uWide * (1. - f), p.z - 2.)) + aP.x * 0.;
}`, TAIL_F = SHARED + `in float vS, vA; uniform vec3 uTint; out vec4 o; void main() { float a = vA * (.5 * pow(1. - abs(vS), 2.) + .7 * smoothstep(.3, 0., abs(vS))); o = vec4(pow(mix(uTint, vec3(1.), .3 * a), vec3(1. / 2.2)) * a, 0.) * (1. - uClose); }`;
// The lights themselves. They are drawn before the glass, so they always pass behind it.
const UNDER_V = SHARED + PLACE + `
layout(location = 0) in vec3 aP; uniform vec3 uAt; uniform float uBig; out vec2 vU; void main() { vU = sign(aP.xy); gl_Position = place(uAt + vec3(vU * 66. * uBig, 0.)); }`, UNDER_F = SHARED + `
in vec2 vU; uniform vec3 uTint; uniform float uShow; out vec4 o; void main() { float d = length(vU) * 66.; float core = smoothstep(11.5, 6., d); vec3 c = mix(uTint * 1.1, vec3(1.), .85 * smoothstep(8., 2., d)) * core + uTint * (.5 * exp(-d * d / 420.) + .1 * exp(-d * d / 1900.)) * smoothstep(66., 40., d); o = vec4(pow(c, vec3(1. / 2.2)) * smoothstep(66., 30., d), core) * uShow; }`;
// Dust that hangs in the air and only shows, and only moves, where there is light
const DUST = 150, DUST_V = SHARED + PLACE + `
layout(location = 0) in vec3 aP; uniform float uScale; out float vA; out vec3 vC;
void main() {
  float i = float(gl_VertexID); vec3 h = fract(sin(vec3(i * 12.99, i * 78.23, i * 37.72)) * 43758.5); vec2 q = vec2(uSize.x, uSize.y + 200.);
  float y = uFrom.y - 100. + mod(h.y * q.y - uT * (6. + 16. * h.z) - uFrom.y * 1., q.y); vec3 p = vec3(h.x * q.x + sin(uT * .3 + i) * 34., y, -40. + 330. * h.z * h.z);
  float l = lit(p.xy); vec3 c = vec3(.55, .65, .8) * l * .5; for (int k = 0; k < 5; k++) { vec2 d = p.xy - uL[k].xy; c += uC[k] * uL[k].w * 2.2 * exp(-dot(d, d) / 30000.); }
  vC = c * (.5 + .5 * sin(uT * (.6 + h.x) + i)); gl_Position = place(p) + aP.x * 0.; gl_PointSize = (1.6 + 3.4 * h.z * h.z * h.z) * uScale / gl_Position.w; vA = 1.;
}`, DUST_F = SHARED + `in float vA; in vec3 vC; out vec4 o; void main() { float d = distance(gl_PointCoord, vec2(.5)); o = vec4(pow(vC, vec3(1. / 2.2)) * smoothstep(.5, .1, d) * .8, 0.) * (1. - uClose); }`;
const DARK_V = `#version 300 es
layout(location = 0) in vec3 aP; out vec2 vU; void main() { vU = aP.xy * .5 + .5; gl_Position = vec4(aP.x, -aP.y, 0., 1.); }`;
const DARK_F = SHARED + `
in vec2 vU; uniform vec2 uFrom, uSize; out vec4 o;
void main() {
  vec2 p = uFrom + vU * uSize; float l = lit(p); vec3 c = vec3(0.);
  for (int i = 0; i < 5; i++) { vec2 d = p - uL[i].xy; float q = dot(d, d), w = uL[i].w; l += min(w, 1.4) * (.95 * exp(-q / 26000.) + .3 * exp(-q / 150000.)); c += uC[i] * w * (.12 * exp(-q / 5200.) + .035 * exp(-q / 52000.)); }
  float n = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5) / 255.;
  o = vec4(pow(c, vec3(1. / 2.2)) * .5 * (1. - uClose), 0.) + vec4(0., 0., 0., clamp(1. - max(l, uDawn * .2), 0., 1.) + n * step(l, .99));
}`;

/** A key: top, four bevels, four sides. aP.z is 1 on the top, .5 at the foot of the bevel, -1 at the bottom. */
function key() {
  const out: number[] = [], quad = (a: number[], b: number[], c: number[], d: number[], n: number[]) => [a, b, c, a, c, d].forEach((p) => out.push(...p, ...n));
  quad([-1, -1, 1], [1, -1, 1], [1, 1, 1], [-1, 1, 1], [0, 0, 1]);
  const ring = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
  ring.forEach((a, i) => {
    const b = ring[(i + 1) % 4], n = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    quad([...a, 1], [...b, 1], [...b, 0.5], [...a, 0.5], [n[0] * 0.72, n[1] * 0.72, 0.69]);
    quad([...a, 0], [...b, 0], [...b, -1], [...a, -1], [n[0], n[1], 0.02]);
  });
  return new Float32Array(out);
}
/** What is cut into the keys: letters from vim, bits of machines, symbols */
function marks() {
  const c = document.createElement('canvas'), S = 128, g = c.getContext('2d')!;
  c.width = c.height = S * MARKS;
  g.fillStyle = '#000'; g.fillRect(0, 0, c.width, c.height);
  g.fillStyle = g.strokeStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineWidth = 4; g.lineCap = 'round';
  const words = ['h', 'j', 'k', 'l', 'esc', ':w', ':q', 'gg', 'dd', '{ }', '0x', '&&', '$', '~', '/', '#', 'ctrl', 'tab', 'fn', '⌘', '0', '1', '*p', '->', 'sh', 'cd', 'if', '!='];
  const draw: ((r: number) => void)[] = [
    () => { g.beginPath(); g.arc(0, 0, 24, 0, 7); g.stroke(); g.beginPath(); g.moveTo(-15, 11); g.lineTo(15, -11); g.stroke(); }, // a screw
    () => { for (let i = -2; i < 3; i++) { g.beginPath(); g.moveTo(-28, i * 13); g.lineTo(28, i * 13); g.stroke(); } }, // a vent
    () => { g.strokeRect(-20, -20, 40, 40); for (let i = -1; i < 2; i++) for (const s of [-1, 1]) { g.beginPath(); g.moveTo(i * 12, s * 21); g.lineTo(i * 12, s * 33); g.moveTo(s * 21, i * 12); g.lineTo(s * 33, i * 12); g.stroke(); } }, // a chip
    () => { for (let x = -1; x < 2; x++) for (let y = -1; y < 2; y++) { g.beginPath(); g.arc(x * 18, y * 18, 4.5, 0, 7); g.fill(); } },
    () => { g.beginPath(); g.moveTo(-28, 14); g.lineTo(-8, 14); g.lineTo(10, -14); g.lineTo(28, -14); g.stroke(); for (const s of [-1, 1]) { g.beginPath(); g.arc(s * 32, -s * 14, 5, 0, 7); g.stroke(); } }, // a trace
    () => { g.strokeRect(-24, -8, 16, 16); g.strokeRect(-8, -8, 16, 16); g.strokeRect(8, -8, 16, 16); g.strokeRect(-8, -24, 16, 16); g.strokeRect(-8, 8, 16, 16); }, // the net of the cube
    () => { for (const s of [16, 28]) g.strokeRect(-s, -s, s * 2, s * 2); },
    () => { g.beginPath(); g.moveTo(-20, 8); g.lineTo(0, -14); g.lineTo(20, 8); g.stroke(); },
  ];
  for (let i = 0; i < MARKS * MARKS; i++) {
    g.save(); g.translate(((i % MARKS) + 0.5) * S, (Math.floor(i / MARKS) + 0.5) * S);
    const w = words[i % 41];
    if (w) { g.font = `600 ${w.length > 2 ? 34 : 50}px "JetBrains Mono", ui-monospace, monospace`; g.fillText(w, 0, 2); } else draw[i % draw.length](i);
    g.restore();
  }
  return c;
}

const PLATE = 48, ROUND = 24; // at most this many plates on show at once
export async function floor(back: HTMLCanvasElement, front: HTMLCanvasElement, colors: string[], ground: string) {
  const attributes: WebGLContextAttributes = { alpha: true, premultipliedAlpha: true, antialias: false, powerPreference: 'low-power' };
  const gl = back.getContext('webgl2', attributes) as WebGL2RenderingContext | null, dk = front.getContext('webgl2', { ...attributes, depth: false }) as WebGL2RenderingContext | null;
  if (!gl || !dk) return null;
  const made: [WebGL2RenderingContext, WebGLProgram][] = [];
  const build = (g: WebGL2RenderingContext, v: string, f: string) => {
    const p = g.createProgram()!;
    for (const [type, src] of [[g.VERTEX_SHADER, v], [g.FRAGMENT_SHADER, f]] as const) { const s = g.createShader(type)!; g.shaderSource(s, src); g.compileShader(s); g.attachShader(p, s); }
    g.linkProgram(p);
    made.push([g, p]);
    const seen = new Map<string, WebGLUniformLocation | null>();
    return { p, at: (n: string) => { if (!seen.has(n)) seen.set(n, g.getUniformLocation(p, n)); return seen.get(n)!; } };
  };
  const keys = build(gl, KEYS_V, KEYS_F), text = build(gl, TEXT_V, TEXT_F), dark = build(dk, DARK_V, DARK_F), pic = build(gl, PIC_V, PIC_F), tail = build(gl, TAIL_V, TAIL_F), dust = build(gl, DUST_V, DUST_F), under = build(gl, UNDER_V, UNDER_F), glass = build(gl, GLASS_V, GLASS_F);
  // Building these takes a while, on Windows most of all, and asking about one too early stops the page until it is done. So hand
  // them all over first, and look in now and then
  const quick = [gl, dk].map((g) => g.getExtension('KHR_parallel_shader_compile'));
  if (quick[0] && quick[1]) for (const since = performance.now(); performance.now() - since < 5000 && !made.every(([g, p]) => g.isContextLost() || g.getProgramParameter(p, quick[0]!.COMPLETION_STATUS_KHR)); ) await new Promise((r) => setTimeout(r, 8));
  if (quick[0] && quick[1] && !made.every(([g, p]) => g.getProgramParameter(p, quick[0]!.COMPLETION_STATUS_KHR))) return null; // too slow for all this
  for (const [g, p] of made) if (!g.getProgramParameter(p, g.LINK_STATUS)) throw new Error(g.getAttachedShaders(p)?.map((s) => g.getShaderInfoLog(s)).join('\n') + (g.getProgramInfoLog(p) ?? ''));
  // Drawn with smooth edges into `rough`, flattened into `scene`, and that is what the glass looks through
  const rough = gl.createFramebuffer(), flat = gl.createFramebuffer(), color = gl.createRenderbuffer(), depth = gl.createRenderbuffer();
  let scene: WebGLTexture | null = null;
  const trails = colors.map(() => new Float32Array(TRAIL * 3)), hues = colors.map(hex);
  let shown: { x: number; y: number; w: number; h: number; crop: number[]; tex: WebGLTexture }[] = [];
  const loaded = new Map<string, WebGLTexture>();
  const shape = key(), COUNT = shape.length / 6, verts = new Float32Array(6 * 200); // the ribbons and the dust only count vertices, and need this many
  verts.set(shape);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, verts, gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 24, 0); gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 24, 12);
  dk.bindBuffer(dk.ARRAY_BUFFER, dk.createBuffer()); dk.bufferData(dk.ARRAY_BUFFER, new Float32Array([-1, -1, 0, 1, -1, 0, -1, 1, 0, 1, 1, 0]), dk.STATIC_DRAW);
  dk.enableVertexAttribArray(0); dk.vertexAttribPointer(0, 3, dk.FLOAT, false, 0, 0);
  const picture = (unit: number, source: TexImageSource, old?: WebGLTexture | null) => {
    if (old) gl.deleteTexture(old);
    const t = gl.createTexture();
    gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source); gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return t;
  };
  picture(1, marks());
  let KEY = 46;
  const C = new Float32Array(colors.flatMap(hex)), G = [1, 3, 5].map((i) => parseInt(ground.slice(i, i + 2), 16) / 255);
  let map: WebGLTexture | null = null, W = 1, H = 1, D = 1, finest = Math.min(1.25, devicePixelRatio), scale = finest, sized = '', slabs = new Float32Array(0), seen = new Float32Array(PLATE * 4), many = 0, words: { x: number; y: number; w: number; h: number; deep: number; tex: WebGLTexture | null; px: number[] }[] = [];

  function size() {
    const h = H + MARGIN * 2, now = `${W} ${H} ${scale}`;
    if (now === sized) return; // the page got longer, but the window is the same
    sized = now;
    back.width = Math.round(W * scale); back.height = Math.round(h * scale);
    front.width = Math.ceil(W / 5); front.height = Math.ceil(h / 5);
    for (const c of [back, front]) { c.style.width = `${W}px`; c.style.height = `${h}px`; }
    const g = gl!, w = back.width, q = back.height, many = Math.min(4, g.getParameter(g.MAX_SAMPLES));
    g.bindFramebuffer(g.FRAMEBUFFER, rough);
    g.bindRenderbuffer(g.RENDERBUFFER, color); g.renderbufferStorageMultisample(g.RENDERBUFFER, many, g.RGBA8, w, q); g.framebufferRenderbuffer(g.FRAMEBUFFER, g.COLOR_ATTACHMENT0, g.RENDERBUFFER, color);
    g.bindRenderbuffer(g.RENDERBUFFER, depth); g.renderbufferStorageMultisample(g.RENDERBUFFER, many, g.DEPTH_COMPONENT24, w, q); g.framebufferRenderbuffer(g.FRAMEBUFFER, g.DEPTH_ATTACHMENT, g.RENDERBUFFER, depth);
    if (scene) g.deleteTexture(scene);
    scene = g.createTexture(); g.activeTexture(g.TEXTURE4); g.bindTexture(g.TEXTURE_2D, scene); g.texStorage2D(g.TEXTURE_2D, 6, g.RGBA8, w, q);
    g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MIN_FILTER, g.LINEAR_MIPMAP_LINEAR); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_S, g.CLAMP_TO_EDGE); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE);
    g.bindFramebuffer(g.FRAMEBUFFER, flat); g.framebufferTexture2D(g.FRAMEBUFFER, g.COLOR_ATTACHMENT0, g.TEXTURE_2D, scene, 0);
    gl!.viewport(0, 0, back.width, back.height); dk!.viewport(0, 0, front.width, front.height);
  }
  /** Read where everything on the page is. `down` says how far down something is, on a page `tall` high. `plates` stand up from the floor and hold the text and the `pictures`; `heads` are letters. */
  function lay(plates: Element[], pictures: Element[], heads: HTMLElement[], tall: number, high: number, down: (el: Element, top: number) => number) {
    W = document.documentElement.clientWidth; H = high; D = tall;
    KEY = W < 700 ? 30 : 46;
    size();
    const at = (el: Element) => { const r = el.getBoundingClientRect(); return { x: r.left, y: down(el, r.top), w: r.width, h: r.height }; };
    const k = Math.min(512 / W, 4096 / D), c = document.createElement('canvas'), g = c.getContext('2d')!;
    c.width = Math.round(W * k); c.height = Math.round(D * k);
    g.fillStyle = '#000'; g.fillRect(0, 0, c.width, c.height);
    g.scale(k, k); g.globalCompositeOperation = 'lighter';
    g.fillStyle = '#900'; // glass lets some light through
    many = 0;
    if (slabs.length < plates.length * 4) slabs = new Float32Array(plates.length * 4);
    for (const b of plates) { const r = at(b); if (!r.w) continue; slabs.set([r.x, r.y, r.w, r.h], many++ * 4); g.beginPath(); g.roundRect(r.x, r.y, r.w, r.h, Math.min(ROUND, r.h / 2)); g.fill(); }
    g.fillStyle = '#f00';
    shown = [];
    for (const b of pictures) if (b instanceof HTMLImageElement) {
      const hang = () => {
        const r = at(b), src = b.currentSrc || b.src;
        if (!r.w || !b.naturalWidth) return;
        if (!loaded.has(src)) loaded.set(src, picture(3, b)!);
        const s = Math.max(r.w / b.naturalWidth, r.h / b.naturalHeight), cw = r.w / s / b.naturalWidth, ch = r.h / s / b.naturalHeight, top = getComputedStyle(b).objectPosition.endsWith(' 0%') ? 0 : (1 - ch) / 2;
        shown.push({ ...r, crop: [(1 - cw) / 2, top, cw, ch], tex: loaded.get(src)! });
      };
      if (b.complete && b.naturalWidth) hang(); else { b.loading = 'eager'; b.addEventListener('load', hang, { once: true }); }
    }
    for (const w of words) gl!.deleteTexture(w.tex);
    words = heads.map((el) => {
      const s = getComputedStyle(el), px = parseFloat(s.fontSize), range = document.createRange(); range.selectNodeContents(el);
      const r = range.getBoundingClientRect(), pad = 6, q = Math.min(2, 1500 / r.width), t = document.createElement('canvas'), h = t.getContext('2d')!;
      t.width = Math.ceil((r.width + pad * 2) * q); t.height = Math.ceil((r.height + pad * 2) * q);
      h.fillStyle = '#000'; h.fillRect(0, 0, t.width, t.height);
      const write = (g: CanvasRenderingContext2D, x: number, y: number) => {
        g.font = `${s.fontWeight} ${px}px ${s.fontFamily}`; (g as unknown as { letterSpacing: string }).letterSpacing = s.letterSpacing; g.textBaseline = 'alphabetic';
        const m = g.measureText('x'); g.fillText(el.textContent!.trim(), x, y + (r.height - m.fontBoundingBoxAscent - m.fontBoundingBoxDescent) / 2 + m.fontBoundingBoxAscent);
      };
      h.scale(q, q); h.fillStyle = '#fff'; write(h, pad, pad);
      const y = down(el, r.top);
      write(g, r.left, y);
      return { x: r.left - pad, y: y - pad, w: r.width + pad * 2, h: r.height + pad * 2, deep: Math.min(74, px * 0.55), tex: picture(2, t), px: [1 / t.width, 1 / t.height] };
    });
    map = picture(0, c, map);
  }
  const L = new Float32Array(20), B = new Float32Array(32);
  let owed = 0, drawn = -1;
  function common(g: WebGL2RenderingContext, p: ReturnType<typeof build>, v: View, from: number) {
    g.useProgram(p.p);
    g.uniform4fv(p.at('uL'), L); g.uniform3fv(p.at('uC'), C); g.uniform1f(p.at('uFront'), v.front); g.uniform4fv(p.at('uB'), B);
    g.uniform2f(p.at('uDoc'), W, D); g.uniform1f(p.at('uT'), v.time); g.uniform1f(p.at('uClose'), v.close); g.uniform1f(p.at('uDawn'), v.dawn); g.uniform1fv(p.at('uBeat'), v.beat);
    g.uniform2f(p.at('uFrom'), 0, from); g.uniform2f(p.at('uSize'), W, H + MARGIN * 2);
  }
  function draw(v: View) {
    const from = Math.max(0, Math.min(D - H - MARGIN * 2, v.y - MARGIN)), eye = v.y + H / 2;
    v.lights.forEach((l, i) => L.set([l.x, l.y, l.z, l.power], i * 4));
    B.fill(0); for (let i = 0; i < 8; i++) B.set(v.rooms[i] ? [v.rooms[i].top, v.rooms[i].bottom, v.rooms[i].bright, v.rooms[i].hue] : [-1e6, -1e6, 0, 0], i * 4);
    back.style.transform = front.style.transform = `translate3d(0,${from}px,0)`;
    const g = gl!, tall = H + MARGIN * 2, use = (p: ReturnType<typeof build>) => { common(g, p, v, from); g.uniform2f(p.at('uEye'), W / 2, eye); g.uniform1i(p.at('uMap'), 0); g.uniform1i(p.at('uText'), 2); };
    const mouse = (p: ReturnType<typeof build>) => g.uniform3f(p.at('uMouse'), v.mouse[0], v.mouse[1], v.mouse[0] < -999 ? 0 : 1);
    g.bindFramebuffer(g.FRAMEBUFFER, rough);
    g.clearColor(0, 0, 0, 1); g.clear(g.COLOR_BUFFER_BIT | g.DEPTH_BUFFER_BIT);
    g.disable(g.BLEND); g.activeTexture(g.TEXTURE2);
    g.enable(g.DEPTH_TEST); g.enable(g.BLEND); g.blendFunc(g.ONE, g.ONE_MINUS_SRC_ALPHA);
    use(keys); g.uniform1i(keys.at('uMarks'), 1); mouse(keys);
    g.uniform3f(keys.at('uGround'), G[0], G[1], G[2]); g.uniform2f(keys.at('uFall'), v.fall, H * 0.75);
    // Keys lower down look closer together, so take a few more than fit
    const more = 1 + 170 / EYE, x0 = Math.floor((W / 2 - (W / 2) * more) / KEY), cols = Math.ceil((W * more) / KEY) + 2, y0 = Math.floor((eye + (from - eye) * more) / KEY), rows = Math.ceil((tall * more) / KEY) + 2;
    g.uniform4i(keys.at('uGrid'), x0, y0, cols, rows); g.uniform1f(keys.at('uKey'), KEY);
    g.drawArraysInstanced(g.TRIANGLES, 0, COUNT, cols * rows);
    g.depthMask(false);
    const near = (w: { y: number; h: number }) => w.y < from + tall + 60 && w.y + w.h > from - 60;
    if (v.close < 0.6) {
      use(text);
      words.forEach((w, i) => { const on = v.heads[i] ?? 1; if (!near(w) || on < 0.01) return; g.uniform1f(text.at('uOn'), on); g.bindTexture(g.TEXTURE_2D, w.tex); g.uniform4f(text.at('uRect'), w.x, w.y, w.w, w.h); g.uniform1f(text.at('uDeep'), w.deep); g.uniform2f(text.at('uPx'), w.px[0], w.px[1]); g.drawArraysInstanced(g.TRIANGLES, 0, 6, LAYERS); });
    }
    use(under);
    v.lights.forEach((l, i) => { if (l.under > 0.01) { g.uniform3f(under.at('uAt'), l.x, l.y, l.z); g.uniform1f(under.at('uShow'), l.under); g.uniform1f(under.at('uBig'), l.size); g.uniform3fv(under.at('uTint'), hues[i]); g.drawArrays(g.TRIANGLES, 0, 6); } });
    g.blendFunc(g.ONE, g.ONE);
    use(tail); g.uniform1f(tail.at('uWide'), 9);
    // A ribbon is as long as the last two thirds of a second, however often the screen is drawn
    const fresh = drawn < 0;
    owed += fresh ? 0 : Math.max(0, v.time - drawn) * 60; drawn = v.time;
    const steps = Math.min(TRAIL / 2, Math.floor(owed)); owed = Math.min(1, owed - steps);
    v.lights.forEach((l, i) => {
      const t = trails[i], [x, y, z] = t, far = fresh || Math.hypot(l.x - x, l.y - y) > 260 * Math.max(1, steps);
      if (steps) t.copyWithin(steps * 3, 0, (TRAIL - steps) * 3);
      for (let k = 0; k < Math.max(1, steps); k++) { const b = steps ? k / steps : 0; t[k * 3] = l.x + (x - l.x) * b; t[k * 3 + 1] = l.y + (y - l.y) * b; t[k * 3 + 2] = l.z + (z - l.z) * b; }
      if (l.power < 0.5 || far) { // asleep, or it was moved: no ribbon
         for (let k = 1; k < TRAIL; k++) t.set([l.x, l.y, l.z], k * 3); return; }
      g.uniform3fv(tail.at('uTrail'), t); g.uniform3fv(tail.at('uTint'), hues[i]); g.drawArrays(g.TRIANGLE_STRIP, 0, TRAIL * 2);
    });
    use(dust); g.uniform1f(dust.at('uScale'), scale); g.drawArrays(g.POINTS, 0, DUST);
    g.depthMask(true); g.disable(g.DEPTH_TEST);
    // Flatten it, make its blurred copies, and lay the glass over it
    const w = back.width, h = back.height;
    g.bindFramebuffer(g.READ_FRAMEBUFFER, rough); g.bindFramebuffer(g.DRAW_FRAMEBUFFER, flat); g.blitFramebuffer(0, 0, w, h, 0, 0, w, h, g.COLOR_BUFFER_BIT, g.NEAREST);
    g.activeTexture(g.TEXTURE4); g.bindTexture(g.TEXTURE_2D, scene); g.generateMipmap(g.TEXTURE_2D);
    g.bindFramebuffer(g.READ_FRAMEBUFFER, flat); g.bindFramebuffer(g.DRAW_FRAMEBUFFER, null); g.blitFramebuffer(0, 0, w, h, 0, 0, w, h, g.COLOR_BUFFER_BIT, g.NEAREST);
    g.bindFramebuffer(g.FRAMEBUFFER, null); g.blendFunc(g.ONE, g.ONE_MINUS_SRC_ALPHA);
    let first = 0;
    for (let k = 0; k < many && first < PLATE; k++) if (near({ y: slabs[k * 4 + 1], h: slabs[k * 4 + 3] })) {
      seen.set(slabs.subarray(k * 4, k * 4 + 4), first * 4);
      first++;
    }
    if (first) { use(glass); mouse(glass); g.uniform1i(glass.at('uScene'), 4); g.uniform1f(glass.at('uRound'), ROUND); g.uniform4fv(glass.at('uSlab'), seen); g.drawArraysInstanced(g.TRIANGLES, 0, 6, first); }
    g.activeTexture(g.TEXTURE2);
    if (v.close < 0.6) { use(pic); for (const w of shown) if (near(w)) { g.bindTexture(g.TEXTURE_2D, w.tex); g.uniform4f(pic.at('uRect'), w.x, w.y, w.w, w.h); g.uniform4fv(pic.at('uCrop'), w.crop); g.drawArrays(g.TRIANGLES, 0, 6); } }
    common(dk!, dark, v, from);
    dk!.drawArrays(dk!.TRIANGLE_STRIP, 0, 4);
  }
  return { lay, draw, get scale() { return scale; }, /** Coarser and faster. False when it cannot get any coarser. */ soften() { if (scale <= 0.5) return false; scale *= 0.8; size(); return true; }, sharpen() { scale = finest; size(); } };
}
