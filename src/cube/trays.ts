// Draws the panes of the cube: hollow trays lit from their rims, the solid parts of each page
// inside them (relief.ts), and a sheet of glass on top that carries the text.
import type * as THREE from 'three';
import { PAGE, SPOTS } from './panes';
import { FULL, GLASS, PX, TRAY, drawRing, hero, measure, picture, ringOf, solid, spotOf, well, type Desk, type Picture } from './relief';
import { OPEN, SIDES, type Pose } from './cube';
import { clamp, mix, smooth } from './math';

const accentOf: Record<string, string> = {
  intro: '#e84438', 'stack-pane': '#4f8dff', 'home-writing': '#9b8aff', 'home-usage': '#68c7e8',
  xv6: '#4f8dff', cookos: '#9b8aff', prentis: '#68c7e8', pixle: '#e84438', spread: '#e84438', stackcraft: '#9b8aff', 'agent-tooling': '#9b8aff', campusfix: '#4f8dff', 'ruf-house': '#e84438',
  post: '#e84438', essays: '#9b8aff', companion: '#68c7e8', recent: '#e84438', bars: '#4f8dff', models: '#9b8aff',
  face: '#e84438', bio: '#4f8dff', experience: '#4f8dff', links: '#9b8aff', skills: '#68c7e8',
};

const BOX = `varying vec3 vP,vN;varying vec3 vW;uniform vec3 size;
void main(){vP=position*size;vN=normal;vec4 w=modelMatrix*vec4(position,1.);vW=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}`;
// Inside of a tray: a light under the rim runs down the walls and pools at the edge of the floor.
const LINER = `varying vec3 vP,vN;varying vec3 vW;uniform vec3 size,accent;uniform float lit,open,time;
float line(float v,float w){float f=abs(fract(v)-.5);float a=fwidth(v);return smoothstep(.5-w-a,.5-w+a*.2,f)*clamp(1.4-a*3.,0.,1.);}
void main(){
  // Edge smoothing can sample just outside a wall, where these falloffs would blow up into a flash
  vec2 e=max(size.xy*.5-abs(vP.xy),0.);float down=clamp(-vP.z+size.z*.5,0.,size.z);vec3 c;
  if(abs(vN.z)<.5){
    float side=dot(vN.xy,normalize(vec2(-.72,.5)));
    c=vec3(.0052,.0066,.0088)*(1.1-side*.5)*exp(-down*3.2);
    c+=accent*(exp(-down*13.)*.42+exp(-down*90.)*2.2)*lit;
    vec2 g=vec2(dot(vP.xy,vec2(abs(vN.y),abs(vN.x))),down);c*=1.-.35*line(g.x*9.,.03);
  }else{
    float d=min(e.x,e.y);
    vec2 s=vP.xy+size.xy*.5;float shade=smoothstep(0.,.3,s.x)*smoothstep(0.,.24,size.y-s.y);
    c=mix(vec3(.0011,.0014,.002),vec3(.0042,.0053,.0072),shade);
    float grid=max(line(vP.x*5.,.012),line(vP.y*5.,.012));c+=vec3(.006,.008,.011)*grid*(.25+.75*shade);
    c+=accent*(exp(-d*8.)*.05+exp(-d*2.2)*.008)*lit;
  }
  gl_FragColor=vec4(c*mix(1.,.55,open),1.);
}`;
const SOLID = `attribute vec3 tint,info;varying vec3 vC,vN,vL;varying float vF,vG,vZ,vH;uniform float relief,hot,press;
void main(){vC=tint;vF=info.x;vG=info.y;vZ=position.z;vH=step(abs(info.z-hot),.4);vN=normalize(mat3(modelMatrix)*normal);vec3 p=position;p.z*=relief;p.z+=vH*(.012-press*.03);vL=p;gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);}`;

// An opening tray is hollow, and deeper than the gap to the panes it passes over. So it cuts a window
// through everything behind it: `cut` takes a point on the screen to a place in the tray's opening.
const cut = { value: null as unknown as THREE.Matrix3 }, cutting = { value: 0 };
const CUT = 'uniform mat3 cut;uniform float cutting,own;void window_(){if(cutting>.5&&own<.5){vec3 w=cut*vec3(gl_FragCoord.xy,1.);if(max(abs(w.x),abs(w.y))<abs(w.z))discard;}}\n';
const windowed = <M extends THREE.ShaderMaterial>(m: M, own = { value: 0 }): M => {
  Object.assign(m.uniforms, { cut, cutting, own });
  m.fragmentShader = m.fragmentShader.replace(/void main\(\)\{/, (a) => CUT + a + 'window_();');
  return m;
};

/** The sun glints on bare metal, but never so hard that it washes out a page. */
export const calm = (s: any, own: any = { value: 0 }, most = 0.42) => {
  Object.assign(s.uniforms, { cut, cutting, own, most: { value: most } });
  s.fragmentShader = 'uniform float most;\n' + CUT + s.fragmentShader.replace('void main() {', 'void main() {\nwindow_();');
  s.fragmentShader = s.fragmentShader.replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\nreflectedLight.directSpecular=min(reflectedLight.directSpecular,vec3(most));');
};

export interface Tile {
  i: number; id: string; side: number;
  group: THREE.Group; body: THREE.Object3D; inner: THREE.Group; glass: THREE.Mesh; liner: THREE.Mesh;
  spot: { x: number; y: number; w: number; h: number };
  lift: number; phase: number; hot: number;
  /** for the scrambled puzzle */
  screen: THREE.Mesh; home: number;
}

export function createTrays(T: typeof THREE, o: {
  G: THREE.Group; part(name: string): THREE.Object3D; texts: THREE.Texture[]; ungrade: string; time: { value: number }; still: () => boolean; phone: () => boolean;
}) {
  const { G, ungrade } = o;
  cut.value = new T.Matrix3();
  /** 1 for the tray that is cutting the window. */
  const owns = SPOTS.map(() => ({ value: 0 })), haloOwn = { value: 0 };
  const relief = { value: 0 }, press = { value: 0 };
  /** How brightly the lights inside the trays burn. */
  const glow = { value: 1 };
  const shared = { sun: { value: new T.Vector3(-0.72, 0.5, 0.42).normalize() } };
  const sides: THREE.Group[] = SIDES.map((q) => { const F = new T.Group(); F.quaternion.set(...q); G.add(F); return F; });
  const unit = new T.BoxGeometry(1, 1, 1);
  const sheet = new T.PlaneGeometry(1, 1);

  const panes = SPOTS.map((s) => document.getElementById(s.id)!);
  const tiles: Tile[] = SPOTS.map((p, i) => {
    const spot = spotOf(p.rect);
    const group = new T.Group();
    group.position.set(spot.x, spot.y, 2);
    group.userData = { tile: i, side: p.side };
    // Bring the packed geometry back to plain units, so an opening tray can grow without stretching its rim
    const grow = { value: new T.Vector2() };
    const body = new T.Group();
    const model = o.part('t' + i);
    model.removeFromParent();
    model.updateMatrixWorld(true);
    model.traverse((m: any) => {
      if (!m.isMesh) return;
      const g = new T.BufferGeometry();
      for (const name of ['position', 'normal']) {
        const a = m.geometry.attributes[name], out = new Float32Array(a.count * 3);
        for (let k = 0; k < a.count; k++) { out[k * 3] = a.getX(k); out[k * 3 + 1] = a.getY(k); out[k * 3 + 2] = a.getZ(k); }
        g.setAttribute(name, new T.BufferAttribute(out, 3));
      }
      g.setIndex(m.geometry.index);
      g.applyMatrix4(m.matrixWorld);
      const material = m.material.clone();
      material.onBeforeCompile = (s: any) => {
        s.uniforms.grow = grow;
        s.vertexShader = 'uniform vec2 grow;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed.xy+=sign(position.xy)*grow;');
        // Bare rims may glint. The dark plates behind the text may not: they all face one way and would light up together
        calm(s, owns[i], /steel/.test(m.material.name) ? 0.15 : 0.012);
      };
      const mesh = new T.Mesh(g, material);
      mesh.castShadow = mesh.receiveShadow = true;
      body.add(mesh);
    });
    const color = new T.Color(accentOf[p.id]);
    const liner = new T.Mesh(unit, windowed(new T.ShaderMaterial({
      side: T.BackSide, vertexShader: BOX, fragmentShader: LINER,
      uniforms: { size: { value: new T.Vector3(1, 1, 1) }, accent: { value: color }, lit: { value: 0.5 }, open: { value: 0 }, time: o.time },
    }), owns[i]));
    const inner = new T.Group();
    const [x, y, w, h] = p.rect;
    const rim = 6.23; // the sheet stops at the rim
    const uv = [x + rim, PAGE - y - h + rim, w - rim * 2, h - rim * 2].map((v) => v / PAGE);
    const glass = new T.Mesh(sheet, windowed(new T.ShaderMaterial({
      transparent: true, depthWrite: false, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor,
      uniforms: { t: { value: o.texts[p.side] }, uv0: { value: new T.Vector4(...uv) }, ink: { value: 1 }, near: { value: 0 }, shine: { value: 1 }, hole: { value: new T.Vector4(2, 2, 2, 2) } },
      vertexShader: 'varying vec2 v;varying vec3 vN,vE;void main(){v=uv;vec4 w=modelMatrix*vec4(position,1.);vN=normalize(mat3(modelMatrix)*vec3(0.,0.,1.));vE=cameraPosition-w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}',
      fragmentShader: ungrade + `varying vec2 v;varying vec3 vN,vE;uniform sampler2D t;uniform vec4 uv0;uniform float ink,near,shine;uniform vec4 hole;
        void main(){vec4 c=texture2D(t,uv0.xy+v*uv0.zw);c.rgb=c.a>.004?ungrade(min(c.rgb/c.a,vec3(1.)))*c.a:vec3(0.);c.rgb*=mix(1.,min(1.,.84/max(dot(c.rgb,vec3(.2126,.7152,.0722)),.001)),near);c*=ink;if(all(greaterThan(v,hole.xy))&&all(lessThan(v,hole.zw)))c=vec4(0.);
        vec3 e=normalize(vE),r=reflect(-e,normalize(vN));float f=min(.03+.97*pow(1.-clamp(dot(e,normalize(vN)),0.,1.),5.),.3);
        float s=r.x*.8-r.y*1.15;float band=smoothstep(.16,.24,s)*smoothstep(.44,.34,s)+.6*smoothstep(.5,.53,s)*smoothstep(.62,.59,s);
        c.rgb+=vec3(.55,.68,.9)*(band*.9+.1)*f*shine;gl_FragColor=c;}`,
    }), owns[i]));
    glass.position.z = GLASS;
    glass.renderOrder = 3;
    glass.userData.pick = true;
    group.add(body, liner, inner, glass);
    group.userData.grow = grow;
    sides[p.side].add(group);
    return { i, id: p.id, side: p.side, group, body, inner, glass, liner, spot, lift: 0, phase: i * 1.7, hot: 0, screen: glass, home: group.position.y };
  });

  // ---- What stands in the trays ----
  const pictures = new Map<number, { mesh: THREE.Mesh; data: Picture }>();
  // While a pane opens, its picture travels to where the open page shows it
  const heroes: (ReturnType<typeof hero> | undefined)[] = [], was: number[] = [];
  let sunk = false;
  // xv6 has a drawing where others have a picture: its packet ring grows into the one in the article
  const X = tiles.findIndex((t) => t.id === 'xv6');
  const ringArt = document.createElement('canvas');
  const ringTex = new T.CanvasTexture(ringArt);
  ringTex.colorSpace = T.NoColorSpace;
  ringTex.premultiplyAlpha = true;
  ringTex.anisotropy = 8;
  const carried = new T.Mesh(sheet, windowed(new T.ShaderMaterial({
    transparent: true, depthWrite: false, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor,
    uniforms: { t: { value: ringTex }, half_: { value: new T.Vector2(9, 9) }, at: { value: new T.Vector4() } },
    vertexShader: 'varying vec2 v,vB;uniform vec4 at;void main(){v=uv;vB=at.xy+position.xy*at.zw;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: ungrade + 'varying vec2 v,vB;uniform sampler2D t;uniform vec2 half_;void main(){if(any(greaterThan(abs(vB),half_)))discard;vec4 c=texture2D(t,v);c.rgb=c.a>.004?ungrade(min(c.rgb/c.a,vec3(1.)))*c.a:vec3(0.);gl_FragColor=c;}',
  }), owns[X]));
  carried.renderOrder = 3.5;
  carried.visible = false;
  tiles[X].group.add(carried);
  type Spot = { x: number; y: number; w: number; h: number };
  let small: Spot | null = null, large: Spot | null = null;
  const solids = new Map<number, THREE.Mesh>();
  const signature: string[] = [];
  let desk: Record<string, Desk> | null = null;
  function build(i: number) {
    const t = tiles[i];
    const pane = document.getElementById(t.id);
    if (!pane) return;
    if (o.phone() ? !desk : pane.classList.contains('big') || !pane.offsetWidth) return;
    if (i === X) small = (o.phone() ? desk![t.id].ring : ringOf(pane)) ?? small;
    const parts = o.phone() ? desk![t.id].parts : measure(pane);
    const sign = JSON.stringify(parts);
    if (signature[i] === sign) return;
    signature[i] = sign;
    const [, , w, h] = SPOTS[i].rect;
    const old = solids.get(i);
    const g = solid(T, parts, w, h);
    if (old) { old.geometry.dispose(); old.geometry = g; return; }
    const mesh = new T.Mesh(g, windowed(new T.ShaderMaterial({
      uniforms: { relief, press, hot: { value: -1 }, fade: { value: 1 }, ...shared },
      vertexShader: SOLID,
      fragmentShader: ungrade + `varying vec3 vC,vN,vL;varying float vF,vG,vZ,vH;uniform float fade;uniform vec3 sun;
        void main(){vec3 c=ungrade(vC);float k=max(dot(normalize(vN),sun),0.);
        if(vF>1.5)c*=mix(.16+.5*k,.62,vG)*exp(clamp(vZ,-1.,.12)*mix(9.,3.,clamp(vG,0.,1.)));
        else if(vF>.5)c=c*(.5+1.1*k+vG*.5)+vec3(.09,.11,.14)*k*(1.-vG);
        c*=1.+clamp(vH,0.,1.)*.55;gl_FragColor=vec4(clamp(c,0.,2.)*fade,1.);}`,
    }), owns[i]));
    mesh.frustumCulled = false;
    solids.set(i, mesh);
    t.inner.add(mesh);
  }
  async function hang(i: number) {
    const t = tiles[i];
    const pane = document.getElementById(t.id);
    if (!pane || pictures.has(i)) return;
    const data = await picture(pane, desk?.[t.id].picture);
    if (!data) return;
    const [, , w, h] = SPOTS[i].rect;
    const tex = new T.CanvasTexture(data.art);
    tex.colorSpace = T.NoColorSpace;
    tex.anisotropy = 8;
    tex.generateMipmaps = true;
    tex.minFilter = T.LinearMipmapLinearFilter;
    const mesh = new T.Mesh(well(T, { ...data, deep: data.deep }, w, h), windowed(new T.ShaderMaterial({
      side: T.DoubleSide, uniforms: { t: { value: tex }, relief, fade: { value: 1 }, warm: { value: 0 }, win: { value: new T.Vector4(...data.crop) }, out_: { value: 0 }, at: { value: new T.Vector4(1, 1, 0, 0) }, half_: { value: new T.Vector2(9, 9) } },
      vertexShader: 'attribute vec2 wall;varying vec2 v,vW,vB;uniform vec4 at;uniform float relief;void main(){v=uv;vW=wall;vec3 p=position;vB=p.xy*at.xy+at.zw;p.z*=relief;gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);}',
      fragmentShader: ungrade + `varying vec2 v,vW,vB;uniform sampler2D t;uniform vec4 win;uniform vec2 half_;uniform float fade,warm,out_;
        vec3 look(vec2 p,float lod){vec2 q=win.xy+p*win.zw;vec2 o=step(vec2(0.),q)*step(q,vec2(1.));vec3 c=lod>0.?textureLod(t,q,lod).rgb:texture2D(t,q).rgb;return mix(vec3(.027,.035,.047),c,o.x*o.y);}
        void main(){if(any(greaterThan(abs(vB),half_)))discard;
        vec3 c;if(vW.x>.0005){c=ungrade(look(clamp(v,.012,.988),3.))*vW.y*mix(.75,.1,vW.x);}
        else{vec2 e=min(v,1.-v);float a=smoothstep(0.,.05,e.x)*smoothstep(0.,.05,e.y);c=ungrade(look(v,0.))*mix(mix(.72,1.,a),1.,out_);}gl_FragColor=vec4(c*fade,1.);}`,
    }), owns[i]));
    mesh.frustumCulled = false;
    pictures.set(i, { mesh, data });
    t.group.add(mesh);
    data.el.dataset.sunk = '';
  }
  const refresh = (side: number) => tiles.forEach((t) => t.side === side && build(t.i));
  async function fill() {
    await document.fonts.ready;
    if (o.phone()) desk = (await import('./data/desk.json')).default as unknown as Record<string, Desk>;
    for (let s = 0; s < 5; s++) refresh(s);
    await Promise.all(tiles.map((t) => hang(t.i)));
  }

  // ---- The light that marks the pane you are on ----
  const halo = new T.Mesh(sheet, windowed(new T.ShaderMaterial({
    transparent: true, depthWrite: false, blending: T.AdditiveBlending,
    uniforms: { ext: { value: new T.Vector2(1, 1) }, on: { value: 0 }, tint: { value: new T.Color('#4f8dff') } },
    vertexShader: 'varying vec2 v;uniform vec2 ext;void main(){v=position.xy*2.*(ext+.16);gl_Position=projectionMatrix*modelViewMatrix*vec4(v,0.,1.);}',
    fragmentShader: 'varying vec2 v;uniform vec2 ext;uniform float on;uniform vec3 tint;void main(){vec2 q=abs(v)-ext+.026;float d=abs(length(max(q,0.))+min(max(q.x,q.y),0.)-.008);float a=fwidth(d);float l=1.-smoothstep(.0045,.0045+a*1.2,d);gl_FragColor=vec4(tint*(l*1.5+exp(-d*34.)*.16)*on,1.);}',
  }), haloOwn));
  halo.renderOrder = 4;
  halo.frustumCulled = false;
  let muted = false, focused = -1;
  const ring = { x: 0, y: 0, w: 1, h: 1, z: 2, side: -1, on: 0 };

  function frame(pose: Pose, dt: number, busy: boolean, a: {
    raise: number[]; open: number[]; focus: number; lifts: number[]; loose: number; clock: number; hover: number | null; depth: number;
  }) {
    const snap = o.still() || dt === 0;
    relief.value += (a.depth - relief.value) * (snap ? 1 : 1 - Math.exp(-dt * 3.2));
    const calm = 1 - pose.page;
    // While a pane is coming forward, the panes behind it are drawn on the glass so it can pass in front of them.
    const covered = [0, 1, 2, 3, 4].map((s) => tiles.some((t) => t.side === s && (a.open[t.i] > 0 || panes[t.i].classList.contains('big'))));
    for (const t of tiles) {
      const i = t.i, open = a.open[i];
      const drift = 0.06 + (o.still() ? 0 : 0.04 * Math.sin(a.clock * 1.1 + t.phase));
      const rest = mix(a.lifts[i], drift, a.loose);
      const hot = a.hover === i && calm > 0.5;
      const want = sunk ? -0.09 : mix(rest, pose.lift, pose.page) + (hot ? 0.24 : 0);
      t.lift += (want - t.lift) * (snap || (busy && !sunk) ? 1 : 1 - Math.exp(-dt * 8));
      t.hot += ((hot || (a.focus === i && calm < 0.5 && !muted) ? 1 : 0) - t.hot) * (snap ? 1 : 1 - Math.exp(-dt * 9));
      const deep = t.side === 4 ? pose.size[1] : t.side % 2 ? pose.size[0] : pose.size[2];
      const w = mix(t.spot.w, FULL.w, open), h = mix(t.spot.h, FULL.h, open);
      const hump = Math.sin(Math.PI * open);
      t.group.position.set(mix(t.spot.x, FULL.x, open), mix(t.spot.y, FULL.y, open), 2 + ((t.lift + a.raise[i] + open * OPEN + hump * 0.42) * 4) / deep);
      t.group.userData.grow.value.set((w - t.spot.w) / 2, (h - t.spot.h) / 2);
      const u = (t.liner.material as THREE.ShaderMaterial).uniforms;
      const tall = mix(TRAY, 0.12, open);
      t.liner.scale.set(w - 0.05, h - 0.05, tall);
      t.liner.position.z = -0.018 - tall / 2;
      u.size.value.copy(t.liner.scale);
      u.lit.value = (0.42 + t.hot * 0.75) * glow.value;
      u.open.value = open;
      t.glass.scale.set(w - 0.055, h - 0.055, 1);
      const g = (t.glass.material as THREE.ShaderMaterial).uniforms;
      g.near.value = smooth(pose.page, 0.6, 1); // up close it does not glow, like the live text that takes over from it
      const pic = pictures.get(i);
      // A pane with a picture has something to show all the way across. The others trade places with their page directly.
      const fade = 1 - (i === X ? smooth(open, 0.01, 0.14) : pic ? smooth(open, 0.08, 0.4) : smooth(open, 0.3, 0.5));
      g.ink.value = covered[t.side] && !(t.id === 'post' && panes[i].classList.contains('big')) ? fade : pose.live === undefined || pose.live === t.side ? 1 - pose.dom : 1;
      const s = w / t.spot.w;
      t.inner.scale.set(s, s, 1);
      t.inner.position.y = (h - t.spot.h * s) / 2;
      t.inner.visible = fade > 0.01;
      t.inner.traverse((m: any) => { if (m.material?.uniforms?.fade) m.material.uniforms.fade.value = fade; });
      if (pic) {
        if (open === 0) heroes[i] = undefined;
        else if (heroes[i] === undefined || (was[i] === 1 && open < 1)) { const p = panes[i]; if (p.classList.contains('big')) heroes[i] = hero(p); }
        const { mesh, data: d } = pic, H = heroes[i], m = H ? smooth(open, 0, 0.46) : 0, q = w / FULL.w;
        const [x, y, pw, ph] = H ? [mix(d.x * s, H.x * q, m), mix(d.y * s, H.y * q, m), mix(d.w * s, H.w * q, m), mix(d.h * s, H.h * q, m)] : [d.x * s, d.y * s, d.w * s, d.h * s];
        // The mesh is built around the middle of the pane; put its rectangle where it belongs now.
        const cx = (d.x + d.w / 2) * PX - t.spot.w / 2, cy = t.spot.h / 2 - (d.y + d.h / 2) * PX;
        const [sx, sy] = [pw / d.w, ph / d.h];
        mesh.scale.set(sx, sy, 1 - m * 0.985);
        mesh.position.set((x + pw / 2) * PX - w / 2 - cx * sx, h / 2 - (y + ph / 2) * PX - cy * sy, 0);
        const U = (mesh.material as THREE.ShaderMaterial).uniforms;
        U.win.value.fromArray(d.crop.map((v, k) => mix(v, H ? H.crop[k] : v, m)));
        U.out_.value = m;
        U.at.value.set(sx, sy, mesh.position.x, mesh.position.y);
        U.half_.value.set(open ? w / 2 - 0.025 : 9, open ? h / 2 - 0.025 : 9);
        U.fade.value = H ? 1 : 1 - smooth(open, 0.4, 0.62);
        mesh.visible = open < 1 || was[i] < 1;
      }
      if (i === X) {
        const moving = open > 0 && open < 1;
        if (moving && (was[i] === 0 || was[i] === 1 || was[i] === undefined)) {
          const r = ringOf(panes[i]);
          if (r && !small) { // the page was opened straight from its address, so the tile has not been seen yet
            const p = panes[i], inner = p.querySelector('.fp-proj-scroll'), at = inner?.scrollTop ?? 0;
            p.classList.remove('big'); small = ringOf(p); p.classList.add('big');
            if (inner) inner.scrollTop = at;
          }
          if (r) { large = r; drawRing(r.svg, ringArt); ringTex.dispose(); /* its size may have changed */ ringTex.needsUpdate = true; }
        }
        carried.visible = Boolean(moving && small && large);
        // The ring on the glass steps aside for the one that is moving
        const hole = g.hole.value as THREE.Vector4;
        if (carried.visible && small && large) {
          const [gw, gh] = [t.spot.w - 0.055, t.spot.h - 0.055], u0 = (x: number) => (x * PX - 0.0275) / gw, v0 = (y: number) => 1 - (y * PX - 0.0275) / gh;
          hole.set(u0(small.x - 6), v0(small.y + small.h + 6), u0(small.x + small.w + 6), v0(small.y - 6));
          const m = smooth(open, 0, 0.42), q = w / FULL.w, S = w / t.spot.w;
          const side = mix(small.w * S, large.w * q, m) * PX;
          // It may not get ahead of the pane it is in
          const [ex, ey] = [Math.max(0, w / 2 - side / 2 - 0.06), Math.max(0, h / 2 - side / 2 - 0.06)];
          const x0 = mix(small.x * S, large.x * q, m) * PX - w / 2 + side / 2, y0 = h / 2 - mix(small.y * S, large.y * q, m) * PX - side / 2;
          // It has landed on the page's own ring by the time that one shows
          const land = smooth(m, 0.5, 1), x = mix(clamp(x0, -ex, ex), x0, land), y = mix(clamp(y0, -ey, ey), y0, land);
          carried.scale.set((side * 490) / 470, (side * 490) / 470, 1);
          carried.position.set(x, y, 0.004);
          const c = (carried.material as THREE.ShaderMaterial).uniforms;
          c.at.value.set(x, y, carried.scale.x, carried.scale.y);
          c.half_.value.set(w / 2 - 0.025, h / 2 - 0.025);
        } else hole.set(2, 2, 2, 2);
      }
      was[i] = open;
    }
    // Slide the light from pane to pane
    focused = a.focus;
    const f = tiles[a.focus];
    if (f) {
      if (ring.side !== f.side) { sides[f.side].add(halo); ring.side = f.side; ring.on = 0; Object.assign(ring, { x: f.group.position.x, y: f.group.position.y, w: f.spot.w, h: f.spot.h }); }
      const open = a.open[a.focus], k = snap || open > 0 ? 1 : 1 - Math.exp(-dt * 17);
      ring.x += (f.group.position.x - ring.x) * k;
      ring.y += (f.group.position.y - ring.y) * k;
      ring.w += (mix(f.spot.w, FULL.w, open) - ring.w) * k;
      ring.h += (mix(f.spot.h, FULL.h, open) - ring.h) * k;
      ring.on += (smooth(pose.page, 0.8, 1) - ring.on) * (snap ? 1 : 1 - Math.exp(-dt * 8));
      halo.position.set(ring.x, ring.y, f.group.position.z + 0.016);
      halo.scale.set(1, 1, 1);
      const u = (halo.material as THREE.ShaderMaterial).uniforms;
      u.ext.value.set(ring.w / 2, ring.h / 2);
      u.on.value = ring.on;
      halo.visible = ring.on > 0.01 && !muted;
    }
  }

  /** Aim the window of the opening tray, once the camera and the trays are where they will be drawn. */
  const M4 = new T.Matrix4(), size = new T.Vector2();
  function aim(cam: THREE.Camera, gl: THREE.WebGLRenderer) {
    // A pane left open on a side that has turned away must not cut into the side in front of it.
    const facing = sides.map((g) => { g.updateWorldMatrix(true, false); const e = g.matrixWorld.elements, c = cam.position; return e[8] * (c.x - e[12]) + e[9] * (c.y - e[13]) + e[10] * (c.z - e[14]); });
    const front = (t: Tile) => facing[t.side] > Math.hypot(...[8, 9, 10].map((k) => sides[t.side].matrixWorld.elements[k])) ** 2 * t.group.position.z;
    const top = tiles.reduce<Tile | null>((a, t) => (was[t.i] > 0 && front(t) && (!a || t.group.position.z > a.group.position.z) ? t : a), null);
    cutting.value = top ? 1 : 0;
    owns.forEach((v, i) => (v.value = i === top?.i ? 1 : 0));
    haloOwn.value = top && ring.on && tiles[focused] === top ? 1 : 0;
    if (!top) return;
    top.group.updateWorldMatrix(true, false);
    cam.updateMatrixWorld();
    const e = M4.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse).multiply(top.group.matrixWorld).elements;
    const { x: w, y: h } = top.liner.scale, z = -0.018;
    // Corners of the opening to pixels, then turned around
    gl.getDrawingBufferSize(size);
    const [a, b, d] = [0, 1, 3].map((r) => [(e[r] * w) / 2, (e[4 + r] * h) / 2, e[8 + r] * z + e[12 + r]]);
    const px = (p: number[], n: number) => p.map((v, k) => ((v + d[k]) * n) / 2);
    const X = px(a, size.x), Y = px(b, size.y);
    cut.value.set(X[0], X[1], X[2], Y[0], Y[1], Y[2], d[0], d[1], d[2]).invert();
  }

  return {
    aim,
    /** No marker light, for photographing a side. */
    quiet(on: boolean) { muted = on; },
    tiles, sides, frame, fill, refresh, relief, glow,
    /** Light one solid part, e.g. the button under the pointer. */
    touch(tile: number | null, part: number, down: boolean) {
      solids.forEach((m, i) => ((m.material as THREE.ShaderMaterial).uniforms.hot.value = i === tile ? part : -1));
      press.value = down ? 1 : 0;
    },
    /** Pull every tray into the body of the cube. */
    sink(on: boolean) { sunk = on; },
    show(on: boolean) { tiles.forEach((t) => (t.group.visible = on)); halo.visible = on; },
  };
}
export type Trays = ReturnType<typeof createTrays>;
