// What the song on Home sounds like right now, for anything that wants to move along with it.
// Five parts, from the bass up to the hiss: one for each of the five lights.
const EDGES = [35, 130, 400, 1200, 4000, 11000]; // Hz

/** How hard each part of the song is hitting, from 0 to 1. All zero when nothing is playing. */
export const beat = new Float32Array(5);

/** Play `audio` through here. `fade` turns it up or down over some seconds. Needs a click first. */
export function hear(audio: HTMLAudioElement) {
  // On an iPhone, play even when the ringer is off, as a plain song would
  const session = (navigator as unknown as { audioSession?: { type: string } }).audioSession;
  if (session) session.type = 'playback';
  const ctx = new AudioContext(), ear = ctx.createAnalyser(), loud = ctx.createGain();
  ear.fftSize = 1024; ear.smoothingTimeConstant = 0.35;
  loud.gain.value = 0;
  ctx.createMediaElementSource(audio).connect(ear).connect(loud).connect(ctx.destination);
  const all = new Uint8Array(ear.frequencyBinCount), per = ctx.sampleRate / ear.fftSize;
  const usual = new Float32Array(5), swing = new Float32Array(5).fill(0.08);
  let running = false, last = 0;
  function frame(t: number) {
    const dt = Math.min(0.05, (t - last) / 1000);
    last = t;
    ear.getByteFrequencyData(all);
    let alive = false;
    for (let k = 0; k < 5; k++) {
      const a = Math.max(1, Math.round(EDGES[k] / per)), b = Math.max(a + 1, Math.round(EDGES[k + 1] / per));
      let sum = 0;
      for (let i = a; i < b; i++) sum += all[i];
      const now = audio.paused ? 0 : sum / (b - a) / 255;
      if (!usual[k]) usual[k] = now; // the first note is not a beat
      const over = now - usual[k];
      // A beat is what stands out from the last second or so. Quiet songs and loud songs both have one
      usual[k] += over * (1 - Math.exp(-dt / 0.9));
      swing[k] = Math.max(0.05, Math.abs(over), swing[k] * Math.exp(-dt / 5));
      const want = audio.paused ? 0 : Math.min(1, Math.max(0, over / swing[k]));
      beat[k] += (want - beat[k]) * (1 - Math.exp(-dt * (want > beat[k] ? 26 : 5.5)));
      if (beat[k] > 0.002) alive = true; else beat[k] = 0;
    }
    if (audio.paused && !alive) { running = false; return; }
    requestAnimationFrame(frame);
  }
  return {
    wake() { ctx.resume(); if (!running) { running = true; last = performance.now(); requestAnimationFrame(frame); } },
    fade(to: number, seconds: number) {
      const g = loud.gain, t = ctx.currentTime;
      g.cancelScheduledValues(t); g.setValueAtTime(g.value, t); g.linearRampToValueAtTime(to, t + seconds);
    },
  };
}
