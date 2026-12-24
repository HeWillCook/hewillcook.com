// Under water: what `:dive` swaps in for the sky. Loaded only when someone finds it.
import type * as Three from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { smooth } from './math';

const NOISE = `float hs(vec3 p){p=fract(p*.3183099+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
float ns(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);return mix(mix(mix(hs(i),hs(i+vec3(1,0,0)),f.x),mix(hs(i+vec3(0,1,0)),hs(i+vec3(1,1,0)),f.x),f.y),mix(mix(hs(i+vec3(0,0,1)),hs(i+vec3(1,0,1)),f.x),mix(hs(i+vec3(0,1,1)),hs(i+vec3(1,1,1)),f.x),f.y),f.z);}`;
const CAUSTIC_BAKE = `float caus(vec2 u,float tm){vec2 p=mod(u*6.2831853,6.2831853)-250.,i=p;float c=1.;for(int n=0;n<4;n++){float t=tm*(1.-(3.5/float(n+1)));i=p+vec2(cos(t-i.x)+sin(t+i.y),sin(t-i.y)+cos(t+i.x));c+=1./length(vec2(p.x/(sin(i.x+t)/.005),p.y/(cos(i.y+t)/.005)));}c/=4.;c=1.17-pow(c,1.4);return clamp(pow(abs(c),8.),0.,1.);}`;
const CAUSTIC = `uniform sampler2D uK;float caus(vec2 u,float t){return min(texture2D(uK,u+vec2(t*.05,t*.034)).r,texture2D(uK,u*1.17+vec2(.37-t*.041,t*.029)).r)*1.75;}`;

export function createWater(T: typeof Three, o: { renderer: Three.WebGLRenderer; time: { value: number }; few: number }) {
  const uT = o.time;
  let seed = 7;
  const next = () => ((seed = (seed * 16807) % 2147483647), seed / 2147483647);
  const rnd = (a = 1, b?: number) => (b === undefined ? next() * a : a + next() * (b - a));
  const add = (m: Three.ShaderMaterialParameters) => new T.ShaderMaterial({ transparent: true, depthWrite: false, blending: T.AdditiveBlending, ...m });
  const group = new T.Group();

  const target = new T.WebGLRenderTarget(512, 512, { wrapS: T.RepeatWrapping, wrapT: T.RepeatWrapping, generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter });
  {
    const quad = new T.Mesh(new T.PlaneGeometry(2, 2), new T.ShaderMaterial({ vertexShader: 'varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}', fragmentShader: CAUSTIC_BAKE + 'varying vec2 v;void main(){gl_FragColor=vec4(vec3(caus(v,3.7)),1.);}' }));
    quad.frustumCulled = false;
    const s = new T.Scene();
    s.add(quad);
    o.renderer.setRenderTarget(target);
    o.renderer.render(s, new T.Camera());
    o.renderer.setRenderTarget(null);
  }
  const uK = { value: target.texture };

  const wet = (m: Three.MeshStandardMaterial, k = 1) => {
    m.onBeforeCompile = (s) => {
      s.uniforms.uT = uT;
      s.uniforms.uK = uK;
      s.vertexShader = 'varying vec3 vCW;\n' + s.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\nvCW=(modelMatrix*vec4(transformed,1.)).xyz;');
      s.fragmentShader = 'varying vec3 vCW;uniform float uT;\n' + CAUSTIC + '\n' + s.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        vec3 cN=inverseTransformDirection(normal,viewMatrix);totalEmissiveRadiance+=${k.toFixed(2)}*vec3(.22,.62,.85)*caus(vCW.xz*.15+vCW.y*.05,uT*.45)*(.16+.84*max(cN.y,0.));`);
    };
    m.customProgramCacheKey = () => 'wet' + k;
    return m;
  };
  const metal = (color: string, more = {}) => new T.MeshStandardMaterial({ color, roughness: 0.42, metalness: 0.6, ...more });
  const glow = (c: string, i = 1.6) => new T.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: i, roughness: 0.4 });
  const box = (g: Three.Group, w: number, h: number, d: number, x: number, y: number, z: number, m: Three.Material, rad = 0.05) => {
    const b = new T.Mesh(new RoundedBoxGeometry(w, h, d, 2, Math.min(rad, h / 2.01, w / 2.01, d / 2.01)), m);
    b.position.set(x, y, z);
    b.receiveShadow = true;
    g.add(b);
  };

  // Water, surface and light shafts
  group.add(new T.Mesh(new T.SphereGeometry(120, 32, 24), new T.ShaderMaterial({ side: T.BackSide, depthWrite: false, fog: false, uniforms: { uT }, vertexShader: 'varying vec3 d;void main(){d=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: NOISE + `varying vec3 d;uniform float uT;void main(){vec3 n=normalize(d);float y=n.y;vec3 c=mix(vec3(.001,.005,.01),vec3(.004,.028,.045),smoothstep(-.6,.05,y));c=mix(c,vec3(.018,.15,.21),smoothstep(-.05,.75,y));float s=max(dot(n,normalize(vec3(-.25,.9,-.55))),0.);c+=vec3(.16,.5,.58)*pow(s,9.)*.75;c+=vec3(.12,.02,.012)*pow(max(-y,0.),2.)*.7;c*=.86+.28*ns(n*4.+vec3(0.,uT*.05,0.));gl_FragColor=vec4(c+(hs(n*400.)-.5)*.004,1.);}` })));
  const surface = new T.Mesh(new T.PlaneGeometry(130, 130), add({ side: T.DoubleSide, uniforms: { uT, uK }, vertexShader: 'varying vec3 w;void main(){vec4 p=modelMatrix*vec4(position,1.);w=p.xyz;gl_Position=projectionMatrix*viewMatrix*p;}', fragmentShader: CAUSTIC + 'varying vec3 w;uniform float uT;void main(){float f=smoothstep(48.,4.,length(w.xz-vec2(-4.,-12.)));float a=caus(w.xz*.05,uT*.4),b=caus(w.xz*.083+.3,uT*.5);gl_FragColor=vec4(vec3(.25,.75,.9)*(a*.8+b*.4+.05)*f*f,1.);}' }));
  surface.rotation.x = Math.PI / 2;
  surface.position.y = 13;
  group.add(surface);
  const shafts = Array.from({ length: 11 }, (_, i) => {
    const m = new T.Mesh(new T.PlaneGeometry(rnd(1.6, 4.4), 30), add({ side: T.DoubleSide, uniforms: { uT, p: { value: i * 2.3 }, k: { value: rnd(0.035, 0.085) } }, vertexShader: 'varying vec2 v;void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'varying vec2 v;uniform float uT,p,k;void main(){float x=1.-abs(v.x*2.-1.);float s=.55+.45*sin(v.x*17.+p*3.+uT*.5)*sin(v.x*7.-uT*.31+p);gl_FragColor=vec4(vec3(.3,.8,.95)*x*x*s*smoothstep(0.,.95,v.y)*k*(.7+.3*sin(uT*.4+p)),1.);}' }));
    m.position.set(rnd(-13, 11), 1.5, rnd(-15, 1));
    group.add(m);
    return m;
  });

  // The ridge from the logo, now a reef
  {
    const stone = wet(metal('#4c5b6b', { metalness: 0.85, roughness: 0.55 }), 0.9);
    const reef = new T.Group();
    reef.position.set(0.4, -5.6, -8);
    group.add(reef);
    const slab = (angle: number, x: number, y: number, z: number, edge: string, power: number) => {
      const g = new T.Group();
      g.position.set(x, y, z);
      g.rotation.z = angle;
      reef.add(g);
      const s = Math.sign(angle);
      box(g, 34, 9, 2.2, s * 17, -4.5, 0, stone);
      box(g, 34, 0.05, 0.06, s * 17, 0.01, 1.08, glow(edge, power), 0.02);
    };
    slab(-0.235, 0, 0, 0, '#e84438', 1.7);
    slab(-0.235, -1.5, -1.1, 2.2, '#7e8fa3', 0.12);
    slab(-0.235, -3.2, -2.2, 4.4, '#e84438', 0.4);
    ([['#4f8dff', 1.9], ['#9bb4ce', 0.3], ['#9bb4ce', 0.22], ['#68c7e8', 0.6], ['#9b8aff', 0.5]] as const).forEach(([c, i], n) => slab(0.36, 0.1 + n * 1.7, -n * 0.75, n * 1.7, c, i));
    const k = document.createElement('canvas');
    k.width = k.height = 256;
    const g = k.getContext('2d')!;
    const a = g.createRadialGradient(128, 128, 10, 128, 128, 72);
    a.addColorStop(0, '#fff');
    a.addColorStop(1, '#000');
    g.fillStyle = a;
    g.fillRect(0, 0, 256, 256);
    const floor = wet(metal('#1a242e', { metalness: 0.3, roughness: 0.9 }), 0.55);
    floor.transparent = true;
    floor.alphaMap = new T.CanvasTexture(k);
    const bed = new T.Mesh(new T.PlaneGeometry(140, 140), floor);
    bed.rotation.x = -Math.PI / 2;
    bed.position.y = -9.2;
    group.add(bed);
  }
  // A lit burner on the sea floor
  const burner = new T.Group();
  burner.position.set(0, -7.6, -0.5);
  group.add(burner);
  const coils = [1, 1.7, 2.4, 3.1].map((r) => {
    const m = new T.Mesh(new T.TorusGeometry(r, 0.13, 12, 72), glow('#ff4326', 1.5));
    m.rotation.x = Math.PI / 2;
    burner.add(m);
    return m;
  });
  const plate = new T.Mesh(new T.CylinderGeometry(3.6, 3.8, 0.5, 64), metal('#0d1013', { metalness: 0.9, roughness: 0.35 }));
  plate.position.y = -0.35;
  burner.add(plate);

  // Bubbles
  const count = Math.round(170 * o.few);
  const bubbles = new T.InstancedMesh(new T.SphereGeometry(1, 16, 12), add({ vertexShader: 'varying vec3 n,e;void main(){vec4 p=modelViewMatrix*instanceMatrix*vec4(position,1.);n=normalize(mat3(modelViewMatrix)*mat3(instanceMatrix)*normal);e=normalize(-p.xyz);gl_Position=projectionMatrix*p;}', fragmentShader: 'varying vec3 n,e;void main(){vec3 m=normalize(n);float f=clamp(1.-dot(m,e),0.,1.);float h=pow(max(dot(m,normalize(vec3(-.45,.75,.5))),0.),42.);gl_FragColor=vec4(vec3(.32,.78,.95)*pow(f,2.6)*.55+vec3(.9,1.,1.)*h*.9+vec3(.5,.1,.05)*max(-m.y,0.)*f*.22,1.);}' }), count);
  bubbles.frustumCulled = false;
  group.add(bubbles);
  interface Bubble { wide: boolean; x: number; y: number; z: number; s: number; v: number; p: number }
  const born = (b: Bubble, first = false) => {
    const a = rnd(6.283), q = Math.sqrt(rnd()) * (b.wide ? 13 : 3.2);
    b.x = Math.cos(a) * q;
    b.z = Math.sin(a) * q - (b.wide ? 3 : 0.5);
    b.y = first ? rnd(-8, 12) : -7.6;
    b.s = rnd() ** 2.2 * 0.17 + 0.025;
    b.v = 0.7 + b.s * 7 + rnd(0.5);
    b.p = rnd(6.283);
  };
  const air = Array.from({ length: count }, (_, i) => { const b = { wide: i % 3 === 0 } as Bubble; born(b, true); return b; });

  // Fish
  const school = Math.round(64 * o.few);
  const bodyGeo = new T.SphereGeometry(1, 10, 8);
  bodyGeo.scale(0.13, 0.24, 0.62);
  const bp = bodyGeo.attributes.position;
  for (let i = 0; i < bp.count; i++) {
    const z = bp.getZ(i);
    if (z < -0.1) { const k = 1 + (z + 0.1) * 1.4; bp.setX(i, bp.getX(i) * k); bp.setY(i, bp.getY(i) * k); }
  }
  const tail = new T.ConeGeometry(0.24, 0.36, 4);
  tail.scale(0.14, 1, 1);
  tail.rotateX(Math.PI / 2);
  tail.translate(0, 0, -0.68);
  const fishGeo = mergeGeometries([bodyGeo.toNonIndexed(), tail.toNonIndexed()]);
  fishGeo.computeVertexNormals();
  const scales = metal('#fff', { metalness: 0.75, roughness: 0.3 });
  scales.onBeforeCompile = (s) => {
    s.uniforms.uT = uT;
    s.vertexShader = 'uniform float uT;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed.x+=sin(transformed.z*4.5+uT*8.+float(gl_InstanceID)*1.7)*.13*(.62-transformed.z);');
  };
  const fish = new T.InstancedMesh(fishGeo, scales, school);
  fish.frustumCulled = false;
  group.add(fish);
  const c = new T.Color();
  const swim = Array.from({ length: school }, (_, i) => {
    fish.setColorAt(i, c.set(i % 11 === 0 ? '#e84438' : i % 7 === 0 ? '#4f8dff' : '#9bb4ce'));
    return { a: rnd(-1.5, 1.5), r: rnd(-1.5, 2.6), y: rnd(-1.1, 1.1), p: rnd(6.283), s: rnd(0.36, 0.62), on: 1 };
  });

  const helper = new T.Object3D(), ahead = new T.Vector3();
  const place = (f: (typeof swim)[number], t: number, v: Three.Vector3) => {
    const A = t * 0.24 + f.a, R = 7.4 + f.r + Math.sin(t * 0.5 + f.p) * 0.35;
    return v.set(Math.cos(A) * R, 1.1 + f.y + Math.sin(A * 2 + t * 0.1) * 1.1 + Math.sin(t * 0.8 + f.p) * 0.15, Math.sin(A) * R * 0.85);
  };

  return {
    group,
    frame(t: number, dt: number, calm: number, eye: Three.Vector3) {
      shafts.forEach((m, i) => {
        m.rotation.y = Math.atan2(eye.x - m.position.x, eye.z - m.position.z);
        m.rotation.z = -0.17 + Math.sin(t * 0.13 + i) * 0.03;
      });
      coils.forEach((m, i) => (m.material.emissiveIntensity = 1.4 + 0.25 * Math.sin(t * 1.3 + i)));
      air.forEach((b, i) => {
        b.y += b.v * dt;
        if (Math.abs(b.x) < 2.7 && Math.abs(b.z) < 2.7 && b.y > -3.2 && b.y < 2.6 && calm > 0.5) {
          const l = Math.hypot(b.x, b.z) || 1;
          b.x += (b.x / l) * dt * 2.6;
          b.z += (b.z / l) * dt * 2.6;
        }
        if (b.y > 12.8) born(b);
        const clear = b.z > 1.5 ? calm + (1 - calm) * smooth(Math.abs(b.x), 2.2, 2.9) : 1;
        const s = clear * b.s * smooth(b.y, -7.6, -6.4) * (1 + (b.y + 7) * 0.02);
        helper.position.set(b.x + Math.sin(t * 2 + b.p) * 0.1, b.y, b.z + Math.cos(t * 1.7 + b.p) * 0.1);
        helper.rotation.set(0, 0, 0);
        helper.scale.set(s * (1 + 0.12 * Math.sin(t * 6 + b.p)), s * (1 - 0.1 * Math.sin(t * 6 + b.p)), s);
        helper.updateMatrix();
        bubbles.setMatrixAt(i, helper.matrix);
      });
      bubbles.instanceMatrix.needsUpdate = true;
      swim.forEach((f, i) => {
        place(f, t, helper.position);
        helper.lookAt(place(f, t + 0.25, ahead));
        // Nothing swims between you and the text. From further out a few may cross in front of the cube,
        // but each has to swim in from the side: none of them appears in the middle.
        const aside = Math.max(Math.abs(helper.position.x) - 2.6, Math.abs(helper.position.y) - 2.6), front = helper.position.z > 0;
        const may = !front || aside > 0.9 || (i % 6 === 0 && calm > 0.97 && f.on > 0.6);
        f.on = Math.max(0, Math.min(1, f.on + (may ? dt / 0.9 : -dt / 0.35)));
        if (!dt) f.on = may ? 1 : 0;
        helper.scale.setScalar(f.s * f.on * f.on * (3 - 2 * f.on));
        helper.updateMatrix();
        fish.setMatrixAt(i, helper.matrix);
      });
      fish.instanceMatrix.needsUpdate = true;
    },
  };
}
export type Water = ReturnType<typeof createWater>;
