// Everything between drawing the scene and seeing it: smooth edges, glow, lens and colour.
// The scene is smoothed once, the glow is worked out small, and one last step does the rest straight onto the canvas.
import * as T from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';

const PASS = 'varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}';
const small = () => new T.WebGLRenderTarget(4, 4, { type: T.HalfFloatType, depthBuffer: false });

// Only what shines, a quarter of the size. One undefined pixel would be smeared into a black block, so those count as dark.
const SHINE = `uniform sampler2D from;uniform vec2 px;varying vec2 v;
vec3 pick(vec2 o){vec3 c=texture2D(from,v+o*px).rgb;float l=dot(c,vec3(.2126,.7152,.0722));if(!(l>=0.&&l<1e4))return vec3(0.);float p=max(c.r,max(c.g,c.b));l=max(l,p*.45);return c*smoothstep(.85,.86,l)*min(1.,1.9/max(p,.001));}
void main(){gl_FragColor=vec4((pick(vec2(-1.,-1.))+pick(vec2(1.,-1.))+pick(vec2(-1.,1.))+pick(vec2(1.,1.)))*.25,1.);}`;
const blur = (n: number) => {
  // Neighbouring samples are read in pairs, between two pixels, which halves the work
  const w = Array.from({ length: n }, (_, i) => Math.exp((-0.5 * i * i) / (n * n)));
  const taps: [number, number][] = [];
  for (let i = 1; i < n; i += 2) { const a = w[i], b = w[i + 1] ?? 0; taps.push([(i * a + (i + 1) * b) / (a + b), a + b]); }
  const sum = w[0] + 2 * taps.reduce((s, t) => s + t[1], 0), f = (x: number) => x.toFixed(6);
  return `uniform sampler2D from;uniform vec2 px;varying vec2 v;void main(){vec3 s=texture2D(from,v).rgb*${f(w[0] / sum)};${taps.map(([o, k]) => `s+=(texture2D(from,v+px*${f(o)}).rgb+texture2D(from,v-px*${f(o)}).rgb)*${f(k / sum)};`).join('')}gl_FragColor=vec4(s,1.);}`;
};
const LAST = `uniform sampler2D from,g0,g1,g2,g3;uniform float t,w,glow;varying vec2 v;
void main(){vec2 c=v-.5;float r=dot(c,c);
vec2 u=v+w*vec2(sin(v.y*15.+t*1.1)+.6*sin(v.y*31.-t*.8),cos(v.x*13.+t*.9))*.0016;vec2 a=c*r*.007*w;
vec3 k=vec3(texture2D(from,u+a).r,texture2D(from,u).g,texture2D(from,u-a).b);
k+=glow*(texture2D(g0,u).rgb*1.08+texture2D(g1,u).rgb*.60+texture2D(g2,u).rgb*.64+texture2D(g3,u).rgb*.68);
k*=1.-r*.75;
// A lamp burns pale in the middle and keeps its colour in the halo, the way it does in the film
float p=max(k.r,max(k.g,k.b));if(p>1.7){vec3 h=mix(k,vec3(dot(k,vec3(.3333))),vec3(.1,.26,.16));k=mix(k,(1.-exp(-h*.95))*1.25,smoothstep(1.7,2.5,p));}
gl_FragColor=vec4(k,1.);
#include <tonemapping_fragment>
#include <colorspace_fragment>
// a trace of noise, so dark blue fades without steps
gl_FragColor.rgb+=(fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.5453)-.5)/255.;}`;

export function createFinish(r: T.WebGLRenderer, time: { value: number }, crossing: T.ShaderMaterial) {
  const opts = { type: T.HalfFloatType, samples: 4, resolveDepthBuffer: false } as const;
  const world = new T.WebGLRenderTarget(4, 4, opts);
  let sea: T.WebGLRenderTarget | null = null, both: T.WebGLRenderTarget | null = null, W = 4, H = 4;
  const quad = new FullScreenQuad();
  const mat = (fragmentShader: string, uniforms: Record<string, T.IUniform>) => new T.ShaderMaterial({ vertexShader: PASS, fragmentShader, uniforms, depthTest: false, depthWrite: false });
  const shine = mat(SHINE, { from: { value: null }, px: { value: new T.Vector2() } });
  const glows = [5, 7, 9, 11].map((n) => ({ a: small(), b: small(), m: mat(blur(n), { from: { value: null }, px: { value: new T.Vector2() } }), w: 1, h: 1 }));
  const bright = small();
  const last = mat(LAST, { from: { value: null }, t: time, w: { value: 0.12 }, glow: { value: 0.26 }, ...Object.fromEntries(glows.map((g, i) => ['g' + i, { value: g.b.texture }])) });
  const run = (m: T.ShaderMaterial, to: T.WebGLRenderTarget | null) => { quad.material = m; r.setRenderTarget(to); quad.render(r); };

  return {
    /** How much the picture sways, and how strong the glow is. */
    lens: last.uniforms.w as { value: number }, glow: last.uniforms.glow as { value: number },
    resize(w: number, h: number, samples = 4) {
      W = Math.round(w); H = Math.round(h);
      if (world.samples !== samples) { world.samples = samples; world.dispose(); }
      world.setSize(W, H); sea?.setSize(W, H); both?.setSize(W, H);
      if (sea) sea.samples = samples;
      let a = Math.max(1, Math.round(W / 4)), b = Math.max(1, Math.round(H / 4));
      bright.setSize(a, b); shine.uniforms.px.value.set(1 / W, 1 / H);
      for (const g of glows) { g.w = a; g.h = b; g.a.setSize(a, b); g.b.setSize(a, b); a = Math.max(1, a >> 1); b = Math.max(1, b >> 1); }
    },
    /** Build every step ahead of the first frame. */
    async prime(settled: () => Promise<void>) {
      const steps = new T.Scene(), eye = new T.Camera(), sheet = new T.PlaneGeometry(2, 2);
      const add = (m: T.Material) => { steps.add(new T.Mesh(sheet, m)); };
      [shine, crossing, ...glows.map((g) => g.m)].forEach(add);
      r.setRenderTarget(bright); r.compile(steps, eye);
      steps.clear(); add(last);
      r.setRenderTarget(null); r.compile(steps, eye);
      await settled();
      sheet.dispose();
    },
    /** `under` draws the second world while the waterline is crossing. */
    render(scene: T.Scene, cam: T.Camera, dip: null | ((sea: boolean) => void)) {
      let from = world;
      if (dip) {
        if (!sea || !both) { sea = new T.WebGLRenderTarget(W, H, { ...opts, samples: world.samples }); both = new T.WebGLRenderTarget(W, H, { type: T.HalfFloatType, depthBuffer: false }); }
        dip(false); r.setRenderTarget(world); r.render(scene, cam);
        dip(true); r.setRenderTarget(sea); r.render(scene, cam);
        crossing.uniforms.tDiffuse.value = world.texture; crossing.uniforms.sea.value = sea.texture;
        run(crossing, both); from = both;
      } else { r.setRenderTarget(world); r.render(scene, cam); }
      const clear = r.autoClear; r.autoClear = false;
      shine.uniforms.from.value = from.texture; run(shine, bright);
      let input = bright;
      for (const g of glows) {
        const u = g.m.uniforms;
        u.from.value = input.texture; u.px.value.set(1 / g.w, 0); run(g.m, g.a);
        u.from.value = g.a.texture; u.px.value.set(0, 1 / g.h); run(g.m, g.b);
        input = g.b;
      }
      last.uniforms.from.value = from.texture; run(last, null);
      r.autoClear = clear;
    },
    /** Give the extra pictures of a crossing back to the graphics card. */
    dry() { sea?.dispose(); both?.dispose(); sea = both = null; },
    world,
  };
}
