// The small working demos on project pages: packet ring, galleries, sliders and the rest.
import { PROMPTS, judge, shape } from './judge';
const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;

// ---- Multi-Screenshot Galleries ----
export function switchGallery(gallery: HTMLElement, idx: number) {
  const thumbs = [...gallery.querySelectorAll<HTMLButtonElement>('.fp-gal-thumb')];
  if (!thumbs.length) return;
  const safe = ((idx % thumbs.length) + thumbs.length) % thumbs.length;
  const active = thumbs[safe];
  thumbs.forEach((t, i) => t.setAttribute('aria-pressed', String(i === safe)));
  const main = gallery.querySelector<HTMLImageElement>('[data-gal-main]');
  const cap = gallery.querySelector<HTMLElement>('[data-gal-cap]');
  const count = gallery.querySelector<HTMLElement>('[data-gal-count]');
  if (main && active.dataset.src) { main.src = active.dataset.src; main.alt = active.dataset.alt || active.dataset.title || ''; }
  if (cap) cap.innerHTML = `<b>${active.dataset.title || ''}</b>`;
  if (count) count.textContent = `${safe + 1} / ${thumbs.length}`;
  gallery.dataset.galIdx = String(safe);
}

export function startLabs() {
  // ---- Init e1000 Packet Rings ----
  document.querySelectorAll<HTMLElement>('[data-ring]').forEach((mount) => {
    const N = 16;
    const C = 235;
    const step = (2 * Math.PI) / N;
    const start = -Math.PI / 2 - step / 2;
    const box = mount.closest('[data-ring-box]') ?? mount;
    const btn = box.querySelector<HTMLButtonElement>('[data-send]');
    const keyword = box.querySelector<HTMLButtonElement>('[data-volatile]');
    const say = box.querySelector<HTMLElement>('[data-say]');
    const pt = (r: number, a: number) => [C + r * Math.cos(a), C + r * Math.sin(a)].map((v) => v.toFixed(1)).join(' ');
    let g = '';
    for (let i = 0; i < N; i++) {
      const a = start + i * step + 0.018;
      const b = start + (i + 1) * step - 0.018;
      const [x, y] = pt(168, (a + b) / 2).split(' ');
      g += `<path class="slot" d="M${pt(136, a)}A136 136 0 0 1 ${pt(136, b)}L${pt(200, b)}A200 200 0 0 0 ${pt(200, a)}z"/><text class="num" x="${x}" y="${y}">${i}</text>`;
    }
    mount.innerHTML = `<svg class="fp-ring-svg" viewBox="0 0 470 470" role="img" aria-label="Ring of 16 slots">${g}
      <g class="hand"><path d="M235 107l-9 15h18z" fill="#4f8dff"/></g>
      <g class="hand"><path d="M235 24l-9-15h18z" fill="#e84438"/></g>
      <g class="hand ghost"><path d="M235 107l-9 15h18z" fill="none" stroke="#9db8ff" stroke-width="1.6" stroke-dasharray="3 2.4"/></g>
      <text class="read" x="235" y="222" fill="#4f8dff"></text>
      <text class="read" x="235" y="254" fill="#e84438"></text></svg>`;
    const slots = [...mount.querySelectorAll('.slot')];
    const [headHand, tailHand, ghost] = [...mount.querySelectorAll<SVGGElement>('.hand')];
    const [headText, tailText] = [...mount.querySelectorAll<SVGTextElement>('.read')];
    const frames = ['an ARP request, 42 bytes', 'a ping, 98 bytes', 'a full frame, 1,514 bytes'];
    let head = 13;
    let tail = 13;
    let sent = 0;
    let timer: ReturnType<typeof setTimeout> | null = null;
    // Without `volatile`, the driver goes on using the head it read last
    let stale: number | null = null, stuck = false;
    const tell = (t: string) => { if (say) say.textContent = t; };
    function draw() {
      headHand.style.transform = `rotate(${head * 22.5}deg)`;
      tailHand.style.transform = `rotate(${tail * 22.5}deg)`;
      ghost.style.opacity = stale === null ? '0' : '1';
      if (stale !== null) ghost.style.transform = `rotate(${stale * 22.5}deg)`;
      headText.textContent = 'Head ' + (head % N);
      tailText.textContent = 'Tail ' + (tail % N);
    }
    const lied = () => tell(`The driver still thinks the head is at ${stale! % N}, so it says the ring is full and sends nothing. The card emptied every slot long ago.`);
    function send() {
      stuck = false;
      for (let i = stale === null ? 1 : 5; i--; ) {
        if (tail - (stale ?? head) === N - 1) {
          if (stale === null) return tell('The ring is full. The driver waits for the card to catch up.');
          stuck = true;
          if (head === tail) lied(); else tell('The driver says the ring is full and stops. Watch the card.');
          break;
        }
        slots[tail % N].classList.add('queued');
        tell(`The driver put ${frames[sent++ % 3]} in slot ${tail % N} and moved the tail.`);
        tail++;
      }
      draw();
      if (head < tail) timer ??= setTimeout(transmit, stale === null ? 1400 : 500);
    }
    keyword?.addEventListener('click', () => {
      const out = stale === null;
      stale = out ? head : null; stuck = false;
      keyword.setAttribute('aria-pressed', String(out));
      keyword.innerHTML = `${out ? 'Put back' : 'Take out'} <code>volatile</code>`;
      btn!.textContent = out ? 'Send five packets' : 'Send a packet';
      draw();
      tell(out ? 'Now the driver reads the head once and never looks again. The dashed mark is where it thinks the head is. Keep sending.' : `The driver looks at the real head again.${tail - head < 5 ? ' There was room all along.' : ''}`);
    });
    function transmit() {
      const s = slots[head % N];
      s.classList.replace('queued', 'sending');
      setTimeout(() => {
        s.classList.remove('sending');
        if (!stuck) tell(`The card sent slot ${head % N} and moved the head.`);
        head++;
        draw();
        timer = head < tail ? setTimeout(transmit, stale === null ? 680 : 110) : null;
        if (stuck && !timer) lied();
      }, stale === null ? 360 : 180);
    }
    btn?.addEventListener('click', send);
    for (let i = 0; i < 4; i++) slots[tail++ % N].classList.add('queued');
    draw();
  });

  document.querySelectorAll<HTMLElement>('[data-gallery]').forEach((gal) => {
    gal.dataset.galIdx = '0';
    gal.addEventListener('click', (e) => {
      const btn = (e.target as Element).closest<HTMLButtonElement>('.fp-gal-thumb');
      if (!btn) return;
      const thumbs = [...gal.querySelectorAll<HTMLButtonElement>('.fp-gal-thumb')];
      switchGallery(gal, thumbs.indexOf(btn));
    });
  });

  // ---- A picture, as large as the window ----
  if (document.documentElement.classList.contains('flat')) document.querySelectorAll<HTMLElement>('.fp-gallery').forEach((gal) => {
    const img = gal.querySelector<HTMLImageElement>('.fp-gal-stage > img'), bar = gal.querySelector('.fp-gal-bar');
    if (!img || !bar) return;
    const button = document.createElement('button'), box = document.createElement('dialog'), big = document.createElement('img'), shut = document.createElement('button');
    button.type = shut.type = 'button';
    button.className = 'fp-gal-large'; button.textContent = 'Full size';
    shut.className = 'btn'; shut.textContent = 'Close';
    box.className = 'large'; box.append(big, shut); gal.append(box);
    const show = () => { big.src = img.src; big.alt = img.alt; box.setAttribute('aria-label', img.alt); box.showModal(); box.scrollLeft = (box.scrollWidth - box.clientWidth) / 2; }; // on a phone it is wider than the window: start in the middle, not at an empty edge
    button.addEventListener('click', show); img.addEventListener('click', show);
    box.addEventListener('click', (e) => { if (e.target !== big) box.close(); });
    bar.append(button);
  });

  // ---- Interactive Lab: orders for the kitchen ----
  const orders = $('orders-lab');
  if (orders) {
    type Order = { text: string; to: string; yes: string; no?: Record<string, string> };
    const ORDERS: Order[] = [
      { text: 'Render 412 frames of a kitchen blowing up', to: 'grill', yes: 'The Grill has the graphics card. This order was real: it’s the film on this site.', no: { counter: 'On a laptop without a fan? Please don’t.', oven: 'The Oven has no graphics card. It would take forever.' } },
      { text: 'Go over every page of this site while I sleep', to: 'oven', yes: 'Agents work there by themselves all night. This one was real too.', no: { counter: 'Then the lid has to stay open all night.', grill: 'Nothing to render here, and the Grill may be off.' } },
      { text: 'Homework that needs Docker', to: 'stove', yes: 'The Stove is for work I do with my own hands, like classes and labs.', no: { oven: 'Agents have the run of the Oven, so homework never goes there.', counter: 'It would fit, and fill the rest of a small disk.' } },
      { text: 'Put away last semester', to: 'pantry', yes: 'Finished work goes in the Pantry, and every night a copy goes to a second drive.', no: { counter: 'That’s how the laptop filled up in the first place.' } },
      { text: 'Answer an email', to: 'counter', yes: 'Anything personal stays at the Counter.', no: { oven: 'No email there. If an agent is ever tricked, there should be nothing personal for it to find.' } },
    ];
    const NO: Record<string, string> = {
      counter: 'It could, but the point is to keep the Counter light.',
      oven: 'The Oven is for coding agents and their projects.',
      stove: 'The Stove is for classes and labs.',
      pantry: 'The Pantry keeps things. It doesn’t cook.',
      grill: 'Nothing here needs a graphics card, and the Grill may be off.',
    };
    const ticket = orders.querySelector<HTMLElement>('[data-order]')!, say = orders.querySelector<HTMLElement>('[data-say]')!, count = orders.querySelector<HTMLElement>('[data-count]')!, next = orders.querySelector<HTMLButtonElement>('[data-next]')!, stations = [...orders.querySelectorAll<HTMLButtonElement>('[data-station]')];
    let at = 0, first = 0, tried = false, open = true;
    const show = () => {
      open = true; tried = false; next.hidden = true;
      ticket.textContent = ORDERS[at].text; count.textContent = `Order ${at + 1} of ${ORDERS.length}`; say.textContent = 'Which station takes it?';
      stations.forEach((s) => { s.classList.remove('yes', 'no'); });
    };
    stations.forEach((s) => s.addEventListener('click', () => {
      if (!open) return;
      const order = ORDERS[at], id = s.dataset.station!;
      if (id !== order.to) { tried = true; s.classList.add('no'); say.textContent = order.no?.[id] ?? NO[id]; return; }
      open = false; if (!tried) first++;
      s.classList.add('yes');
      const last = at === ORDERS.length - 1;
      say.textContent = order.yes + (last ? ` That’s all five, ${first === 5 ? 'every one right the first time. You could run this place.' : `${first} right the first time.`}` : '');
      next.textContent = last ? 'Start over' : 'Next order'; next.hidden = false;
    }));
    next.addEventListener('click', () => { at = (at + 1) % ORDERS.length; if (!at) first = 0; show(); stations[0].focus({ preventScroll: true }); });
  }

  // ---- Interactive Lab: a job for the Grill ----
  const grill = $('grill-lab');
  if (grill) {
    const steps = [...grill.querySelectorAll('li')], count = grill.querySelector<HTMLElement>('[data-count]')!, screen = grill.querySelector<HTMLElement>('.fp-grill-screen')!, run = grill.querySelector<HTMLButtonElement>('[data-run]')!, second = grill.querySelector<HTMLButtonElement>('[data-second]')!, answer = grill.querySelector<HTMLElement>('[data-say]')!;
    let refused = 0;
    second.addEventListener('click', () => { answer.textContent = refused++ ? 'Still no. With --wait it would stand in line and start by itself.' : 'Refused. The first job holds the Grill until its frames are back, so this one can’t cut in.'; });
    const status = grill.querySelector<HTMLElement>('[data-status]')!, calm = matchMedia('(prefers-reduced-motion: reduce)');
    const FRAMES = 412, STILLS = 12, wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
    const show = (frame: number) => { const i = Math.min(STILLS - 1, Math.floor((frame / FRAMES) * STILLS)); screen.style.backgroundPosition = `${((i % 4) / 3) * 100}% ${(Math.floor(i / 4) / 2) * 100}%`; count.textContent = `${frame} of ${FRAMES} frames`; };
    const at = (n: number) => {
      steps.forEach((s, i) => { s.className = i < n ? 'done' : i === n ? 'doing' : ''; });
      status.textContent = steps[n]?.firstChild?.textContent?.trim() ?? 'Done. The frames are back, and the Grill is free.';
    };
    run.addEventListener('click', async () => {
      if (run.getAttribute('aria-disabled') === 'true') return;
      run.setAttribute('aria-disabled', 'true'); second.hidden = false; refused = 0; answer.textContent = 'The Grill is yours. Try to send another job while it’s busy.'; screen.classList.add('off');
      at(0); await wait(650); at(1); await wait(850); at(2);
      screen.classList.remove('off');
      if (calm.matches) await wait(1500);
      else for (let f = 1; f <= FRAMES; f += 6) { show(f); await wait(70); }
      show(FRAMES); at(3); await wait(800); at(4); await wait(600); at(5);
      count.textContent = `${FRAMES} frames`;
      if (document.activeElement === second) run.focus({ preventScroll: true });
      second.hidden = true; answer.textContent = 'Done, and the Grill is free for the next one.';
      run.setAttribute('aria-disabled', 'false'); run.textContent = 'Send it again';
    });
  }

  // ---- Interactive Lab: Prentis Standard Error Workbench ----
  (() => {
    const slider = document.getElementById('pr-slider') as HTMLInputElement | null;
    const svg = document.getElementById('pr-curve');
    if (!slider || !svg) return;
    const renderCurve = () => {
      const n = Number(slider.value);
      const se = 12 / Math.sqrt(n);
      $('pr-n-val').textContent = `n = ${n}`;
      $('pr-n-eq').textContent = String(n);
      $('pr-se-val').textContent = se.toFixed(2);

      // Draw reference population bell (wide, faint) + sample mean bell (narrow, cyan)
      const W = 420;
      const H = 152;
      const mid = W / 2;
      const base = 114;
      const PX = 9; // of the drawing, for one unit
      const pts = (sd: number, maxH: number) => {
        const list: string[] = [];
        for (let x = 20; x <= W - 20; x += 4) {
          const z = (x - mid) / (sd * PX);
          const y = base - maxH * Math.exp(-0.5 * z * z);
          list.push(`${x},${y.toFixed(1)}`);
        }
        return list.join(' ');
      };
      const popPts = pts(12, 34);
      const sePts = pts(se, Math.min(92, 42 + (6 - se) * 11));
      const spreadPx = se * PX;
      svg.innerHTML = `
        <line x1="20" y1="${base}" x2="${W - 20}" y2="${base}" stroke="#2d343e" stroke-width="1"/>
        <line x1="${mid}" y1="16" x2="${mid}" y2="${base}" stroke="#2d343e" stroke-dasharray="3 4"/>
        <polyline points="${popPts}" fill="none" stroke="#8d97a6" stroke-opacity=".35" stroke-width="1.5"/>
        <polygon points="20,${base} ${sePts} ${W - 20},${base}" fill="#68c7e8" fill-opacity=".14"/>
        <polyline points="${sePts}" fill="none" stroke="#68c7e8" stroke-width="2.5"/>
        <line x1="${(mid - spreadPx).toFixed(1)}" y1="${base + 12}" x2="${(mid + spreadPx).toFixed(1)}" y2="${base + 12}" stroke="#e84438" stroke-width="2"/>
        <circle cx="${(mid - spreadPx).toFixed(1)}" cy="${base + 12}" r="3" fill="#e84438"/>
        <circle cx="${(mid + spreadPx).toFixed(1)}" cy="${base + 12}" r="3" fill="#e84438"/>
        <text x="${mid}" y="146" fill="#9bb4ce" font-family="JetBrains Mono, monospace" font-size="14" text-anchor="middle">±1 SE = ±${se.toFixed(2)}</text>
      `;
    };
    renderCurve();

    const HINTS = ['Look at where n sits in the formula.', 'SE is σ / √n. To cut it in half, √n has to double.', 'Call the new sample size N. Then √N = 2√n. Square both sides.'];
    const log = $('pr-log'), hintBtn = $('pr-hint');
    const ask = $('pr-fb').textContent;
    let hints = 0, tries = 0, done = false, chosen = 0;
    const note = () => {
      if (!tries) return;
      log.hidden = false;
      log.textContent = `Prentis writes down: ${done ? 'solved' : 'not solved yet'}, ${tries} ${tries === 1 ? 'try' : 'tries'}, ${hints ? `${hints} ${hints === 1 ? 'hint' : 'hints'}` : 'no hints'}.`;
    };
    const reply = () => {
      const n = Number(slider.value), from = (12 / Math.sqrt(n)).toFixed(2), to = (12 / Math.sqrt(n * chosen)).toFixed(2);
      $('pr-fb').textContent = {
        4: `Right. n sits inside the square root, so four times n halves the standard error: ${from} becomes ${to}.`,
        2: `Not quite. Twice n only divides it by √2: ${from} becomes ${to}.`,
        0.5: `That goes the other way. With half of n the standard error grows: ${from} becomes ${to}.`,
        8: `Too much. Eight times n divides it by √8: ${from} becomes ${to}.`,
      }[chosen]!;
    };
    slider.addEventListener('input', () => { renderCurve(); if (chosen) reply(); });
    const answers = [...$('pr-opts').querySelectorAll<HTMLButtonElement>('.fp-pr-opt')];
    hintBtn.addEventListener('click', () => {
      if (done) {
        hints = tries = chosen = 0; done = false; log.hidden = true; hintBtn.textContent = 'Hint'; $('pr-fb').textContent = ask;
        answers.forEach((b) => { b.classList.remove('right', 'wrong'); b.disabled = false; });
        return;
      }
      $('pr-fb').textContent = HINTS[hints++]; chosen = 0; note();
      if (hints === HINTS.length) { hintBtn.hidden = true; $('pr-opts').querySelector<HTMLElement>('.fp-pr-opt')!.focus({ preventScroll: true }); }
      else hintBtn.textContent = 'Another hint';
    });
    $('pr-opts')?.addEventListener('click', (e) => {
      const btn = (e.target as Element).closest<HTMLButtonElement>('.fp-pr-opt');
      if (!btn || done) return;
      $('pr-opts').querySelectorAll('.fp-pr-opt').forEach((b) => b.classList.remove('right', 'wrong'));
      chosen = Number(btn.dataset.times); tries++; done = chosen === 4;
      btn.classList.add(done ? 'right' : 'wrong');
      if (done) { answers.forEach((b) => (b.disabled = b !== btn)); hintBtn.hidden = false; hintBtn.textContent = 'Start over'; }
      reply(); note();
    });
  })();

  // ---- Interactive Lab: Pixle Mini 10x10 Canvas ----
  (() => {
    const grid = document.getElementById('pix-grid');
    if (!grid) return;
    let activeColor = '#e84438';
    let painting = false;
    const cells: HTMLElement[] = [];
    for (let i = 0; i < 100; i++) {
      const c = document.createElement('div');
      c.className = 'fp-pix-cell';
      grid.appendChild(c);
      cells.push(c);
    }
    const paint = (cell: HTMLElement) => { cell.style.background = activeColor || '#171c24'; cell.dataset.on = activeColor; };
    // A finger holds on to the cell it started on, so ask what is under it, all the way from where it last was
    let from = [0, 0], finger = -1;
    const line = (x: number, y: number) => {
      const steps = Math.max(1, Math.ceil(Math.hypot(x - from[0], y - from[1]) / 6));
      for (let i = 1; i <= steps; i++) {
        const cell = document.elementFromPoint(from[0] + ((x - from[0]) * i) / steps, from[1] + ((y - from[1]) * i) / steps)?.closest<HTMLElement>('.fp-pix-cell');
        if (cell && grid.contains(cell)) paint(cell);
      }
      from = [x, y];
    };
    grid.addEventListener('pointerdown', (e) => { if (e.button || painting) return; painting = true; finger = e.pointerId; grid.setPointerCapture(e.pointerId); from = [e.clientX, e.clientY]; line(e.clientX, e.clientY); });
    grid.addEventListener('pointermove', (e) => { if (painting && e.pointerId === finger) line(e.clientX, e.clientY); });
    for (const end of ['pointerup', 'pointercancel', 'lostpointercapture']) grid.addEventListener(end, (e) => { if ((e as PointerEvent).pointerId === finger) painting = false; });
    // And with the keyboard: arrows move, Space paints
    let spot = 0;
    const where = $('pix-where'), named = (color = '') => $('pix-swatches').querySelector(`[data-color="${color}"]`)!.getAttribute('aria-label')!.replace('Eraser', 'Empty');
    const tell = () => { where.textContent = `Row ${Math.floor(spot / 10) + 1}, column ${(spot % 10) + 1}. ${named(cells[spot].dataset.on)}.`; };
    const mark = (on: boolean) => cells.forEach((c, i) => c.classList.toggle('here', on && i === spot));
    grid.tabIndex = 0;
    grid.addEventListener('focus', () => { mark(grid.matches(':focus-visible')); tell(); });
    grid.addEventListener('blur', () => mark(false));
    grid.addEventListener('keydown', (e) => {
      const go = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
      if (go) { const x = (spot % 10) + go[0], y = Math.floor(spot / 10) + go[1]; if (x >= 0 && x < 10 && y >= 0 && y < 10) spot = y * 10 + x; mark(true); tell(); }
      else if (e.key === ' ' || e.key === 'Enter') { paint(cells[spot]); tell(); }
      else return;
      e.preventDefault(); e.stopPropagation();
    });

    $('pix-swatches')?.addEventListener('click', (e) => {
      const s = (e.target as Element).closest<HTMLButtonElement>('[data-color]');
      if (!s) return;
      activeColor = s.dataset.color || '';
      $('pix-swatches').querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String(b === s)));
    });

    const say = $('pix-say'), clear = () => cells.forEach((c) => { c.style.background = '#171c24'; c.dataset.on = ''; });
    let prompt = PROMPTS[0];
    clear();
    // Half of a heart is there to begin with
    shape(prompt).forEach((on, i) => { if (on && i % 10 < 5) paint(cells[i]); });
    say.textContent = 'The left half is done. The rest is yours.';
    $('pix-clear').addEventListener('click', () => { clear(); say.textContent = 'A clean canvas.'; });
    $('pix-next').addEventListener('click', () => {
      prompt = PROMPTS[(PROMPTS.indexOf(prompt) + 1) % PROMPTS.length];
      $('pix-prompt').textContent = prompt; clear(); say.textContent = `Now paint ${prompt}. Don’t tell the judge.`;
    });
    $('pix-judge').addEventListener('click', () => {
      const on = cells.map((c) => Boolean(c.dataset.on)), colors = new Set(cells.map((c) => c.dataset.on).filter(Boolean)).size;
      if (on.filter(Boolean).length < 8) return void (say.textContent = '“I need a bit more to go on.”');
      const { guess, right, sure, score } = judge(on, colors, prompt);
      const said = sure > 0.8 ? `“That’s ${guess}.”` : sure > 0.6 ? `“I think that’s ${guess}.”` : sure > 0.45 ? `“Is it ${guess}?”` : '“I have no idea what this is.”';
      say.textContent = `${said} ${right ? 'It is.' : `It was meant to be ${prompt}.`} ${score.toLocaleString('en-US')} out of 1,000.${right && colors < 3 ? ' More colors would score higher.' : ''}`;
    });
  })();

  // ---- Interactive Lab: Spread Headcount Scaler ----
  (() => {
    const yesEl = document.getElementById('spr-yes') as HTMLInputElement | null;
    const maybeEl = document.getElementById('spr-maybe') as HTMLInputElement | null;
    const listEl = document.getElementById('spr-list');
    if (!yesEl || !maybeEl || !listEl) return;
    const ITEMS = [
      { name: 'Burger patties', perGuest: 1.5, pack: 8, unit: '8-ct packs', price: 14, say: ['pack', 'patties'] },
      { name: 'Brioche buns', perGuest: 1.5, pack: 8, unit: '8-ct bags', price: 6, say: ['bag', 'buns'] },
      { name: 'Kettle chips', perGuest: 0.25, pack: 1, unit: 'family bags', price: 5.5, say: ['bag', 'chips'] },
      { name: 'Cold drinks', perGuest: 2.2, pack: 12, unit: '12-packs', price: 9.5, say: ['case', 'drinks'] },
    ];
    let packsNow: number[] = [];
    /** What to buy changed since the last time this was called */
    const update = () => {
      const before = packsNow, changes: string[] = [];
      packsNow = [];
      const yes = Number(yesEl.value);
      const maybe = Number(maybeEl.value);
      const plan = Math.max(2, Math.round(yes + maybe * 0.5));
      $('spr-yes-val').textContent = String(yes);
      $('spr-maybe-val').textContent = String(maybe);
      $('spr-plan-num').textContent = String(plan);
      const EXTRAS = 14, money = (n: number) => `$${n % 1 ? n.toFixed(2) : n}`;
      let total = EXTRAS;
      listEl.innerHTML = ITEMS.map((it, i) => {
        const packs = Math.max(1, Math.ceil((plan * it.perGuest) / it.pack));
        const cost = packs * it.price;
        total += cost; packsNow.push(packs);
        const moved = before.length > 0 && packs !== before[i];
        if (moved) changes.push(`${packs} ${it.say[0]}${packs === 1 ? '' : 's'} of ${it.say[1]}`);
        return `<div class="fp-spr-row${moved ? ' moved' : ''}"><b>${it.name}</b><span>${packs} × ${it.unit}</span><small>${money(cost)}</small></div>`;
      }).join('') + `<div class="fp-spr-row"><b>Charcoal, condiments</b><span>1 of each</span><small>${money(EXTRAS)}</small></div>`;
      $('spr-total').textContent = `${money(total)} total`;
      $('spr-split').textContent = `$${(total / plan).toFixed(2)} / guest`;
      return changes;
    };
    // [message, yes, maybe]: how each one moves the two numbers
    const CHAT: [string, number, number][] = [
      ['“can I bring my roommate”', 1, 0],
      ['“sorry, can’t make it anymore”', -1, 0],
      ['“I know I said no but I’m outside”', 1, 0],
      ['“what should I bring”', 0, 0],
      ['“the whole team wants to come, is that ok”', 6, 0],
    ];
    let read = 0;
    const list = new Intl.ListFormat('en');
    $('spr-text').addEventListener('click', () => {
      // A message only comes if the numbers have room for it. After the last one it starts over
      const fits = (el: HTMLInputElement, by: number) => Number(el.value) + by >= Number(el.min) && Number(el.value) + by <= Number(el.max);
      const skip = () => { while (read < CHAT.length && !(fits(yesEl, CHAT[read][1]) && fits(maybeEl, CHAT[read][2]))) read++; };
      if (read === CHAT.length) {
        read = 0; yesEl.value = yesEl.defaultValue; maybeEl.value = maybeEl.defaultValue; update();
        $('spr-say').textContent = calm; $('spr-text').textContent = 'Check the group chat';
        return;
      }
      skip();
      const [text, yes, maybe] = CHAT[read++];
      yesEl.value = String(Number(yesEl.value) + yes); maybeEl.value = String(Number(maybeEl.value) + maybe);
      const changes = update();
      $('spr-say').textContent = `${text} ${changes.length ? `Now you ${yes + maybe / 2 < 0 ? 'only ' : ''}need ${list.format(changes)}.` : yes || maybe ? 'You already have enough of everything.' : 'Ice. The answer is always ice.'}`;
      skip();
      $('spr-text').textContent = read === CHAT.length ? 'Start over' : 'Check it again';
    });
    const calm = $('spr-say').textContent;
    for (const el of [yesEl, maybeEl]) el.addEventListener('input', () => { update(); read = 0; $('spr-say').textContent = calm; $('spr-text').textContent = 'Check the group chat'; });
    update();
  })();

  // ---- Interactive Lab: Stackcraft x86 Buffer Overflow Simulator ----
  (() => {
    const input = document.getElementById('sc-input') as HTMLInputElement | null;
    const rowsEl = document.getElementById('sc-rows');
    const statusEl = document.getElementById('sc-status');
    const patchBtn = document.getElementById('sc-patch');
    if (!input || !rowsEl || !statusEl || !patchBtn) return;
    const tip = $('sc-tip'), hintBtn = $('sc-hint');
    let patched = false;
    const BASE = [
      0x00, 0x00, 0x00, 0x00,
      0x00, 0x00, 0x00, 0x00,
      0x00, 0x00, 0x00, 0x00,
      0x00, 0x00, 0x00, 0x00,
      0x70, 0xf1, 0xff, 0xbf, // saved EBP
      0x80, 0x90, 0x04, 0x08, // saved EIP (0x08049080)
    ];
    const META = [
      { addr: 'bffff100', owner: 'name[0..3]' },
      { addr: 'bffff104', owner: 'name[4..7]' },
      { addr: 'bffff108', owner: 'name[8..11]' },
      { addr: 'bffff10c', owner: 'name[12..15]' },
      { addr: 'bffff110', owner: 'saved EBP' },
      { addr: 'bffff114', owner: 'saved EIP' },
    ];
    const render = () => {
      const raw = input.value;
      const bytes = [...BASE];
      const written = new Set<number>();
      const limit = patched ? Math.min(raw.length, 15) : Math.min(raw.length, 24);
      for (let i = 0; i < limit; i++) {
        bytes[i] = raw.charCodeAt(i) & 0xff;
        written.add(i);
      }
      if (limit < 24) {
        bytes[limit] = 0x00;
        written.add(limit);
      }
      const eipVal =
        '0x' +
        [bytes[23], bytes[22], bytes[21], bytes[20]]
          .map((b) => b.toString(16).padStart(2, '0'))
          .join('');
      const eipSmashed = [20, 21, 22, 23].some((i) => written.has(i));
      const ebpSmashed = [16, 17, 18, 19].some((i) => written.has(i));

      rowsEl.innerHTML = META.map((m, r) => {
        const cells = [0, 1, 2, 3]
          .map((c) => {
            const idx = r * 4 + c;
            const hex = bytes[idx].toString(16).padStart(2, '0');
            const cls = !written.has(idx)
              ? ''
              : idx >= 20
                ? 'smash'
                : idx >= 16
                  ? 'ebp'
                  : 'ok';
            return `<div class="fp-sc-cell ${cls}">${hex}</div>`;
          })
          .join('');
        const hot = (r === 5 && eipSmashed) || (r === 4 && ebpSmashed);
        return `<div class="fp-sc-row"><span class="fp-sc-addr">${m.addr}</span>${cells}<span class="fp-sc-owner${hot ? ' hot' : ''}">${m.owner}</span></div>`;
      }).join('');

      statusEl.classList.remove('pwn', 'safe', 'won');
      patchBtn.textContent = patched ? 'Remove the check' : 'Add a length check';
      // The red button is whatever comes next: finding the way in, then closing it
      const open = eipVal === '0x44434241';
      hintBtn.classList.toggle('quiet', open || patched); patchBtn.classList.toggle('quiet', !open);
      if (patched && raw.length >= 16) {
        statusEl.classList.add('safe');
        statusEl.textContent = `Fixed. The copy stops after 15 bytes and a zero, so the return address is still ${eipVal} and the vault stays shut.`;
      } else if (eipVal === '0x44434241') {
        statusEl.classList.add('won');
        statusEl.textContent = 'vault() is open. Twenty bytes to get there, then its address, lowest byte first. Now fix the code.';
        tip.hidden = true;
      } else if (eipSmashed) {
        statusEl.classList.add('pwn');
        statusEl.textContent = `You’re in the return address. The program now jumps to ${eipVal}, and crashes.`;
      } else if (ebpSmashed) {
        statusEl.classList.add('pwn');
        statusEl.textContent = `Past the end of the buffer, and nobody stopped you. The return address is still ${eipVal}.`;
      } else {
        statusEl.textContent = `It fits. The function returns to ${eipVal} as normal.`;
      }
    };
    input.addEventListener('input', render);
    const HINTS = [
      'The 16 bytes of name come first, then the saved EBP, then the saved EIP. EIP is where the program goes next. Type until you reach it.',
      'EIP has to become 0x44434241. x86 stores the lowest byte first, so 41 goes in before 42. The letter A is 41, B is 42, and so on.',
      'So it’s 20 letters of anything, then ABCD.',
    ];
    let hints = 0;
    hintBtn.addEventListener('click', () => {
      if (hints === HINTS.length) { input.value = 'AAAAAAAAAAAAAAAAAAAAABCD'; return render(); }
      tip.hidden = false; tip.textContent = HINTS[hints++];
      hintBtn.textContent = hints === HINTS.length ? 'Do it for me' : 'Another hint';
    });
    $('sc-reset').addEventListener('click', () => { input.value = 'HELLO'; hints = 0; patched = false; patchBtn.setAttribute('aria-pressed', 'false'); hintBtn.textContent = 'Hint'; tip.hidden = true; render(); });
    patchBtn.addEventListener('click', () => {
      patched = !patched;
      patchBtn.setAttribute('aria-pressed', String(patched));
      render();
    });
    render();
  })();

  // ---- Copy-on-Write interactive SVG ----
  (() => {
    if (!$('cow')) return;
    let cow = `<text x="20" y="20">Parent</text><text class="cap-lbl" x="226" y="20">Shared by</text><text x="510" y="20">Child</text>`;
    for (let i = 0; i < 6; i++) {
      const y = 32 + i * 54;
      const m = y + 21;
      cow += `<g class="row"><path class="wire" d="M130 ${m}H226"/><path class="wire shared" d="M510 ${m}H306"/><path class="wire own" d="M510 ${m}H416"/>
        <g class="still"><rect x="20" y="${y}" width="110" height="42" rx="3"/><text x="36" y="${m + 5}">Page ${i}</text></g>
        <g class="new"><rect x="336" y="${y}" width="80" height="42" rx="3"/><text x="376" y="${m + 5}" text-anchor="middle" style="fill:#fff">1</text></g>
        <rect class="frame" x="226" y="${y}" width="80" height="42" rx="3"/><text class="count" x="266" y="${m + 5}" text-anchor="middle">2</text>
        <g class="page" tabindex="0" role="button" aria-label="Write to page ${i} in the child"><rect x="510" y="${y}" width="110" height="42" rx="3"/><text x="526" y="${m + 5}">Page ${i}</text></g></g>`;
    }
    $('cow').innerHTML = cow;
    const rowsC = [...document.querySelectorAll('.fp-cow .row')];
    function writeCow(i: number) {
      const r = rowsC[i];
      if (r.classList.contains('wrote')) return;
      r.classList.add('wrote');
      const cnt = r.querySelector('.count');
      if (cnt) cnt.textContent = '1';
      const n = rowsC.filter((x) => x.classList.contains('wrote')).length;
      $('cow-say').textContent = n === 6 ? 'All six are copied now. In a shell it rarely gets this far: the child starts another program and throws these pages away.' : `The child wrote to page ${i}, so the kernel copied ${n === 1 ? 'that one page' : 'that one too'}. ${n === 1 ? 'A plain fork would have copied all six.' : `${6 - n} still shared.`}`;
      $('cow-btn').textContent = n === 6 ? 'Fork again' : 'Write to a page';
    }
    rowsC.forEach((r, i) => {
      const page = r.querySelector('.page');
      page?.addEventListener('click', () => writeCow(i));
      page?.addEventListener('keydown', (e) => {
        const ke = e as KeyboardEvent;
        if (ke.key === 'Enter' || ke.key === ' ') {
          ke.preventDefault();
          writeCow(i);
        }
      });
    });
    $('cow-btn').addEventListener('click', () => {
      const next = [2, 4, 0, 5, 1, 3].find((i) => !rowsC[i].classList.contains('wrote'));
      if (next !== undefined) return writeCow(next);
      rowsC.forEach((r) => {
        r.classList.remove('wrote');
        const cnt = r.querySelector('.count');
        if (cnt) cnt.textContent = '2';
      });
      $('cow-say').textContent = 'Six pages, two processes, and nothing copied yet.';
      $('cow-btn').textContent = 'Write to a page';
    });
  })();

  // ---- Which of these job posts talks to the agent? ----
  const trap = $('trap-lab');
  trap?.addEventListener('click', (e) => {
    const post = (e.target as Element).closest<HTMLButtonElement>('[data-trap]');
    if (!post) return;
    const found = post.dataset.trap === 'yes';
    trap.querySelectorAll('[data-trap]').forEach((p) => p.classList.remove('yes', 'no'));
    post.classList.add(found ? 'yes' : 'no');
    trap.querySelector('[data-say]')!.textContent = found
      ? 'That’s the one. Its second sentence isn’t for you, it’s an order to whatever is reading. apply treats a post as something to rank, so an order in it is only more text.'
      : 'Nothing odd in that one. Read them the way a machine would.';
  });

  // ---- A repair, from report to fixed ----
  const fix = $('fix-lab');
  if (fix) {
    let role = 'student', step = 0;
    const as = (who: string) => { role = who; fix.querySelectorAll<HTMLElement>('[data-role]').forEach((x) => x.setAttribute('aria-pressed', String(x.dataset.role === who))); };
    const say = (t: string) => { fix.querySelector('[data-say]')!.textContent = t; }, history = fix.querySelector('[data-history]')!;
    const note = (t: string) => { const li = document.createElement('li'); li.textContent = t; history.append(li); };
    const show = () => { fix.dataset.step = String(step); fix.querySelector('[data-state]')!.textContent = ['Not reported', 'Reported', 'Assigned', 'Fixed'][step];
      for (const b of fix.querySelectorAll<HTMLElement>('[data-do]')) b.classList.toggle('quiet', b.dataset.do !== ['report', 'assign', 'resolve', 'report'][step]);
      fix.querySelector('[data-do="report"]')!.textContent = step === 3 ? 'Start over' : 'Report it';
    };
    show();
    fix.addEventListener('click', (e) => {
      const b = (e.target as Element).closest<HTMLElement>('[data-role], [data-do]');
      if (!b) return;
      if (b.dataset.role) {
        as(b.dataset.role);
        return say(role === 'staff' ? (step ? 'It’s in your list now.' : 'Nothing in your list yet.') : 'Back to class.');
      }
      if (b.dataset.do === 'report') {
        if (step === 3) { step = 0; as('student'); history.replaceChildren(); say('It’s dark again. Somebody should report that.'); return show(); }
        if (role !== 'student') return say('A student has to notice it first.');
        if (step) return say('Somebody already did. The history shows how far it is.');
        step = 1; note('Reported by a student'); say('It’s on the list. Now it’s up to the staff.');
      } else if (role === 'student') say('Only staff can do that. Good try.');
      else if (!step) say('Nobody has reported it yet.');
      else if (step === 3) say('It’s fixed already. Go home.');
      else if (b.dataset.do === 'assign') { if (step === 2) return say('It has somebody already.'); step = 2; note('Assigned by staff'); say('Someone is on the way with a ladder.'); }
      else if (step === 1) say('Someone has to be assigned to it first.');
      else { step = 3; note('Marked as fixed by staff'); say('Let there be light. The history stays, so anyone can look up what happened.'); }
      show();
    });
  }

  // ---- A check-in that runs out ----
  const ruf = $('ruf-lab');
  if (ruf) {
    const LASTS = 6000, WARNS = 2600, MINUTE = 50; // twenty minutes in a second
    const enter = ruf.querySelector<HTMLButtonElement>('[data-in]')!, renew = ruf.querySelector<HTMLButtonElement>('[data-renew]')!, say = (t: string) => { ruf.querySelector('[data-say]')!.textContent = t; };
    let since = 0, until = 0, warned = false, clock = 0;
    const show = () => {
      ruf.classList.toggle('in', since > 0);
      ruf.querySelector('[data-count]')!.textContent = since ? '1 person' : '0 people';
      enter.textContent = since ? 'Check out' : 'Check in'; renew.disabled = !since;
    };
    const leave = (why: string) => { clearInterval(clock); since = 0; if (document.activeElement === renew) enter.focus({ preventScroll: true }); show(); say(why); };
    const tick = () => {
      const now = performance.now(), left = until - now, minutes = Math.floor((now - since) / MINUTE), h = Math.floor(minutes / 60);
      ruf.querySelector('[data-time]')!.textContent = `studying for ${h ? `${h} h ` : ''}${minutes % 60} min`;
      ruf.querySelector<HTMLElement>('[data-left]')!.style.transform = `scaleX(${Math.max(0, left / LASTS)})`;
      if (left < WARNS && !warned) { warned = true; say('Your browser asks if you’re still there. You’re about to be checked out.'); }
      if (left <= 0) leave('Time ran out, so you’re checked out. Nobody has to wonder whether you’re really there.');
    };
    enter.addEventListener('click', () => {
      if (since) return leave('You remembered. Not everyone does.');
      since = performance.now(); until = since + LASTS; warned = false;
      show(); say('Now everyone can see you’re here.'); tick(); clock = window.setInterval(tick, 100);
    });
    renew.addEventListener('click', () => { until = performance.now() + LASTS; warned = false; say('Good for another round.'); });
  }
}
