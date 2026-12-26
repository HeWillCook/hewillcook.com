// Bug Hunt's bugs. Each one is a real defect put into the page's text: a word that ruins a
// sentence, a value that never got filled in, or a stray tag that breaks everything after it.
// Deleting the text repairs the page. A page is always put back exactly as it was.

/** `at` is the page's own text, and `add` is what the bug puts straight after it. */
interface Slip { at: string; add: string }

const SLIPS: Record<string, Slip[]> = {
  'home:intro': [
    { at: 'He will', add: 'not' },
    { at: 'and yes, that’s my real name', add: '(it’s not)' },
    { at: 'mostly operating systems and security', add: 'questions I forgot' },
  ],
  'home:writing': [{ at: 'The disk fills up,', add: 'the stove catches fire,' }],
  'proj:xv6': [
    { at: 'It boots', add: '(sometimes)' },
    { at: 'parent and child use the same pages of memory', add: 'and never speak again' },
    { at: 'I had to read Intel’s manual', add: 'out loud' },
  ],
  'proj:cookos': [
    { at: 'Nine workspaces, each with one job', add: '(napping)' },
    { at: 'Agents open pull requests', add: 'and beers' },
    { at: 'a server at home that never sleeps', add: 'or calls' },
  ],
  'proj:prentis': [
    { at: 'with the answers hidden', add: 'forever' },
    { at: 'logs your attempts', add: 'to laugh at' },
  ],
  'proj:pixle': [
    { at: 'Great art', add: '(it’s a stick figure)' },
    { at: 'A four-character code', add: 'and a blood oath' },
  ],
  'proj:spread': [
    { at: 'The host can edit the split', add: 'and the guests' },
    { at: 'they come in packs of eight', add: 'regrets' },
    { at: 'Guests reply without an account', add: 'or pants' },
  ],
  'proj:stackcraft': [
    { at: 'watch your bytes land on the stack', add: 'and cry' },
    { at: 'It starts with a single byte', add: 'or two' },
  ],
  'proj:agent-tooling': [
    { at: 'nothing is published', add: '(probably)' },
    { at: 'Runs by itself every morning', add: 'around the block' },
  ],
  'proj:campusfix': [
    { at: 'JUnit tests', add: 'that all fail' },
    { at: 'Separate permissions for students, staff', add: ', ghosts' },
  ],
  'proj:ruf-house': [
    { at: 'Check-ins show up for everyone right away', add: 'or by Tuesday' },
    { at: 'your browser reminds you first', add: ', loudly' },
  ],
  'post:welcome-to-the-kitchen': [
    { at: 'which I keep fast and uncluttered', add: '(it is neither)' },
    { at: 'The disk fills up,', add: 'the stove catches fire,' },
    { at: 'and each one has a job', add: 'interview' },
  ],
  'build:recent': [
    { at: 'my gaming PC work as one', add: 'more excuse to game' },
    { at: 'Checks job boards every morning', add: ', sighs,' },
    { at: 'that starts with one link', add: 'and ends in tears' },
  ],
  'build:models': [{ at: 'My laptop updates these numbers', add: 'by guessing' }],
  'about:bio': [
    { at: 'the low level pulled me in', add: 'and won’t let go' },
    { at: 'I came here to learn how to build AI', add: ', or to be replaced by it' },
  ],
  'about:skills': [
    { at: 'x86 Assembly', add: '(for fun)' },
    { at: 'Binary exploitation', add: 'of printers' },
  ],
};

/** Mistakes every website makes sooner or later. A `hurt` one also breaks the text after it. */
const FAULTS: { add: string; hurt?: string }[] = [
  { add: '<s>', hurt: 'strike' },
  { add: 'undefined' },
  { add: '</body>', hurt: 'gone' },
  { add: '[object Object]' },
  { add: 'font-family: "Comic Sans MS";', hurt: 'comic' },
  { add: 'TODO: finish this' },
  { add: 'filter: blur(3px);', hurt: 'blur' },
  { add: 'lorem ipsum dolor' },
  { add: 'NaN' },
];

const SKIP = 'script, style, svg, button, input, kbd, code, a, b, strong, [hidden], [aria-live], .fp-proj-bar, .fp-mob-back, .fp-pane-act, .fp-gal-bar, .fp-cow-ctrl, .fp-essay-nav';

export interface Bug {
  /** The text that should not be there. */
  text: string;
  el: HTMLElement;
  /** Take it out and leave the page as it was. With `show`, it shrivels up first. */
  remove(show?: boolean): void;
}

function* texts(root: HTMLElement, seen: boolean) {
  const walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  let n: Node | null;
  while ((n = walk.nextNode())) {
    const el = n.parentElement!;
    if (el.closest(SKIP) || (seen && !el.getClientRects().length)) continue;
    yield n as Text;
  }
}

/** How often each kind has been used, so a round is not the same joke twice. */
const used = new Map<string, number>();
const freshest = <A,>(list: A[], key: (a: A) => string) => {
  const least = Math.min(...list.map((a) => used.get(key(a)) ?? 0));
  const pick = list.find((a) => (used.get(key(a)) ?? 0) === least)!;
  used.set(key(pick), least + 1);
  return pick;
};

/**
 * Break something under `root`. `seen` leaves out text that is not on screen.
 * `count` is how many bugs came before this one; slips and faults take turns.
 */
export function plant(root: HTMLElement, key: string, count: number, seen = false): Bug | null {
  const find = (at: string) => {
    const re = new RegExp(at.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s+'), 'i');
    for (const node of texts(root, seen)) {
      const m = re.exec(node.data);
      if (m) return { node, end: m.index + m[0].length };
    }
    return null;
  };
  const slips = (SLIPS[key] ?? []).map((s) => ({ ...s, spot: find(s.at) })).filter((s) => s.spot);
  if (slips.length && count % 2 === 0) {
    const s = freshest(slips, (s) => s.at);
    return put(s.spot!.node, s.spot!.end, s.add);
  }
  // Between two words of a sentence, far enough in that it has something to break
  const lines = [...texts(root, seen)].filter((n) => n.parentElement!.closest('p, li') && n.data.trim().length > 38);
  if (!lines.length) return slips.length ? put(slips[0].spot!.node, slips[0].spot!.end, slips[0].add) : null;
  const node = lines[Math.min(lines.length - 1, Math.floor(Math.random() * Math.min(lines.length, 5)))];
  const gaps = [...node.data.matchAll(/[a-z,]\s+(?=\S)/gi)].map((m) => m.index! + 1);
  const mid = gaps.filter((g) => g > node.data.length * 0.2 && g < node.data.length * 0.6);
  const end = (mid.length ? mid : gaps)[Math.floor((mid.length || gaps.length) / 2)] ?? node.data.length;
  const f = freshest(FAULTS, (f) => f.add);
  return put(node, end, f.add, f.hurt);
}

function put(node: Text, end: number, text: string, hurt?: string): Bug {
  const parent = node.parentNode!;
  const tail = node.splitText(end);
  const el = document.createElement('span');
  el.className = 'fp-bug';
  el.textContent = text;
  if (!text.startsWith(',')) node.data += ' ';
  parent.insertBefore(el, tail);
  let rest: HTMLElement | null = null;
  if (hurt) {
    rest = document.createElement('span');
    rest.className = `fp-hurt fp-hurt-${hurt}`;
    parent.insertBefore(rest, tail);
    while (rest.nextSibling) rest.append(rest.nextSibling);
  }
  let out = false, timer = 0;
  const restore = () => {
    clearTimeout(timer);
    if (out) return;
    out = true;
    if (rest) rest.replaceWith(...rest.childNodes);
    el.remove();
    node.data = node.data.slice(0, end);
    if (tail.isConnected && node.isConnected && node.nextSibling === tail) { node.data += tail.data; tail.remove(); }
  };
  return {
    text, el,
    remove(show = false) {
      if (!show || !el.isConnected) return restore();
      el.style.width = `${el.offsetWidth}px`;
      void el.offsetWidth;
      el.classList.add('dead');
      rest?.classList.add('well');
      timer = window.setTimeout(restore, 340);
    },
  };
}
