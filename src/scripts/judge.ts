// The judge on Pixle's page: a drawing on a 10 by 10 grid, compared with eight shapes. Like the one in the game it guesses
// first, and hears the prompt after. Unlike the one in the game, it can't see much.
const SHAPES: Record<string, string> = {
  'a heart': '.......... .##....##. ####..#### ########## ########## .########. ..######.. ...####... ....##.... ..........',
  'a house': '....##.... ...####... ..######.. .########. ########## .########. .###..###. .###..###. .###..###. ..........',
  'a tree': '....##.... ...####... ..######.. ...####... ..######.. .########. ########## ....##.... ....##.... ..........',
  'a smiley': '..######.. .#......#. #........# #..#..#..# #........# #.#....#.# #..####..# .#......#. ..######.. ..........',
  'a sailboat': '....#..... ....##.... ....###... ....####.. ....#####. ....#..... ########## .########. ..######.. ..........',
  'a mushroom': '..######.. .########. ########## ########## ...####... ...####... ...####... ...####... .......... ..........',
  'a cat': '#........# ##......## ########## ########## ##.####.## ########## ####..#### .########. ..######.. ..........',
  'an umbrella': '....##.... ..######.. .########. ########## ....#..... ....#..... ....#..... ..#.#..... ..###..... ..........',
};
export const PROMPTS = Object.keys(SHAPES);
const N = 10;
type Grid = boolean[];
export const shape = (name: string): Grid => [...SHAPES[name].replace(/ /g, '')].map((c) => c === '#');

/** What a drawing covers once anything it goes around is filled in, so an outline counts as well as a solid */
function solid(g: Grid): Grid {
  const out = new Set<number>(), walk = [...Array(N * N).keys()].filter((i) => !g[i] && (i < N || i >= N * (N - 1) || i % N === 0 || i % N === N - 1));
  while (walk.length) {
    const i = walk.pop()!;
    if (out.has(i)) continue;
    out.add(i);
    const x = i % N;
    for (const j of [i - N, i + N, x ? i - 1 : -1, x < N - 1 ? i + 1 : -1]) if (j >= 0 && j < N * N && !g[j]) walk.push(j);
  }
  return g.map((_, i) => !out.has(i));
}
/** The drawing alone, stretched over the whole grid. Where on the canvas it is, and how large, is up to the painter */
function fit(g: Grid): { at: number[]; wide: number } {
  const on = g.flatMap((v, i) => (v ? [i] : [])), xs = on.map((i) => i % N), ys = on.map((i) => Math.floor(i / N));
  const x0 = Math.min(...xs), y0 = Math.min(...ys), w = Math.max(...xs) - x0 + 1, h = Math.max(...ys) - y0 + 1, at: number[] = [];
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    // Between pixels, so that one row more or less doesn't throw it off
    const u = x0 + ((x + 0.5) / N) * w - 0.5, v = y0 + ((y + 0.5) / N) * h - 0.5, a = Math.floor(u), b = Math.floor(v);
    const see = (p: number, q: number) => (p >= 0 && q >= 0 && p < N && q < N && g[q * N + p] ? 1 : 0);
    at.push((see(a, b) * (1 - (u - a)) + see(a + 1, b) * (u - a)) * (1 - (v - b)) + (see(a, b + 1) * (1 - (u - a)) + see(a + 1, b + 1) * (u - a)) * (v - b));
  }
  return { at, wide: w / h };
}
function alike(a: Grid, b: Grid): number {
  const p = fit(a), q = fit(b);
  let both = 0, any = 0;
  p.at.forEach((v, i) => { both += Math.min(v, q.at[i]); any += Math.max(v, q.at[i]); });
  return (both / any) * Math.min(p.wide / q.wide, q.wide / p.wide) ** 0.35;
}
/** How much a drawing looks like each of the shapes, best first */
export function look(g: Grid): [name: string, likeness: number][] {
  const full = solid(g);
  return PROMPTS.map((name): [string, number] => {
    const s = shape(name);
    return [name, 0.6 * alike(full, solid(s)) + 0.4 * alike(g, s)];
  }).sort((a, b) => b[1] - a[1]);
}
/** Half of the points are for painting the right thing, and half for painting it well. The second half only counts as much as the first */
export function judge(g: Grid, colors: number, prompt: string): { guess: string; right: boolean; sure: number; score: number } {
  const seen = look(g), [guess, sure] = seen[0], right = guess === prompt && sure > 0.45; // below that it is only a scribble
  const match = Math.min(1, seen.find(([n]) => n === prompt)![1] / 0.85) * (right ? 1 : 0.2);
  return { guess, right, sure, score: Math.round(500 * match + 500 * match * Math.min(1, 0.55 + 0.15 * colors)) };
}
