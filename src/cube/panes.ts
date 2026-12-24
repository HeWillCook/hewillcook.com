// Where every pane sits. The page, the live 3D scene and the Blender build all read this
// table, so a pane's text, its glass and its metal tray always line up.

/** Pages are laid out on a square this many pixels wide, then scaled to the window. */
export const PAGE = 800;
/** One side of the cube is 1200 units wide; the page leaves the frame showing all round. */
export const MARGIN = 70;
export const UNIT = (1200 - MARGIN * 2) / PAGE;

type Rect = [x: number, y: number, w: number, h: number];
const third = (n: number): Rect => [(n % 3) * 270, Math.floor(n / 3) * 270, 260, 260];

export const LAYOUT: Record<string, Rect>[] = [
  { intro: [0, 0, 800, 360], 'stack-pane': [0, 370, 450, 430], 'home-writing': [460, 370, 340, 185], 'home-usage': [460, 565, 340, 235] },
  Object.fromEntries(['xv6', 'cookos', 'prentis', 'pixle', 'spread', 'stackcraft', 'agent-tooling', 'campusfix', 'ruf-house'].map((id, i) => [id, third(i)])),
  { post: [0, 0, 530, 800], essays: [540, 0, 260, 470], companion: [540, 480, 260, 320] },
  { recent: [0, 0, 320, 800], bars: [330, 0, 470, 460], models: [330, 470, 470, 330] },
  { face: [0, 0, 300, 400], bio: [310, 0, 490, 310], experience: [310, 320, 490, 225], links: [0, 410, 300, 390], skills: [310, 555, 490, 245] },
];

export interface PaneSpot { id: string; side: number; rect: Rect }
/** Every pane in one list. The position in this list is the tile number used by the scene. */
export const SPOTS: PaneSpot[] = LAYOUT.flatMap((side, i) => Object.entries(side).map(([id, rect]) => ({ id, side: i, rect })));
export const TILE: Record<string, number> = Object.fromEntries(SPOTS.map((s, i) => [s.id, i]));
/** The first project's tile number. */
export const FIRST_PROJECT = SPOTS.findIndex((s) => s.side === 1);

export const styleOf = (id: string) => {
  const [x, y, w, h] = SPOTS[TILE[id]].rect;
  return `--x:${x};--y:${y};--w:${w};--h:${h}`;
};
/** The same rectangle on the 12-step grid of the small floor plans in the header. */
export const planOf = (id: string) => SPOTS[TILE[id]].rect.map((v) => (v * 12) / PAGE) as Rect;
