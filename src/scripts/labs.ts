// The small working demos on project pages: packet ring, galleries, sliders and the rest.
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
      <text class="read" x="235" y="222" fill="#4f8dff"></text>
      <text class="read" x="235" y="254" fill="#e84438"></text></svg>`;
    const slots = [...mount.querySelectorAll('.slot')];
    const [headHand, tailHand] = [...mount.querySelectorAll<SVGGElement>('.hand')];
    const [headText, tailText] = [...mount.querySelectorAll<SVGTextElement>('.read')];
    const frames = ['an ARP request, 42 bytes', 'a ping, 98 bytes', 'a full frame, 1,514 bytes'];
    let head = 13;
    let tail = 13;
    let sent = 0;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const tell = (t: string) => { if (say) say.textContent = t; };
    function draw() {
      headHand.style.transform = `rotate(${head * 22.5}deg)`;
      tailHand.style.transform = `rotate(${tail * 22.5}deg)`;
      headText.textContent = 'Head ' + (head % N);
      tailText.textContent = 'Tail ' + (tail % N);
    }
    function send() {
      if (tail - head === N - 1) return tell('The ring is full. The driver waits for the card to catch up.');
      slots[tail % N].classList.add('queued');
      tell(`The driver put ${frames[sent++ % 3]} in slot ${tail % N} and moved the tail.`);
      tail++;
      draw();
      timer ??= setTimeout(transmit, 1400);
    }
    function transmit() {
      const s = slots[head % N];
      s.classList.replace('queued', 'sending');
      setTimeout(() => {
        s.classList.remove('sending');
        tell(`The card sent slot ${head % N} and moved the head.`);
        head++;
        draw();
        timer = head < tail ? setTimeout(transmit, 680) : null;
      }, 360);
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

  // ---- Interactive Lab: CookOS Hotkey & CLI Explorer ----
  const COOK_MAP: Record<string, { cmd: string; desc: string; detail: string }> = {
    ws: {
      cmd: 'Caps + 1..9',
      desc: 'Go to a workspace.',
      detail: '1 Development, 2 Web, 3 Terminal, 4 Knowledge, 5 School, 6 Communication, 7 Research, 8 Media, 9 Misc',
    },
    hjkl: {
      cmd: 'Caps + H J K L',
      desc: 'Move between windows. Add Shift to move the window itself.',
      detail: 'H left, J down, K up, L right',
    },
    hud: {
      cmd: 'Caps + /',
      desc: 'Show a keyboard with the available shortcuts lit up.',
      detail: 'Hold Option or Control to see those shortcuts instead',
    },
    setup: {
      cmd: '$ cook setup',
      desc: 'Link my settings on a new machine. Running it twice is safe.',
      detail: 'cook setup --check shows what is out of sync without changing anything',
    },
    status: {
      cmd: '$ cook status',
      desc: 'Check on this machine and the others on my network.',
      detail: 'Uptime, load, disk, memory, other machines and tmux sessions',
    },
    pub: {
      cmd: '$ cook publish',
      desc: 'Build this site from my notes and put it online.',
      detail: 'From Obsidian, through Astro, to Cloudflare',
    },
  };
  // ---- Interactive Lab: a job for the Grill ----
  const grill = $('grill-lab');
  if (grill) {
    const steps = [...grill.querySelectorAll('li')], count = grill.querySelector<HTMLElement>('[data-count]')!, screen = grill.querySelector<HTMLElement>('.fp-grill-screen')!, run = grill.querySelector<HTMLButtonElement>('[data-run]')!;
    const FRAMES = 412, STILLS = 12, wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
    const show = (frame: number) => { const i = Math.min(STILLS - 1, Math.floor((frame / FRAMES) * STILLS)); screen.style.backgroundPosition = `${((i % 4) / 3) * 100}% ${(Math.floor(i / 4) / 2) * 100}%`; count.textContent = `${frame} of ${FRAMES} frames`; };
    const at = (n: number) => steps.forEach((s, i) => { s.className = i < n ? 'done' : i === n ? 'doing' : ''; });
    run.addEventListener('click', async () => {
      run.disabled = true; screen.classList.add('off');
      at(0); await wait(650); at(1); await wait(850); at(2);
      screen.classList.remove('off');
      for (let f = 1; f <= FRAMES; f += 6) { show(f); await wait(70); }
      show(FRAMES); at(3); await wait(800); at(4); await wait(600); at(5);
      count.textContent = `${FRAMES} frames`;
      run.disabled = false; run.textContent = 'Send it again';
    });
  }

  $('cook-keys')?.addEventListener('click', (e) => {
    const b = (e.target as Element).closest<HTMLButtonElement>('[data-ck]');
    if (!b) return;
    $('cook-keys').querySelectorAll('button').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
    const info = COOK_MAP[b.dataset.ck!];
    if (!info) return;
    $('cook-cmd').innerHTML = `<i>›</i>${info.cmd}`;
    $('cook-desc').textContent = info.desc;
    $('cook-detail').textContent = info.detail;
  });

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
      const pts = (sd: number, maxH: number) => {
        const list: string[] = [];
        for (let x = 20; x <= W - 20; x += 4) {
          const z = (x - mid) / (sd * 14);
          const y = base - maxH * Math.exp(-0.5 * z * z);
          list.push(`${x},${y.toFixed(1)}`);
        }
        return list.join(' ');
      };
      const popPts = pts(6.2, 40);
      const sePts = pts(se, Math.min(92, 42 + (6 - se) * 11));
      const spreadPx = Math.min(180, se * 14);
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
    slider.addEventListener('input', renderCurve);
    renderCurve();

    $('pr-opts')?.addEventListener('click', (e) => {
      const btn = (e.target as Element).closest<HTMLButtonElement>('.fp-pr-opt');
      if (!btn) return;
      $('pr-opts').querySelectorAll('.fp-pr-opt').forEach((b) => b.classList.remove('right', 'wrong'));
      const times = Number(btn.dataset.times), n = Number(slider.value), from = (12 / Math.sqrt(n)).toFixed(2), to = (12 / Math.sqrt(n * times)).toFixed(2);
      btn.classList.add(times === 4 ? 'right' : 'wrong');
      $('pr-fb').textContent = {
        4: `Right. n sits inside the square root, so four times n halves the standard error: ${from} becomes ${to}.`,
        2: `Not quite. Twice n only divides it by √2: ${from} becomes ${to}.`,
        0.5: `That goes the other way. With half of n the standard error grows: ${from} becomes ${to}.`,
        8: `Too much. Eight times n divides it by √8: ${from} becomes ${to}.`,
      }[times]!;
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
    const paint = (cell: HTMLElement) => {
      cell.style.background = activeColor || '#171c24';
    };
    // A finger holds on to the cell it started on, so ask what is under it, all the way from where it last was
    let from = [0, 0];
    const line = (x: number, y: number) => {
      const steps = Math.max(1, Math.ceil(Math.hypot(x - from[0], y - from[1]) / 6));
      for (let i = 1; i <= steps; i++) {
        const cell = document.elementFromPoint(from[0] + ((x - from[0]) * i) / steps, from[1] + ((y - from[1]) * i) / steps)?.closest<HTMLElement>('.fp-pix-cell');
        if (cell && grid.contains(cell)) paint(cell);
      }
      from = [x, y];
    };
    grid.addEventListener('pointerdown', (e) => { painting = true; from = [e.clientX, e.clientY]; line(e.clientX, e.clientY); });
    grid.addEventListener('pointermove', (e) => { if (painting) line(e.clientX, e.clientY); });
    for (const end of ['pointerup', 'pointercancel']) window.addEventListener(end, () => (painting = false));
    // And with the keyboard: arrows move, Space paints
    let spot = 0;
    const mark = (on: boolean) => cells.forEach((c, i) => c.classList.toggle('here', on && i === spot));
    grid.tabIndex = 0;
    grid.addEventListener('focus', () => mark(grid.matches(':focus-visible')));
    grid.addEventListener('blur', () => mark(false));
    grid.addEventListener('keydown', (e) => {
      const go = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
      if (go) { const x = (spot % 10) + go[0], y = Math.floor(spot / 10) + go[1]; if (x >= 0 && x < 10 && y >= 0 && y < 10) spot = y * 10 + x; mark(true); }
      else if (e.key === ' ' || e.key === 'Enter') paint(cells[spot]);
      else return;
      e.preventDefault(); e.stopPropagation();
    });

    $('pix-swatches')?.addEventListener('click', (e) => {
      const s = (e.target as Element).closest<HTMLButtonElement>('[data-color]');
      if (!s) return;
      activeColor = s.dataset.color || '';
      $('pix-swatches').querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String(b === s)));
    });

    const PRESETS: Record<string, string[]> = {
      mark: [
        '..........',
        '.rr....bb.',
        '.rr...bbb.',
        '.rr..bb...',
        '.rr.bb....',
        '.rrbb.....',
        '.rrr.bb...',
        '.rr...bb..',
        '.rr....bb.',
        '..........',
      ],
      heart: [
        '..........',
        '..rr..rr..',
        '.rrrr.rrr.',
        '.rrrrrrrr.',
        '.rrrrrrrr.',
        '..rrrrrr..',
        '...rrrr...',
        '....rr....',
        '..........',
        '..........',
      ],
      clear: Array(10).fill('..........'),
    };
    const CMAP: Record<string, string> = { r: '#e84438', b: '#4f8dff', c: '#68c7e8', '.': '#171c24' };
    const loadPreset = (name: string) => {
      const rows = PRESETS[name] || PRESETS.clear;
      rows.forEach((row, r) => {
        [...row].forEach((ch, col) => {
          cells[r * 10 + col].style.background = CMAP[ch] || '#171c24';
        });
      });
    };
    document.querySelectorAll<HTMLButtonElement>('[data-pix-preset]').forEach((b) =>
      b.addEventListener('click', () => loadPreset(b.dataset.pixPreset!))
    );
    loadPreset('mark');
  })();

  // ---- Interactive Lab: Spread Headcount Scaler ----
  (() => {
    const yesEl = document.getElementById('spr-yes') as HTMLInputElement | null;
    const maybeEl = document.getElementById('spr-maybe') as HTMLInputElement | null;
    const listEl = document.getElementById('spr-list');
    if (!yesEl || !maybeEl || !listEl) return;
    const ITEMS = [
      { name: 'Burger patties', perGuest: 1.5, pack: 8, unit: '8-ct packs', price: 14 },
      { name: 'Brioche buns', perGuest: 1.5, pack: 8, unit: '8-ct bags', price: 6 },
      { name: 'Kettle chips', perGuest: 0.25, pack: 1, unit: 'family bags', price: 5.5 },
      { name: 'Cold drinks', perGuest: 2.2, pack: 12, unit: '12-packs', price: 9.5 },
    ];
    const update = () => {
      const yes = Number(yesEl.value);
      const maybe = Number(maybeEl.value);
      const plan = Math.max(2, Math.round(yes + maybe * 0.5));
      $('spr-yes-val').textContent = String(yes);
      $('spr-maybe-val').textContent = String(maybe);
      $('spr-plan-num').textContent = `~${plan}`;
      const EXTRAS = 14, money = (n: number) => `$${n % 1 ? n.toFixed(2) : n}`;
      let total = EXTRAS;
      listEl.innerHTML = ITEMS.map((it) => {
        const packs = Math.max(1, Math.ceil((plan * it.perGuest) / it.pack));
        const cost = packs * it.price;
        total += cost;
        return `<div class="fp-spr-row"><b>${it.name}</b><span>${packs} × ${it.unit}</span><small>${money(cost)}</small></div>`;
      }).join('') + `<div class="fp-spr-row"><b>Charcoal, condiments</b><span>1 of each</span><small>${money(EXTRAS)}</small></div>`;
      $('spr-total').textContent = `${money(total)} total`;
      $('spr-split').textContent = `$${(total / plan).toFixed(2)} / guest`;
    };
    yesEl.addEventListener('input', update);
    maybeEl.addEventListener('input', update);
    update();
  })();

  // ---- Interactive Lab: Stackcraft x86 Buffer Overflow Simulator ----
  (() => {
    const input = document.getElementById('sc-input') as HTMLInputElement | null;
    const rowsEl = document.getElementById('sc-rows');
    const statusEl = document.getElementById('sc-status');
    const patchBtn = document.getElementById('sc-patch');
    if (!input || !rowsEl || !statusEl || !patchBtn) return;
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

      statusEl.classList.remove('pwn', 'safe');
      if (patched && raw.length >= 16) {
        statusEl.classList.add('safe');
        statusEl.textContent = `Fixed. strncpy() stopped after 15 bytes, so the return address is still ${eipVal}.`;
      } else if (eipSmashed) {
        statusEl.classList.add('pwn');
        statusEl.textContent = `strcpy() overwrote the return address. The program now jumps to ${eipVal}.`;
      } else if (ebpSmashed) {
        statusEl.classList.add('pwn');
        statusEl.textContent = `Past the end of the buffer. Keep typing to reach the return address (still ${eipVal}).`;
      } else {
        statusEl.textContent = `It fits. The function returns to ${eipVal} as normal.`;
      }
    };
    input.addEventListener('input', render);
    document.querySelectorAll<HTMLButtonElement>('[data-sc-pay]').forEach((b) =>
      b.addEventListener('click', () => {
        input.value = b.dataset.scPay!;
        render();
      })
    );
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
    let cow = `<text x="20" y="20">Parent</text><text class="cap-lbl" x="226" y="20">Memory</text><text x="510" y="20">Child</text>`;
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
      $('cow-say').textContent = `Child wrote to page ${i}: kernel copied 1 page. ${6 - n ? `${6 - n} still shared.` : 'None shared now.'}`;
      $('cow-btn').textContent = n === 6 ? 'Fork again' : 'Write to a page in the child';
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
      $('cow-say').textContent = 'All six pages are shared. Nothing has been copied.';
      $('cow-btn').textContent = 'Write to a page in the child';
    });
  })();
}
