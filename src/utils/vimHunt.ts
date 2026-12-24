import { plant, type Bug } from './bugs';
import { huntSound } from './huntSound';

export interface EssaySummary {
  slug: string;
  title: string;
  tag: string;
  dateText: string;
  readTime: string;
  description: string;
}

export interface SpacePaneDef {
  id: string;
  r: [number, number, number, number];
}

export interface SpaceDef {
  name: string;
  panes: SpacePaneDef[];
}

export interface FloorPlanBridge {
  spaces: SpaceDef[];
  projectIds: string[];
  projectLabels: Record<string, string>;
  essays: EssaySummary[];
  getState: () => {
    space: number;
    focus: string[];
    big: string | null;
    essayIdx: number;
    hudOpen: boolean;
  };
  go: (spaceIdx: number, focusId?: string | null, shouldExpand?: boolean) => void;
  selectEssay: (idx: number) => void;
  toggleExpand: (id: string) => void;
  toggleHud: (force?: boolean) => void;
  cube?: () => {
    zoom(): void;
    read(): void;
    settled(): boolean;
    remeasure(): void;
    replay(): void;
    dive(): Promise<boolean>;
    puzzle(): void;
    under(): void;
    music(on?: boolean): boolean;
    /** While a hunt has its own score, the site's music steps aside and its button works the score. */
    game(player: { readonly on: boolean; set(on: boolean): void } | null): void;
  } | null;
}

interface CharEntry {
  node: Text;
  offset: number;
  ch: string;
  blockId: number;
  blockEl: Element;
  index: number;
  line: number;
  col: number;
  relX: number;
  relY: number;
  w: number;
  h: number;
}

interface VisualLine {
  line: number;
  start: number;
  end: number;
  midY: number;
  h: number;
}

interface TextIndex {
  root: HTMLElement | null;
  scrollEl: HTMLElement | null;
  chars: CharEntry[];
  lines: VisualLine[];
  blocks: number[];
  fullText: string;
}

interface BugDestination {
  key: string;
  space: number;
  spaceName: string;
  paneId: string;
  paneLabel: string;
  needsExpand: boolean;
  essayIdx?: number;
  essaySlug?: string;
}

interface ActiveBug extends BugDestination {
  start: number;
  end: number;
  bug: Bug | null;
  indexed: boolean;
}

const PANE_LABELS: Record<string, string> = {
  intro: 'Home · Intro',
  'home-writing': 'Home · Latest post',
  post: 'Blog · Post',
  recent: 'Building · What I’m building',
  models: 'Building · Tokens by model',
  bio: 'About · Bio',
  experience: 'About · Outside of class',
  skills: 'About · Skills',
};

const SCORE_KEY = 'hewillcook_vim_hunt_v1';
const isWordChar = (ch: string) => /[A-Za-z0-9_’']/.test(ch);

export function initVimHunt(bridge: FloorPlanBridge) {
  const projectLabel = (id: string) => bridge.projectLabels[id] || PANE_LABELS[id] || id;
  const footer = document.querySelector<HTMLElement>('footer.fp-keys');
  if (!footer) {
    return {
      handleKeyDown: () => false,
      onFloorPlanChange: () => {},
      openCommandBar: () => {},
      startHunt: () => {},
      playing: () => false,
    };
  }

  // ---- Mount lightweight overlay DOM once ----
  const layer = document.createElement('div');
  layer.className = 'fp-vim-layer';
  layer.setAttribute('aria-hidden', 'true');
  layer.innerHTML = `
    <div id="fp-vim-matches"></div>
    <div class="fp-vim-bug-icon" id="fp-vim-bug-icon">
      <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
        <path d="M8 2l1.88 1.88M14.12 3.88L16 2M9 7.13v-1a3 3 0 1 1 6 0v1"/>
        <path d="M12 20c-3.3 0-6-2.7-6-6v-3a4 4 0 0 1 4-4h4a4 4 0 0 1 4 4v3c0 3.3-2.7 6-6 6z"/>
        <path d="M12 20v-9M6.53 9C4.6 8.8 3 7.1 3 5M6 13H2M3 21c0-2.1 1.7-3.9 3.8-4M20.97 5c0 2.1-1.6 3.8-3.5 4M22 13h-4M17.2 17c2.1.1 3.8 1.9 3.8 4"/>
      </svg>
    </div>
    <div class="fp-vim-cursor" id="fp-vim-cursor"></div>
  `;
  document.body.appendChild(layer);

  const guideEl = document.createElement('div');
  guideEl.className = 'fp-vim-guide';
  guideEl.innerHTML = `
    <span class="fp-vim-guide-dot" aria-hidden="true"></span>
    <span class="fp-vim-guide-text" id="fp-vim-guide-text"></span>
    <button type="button" class="fp-vim-guide-go" id="fp-vim-guide-go">Jump →</button>
  `;
  document.body.appendChild(guideEl);

  const popup = document.createElement('div');
  popup.className = 'fp-vim-popup';
  popup.setAttribute('role', 'listbox');
  popup.setAttribute('aria-label', 'Command suggestions');
  popup.innerHTML = `
    <div class="fp-vim-popup-head">
      <b id="fp-vim-popup-title">: commands</b>
      <span>Tab / ↑↓ select · ↵ run</span>
    </div>
    <div class="fp-vim-popup-list" id="fp-vim-popup-list"></div>
  `;
  document.body.appendChild(popup);

  const drawer = document.createElement('div');
  drawer.className = 'fp-vim-drawer';
  drawer.setAttribute('role', 'dialog');
  drawer.setAttribute('aria-label', 'Vim drawer');
  drawer.innerHTML = `
    <div class="fp-vim-drawer-head">
      <span id="fp-vim-drawer-title">:help</span>
      <button type="button" id="fp-vim-drawer-close">[Esc] close</button>
    </div>
    <div class="fp-vim-drawer-body" id="fp-vim-drawer-body"></div>
  `;
  document.body.appendChild(drawer);

  const screen = document.createElement('div');
  screen.className = 'fp-vim-screen';
  screen.setAttribute('role', 'alertdialog');
  screen.setAttribute('aria-modal', 'true');
  document.body.appendChild(screen);

  const dom = {
    footer,
    layer,
    matches: document.getElementById('fp-vim-matches')!,
    bugIcon: document.getElementById('fp-vim-bug-icon')!,
    cursor: document.getElementById('fp-vim-cursor')!,
    guide: guideEl,
    guideText: document.getElementById('fp-vim-guide-text')!,
    guideGo: document.getElementById('fp-vim-guide-go') as HTMLButtonElement,
    drawer,
    drawerTitle: document.getElementById('fp-vim-drawer-title')!,
    drawerBody: document.getElementById('fp-vim-drawer-body')!,
    popup,
    popupTitle: document.getElementById('fp-vim-popup-title')!,
    popupList: document.getElementById('fp-vim-popup-list')!,
    screen,
    badge: document.getElementById('fp-vim-badge')!,
    msg: document.getElementById('fp-vim-msg')!,
    inputWrap: document.getElementById('fp-vim-input-wrap')!,
    prefix: document.getElementById('fp-vim-prefix')!,
    input: document.getElementById('fp-vim-input') as HTMLInputElement,
    ghost: document.getElementById('fp-vim-ghost')!,
    searchCount: document.getElementById('fp-vim-search-count')!,
    showcmd: document.getElementById('fp-vim-showcmd')!,
    exitBtn: document.getElementById('fp-vim-exit') as HTMLButtonElement,
    soundBtn: document.getElementById('fp-vim-sound') as HTMLButtonElement,
  };

  // ---- Sound: the hunt's own score and effects ----
  const sfx = huntSound();
  const player = {
    get on() { return sfx.on; },
    set(on: boolean) { sfx.set(on); paintSound(); },
  };
  function paintSound() {
    dom.soundBtn.textContent = sfx.on ? 'Sound on' : 'Sound off';
    dom.soundBtn.setAttribute('aria-pressed', String(sfx.on));
    bridge.cube?.()?.game(state.hunt.active ? player : null);
  }

  // ---- Range-based Scoped Text Indexer (zero DOM mutation) ----
  const range = document.createRange();
  let textIndex: TextIndex = { root: null, scrollEl: null, chars: [], lines: [], blocks: [], fullText: '' };

  function getTargetElements(target: BugDestination): { root: HTMLElement | null; scrollEl: HTMLElement | null } {
    if (target.paneId === 'post') {
      const idx = target.essayIdx ?? 0;
      const root = document.querySelector<HTMLElement>(`#post .fp-essay-article[data-essay-idx="${idx}"]`);
      const scrollEl = document.getElementById('post-scroll');
      return { root, scrollEl };
    }
    const pane = document.getElementById(target.paneId);
    if (!pane) return { root: null, scrollEl: null };
    if (target.needsExpand) {
      const scrollEl = pane.querySelector<HTMLElement>('.fp-proj-scroll');
      const root = pane.querySelector<HTMLElement>('.fp-proj-inner') || scrollEl;
      return { root, scrollEl };
    }
    const inner = pane.querySelector<HTMLElement>('.fp-in') || pane;
    return { root: inner, scrollEl: inner };
  }

  function buildScopedIndex(root: HTMLElement, scrollEl: HTMLElement | null): TextIndex {
    const raw: Omit<CharEntry, 'index' | 'line' | 'col'>[] = [];
    const scroller = scrollEl || root;
    const scRect = scroller.getBoundingClientRect();
    const scTop = scroller.scrollTop;
    const scLeft = scroller.scrollLeft;

    let blockCounter = -1;
    const blockMap = new Map<Element, number>();

    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
      acceptNode(node) {
        const el = node.parentElement;
        if (!el) return NodeFilter.FILTER_REJECT;
        if (
          el.closest(
            'script, style, svg, button, input, kbd, .fp-proj-bar, .fp-mob-back, .fp-pane-act, .fp-gal-bar, .fp-cow-ctrl, .fp-essay-nav'
          )
        ) {
          return NodeFilter.FILTER_REJECT;
        }
        if (!/\S/.test((node as Text).data)) return NodeFilter.FILTER_REJECT;
        const st = getComputedStyle(el);
        if (st.display === 'none' || st.visibility === 'hidden') return NodeFilter.FILTER_REJECT;
        return NodeFilter.FILTER_ACCEPT;
      },
    });

    let node: Node | null;
    while ((node = walker.nextNode())) {
      const textNode = node as Text;
      const parent = textNode.parentElement!;
      const blockEl = parent.closest('h1, h2, h3, h4, p, li, dt, dd, blockquote, pre') || parent;
      if (!blockMap.has(blockEl)) blockMap.set(blockEl, ++blockCounter);
      const blockId = blockMap.get(blockEl)!;
      const str = textNode.data;
      let prevWs = false;

      for (let i = 0; i < str.length; i++) {
        const ch = str[i];
        const isWs = /\s/.test(ch);
        if (isWs) {
          if (prevWs) continue;
          prevWs = true;
        } else {
          prevWs = false;
        }
        range.setStart(textNode, i);
        range.setEnd(textNode, i + 1);
        const r = range.getBoundingClientRect();
        if (r.width <= 0.1 || r.height <= 0.1) continue;
        raw.push({
          node: textNode,
          offset: i,
          ch: isWs ? ' ' : ch,
          blockId,
          blockEl,
          relX: r.left - scRect.left + scLeft,
          relY: r.top - scRect.top + scTop,
          w: r.width,
          h: r.height,
        });
      }
    }

    // Trim leading/trailing spaces inside each block
    const chars: Omit<CharEntry, 'index' | 'line' | 'col'>[] = [];
    for (let i = 0; i < raw.length; i++) {
      const c = raw[i];
      if (c.ch === ' ') {
        const prev = raw[i - 1];
        const next = raw[i + 1];
        if (!prev || prev.blockId !== c.blockId || !next || next.blockId !== c.blockId) continue;
      }
      chars.push(c);
    }

    // Group into visual lines by container-relative midY
    const lineBuckets: { midY: number; h: number; indices: number[] }[] = [];
    for (let i = 0; i < chars.length; i++) {
      const c = chars[i];
      const midY = c.relY + c.h / 2;
      let bucket = lineBuckets.find((b) => Math.abs(b.midY - midY) < Math.max(b.h, c.h) * 0.52);
      if (!bucket) {
        bucket = { midY, h: c.h, indices: [] };
        lineBuckets.push(bucket);
      }
      bucket.indices.push(i);
      bucket.h = Math.max(bucket.h, c.h);
    }
    lineBuckets.sort((a, b) => a.midY - b.midY);

    const ordered: CharEntry[] = [];
    const lines: VisualLine[] = [];
    const blockFirstIdx = new Map<number, number>();

    for (let li = 0; li < lineBuckets.length; li++) {
      const b = lineBuckets[li];
      b.indices.sort((ia, ib) => chars[ia].relX - chars[ib].relX);
      const start = ordered.length;
      for (const idx of b.indices) {
        const base = chars[idx];
        const newIdx = ordered.length;
        ordered.push({ ...base, index: newIdx, line: li, col: newIdx - start });
        if (!blockFirstIdx.has(base.blockId)) blockFirstIdx.set(base.blockId, newIdx);
      }
      lines.push({ line: li, start, end: ordered.length - 1, midY: b.midY, h: b.h });
    }

    const blocks = [...blockFirstIdx.values()].sort((a, b) => a - b);
    const fullText = ordered.map((c) => c.ch).join('');
    textIndex = { root, scrollEl: scroller, chars: ordered, lines, blocks, fullText };
    return textIndex;
  }

  function getLiveSpanRect(startIdx: number, endIdx: number): DOMRect | null {
    const a = textIndex.chars[startIdx];
    const b = textIndex.chars[endIdx];
    if (!a || !b) return null;
    range.setStart(a.node, a.offset);
    range.setEnd(a.node, a.offset + 1);
    const ra = range.getBoundingClientRect();
    if (startIdx === endIdx || b.line !== a.line) return ra;
    range.setStart(b.node, b.offset);
    range.setEnd(b.node, b.offset + 1);
    const rb = range.getBoundingClientRect();
    const left = Math.min(ra.left, rb.left);
    const top = Math.min(ra.top, rb.top);
    const right = Math.max(ra.right, rb.right);
    const bottom = Math.max(ra.bottom, rb.bottom);
    return new DOMRect(left, top, right - left, bottom - top);
  }

  // ---- Build Full Site Destination Catalog ----
  function getAllDestinations(): BugDestination[] {
    const list: BugDestination[] = [
      { key: 'home:intro', space: 0, spaceName: 'Home', paneId: 'intro', paneLabel: PANE_LABELS.intro, needsExpand: false },
      {
        key: 'home:writing',
        space: 0,
        spaceName: 'Home',
        paneId: 'home-writing',
        paneLabel: PANE_LABELS['home-writing'],
        needsExpand: false,
      },
      ...bridge.projectIds.map((pid) => ({
        key: `proj:${pid}`,
        space: 1,
        spaceName: 'Projects',
        paneId: pid,
        paneLabel: projectLabel(pid),
        needsExpand: true,
      })),
      ...bridge.essays.map((e, i) => ({
        key: `post:${e.slug}`,
        space: 2,
        spaceName: 'Blog',
        paneId: 'post',
        paneLabel: e.title,
        needsExpand: false,
        essayIdx: i,
        essaySlug: e.slug,
      })),
      { key: 'build:recent', space: 3, spaceName: 'Building', paneId: 'recent', paneLabel: PANE_LABELS.recent, needsExpand: false },
      { key: 'build:models', space: 3, spaceName: 'Building', paneId: 'models', paneLabel: PANE_LABELS.models, needsExpand: false },
      { key: 'about:bio', space: 4, spaceName: 'About', paneId: 'bio', paneLabel: PANE_LABELS.bio, needsExpand: false },
      { key: 'about:skills', space: 4, spaceName: 'About', paneId: 'skills', paneLabel: PANE_LABELS.skills, needsExpand: false },
    ];
    return list;
  }

  function currentLocationDestination(): BugDestination {
    const st = bridge.getState();
    const all = getAllDestinations();
    if (st.space === 1) {
      const pid = st.big && bridge.projectIds.includes(st.big) ? st.big : st.focus[1] || 'xv6';
      return all.find((d) => d.paneId === pid) || all[2];
    }
    if (st.space === 2) {
      return all.find((d) => d.paneId === 'post' && d.essayIdx === st.essayIdx) || all.find((d) => d.space === 2) || all[0];
    }
    if (st.space === 0) return all[0]; // the headline makes the best first bug
    const exact = all.find((d) => d.space === st.space && d.paneId === st.focus[st.space]);
    if (exact) return exact;
    return all.find((d) => d.space === st.space) || all[0];
  }

  // ---- Vim & Hunt State ----
  type Mode = 'normal' | 'cmd' | 'search' | 'dig' | 'hunt' | 'screen';

  const state = {
    mode: 'normal' as Mode,
    returnMode: 'normal' as Mode,
    cursorIdx: 0,
    desiredX: null as number | null,
    countBuf: '',
    pendingOp: '' as '' | 'g' | 'f' | 'F' | 'd',
    lastFind: null as { dir: 1 | -1; ch: string } | null,
    searchQuery: '',
    searchMatches: [] as { start: number; end: number }[],
    searchActive: -1,
    cmdHistory: [] as string[],
    cmdHistPos: -1,
    statusTimer: null as ReturnType<typeof setTimeout> | null,
    settleTimer: null as ReturnType<typeof setTimeout> | null,
    lastSpace: bridge.getState().space,
    totalKeysPressed: 0,
    hunt: {
      active: false,
      endless: false,
      hereOnly: false,
      total: 5,
      squashed: 0,
      keys: 0,
      hjklStreak: 0,
      startTime: 0,
      queue: [] as BugDestination[],
      bug: null as ActiveBug | null,
      wasLocked: false,
      finished: false,
      settling: false,
    },
  };

  interface CmdOption {
    cmd: string;
    desc: string;
    stayOpen?: boolean;
  }

  let popupOptions: CmdOption[] = [];
  let popupIdx = -1;

  function getCommandOptions(rawVal: string): { title: string; items: CmdOption[] } {
    const val = rawVal.toLowerCase();
    const trimmed = val.trimStart();

    // Context-aware argument popup for :e / :go / :open
    if (/^(e|go|open)\s/.test(trimmed)) {
      const prefix = trimmed.split(/\s+/)[0];
      const q = trimmed.slice(prefix.length).trim();
      const targets: CmdOption[] = [
        ...bridge.spaces.map((s, i) => ({ cmd: `${prefix} ${s.name.toLowerCase()}`, desc: `Workspace ${i + 1} · ${s.name}` })),
        ...bridge.projectIds.map((p) => ({ cmd: `${prefix} ${p}`, desc: `Open project · ${projectLabel(p)}` })),
        ...bridge.essays.map((e) => ({ cmd: `${prefix} ${e.slug}`, desc: `Post · ${e.title}` })),
      ];
      const filtered = q ? targets.filter((t) => t.cmd.includes(q) || t.desc.toLowerCase().includes(q)) : targets;
      return { title: `:${prefix} <target>`, items: filtered };
    }

    // Context-aware popup for :hunt
    if (/^hunt\s/.test(trimmed)) {
      const q = trimmed.slice(4).trim();
      const opts: CmdOption[] = [
        { cmd: 'hunt', desc: 'Find and delete 5 bugs hiding across the site' },
        { cmd: 'hunt here', desc: '5 bugs inside the current pane or post only' },
        { cmd: 'hunt 10', desc: '10-bug extended cross-page round' },
        { cmd: 'hunt endless', desc: 'Endless streak mode' },
      ];
      return { title: ':hunt [mode]', items: q ? opts.filter((o) => o.cmd.includes(q) || o.desc.toLowerCase().includes(q)) : opts };
    }

    const base: CmdOption[] = [
      { cmd: 'hunt', desc: 'Bug Hunt: find and delete 5 bugs in the pages' },
      { cmd: 'e ', desc: 'Jump to workspace, project, or post…', stayOpen: true },
      { cmd: 'ls', desc: 'List all workspaces, projects & posts' },
      { cmd: 'help', desc: 'Show commands & Vim motions cheat sheet' },
      { cmd: 'scores', desc: 'View your local Bug Hunt best records' },
      { cmd: 'dmesg', desc: 'CookOS boot timeline log' },
      { cmd: 'panic', desc: 'Trigger mock xv6/CookOS kernel panic' },
      { cmd: 'zoom', desc: 'Zoom out to the cube, or back in' },
      { cmd: 'music', desc: 'Turn the music on or off' },
      { cmd: 'replay', desc: 'Watch the opening again' },
      { cmd: 'sound', desc: 'Bug Hunt music and effects on or off' },
      { cmd: 'hud', desc: 'Show keyboard shortcuts' },
      { cmd: 'whoami', desc: 'One-line bio & contact' },
      { cmd: 'q', desc: state.hunt.active ? 'Exit Bug Hunt' : 'Try to quit hewillcook.com' },
      { cmd: 'q!', desc: 'Force exit (reboot screen)' },
      { cmd: 'hunt here', desc: 'Bug Hunt inside current pane / post only' },
      { cmd: 'hunt endless', desc: 'Endless Bug Hunt streak mode' },
    ];

    if (!trimmed) return { title: ': commands', items: base.slice(0, 10) };
    const matched = base.filter(
      (o) => o.cmd.toLowerCase().startsWith(trimmed) || o.cmd.toLowerCase().includes(trimmed) || o.desc.toLowerCase().includes(trimmed)
    );
    // Prioritize prefix matches first
    matched.sort((a, b) => {
      const ap = a.cmd.toLowerCase().startsWith(trimmed) ? 0 : 1;
      const bp = b.cmd.toLowerCase().startsWith(trimmed) ? 0 : 1;
      return ap - bp;
    });
    return { title: ': commands', items: matched.slice(0, 10) };
  }

  function hidePopup() {
    dom.popup.classList.remove('on');
    popupOptions = [];
    popupIdx = -1;
  }

  function renderPopup(val: string) {
    if (state.mode !== 'cmd') {
      hidePopup();
      return;
    }
    const { title, items } = getCommandOptions(val);
    popupOptions = items;
    if (!items.length) {
      hidePopup();
      return;
    }
    if (popupIdx >= items.length) popupIdx = 0;
    dom.popupTitle.textContent = title;
    const q = val.trimStart().toLowerCase();
    dom.popupList.innerHTML = items
      .map((item, i) => {
        const label =
          q && item.cmd.toLowerCase().startsWith(q)
            ? `<em>${item.cmd.slice(0, q.length)}</em>${item.cmd.slice(q.length)}`
            : item.cmd;
        return `<button type="button" class="fp-vim-opt${i === popupIdx ? ' sel' : ''}" data-opt-idx="${i}">
          <span class="fp-vim-opt-cmd">:${label}</span>
          <span class="fp-vim-opt-desc">${item.desc}</span>
        </button>`;
      })
      .join('');
    dom.popup.classList.add('on');
    const activeEl = dom.popupList.querySelector<HTMLElement>('.fp-vim-opt.sel');
    activeEl?.scrollIntoView({ block: 'nearest' });
  }

  dom.popupList.addEventListener('mousedown', (e) => {
    const btn = (e.target as Element).closest<HTMLElement>('[data-opt-idx]');
    if (!btn) return;
    e.preventDefault(); // prevent input blur
    const opt = popupOptions[Number(btn.dataset.optIdx)];
    if (!opt) return;
    if (opt.stayOpen) {
      dom.input.value = opt.cmd;
      popupIdx = -1;
      dom.ghost.textContent = getGhostCompletion(opt.cmd);
      renderPopup(opt.cmd);
      dom.input.focus();
    } else {
      closePrompt(false);
      state.cmdHistory.push(opt.cmd);
      state.cmdHistPos = -1;
      executeCommand(opt.cmd);
    }
  });

  // ---- Footer / Status Bar Helpers ----
  function showFooterVim(active: boolean) {
    dom.footer.classList.toggle('vim-active', active);
  }

  function setBadge(label: string, cls = '') {
    dom.badge.textContent = label;
    dom.badge.className = 'fp-vim-badge' + (cls ? ' ' + cls : '');
  }

  function setStatus(text: string, kind: '' | 'err' | 'ok' | 'hint' = '', autoRestoreMs = 0) {
    if (state.statusTimer) {
      clearTimeout(state.statusTimer);
      state.statusTimer = null;
    }
    dom.msg.textContent = text;
    dom.msg.className = 'fp-vim-msg' + (kind ? ' ' + kind : '');
    if (autoRestoreMs > 0 && state.mode === 'normal' && !state.hunt.active) {
      showFooterVim(true);
      setBadge('VIM');
      dom.exitBtn.style.display = 'none';
      state.statusTimer = setTimeout(() => {
        if (state.mode === 'normal' && !state.hunt.active) showFooterVim(false);
      }, autoRestoreMs);
    }
  }

  function updateShowCmd() {
    dom.showcmd.textContent = state.countBuf + state.pendingOp;
  }

  function clearSearch() {
    state.searchQuery = '';
    state.searchMatches = [];
    state.searchActive = -1;
    dom.matches.innerHTML = '';
  }

  function clearBeacons() {
    document.querySelectorAll('.vim-beacon-ws').forEach((el) => el.classList.remove('vim-beacon-ws'));
    document.querySelectorAll<HTMLElement>('.vim-beacon-pane').forEach((el) => {
      el.classList.remove('vim-beacon-pane');
      el.removeAttribute('data-vim-beacon');
    });
    document.querySelectorAll('.vim-beacon-essay').forEach((el) => el.classList.remove('vim-beacon-essay'));
  }

  function hideOverlays() {
    dom.matches.innerHTML = '';
    dom.cursor.classList.remove('on', 'locked');
    dom.bugIcon.classList.remove('on', 'locked');
    dom.layer.style.clipPath = '';
  }

  function hideGuide() {
    dom.guide.className = 'fp-vim-guide';
  }

  function showGuide(html: string, opts: { showJump?: boolean; bottom?: boolean; inPane?: boolean } = {}) {
    dom.guideText.innerHTML = html;
    dom.guideGo.style.display = opts.showJump ? '' : 'none';
    dom.guide.className =
      'fp-vim-guide on' + (opts.bottom ? ' bottom' : '') + (opts.inPane ? ' in-pane' : '');
  }

  // ---- Target Location Check & Direction Helper ----
  function isAtTarget(target: BugDestination): boolean {
    const st = bridge.getState();
    if (st.space !== target.space) return false;
    if (target.paneId === 'post') {
      if (st.big === 'essays' || st.big === 'companion') return false;
      if (st.essayIdx !== (target.essayIdx ?? 0)) return false;
      return st.big === 'post' || st.focus[2] === 'post';
    }
    if (target.needsExpand) {
      return st.big === target.paneId;
    }
    return st.big === null && st.focus[st.space] === target.paneId;
  }

  function directionHint(spaceIdx: number, fromId: string, toId: string): string {
    const panes = bridge.spaces[spaceIdx]?.panes || [];
    const a = panes.find((p) => p.id === fromId);
    const b = panes.find((p) => p.id === toId);
    if (!a || !b) return 'H J K L';
    const dx = b.r[0] + b.r[2] / 2 - (a.r[0] + a.r[2] / 2);
    const dy = b.r[1] + b.r[3] / 2 - (a.r[1] + a.r[3] / 2);
    const keys: string[] = [];
    if (Math.abs(dx) > 0.6) keys.push(dx > 0 ? 'L' : 'H');
    if (Math.abs(dy) > 0.6) keys.push(dy > 0 ? 'J' : 'K');
    return keys.join(' / ') || 'H J K L';
  }

  function jumpDirectlyToTarget(target: BugDestination) {
    if (target.paneId === 'post') {
      bridge.selectEssay(target.essayIdx ?? 0);
      bridge.go(2, 'post', false);
    } else {
      bridge.go(target.space, target.paneId, target.needsExpand);
    }
  }

  // ---- Overlay Rendering (pixel-locked to inner pane scroll containers) ----
  function renderOverlays(shouldScroll = false) {
    const inTextOverlay =
      (state.mode === 'hunt' || state.mode === 'search') &&
      state.hunt.active &&
      state.hunt.bug &&
      state.hunt.bug.indexed &&
      !state.hunt.settling;

    if (!inTextOverlay) {
      hideOverlays();
      return;
    }

    const scroller = textIndex.scrollEl;
    if (!scroller || !textIndex.chars.length) {
      hideOverlays();
      return;
    }

    const clip = scroller.getBoundingClientRect();
    dom.layer.style.clipPath = `inset(${Math.max(0, clip.top)}px ${Math.max(0, innerWidth - clip.right)}px ${Math.max(0, innerHeight - clip.bottom)}px ${Math.max(0, clip.left)}px)`;

    // Render search matches inside active container (also live during '/' incsearch!)
    dom.matches.innerHTML = '';
    if (state.searchMatches.length) {
      // During live '/' typing, scroll the next match into view so you see where Enter will jump!
      if (state.mode === 'search' && shouldScroll && state.searchActive >= 0) {
        const preview = state.searchMatches[state.searchActive];
        const pr = preview ? getLiveSpanRect(preview.start, preview.end) : null;
        if (pr && (pr.top < clip.top + 48 || pr.bottom > clip.bottom - 64)) {
          scroller.scrollBy({ top: pr.top - (clip.top + clip.height * 0.42), behavior: 'smooth' });
        }
      }

      const frag = document.createDocumentFragment();
      state.searchMatches.forEach((m, mi) => {
        const r = getLiveSpanRect(m.start, m.end);
        if (!r || r.bottom < clip.top - 4 || r.top > clip.bottom + 4) return;
        const el = document.createElement('div');
        el.className = 'fp-vim-match' + (mi === state.searchActive ? ' active' : '');
        el.style.transform = `translate3d(${r.left - 1}px, ${r.top - 1}px, 0)`;
        el.style.width = Math.max(8, r.width + 2) + 'px';
        el.style.height = r.height + 2 + 'px';
        frag.appendChild(el);
      });
      dom.matches.appendChild(frag);
    }

    // Cursor
    const curRect = getLiveSpanRect(state.cursorIdx, state.cursorIdx);
    if (curRect) {
      if (shouldScroll && state.mode === 'hunt') {
        const padTop = 56;
        const padBot = 72;
        if (curRect.top < clip.top + padTop || curRect.bottom > clip.bottom - padBot) {
          const delta = curRect.top - (clip.top + clip.height * 0.42);
          scroller.scrollBy({ top: delta, behavior: 'smooth' });
        }
      }
      dom.cursor.style.transform = `translate3d(${curRect.left - 1}px, ${curRect.top - 1}px, 0)`;
      dom.cursor.style.width = Math.max(8, curRect.width + 2) + 'px';
      dom.cursor.style.height = curRect.height + 2 + 'px';
      dom.cursor.classList.add('on');
    }

    // Bug
    const bug = state.hunt.bug!;
    const bugRect = getLiveSpanRect(bug.start, bug.end);
    if (bugRect) {
      dom.bugIcon.style.transform = `translate3d(${bugRect.left + bugRect.width / 2 - 10}px, ${bugRect.top - 15}px, 0)`;
      dom.bugIcon.classList.add('on');

      const locked = state.cursorIdx >= bug.start && state.cursorIdx <= bug.end;
      dom.cursor.classList.toggle('locked', locked);
      dom.bugIcon.classList.toggle('locked', locked);
      if (locked && !state.hunt.wasLocked) sfx.lock();
      state.hunt.wasLocked = locked;

      // Off-viewport vertical radar inside long essays / project pages
      if (state.mode === 'hunt') {
        if (bugRect.bottom < clip.top + 10) {
          showGuide(`↑ bug above in <b>${bug.paneLabel}</b> · try <em>k</em>, <em>{</em>, <em>gg</em>, or <em>/</em>`, {
            inPane: true,
          });
        } else if (bugRect.top > clip.bottom - 10) {
          showGuide(`↓ bug further down in <b>${bug.paneLabel}</b> · try <em>j</em>, <em>}</em>, <em>G</em>, or <em>/</em>`, {
            bottom: true,
            inPane: true,
          });
        } else {
          hideGuide();
        }
      }
    }
  }

  // The page leans with the pointer, so keep the cursor and the bug on their words
  let tracking = 0, seenAt = '';
  function track() {
    cancelAnimationFrame(tracking);
    const step = () => {
      if (!state.hunt.active || (state.mode !== 'hunt' && state.mode !== 'search')) return;
      const r = getLiveSpanRect(state.cursorIdx, state.cursorIdx);
      const at = r ? `${r.left.toFixed(1)} ${r.top.toFixed(1)}` : '';
      if (at !== seenAt) { seenAt = at; renderOverlays(false); }
      tracking = requestAnimationFrame(step);
    };
    tracking = requestAnimationFrame(step);
  }

  let scrollRaf = false;
  window.addEventListener(
    'scroll',
    () => {
      if (!scrollRaf && (state.mode === 'hunt' || state.mode === 'search') && state.hunt.active) {
        scrollRaf = true;
        requestAnimationFrame(() => {
          scrollRaf = false;
          renderOverlays(false);
        });
      }
    },
    { capture: true, passive: true }
  );

  window.addEventListener('resize', () => {
    if (state.mode === 'hunt' && state.hunt.active && state.hunt.bug?.indexed) {
      const { root, scrollEl } = getTargetElements(state.hunt.bug);
      if (root) {
        buildScopedIndex(root, scrollEl);
        locateBug(state.hunt.bug);
        state.cursorIdx = Math.min(state.cursorIdx, Math.max(0, textIndex.chars.length - 1));
        renderOverlays(false);
      }
    }
  });

  // ---- Vim Motions (scoped to active pane / project / essay) ----
  function moveLeft(n = 1) {
    state.cursorIdx = Math.max(0, state.cursorIdx - n);
    state.desiredX = null;
  }
  function moveRight(n = 1) {
    state.cursorIdx = Math.min(Math.max(0, textIndex.chars.length - 1), state.cursorIdx + n);
    state.desiredX = null;
  }
  function moveVert(dir: 1 | -1, n = 1) {
    const { chars, lines } = textIndex;
    if (!chars.length || !lines.length) return;
    const cur = chars[state.cursorIdx];
    if (state.desiredX === null) state.desiredX = cur.relX + cur.w / 2;
    const targetLineIdx = Math.max(0, Math.min(lines.length - 1, cur.line + dir * n));
    const line = lines[targetLineIdx];
    let best = line.start;
    let bestDist = Infinity;
    for (let i = line.start; i <= line.end; i++) {
      const mid = chars[i].relX + chars[i].w / 2;
      const d = Math.abs(mid - state.desiredX);
      if (d < bestDist) {
        bestDist = d;
        best = i;
      }
    }
    state.cursorIdx = best;
  }
  function moveLineStart() {
    const { chars, lines } = textIndex;
    if (!chars.length) return;
    state.cursorIdx = lines[chars[state.cursorIdx].line].start;
    state.desiredX = null;
  }
  function moveLineEnd() {
    const { chars, lines } = textIndex;
    if (!chars.length) return;
    state.cursorIdx = lines[chars[state.cursorIdx].line].end;
    state.desiredX = null;
  }
  function moveWordForward(n = 1) {
    const { chars } = textIndex;
    let i = state.cursorIdx;
    const max = chars.length - 1;
    for (let step = 0; step < n && i < max; step++) {
      const startWord = isWordChar(chars[i].ch);
      const blk = chars[i].blockId;
      if (startWord) {
        while (i < max && chars[i].blockId === blk && isWordChar(chars[i].ch)) i++;
      } else if (chars[i].ch !== ' ') {
        while (i < max && chars[i].blockId === blk && !isWordChar(chars[i].ch) && chars[i].ch !== ' ') i++;
      }
      while (i < max && chars[i].ch === ' ') i++;
    }
    state.cursorIdx = Math.min(Math.max(0, max), i);
    state.desiredX = null;
  }
  function moveWordBackward(n = 1) {
    const { chars } = textIndex;
    let i = state.cursorIdx;
    for (let step = 0; step < n && i > 0; step++) {
      i--;
      while (i > 0 && chars[i].ch === ' ') i--;
      const cls = isWordChar(chars[i].ch);
      const blk = chars[i].blockId;
      while (i > 0 && chars[i - 1].blockId === blk && isWordChar(chars[i - 1].ch) === cls && chars[i - 1].ch !== ' ') i--;
    }
    state.cursorIdx = Math.max(0, i);
    state.desiredX = null;
  }
  function moveWordEnd(n = 1) {
    const { chars } = textIndex;
    let i = state.cursorIdx;
    const max = chars.length - 1;
    for (let step = 0; step < n && i < max; step++) {
      i++;
      while (i < max && chars[i].ch === ' ') i++;
      const cls = isWordChar(chars[i].ch);
      const blk = chars[i].blockId;
      while (i < max && chars[i + 1].blockId === blk && isWordChar(chars[i + 1].ch) === cls && chars[i + 1].ch !== ' ') i++;
    }
    state.cursorIdx = Math.min(Math.max(0, max), i);
    state.desiredX = null;
  }
  function moveBlock(dir: 1 | -1, n = 1) {
    const { blocks, chars } = textIndex;
    if (!blocks.length) return;
    for (let step = 0; step < n; step++) {
      if (dir > 0) {
        const next = blocks.find((b) => b > state.cursorIdx);
        state.cursorIdx = next !== undefined ? next : chars.length - 1;
      } else {
        let prev = 0;
        for (const b of blocks) {
          if (b < state.cursorIdx) prev = b;
          else break;
        }
        state.cursorIdx = prev;
      }
    }
    state.desiredX = null;
  }
  function findOnLine(dir: 1 | -1, targetChar: string, n = 1) {
    const { chars, lines } = textIndex;
    if (!chars.length) return false;
    const line = lines[chars[state.cursorIdx].line];
    let i = state.cursorIdx;
    let found = -1;
    for (let step = 0; step < n; step++) {
      let j = i + dir;
      while (j >= line.start && j <= line.end) {
        if (chars[j].ch === targetChar) {
          found = j;
          i = j;
          break;
        }
        j += dir;
      }
    }
    if (found !== -1) {
      state.cursorIdx = found;
      state.desiredX = null;
      sfx.jump();
      return true;
    }
    sfx.err();
    return false;
  }

  // ---- Guided Cross-Page Round Planning ----
  function pickRandom<T>(arr: T[]): T {
    return arr[Math.floor(Math.random() * arr.length)];
  }

  function planNextDestination(usedKeys: Set<string>, slotIndex: number): BugDestination {
    const all = getAllDestinations();
    const essays = all.filter((d) => d.space === 2);
    const projects = all.filter((d) => d.space === 1);
    const otherRooms = all.filter((d) => d.space === 3 || d.space === 4);

    if (state.hunt.hereOnly) {
      return currentLocationDestination();
    }
    if (slotIndex === 0) {
      return currentLocationDestination();
    }

    const pickUnused = (pool: BugDestination[]) => {
      const fresh = pool.filter((d) => !usedKeys.has(d.key));
      return fresh.length ? pickRandom(fresh) : pool.length ? pickRandom(pool) : null;
    };

    // Curated tour across Essays, Project detail pages, and Building/About
    if (slotIndex === 1) {
      const wantEssay = !usedKeys.has(essays[0]?.key || '') && essays.length > 0;
      return (wantEssay ? pickUnused(essays) : pickUnused(projects)) || pickRandom(all);
    }
    if (slotIndex === 2) {
      return pickUnused(projects) || pickUnused(essays) || pickRandom(all);
    }
    if (slotIndex === 3) {
      return pickUnused(otherRooms) || pickUnused(projects) || pickRandom(all);
    }
    if (slotIndex === 4) {
      const pool = [...projects, ...essays];
      return pickUnused(pool) || pickRandom(all);
    }
    return pickUnused(all) || pickRandom(all);
  }

  /** Break something on the target page. Off screen when it can be, so the visitor arrives to find it broken. */
  function plantBug(bug: ActiveBug, seen = false) {
    const { root } = getTargetElements(bug);
    bug.bug = root && plant(root, bug.key, state.hunt.squashed, seen);
    bridge.cube?.()?.remeasure();
  }

  /** The bugs' letters in the current index, or null when the bug is not on screen. */
  function locateBug(bug: ActiveBug) {
    const inside = textIndex.chars.filter((c) => bug.bug?.el.contains(c.node));
    if (!inside.length) return false;
    bug.start = inside[0].index;
    bug.end = inside[inside.length - 1].index;
    return true;
  }

  function activateTargetContainer(bug: ActiveBug) {
    const { root, scrollEl } = getTargetElements(bug);
    if (!root) return;

    buildScopedIndex(root, scrollEl);
    if (!textIndex.chars.length) return;
    if (!locateBug(bug)) {
      // The page redrew that text, or it is hidden at this size: break something that shows.
      bug.bug?.remove();
      plantBug(bug, true);
      buildScopedIndex(root, scrollEl);
      if (!locateBug(bug)) return;
    }

    if (!bug.indexed) {
      // Start at the top of the page
      bug.indexed = true;
      state.cursorIdx = 0;
      state.desiredX = null;
    } else {
      state.cursorIdx = Math.min(state.cursorIdx, textIndex.chars.length - 1);
    }

    state.mode = 'hunt';
    state.hunt.wasLocked = false;
    state.hunt.settling = false;
    setBadge(state.hunt.endless ? 'HUNT ∞' : 'HUNT', 'hunt');
    updateHuntStatus('delete what doesn’t belong');
    renderOverlays(false);
    track();
    sfx.arrive();
  }

  function syncHuntState(roomChanged = false) {
    if (!state.hunt.active || state.hunt.finished || !state.hunt.bug) return;
    if (state.mode === 'cmd' || state.mode === 'search' || state.mode === 'screen') return;

    const bug = state.hunt.bug;
    const st = bridge.getState();
    clearBeacons();

    sfx.near(isAtTarget(bug));
    if (isAtTarget(bug)) {
      hideGuide();
      if (state.settleTimer) {
        clearTimeout(state.settleTimer);
        state.settleTimer = null;
      }
      if (roomChanged || state.mode !== 'hunt' || !bug.indexed) {
        // Text can only be measured once the page has stopped moving
        state.hunt.settling = true;
        hideOverlays();
        setBadge('HUNT', 'hunt');
        const wait = (ms: number) => {
          state.settleTimer = setTimeout(() => {
            state.settleTimer = null;
            if (!state.hunt.active || state.hunt.bug !== bug || !isAtTarget(bug)) return;
            if (bridge.cube?.()?.settled() === false) return wait(60);
            activateTargetContainer(bug);
          }, ms);
        };
        wait(roomChanged && !bridge.cube?.() ? 260 : 40);
      } else {
        renderOverlays(false);
      }
      return;
    }

    // ---- Phase A: DIG (guide user step-by-step to the bug's room / pane / essay) ----
    if (state.settleTimer) {
      clearTimeout(state.settleTimer);
      state.settleTimer = null;
    }
    state.hunt.settling = false;
    state.mode = 'dig';
    state.countBuf = '';
    state.pendingOp = '';
    clearSearch();
    hideOverlays();
    updateShowCmd();
    setBadge('DIG', 'dig');

    const num = state.hunt.endless ? `#${state.hunt.squashed + 1}` : `${state.hunt.squashed + 1}/${state.hunt.total}`;

    // Highlight target workspace button in top bar
    if (st.space !== bug.space) {
      document.querySelector(`.fp-spaces a[data-i="${bug.space}"]`)?.classList.add('vim-beacon-ws');
      const kindLabel = bug.paneId === 'post' ? `post “${bug.paneLabel}”` : bug.paneLabel;
      showGuide(`Bug ${num} in <b>[${bug.space + 1} ${bug.spaceName}]</b> → ${kindLabel} · press <em>${bug.space + 1}</em>`, {
        showJump: true,
      });
      updateHuntStatus(`go to [${bug.space + 1} ${bug.spaceName}] → ${bug.paneLabel}`);
      return;
    }

    // Inside target workspace!
    if (bug.paneId === 'post') {
      const targetEssayIdx = bug.essayIdx ?? 0;
      if (st.essayIdx !== targetEssayIdx) {
        document.querySelector(`[data-essay="${targetEssayIdx}"]`)?.classList.add('vim-beacon-essay');
        if (st.big !== 'essays') {
          const essaysPane = document.getElementById('essays');
          essaysPane?.classList.add('vim-beacon-pane');
          essaysPane?.setAttribute('data-vim-beacon', 'BUG IN POST');
        }
        const hint =
          st.big === 'essays'
            ? 'use <em>J / K</em> and <em>↵</em> to open it'
            : st.focus[2] === 'essays'
              ? 'press <em>↵</em> or click the marked post'
              : 'press <em>L</em> to pick the marked post';
        showGuide(`Bug ${num} inside post <b>“${bug.paneLabel}”</b> · ${hint}`, { showJump: true });
        updateHuntStatus(`open post "${bug.paneLabel}"`);
        return;
      }
      if (st.big && st.big !== 'post') {
        showGuide(`Bug ${num} in <b>“${bug.paneLabel}”</b> · press <em>Esc</em> to close ${st.big}`, { showJump: true });
        updateHuntStatus(`press Esc to return to "${bug.paneLabel}"`);
        return;
      }
      const postPane = document.getElementById('post');
      postPane?.classList.add('vim-beacon-pane');
      postPane?.setAttribute('data-vim-beacon', 'BUG INSIDE · H');
      showGuide(`Bug ${num} in <b>“${bug.paneLabel}”</b> · press <em>H</em> to enter reader`, { showJump: true });
      updateHuntStatus(`press H to focus post reader`);
      return;
    }

    // Wrong expanded pane open in same workspace
    if (st.big && st.big !== bug.paneId) {
      showGuide(`Bug ${num} in <b>${bug.paneLabel}</b> · press <em>Esc</em> to leave ${projectLabel(st.big)}`, {
        showJump: true,
      });
      updateHuntStatus(`press Esc, then open ${bug.paneLabel}`);
      return;
    }

    // Mark target pane with pulsing Scarlet beacon
    const targetPane = document.getElementById(bug.paneId);
    targetPane?.classList.add('vim-beacon-pane');
    targetPane?.setAttribute('data-vim-beacon', bug.needsExpand ? 'BUG INSIDE · ↵' : 'BUG HERE');

    if (st.focus[st.space] !== bug.paneId) {
      const dir = directionHint(st.space, st.focus[st.space], bug.paneId);
      const step = bug.needsExpand ? `move <em>${dir}</em> to <b>${bug.paneLabel}</b>, then <em>↵</em>` : `press <em>${dir}</em> to enter <b>${bug.paneLabel}</b>`;
      showGuide(`Bug ${num} · ${step}`, { showJump: true });
      updateHuntStatus(`focus ${bug.paneLabel}${bug.needsExpand ? ' and press Enter' : ''}`);
    } else if (bug.needsExpand) {
      showGuide(`Bug ${num} inside <b>${bug.paneLabel}</b> · press <em>↵</em> to dig in`, { showJump: true });
      updateHuntStatus(`press Enter to dig inside ${bug.paneLabel}`);
    }
  }

  function spawnNextBug(prevKey?: string) {
    const used = new Set<string>(prevKey ? [prevKey] : []);
    state.hunt.queue.forEach((q) => used.add(q.key));
    const dest =
      state.hunt.queue[state.hunt.squashed] || planNextDestination(used, state.hunt.squashed);

    state.hunt.bug = {
      ...dest,
      start: 0,
      end: 0,
      bug: null,
      indexed: false,
    };
    plantBug(state.hunt.bug);
    state.hunt.wasLocked = false;
    syncHuntState(false);
  }

  function updateHuntStatus(extra = '') {
    const h = state.hunt;
    const best = loadScores().bestKeys;
    const progress = h.endless ? `streak: ${h.squashed}` : `bug ${Math.min(h.squashed + 1, h.total)}/${h.total}`;
    const bestTxt = best && !h.endless && !h.hereOnly ? ` · best: ${best}` : '';
    const loc = h.bug ? ` · ${h.bug.paneLabel}` : '';
    const suffix = extra ? `: ${extra}` : '';
    setStatus(`${progress} | keys: ${h.keys}${bestTxt}${loc}${suffix}`, extra.startsWith('deleted') ? 'ok' : '');
  }

  function spawnSparks(x: number, y: number) {
    const colors = ['var(--pf-scarlet)', 'var(--pf-brass)', 'var(--pf-patina)', 'var(--pf-cobalt)'];
    for (let i = 0; i < 8; i++) {
      const s = document.createElement('span');
      s.className = 'fp-vim-spark';
      const angle = (Math.PI * 2 * i) / 8 + (Math.random() - 0.5) * 0.4;
      const dist = 18 + Math.random() * 24;
      s.style.left = x + 'px';
      s.style.top = y + 'px';
      s.style.background = colors[i % colors.length];
      s.style.setProperty('--dx', Math.cos(angle) * dist + 'px');
      s.style.setProperty('--dy', Math.sin(angle) * dist + 'px');
      document.body.appendChild(s);
      setTimeout(() => s.remove(), 400);
    }
  }

  function loadScores(): { bestKeys?: number; bestTime?: number; rounds?: number } {
    try {
      return JSON.parse(localStorage.getItem(SCORE_KEY) || '{}');
    } catch {
      return {};
    }
  }

  function saveScore(keys: number, sec: number, total: number, hereOnly: boolean) {
    const s = loadScores();
    if (total === 5 && !hereOnly) {
      s.rounds = (s.rounds || 0) + 1;
      if (!s.bestKeys || keys < s.bestKeys) s.bestKeys = keys;
      if (!s.bestTime || sec < s.bestTime) s.bestTime = sec;
      try {
        localStorage.setItem(SCORE_KEY, JSON.stringify(s));
      } catch {}
    }
    return s;
  }

  function startHunt(arg = '') {
    closeDrawer();
    bridge.toggleHud(false);
    bridge.cube?.()?.read();
    healPage();
    const endless = arg === 'endless';
    const hereOnly = arg === 'here';
    const parsed = parseInt(arg, 10);
    const total = !endless && parsed > 0 && parsed <= 25 ? parsed : 5;

    const queue: BugDestination[] = [];
    const used = new Set<string>();
    if (!endless) {
      for (let i = 0; i < total; i++) {
        const dest = hereOnly ? currentLocationDestination() : planNextDestination(used, i);
        queue.push(dest);
        used.add(dest.key);
      }
    }

    state.countBuf = '';
    state.pendingOp = '';
    clearSearch();
    state.hunt = {
      active: true,
      endless,
      hereOnly,
      total,
      squashed: 0,
      keys: 0,
      hjklStreak: 0,
      startTime: performance.now(),
      queue,
      bug: null,
      wasLocked: false,
      finished: false,
      settling: false,
    };

    showFooterVim(true);
    dom.exitBtn.style.display = '';
    dom.soundBtn.style.display = '';
    sfx.start();
    sfx.level(...heat());
    paintSound();
    updateShowCmd();
    spawnNextBug();
    // The first bug is on the page you are already looking at, so start there
    const first = state.hunt.bug as ActiveBug | null;
    if (first && first.space === bridge.getState().space && !isAtTarget(first)) jumpDirectlyToTarget(first);
  }

  /** Take out whatever bug is still in a page. */
  function healPage(show = false) {
    state.hunt.bug?.bug?.remove(show);
    if (show) setTimeout(() => bridge.cube?.()?.remeasure(), 360);
    else bridge.cube?.()?.remeasure();
  }

  function stopHunt(silent = false) {
    if (state.settleTimer) {
      clearTimeout(state.settleTimer);
      state.settleTimer = null;
    }
    healPage(!silent);
    sfx.stop();
    state.hunt.active = false;
    paintSound();
    dom.soundBtn.style.display = 'none';
    state.hunt.bug = null;
    state.hunt.finished = false;
    state.hunt.settling = false;
    state.mode = 'normal';
    state.countBuf = '';
    state.pendingOp = '';
    clearSearch();
    clearBeacons();
    hideOverlays();
    hideGuide();
    updateShowCmd();
    if (silent) {
      showFooterVim(false);
    } else {
      setStatus('Exited Bug Hunt. Press : anytime for commands.', 'hint', 2400);
    }
  }

  function finishHunt() {
    const h = state.hunt;
    h.finished = true;
    h.bug = null;
    clearSearch();
    clearBeacons();
    hideOverlays();
    hideGuide();

    const sec = +((performance.now() - h.startTime) / 1000).toFixed(1);
    const kpb = h.keys / h.total;
    const rank =
      kpb <= 6 ? 'S · Vim Wizard' : kpb <= 10 ? 'A · Line Chef' : kpb <= 16 ? 'B · Prep Cook' : 'C · Arrow Tourist';
    const prevBest = loadScores().bestKeys;
    const saved = saveScore(h.keys, sec, h.total, h.hereOnly);
    const isNewBest = h.total === 5 && !h.hereOnly && (!prevBest || h.keys < prevBest);

    sfx.win();
    setBadge('CLEAR', 'hunt');
    setStatus('');

    setTimeout(() => state.hunt.finished && openDrawer(`Bug Hunt Complete${isNewBest ? ' · NEW RECORD' : ''}`, `
      <div class="fp-vstats-grid">
        <div class="fp-vstat"><small>Keystrokes</small><b>${h.keys}</b></div>
        <div class="fp-vstat"><small>Time</small><b>${sec}s</b></div>
        <div class="fp-vstat"><small>Keys / Bug</small><b>${kpb.toFixed(1)}</b></div>
        <div class="fp-vstat"><small>Rank</small><b class="rank">${rank.split(' ')[0]}</b></div>
      </div>
      <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;color:var(--pf-ash)">
        <span><b style="color:var(--pf-chalk)">${rank}</b>${saved.bestKeys ? ` · 5-bug best: <b style="color:var(--pf-patina)">${saved.bestKeys} keys</b>` : ''}</span>
        <span><kbd>r</kbd> play again &nbsp; <kbd>Esc</kbd> back to site</span>
      </div>
    `), 260);
  }

  /** How much of the band plays: more with every bug, everything for the last one. Endless rounds climb in key. */
  function heat(): [number, number] {
    const { squashed: n, total, endless } = state.hunt;
    if (endless) return [Math.min(4, n), Math.min(6, Math.floor(n / 5))];
    return n >= total - 1 ? [total > 1 ? 4 : 2, total > 2 ? 2 : 0] : [Math.min(3, Math.floor((n * 4) / Math.max(1, total - 1))), 0];
  }

  function squashBug(): boolean {
    const bug = state.hunt.bug;
    if (!bug || !bug.indexed) return false;
    const locked = state.cursorIdx >= bug.start && state.cursorIdx <= bug.end;
    if (!locked) {
      sfx.err();
      setStatus('Move onto the bug first, then press x (or dw / dd)', 'err');
      return false;
    }

    const r = getLiveSpanRect(bug.start, bug.end);
    if (r) spawnSparks(r.left + r.width / 2, r.top + r.height / 2);
    sfx.squash(state.hunt.squashed);

    clearSearch();
    healPage(true);
    const deleted = bug.bug?.text ?? '';
    const prevKey = bug.key;
    state.hunt.squashed++;
    sfx.level(...heat());
    state.hunt.hjklStreak = 0;

    if (!state.hunt.endless && state.hunt.squashed >= state.hunt.total) {
      finishHunt();
    } else {
      spawnNextBug(prevKey);
      updateHuntStatus(`deleted “${deleted}”`);
    }
    return true;
  }

  function updateSearchCounter(query: string) {
    if (state.mode !== 'search' || !query) {
      dom.searchCount.className = 'fp-vim-search-count';
      dom.searchCount.textContent = '';
      return;
    }
    if (state.searchMatches.length) {
      dom.searchCount.className = 'fp-vim-search-count on';
      dom.searchCount.textContent = `${state.searchActive + 1}/${state.searchMatches.length}`;
    } else {
      dom.searchCount.className = 'fp-vim-search-count on none';
      dom.searchCount.textContent = 'no match';
    }
  }

  // ---- Search (/) inside active Hunt container ----
  function runSearch(query: string, jump = false) {
    state.searchQuery = query;
    state.searchMatches = [];
    state.searchActive = -1;
    if (!query || !textIndex.fullText) {
      dom.matches.innerHTML = '';
      updateSearchCounter('');
      renderOverlays(false);
      return;
    }
    const needle = query.toLowerCase();
    const hay = textIndex.fullText.toLowerCase();
    let pos = 0;
    while ((pos = hay.indexOf(needle, pos)) !== -1) {
      state.searchMatches.push({ start: pos, end: pos + needle.length - 1 });
      pos += Math.max(1, needle.length);
    }
    if (state.searchMatches.length) {
      const after = state.searchMatches.findIndex((m) => m.start >= state.cursorIdx);
      state.searchActive = after >= 0 ? after : 0;
      updateSearchCounter(query);
      if (jump) jumpToMatch(state.searchActive);
      else renderOverlays(true); // live incsearch highlight + scroll next match into view!
    } else {
      dom.matches.innerHTML = '';
      updateSearchCounter(query);
      renderOverlays(false);
      if (jump) {
        sfx.err();
        setStatus(`Pattern not found: ${query}`, 'err');
      }
    }
  }

  function jumpToMatch(mi: number) {
    if (!state.searchMatches.length) {
      sfx.err();
      setStatus(`Pattern not found: ${state.searchQuery}`, 'err');
      return;
    }
    state.searchActive = ((mi % state.searchMatches.length) + state.searchMatches.length) % state.searchMatches.length;
    const m = state.searchMatches[state.searchActive];
    state.cursorIdx = m.start;
    state.desiredX = null;
    renderOverlays(true);
    sfx.jump();
    updateHuntStatus(`match ${state.searchActive + 1}/${state.searchMatches.length} (n/N)`);
  }

  // ---- Command / Search Prompt ----
  function openPrompt(kind: 'cmd' | 'search') {
    if (state.statusTimer) {
      clearTimeout(state.statusTimer);
      state.statusTimer = null;
    }
    state.returnMode = state.mode === 'hunt' || state.mode === 'dig' ? state.mode : 'normal';
    state.mode = kind;
    showFooterVim(true);
    dom.exitBtn.style.display = state.hunt.active ? '' : 'none';
    dom.msg.style.display = 'none';
    dom.inputWrap.classList.add('on');
    dom.prefix.textContent = kind === 'cmd' ? ':' : '/';
    dom.prefix.className = 'fp-vim-prefix' + (kind === 'search' ? ' search' : '');
    dom.input.value = '';
    dom.ghost.textContent = '';
    dom.searchCount.className = 'fp-vim-search-count';
    dom.searchCount.textContent = '';
    setBadge(kind === 'cmd' ? 'COMMAND' : 'SEARCH', kind);
    popupIdx = -1;
    if (kind === 'cmd') renderPopup('');
    else hidePopup();
    dom.input.focus();
  }

  function closePrompt(restoreStatus = true) {
    hidePopup();
    dom.inputWrap.classList.remove('on');
    dom.msg.style.display = '';
    dom.ghost.textContent = '';
    dom.searchCount.className = 'fp-vim-search-count';
    dom.searchCount.textContent = '';
    dom.input.blur();
    state.mode = state.returnMode;

    if (state.mode === 'hunt') {
      setBadge(state.hunt.endless ? 'HUNT ∞' : 'HUNT', 'hunt');
      if (restoreStatus) updateHuntStatus();
    } else if (state.mode === 'dig') {
      setBadge('DIG', 'dig');
      if (restoreStatus) syncHuntState(false);
    } else if (restoreStatus) {
      showFooterVim(false);
    }
  }

  function getGhostCompletion(val: string): string {
    if (!val || state.mode !== 'cmd') return '';
    const lower = val.toLowerCase();
    const { items } = getCommandOptions(val);
    const hit = items.find((o) => o.cmd.toLowerCase().startsWith(lower) && o.cmd.toLowerCase() !== lower);
    return hit ? val + hit.cmd.slice(val.length) : '';
  }

  dom.input.addEventListener('input', () => {
    const val = dom.input.value;
    if (state.mode === 'cmd') {
      popupIdx = -1;
      dom.ghost.textContent = getGhostCompletion(val);
      renderPopup(val);
    } else if (state.mode === 'search') {
      runSearch(val, false);
    }
  });

  dom.input.addEventListener('blur', () => {
    if (state.mode === 'cmd' || state.mode === 'search') {
      if (state.mode === 'search') clearSearch();
      closePrompt(true);
      renderOverlays(false);
    }
  });

  dom.input.addEventListener('keydown', (e) => {
    e.stopPropagation();

    if (e.key === 'Escape') {
      e.preventDefault();
      if (state.mode === 'search') clearSearch();
      closePrompt(true);
      renderOverlays(false);
      return;
    }
    if (state.mode === 'cmd' && (e.key === 'Tab' || e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
      e.preventDefault();
      if (popupOptions.length) {
        const dir = e.key === 'ArrowUp' || (e.key === 'Tab' && e.shiftKey) ? -1 : 1;
        if (popupIdx === -1) popupIdx = dir > 0 ? 0 : popupOptions.length - 1;
        else popupIdx = (popupIdx + dir + popupOptions.length) % popupOptions.length;
        const picked = popupOptions[popupIdx];
        dom.input.value = picked.cmd;
        dom.ghost.textContent = '';
        dom.popupList.querySelectorAll('.fp-vim-opt').forEach((el, i) => el.classList.toggle('sel', i === popupIdx));
        dom.popupList.querySelector<HTMLElement>('.fp-vim-opt.sel')?.scrollIntoView({ block: 'nearest' });
        if (picked.stayOpen) {
          popupIdx = -1;
          renderPopup(picked.cmd);
        }
        return;
      }
      if (e.key === 'ArrowUp' && state.cmdHistory.length) {
        state.cmdHistPos = Math.min(state.cmdHistory.length - 1, state.cmdHistPos + 1);
        dom.input.value = state.cmdHistory[state.cmdHistory.length - 1 - state.cmdHistPos];
        dom.ghost.textContent = '';
      } else if (e.key === 'ArrowDown' && state.cmdHistory.length) {
        state.cmdHistPos--;
        dom.input.value = state.cmdHistPos < 0 ? '' : state.cmdHistory[state.cmdHistory.length - 1 - state.cmdHistPos];
        dom.ghost.textContent = '';
      }
      return;
    }
    if (e.key === 'Enter') {
      e.preventDefault();
      const val = dom.input.value.trim();
      if (state.mode === 'search') {
        if (state.returnMode === 'hunt') state.hunt.keys += val.length + 2;
        closePrompt(false);
        if (val) runSearch(val, true);
        else {
          clearSearch();
          renderOverlays(false);
        }
        return;
      }
      // If user selected a stayOpen option like `:e ` via Enter, drill into its targets
      if (popupIdx >= 0 && popupOptions[popupIdx]?.stayOpen) {
        const picked = popupOptions[popupIdx];
        dom.input.value = picked.cmd;
        popupIdx = -1;
        renderPopup(picked.cmd);
        return;
      }
      closePrompt(false);
      if (val) {
        state.cmdHistory.push(val);
        state.cmdHistPos = -1;
        executeCommand(val);
      } else if (!state.hunt.active) {
        showFooterVim(false);
      }
    }
  });

  // ---- Drawers & Screens ----
  function openDrawer(title: string, html: string) {
    dom.drawerTitle.textContent = title;
    dom.drawerBody.innerHTML = html;
    dom.drawer.classList.add('on');
  }
  function closeDrawer() {
    dom.drawer.classList.remove('on');
  }

  function showScreen(html: string) {
    state.returnMode = state.mode === 'hunt' || state.mode === 'dig' ? state.mode : 'normal';
    state.mode = 'screen';
    dom.screen.innerHTML = html;
    dom.screen.classList.add('on');
  }
  function closeScreen() {
    dom.screen.classList.remove('on');
    state.mode = state.returnMode;
    if (state.hunt.active) {
      syncHuntState(false);
    } else {
      setStatus('System rebooted cleanly.', 'ok', 2200);
    }
  }

  // ---- Command Execution ----
  function executeCommand(raw: string) {
    const parts = raw.split(/\s+/);
    const cmd = parts[0].toLowerCase();
    const arg = parts.slice(1).join(' ').toLowerCase();

    // Quick workspace jump :1 .. :5
    if (/^[1-5]$/.test(cmd)) {
      const targetSpace = parseInt(cmd, 10) - 1;
      bridge.go(targetSpace);
      if (!state.hunt.active) setStatus(`Switched to [${cmd} ${bridge.spaces[targetSpace].name}]`, 'ok', 2000);
      return;
    }

    switch (cmd) {
      case 'hunt':
      case 'bug':
      case 'bugs':
      case 'play':
        startHunt(arg);
        break;

      case 'help':
      case 'h':
      case '?':
        if (!state.hunt.active) showFooterVim(false);
        openDrawer(':help · commands & Bug Hunt motions', `
          <div class="fp-vhelp-grid">
            <div>
              <h4>Commands</h4>
              <div class="fp-vhelp-row"><kbd>:hunt [n|endless|here]</kbd><span>Start cross-page Bug Hunt</span></div>
              <div class="fp-vhelp-row"><kbd>:e &lt;workspace|proj|post&gt;</kbd><span>Jump straight to a target</span></div>
              <div class="fp-vhelp-row"><kbd>:ls</kbd><span>List workspaces, projects, posts</span></div>
              <div class="fp-vhelp-row"><kbd>:scores</kbd><span>Local Bug Hunt records</span></div>
              <div class="fp-vhelp-row"><kbd>:sound on|off</kbd><span>Bug Hunt music and effects</span></div>
              <div class="fp-vhelp-row"><kbd>:hud</kbd><span>Show keyboard shortcuts</span></div>
              <div class="fp-vhelp-row"><kbd>:zoom · :music · :replay</kbd><span>The cube, its music and the opening</span></div>
              <div class="fp-vhelp-row"><kbd>:dmesg · :panic · :q!</kbd><span>System Easter eggs</span></div>
              <div class="fp-vhelp-row"><kbd>?</kbd><span>Four more are hidden on the cube</span></div>
            </div>
            <div>
              <h4>Bug Hunt (Dig → Delete)</h4>
              <div class="fp-vhelp-row"><kbd>1–5 · H J K L · ↵</kbd><span>Dig to the marked workspace / pane</span></div>
              <div class="fp-vhelp-row"><kbd>h j k l</kbd><span>Move inside text (or arrows)</span></div>
              <div class="fp-vhelp-row"><kbd>w / b / e</kbd><span>Next / prev / end of word</span></div>
              <div class="fp-vhelp-row"><kbd>0 / $ · gg / G</kbd><span>Line bounds · top / bottom</span></div>
              <div class="fp-vhelp-row"><kbd>{ / }</kbd><span>Prev / next paragraph</span></div>
              <div class="fp-vhelp-row"><kbd>f{c} / F{c} / ; ,</kbd><span>Find char on line</span></div>
              <div class="fp-vhelp-row"><kbd>/word · n / N</kbd><span>Search inside pane / post</span></div>
              <div class="fp-vhelp-row"><kbd>x / dw / dd</kbd><span>Delete the bug under the cursor</span></div>
            </div>
          </div>
        `);
        break;

      case 'e':
      case 'go':
      case 'open': {
        const spaceNames: Record<string, number> = {
          home: 0,
          projects: 1,
          project: 1,
          blog: 2,
          posts: 2,
          writing: 2,
          essays: 2,
          building: 3,
          usage: 3,
          about: 4,
          me: 4,
        };
        if (arg in spaceNames) {
          const si = spaceNames[arg];
          bridge.go(si);
          sfx.jump();
          if (!state.hunt.active) setStatus(`Jumped to [${si + 1} ${bridge.spaces[si].name}]`, 'ok', 2000);
          return;
        }
        const proj = bridge.projectIds.find((p) => p === arg || projectLabel(p).toLowerCase().includes(arg));
        if (arg && proj) {
          bridge.go(1, proj, true);
          sfx.jump();
          if (!state.hunt.active) setStatus(`Opened project: ${projectLabel(proj)}`, 'ok', 2000);
          return;
        }
        const eIdx = bridge.essays.findIndex(
          (e) => e.slug.toLowerCase().includes(arg) || e.title.toLowerCase().includes(arg)
        );
        if (arg && eIdx >= 0) {
          bridge.selectEssay(eIdx);
          bridge.go(2, 'post', false);
          sfx.jump();
          if (!state.hunt.active) setStatus(`Opened post: ${bridge.essays[eIdx].title}`, 'ok', 2200);
          return;
        }
        sfx.err();
        setStatus(`Unknown target "${arg}". Try :ls to see workspaces, projects, and posts.`, 'err', 3000);
        break;
      }

      case 'ls':
      case 'buffers': {
        if (!state.hunt.active) showFooterVim(false);
        const wsHtml = bridge.spaces
          .map(
            (s, i) =>
              `<button class="fp-vbuf-row" data-vjump-ws="${i}"><span><span class="fp-vbuf-tag">${i + 1}</span>${s.name}</span><span class="fp-vbuf-meta">:e ${s.name.toLowerCase()}</span></button>`
          )
          .join('');
        const projHtml = bridge.projectIds
          .map(
            (p) =>
              `<button class="fp-vbuf-row" data-vjump-proj="${p}"><span><span class="fp-vbuf-tag">proj</span>${projectLabel(p)}</span><span class="fp-vbuf-meta">:e ${p}</span></button>`
          )
          .join('');
        const essayHtml = bridge.essays
          .map(
            (e, i) =>
              `<button class="fp-vbuf-row" data-vjump-essay="${i}"><span><span class="fp-vbuf-tag">post</span>${e.title}</span><span class="fp-vbuf-meta">${e.readTime}</span></button>`
          )
          .join('');

        openDrawer(
          ':ls · workspaces, projects & posts',
          `<div class="fp-vbuf-group"><h4>Workspaces</h4>${wsHtml}</div>
           <div class="fp-vbuf-group"><h4>Projects</h4>${projHtml}</div>
           <div class="fp-vbuf-group"><h4>Blog posts</h4>${essayHtml}</div>`
        );

        dom.drawerBody.querySelectorAll<HTMLElement>('[data-vjump-ws]').forEach((b) =>
          b.addEventListener('click', () => {
            closeDrawer();
            bridge.go(Number(b.dataset.vjumpWs));
          })
        );
        dom.drawerBody.querySelectorAll<HTMLElement>('[data-vjump-proj]').forEach((b) =>
          b.addEventListener('click', () => {
            closeDrawer();
            bridge.go(1, b.dataset.vjumpProj!, true);
          })
        );
        dom.drawerBody.querySelectorAll<HTMLElement>('[data-vjump-essay]').forEach((b) =>
          b.addEventListener('click', () => {
            closeDrawer();
            bridge.selectEssay(Number(b.dataset.vjumpEssay));
            bridge.go(2, 'post', false);
          })
        );
        break;
      }

      case 'hud':
        if (!state.hunt.active) showFooterVim(false);
        bridge.toggleHud();
        break;

      case 'sound':
        player.set(arg === 'off' ? false : arg === 'on' ? true : !sfx.on);
        setStatus(`Bug Hunt sound: ${sfx.on ? 'ON' : 'OFF'}`, 'ok', 2000);
        if (sfx.on) sfx.jump();
        break;

      case 'mute':
        player.set(false);
        bridge.cube?.()?.music(false);
        setStatus('Sound and music: OFF', 'ok', 2000);
        break;

      case 'music': {
        const on = bridge.cube?.()?.music(arg === 'on' ? true : arg === 'off' ? false : undefined);
        setStatus(`Music: ${on ? 'ON' : 'OFF'}`, 'ok', 2000);
        break;
      }

      case 'zoom':
        if (!state.hunt.active) showFooterVim(false);
        bridge.cube?.()?.zoom();
        break;

      case 'replay':
        if (!state.hunt.active) showFooterVim(false);
        bridge.cube?.()?.replay();
        break;

      case 'dive':
      case 'surface':
        bridge.cube?.()?.dive().then((under) => under && setStatus(':surface to come back up', 'hint', 3200));
        break;

      case 'rubik':
      case 'scramble':
        if (!state.hunt.active) showFooterVim(false);
        bridge.cube?.()?.puzzle();
        break;

      case 'under':
      case 'machine':
        if (!state.hunt.active) showFooterVim(false);
        bridge.cube?.()?.under();
        break;

      case 'noh':
      case 'clear':
      case 'nohlsearch':
        clearSearch();
        renderOverlays(false);
        setStatus('Search highlights cleared.', 'hint', 1800);
        break;

      case 'scores': {
        if (!state.hunt.active) showFooterVim(false);
        const s = loadScores();
        openDrawer(
          ':scores · Bug Hunt (5-bug cross-page)',
          s.bestKeys
            ? `<div class="fp-vstats-grid">
                 <div class="fp-vstat"><small>Best Keys</small><b class="rank">${s.bestKeys}</b></div>
                 <div class="fp-vstat"><small>Best Time</small><b>${s.bestTime}s</b></div>
                 <div class="fp-vstat"><small>Rounds Cleared</small><b>${s.rounds || 1}</b></div>
                 <div class="fp-vstat"><small>Session Keys</small><b>${state.totalKeysPressed}</b></div>
               </div>`
            : `<div style="color:var(--pf-ash)">No completed 5-bug rounds yet. Type <b style="color:var(--pf-chalk)">:hunt</b> to play.</div>`
        );
        break;
      }

      case 'whoami':
        setStatus('Will Cook · CS @ Georgia Tech (systems & security) · will@hewillcook.com', 'ok', 3500);
        break;

      case 'dmesg':
        if (!state.hunt.active) showFooterVim(false);
        openDrawer(
          ':dmesg · CookOS boot timeline',
          [
            ['0.000000', 'boot', 'hewillcook.com kernel 6.12.21-forge (aarch64 · Atlanta, GA)'],
            ['0.041208', 'edu', 'Mounted Georgia Tech CS (Systems & Architecture, Cybersecurity), May 2028'],
            ['0.118402', 'xv6', 'Implemented ~20 syscalls, copy-on-write fork, lazy alloc, kernel threads'],
            ['0.204911', 'e1000', 'PCI NIC driver online from Intel 8254x manual, 16-slot TX/RX DMA rings'],
            ['0.312004', 'cookos', 'The Counter online: AeroSpace floor plan, Shortcut HUD, VoiceRecorder, cook CLI'],
            ['0.448120', 'apps', 'Loaded Prentis, Pixle, Spread, Stackcraft, usage-dash, apply, CampusFix'],
            ['0.500000', 'ready', 'Run :hunt to hunt bugs across workspaces, project pages, and blog posts.'],
          ]
            .map(
              ([ts, sub, msg]) =>
                `<div class="fp-vdmesg-line"><span class="fp-vdmesg-ts">[  ${ts}]</span> <span class="fp-vdmesg-sub">${sub}:</span> ${msg}</div>`
            )
            .join('')
        );
        break;

      case 'q':
      case 'quit':
        if (state.hunt.active) {
          stopHunt();
        } else {
          sfx.err();
          setStatus('E37: No write since last visit (add ! to override)', 'err', 3000);
        }
        break;

      case 'q!':
      case 'wq':
      case 'wq!':
        if (state.hunt.active) stopHunt(true);
        sfx.tick();
        showScreen(`<pre><span class="dim">will@counter ~ %</span> hewillcook --serve
<span class="ok">✓</span> session saved (${state.totalKeysPressed} keystrokes logged)
<span class="dim">Process exited with code 0.</span>

You actually escaped Vim. Well played.

<span class="blue">[Press any key to reboot hewillcook.com]</span> <span class="fp-vim-blink"></span></pre>`);
        break;

      case 'panic': {
        const st = bridge.getState();
        sfx.err();
        showScreen(`<pre><span class="red">KERNEL PANIC - not syncing: Attempted to kill hewillcook.com!</span>
CPU: 0 PID: 1337 Comm: visitor-browser Tainted: G        W   6.12.21-cookos #1
Workspace: ${st.space + 1} (${bridge.spaces[st.space]?.name})  Pane: ${st.big || st.focus[st.space]}  Keys: ${state.totalKeysPressed}

Call Trace:
 <span class="blue">&lt;TASK&gt;</span>
  hewillcook_cmd_exec+0x42/0x90 [vim_bar]
  e1000_transmit_ring_overflow+0x18/0x60 [xv6_net]
  cookos_counter_balance_grid+0x2a/0x44
  do_syscall_64+0x5c/0x110
 <span class="blue">&lt;/TASK&gt;</span>

<span class="dim">---[ end Kernel panic - not syncing: Someone typed :panic ]---</span>

<span class="ok">[Press any key to reboot]</span> <span class="fp-vim-blink"></span></pre>`);
        break;
      }

      default:
        sfx.err();
        setStatus(`E492: Not an editor command: ${raw} (try :help)`, 'err', 3000);
    }
  }

  // ---- Main Keydown Integration Hook (called first by FloorPlanApp) ----
  function handleKeyDown(e: KeyboardEvent): boolean {
    if (e.metaKey || e.ctrlKey || e.altKey) return false;
    if (e.target === dom.input) return true;
    const tag = (e.target as HTMLElement | null)?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA') return false;

    state.totalKeysPressed++;

    if (state.mode === 'screen') {
      e.preventDefault();
      closeScreen();
      return true;
    }

    if (state.mode === 'cmd' || state.mode === 'search') return true;

    // Drawer handling
    if (dom.drawer.classList.contains('on')) {
      if (e.key === 'Escape' || e.key === 'q') {
        e.preventDefault();
        closeDrawer();
        if (state.hunt.finished) stopHunt();
        return true;
      }
      if (e.key === 'r' && state.hunt.finished) {
        e.preventDefault();
        startHunt(state.hunt.endless ? 'endless' : state.hunt.hereOnly ? 'here' : String(state.hunt.total));
        return true;
      }
      return true;
    }

    // ':' always opens Vim command bar from anywhere (when Shortcut HUD isn't open)
    if (e.key === ':' && !bridge.getState().hudOpen) {
      e.preventDefault();
      openPrompt('cmd');
      return true;
    }

    // Normal mode: completely hands-off so existing FloorPlan nav works 100% identically
    if (!state.hunt.active) {
      return false;
    }

    // Finished hunt state waiting for replay/exit
    if (state.hunt.finished) {
      if (e.key === 'r') {
        e.preventDefault();
        startHunt(state.hunt.endless ? 'endless' : state.hunt.hereOnly ? 'here' : String(state.hunt.total));
        return true;
      }
      if (e.key === 'Escape') {
        e.preventDefault();
        stopHunt();
        return true;
      }
      return false;
    }

    // ---- Phase A (DIG): let FloorPlan handle 1-5, H J K L, Enter, F, Esc(close pane) ----
    if (state.mode === 'dig') {
      if (e.key === 'Escape') {
        const st = bridge.getState();
        // If inside a wrong expanded pane, let FloorPlan close it first; otherwise exit Hunt
        if (st.big) return false;
        e.preventDefault();
        stopHunt();
        return true;
      }
      if (e.key === '1' || e.key === '2' || e.key === '3' || e.key === '4' || e.key === '5' || e.key === 'Enter' || /^[hjkl]$/i.test(e.key) || e.key.startsWith('Arrow')) {
        state.hunt.keys++;
      }
      return false; // pass through to FloorPlanApp!
    }

    // ---- Phase B (HUNT): real Vim motions inside the bug's pane / project / essay ----
    if (state.mode === 'hunt') {
      if (e.key === '/') {
        e.preventDefault();
        openPrompt('search');
        return true;
      }

      if ((e.key === 'n' || e.key === 'N') && state.searchMatches.length) {
        e.preventDefault();
        state.hunt.keys++;
        jumpToMatch(state.searchActive + (e.key === 'n' ? 1 : -1));
        return true;
      }

      if (e.key === 'Escape') {
        e.preventDefault();
        if (state.countBuf || state.pendingOp) {
          state.countBuf = '';
          state.pendingOp = '';
          updateShowCmd();
        } else if (state.searchMatches.length) {
          clearSearch();
          renderOverlays(false);
          updateHuntStatus('cleared search');
        } else {
          stopHunt();
        }
        return true;
      }

      if (state.hunt.settling) {
        e.preventDefault();
        return true;
      }

      // Pending f{c} / F{c}
      if (state.pendingOp === 'f' || state.pendingOp === 'F') {
        if (e.key.length === 1) {
          e.preventDefault();
          const dir = state.pendingOp === 'f' ? 1 : -1;
          const count = parseInt(state.countBuf || '1', 10);
          state.lastFind = { dir, ch: e.key };
          state.hunt.keys++;
          state.hunt.hjklStreak = 0;
          findOnLine(dir, e.key, count);
          state.countBuf = '';
          state.pendingOp = '';
          updateShowCmd();
          updateHuntStatus();
          renderOverlays(true);
        }
        return true;
      }

      // Pending 'g' (gg)
      if (state.pendingOp === 'g') {
        e.preventDefault();
        state.pendingOp = '';
        if (e.key === 'g') {
          const count = parseInt(state.countBuf || '0', 10);
          state.countBuf = '';
          state.hunt.keys++;
          state.hunt.hjklStreak = 0;
          const { lines } = textIndex;
          if (lines.length) {
            state.cursorIdx = count > 0 ? lines[Math.min(lines.length - 1, count - 1)].start : 0;
            state.desiredX = null;
          }
          sfx.jump();
          updateShowCmd();
          updateHuntStatus();
          renderOverlays(true);
        } else {
          state.countBuf = '';
          updateShowCmd();
        }
        return true;
      }

      // Pending 'd' (dd / dw)
      if (state.pendingOp === 'd') {
        e.preventDefault();
        state.pendingOp = '';
        state.countBuf = '';
        updateShowCmd();
        if (e.key === 'd' || e.key === 'w') {
          state.hunt.keys++;
          squashBug();
        }
        return true;
      }

      // Numeric count prefix
      if (/^[1-9]$/.test(e.key) || (e.key === '0' && state.countBuf.length > 0)) {
        e.preventDefault();
        if (state.countBuf.length < 3) state.countBuf += e.key;
        state.hunt.keys++;
        updateShowCmd();
        return true;
      }

      const count = parseInt(state.countBuf || '1', 10);
      let moved = false;
      let isBasicStep = false;

      switch (e.key) {
        case 'h':
        case 'ArrowLeft':
          moveLeft(count);
          moved = true;
          isBasicStep = true;
          break;
        case 'l':
        case 'ArrowRight':
          moveRight(count);
          moved = true;
          isBasicStep = true;
          break;
        case 'j':
        case 'ArrowDown':
          moveVert(1, count);
          moved = true;
          isBasicStep = true;
          break;
        case 'k':
        case 'ArrowUp':
          moveVert(-1, count);
          moved = true;
          isBasicStep = true;
          break;
        case 'w':
          moveWordForward(count);
          moved = true;
          sfx.jump();
          break;
        case 'b':
          moveWordBackward(count);
          moved = true;
          sfx.jump();
          break;
        case 'e':
          moveWordEnd(count);
          moved = true;
          sfx.jump();
          break;
        case '0':
          moveLineStart();
          moved = true;
          sfx.jump();
          break;
        case '$':
          moveLineEnd();
          moved = true;
          sfx.jump();
          break;
        case '{':
          moveBlock(-1, count);
          moved = true;
          sfx.jump();
          break;
        case '}':
          moveBlock(1, count);
          moved = true;
          sfx.jump();
          break;
        case 'G': {
          const { lines, chars } = textIndex;
          if (chars.length) {
            state.cursorIdx = state.countBuf
              ? lines[Math.max(0, Math.min(lines.length - 1, count - 1))].start
              : chars.length - 1;
            state.desiredX = null;
          }
          moved = true;
          sfx.jump();
          break;
        }
        case 'g':
          e.preventDefault();
          state.pendingOp = 'g';
          state.hunt.keys++;
          updateShowCmd();
          return true;
        case 'f':
        case 'F':
          e.preventDefault();
          state.pendingOp = e.key;
          state.hunt.keys++;
          updateShowCmd();
          return true;
        case ';':
        case ',':
          if (state.lastFind) {
            e.preventDefault();
            const dir = e.key === ';' ? state.lastFind.dir : ((state.lastFind.dir * -1) as 1 | -1);
            state.hunt.keys++;
            findOnLine(dir, state.lastFind.ch, count);
            state.countBuf = '';
            updateShowCmd();
            updateHuntStatus();
            renderOverlays(true);
          }
          return true;
        case 'd':
          e.preventDefault();
          state.pendingOp = 'd';
          state.hunt.keys++;
          updateShowCmd();
          return true;
        case 'x':
        case 'Enter':
        case ' ':
          e.preventDefault();
          state.countBuf = '';
          state.hunt.keys++;
          updateShowCmd();
          squashBug();
          return true;
        default:
          if (e.key.length === 1) {
            e.preventDefault();
            return true;
          }
          return false;
      }

      if (moved) {
        e.preventDefault();
        state.countBuf = '';
        state.hunt.keys++;
        if (isBasicStep) {
          state.hunt.hjklStreak++;
          sfx.tick();
        } else {
          state.hunt.hjklStreak = 0;
        }
        updateShowCmd();
        const tip = state.hunt.hjklStreak >= 10 ? 'tip: try w/b, }, G, or /word' : '';
        updateHuntStatus(tip);
        renderOverlays(true);
        return true;
      }
    }

    return false;
  }

  // ---- FloorPlan Change Listener ----
  function onFloorPlanChange() {
    const st = bridge.getState();
    const roomChanged = st.space !== state.lastSpace;
    state.lastSpace = st.space;
    if (state.hunt.active && !state.hunt.finished) {
      if (roomChanged) sfx.turn();
      syncHuntState(roomChanged);
    }
  }

  // ---- Click handlers on Vim UI controls ----
  dom.guideGo.addEventListener('click', (e) => {
    e.currentTarget && (e.currentTarget as HTMLButtonElement).blur();
    if (state.hunt.active && state.hunt.bug) {
      jumpDirectlyToTarget(state.hunt.bug);
    }
  });
  dom.soundBtn.addEventListener('click', () => {
    dom.soundBtn.blur();
    player.set(!sfx.on);
  });
  dom.exitBtn.addEventListener('click', (e) => {
    (e.currentTarget as HTMLButtonElement).blur();
    stopHunt();
  });
  document.getElementById('fp-vim-drawer-close')?.addEventListener('click', () => {
    closeDrawer();
    if (state.hunt.finished) stopHunt();
  });
  dom.screen.addEventListener('click', closeScreen);

  return {
    handleKeyDown,
    onFloorPlanChange,
    openCommandBar: () => openPrompt('cmd'),
    startHunt,
    /** A hunt is on, so the keys decide which pane you are in, not the mouse. */
    playing: () => state.hunt.active && !state.hunt.finished,
  };
}
