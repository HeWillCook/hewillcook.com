// The sound of Bug Hunt, all of it generated: nothing to download or license.
// The score is the site's own chords at twice the speed, and it grows with every bug you delete.
// The effects are in key with whatever chord is playing.
const BEAT = 60 / 144, STEP = BEAT / 4, BAR = STEP * 16;
const hz = (m: number) => 440 * 2 ** ((m - 69) / 12);

// Two parts of eight bars, a chord for every two bars: the bass note, then the chord
const PARTS = [
  [[38, 62, 65, 69], [34, 62, 65, 70], [41, 60, 65, 69], [36, 60, 64, 67]],
  [[31, 62, 67, 70], [34, 62, 65, 70], [36, 60, 64, 67], [33, 61, 64, 69]],
];
// The tune: step, note, length in steps
const TUNE: [number, number, number][][] = [
  [[0, 74, 3], [3, 77, 3], [6, 81, 4], [10, 79, 2], [12, 77, 2], [14, 76, 2], [16, 77, 3], [19, 74, 3], [22, 69, 6], [28, 72, 2], [30, 74, 2],
    [32, 77, 3], [35, 74, 3], [38, 82, 4], [42, 81, 2], [44, 77, 4], [48, 79, 3], [51, 77, 3], [54, 74, 8],
    [64, 81, 3], [67, 84, 3], [70, 81, 4], [74, 79, 2], [76, 77, 2], [78, 79, 2], [80, 81, 3], [83, 77, 3], [86, 72, 6], [92, 77, 2], [94, 79, 2],
    [96, 79, 3], [99, 76, 3], [102, 84, 4], [106, 82, 2], [108, 81, 2], [110, 79, 2], [112, 76, 4], [116, 79, 4], [120, 76, 2], [122, 77, 2], [124, 79, 2], [126, 84, 2]],
  [[0, 82, 6], [6, 81, 2], [8, 79, 4], [12, 74, 4], [16, 79, 3], [19, 81, 3], [22, 82, 6], [28, 81, 4],
    [32, 86, 6], [38, 84, 2], [40, 82, 4], [44, 77, 4], [48, 82, 3], [51, 84, 3], [54, 86, 8],
    [64, 88, 6], [70, 86, 2], [72, 84, 4], [76, 79, 4], [80, 84, 3], [83, 86, 3], [86, 88, 8],
    [96, 85, 4], [100, 88, 4], [104, 81, 4], [108, 85, 4], [112, 88, 3], [115, 85, 3], [118, 81, 4], [122, 79, 2], [124, 76, 2], [126, 73, 2]],
];
const BASS = [0, -1, 0, 12, -1, 0, -1, 0, 0, -1, 12, -1, 0, 0, 12, -1];
const ARP = [0, 1, 2, 3, 1, 2, 3, 4, 2, 3, 4, 5, 4, 3, 2, 1];

export function huntScore(ctx: BaseAudioContext) {
  const G = (v: number) => { const g = ctx.createGain(); g.gain.value = v; return g; };
  const F = (type: BiquadFilterType, f: number, q = 0.7) => { const b = ctx.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; return b; };
  const noiseOf = (s: number, f: (i: number, t: number) => number) => {
    const b = ctx.createBuffer(2, ctx.sampleRate * s, ctx.sampleRate);
    for (let c = 0; c < 2; c++) { const d = b.getChannelData(c); for (let i = 0; i < d.length; i++) d[i] = f(i, i / ctx.sampleRate); }
    return b;
  };
  const hiss = noiseOf(2, () => Math.random() * 2 - 1);

  const out = G(0.42), limit = ctx.createDynamicsCompressor();
  limit.threshold.value = -12; limit.ratio.value = 6; limit.attack.value = 0.003; limit.release.value = 0.14;
  const wall = ctx.createDynamicsCompressor();
  wall.threshold.value = -4; wall.ratio.value = 20; wall.knee.value = 0; wall.attack.value = 0.001; wall.release.value = 0.06;
  out.connect(limit).connect(wall).connect(ctx.destination);
  // the score: ducks under every kick and every hit, and is muffled until you are on the bug's page
  const score = G(1), band = G(1.45), duck = G(1), veil = F('lowpass', 18000, 0.5), drums = G(0.62), fx = G(1.25);
  duck.connect(band).connect(veil); drums.connect(veil); veil.connect(score).connect(out); fx.connect(out);
  const verb = ctx.createConvolver(); verb.buffer = noiseOf(1.6, (_, t) => (Math.random() * 2 - 1) * Math.exp(-t * 4.2));
  const wet = G(0.22), wetFx = G(0.3);
  const verbF = ctx.createConvolver(); verbF.buffer = verb.buffer;
  wet.connect(verb).connect(duck); wetFx.connect(verbF).connect(fx);
  // echoes that bounce from side to side, three sixteenths apart
  const echo = G(0.32), left = ctx.createDelay(1), right = ctx.createDelay(1), again = G(0.38), pl = ctx.createStereoPanner(), pr = ctx.createStereoPanner();
  left.delayTime.value = right.delayTime.value = STEP * 3; pl.pan.value = -0.7; pr.pan.value = 0.7;
  echo.connect(left); left.connect(pl).connect(duck); left.connect(right); right.connect(pr).connect(duck); right.connect(again).connect(left);

  type To = AudioNode[];
  const env = (t: number, v: number, up: number, len: number, to: To) => {
    const g = G(0); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + up); g.gain.exponentialRampToValueAtTime(0.0001, t + up + len);
    to.forEach((n) => g.connect(n)); return g;
  };
  const osc = (type: OscillatorType, f: number, t: number, len: number, to: AudioNode, slide?: number, det = 0) => {
    const o = ctx.createOscillator(); o.type = type; o.frequency.setValueAtTime(f, t); o.detune.value = det;
    if (slide) o.frequency.exponentialRampToValueAtTime(slide, t + len);
    o.connect(to); o.start(t); o.stop(t + len + 0.05); return o;
  };
  const noise = (t: number, len: number, to: AudioNode, rate = 1) => {
    const s = ctx.createBufferSource(); s.buffer = hiss; s.loop = true; s.playbackRate.value = rate; s.connect(to); s.start(t, Math.random()); s.stop(t + len + 0.05);
  };
  const burst = (t: number, v: number, len: number, type: BiquadFilterType, f: number, q: number, to: To, slide?: number, up = 0.001) => {
    const b = F(type, f, q); b.frequency.setValueAtTime(f, t); if (slide) b.frequency.exponentialRampToValueAtTime(slide, t + up + len);
    b.connect(env(t, v, up, len, to)); noise(t, up + len, b);
  };

  // ---- Instruments ----
  const kick = (t: number, v = 1) => {
    osc('sine', 165, t, 0.3, env(t, 0.95 * v, 0.002, 0.26, [drums])).frequency.exponentialRampToValueAtTime(47, t + 0.09);
    burst(t, 0.25 * v, 0.012, 'highpass', 2500, 0.7, [drums]);
    duck.gain.setValueAtTime(0.42, t); duck.gain.linearRampToValueAtTime(1, t + BEAT * 0.62);
  };
  const snare = (t: number, v = 1) => {
    burst(t, 0.42 * v, 0.15, 'bandpass', 2100, 0.6, [drums, wet]); burst(t, 0.2 * v, 0.09, 'highpass', 5200, 0.7, [drums]);
    osc('triangle', 230, t, 0.1, env(t, 0.42 * v, 0.001, 0.1, [drums]), 160);
  };
  const hat = (t: number, v: number, len = 0.03) => burst(t, v, len, 'highpass', 8200, 0.8, [drums]);
  const crash = (t: number, v = 0.2, to: To = [drums, wet]) => burst(t, v, 1.5, 'highpass', 4800, 0.5, to);
  const tom = (t: number, f: number) => osc('sine', f, t, 0.2, env(t, 0.5, 0.002, 0.18, [drums]), f * 0.55);
  const bass = (t: number, m: number, len: number, open: number) => {
    const f = F('lowpass', 200, 7); f.frequency.setValueAtTime(180 + open, t); f.frequency.exponentialRampToValueAtTime(150, t + len);
    f.connect(env(t, 0.25, 0.004, len, [duck])); osc('sawtooth', hz(m), t, len, f); osc('square', hz(m), t, len, f, undefined, 9);
    osc('sine', hz(m), t, len, env(t, 0.28, 0.004, len, [duck]));
  };
  const arp = (t: number, m: number, v: number, open: number) => { const f = F('lowpass', open, 2); f.connect(env(t, v, 0.003, 0.11, [duck, echo])); osc('square', hz(m), t, 0.12, f); };
  const stab = (t: number, notes: number[], v: number, len: number, to: To = [duck, wet], open = 3000) => {
    const f = F('lowpass', open, 1.2); f.frequency.setValueAtTime(open, t); f.frequency.exponentialRampToValueAtTime(700, t + len); f.connect(env(t, v, 0.005, len, to));
    notes.forEach((m) => [-11, 0, 12].forEach((d) => osc('sawtooth', hz(m), t, len, f, undefined, d)));
  };
  const lead = (t: number, m: number, len: number, v: number, to: To = [duck, echo, wet]) => {
    const f = F('lowpass', 3600, 1), g = G(0); f.connect(g); to.forEach((n) => g.connect(n));
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + 0.01); g.gain.setValueAtTime(v, t + Math.max(0.02, len * 0.7)); g.gain.linearRampToValueAtTime(0, t + len + 0.04);
    const a = [osc('sawtooth', hz(m), t, len, f, undefined, -7), osc('sawtooth', hz(m), t, len, f, undefined, 8), osc('square', hz(m - 12), t, len, f)];
    if (len > 0.35) { const v_ = ctx.createOscillator(), d = G(0); v_.frequency.value = 5.8; d.gain.setValueAtTime(0, t + 0.16); d.gain.linearRampToValueAtTime(14, t + 0.34); v_.connect(d); a.forEach((o) => d.connect(o.detune)); v_.start(t); v_.stop(t + len + 0.1); }
  };

  // ---- The score ----
  let live = false, next = 0, bar = 0, level = 0, wanted = 0, key = 0, wantedKey = 0, chord = PARTS[0][0];
  const heard: { t: number; chord: number[]; key: number }[] = [];
  function playBar(t0: number) {
    const was = level; level = wanted; key = wantedKey;
    const inPart = bar % 8, part = ((bar / 8) | 0) % 2, L = level, up = L > was || bar === 0, fill = inPart === 7 || (wanted > was && L > 0);
    chord = PARTS[part][inPart >> 1]; heard.push({ t: t0, chord, key }); if (heard.length > 6) heard.shift();
    const [root, ...ch] = chord, tones = [...ch, ...ch.map((m) => m + 12)];
    if (up || inPart === 0) crash(t0, bar === 0 || up ? 0.24 : 0.14);
    for (let s = 0; s < 16; s++) {
      const t = t0 + s * STEP;
      if (s % 4 === 0 && !(L === 0 && s % 8 === 4)) kick(t); if (L >= 1 && inPart % 2 && s === 14) kick(t, 0.8);
      if (s === 4 || s === 12) snare(t); if (L >= 3 && s === 7 && inPart % 2) snare(t, 0.35);
      hat(t, (s % 4 === 2 ? 0.13 : s % 2 ? 0.045 : 0.075) , s % 4 === 2 && L >= 1 ? 0.13 : 0.028);
      if (BASS[s] >= 0) bass(t, root + key + BASS[s], STEP * 0.92, 500 + L * 330 + (BASS[s] ? 500 : 0));
      if (L >= 1) arp(t, tones[ARP[s]] + key + (L >= 4 ? 12 : 0), (s % 4 ? 0.055 : 0.085) * (L >= 4 ? 0.65 : 1), 1700 + L * 500);
      if (L >= 2 && [3, 6, 11, 14].includes(s)) stab(t, ch.map((m) => m + key), 0.05, 0.16);
      if (fill && s >= 12) { if (L >= 2) tom(t, 260 - (s - 12) * 38); snare(t, 0.3 + (s - 12) * 0.12); }
    }
    if (L >= 4) stab(t0, ch.map((m) => m + key), 0.032, BAR * 0.95, [duck, wet], 2200);
    if (L >= 3 || inPart >= 6) for (const [s, m, len] of TUNE[part]) if (s >= inPart * 16 && s < inPart * 16 + 16) { const t = t0 + (s - inPart * 16) * STEP; lead(t, m + key, len * STEP * 0.94, L >= 3 ? 0.072 : 0.05); if (L >= 4) lead(t, m + key - 12, len * STEP * 0.94, 0.03); }
    bar++;
  }
  const now = () => ctx.currentTime + 0.004;
  const here = (t: number) => { const h = [...heard].reverse().find((x) => x.t <= t) ?? { chord, key }; return h.chord.slice(1).map((m) => m + h.key); };
  const dip = (t: number, to: number, len: number) => { score.gain.cancelScheduledValues(t); score.gain.setValueAtTime(to, t); score.gain.linearRampToValueAtTime(1, t + len); };

  return {
    out,
    /** A two-beat run-up, then the score drops in. */
    start(t = now()) {
      const go = t + BEAT * 2; live = true; next = go; bar = 0; level = wanted = 0; key = wantedKey = 0; heard.length = 0;
      score.gain.cancelScheduledValues(t); score.gain.setValueAtTime(1, t); veil.frequency.cancelScheduledValues(t); veil.frequency.setValueAtTime(18000, t);
      burst(t, 0.3, 0.02, 'bandpass', 500, 3, [fx, wetFx], 7000, BEAT * 2 - 0.02);
      [0, 1, 2, 3].forEach((k) => { osc('square', hz(62 + [0, 3, 7, 12][k]), t + k * BEAT / 2, 0.09, env(t + k * BEAT / 2, 0.07, 0.002, 0.09, [fx, echo])); burst(t + k * BEAT / 2, 0.16 + k * 0.06, 0.07, 'bandpass', 2000, 0.7, [fx]); });
    },
    /** Schedule every bar that starts before `until`. */
    run(from: number, until: number) {
      if (!live) return;
      while (next < from - 0.02) next += BAR;
      while (next < until) { playBar(next); next += BAR; }
    },
    /** 0 to 4: how much of the band is playing. `turn` lifts the whole thing. */
    level(n: number, turn = 0) { wanted = Math.max(0, Math.min(4, n)); wantedKey = turn; },
    /** Muffled while the bug is on another page. */
    near(on: boolean, t = now()) { veil.frequency.cancelScheduledValues(t); veil.frequency.setTargetAtTime(on ? 18000 : 1700, t, on ? 0.07 : 0.16); },
    stop(t = now()) {
      if (!live) return; live = false;
      veil.frequency.cancelScheduledValues(t); veil.frequency.setTargetAtTime(90, t, 0.13); score.gain.cancelScheduledValues(t); score.gain.setTargetAtTime(0, t + 0.12, 0.12);
      osc('triangle', 520, t, 0.45, env(t, 0.1, 0.005, 0.42, [fx, wetFx]), 70);
    },
    win(t = now()) {
      live = false; score.gain.cancelScheduledValues(t); score.gain.setTargetAtTime(0, t, 0.02);
      // up through flat six and flat seven to the major: every cleared stage ever
      const S = STEP * 1.05, hit = (s: number, root: number, ch: number[], len: number) => {
        const u = t + s * S; stab(u, ch.map((m) => m + key), 0.075, len, [fx, wetFx], 5200); osc('sawtooth', hz(root + key), u, len, env(u, 0.12, 0.004, len, [fx])); osc('sine', hz(root + key), u, len, env(u, 0.3, 0.004, len, [fx]));
        osc('sine', 165, u, 0.25, env(u, 0.6, 0.002, 0.24, [fx]), 46); burst(u, 0.22, 0.13, 'bandpass', 2100, 0.6, [fx, wetFx]);
      };
      hit(1, 34, [62, 65, 70], 0.3); hit(5, 36, [64, 67, 72], 0.3); hit(9, 38, [62, 66, 69, 74], 1.9); crash(t + 9 * S, 0.24, [fx, wetFx]);
      ([[1, 77, 2], [3, 82, 2], [5, 79, 2], [7, 84, 2], [9, 86, 14]] as const).forEach(([s, m, len]) => lead(t + s * S, m + key, len * S * 0.94, 0.09, [fx, wetFx]));
      [74, 78, 81, 86, 90, 93, 98].forEach((m, i) => osc('triangle', hz(m + key), t + (11 + i) * S, 0.3, env(t + (11 + i) * S, 0.06, 0.003, 0.5, [fx, wetFx])));
    },
    // ---- Effects ----
    /** A key going down. */
    key(t = now()) { burst(t, 0.42, 0.022, 'bandpass', 1700 + Math.random() * 900, 1.4, [fx]); osc('sine', 230, t, 0.03, env(t, 0.24, 0.001, 0.034, [fx]), 120); },
    /** Word, line and search motions: two quick notes of the chord. */
    jump(t = now()) { const c = here(t), i = (Math.random() * c.length) | 0; [c[i] + 12, c[(i + 1) % c.length] + (i + 1 < c.length ? 12 : 24)].forEach((m, k) => osc('triangle', hz(m), t + k * 0.045, 0.07, env(t + k * 0.045, 0.23, 0.002, 0.08, [fx, wetFx]))); burst(t, 0.05, 0.05, 'bandpass', 1500, 1, [fx], 4200); },
    /** The cube turns. */
    turn(t = now()) { const p = ctx.createStereoPanner(); p.pan.setValueAtTime(-0.6, t); p.pan.linearRampToValueAtTime(0.6, t + 0.55); p.connect(fx); burst(t, 0.34, 0.32, 'bandpass', 240, 1.1, [p, wetFx], 1500, 0.2); osc('sine', 62, t, 0.5, env(t, 0.32, 0.12, 0.34, [fx]), 44); },
    /** You are on its page: it chitters at you. */
    arrive(t = now()) {
      for (let i = 0; i < 7; i++) { const u = t + i * 0.034 + Math.random() * 0.012, p = ctx.createStereoPanner(); p.pan.value = Math.random() * 1.4 - 0.7; p.connect(fx); p.connect(wetFx); const f = 1300 + Math.random() * 1300; osc('square', f, u, 0.022, env(u, 0.11, 0.001, 0.022, [p]), f * (Math.random() < 0.5 ? 0.5 : 1.6)); }
      const c = here(t); osc('sine', hz(c[2] + 12), t + 0.26, 0.4, env(t + 0.26, 0.12, 0.004, 0.4, [fx, wetFx]));
    },
    /** The cursor is on it. */
    lock(t = now()) { dip(t, 0.72, 0.16); const c = here(t); [c[0] + 12, c[0] + 24].forEach((m, k) => osc('square', hz(m), t + k * 0.055, 0.06, env(t + k * 0.055, 0.2, 0.001, 0.09, [fx, wetFx]))); burst(t, 0.4, 0.014, 'highpass', 3000, 1, [fx]); },
    /** Splat. The more you have deleted, the higher it rings. */
    squash(n: number, t = now()) {
      dip(t, 0.35, 0.42);
      burst(t, 0.75, 0.14, 'bandpass', 1500, 0.7, [fx, wetFx], 260); burst(t + 0.012, 0.3, 0.05, 'highpass', 4200, 0.8, [fx]);
      osc('square', 1500, t, 0.17, env(t, 0.13, 0.001, 0.17, [fx, wetFx]), 85); osc('sine', 150, t, 0.32, env(t, 0.75, 0.002, 0.3, [fx]), 38);
      const c = here(t), run = [...c, ...c.map((m) => m + 12), c[0] + 24]; stab(t + 0.02, c, 0.08, 0.34, [fx, wetFx], 4500);
      for (let i = 0; i < 4 + Math.min(3, n); i++) { const u = t + 0.09 + i * 0.048; osc('triangle', hz(run[i % run.length] + 12), u, 0.2, env(u, 0.12, 0.002, 0.24, [fx, wetFx])); }
    },
    miss(t = now()) { [0, 0.085].forEach((d, k) => { const f = F('lowpass', 900, 1); f.connect(env(t + d, 0.36, 0.002, 0.08, [fx])); osc('sawtooth', k ? 92 : 104, t + d, 0.08, f); osc('sawtooth', k ? 97 : 110, t + d, 0.08, f); }); },
  };
}

/** The same, wired to the page: makes its audio on first use, keeps the score going, and can be muted. */
export function huntSound() {
  let ctx: AudioContext | null = null, s: ReturnType<typeof huntScore> | null = null, timer = 0, on = true, lastKey = 0, playing = false;
  try { on = localStorage.getItem('hunt-sound') !== '0'; } catch {}
  const VOL = 0.42;
  function get() {
    if (!on) return null;
    try {
      if (!ctx) { ctx = new AudioContext(); s = huntScore(ctx); document.addEventListener('visibilitychange', () => { if (document.hidden) ctx!.suspend(); else if (on) ctx!.resume(); }); }
      if (ctx.state === 'suspended' && !document.hidden) void ctx.resume();
      return s;
    } catch { return null; }
  }
  const pump = () => { if (ctx && s && ctx.state === 'running') s.run(ctx.currentTime + 0.02, ctx.currentTime + 0.5); };
  const end = () => { clearInterval(timer); timer = 0; playing = false; };
  return {
    get on() { return on; },
    set(v: boolean) {
      on = v;
      try { localStorage.setItem('hunt-sound', v ? '1' : '0'); } catch {}
      if (v && playing && !timer) { get()?.start(); timer = window.setInterval(pump, 90); }
      if (s && ctx) s.out.gain.setTargetAtTime(v ? VOL : 0, ctx.currentTime, 0.04);
      if (v) get();
    },
    start() { end(); playing = true; const g = get(); if (g) { g.start(); timer = window.setInterval(pump, 90); } },
    stop() { if (playing) s?.stop(); end(); },
    win() { get()?.win(); end(); },
    level(n: number, turn = 0) { s?.level(n, turn); },
    near(v: boolean) { if (playing) s?.near(v); },
    tick() { const t = performance.now(); if (t - lastKey > 32) { lastKey = t; get()?.key(); } },
    jump() { get()?.jump(); },
    turn() { get()?.turn(); },
    arrive() { get()?.arrive(); },
    lock() { get()?.lock(); },
    squash(n: number) { get()?.squash(n); },
    err() { get()?.miss(); },
  };
}
