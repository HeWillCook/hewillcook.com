// Connects the cube to the page: the opening, zooming in and out, turning, and the
// things hidden on it. The pages keep working if none of this loads.
import { createCube, SIDE_NAMES, type Cube, type Mode } from './cube';
import type { CubeScene } from './scene';
import type { Puzzle } from './puzzle';
import { FIRST_PROJECT } from './panes';
import { push as pushIn } from './math';

export interface AppBridge {
  viewport: HTMLElement;
  rooms: HTMLElement[];
  space: number;
  projectIds: string[];
  projectLabels: Record<string, string>;
  go(space: number, focusId?: string | null, expand?: boolean): void;
  startHunt(): void;
  onFacing(side: number): void;
  onMode(mode: Mode): void;
  onLanded(): void;
  /** Show the page in the address bar. */
  arrive(): void;
}

const FILM_FROM = 0.6; // the net lies still for .67 s first, and it has already been on show while the film loaded
const LEAD = 4.2; // the counter, before the part of the film the live scene continues from
const FILM_END = LEAD + 9.533, HAND = LEAD + 7.25; // everything has come to rest by HAND, so the live cube takes over there and keeps moving
const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const root = document.documentElement;
const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));
const remember = (key: string, value?: string) => {
  try {
    if (value !== undefined) localStorage.setItem(key, value);
    return localStorage.getItem(key);
  } catch { return null; }
};

export function startCube(app: AppBridge) {
  const canvas = $<HTMLCanvasElement>('cube-canvas');
  const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  const phone = () => innerWidth <= 860;
  let scene: CubeScene | null = null;
  let puzzle: Puzzle | null = null;
  let filming = false;
  let label: string | null = null;

  const cube: Cube = createCube({
    viewport: app.viewport,
    rooms: app.rooms,
    start: app.space,
    onMode(mode) {
      root.dataset.cube = mode;
      $('cube-hud').inert = mode !== 'out';
      $('cube-zoom').setAttribute('aria-pressed', String(mode !== 'page'));
      $('cube-zoom-label').textContent = mode === 'page' ? 'Zoom out' : 'Zoom in';
      $('cube-zoom').title = mode === 'page' ? 'Zoom out to see the whole cube (Z)' : 'Zoom back in to the page (Z)';
      say(null); // whatever the pointer was over, it has moved
      music?.inside(mode === 'page');
      app.onMode(mode);
    },
    onFacing(side) {
      $('hud-in-label').textContent = side === 5 ? 'Look underneath' : `Zoom in to ${SIDE_NAMES[side]}`;
      app.onFacing(side);
    },
    onLeave() { hideTip(); music?.whoosh(); },
    onLanded(side) { app.onLanded(); scene?.trays.refresh(side); },
  });
  root.dataset.cube = 'page';

  // ---- Scene ----
  let goAhead = () => {}; // skipping the film: no reason to hold the scene back any longer
  const ready = (async () => {
    try {
      const test = document.createElement('canvas');
      if (!test.getContext('webgl2')) return null;
      if (root.classList.contains('cube-film') && !still()) {
        // The film goes first: everything the scene needs would only slow it down
        const film = $<HTMLVideoElement>('cube-video');
        await Promise.race([pause(2500), new Promise<void>((r) => (goAhead = r)), new Promise((r) => { if (film.readyState > 3) r(0); else for (const kind of ['canplaythrough', 'error']) film.addEventListener(kind, r, { once: true }); })]);
      }
      const { createScene } = await import('./scene');
      scene = await createScene(canvas, '/cube/', still);
      canvas.addEventListener('webglcontextlost', () => { root.classList.remove('cube-live'); });
      canvas.addEventListener('webglcontextrestored', () => { root.classList.add('cube-live'); cube.wake(); });
      cube.attach(scene as any);
      root.classList.add('cube-live', 'cube-fresh');
      setTimeout(() => root.classList.remove('cube-fresh'), 700);
      return scene;
    } catch (e) {
      console.warn('The 3D scene did not load; the pages still work.', e);
      return null;
    }
  })();

  // ---- Music (generated in the browser, and on unless this visitor turned it off) ----
  let music: any = null, musicOn = false;
  // Bug Hunt brings its own score. The button works whichever one is playing.
  let game: { readonly on: boolean; set(on: boolean): void } | null = null;
  function paintMusic() {
    const on = game ? game.on : musicOn;
    document.querySelectorAll<HTMLElement>('[data-music]').forEach((b) => {
      b.setAttribute('aria-pressed', String(on));
      b.textContent = on ? 'Sound on' : 'Sound off';
    });
  }
  let rising = 0;
  /** The film's sound comes up instead of jumping in */
  function swell(film: HTMLVideoElement) {
    clearInterval(rising);
    film.volume = 0;
    rising = window.setInterval(() => { film.volume = Math.min(1, film.volume + 0.04); if (film.volume === 1) clearInterval(rising); }, 50);
  }
  /** Some browsers keep a page silent until something on it is clicked. Then this answers false, and nothing has changed. */
  async function setMusic(on: boolean): Promise<boolean> {
    const film = $<HTMLVideoElement>('cube-video');
    if (!music && on) {
      const { score } = await import('./music');
      music = score(new AudioContext());
      music.mood(!scene?.underwater, 0.01);
      music.inside(cube.mode === 'page');
      setInterval(() => { if (music.live) music.at(music.ctx.currentTime + 0.05, music.ctx.currentTime + 1.8); }, 300);
    }
    if (on) {
      await Promise.race([music.ctx.resume(), pause(400)]);
      if (music.ctx.state !== 'running') return false;
    }
    musicOn = on;
    paintMusic();
    if (on && filming && film.muted) swell(film);
    film.muted = !on;
    if (!music) return true;
    music.live = on && !game && (!filming || film.currentTime > LEAD + 5.4);
    music.on(music.live, filming ? 0.5 : 0.6);
    return true;
  }
  const choose = (on: boolean) => { remember('cube-sound', on ? 'on' : 'off'); return setMusic(on); };
  document.querySelectorAll('[data-music]').forEach((b) => b.addEventListener('click', () => (game ? game.set(!game.on) : choose(!musicOn))));
  /** Start with sound: right away, or else with the first click or key. */
  async function soundUp() {
    const wants = () => remember('cube-sound') !== 'off' && !musicOn;
    if (!wants() || await setMusic(true)) return;
    const kinds = ['pointerup', 'keydown', 'click'] as const;
    const first = async (e: Event) => {
      if (wants() && (e.target as Element)?.closest?.('[data-music]')) return; // the button itself does it
      if (!wants() || await setMusic(true)) kinds.forEach((k) => removeEventListener(k, first, true));
    };
    kinds.forEach((k) => addEventListener(k, first, true));
  }

  /** The live cube opens over the film from the middle, behind a ring of light. */
  async function wave() {
    const far = Math.hypot(innerWidth, innerHeight) / 2 + 80, ring = document.createElement('div'), timing = { duration: 720, easing: 'cubic-bezier(.6, 0, .3, 1)', fill: 'both' } as const;
    ring.className = 'cube-wave';
    document.body.append(ring);
    root.classList.add('cube-waving');
    ring.animate({ transform: [`translate(-50%, -50%) scale(0)`, `translate(-50%, -50%) scale(${far / 480})`] }, timing);
    const open = canvas.animate({ clipPath: ['circle(0px at 50% 50%)', `circle(${far}px at 50% 50%)`] }, timing);
    await open.finished;
    root.classList.remove('cube-film', 'cube-waving');
    open.cancel();
    ring.remove();
  }

  // ---- Back to the plain page ----
  /** Zoom out, photograph the cube, and let the plain page unfold out of that picture (scripts/fold.ts). */
  let leaving = false;
  async function layFlat(href: string) {
    if (leaving) return;
    leaving = true;
    if (!scene || still() || filming || scene.underwater) return void (location.href = href);
    if (puzzle) closePuzzle();
    root.classList.add('cube-leaving');
    fetch(href).catch(() => {}); // have the page at hand
    for (const src of ['/cube/plate.jpg', '/cube/sides.webp']) new Image().src = src;
    if (cube.mode === 'under') await closeUnder();
    cube.zoomOut(cube.side);
    for (let i = 0; i < 60 && cube.moving; i++) await pause(40);
    try {
      cube.step(0);
      const k = Math.min(1, 1920 / canvas.width), shot = document.createElement('canvas');
      shot.width = canvas.width * k; shot.height = canvas.height * k;
      shot.getContext('2d')!.drawImage(canvas, 0, 0, shot.width, shot.height);
      sessionStorage.setItem('cube-photo', shot.toDataURL('image/jpeg', 0.9));
      sessionStorage.setItem('cube-pose', JSON.stringify(cube.stand));
      cube.hold(true); // it stays as it is in the picture
    } catch { try { sessionStorage.removeItem('cube-photo'); } catch {} }
    location.href = href;
  }
  // The browser keeps this page for its Back button, and with it everything on the graphics card. Folding and laying flat a few
  // times would pile those up and slow each one down, so it is handed back here, and Back loads the cube afresh.
  addEventListener('pagehide', () => { if (leaving) canvas.getContext('webgl2')?.getExtension('WEBGL_lose_context')?.loseContext(); });
  addEventListener('pageshow', (e) => { if (e.persisted && leaving) location.reload(); });

  // ---- The opening ----
  async function playOpening() {
    const film = $<HTMLVideoElement>('cube-video');
    if (filming) return;
    filming = true;
    app.viewport.closest<HTMLElement>('.fp-app')!.inert = true; // nothing behind the film can be reached with the keyboard
    cube.hold(true);
    root.classList.add('cube-film');
    film.src ||= '/cube/opening.mp4';
    film.style.opacity = '1';
    film.currentTime = FILM_FROM;
    film.muted = !musicOn;
    film.volume = 1;
    remember('cube-seen', '1');
    if (music) { music.live = false; music.on(false); }
    let over = false, shown = 0; // the time of the picture on show, which is a little behind the film's own clock
    const finish = async (skipped: boolean) => {
      if (over) return;
      over = true;
      goAhead();
      clearInterval(watch);
      // Skipping still ends at the cube, so the film plays on for as long as that takes to load
      const asked = performance.now(), s = await Promise.race([ready, pause(3500).then(() => null)]);
      const at = Math.min((performance.now() - asked < 40 && shown) || film.currentTime, FILM_END) - LEAD;
      document.getElementById('arriving')?.remove();
      if (skipped && s) {
        filming = false;
        cube.hold(false);
        cube.arriveAt(app.space);
        cube.step(0);
        await wave();
      } else if (!s) {
        filming = false;
        root.classList.add('cube-film-out');
        cube.hold(false);
        app.arrive();
      } else {
        s.fromFilm(at);
        cube.hold(false);
        cube.startOut(-0.62 + 0.12 * (at - 9.4), 0.3, true);
        cube.step(0);
        // One long move: the picture is still settling while the camera is already on its way into the first page
        root.classList.add('cube-film-out', 'cube-entering');
        filming = false;
        setTimeout(() => { if (cube.mode === 'out' && !touched) { cube.slowly(2); app.arrive(); } else root.classList.remove('cube-entering'); }, 120);
      }
      if (musicOn && music) { music.live = true; setTimeout(() => music.on(musicOn), 700); }
      clearInterval(rising);
      const quiet = setInterval(() => { film.volume = Math.max(0, film.volume - 0.06); if (!film.volume) { clearInterval(quiet); film.pause(); } }, 60);
      await pause(skipped && s ? 0 : 640);
      root.classList.remove('cube-film', 'cube-film-out');
      app.viewport.closest<HTMLElement>('.fp-app')!.inert = false; // only now can it be seen
      if (s && !skipped) {
        for (let i = 0; i < 60 && cube.moving; i++) await pause(40);
        root.classList.remove('cube-entering');
      } else if (s) {
        // A moment to take it in, then into the first page.
        await pause(500);
        if (cube.mode === 'out' && !touched) app.arrive();
      }
      showTip();
    };
    if ('requestVideoFrameCallback' in film) (function next() { film.requestVideoFrameCallback((_, info) => { if (over) return; shown = info.mediaTime; if (shown > HAND) finish(false); else next(); }); })();
    let last = film.currentTime, moved = performance.now();
    const watch = setInterval(() => {
      // A film that stops partway doesn't keep anyone waiting either. A tab in the background may stop it, and that's fine
      if (film.currentTime !== last || document.hidden || film.currentTime < FILM_FROM + 0.1) { last = film.currentTime; moved = performance.now(); }
      else if (performance.now() - moved > 4000) return void finish(true);
      else if (film.paused) film.play().catch(() => {});
      if (musicOn && music && !music.live && film.currentTime > LEAD + 5.4) { music.live = true; music.on(true, 0.5); }
      if (film.ended || film.currentTime > HAND + 0.2) finish(false);
    }, 40);
    $('film-skip').onclick = () => finish(true);
    film.onerror = () => finish(true);
    touched = false;
    // Don't keep anyone waiting on a slow connection.
    setTimeout(() => { if (!over && film.currentTime < FILM_FROM + 0.1) finish(true); }, 6000);
    film.addEventListener('timeupdate', () => document.getElementById('arriving')?.remove(), { once: true });
    try { await film.play(); } catch { finish(true); }
  }

  // ---- A short note on how to get around, once ----
  let tipTimer = 0;
  function showTip() {
    if (remember('cube-tip') || cube.mode !== 'page' && !cube.moving) return;
    tipTimer = window.setTimeout(() => {
      if (cube.mode !== 'page') return;
      $('cube-tip').hidden = false;
      remember('cube-tip', '1');
      tipTimer = window.setTimeout(hideTip, 12000);
    }, 1500);
  }
  function hideTip() { clearTimeout(tipTimer); $('cube-tip').hidden = true; }
  $('cube-tip-close').addEventListener('click', hideTip);

  // ---- Zooming ----
  const zoomIn = () => {
    if (cube.facing === 5) return void openUnder();
    app.go(cube.facing);
  };
  function toggleZoom() {
    if (filming) return;
    if (puzzle) return closePuzzle();
    if (cube.mode === 'under') return void closeUnder();
    cube.mode === 'page' ? cube.zoomOut() : app.go(cube.side);
  }
  $('cube-zoom').addEventListener('click', (e) => { (e.currentTarget as HTMLElement).blur(); toggleZoom(); });
  $('hud-in').addEventListener('click', zoomIn);
  $('hud-left').addEventListener('click', () => cube.nudge(-1, 0));
  $('hud-right').addEventListener('click', () => cube.nudge(1, 0));

  // ---- Pointer on the zoomed-out cube ----
  let down: { x: number; y: number; moved: number; at: number } | null = null;
  let touched = false;
  let holdTimer = 0;
  const say = (text: string | null, x = 0, y = 0) => {
    const el = $('cube-label');
    if (text !== label) { label = text; el.textContent = text ?? ''; el.classList.toggle('on', Boolean(text)); }
    if (text) el.style.transform = `translate(${Math.min(x + 16, innerWidth - el.offsetWidth - 12)}px, ${y + 18}px)`;
  };
  const PROPS: Record<string, string> = { dog: 'Pepper has seen a bug', robot: 'Hello', laptop: 'CookOS', gpu: 'It did the rendering' };
  const describe = (h: NonNullable<ReturnType<CubeScene['hit']>>) => {
    if (h.prop) return PROPS[h.prop] ?? null;
    if (h.side === 5) return 'Look underneath';
    if (h.side === 1 && h.tile !== null) return `Open ${app.projectLabels[app.projectIds[h.tile - FIRST_PROJECT]]}`;
    return `Zoom in to ${SIDE_NAMES[h.side]}`;
  };
  canvas.addEventListener('pointerdown', (e) => {
    if (cube.mode !== 'out' && cube.mode !== 'puzzle') return;
    touched = true;
    if (!e.isPrimary) { // a second finger: this is a pinch, not a drag or a tap
      clearTimeout(holdTimer);
      if (cube.mode === 'puzzle') puzzle?.up();
      down = null;
      cube.drop(true);
      return;
    }
    cube.grab();
    down = { x: e.clientX, y: e.clientY, moved: 0, at: performance.now() };
    canvas.setPointerCapture(e.pointerId);
    if (cube.mode === 'puzzle') { puzzle?.down(e.clientX, e.clientY); return; }
    const h = scene?.hit(e.clientX, e.clientY);
    // Press and hold a project to pull that side apart.
    if (h?.side === 1) holdTimer = window.setTimeout(() => { if (down && down.moved < 8) { down = null; openPuzzle(); } }, 650);
  });
  canvas.addEventListener('pointermove', (e) => {
    if (!e.isPrimary || (!down && e.timeStamp - lastMove < 12)) return; // a fast mouse reports far more often than anything is drawn
    lastMove = e.timeStamp;
    if (cube.mode === 'puzzle') {
      if (down && !puzzle?.move(e.clientX, e.clientY)) cube.drag(e.clientX - down.x, e.clientY - down.y);
      if (down) { down.x = e.clientX; down.y = e.clientY; }
      return;
    }
    if (cube.mode !== 'out') return;
    if (down) {
      const dx = e.clientX - down.x, dy = e.clientY - down.y;
      down.moved += Math.abs(dx) + Math.abs(dy);
      down.x = e.clientX;
      down.y = e.clientY;
      if (down.moved > 8) { clearTimeout(holdTimer); say(null); cube.drag(dx, dy); }
      return;
    }
    if (e.pointerType === 'touch') return;
    cube.lean(e.clientX / innerWidth - 0.5, e.clientY / innerHeight - 0.5);
    const h = scene?.hit(e.clientX, e.clientY) ?? null;
    scene?.hover(h?.tile ?? null);
    scene?.warm(h?.prop ?? null);
    if (h?.tile != null && h.tile !== lastTile) music?.live && music.tap(h.tile);
    lastTile = h?.tile ?? null;
    canvas.style.cursor = h ? 'pointer' : 'grab';
    say(h ? describe(h) : null, e.clientX, e.clientY);
  });
  let lastTile: number | null = null, lastMove = 0;
  // On a page: lean with the pointer, light what it is over, and let space be clicked.
  const outside = (e: Event) => cube.mode === 'page' && !cube.moving && !filming && !(e.target as Element)?.closest?.('button, a, .fp-vim-popup, .fp-vim-guide, .fp-vim-drawer, .fp-vim-screen, astro-dev-toolbar, .fp-room, .fp-bar, .fp-keys, .cube-tip, .cube-btn, .fp-hud, dialog, [role="dialog"]');
  const reach = (e: PointerEvent, down: boolean) => {
    if (cube.mode !== 'page' || e.pointerType === 'touch' || !cube.deep) return;
    cube.look((e.clientX / innerWidth) * 2 - 1, (e.clientY / innerHeight) * 2 - 1);
    const at = e.target as Element;
    const pane = at?.closest?.<HTMLElement>('.fp-pane:not(.big)');
    const part = at?.closest?.<HTMLElement>('[data-part]');
    cube.point(pane?.id ?? null, down && !part);
    scene?.touch(pane?.id ?? null, part ? Number(part.dataset.part) : -1, down);
    if (outside(e)) {
      const h = scene?.hit(e.clientX, e.clientY, true) ?? null;
      scene?.warm(h?.prop ?? null);
      document.documentElement.style.cursor = 'pointer';
      say(h?.prop ? PROPS[h.prop] : 'Zoom out', e.clientX, e.clientY);
    } else { document.documentElement.style.cursor = ''; scene?.warm(null); say(null); }
  };
  addEventListener('pointermove', (e) => reach(e, e.buttons > 0), { passive: true });
  addEventListener('pointerdown', (e) => reach(e, true), { passive: true });
  addEventListener('pointerup', (e) => reach(e, false), { passive: true });
  document.addEventListener('pointerleave', () => { if (cube.mode === 'page') { cube.look(0, 0); say(null); } });
  // Get the water ready as soon as it looks like someone is typing :dive
  let typed = '';
  addEventListener('keydown', (e) => {
    cube.stir();
    typed = e.key === ':' ? ':' : typed && e.key.length === 1 ? typed + e.key : '';
    if (typed === ':di') scene?.prepareSea();
  }, { passive: true, capture: true });
  let pressed: Event | null = null;
  addEventListener('pointerdown', (e) => {
    pressed = outside(e) ? e : null;
    // Text can be selected, but only in the pane where the drag began
    root.querySelector('.fp-pane.picked')?.classList.remove('picked');
    const pane = (e.target as Element | null)?.closest?.('.fp-pane');
    pane?.classList.add('picked');
    root.classList.toggle('picking', Boolean(pane));
  }, { passive: true });
  addEventListener('click', (e) => {
    // A press that started on the page and slipped off it is not a click on space
    if (!pressed || !outside(e) || phone() || !scene) return;
    document.documentElement.style.cursor = '';
    const h = scene.hit(e.clientX, e.clientY);
    h?.prop ? poke(h.prop) : cube.zoomOut();
  });

  canvas.addEventListener('pointerleave', () => { say(null); scene?.hover(null); scene?.warm(null); });
  const release = (e: PointerEvent, cancelled = false) => {
    if (!e.isPrimary) return;
    clearTimeout(holdTimer);
    cube.drop();
    const d = down;
    down = null;
    if (cube.mode === 'puzzle') { puzzle?.up(); return; }
    if (!d || cancelled || d.moved > 8 || cube.mode !== 'out') return;
    const h = scene?.hit(e.clientX, e.clientY);
    if (!h) return;
    if (h.prop) return poke(h.prop);
    if (h.side === 5) return void openUnder();
    if (h.side === 1 && h.tile !== null) return app.go(1, app.projectIds[h.tile - FIRST_PROJECT], true);
    app.go(h.side);
  };
  canvas.addEventListener('pointerup', (e) => release(e));
  canvas.addEventListener('pointercancel', (e) => release(e, true));

  function poke(prop: string) {
    if (prop === 'dog') { app.go(0); setTimeout(() => app.startHunt(), still() ? 50 : 1250); }
    else if (prop === 'laptop') app.go(1, 'cookos', true);
    else if (prop === 'robot') { hint('It would wave, but it is holding a pan.'); music?.live && [3, 5, 7].forEach((n, i) => setTimeout(() => music.tap(n), i * 130)); }
    else if (prop === 'gpu') hint('Everything out here was drawn on a graphics card called the Grill.');
  }
  let hintTimer = 0;
  const baseHint = () => (phone() ? 'Drag to turn the cube. Tap a side to zoom in.' : 'Drag to turn the cube. Click a side or scroll to zoom in.');
  function hint(text: string) {
    $('cube-hint').textContent = text;
    clearTimeout(hintTimer);
    hintTimer = window.setTimeout(() => ($('cube-hint').textContent = baseHint()), 4200);
  }
  $('cube-hint').textContent = baseHint();

  // Scroll to zoom in; pinch works both ways.
  let wheel = 0, wheelAt = 0;
  addEventListener('wheel', (e) => {
    const now = performance.now();
    if (now - wheelAt > 260) wheel = 0;
    wheelAt = now;
    if (cube.mode === 'out' && !filming && !puzzle) {
      e.preventDefault();
      if (cube.moving) { wheel = 0; return; }
      wheel += e.deltaY * (e.ctrlKey ? 6 : 1);
      if (wheel < -90) { wheel = 0; zoomIn(); }
    } else if (cube.mode === 'page' && e.ctrlKey && Math.abs(e.deltaY) < 50 && (visualViewport?.scale ?? 1) <= 1.01) {
      // A trackpad pinch that would shrink the page has nothing else to do.
      if (e.deltaY > 0) { e.preventDefault(); wheel += e.deltaY; if (wheel > 14) { wheel = 0; cube.zoomOut(); } }
    }
  }, { passive: false });
  let pinch = 0;
  const spread = (t: TouchList) => Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY);
  addEventListener('touchstart', (e) => { pinch = e.touches.length === 2 && (visualViewport?.scale ?? 1) <= 1.01 ? spread(e.touches) : 0; }, { passive: true });
  addEventListener('touchmove', (e) => {
    if (!pinch || e.touches.length !== 2) return;
    const k = spread(e.touches) / pinch;
    if (cube.mode === 'page' && k < 0.7) { pinch = 0; cube.zoomOut(); }
    else if (cube.mode === 'out' && k > 1.35) { pinch = 0; zoomIn(); }
  }, { passive: true });

  // ---- Hidden: the Projects side is a puzzle ----
  let opening = false;
  async function openPuzzle() {
    if (opening) return;
    if (puzzle || !scene) { if (!scene) await ready; if (!scene || puzzle) return; }
    say(null);
    const { createPuzzle } = await import('./puzzle');
    opening = true;
    const made = createPuzzle(scene, {
      still: still(),
      onCount(n, seconds, done) {
        $('puzzle-title').textContent = done ? 'Solved' : n < 0 ? 'Back in order' : 'Projects, scrambled';
        $('puzzle-count').textContent = n < 0 ? 'Scramble it to try again' : `${n} ${n === 1 ? 'move' : 'moves'}${done ? ` in ${Math.floor(seconds / 60)}:${String(Math.round(seconds % 60)).padStart(2, '0')}` : ''}`;
        if (done) music?.live && [0, 2, 4, 6, 8].forEach((k, i) => setTimeout(() => music.tap(k), i * 110));
      },
    });
    const loaded = made.ready();
    if (cube.mode === 'page') {
      // Let the page finish leaving before the cube changes
      cube.zoomOut(1);
      await pause(still() ? 60 : 1200);
    }
    await loaded;
    opening = false;
    if ((cube.mode as Mode) !== 'out') return;
    puzzle = made;
    made.show();
    cube.set('puzzle');
    $('cube-puzzle').hidden = false;
    puzzle.scramble();
  }
  function closePuzzle() {
    if (!puzzle) return;
    puzzle.close();
    puzzle = null;
    $('cube-puzzle').hidden = true;
    cube.set('out');
  }
  $('puzzle-shuffle').addEventListener('click', () => puzzle?.scramble());
  $('puzzle-undo').addEventListener('click', () => puzzle?.undo());
  $('puzzle-solve').addEventListener('click', () => puzzle?.solve());
  $('puzzle-done').addEventListener('click', closePuzzle);

  // ---- Hidden: the underside opens ----
  const machine = $<HTMLVideoElement>('machine-video');
  // The film: doors open until 4 s, 4 to 6 s repeats, then the doors close at three times the speed.
  // It plays inside the doorway of the live cube, and the live camera moves with the film's.
  const LOOP_AT = 4, LOOP_END = 6, TURN = 1.25, START = 0.55; // the doors only start to move here
  let run = 0; // counts openings, so an older one stops when a newer one starts
  function follow(id: number) {
    const tick = (_: number, info?: { mediaTime: number }) => {
      if (id !== run) return;
      const box = $('cube-machine');
      const now = info?.mediaTime ?? machine.currentTime;
      const i = Math.round(now * 30);
      const f = i < 180 ? i : Math.max(0, 117 - 3 * (i - 180));
      scene?.filmFrom(...cube.film(f));
      if (i < 180) {
        box.classList.toggle('open', now > LOOP_AT - 0.5);
        if (now > LOOP_END - 0.06) machine.currentTime = LOOP_AT;
      } else if (f === 0 || machine.ended) return void shut(id);
      next(tick);
    };
    const next = (fn: typeof tick) => 'requestVideoFrameCallback' in machine ? machine.requestVideoFrameCallback(fn as any) : requestAnimationFrame(fn);
    next(tick);
  }
  function shut(id: number) {
    if (id !== run) return;
    run++;
    machine.pause();
    cube.film(0);
    scene?.film(null);
    $('cube-machine').hidden = true;
  }
  /** It jumps around in this film, and not every server lets it, so have all of it at hand. */
  let reel: Promise<string> | null = null;
  const reelOf = (src: string) => (reel ??= fetch(src).then((r) => (r.ok ? r.blob() : Promise.reject())).then((b) => URL.createObjectURL(b)).catch(() => src));
  async function openUnder() {
    if (cube.mode === 'under') return;
    await ready;
    if (!scene) return;
    const id = ++run;
    machine.pause();
    cube.film(0);
    cube.under();
    const box = $('cube-machine');
    box.classList.remove('open');
    // The doors part as the camera is still settling in front of them
    const [src] = await Promise.all([reelOf('/cube/machine.mp4'), pause(still() ? 60 : TURN * 1000 - 420)]);
    machine.src ||= src;
    machine.currentTime = START;
    if (id !== run || (cube.mode as Mode) !== 'under') return;
    if (machine.error) return cube.zoomOut(cube.side); // no film: just turn back
    box.hidden = false;
    requestAnimationFrame(() => box.classList.add('on'));
    if (still()) {
      // Reduced motion: the open machine as one picture
      const show = () => { machine.currentTime = LOOP_AT; scene!.filmFrom(...cube.film(120)); scene!.film(machine); box.classList.add('open'); cube.wake(); };
      machine.readyState ? show() : machine.addEventListener('loadedmetadata', show, { once: true });
      return;
    }
    try { await machine.play(); } catch { return cube.zoomOut(cube.side); }
    if (id !== run) return;
    scene.film(machine);
    follow(id);
  }
  /** The doors close while the camera backs away; it leaves before they have quite met. */
  async function closeUnder(then?: () => void) {
    const box = $('cube-machine');
    box.classList.remove('open', 'on');
    const leave = () => (then ? then() : cube.zoomOut(cube.side));
    if (still() || machine.readyState < 2 || machine.paused) { shut(run); return leave(); }
    if (machine.currentTime < LOOP_END) machine.currentTime = LOOP_END + 1 / 60 + Math.max(0, 3.9 - machine.currentTime) / 3;
    const id = run;
    const left = LOOP_END + 39 / 30 - machine.currentTime;
    await pause(Math.max(0, left * 1000 - 520));
    if (id === run || run === id + 1) leave();
  }
  machine.addEventListener('error', () => { if (cube.mode === 'under') { shut(run); cube.zoomOut(cube.side); } });
  $('machine-close').addEventListener('click', () => closeUnder());
  $('machine-notes').addEventListener('click', (e) => {
    const b = (e.target as Element).closest<HTMLElement>('[data-project]');
    if (b) closeUnder(() => app.go(1, b.dataset.project!, true));
  });

  async function dive() {
    await ready;
    if (!scene) return false;
    if (scene.crossing) return scene.underwater;
    music?.whoosh();
    const going = !scene.underwater;
    music?.mood(!going);
    cube.ink(true);
    setTimeout(() => root.classList.toggle('cube-under', going), 900);
    const wet = await scene.dive();
    cube.ink(false);
    if (cube.mode !== 'page') cube.wake();
    return wet;
  }

  addEventListener('resize', () => cube.resize());

  /** Folded up from the plain site: the cube is there first, then it brings you to your page. */
  async function arrive() {
    const s = await Promise.race([ready, pause(3500).then(() => null)]);
    if (s) {
      cube.arriveAt(app.space);
      cube.step(0);
      touched = false;
    }
    // The live cube is standing exactly where it is in the picture, so the picture can go
    const photo = document.getElementById('arriving');
    const push = moved();
    const along = s && photo && push ? canvas.animate({ transform: push.sizes }, { duration: push.ms, fill: 'both' }) : null;
    if (along) along.currentTime = Date.now() - push!.at;
    if (s && photo) { canvas.style.transition = 'none'; await pause(60); }
    root.classList.remove('cube-arriving');
    photo?.animate({ opacity: [1, 0] }, { duration: 200, easing: 'ease-in-out', fill: 'forwards' }).finished.then(() => { photo.remove(); canvas.style.transition = ''; });
    if (!s) return app.arrive(); // no cube, but still the page that was asked for
    await pause(210);
    if (along) {
      // Hand that move over to the cube's own camera: one eases off while the other sets out
      const u = (Date.now() - push!.at) / 1000, ease = (x: number) => 1 - x * x * (3 - 2 * x);
      canvas.animate({ transform: Array.from({ length: 31 }, (_, i) => `scale(${1 + (pushIn(u + (i / 30) * 0.8) - 1) * ease(i / 30)})`) }, 800);
      along.cancel();
    }
    if (cube.mode === 'out' && !touched) { if (along) cube.slowly(1.25); app.arrive(); }
    showTip();
  }
  /** How far the camera had moved in when this page took over from the last one */
  function moved(): { at: number; ms: number; sizes: string[] } | null {
    try {
      const was = sessionStorage.getItem('arriving-push');
      sessionStorage.removeItem('arriving-push');
      return JSON.parse(was!);
    } catch { return null; }
  }

  // ---- Start ----
  const wanted = root.classList.contains('cube-film');
  if (wanted && !still()) playOpening();
  else if (root.classList.contains('cube-arriving')) arrive();
  else { root.classList.remove('cube-film'); if (location.pathname === '/cube/') showTip(); }
  if (filming) soundUp(); else ready.then(soundUp);

  return {
    cube, layFlat,
    get scene() { return scene; },
    get filming() { return filming; },
    turn: (space: number, instant: boolean, scrolled?: number) => {
      if (puzzle) closePuzzle();
      if (cube.mode === 'under' && space >= 0) {
        // Leaving another way: let the doors shut behind us
        $('cube-machine').classList.remove('open', 'on');
        if (!machine.paused && machine.currentTime < LOOP_END) machine.currentTime = LOOP_END + 1 / 60 + Math.max(0, 3.9 - machine.currentTime) / 3;
        else if (machine.paused) shut(run);
      }
      cube.turn(space, instant, scrolled);
    },
    aim: (side: number | null) => { if (cube.mode === 'out') cube.aim(side); },
    /** Keys that belong to the cube. Returns true when one was used. */
    key(e: KeyboardEvent): boolean {
      const k = e.key.toLowerCase();
      if (filming) {
        if (k === 'escape' || k === 'enter' || (k >= '1' && k <= '5')) { $('film-skip').click(); return k === 'escape' || k === 'enter'; }
        return true;
      }
      if (k === 'z') { toggleZoom(); return true; }
      if (cube.mode === 'page') return false;
      if (k === 'escape') { toggleZoom(); return true; }
      if (k >= '1' && k <= '5') return false;
      if (puzzle) { if (k === 'u') puzzle.undo(); return true; }
      if (cube.mode === 'under') return true;
      const step: Record<string, [number, number]> = { h: [-1, 0], arrowleft: [-1, 0], l: [1, 0], arrowright: [1, 0], k: [0, -1], arrowup: [0, -1], j: [0, 1], arrowdown: [0, 1] };
      if (step[k]) { e.preventDefault(); touched = true; cube.nudge(...step[k]); return true; }
      if (k === 'enter' && (e.target as Element)?.closest?.('button, a')) return true;
      if (k === 'enter' || k === 'f') { e.preventDefault(); zoomIn(); return true; }
      return k !== ':' && k !== '/' && k !== '?';
    },
    commands: {
      zoom: toggleZoom,
      /** Back to reading a page, from wherever the visitor is. */
      read() {
        if (puzzle) closePuzzle();
        if (cube.mode !== 'page') app.go(cube.side);
      },
      settled: () => cube.settled,
      /** The text on a page changed length, so its solid parts may have moved. */
      remeasure() { if (cube.mode === 'page') scene?.trays.refresh(cube.side); cube.repaint(); },
      replay: () => { if (!still()) return playOpening(); },
      dive,
      puzzle: () => openPuzzle(),
      under: () => openUnder(),
      music: (on?: boolean) => { const want = on ?? !musicOn; choose(want); return want; },
      game(player: typeof game) {
        const changed = !game !== !player;
        game = player;
        if (changed && music) { music.live = musicOn && !player; music.on(music.live, 0.6); }
        paintMusic();
      },
    },
  };
}
export type SiteCube = ReturnType<typeof startCube>;
