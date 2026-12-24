// The Projects side is a 3×3 grid, so the whole cube can turn into a puzzle.
import type { CubeScene } from './scene';
import { SIDES } from './cube';
import { calm } from './trays';
import { mix } from './math';

const C = 4 / 3;
const COLORS = ['#e84438', '', '#e6ebf0', '#3f7dff', '#9b8aff', '#5fc4e6'];
interface Turn { axis: 0 | 1 | 2; layer: number; dir: 1 | -1 }

export function createPuzzle(scene: CubeScene, o: { still: boolean; onCount(moves: number, seconds: number, solved: boolean): void }) {
  const { T, G, cam, base, RoundedBoxGeometry } = scene.parts;
  type V3 = InstanceType<typeof T.Vector3>;
  const group = new T.Group();
  const bodyGeo = new RoundedBoxGeometry(C - 0.03, C - 0.03, C - 0.03, 3, 0.09);
  const stickerGeo = new RoundedBoxGeometry(C - 0.17, C - 0.17, 0.07, 3, 0.03);
  const pictureGeos: any[] = [];
  const metal = new T.MeshStandardMaterial({ color: '#11161c', metalness: 0.9, roughness: 0.34 });
  const paint = COLORS.map((c) => new T.MeshStandardMaterial({ color: c || '#0a0a0a', emissive: c || '#fff', emissiveIntensity: c === '#e6ebf0' ? 0.05 : 0.2, roughness: 0.22, metalness: 0.15 }));
  let projects!: InstanceType<typeof T.Texture>;
  const loaded = new Promise<void>((done) => { projects = new T.TextureLoader().load(base + 'projects.webp', () => done(), undefined, () => done()); });
  projects.colorSpace = T.SRGBColorSpace;
  projects.anisotropy = 8;
  const picture = new T.MeshStandardMaterial({ color: '#0a0a0a', emissive: '#fff', emissiveMap: projects, roughness: 0.3 });
  // Turning layers catch the sun; keep it a glint, not a flare
  [metal, picture, ...paint].forEach((m) => { m.onBeforeCompile = (s: any) => calm(s, undefined, m === picture ? 0.04 : 0.2); });

  interface Piece { at: V3; node: InstanceType<typeof T.Group>; faces: { side: number; normal: V3 }[] }
  const pieces: Piece[] = [];
  for (let x = -1; x <= 1; x++) for (let y = -1; y <= 1; y++) for (let z = -1; z <= 1; z++) {
    if (!x && !y && !z) continue;
    const node = new T.Group();
    const body = new T.Mesh(bodyGeo, metal);
    body.castShadow = body.receiveShadow = true;
    node.add(body);
    group.add(node);
    pieces.push({ at: new T.Vector3(x, y, z), node, faces: [] });
  }
  SIDES.forEach((s, side) => {
    const q = new T.Quaternion(...s);
    const normal = new T.Vector3(0, 0, 1).applyQuaternion(q).round();
    for (let i = 0; i < 9; i++) {
      const grid = new T.Vector3((i % 3) - 1, 1 - Math.floor(i / 3), 1).applyQuaternion(q).round();
      const piece = pieces.find((p) => p.at.equals(grid))!;
      const sticker = new T.Mesh(stickerGeo, paint[side]);
      sticker.quaternion.copy(q);
      sticker.position.copy(normal).multiplyScalar(C / 2);
      sticker.receiveShadow = true;
      piece.node.add(sticker);
      piece.faces.push({ side, normal: normal.clone() });
      if (side === 1) {
        const g = new T.PlaneGeometry(C - 0.24, C - 0.24);
        const uv = g.attributes.uv;
        for (let n = 0; n < 4; n++) uv.setXY(n, ((i % 3) * 270 + uv.getX(n) * 260) / 800, 1 - (Math.floor(i / 3) * 270 + (1 - uv.getY(n)) * 260) / 800);
        const face = new T.Mesh(g, picture);
        face.position.z = 0.037;
        sticker.add(face);
        pictureGeos.push(g);
      }
    }
  });

  let open = o.still ? 1 : -0.5; // it starts as the whole cube, takes a breath, then shuffles
  const queue: (Turn & { quick?: boolean; silent?: boolean })[] = [];
  let now: { turn: Turn & { quick?: boolean; silent?: boolean }; t: number; set: Piece[]; from: { q: any; p: V3 }[] } | null = null;
  let history: Turn[] = [];
  let moves = 0, started = 0, playing = false;
  // Leaving: every piece flies back to where it started, so the pages come up through a finished cube
  let homing: { t: number; from: { p: V3; q: any }[]; done(): void } | null = null;
  const homes = pieces.map((p) => p.at.clone()), upright = new T.Quaternion();
  const axes = [new T.Vector3(1, 0, 0), new T.Vector3(0, 1, 0), new T.Vector3(0, 0, 1)];
  const place = () => {
    const k = C * (1 + 0.16 * Math.sin(Math.PI * Math.max(0, open)));
    pieces.forEach((p) => { if (!now?.set.includes(p)) p.node.position.copy(p.at).multiplyScalar(k); });
  };
  const solved = () =>
    SIDES.every((_, side) => {
      let first: V3 | null = null;
      return pieces.every((p) => p.faces.every((f) => {
        if (f.side !== side) return true;
        const n = f.normal.clone().applyQuaternion(p.node.quaternion).round();
        if (!first) first = n;
        return n.equals(first!);
      }));
    });

  function finishTurn() {
    const { turn, set } = now!;
    const q = new T.Quaternion().setFromAxisAngle(axes[turn.axis], (turn.dir * Math.PI) / 2);
    set.forEach((p, i) => {
      p.node.quaternion.copy(now!.from[i].q).premultiply(q);
      p.at.applyQuaternion(q).round();
      p.node.position.copy(p.at).multiplyScalar(C);
    });
    now = null;
    if (!turn.silent && playing) {
      moves++;
      const done = solved();
      o.onCount(moves, (performance.now() - started) / 1000, done);
      if (done) { playing = false; history = []; open = o.still ? 1 : 0; }
    }
  }

  let grab: { x: number; y: number; piece: Piece; normal: V3; used: boolean } | null = null;
  const ray = new T.Raycaster();
  const show = () => scene.setPuzzle({
    group,
    materials: [metal, picture, ...paint],
    frame(dt: number) {
      if (homing) {
        const h = homing;
        h.t = Math.min(1, h.t + dt / 0.75);
        const e = h.t * h.t * (3 - 2 * h.t), out = 1 + 0.42 * Math.sin(Math.PI * e);
        pieces.forEach((p, i) => {
          const want = homes[i], reach = mix(h.from[i].p.length(), want.length() * C, e) * out;
          p.node.position.copy(h.from[i].p).lerp(want, e);
          // Two opposite corners would cross in the middle: keep every piece out at its own distance
          if (p.node.position.length() < 0.2) p.node.position.add(new T.Vector3(want.y, want.z, want.x).multiplyScalar(0.3));
          p.node.position.setLength(reach);
          p.node.quaternion.copy(h.from[i].q).slerp(upright, e);
        });
        if (h.t >= 1) { homing = null; h.done(); }
        return;
      }
      open = Math.min(1, open + dt * 1.6);
      if (!now && queue.length && open > 0.45) {
        const turn = queue.shift()!;
        const set = pieces.filter((p) => p.at.getComponent(turn.axis) === turn.layer);
        now = { turn, t: 0, set, from: set.map((p) => ({ q: p.node.quaternion.clone(), p: p.node.position.clone() })) };
      }
      if (now) {
        now.t = o.still ? 1 : Math.min(1, now.t + dt / (now.turn.quick ? 0.32 : 0.36));
        // each layer lands, and rests for a moment before the next one goes
        const u = Math.min(1, now.t / 0.88), e = u * u * (3 - 2 * u);
        const q = new T.Quaternion().setFromAxisAngle(axes[now.turn.axis], (now.turn.dir * Math.PI * e) / 2);
        now.set.forEach((p, i) => { p.node.quaternion.copy(now!.from[i].q).premultiply(q); p.node.position.copy(now!.from[i].p).applyQuaternion(q); });
        if (now.t >= 1) finishTurn();
      }
      place();
    },
  });

  const enqueue = (t: Turn, quick = false, silent = false) => queue.push({ ...t, quick, silent });
  return {
    /** Get everything onto the graphics card first, so the change itself has no hitch. */
    async ready() {
      await loaded;
      await scene.parts.warm(group, projects);
    },
    show,
    scramble() {
      if (now || queue.length) return;
      playing = true;
      moves = 0;
      let last = -1;
      for (let i = 0; i < 11; i++) {
        let axis = Math.floor(Math.random() * 3);
        if (axis === last) axis = (axis + 1) % 3;
        last = axis;
        const t: Turn = { axis: axis as 0 | 1 | 2, layer: Math.random() < 0.5 ? 1 : -1, dir: Math.random() < 0.5 ? 1 : -1 };
        history.push(t);
        enqueue(t, true, true);
      }
      started = performance.now() + 4200;
      o.onCount(0, 0, false);
    },
    undo() {
      if (!playing || !moves || now || queue.length) return;
      const t = history.pop();
      if (t) enqueue({ ...t, dir: -t.dir as 1 | -1 });
    },
    solve() {
      if (now || queue.length) return;
      playing = false;
      history.reverse().forEach((t) => enqueue({ ...t, dir: -t.dir as 1 | -1 }, true, true));
      history = [];
      moves = 0;
      o.onCount(-1, 0, false);
    },
    down(x: number, y: number) {
      grab = null;
      ray.setFromCamera(new T.Vector2((x / innerWidth) * 2 - 1, 1 - (y / innerHeight) * 2), cam);
      const h = ray.intersectObject(group, true)[0];
      if (!h?.face) return;
      let n: any = h.object;
      const world = h.face.normal.clone().transformDirection(h.object.matrixWorld);
      while (n.parent !== group) n = n.parent;
      const local = world.applyQuaternion(G.quaternion.clone().invert());
      const m = [Math.abs(local.x), Math.abs(local.y), Math.abs(local.z)];
      const a = m.indexOf(Math.max(...m));
      grab = { x, y, piece: pieces.find((p) => p.node === n)!, normal: new T.Vector3().setComponent(a, Math.sign(local.getComponent(a))), used: false };
    },
    /** Returns false when the drag is on the background, so the caller turns the whole cube. */
    move(x: number, y: number) {
      if (!grab) return false;
      const dx = x - grab.x, dy = y - grab.y;
      if (grab.used || Math.hypot(dx, dy) < 14) return true;
      grab.used = true;
      const centre = grab.piece.at.clone().multiplyScalar(C);
      const flat = (v: V3) => { const s = G.localToWorld(v.clone()).project(cam); return [(s.x * innerWidth) / 2, (-s.y * innerHeight) / 2]; };
      const c = flat(centre);
      let best = { score: 0, t: axes[0], s: 1 };
      axes.forEach((t) => {
        if (Math.abs(t.dot(grab!.normal)) > 0.5) return;
        const e = flat(centre.clone().add(t));
        const [sx, sy] = [e[0] - c[0], e[1] - c[1]];
        const score = (dx * sx + dy * sy) / Math.hypot(sx, sy);
        if (Math.abs(score) > Math.abs(best.score)) best = { score, t, s: Math.sign(score) };
      });
      const axis = grab.normal.clone().cross(best.t.clone().multiplyScalar(best.s)).round();
      const i = [axis.x, axis.y, axis.z].findIndex((v) => v !== 0) as 0 | 1 | 2;
      const t: Turn = { axis: i, layer: grab.piece.at.getComponent(i), dir: axis.getComponent(i) as 1 | -1 };
      if (queue.length < 2) { history.push(t); enqueue(t); }
      return true;
    },
    up() { grab = null; },
    close() {
      const fade = () => scene.fadePuzzle([metal, picture, ...paint], () => [bodyGeo, stickerGeo, ...pictureGeos, metal, picture, ...paint].forEach((d: any) => d.dispose()));
      const tidy = pieces.every((p, i) => p.at.equals(homes[i]) && p.node.quaternion.angleTo(upright) < 0.01);
      queue.length = 0;
      now = null;
      if (o.still || tidy) return fade();
      homing = { t: 0, from: pieces.map((p) => ({ p: p.node.position.clone(), q: p.node.quaternion.clone() })), done: fade };
    },
    state: () => ({ moves, playing, busy: Boolean(now) || queue.length > 0, solved: solved() }),
    turn: (t: Turn) => { history.push(t); enqueue(t); },
  };
}
export type Puzzle = ReturnType<typeof createPuzzle>;
