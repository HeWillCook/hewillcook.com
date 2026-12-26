// The Blender side of the cube: metal body, screens, ring, sky and floating props.
// Everything here is decoration around the live pages in cube.ts.
import * as T from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { createFinish } from './finish';
import type { Pose } from './cube';
import { calm, createTrays } from './trays';
import { SIDES } from './cube';
import { SPOTS } from './panes';
import { createDog } from './dog';
import { clamp, mix, smooth } from './math';
import liftAtHandoff from './data/lift.json';
import propData from './data/props.json';

export const S = 4;
// Above the line is one world, below it the other. The line is a sheet of moving water: a dark lip, a bright
// edge, foam and bubbles torn off underneath, and everything just below it bent by the wave.
const WATERLINE = `varying vec2 u;uniform sampler2D tDiffuse,sea;uniform float y,v,t,aspect,drops;
float h1(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float n2(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h1(i),h1(i+vec2(1,0)),f.x),mix(h1(i+vec2(0,1)),h1(i+vec2(1,1)),f.x),f.y);}
float fb(vec2 p){return n2(p)*.55+n2(p*2.1+7.)*.28+n2(p*4.3+3.)*.17;}
void main(){
  float x=u.x*aspect,a=.35+v;
  float w=y+a*(.034*sin(x*3.1+t*3.3)+.018*sin(x*7.3-t*4.6)+.05*(fb(vec2(x*2.6+t*.9,t*1.4))-.5)+.012*(n2(vec2(x*19.,t*5.))-.5));
  float d=w-u.y;
  vec2 bend=vec2(fb(vec2(x*5.,u.y*7.-t*2.))-.5,fb(vec2(x*5.+9.,u.y*7.-t*2.))-.5);
  float near=exp(-max(d,0.)*7.);
  vec2 q=u+bend*(.012+.13*near*a)-vec2(0.,.05*near*a);
  vec2 dq=vec2(0.);float shine=0.;
  if(drops>.01){vec2 g=vec2(x*7.,u.y*5.+t*.25);vec2 c=floor(g),f=fract(g)-.5;float k=h1(c);vec2 o=(vec2(h1(c+3.),h1(c+9.))-.5)*.5;f-=o;f.y*=.72;float rr=.05+.12*k;float m=smoothstep(rr,rr*.55,length(f))*step(.7,k)*drops;dq=-f*m*.42;shine=m*pow(clamp(1.-length(f-vec2(-.04,.06))/rr,0.,1.),4.);dq.x+=(fb(vec2(x*9.,u.y*2.+t*1.2))-.5)*.02*drops;}
  vec3 air=texture2D(tDiffuse,clamp(u+dq,0.,1.)).rgb+vec3(.2,.26,.3)*shine;
  vec3 wet=texture2D(sea,clamp(q,0.,1.)).rgb;
  float murk=near*a;wet=mix(wet,vec3(.02,.2,.27),murk*.45);
  // bubbles pulled under by the surface
  float bub=0.;for(int i=0;i<3;i++){float s=9.+float(i)*8.;vec2 g=vec2(x*s,(u.y-y*.55)*s-t*(1.2+float(i)*.7));vec2 c=floor(g),f=fract(g)-.5;float k=h1(c+float(i)*17.);vec2 o=(vec2(h1(c+1.7),h1(c+5.1))-.5)*.55;float l=length(f-o),R=.07+.17*k;bub+=(smoothstep(R,R-.05,l)*smoothstep(R*.35,R,l)*.8+smoothstep(R*.35,0.,length(f-o-vec2(-R*.35,R*.35)))*.9)*step(.5,k);}
  wet+=vec3(.35,.8,.95)*bub*exp(-max(d,0.)*5.)*a*.55;
  float foam=smoothstep(.45,.75,fb(vec2(x*14.+t*1.5,u.y*20.-t*3.)))*exp(-max(d,0.)*22.)*a;
  wet+=vec3(.55,.8,.88)*foam*.7;
  float e=fwidth(d)*1.2+.0008;
  vec3 c=mix(air,wet,smoothstep(-e,e,d));
  float on=smoothstep(0.,.05,a-.35+.02);
  c*=1.-.75*exp(-pow((d+.006)/.006,2.))*1.;
  c+=vec3(.5,.86,.97)*exp(-pow((d-.007)/.0045,2.))*.8+vec3(.1,.35,.42)*exp(-max(d,0.)*26.)*step(0.,d)*.8;
  gl_FragColor=vec4(c,1.);
}`;
// The lights on the cube and its ring: which material, its colour, how bright from a distance
const LAMPS: [RegExp, string, number][] = [[/etrR|ered/, '#ff2a08', 3.6], [/epk/, '#ff2a08', 5], [/etrB|eblue/, '#2a70ff', 5], [/eidle/, '#d3e4ff', 1.7]];
const SUN = new T.Vector3(-0.72, 0.5, 0.42).normalize();
const FOV = 0.286745;
const DISTANCE = 14.889;

// Images from Blender are already graded, so undo the renderer's tone curve before drawing them.
const UNGRADE = `vec3 ungrade(vec3 c){c=mix(c/12.92,pow((c+.055)/1.055,vec3(2.4)),step(.04045,c));float p=max(c.r,max(c.g,c.b));if(p>.76){float q=.0576/(1.-min(p,.96))-.24+.76;c*=q/p;}float m=min(c.r,min(c.g,c.b)),o=m<.04?sqrt(max(m,0.)/6.25)-m:.04;c+=o;return c*min(1.,1.5/max(c.r,max(c.g,c.b)));}`;

export type { Tile } from './trays';
export type Water = import('./water').Water;

export async function createScene(canvas: HTMLCanvasElement, base: string, still: () => boolean) {
  const phone = innerWidth <= 860;
  // The picture is solid, and saying so spares the browser from blending the whole window with what is behind it
  const context = canvas.getContext('webgl2', { alpha: false, antialias: false, stencil: false, powerPreference: 'high-performance' })!;
  const r = new T.WebGLRenderer({ canvas, context, antialias: false });
  r.toneMapping = T.NeutralToneMapping;
  r.shadowMap.enabled = true;
  r.shadowMap.type = T.PCFSoftShadowMap;
  r.shadowMap.autoUpdate = false; // redrawn when something has moved enough to matter
  r.debug.checkShaderErrors = import.meta.env.DEV; // asking stops the page until the answer is back
  const scene = new T.Scene();
  const cam = new T.PerspectiveCamera(32, 1, 0.1, 400);
  const gl = r.getContext() as WebGL2RenderingContext;
  /** Wait for the graphics card to finish what it was given, without holding up the page. */
  const done = new WeakSet<object>();
  const settled = async () => {
    await signal();
    // Each program still has a little left to do when it is first asked about, so ask one at a time
    for (const p of [...r.info.programs!] as any[]) if (!done.has(p)) { done.add(p); p.getUniforms(); p.getAttributes(); await breath(); }
  };
  let building = 0; // something is being prepared, so the card is slower than it really is
  const breath = () => new Promise((go) => setTimeout(go));
  const signal = () => new Promise<void>((done) => {
    const fence = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0), since = performance.now();
    gl.flush();
    const look = () => {
      const waiting = !gl.isContextLost() && performance.now() - since < 12000;
      if (waiting && fence && gl.clientWaitSync(fence, 0, 0) === gl.TIMEOUT_EXPIRED) return void setTimeout(look, 6);
      if (waiting && !r.info.programs!.every((p: any) => p.isReady())) return void setTimeout(look, 6);
      if (fence) gl.deleteSync(fence);
      done();
    };
    setTimeout(look, 4);
  });
  // Firefox builds shaders one by one and stops the page if it is asked about one too early. So hand them all over,
  // wait, and only then draw. They are built for the target they will be drawn to: the canvas would need others.
  const build = new T.WebGLRenderTarget(8, 8, { type: T.HalfFloatType, samples: 4, resolveDepthBuffer: false });
  const prime = async (o: T.Object3D, camera: T.Camera = cam, into: T.Scene | null = scene) => {
    const was = r.getRenderTarget();
    r.setRenderTarget(build);
    r.compile(o, camera, into);
    r.setRenderTarget(was);
    await settled();
  };
  /** The same while the scene is on show: a material at a time, so the picture keeps moving in between. */
  const primeSlowly = async (o: T.Object3D) => {
    building++;
    const seen = new Set<unknown>(), one: T.Mesh[] = [];
    o.traverse((m: any) => { if (m.isMesh && !seen.has(m.material)) { seen.add(m.material); one.push(m); } });
    for (const m of one) { const n = r.info.programs!.length; r.setRenderTarget(build); r.compile(m, cam, scene); r.setRenderTarget(null); if (r.info.programs!.length > n) { await settled(); await new Promise((go) => setTimeout(go, 24)); } }
    building--;
  };
  /** Draw everything in `o` once where nobody sees it, a material at a time: a first draw is far slower than the next. */
  const rehearse = async (o: T.Object3D) => {
    building++;
    const batches = new Map<unknown, T.Mesh[]>();
    o.traverse((m: any) => {
      if (!m.isMesh) return;
      const key = (r.properties.get([m.material].flat()[0]) as any).currentProgram ?? m.material;
      batches.set(key, [...(batches.get(key) ?? []), m]);
    });
    for (const batch of batches.values()) {
      const undo: (() => void)[] = [];
      const set = (m: any, k: 'visible' | 'frustumCulled', v: boolean) => { const was = m[k]; if (was !== v) { m[k] = v; undo.push(() => { m[k] = was; }); } };
      if (o !== scene && !o.parent) { scene.add(o); undo.push(() => { scene.remove(o); }); }
      const on = new Set<T.Object3D>(batch);
      scene.traverse((m: any) => { if (m.isMesh) set(m, 'visible', on.has(m)); });
      for (const m of batch) { set(m, 'frustumCulled', false); for (let n = m.parent; n; n = n.parent) set(n, 'visible', true); }
      const target = r.getRenderTarget();
      r.shadowMap.needsUpdate = true;
      r.setRenderTarget(build);
      r.render(scene, cam);
      r.setRenderTarget(target);
      r.shadowMap.needsUpdate = true;
      undo.reverse().forEach((f) => f());
      await signal();
    }
    building--;
  };
  {
    const surroundings = new RoomEnvironment(), light = new T.PMREMGenerator(r);
    await prime(surroundings, cam, null);
    scene.environment = light.fromScene(surroundings, 0.04).texture;
    await settled();
  }
  scene.environmentIntensity = 0.1;
  scene.fog = new T.FogExp2('#03131f', 0);
  const time = { value: 0 };

  const loader = new T.TextureLoader();
  const image = (file: string, color = true) =>
    loader.loadAsync(base + file).then((t) => {
      t.colorSpace = color ? T.SRGBColorSpace : T.NoColorSpace;
      t.anisotropy = r.capabilities.getMaxAnisotropy();
      return t;
    });
  const [plate, doors, gltf, texts, mini, props, dog] = await Promise.all([
    image('plate.jpg', false),
    image('doors.webp', false),
    new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(base + 'cube.glb'),
    Promise.all([0, 1, 2, 3, 4].map((i) => image(`text${i}.webp`, false))),
    image('mini.webp', false),
    Promise.all(propData.map((p) => image(p.f, false))),
    createDog(T, base, { sun: SUN, still, few: phone }),
  ]);

  // ---- Light ----
  const key = new T.DirectionalLight('#fff4ea', 3.4);
  key.position.copy(SUN).multiplyScalar(26);
  key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  key.shadow.bias = -0.0008;
  Object.assign(key.shadow.camera, { left: -7, right: 7, top: 7, bottom: -7, near: 1, far: 60 });
  const red = new T.PointLight('#e84438', 30, 30);
  red.position.set(-8, -3, -5);
  const blue = new T.PointLight('#4f8dff', 55, 34);
  blue.position.set(7, -3, 3);
  scene.add(key, red, blue);

  // ---- The cube ----
  const G = new T.Group();
  scene.add(G);
  const model = gltf.scene;
  const lamps: { m: T.MeshStandardMaterial; on: number }[] = [];
  const part = (name: string) => {
    const node = model.getObjectByName(name) || model.getObjectByName(name + '001')!;
    node.traverse((m: any) => {
      if (!m.isMesh) return;
      m.castShadow = m.receiveShadow = true;
      m.material.envMapIntensity = 1.6;
      const lamp = LAMPS.find(([name]) => name.test(m.material.name));
      if (lamp && !lamps.some((l) => l.m === m.material)) {
        // Lit from inside only, or the sun would wash the colour out of it
        m.material.emissive.set(lamp[1]);
        m.material.color.set('#040404');
        lamps.push({ m: m.material, on: lamp[2] });
      }
    });
    return node;
  };
  const core = part('core');
  core.traverse((m: any) => { if (m.isMesh) m.material.onBeforeCompile = (s: any) => calm(s); });
  G.add(core);
  texts.forEach((t) => { t.premultiplyAlpha = true; });
  const trays = createTrays(T, { G, part, texts, ungrade: UNGRADE, time, still, phone: () => innerWidth <= 860 });
  const { tiles, sides } = trays;
  // The underside: closed doors, cut from the first frame of the film that opens them. While the film runs it is
  // projected through the doorway from the film's own camera, so the live frame, ring and sky stay around it.
  const doorway = { t: { value: doors }, film: { value: doors as T.Texture }, on: { value: 0 }, from: { value: new T.Vector3(0, 0, 7.8) }, fov: { value: FOV } };
  const plaque = new T.Mesh(
    new T.PlaneGeometry(3.6, 3.6),
    new T.ShaderMaterial({
      uniforms: doorway,
      vertexShader: 'varying vec2 v;varying vec3 p;void main(){v=uv;p=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader: UNGRADE + 'varying vec2 v;varying vec3 p;uniform sampler2D t,film;uniform float on,fov;uniform vec3 from;void main(){vec2 q=.5+.5*(p.xy-from.xy)/(from.z-.05)/(fov*vec2(1.6,1.));vec3 c=on>.5?texture2D(film,clamp(q,.001,.999)).rgb:texture2D(t,v).rgb;gl_FragColor=vec4(ungrade(c),1.);}',
    })
  );
  plaque.position.z = S / 2 + 0.05;
  sides[5].add(plaque);

  // ---- A model of the cube, floating in the first pane ----
  const model3 = new T.Group();
  {
    const size = 0.62;
    const frameBody = new T.Mesh(new RoundedBoxGeometry(size, size, size, 3, 0.035), new T.MeshStandardMaterial({ color: '#2a333e', metalness: 0.9, roughness: 0.32, envMapIntensity: 2.4 }));
    model3.add(frameBody);
    SIDES.forEach((q, i) => {
      const g = new T.PlaneGeometry(size * 0.9, size * 0.9);
      const uv = g.attributes.uv;
      for (let n = 0; n < 4; n++) uv.setX(n, (Math.min(i, 5) + uv.getX(n)) / 6);
      const f = new T.Mesh(g, new T.ShaderMaterial({
        uniforms: { t: { value: mini } },
        vertexShader: 'varying vec2 v;void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
        fragmentShader: UNGRADE + 'varying vec2 v;uniform sampler2D t;void main(){gl_FragColor=vec4(ungrade(texture2D(t,v).rgb)*1.25+vec3(.002,.003,.004),1.);}',
      }));
      f.quaternion.set(...q);
      f.position.set(0, 0, size / 2 + 0.004).applyQuaternion(f.quaternion);
      model3.add(f);
    });
    const glow = new T.Mesh(new T.TorusGeometry(0.55, 0.007, 8, 96), new T.MeshBasicMaterial({ color: new T.Color('#4f8dff').multiplyScalar(2.2) }));
    glow.name = 'orbit';
    glow.rotation.set(1.25, 0.18, 0);
    const pip = new T.Mesh(new T.BoxGeometry(0.05, 0.04, 0.07), new T.MeshBasicMaterial({ color: new T.Color('#ff5a40').multiplyScalar(2.6) }));
    glow.add(pip);
    model3.add(glow);
    model3.scale.setScalar(0.92);
    model3.position.set(1.17, 0.1, 0.02);
    tiles[0].inner.add(model3);
  }

  // ---- The network card's ring, and the packet running round it ----
  const orbit = new T.Group();
  scene.add(orbit);
  const ring = new T.Group();
  ring.rotation.order = 'ZYX';
  ring.rotation.set(0.34, 0, -0.2);
  const slots = new T.Group();
  slots.add(part('ring'));
  const packet = part('packet');
  ring.add(slots, packet);
  orbit.add(ring);

  // ---- Sky and props, rendered on the Grill ----
  const sky = { t: { value: plate }, f: { value: new T.Vector2(1, 1) }, o: { value: new T.Vector2() }, zoom: { value: 1 } };
  const backdrop = new T.Mesh(
    new T.PlaneGeometry(2, 2),
    new T.ShaderMaterial({
      depthTest: false, depthWrite: false, uniforms: sky,
      vertexShader: 'varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}',
      fragmentShader: UNGRADE + 'varying vec2 v;uniform sampler2D t;uniform vec2 f,o;uniform float zoom;void main(){gl_FragColor=vec4(ungrade(texture2D(t,clamp((v-.5)*f*zoom+.5+o,0.,1.)).rgb),1.);}',
    })
  );
  backdrop.frustumCulled = false;
  backdrop.renderOrder = -9;
  orbit.add(backdrop);
  const eye0 = new T.Vector3(0, 0.564, DISTANCE);
  const look0 = new T.Quaternion().setFromRotationMatrix(new T.Matrix4().lookAt(eye0, new T.Vector3(), new T.Vector3(0, 1, 0)));
  const floating = propData.map((p, i) => {
    const d = 14.9 - p.z;
    const h = 2 * FOV * 1.15 * d;
    const w = h * 1.6;
    const m = new T.Mesh(
      new T.PlaneGeometry(w * p.w, h * p.h),
      new T.ShaderMaterial({
        transparent: true, depthWrite: false, uniforms: { t: { value: props[i] }, warm: { value: 0 } },
        vertexShader: 'varying vec2 v;void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
        fragmentShader: UNGRADE + 'varying vec2 v;uniform sampler2D t;uniform float warm;void main(){vec4 c=texture2D(t,v);gl_FragColor=vec4(ungrade(c.rgb*(1.+warm*.7)),c.a);}',
      })
    );
    m.position.set((p.x - 0.5) * w, (0.5 - p.y) * h, -d).applyQuaternion(look0).add(eye0);
    m.quaternion.copy(look0);
    m.name = p.f.replace('.webp', '');
    m.userData.home = m.position.clone();
    orbit.add(m);
    return m;
  });

  // Pepper, Will's dog, flying. She is a model, not a picture, so she can look at the pointer and wag.
  const DOG = { at: new T.Vector3(-4.75, 2.2, 1.6), wide: new T.Vector3(-4.25, 1.78, 1.6), tall: new T.Vector3(-0.4, -3.75, 1.2), turn: new T.Euler(0.1, 0.86, 0.04, 'YXZ'), size: 0.62 };
  dog.group.position.copy(DOG.at);
  dog.group.rotation.copy(DOG.turn);
  dog.group.scale.setScalar(DOG.size);
  dog.hit.name = 'dog';
  orbit.add(dog.group);
  const point = new T.Vector2();
  const gaze = new T.Vector3(), toward = new T.Quaternion(), view = new T.Frustum(), sight = new T.Matrix4(), girth = new T.Sphere();

  // ---- Finishing ----
  // Space and sea are two dressings of one scene. Diving draws both and lets a waterline sweep between them.
  const crossing = new T.ShaderMaterial({
    uniforms: { tDiffuse: { value: null }, sea: { value: null }, y: { value: 0 }, v: { value: 0 }, t: time, aspect: { value: 1.6 }, drops: { value: 0 } },
    vertexShader: 'varying vec2 u;void main(){u=uv;gl_Position=vec4(position.xy,0.,1.);}',
    fragmentShader: WATERLINE, depthTest: false, depthWrite: false,
  });
  const finish = createFinish(r, time, crossing);

  let fading: { group: T.Group; materials: T.Material[]; left: number; done: () => void } | null = null;
  const endFade = () => { if (!fading) return; G.remove(fading.group); fading.done(); fading = null; };
  // Finer or coarser, by how long the graphics card really takes. The clock of the page cannot tell: frames queue up
  // behind it, and the picture lags without a single one being late.
  const LEVELS = [[1, 4], [1, 2], [0.82, 2], [0.66, 2], [0.52, 0]] as const;
  let level = 0, sample = 0, shade = 0, slow = 0;
  const took: number[] = [];
  function weigh() {
    const fence = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0), from = performance.now();
    if (!fence) return;
    gl.flush();
    const look = () => {
      if (gl.isContextLost()) return;
      const waited = performance.now() - from;
      if (gl.clientWaitSync(fence, 0, 0) === gl.TIMEOUT_EXPIRED && waited < 200) return void setTimeout(look, 3);
      gl.deleteSync(fence);
      if (building || dip) { took.length = 0; return; }
      took.push(waited);
      if (took.length < 9) return;
      const usual = took.sort((a, b) => a - b)[4];
      took.length = 0;
      slow = usual > 27 ? slow + 1 : 0;
      if (slow > 1 && level < LEVELS.length - 1) { level++; slow = 0; resize(); }
    };
    setTimeout(look, 3);
  }
  function resize() {
    const w = innerWidth, h = innerHeight;
    const ratio = Math.min(devicePixelRatio, phone ? 1.9 : 1.5) * LEVELS[level][0];
    r.setPixelRatio(ratio);
    r.setSize(w, h, false);
    finish.resize(w * ratio, h * ratio, LEVELS[level][1]);
    r.shadowMap.needsUpdate = true;
    cam.aspect = w / h;
    cam.fov = (2 * Math.atan(FOV * Math.min(1, (1.6 * h) / w)) * 180) / Math.PI;
    cam.updateProjectionMatrix();
    sky.f.value.set(Math.min(1, w / h / 1.6) / 1.15, Math.min(1, (1.6 * h) / w) / 1.15);
  }

  let hot: number | null = null, warm: string | null = null, clock = 0, sinceFilm = 0.133;
  let water: Water | null = null, under = false;
  let dip: { t: number; to: boolean; done(): void } | null = null, drops = 0;
  const LINE = 1.9; // seconds for the water to cross the window

  let puzzle: { group: T.Group; materials: T.Material[]; frame(dt: number): void } | null = null, arriving = 0;
  const settleIn = () => smooth(clock, 0.6, 7);

  let sea: Promise<void> | null = null;
  let reel: T.VideoTexture | null = null, showing = 0;
  let filmed = false; // arrived by way of the film, which does not have the small cube
  let flat = false; // for photographing the sides
  let dusk = 1; // 1 is the light at the end of the film, 0 the usual light
  let deep = 0; // how far the trays have opened up after the film
  let state: { raise: number[]; open: number[]; focus: number; tilt: [number, number] } = { raise: SPOTS.map(() => 0), open: SPOTS.map(() => 0), focus: 0, tilt: [0, 0] };
  function dress(sea: boolean) {
    if (water) water.group.visible = sea;
    orbit.visible = !sea;
    (scene.fog as T.FogExp2).density = sea ? 0.03 : 0;
    scene.environmentIntensity = sea ? 0.16 : 0.1;
    key.color.set(sea ? '#9fe4f5' : '#fff4ea');
    key.intensity = sea ? 1.5 : 3.4;
    sea ? key.position.set(-4, 20, 5) : key.position.copy(SUN).multiplyScalar(26);
    sea ? red.position.set(0, -5.4, 1) : red.position.set(-8, -3, -5);
    red.intensity = sea ? 85 : 30;
    blue.position.set(7, sea ? 3 : -3, sea ? -3 : 3);
    blue.intensity = sea ? 26 : 55;
    r.shadowMap.needsUpdate = true;
  }
  /** The film ends in a darker light than the cube is read in, so it comes up slowly after it. */
  function light(page: number) {
    const f = filmed && !still() ? 1 - smooth(clock, 0.9, 5) : 0;
    lamps.forEach((l) => { l.m.emissiveIntensity = l.on * mix(1, 0.32, page); });
    if (f === dusk) return;
    dusk = f;
    dog.dusk(f);
    trays.glow.value = 1 - 0.8 * f;
    if (under) return;
    scene.environmentIntensity = mix(0.1, 0.028, f);
    key.intensity = mix(3.4, 0.75, f);
    red.intensity = mix(30, 14, f);
    blue.intensity = mix(55, 9, f);
  }
  function frame(pose: Pose, dt: number, busy: boolean, now = state) {
    state = now;
    clock = still() ? 8 : clock + dt; // for someone who would rather have things keep still, all of it has already settled
    time.value = clock;
    const calm = 1 - pose.page;
    light(pose.page);
    cam.position.set(...pose.eye);
    cam.lookAt(...pose.at);
    G.quaternion.set(...pose.q);
    G.scale.set(pose.size[0] / S, pose.size[1] / S, pose.size[2] / S);
    let wetness = under ? 1 : 0;
    if (dip) {
      dip.t = Math.min(1, dip.t + dt / LINE);
      const e = dip.t * dip.t * (3 - 2 * dip.t);
      const level = dip.to ? e : 1 - e;
      wetness = level;
      const u = crossing.uniforms;
      u.y.value = -0.16 + 1.32 * level;
      u.v.value = Math.sin(Math.PI * dip.t);
      u.aspect.value = innerWidth / innerHeight;
      if (!dip.to) drops = Math.max(drops, smooth(dip.t, 0.15, 0.7));
      // The camera takes the wave: down into it, or up out of it.
      const heave = Math.sin(Math.PI * e) * (dip.to ? 1 : -1);
      cam.position.y -= heave * 0.42;
      cam.rotateX(heave * 0.035);
      cam.rotateZ(Math.sin(e * 5) * 0.012 * u.v.value);
      if (dip.t >= 1) { const { to, done } = dip; dip = null; under = to; dress(to); finish.dry(); done(); }
    } else if (drops > 0) {
      drops = Math.max(0, drops - dt / 1.1);
    }
    crossing.uniforms.drops.value = drops;
    finish.lens.value = mix(0.12, 1, wetness) * calm * (still() ? 0 : 1);
    finish.glow.value = mix(0.26, 0.42, wetness) * (1 - pose.page * 0.55);

    if ((clock > 0.25 || still()) && !flat) deep = 1;
    if (flat) deep = 0;
    trays.frame(pose, dt, busy, { ...now, lifts: liftAtHandoff, loose: settleIn(), clock, hover: hot, depth: deep });
    {
      // Seen from another side it would stick out past the edge, so it draws in
      const facing = new T.Vector3(0, 0, 1).applyQuaternion(G.quaternion).z;
      model3.scale.setScalar(0.92 * Math.max(0.001, smooth(facing, 0.12, 0.5) * (filmed ? smooth(clock, 0.9, 2.1) : 1)));
    }
    if (!still()) model3.children[model3.children.length - 1].children[0].position.set(Math.cos(clock) * 0.55, Math.sin(clock) * 0.55, 0);
    model3.rotation.set(0.42 + now.tilt[1] * 2.2, clock * (still() ? 0 : 0.32) - 0.6 + now.tilt[0] * 2.2, 0);

    puzzle?.frame(dt);
    if (puzzle && arriving > 0) {
      // The trays pull in while the puzzle takes shape around them
      arriving = still() ? 0 : Math.max(0, arriving - dt);
      const o = 1 - arriving / 0.45;
      puzzle.materials.forEach((m) => { m.opacity = o * o * (3 - 2 * o); });
      if (!arriving) { trays.show(false); sides[5].visible = core.visible = false; }
    }
    if (fading) {
      fading.left -= dt;
      const o = clamp(fading.left / 0.42, 0, 1);
      fading.materials.forEach((m) => (m.opacity = o));
      if (o === 0) endFade();
    }

    if (under || dip) water?.frame(clock, dt, calm, cam.position);
    if (!under || dip) {
      ring.scale.setScalar(1 + Math.max(pose.page, pose.ring ?? 0) * 1.6);
      slots.rotation.y = (clock + sinceFilm) * 0.055;
      const a = 0.62 + 0.8 * (clock + sinceFilm);
      packet.position.set(Math.cos(a) * 5.18, 0.32, Math.sin(a) * 5.18);
      packet.rotation.y = -a;
      floating.forEach((m, i) => {
        const h = m.userData.home as T.Vector3;
        const up = warm === m.name ? 1 : 0;
        const u = (m.material as T.ShaderMaterial).uniforms.warm;
        u.value += (up - u.value) * (1 - Math.exp(-dt * 8));
        m.position.set(h.x + Math.sin(clock * 0.31) * 0.05 * (i % 2 ? 1 : -1), h.y + Math.sin(clock * (0.5 + i * 0.07)) * 0.16, h.z);
        m.rotation.z = Math.sin(clock * 0.36 + i) * 0.05 - Math.sin(i) * 0.05;
        m.scale.setScalar(1 + u.value * 0.09);
      });
      {
        const t = clock;
        // The film leaves her near the corner; she paddles in from there. On a phone that is under the cube.
        const nearer = settleIn();
        const spot = cam.aspect < 0.9 ? DOG.tall : DOG.wide;
        dog.group.position.lerpVectors(DOG.at, spot, nearer);
        dog.group.position.x += Math.sin(t * 0.27) * 0.07;
        dog.group.position.y += Math.sin(t * 0.52) * 0.13;
        dog.group.rotation.set(DOG.turn.x + Math.sin(t * 0.41) * 0.11, DOG.turn.y + Math.sin(t * 0.23) * 0.14, DOG.turn.z + Math.sin(t * 0.33) * 0.10);
        // She watches the pointer, which is somewhere between her and the window
        const reach = 7, high = Math.tan((cam.fov * Math.PI) / 360) * reach;
        gaze.set(point.x * high * cam.aspect, point.y * high, -reach).applyMatrix4(cam.matrixWorld).sub(dog.group.position).applyQuaternion(toward.copy(dog.group.quaternion).invert());
        dog.group.visible = view.setFromProjectionMatrix(sight.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)).intersectsSphere(girth.set(dog.group.position, 2.9 * DOG.size));
        dog.frame(t, dt, [Math.atan2(gaze.x, Math.max(gaze.z, 0.5)), Math.atan2(-gaze.y, Math.hypot(gaze.x, gaze.z))], warm === 'dog' ? 1 : 0);
      }
      const c = calm;
      sky.zoom.value = mix(1, 0.82, pose.page);
      sky.o.value.set(clamp(-cam.position.x / 14.9 / 1.055, -0.06, 0.06) * c + now.tilt[0] * 0.09, clamp(-(cam.position.y - 0.564) / 14.9 / 0.66, -0.06, 0.06) * c - now.tilt[1] * 0.09);
    }
    trays.aim(cam, r);
    // Shadows follow a turn exactly. While things only drift, an older one looks the same.
    shade++;
    if (busy || dt === 0 || dip || puzzle || fading || now.open.some((v) => v > 0 && v < 1) || shade % (pose.page === 1 ? 4 : 2) === 0) r.shadowMap.needsUpdate = true;
    finish.render(scene, cam, dip && dress);
    // The first second still has pictures to unpack, so it does not count
    if (dt > 0 && clock > 1.5 && !dip && !building && ++sample % 7 === 0) weigh();
  }

  const ray = new T.Raycaster();
  const targets = [...tiles.map((t) => t.glass), plaque, ...(() => { const all: T.Object3D[] = []; core.traverse((m) => { if ((m as T.Mesh).isMesh) all.push(m); }); return all; })()];
  function hit(x: number, y: number, aside = false) {
    point.set((x / innerWidth) * 2 - 1, 1 - (y / innerHeight) * 2);
    ray.setFromCamera(point, cam);
    // Beside a page only the things floating there matter, so the cube is asked only if one of them is under the pointer
    if (aside && (under || !ray.intersectObjects([dog.hit, ...floating])[0])) return null;
    const found = ray.intersectObjects(targets, false).find((h) => h.object.parent?.visible);
    if (found) {
      let n: T.Object3D | null = found.object;
      while (n && n !== G) {
        if (n.userData.tile !== undefined) return { side: n.userData.side, tile: n.userData.tile, prop: null };
        if (sides.includes(n as T.Group)) return { side: sides.indexOf(n as T.Group), tile: null, prop: null };
        n = n.parent;
      }
      // The frame between two panes: go by which way the surface faces.
      const local = G.worldToLocal(found.point.clone());
      const [ax, ay, az] = [Math.abs(local.x), Math.abs(local.y), Math.abs(local.z)];
      const m = Math.max(ax, ay, az);
      return { side: m === ax ? (local.x > 0 ? 1 : 3) : m === ay ? (local.y > 0 ? 4 : 5) : local.z > 0 ? 0 : 2, tile: null, prop: null };
    }
    const prop = under ? undefined : ray.intersectObjects([dog.hit, ...floating])[0];
    return prop ? { side: -1, tile: null, prop: prop.object.name } : null;
  }

  canvas.addEventListener('webglcontextlost', (e) => e.preventDefault());
  resize();
  // One picture at a time, so none of them holds up the page
  for (const t of [plate, doors, mini, ...texts, ...props]) { r.initTexture(t); await breath(); }
  await trays.fill();
  // The puzzle's two materials are slow to build, so they are built now, while there is nothing on show to hold up
  const early = new T.Group();
  for (const emissiveMap of [null, mini]) {
    const m = new T.Mesh(new T.BoxGeometry(), new T.MeshStandardMaterial({ transparent: true, emissiveMap }));
    m.castShadow = m.receiveShadow = true;
    early.add(m);
  }
  scene.add(early);
  await prime(scene);
  await finish.prime(settled);
  await rehearse(scene);
  scene.remove(early); // the materials stay, so what was built for them does too
  cam.position.set(9, 5, 14);
  cam.lookAt(0, 0, 0);
  // An empty picture first, to set aside everything it is drawn on. Together with the first full one it would hold up the browser
  scene.visible = false;
  finish.render(scene, cam, null);
  await settled();
  scene.visible = true;
  r.shadowMap.needsUpdate = true;
  finish.render(scene, cam, null);
  await settled();

  return {
    frame, resize, hit,
    hover(tile: number | null) { hot = tile; },
    warm(name: string | null) { warm = name; },
    touch(id: string | null, part: number, down: boolean) { trays.touch(id ? SPOTS.findIndex((s) => s.id === id) : null, part, down); },
    /** Match the film's last frame, so the picture can dissolve into the live cube. */
    fromFilm(at: number) { clock = 0; filmed = true; dog.fromFilm(9.533 - at); deep = 0; trays.relief.value = 0; sinceFilm = at - 9.4; tiles.forEach((t, i) => (t.lift = liftAtHandoff[i])); },
    /** Start the clock again, so what drifts is where the photographs show it. */
    begin() { clock = 0; filmed = false; deep = trays.relief.value = 1; dog.begin(); },
    get underwater() { return under; },
    /** Build the sea ahead of time, so the water can rise the moment it is asked for. */
    prepareSea() {
      return (sea ??= (async () => {
        const { createWater } = await import('./water');
        water = createWater(T, { renderer: r, time, few: phone ? 0.55 : 1 });
        water.group.visible = false;
        scene.add(water.group);
        water.frame(clock, 0.016, 1, cam.position);
        water.group.visible = true;
        const ready = primeSlowly(water.group).then(() => rehearse(water!.group));
        water.group.visible = under;
        await ready;
      })());
    },
    async dive() {
      await this.prepareSea();
      if (dip) return under;
      const to = !under;
      if (still()) { under = to; dress(to); return to; }
      await new Promise<void>((done) => { dip = { t: 0, to, done }; });
      return to;
    },
    get crossing() { return Boolean(dip) || drops > 0; },
    /** Show the machine film through the doors, or the closed doors again. */
    film(video: HTMLVideoElement | null) {
      if (video && !reel) { reel = new T.VideoTexture(video); reel.colorSpace = T.NoColorSpace; }
      const turn = ++showing;
      if (!video || !reel) { doorway.on.value = 0; return; }
      doorway.film.value = reel;
      // The closed doors stay until the film has a frame to show, or there would be a black one in between
      const on = () => { if (turn !== showing) return; reel!.needsUpdate = true; doorway.on.value = 1; };
      'requestVideoFrameCallback' in video ? video.requestVideoFrameCallback(on) : on();
    },
    filmFrom(x: number, y: number, z: number) { doorway.from.value.set(x, y, z); },
    flatten(on: boolean) { flat = on; tiles[0].inner.children[0].visible = !on; trays.quiet(on); },
    /** The finished sides come up through the puzzle as it fades. */
    fadePuzzle(materials: T.Material[], done: () => void) {
      if (!puzzle) return done();
      const { group } = puzzle;
      puzzle = null;
      trays.show(true);
      tiles.forEach((t) => { t.lift = -0.06; });
      sides[5].visible = core.visible = true;
      endFade();
      trays.sink(false);
      fading = { group: group as T.Group, materials, left: still() ? 0 : 0.42, done };
    },
    setPuzzle(p: NonNullable<typeof puzzle>) {
      endFade();
      if (puzzle) G.remove(puzzle.group);
      puzzle = p;
      p.materials.forEach((m) => { m.transparent = true; m.opacity = 0; });
      G.add(p.group);
      trays.sink(true);
      arriving = 0.45;
    },
    trays,
    parts: {
      /** Compile an object's materials and upload its picture before it is needed. */
      async warm(o: T.Object3D, picture: T.Texture) {
          if (picture.image) r.initTexture(picture);
          // It fades in and out, so it counts as see-through all along: solid would be a second set of shaders
          o.traverse((m: any) => { if (m.isMesh) [m.material].flat().forEach((k: T.Material) => { k.transparent = true; }); });
          await primeSlowly(o);
          await rehearse(o);
        },
      T, G, cam, tiles, core, base, RoundedBoxGeometry, canvas },
    debug: { early, finish, r, scene, cam, quality: () => level },
  };
}
export type CubeScene = Awaited<ReturnType<typeof createScene>>;
