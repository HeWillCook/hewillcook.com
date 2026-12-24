// Pepper, Will's dog. She is a real model with real-looking fur: the same coat drawn many times over,
// each layer a little further out and a little sparser, combed the way her hair lies.
import type * as THREE from 'three';
import { day, live, matrices, HEAD_BONE } from './dogmotion';

// How light falls on fur: what to multiply the coat by, and what to add. The fur asks once per vertex, the skin once per pixel.
const LIGHT = `uniform vec3 sun,sunC,redP,redC,blueP,blueC,sky;
void light(vec3 N,vec3 T,vec3 V,vec3 W,float fur,out vec3 A,out vec3 B){
  A=sky*(.62+.38*N.y);B=vec3(0.);vec3 LP[3];LP[0]=sun;LP[1]=redP-W;LP[2]=blueP-W;vec3 LC[3];LC[0]=sunC;LC[1]=redC/dot(LP[1],LP[1]);LC[2]=blueC/dot(LP[2],LP[2]);
  for(int k=0;k<3;k++){
    vec3 L=normalize(LP[k]);float d=dot(N,L);float wrap=pow(clamp((d+.35)/1.35,0.,1.),1.5),tl=dot(T,L),tv=dot(T,V);
    float sheen=pow(max(sqrt(max(1.-tl*tl,0.))*sqrt(max(1.-tv*tv,0.))-tl*tv,0.),26.)*clamp(d*2.+.4,0.,1.)*fur*.030;
    A+=LC[k]*(.3183*mix(max(d,0.),wrap,fur)+sheen);B+=LC[k]*sheen*.4;
  }
  vec3 rim=pow(clamp(1.-dot(N,V),0.,1.),3.)*fur*(sky*1.2+blueC*.0012);A+=rim;B+=rim*.15;
}
`;
const VERT = `varying vec3 vA,vB;
#ifdef FUR
${LIGHT}
#endif
attribute vec3 flow;attribute vec4 trait,bone,share;uniform mat4 bones[24];
#ifdef FUR
attribute float layer;
#endif
varying float vE;uniform float breath;varying vec2 vU;varying vec3 vN,vF,vW;varying float vL,vH,vG;
void main(){
  vec3 p=position,n=normal,f=flow;float len=trait.z*.16;vH=0.;
  #ifdef FUR
  vH=layer;
  float h=layer*len;p+=n*h*(1.-.30*layer)+f*h*layer*1.05;
  #endif
  float chest=exp(-pow((p.z+1.4)/.8,2.));p+=n*chest*breath;
  mat4 M=bones[int(bone.x)]*share.x+bones[int(bone.y)]*share.y+bones[int(bone.z)]*share.z+bones[int(bone.w)]*share.w;p=(M*vec4(p,1.)).xyz;n=normalize(mat3(M)*n);f=mat3(M)*f;
  vU=uv;vE=position.y;vL=len;vG=trait.w;vec4 w=modelMatrix*vec4(p,1.);vW=w.xyz;vN=normalize(mat3(modelMatrix)*n);vF=normalize(mat3(modelMatrix)*f+vec3(1e-5));gl_Position=projectionMatrix*viewMatrix*w;
  #ifdef FUR
  light(vN,vF,normalize(cameraPosition-vW),vW,smoothstep(.004,.02,vL),vA,vB);
  #endif
}`;
const FRAG = `varying vec3 vA,vB;${LIGHT}uniform float shut,dull;varying float vE;uniform sampler2D coat;uniform float dens,warm,see;varying vec2 vU;varying vec3 vN,vF,vW;varying float vL,vH,vG;
float hash(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
void main(){
  vec3 c=texture2D(coat,vU).rgb;c=mix(c/12.92,pow((c+.055)/1.055,vec3(2.4)),step(.04045,c));c=pow(c,vec3(1.38))*1.08;c=mix(vec3(dot(c,vec3(.3,.59,.11))),c,dull);float a=1.;vec3 N=normalize(vN),V=normalize(cameraPosition-vW);
  #ifdef FUR
  if(vL<.004)discard;
  vec2 g=vU*dens,i=floor(g),q=fract(g)-.5;float r=hash(i),tall=.45+.55*r;q+=(vec2(hash(i+7.),hash(i+19.))-.5)*.5;
  // from far away single hairs are smaller than a pixel, so they turn into an even, soft edge
  float px=max(fwidth(g.x),fwidth(g.y));float one=smoothstep(.05,-.08,length(q)-.46*(1.-vH/tall));float many=clamp(1.25*(1.-vH)-.12,0.,1.);
  a=mix(one,many*many,smoothstep(.35,1.1,px));if(a<.03)discard;c*=mix(.82+.36*r,1.,smoothstep(.35,1.1,px));
  #endif
  float fur=smoothstep(.004,.02,vL);
  #ifdef FUR
  float root=mix(.58,1.14,vH);vec3 sum=c*vA*1.12+vB*mix(.15+.75*r*r,.35,smoothstep(.35,1.1,px));
  #else
  float root=mix(1.,.58,fur);vec3 mulA,addB;light(N,normalize(vF),V,vW,fur,mulA,addB);vec3 sum=c*mulA+addB;
  if(vG>.02){vec3 LP[3];LP[0]=sun;LP[1]=redP-vW;LP[2]=blueP-vW;vec3 LC[3];LC[0]=sunC;LC[1]=redC/dot(LP[1],LP[1]);LC[2]=blueC/dot(LP[2],LP[2]);
  for(int k=0;k<3;k++){vec3 L=normalize(LP[k]),H=normalize(L+V);sum+=LC[k]*vG*(pow(max(dot(N,H),0.),mix(40.,420.,clamp(vG,0.,1.)))*mix(.12,1.6,vG*vG))*step(0.,dot(N,L));}}
  #endif
  // her lids: they rest a little low, and close when she blinks
  float open=1.-smoothstep(-.006,.006,vE-mix(.052,-.055,shut));
  if(vG>.95)sum=mix(c*0.+vec3(.022,.016,.013)*(sunC*.12+sky),sum,open);
  // a soft window of light in each eye, always up and to one side of whoever looks at her
  if(vG>.95){vec3 U=normalize(cross(V,vec3(1.,0.,0.)));vec3 S=normalize(cross(U,V));vec3 K=normalize(V+U*.30-S*.28);sum+=(c*.3+vec3(1.,.97,.92)*(.42*smoothstep(.972,.992,dot(N,K))+.035*smoothstep(.8,1.,dot(N,normalize(V-U*.7+S*.3)))))*open;}
  sum=min(max(sum*root*(1.+warm*.22)*see,0.),vec3(4.));gl_FragColor=vec4(sum,a);
}`;

export interface Dog {
  group: THREE.Group;
  /** `aim` is where to look, in turns of her head; `glad` is how happy she is. */
  frame(clock: number, dt: number, aim: [number, number], glad: number): void;
  /** Pick up the wag of the film, which swings once a second and ends mid-swing `left` seconds from now. */
  fromFilm(left: number): void;
  begin(): void;
  /** 1 is the light she has in the film, 0 her usual light. */
  dusk(film: number): void;
  hit: THREE.Mesh;
}

export async function createDog(T: typeof THREE, base: string, o: { sun: THREE.Vector3; still: () => boolean; few: boolean }): Promise<Dog> {
  const [raw, coat] = await Promise.all([fetch(base + 'dog.bin').then((r) => r.arrayBuffer()), new T.TextureLoader().loadAsync(base + 'dog.webp')]);
  coat.colorSpace = T.NoColorSpace;
  coat.anisotropy = 8;
  coat.flipY = false;
  const head = new DataView(raw), [verts, tris, furTris] = [0, 4, 8].map((k) => head.getUint32(k, true));
  const [x0, y0, z0, x1, y1, z1, perUv] = Array.from({ length: 7 }, (_, k) => head.getFloat32(12 + k * 4, true));
  const SIZE = 32, from = 40;
  const pos = new Float32Array(verts * 3), nor = new Float32Array(verts * 3), flow = new Float32Array(verts * 3), uv = new Float32Array(verts * 2), trait = new Float32Array(verts * 4), bone = new Uint8Array(verts * 4), share = new Uint8Array(verts * 4);
  for (let i = 0; i < verts; i++) {
    const p = from + i * SIZE;
    [[x0, x1], [y0, y1], [z0, z1]].forEach(([a, b], k) => {
      pos[i * 3 + k] = a + (head.getUint16(p + k * 2, true) / 65535) * (b - a);
      nor[i * 3 + k] = head.getInt8(p + 8 + k) / 127;
      flow[i * 3 + k] = head.getInt8(p + 12 + k) / 127;
    });
    for (let k = 0; k < 2; k++) uv[i * 2 + k] = head.getUint16(p + 16 + k * 2, true) / 65535;
    for (let k = 0; k < 4; k++) { trait[i * 4 + k] = head.getUint8(p + 20 + k) / 255; bone[i * 4 + k] = head.getUint8(p + 24 + k); share[i * 4 + k] = head.getUint8(p + 28 + k); }
  }
  const index = new T.BufferAttribute(new Uint16Array(raw.slice(from + verts * SIZE)), 1);
  const attrs = { position: new T.BufferAttribute(pos, 3), normal: new T.BufferAttribute(nor, 3), flow: new T.BufferAttribute(flow, 3), uv: new T.BufferAttribute(uv, 2), trait: new T.BufferAttribute(trait, 4), bone: new T.BufferAttribute(bone, 4), share: new T.BufferAttribute(share, 4, true) };
  const skin = new T.BufferGeometry();
  const LAYERS = o.few ? 9 : 13;
  const shells = new T.InstancedBufferGeometry();
  for (const [k, a] of Object.entries(attrs)) { skin.setAttribute(k, a); shells.setAttribute(k, a); }
  skin.setIndex(index);
  shells.setIndex(new T.BufferAttribute((index.array as Uint16Array).slice(0, furTris * 3), 1));
  shells.setAttribute('layer', new T.InstancedBufferAttribute(Float32Array.from({ length: LAYERS }, (_, i) => (i + 1) / LAYERS), 1));
  shells.instanceCount = LAYERS;
  void tris;

  const uniforms = {
    coat: { value: coat }, dens: { value: perUv / 0.0125 }, warm: { value: 0 }, see: { value: 1 }, bones: { value: matrices(day(0, 0)) },
    breath: { value: 0 }, shut: { value: 0.05 }, dull: { value: 0.84 },
    sun: { value: o.sun.clone().normalize() }, sunC: { value: new T.Color('#fff4ea').multiplyScalar(5.6) },
    redP: { value: new T.Vector3(-8, -3, -5) }, redC: { value: new T.Color('#e84438').multiplyScalar(60) },
    blueP: { value: new T.Vector3(7, -3, 3) }, blueC: { value: new T.Color('#4f8dff').multiplyScalar(160) }, sky: { value: new T.Color('#5a6f9c').multiplyScalar(0.8) },
  };
  const make = (fur: boolean) => new T.ShaderMaterial({ uniforms, vertexShader: VERT, fragmentShader: FRAG, defines: fur ? { FUR: 1 } : {}, transparent: fur, depthWrite: !fur });
  const group = new T.Group();
  const bodyMesh = new T.Mesh(skin, make(false)), fur = new T.Mesh(shells, make(true));
  bodyMesh.frustumCulled = fur.frustumCulled = false;
  fur.renderOrder = 1;
  // She floats about her middle
  const body = new T.Group();
  body.position.set(0, 0.35, 1.9);
  const helmet = await createHelmet(T, uniforms);
  helmet.matrixAutoUpdate = false;
  body.add(bodyMesh, fur, helmet);
  const hit = new T.Mesh(new T.SphereGeometry(1, 12, 8), new T.MeshBasicMaterial({ visible: false }));
  hit.scale.set(0.95, 1.25, 2.6);
  group.add(body, hit);

  let joy = 0, beat = 0, stroke = 0, hurry = 0, blink = 2.5, since = 0;
  const look: [number, number] = [0, 0];
  const bones = uniforms.bones.value as Float32Array<ArrayBuffer>;
  function settle() {
    matrices(live(day(since, stroke, 1 + joy * 0.12), look, Math.sin(beat) * (0.26 + joy * 0.42), joy * 0.16 * Math.sin(since * 1.3)), bones);
    helmet.matrix.fromArray(bones, HEAD_BONE * 16);
    helmet.matrixWorldNeedsUpdate = true;
  }
  settle();
  return {
    group, hit,
    dusk(film) {
      uniforms.sunC.value.set('#fff4ea').multiplyScalar(5.6 - 1.4 * film);
      uniforms.sky.value.set('#5a6f9c').multiplyScalar(0.8 - 0.4 * film);
      uniforms.dull.value = 0.84 - 0.42 * film;
    },
    begin() { since = beat = stroke = hurry = joy = 0; blink = 2.5; look[0] = look[1] = 0; },
    fromFilm(left) { since = FILM_AT - left; beat = -2 * Math.PI * left; stroke = -STROKE * left; hurry = 1.2; },
    frame(clock, dt, aim, glad) {
      const k = o.still() || dt === 0 ? 1 : 1 - Math.exp(-dt * 4);
      joy += (glad - joy) * k;
      look[0] += (Math.max(-0.75, Math.min(0.75, aim[0])) + Math.sin(clock * 0.43) * 0.05 - look[0]) * k;
      look[1] += (Math.max(-0.45, Math.min(0.4, aim[1])) + Math.sin(clock * 0.61 + 1) * 0.03 - look[1]) * k;
      if (!o.still()) {
        blink -= dt;
        if (blink < -0.32) blink = Math.random() < 0.18 ? 0.12 : 2.2 + Math.random() * 4.5;
        uniforms.shut.value = 0.05 - joy * 0.05 + 0.95 * (blink < 0 ? Math.sin((-blink / 0.32) * Math.PI) ** 0.7 : 0);
        hurry = Math.max(0, hurry - dt);
        beat += dt * (2.2 + 4.08 * Math.min(1, hurry * 2) + joy * 13);
        stroke += dt * (STROKE + joy * 4.5);
        since += dt;
        uniforms.breath.value = 0.012 + 0.012 * Math.sin(clock * 1.7);
      }
      uniforms.warm.value += (glad - uniforms.warm.value) * k;
      settle();
    },
  };
}

/** How fast she paddles, in radians a second, and how far into her day the film ends. */
const STROKE = 5.2, FILM_AT = 3;

/** The print around her helmet's collar. */
export function helmetBand(w = 2048, h = 128): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const g = c.getContext('2d')!;
  g.fillStyle = '#eef0f2'; g.fillRect(0, 0, w, h);
  g.fillStyle = '#e84438'; g.fillRect(0, h * 0.80, w, h * 0.12);
  g.fillStyle = '#101215'; g.font = `700 ${h * 0.56}px "Space Grotesk", sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
  for (let i = 0; i < 4; i++) { const x = ((i + 0.5) / 4) * w; g.fillText('PEPPER', x, h * 0.42); g.fillStyle = '#4f8dff'; g.beginPath(); g.arc(x + w / 8, h * 0.40, h * 0.10, 0, 7); g.fill(); g.fillStyle = '#101215'; }
  return c;
}
/** Where the glass sits around her head, and the ring it stands on. */
export const HELMET = { mid: [0, 0.03, 0.19] as const, r: 0.8, ring: -0.42, ringR: 0.52 };

async function createHelmet(T: typeof THREE, uniforms: Record<string, THREE.IUniform>): Promise<THREE.Group> {
  const g = new T.Group(), [mx, my, mz] = HELMET.mid;
  try { await document.fonts.load('700 72px "Space Grotesk"', 'PEPPER'); } catch {}
  const map = new T.CanvasTexture(helmetBand());
  map.colorSpace = T.NoColorSpace; map.anisotropy = 8; map.wrapS = T.RepeatWrapping;
  const pass = 'varying vec3 vN,vW;varying vec2 vU;void main(){vU=uv;vec4 w=modelMatrix*vec4(position,1.);vW=w.xyz;vN=normalize(mat3(modelMatrix)*normal);gl_Position=projectionMatrix*viewMatrix*w;}';
  const hard = (color: string, gloss: number, tex = 0) => new T.ShaderMaterial({
    uniforms: { ...uniforms, map: { value: map }, tint: { value: new T.Color(color) }, tex: { value: tex }, gloss: { value: gloss } }, vertexShader: pass, side: T.DoubleSide,
    fragmentShader: `${LIGHT}varying vec3 vN,vW;varying vec2 vU;uniform sampler2D map;uniform vec3 tint;uniform float tex,gloss,warm,see;
void main(){vec3 V=normalize(cameraPosition-vW),N=normalize(vN);if(dot(N,V)<0.)N=-N;vec3 c=tint;if(tex>.5)c=pow(texture2D(map,vU).rgb,vec3(2.2));vec3 A,B;light(N,vec3(1.,0.,0.),V,vW,0.,A,B);
vec3 H=normalize(normalize(sun)+V);vec3 s=c*A+sunC*gloss*pow(max(dot(N,H),0.),70.)*.35+sky*gloss*pow(1.-max(dot(N,V),0.),3.);gl_FragColor=vec4(s*see*(1.+warm*.12),1.);}`,
  });
  const glass = (inner: boolean) => new T.ShaderMaterial({
    uniforms, vertexShader: pass, transparent: true, depthWrite: false, premultipliedAlpha: true, side: inner ? T.BackSide : T.FrontSide,
    fragmentShader: `varying vec3 vN,vW;uniform vec3 sun,sunC,sky,blueC,redC;uniform float see,warm;
void main(){vec3 V=normalize(cameraPosition-vW),N=normalize(vN)*${inner ? '-1.' : '1.'};float d=max(dot(N,V),0.);vec3 R=reflect(-V,N);float f=.025+.80*pow(1.-d,3.4);
vec3 env=mix(vec3(.10,.22,.62),vec3(.03,.035,.07),smoothstep(-.7,.25,R.y));float bx=R.x*.9+R.z*.25,by=R.y;float pane=smoothstep(.0,.05,bx+.62)*smoothstep(.0,.05,-.16-bx)*smoothstep(.0,.05,by-.36)*smoothstep(.0,.05,.80-by);pane*=smoothstep(.30,.80,by);
vec3 c=env*f*2.6+vec3(.75,.86,1.)*pane*${inner ? '.0' : '.22'}+sunC*(pow(max(dot(R,normalize(sun)),0.),700.)*1.6+pow(max(dot(R,normalize(sun)),0.),24.)*.018)+vec3(.35,.55,1.)*pow(1.-d,5.)*.55;
float k=${inner ? '.45' : '1.'};gl_FragColor=vec4(c*k*see*(1.+warm*.12),clamp(f*.55+pane*.10,0.,.8)*k);}`,
  });
  const dome = new T.SphereGeometry(HELMET.r, 56, 36, 0, Math.PI * 2, 0, Math.PI - Math.acos((mz - HELMET.ring) / HELMET.r));
  dome.rotateX(Math.PI / 2); dome.translate(mx, my, mz);
  const back = new T.Mesh(dome, glass(true)), front = new T.Mesh(dome, glass(false));
  back.renderOrder = 0.5; front.renderOrder = 2;
  const R = HELMET.ringR, along = (geo: THREE.BufferGeometry, z: number) => { geo.rotateX(Math.PI / 2); geo.translate(mx, my, z); return geo; };
  const white = hard('#a9afb6', 0.6), dark = hard('#0b0d11', 0.4), steel = hard('#7d93ac', 1.6), red = hard('#8e1f18', 0.5);
  const band = new T.CylinderGeometry(R + 0.035, R + 0.035, 0.15, 72, 1, true); band.rotateY(Math.PI / 4 + Math.PI);
  g.add(new T.Mesh(along(band, HELMET.ring - 0.03), hard('#ffffff', 0.7, 1)));
  for (const [z, r, m] of [[0.055, 0.030, steel], [-0.115, 0.034, white]] as const) { const t = new T.TorusGeometry(R + 0.022, r, 12, 72); t.translate(mx, my, HELMET.ring + z); g.add(new T.Mesh(t, m)); }
  const seal = new T.RingGeometry(0.30, R + 0.02, 60, 1); seal.translate(mx, my, HELMET.ring - 0.09); g.add(new T.Mesh(seal, dark));
  // earpieces, and one small aerial
  for (const s of [-1, 1]) for (const [r, h, x, m] of [[0.17, 0.07, 0.0, white], [0.115, 0.05, 0.05, red]] as const) {
    const c = new T.CylinderGeometry(r * 0.94, r, h, 32); c.rotateZ(-s * Math.PI / 2); c.translate(mx + s * (HELMET.r + x - 0.012), my, mz - 0.02); g.add(new T.Mesh(c, m));
  }
  const rod = new T.CylinderGeometry(0.010, 0.013, 0.40, 8); rod.translate(HELMET.r + 0.05, my + 0.28, mz - 0.02); g.add(new T.Mesh(rod, steel));
  const tip = new T.SphereGeometry(0.036, 16, 12); tip.translate(HELMET.r + 0.05, my + 0.50, mz - 0.02); g.add(new T.Mesh(tip, new T.MeshBasicMaterial({ color: '#5f98ff' })));
  g.add(back, front);
  g.traverse((m) => { m.frustumCulled = false; });
  return g;
}
