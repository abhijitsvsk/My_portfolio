import { addInterestControls } from './interests.js';
import { sketch } from './sketches.js';
import { drawRaceCar, drawRacingDriver } from './elements-art.js';

const STORAGE_KEY = 'crt-studio-layout-v2';
const LEGACY_STORAGE_KEY = 'crt-studio-layout-v1';
const BOX_IDS = ['proj-project-alpha', 'proj-project-beta', 'proj-project-gamma', 'contact', 'portrait'];
const BOX_LABELS = {
  'proj-project-alpha': 'Card 01 · Super Send',
  'proj-project-beta': 'Card 02 · RecoverAI',
  'proj-project-gamma': 'Card 03 · Commandment',
  contact: 'Contact Box',
  portrait: 'Portrait Plate',
};

const LIBRARY = [
  { id: 'car', label: 'F1 Car', kind: 'car', defaultW: 196, defaultH: 70, aspect: 124 / 44, defaultX: 60, defaultY: 420 },
  { id: 'globe', label: 'Kerala Globe', kind: 'sketch', defaultW: 150, defaultH: 182, aspect: 240 / 292, defaultX: 68, defaultY: 1680 },
  { id: 'mobius', label: 'Möbius Strip', kind: 'sketch', defaultW: 210, defaultH: 114, aspect: 288 / 156, defaultX: 48, defaultY: 360 },
  { id: 'knot', label: 'Wireframe Knot', kind: 'sketch', defaultW: 150, defaultH: 182, aspect: 240 / 292, defaultX: 70, defaultY: 220 },
  { id: 'kerala', label: 'Kerala Scene', kind: 'sketch', defaultW: 150, defaultH: 182, aspect: 240 / 292, defaultX: 68, defaultY: 680 },
  { id: 'radar', label: 'Radar Sweep', kind: 'sketch', defaultW: 150, defaultH: 182, aspect: 240 / 292, defaultX: 68, defaultY: 1180 },
  { id: 'policy', label: 'AI Check', kind: 'sketch', defaultW: 164, defaultH: 200, aspect: 240 / 292, defaultX: 64, defaultY: 960 },
];

const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));

const boxLimits = { minW:130, maxW:1200, minH:70, maxH:900 };

function defaultState() {
  return {
    editMode: false,
    charPinned: true,
    charX: 88.38,   // user-chosen bottom-right corner %
    charY: 78.3,
    selectedBox: 'proj-project-alpha',
    boxes: {},      // { [id]: { w?: px, h?: px } }
    items: [],      // [{ id, xPct, yPx, w, h, fixed }]
  };
}

function loadState() {
  const base = defaultState();
  try {
    const fresh = localStorage.getItem(STORAGE_KEY);
    const raw = JSON.parse(fresh || localStorage.getItem(LEGACY_STORAGE_KEY));
    if (!raw || typeof raw !== 'object') return base;
    // Positions persist. Dragging must be enabled explicitly on each visit.
    if (typeof raw.charPinned === 'boolean') base.charPinned = raw.charPinned;
    if (typeof raw.charX === 'number' && Number.isFinite(raw.charX)) base.charX = clamp(raw.charX, 0, 96);
    if (typeof raw.charY === 'number' && Number.isFinite(raw.charY)) base.charY = clamp(raw.charY, 0, 92);
    if (typeof raw.selectedBox === 'string' && BOX_IDS.includes(raw.selectedBox)) base.selectedBox = raw.selectedBox;

    if (raw.boxes && typeof raw.boxes === 'object') {
      for (const bid of BOX_IDS) {
        const b = raw.boxes[bid];
        if (!b || typeof b !== 'object') continue;
        const clean = {};
        if (typeof b.w === 'number' && Number.isFinite(b.w)) clean.w = Math.round(clamp(b.w, boxLimits.minW, boxLimits.maxW));
        if (typeof b.h === 'number' && Number.isFinite(b.h)) clean.h = Math.round(clamp(b.h, boxLimits.minH, boxLimits.maxH));
        if (Object.keys(clean).length) base.boxes[bid] = clean;
      }
    }

    if (Array.isArray(raw.items)) {
      const seen = new Set();
      for (const it of raw.items) {
        const meta = LIBRARY.find((l) => l.id === it?.id);
        if (!meta || seen.has(meta.id)) continue;
        seen.add(meta.id);
        base.items.push({
          id: meta.id,
          xPct: typeof it.xPct === 'number' && Number.isFinite(it.xPct) ? clamp(it.xPct, 0, 92) : meta.defaultX,
          yPx: typeof it.yPx === 'number' && Number.isFinite(it.yPx) ? clamp(it.yPx, 0, 6000) : meta.defaultY,
          w: typeof it.w === 'number' && Number.isFinite(it.w) ? Math.round(clamp(it.w, 64, 540)) : meta.defaultW,
          h: typeof it.h === 'number' && Number.isFinite(it.h) ? Math.round(clamp(it.h, 36, 540)) : meta.defaultH,
          fixed: Boolean(it.fixed),
        });
      }
    }
  } catch {}
  return base;
}

function getColors() {
  const s = getComputedStyle(document.documentElement);
  const bg = s.getPropertyValue('--crt-bg').trim() || '#06110a';
  const dim = s.getPropertyValue('--crt-dim').trim() || '#58c478';
  const bright = s.getPropertyValue('--crt-bright').trim() || '#7cffa0';
  const accent = s.getPropertyValue('--crt-accent').trim() || '#c2ffd2';
  return [bg, `color-mix(in srgb, ${bright} 27%, ${bg})`, dim, bright, accent];
}

export function createElementsStudio({ onActivateRacer, isRacerActive, onCharMove, onChanged }) {
  const state = loadState();
  if (![...document.head.querySelectorAll('link[rel="stylesheet"]')].some((l) => /\/elements-studio\.css(?:[?#]|$)/.test(l.href))) {
    const css = document.createElement('link');
    css.rel = 'stylesheet';
    css.href = new URL('./elements-studio.css', import.meta.url);
    document.head.append(css);
  }

  const stage = document.getElementById('app-stage');
  const clip = document.getElementById('crt-clip');
  const content = document.getElementById('crt-content');
  const viewport = document.getElementById('crt-viewport');
  const tabs = document.querySelector('.tune-tabs');
  const body = document.getElementById('tune-body');
  const editBanner = document.getElementById('edit-banner');
  const editDoneBtn = document.getElementById('edit-done-btn');

  let widgetDisposers = [];
  let boxListeners = new AbortController();
  let paletteObs = null;
  let lastThumbPal = '';
  let studioAllowMotion = true;

  function isStudioActive() {
    return Boolean(document.getElementById('hero-plate'))
      && stage.dataset.screenMode !== 'curved'
      && stage.dataset.checkpoint !== 'cp1'
      && stage.dataset.cp2Plain !== 'true';
  }

  function save() {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); } catch {}
    onChanged?.();
  }

  // --- Build dedicated Elements tab inside TUNE ---
  const tabBtn = document.createElement('button');
  tabBtn.type = 'button';
  tabBtn.className = 'tune-tab';
  tabBtn.setAttribute('role', 'tab');
  tabBtn.setAttribute('aria-selected', 'false');
  tabBtn.dataset.tab = 'elements';
  tabBtn.textContent = 'Elements';
  const openingTab = tabs.querySelector('[data-tab="opening"]');
  if (openingTab) openingTab.after(tabBtn);
  else tabs.prepend(tabBtn);

  const panel = document.createElement('section');
  panel.className = 'tune-panel elements-panel';
  panel.dataset.panel = 'elements';
  panel.hidden = true;
  panel.innerHTML = `
    <div class="tune-group">
      <div class="el-head-row">
        <span class="tune-label" style="margin:0;">Visual Layout Editor</span>
        <button type="button" class="el-mode-btn" id="el-edit-toggle" aria-pressed="false">Edit: OFF</button>
      </div>
      <p class="tune-note" style="margin-top:6px;">
        Turn Edit on to drag the racer or use corner grips <strong>⌟</strong> to resize cards, Contact, the portrait and added elements. Editing ends on reload. The racer moves aside for content.
      </p>
      <label class="tune-check" style="margin-top:8px;">
        <input type="checkbox" id="el-char-pin" />
        <span>Keep character pinned where I dragged it</span>
      </label>
    </div>

    <div class="tune-group">
      <span class="tune-label">Element Shelf (Click to Show / Hide)</span>
      <div class="el-shelf" id="el-shelf">
        <button type="button" class="el-card" data-el-racer="1">
          <canvas width="64" height="64" aria-hidden="true"></canvas>
          <span>Racer (no car)</span>
        </button>
        ${LIBRARY.map((l) => `
          <button type="button" class="el-card" data-el-id="${l.id}">
            <canvas width="${l.kind === 'car' ? 124 : 160}" height="${l.kind === 'car' ? 44 : 96}" aria-hidden="true"></canvas>
            <span>${l.label}</span>
          </button>
        `).join('')}
      </div>
    </div>

    <div class="tune-group">
      <span class="tune-label">Resize Selected Box</span>
      <select id="el-box-pick" class="el-select" aria-label="Choose box to resize">
        ${BOX_IDS.map((id) => `<option value="${id}">${BOX_LABELS[id]}</option>`).join('')}
      </select>
      <div class="tune-slider" style="margin-top:8px;">
        <label for="el-box-w">Width <span id="el-val-box-w">Auto</span></label>
        <input id="el-box-w" type="range" min="${boxLimits.minW}" max="${boxLimits.maxW}" step="1" value="760" />
      </div>
      <div class="tune-slider">
        <label for="el-box-h">Min Height <span id="el-val-box-h">Auto</span></label>
        <input id="el-box-h" type="range" min="${boxLimits.minH}" max="${boxLimits.maxH}" step="1" value="160" />
      </div>
      <div class="el-pair">
        <button type="button" class="tune-action-btn is-quiet" id="el-box-reset">Reset Box</button>
        <button type="button" class="tune-action-btn is-quiet" id="el-char-reset">Unpin Character</button>
      </div>
    </div>

    <div class="tune-group">
      <span class="tune-label">Placed Items</span>
      <div id="el-placed-list" class="el-placed-list"></div>
      <button type="button" class="tune-action-btn" id="el-reset-all" style="width:100%;margin-top:8px;">Reset All Layout &amp; Elements</button>
    </div>
  `;
  body.prepend(panel);
  const interests=addInterestControls(panel);

  // Wire tab switch alongside existing tabs
  tabBtn.addEventListener('click', () => {
    document.querySelectorAll('.tune-tab').forEach((t) => {
      const on = t === tabBtn;
      t.classList.toggle('is-active', on);
      t.setAttribute('aria-selected', String(on));
    });
    document.querySelectorAll('.tune-panel').forEach((p) => {
      p.hidden = p.dataset.panel !== 'elements';
    });
    body.scrollTop = 0;
    paintShelfThumbs();
  });

  // Paint thumbnail previews inside shelf
  function paintShelfThumbs() {
    const pal = getColors();
    const rc = panel.querySelector('[data-el-racer] canvas');
    if (rc) drawRacingDriver(rc, 'wave', 0, [0, 0], 1, pal);
    for (const meta of LIBRARY) {
      const cv = panel.querySelector(`[data-el-id="${meta.id}"] canvas`);
      if (!cv) continue;
      if (meta.kind === 'car') drawRaceCar(cv, 0, pal, false);
      else sketch(cv, meta.id, true);
    }
  }

  const editToggle = panel.querySelector('#el-edit-toggle');
  const charPinChk = panel.querySelector('#el-char-pin');
  const boxPick = panel.querySelector('#el-box-pick');
  const boxWSlider = panel.querySelector('#el-box-w');
  const boxHSlider = panel.querySelector('#el-box-h');
  const boxWVal = panel.querySelector('#el-val-box-w');
  const boxHVal = panel.querySelector('#el-val-box-h');
  const placedList = panel.querySelector('#el-placed-list');
  // A narrow preview only caps the rendered width. Keep the saved desktop width.
  new ResizeObserver(()=>syncPanel()).observe(viewport);

  function availableWidth(el) {
    if(!el?.parentElement)return boxLimits.maxW;
    const parent=el.parentElement, style=getComputedStyle(parent);
    const inner=parent.clientWidth-parseFloat(style.paddingLeft)-parseFloat(style.paddingRight);
    return clamp(Math.floor(inner),boxLimits.minW,boxLimits.maxW);
  }

  function syncPanel() {
    const editingActive = state.editMode && isStudioActive();
    stage.dataset.editing = String(editingActive);
    if (editBanner) editBanner.hidden = !editingActive;
    editToggle.textContent = state.editMode ? 'Edit: ON' : 'Edit: OFF';
    editToggle.setAttribute('aria-pressed', String(state.editMode));
    charPinChk.checked = state.charPinned;
    boxPick.value = state.selectedBox;

    const b = state.boxes[state.selectedBox] || {};
    const selEl = findBoxEl(state.selectedBox);
    const liveRect = selEl?.getBoundingClientRect();
    boxWSlider.max=availableWidth(selEl);
    if (b.w) {
      boxWSlider.value = String(b.w);
      boxWVal.textContent = boxWSlider.value+'px'+(b.w>Number(boxWSlider.max)?' (fit)':'');
    }
    else {
      if (liveRect?.width > 0) boxWSlider.value = String(Math.round(clamp(liveRect.width, boxLimits.minW, boxLimits.maxW)));
      boxWVal.textContent = 'Auto';
    }
    if (b.h) { boxHSlider.value = String(b.h); boxHVal.textContent = `${b.h}px`; }
    else {
      if (liveRect?.height > 0) boxHSlider.value = String(Math.round(clamp(liveRect.height, boxLimits.minH, boxLimits.maxH)));
      boxHVal.textContent = 'Auto';
    }

    const racerBtn = panel.querySelector('[data-el-racer]');
    racerBtn?.setAttribute('aria-pressed', String(Boolean(isRacerActive?.())));

    for (const meta of LIBRARY) {
      const btn = panel.querySelector(`[data-el-id="${meta.id}"]`);
      const on = state.items.some((it) => it.id === meta.id);
      btn?.setAttribute('aria-pressed', String(on));
    }

    const hiddenNote = !isStudioActive() && state.items.length
      ? '<p class="el-empty" style="margin-bottom:6px;">Saved items are hidden on Project Detail, CP1, CP2 original, and Curved 3D. Return to Home (Flat Sharp) to view them.</p>'
      : '';
    if (!state.items.length) {
      placedList.innerHTML = '<p class="el-empty">No extra elements placed yet. Click any card above to drop it onto the screen.</p>';
    } else {
      placedList.innerHTML = hiddenNote + state.items.map((it) => {
        const meta = LIBRARY.find((l) => l.id === it.id);
        return `
          <div class="el-placed-row" data-row-id="${it.id}">
            <div class="el-placed-top">
              <strong>${meta.label}</strong>
              <div class="el-placed-btns">
                <button type="button" data-act="pin">${it.fixed ? 'Fixed' : 'Scroll'}</button>
                <button type="button" data-act="rm">×</button>
              </div>
            </div>
            <label class="el-mini-slider">W ${it.w}px <input type="range" min="64" max="500" step="4" value="${it.w}" data-act="w" /></label>
          </div>
        `;
      }).join('');
      placedList.querySelectorAll('.el-placed-row').forEach((row) => {
        const id = row.dataset.rowId;
        const item = state.items.find((x) => x.id === id);
        if (!item) return;
        row.querySelector('[data-act="pin"]').onclick = () => {
          item.fixed = !item.fixed;
          if (item.fixed) item.yPx = clamp(item.yPx - viewport.scrollTop, 20, Math.max(40, clip.clientHeight - item.h - 20));
          else item.yPx = Math.max(20, viewport.scrollTop + item.yPx);
          save();
          mountWidgets();
          syncPanel();
        };
        row.querySelector('[data-act="rm"]').onclick = () => {
          state.items = state.items.filter((x) => x.id !== id);
          save();
          mountWidgets();
          syncPanel();
        };
        row.querySelector('[data-act="w"]').oninput = (e) => {
          const meta = LIBRARY.find((l) => l.id === id);
          item.w = Math.round(e.target.valueAsNumber);
          item.h = Math.round(item.w / meta.aspect);
          save();
          const wEl = document.querySelector(`.studio-widget[data-widget-id="${id}"]`);
          if (wEl) { wEl.style.width = `${item.w}px`; wEl.style.height = `${item.h}px`; }
          e.target.previousSibling.textContent = `W ${item.w}px `;
        };
      });
    }
  }

  editToggle.onclick = () => {
    state.editMode = !state.editMode;
    syncPanel();
    onCharMove?.();
  };
  editDoneBtn?.addEventListener('click', () => {
    if (!state.editMode) return;
    state.editMode = false;
    syncPanel();
    onCharMove?.();
  });
  charPinChk.onchange = () => {
    state.charPinned = charPinChk.checked;
    save();
    onCharMove?.(state.charPinned, state.charX, state.charY);
  };
  boxPick.onchange = () => {
    state.selectedBox = boxPick.value;
    save();
    syncPanel();
  };
  boxWSlider.oninput = () => {
    const id = state.selectedBox;
    state.boxes[id] = { ...(state.boxes[id] || {}), w: boxWSlider.valueAsNumber };
    applyBoxStyles();
    save();
    boxWVal.textContent = `${state.boxes[id].w}px`;
  };
  boxHSlider.oninput = () => {
    const id = state.selectedBox;
    state.boxes[id] = { ...(state.boxes[id] || {}), h: boxHSlider.valueAsNumber };
    applyBoxStyles();
    save();
    boxHVal.textContent = `${state.boxes[id].h}px`;
  };
  panel.querySelector('#el-box-reset').onclick = () => {
    delete state.boxes[state.selectedBox];
    applyBoxStyles();
    save();
    syncPanel();
  };
  panel.querySelector('#el-char-reset').onclick = () => {
    state.charPinned = false;
    // Preserve the preferred coordinates for re-pinning.
    save();
    syncPanel();
    onCharMove?.(state.charPinned, state.charX, state.charY);
  };
  panel.querySelector('#el-reset-all').onclick = () => {
    interests.reset();
    Object.assign(state, defaultState());
    try { localStorage.removeItem(STORAGE_KEY); } catch {}
    applyBoxStyles();
    mountWidgets();
    syncPanel();
    onCharMove?.(state.charPinned, state.charX, state.charY);
    onChanged?.();
  };

  panel.querySelector('[data-el-racer]').onclick = () => {
    onActivateRacer?.();
    syncPanel();
  };

  panel.querySelectorAll('[data-el-id]').forEach((btn) => {
    btn.onclick = () => {
      const id = btn.dataset.elId;
      const exists = state.items.some((it) => it.id === id);
      if (exists) {
        state.items = state.items.filter((it) => it.id !== id);
      } else {
        const meta = LIBRARY.find((l) => l.id === id);
        // Drop newly added element right into the visible band, offset slightly from center-right racer & staggered!
        const n = state.items.length;
        const maxY = Math.max(20, content.scrollHeight - meta.defaultH - 12);
        const spawnY = Math.round(clamp(viewport.scrollTop + Math.max(40, clip.clientHeight * 0.62 - meta.defaultH * 0.4 + (n % 3) * 44), 20, maxY));
        const spawnX = clamp(meta.defaultX - (n % 3) * 20, 6, 74);
        state.items.push({
          id: meta.id,
          xPct: spawnX,
          yPx: spawnY,
          w: meta.defaultW,
          h: meta.defaultH,
          fixed: false,
        });
      }
      save();
      mountWidgets();
      syncPanel();
    };
  });

  // --- Resizable Project Cards, Contact Box & Portrait Plate ---
  function findBoxEl(id) {
    if (id === 'contact') return document.querySelector('.contact-box');
    if (id === 'portrait') return document.querySelector('.portrait-wrap');
    return document.querySelector(`[data-section="${id}"]`);
  }

  function applyBoxStyles() {
    if (!isStudioActive()) return;
    for (const id of BOX_IDS) {
      const el = findBoxEl(id);
      if (!el) continue;
      const b = state.boxes[id];
      if (b?.w) {
        el.style.width = `${b.w}px`;
        el.classList.toggle('studio-narrow',b.w<510);
        el.style.maxWidth = '100%';
      } else {
        el.classList.remove('studio-narrow');
        el.style.width = '';
        el.style.maxWidth = '';
      }
      if (b?.h) el.style.minHeight = `${b.h}px`;
      else el.style.minHeight = '';
    }
  }

  function attachBoxHandles() {
    boxListeners.abort();
    boxListeners = new AbortController();
    const { signal } = boxListeners;

    for (const id of BOX_IDS) {
      const el = findBoxEl(id);
      if (!el) continue;
      el.dataset.resizeId = id;
      let handle = el.querySelector('.studio-resize-grip');
      if (!handle) {
        handle = document.createElement('button');
        handle.type = 'button';
        handle.className = 'studio-resize-grip';
        handle.setAttribute('aria-label', `Resize ${BOX_LABELS[id]}`);
        handle.title = 'Drag to resize';
        el.append(handle);
      }

      handle.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
      }, { signal });
      handle.addEventListener('pointerdown', (e) => {
        if (!state.editMode) return;
        e.preventDefault();
        e.stopPropagation();
        state.selectedBox = id;
        const rect = el.getBoundingClientRect();
        const startX = e.clientX;
        const startY = e.clientY;
        const startW = rect.width;
        const startH = rect.height;
        const maxParentW = availableWidth(el);
        boxWSlider.max = maxParentW;
        boxPick.value = id;
        handle.setPointerCapture(e.pointerId);

        const badge = document.createElement('span');
        badge.className = 'studio-size-badge';
        badge.textContent = `${Math.round(startW)} × ${Math.round(startH)}`;
        el.append(badge);

        const onMove = (ev) => {
          const nw = Math.round(clamp(startW + (ev.clientX - startX), boxLimits.minW, maxParentW));
          const nh = Math.round(clamp(startH + (ev.clientY - startY), boxLimits.minH, boxLimits.maxH));
          state.boxes[id] = { w: nw, h: nh };
          el.classList.toggle('studio-narrow',nw<510);
          el.style.width = `${nw}px`;
          el.style.maxWidth = '100%';
          el.style.minHeight = `${nh}px`;
          boxWSlider.value = nw;
          boxHSlider.value = nh;
          boxWVal.textContent = nw+'px';
          boxHVal.textContent = nh+'px';
          badge.textContent = nw+' × '+Math.round(el.getBoundingClientRect().height);
        };
        const onUp = () => {
          badge.remove();
          handle.removeEventListener('pointermove', onMove);
          handle.removeEventListener('pointerup', onUp);
          handle.removeEventListener('pointercancel', onUp);
          save();
          syncPanel();
        };
        handle.addEventListener('pointermove', onMove, { signal });
        handle.addEventListener('pointerup', onUp, { signal });
        handle.addEventListener('pointercancel', onUp, { signal });
      }, { signal });
    }
  }

  // --- Floating / Scroll-Anchored Movable & Resizable Element Widgets ---
  function clearWidgets() {
    while (widgetDisposers.length) {
      try { widgetDisposers.pop()(); } catch {}
    }
    document.querySelectorAll('.studio-widget').forEach((el) => el.remove());
  }

  function mountWidgets() {
    clearWidgets();
    if (!isStudioActive()) return;
    if (getComputedStyle(content).position === 'static') content.style.position = 'relative';

    for (const item of state.items) {
      const meta = LIBRARY.find((l) => l.id === item.id);
      if (!meta) continue;
      const host = item.fixed ? clip : content;
      const wrap = document.createElement('div');
      wrap.className = `studio-widget ${item.fixed ? 'is-fixed' : ''}`;
      wrap.dataset.widgetId = item.id;
      wrap.style.left = `${item.xPct}%`;
      wrap.style.top = `${item.yPx}px`;
      wrap.style.width = `${item.w}px`;
      wrap.style.height = `${item.h}px`;

      const bar = document.createElement('div');
      bar.className = 'studio-widget-bar';
      bar.innerHTML = `<button type="button" data-w-act="pin" title="Toggle Fixed vs Scroll">${item.fixed ? 'PIN' : 'SCR'}</button><button type="button" data-w-act="rm" title="Remove">×</button>`;
      const inner = document.createElement('button');
      inner.type = 'button';
      inner.className = 'studio-widget-body';
      inner.setAttribute('aria-label', meta.label);
      const cv = document.createElement('canvas');
      cv.width = meta.kind === 'car' ? 248 : 320;
      cv.height = meta.kind === 'car' ? 88 : Math.round(320 / meta.aspect);
      inner.append(cv);

      const grip = document.createElement('button');
      grip.type = 'button';
      grip.className = 'studio-resize-grip is-widget';
      grip.setAttribute('aria-label', `Resize ${meta.label}`);

      wrap.append(inner, bar, grip);
      host.append(wrap);

      // Render element art + keep live
      let stopSketch = null;
      if (meta.kind === 'car') {
        let rev = false;
        let raf = null;
        let last = 0;
        const paintCar = (now = 0) => drawRaceCar(cv, now / 1000, getColors(), rev);
        paintCar(0);
        const loop = (now) => {
          if (rev && now - last > 45) { paintCar(now); last = now; }
          raf = requestAnimationFrame(loop);
        };
        inner.onclick = () => {
          if (wrap.dataset.dragged === '1') return;
          rev = !rev;
          if (rev && !raf) raf = requestAnimationFrame(loop);
          else { cancelAnimationFrame(raf); raf = null; paintCar(0); }
        };
        const obs = new MutationObserver(() => paintCar(performance.now()));
        obs.observe(document.documentElement, { attributes: true, attributeFilter: ['style'] });
        widgetDisposers.push(() => { cancelAnimationFrame(raf); obs.disconnect(); });
      } else {
        stopSketch = sketch(cv, meta.id, false, studioAllowMotion);
        if (stopSketch) widgetDisposers.push(stopSketch);
      }

      // Bar buttons
      bar.querySelector('[data-w-act="pin"]').onclick = (e) => {
        e.stopPropagation();
        item.fixed = !item.fixed;
        if (item.fixed) item.yPx = clamp(item.yPx - viewport.scrollTop, 20, Math.max(40, clip.clientHeight - item.h - 20));
        else item.yPx = Math.max(20, viewport.scrollTop + item.yPx);
        save();
        mountWidgets();
        syncPanel();
      };
      bar.querySelector('[data-w-act="rm"]').onclick = (e) => {
        e.stopPropagation();
        state.items = state.items.filter((x) => x.id !== item.id);
        save();
        mountWidgets();
        syncPanel();
      };

      // Drag to move widget (only when Edit Layout ON)
      wrap.addEventListener('pointerdown', (e) => {
        if (!state.editMode || e.target.closest('.studio-resize-grip, .studio-widget-bar')) return;
        const hr = host.getBoundingClientRect();
        const wr = wrap.getBoundingClientRect();
        const sx = e.clientX;
        const sy = e.clientY;
        const startLeft = wr.left - hr.left;
        const startTop = wr.top - hr.top;
        let moved = false;
        wrap.dataset.dragged = '0';
        wrap.setPointerCapture(e.pointerId);

        const onMove = (ev) => {
          const dx = ev.clientX - sx;
          const dy = ev.clientY - sy;
          if (!moved && Math.hypot(dx, dy) < 4) return;
          moved = true;
          wrap.dataset.dragged = '1';
          const nl = clamp(startLeft + dx, 0, Math.max(0, hr.width - item.w));
          const nt = clamp(startTop + dy, 0, Math.max(0, (item.fixed ? clip.clientHeight : content.scrollHeight) - item.h));
          item.xPct = Number(((nl / Math.max(1, hr.width)) * 100).toFixed(2));
          item.yPx = Math.round(nt);
          wrap.style.left = `${item.xPct}%`;
          wrap.style.top = `${item.yPx}px`;
        };
        const onUp = () => {
          wrap.removeEventListener('pointermove', onMove);
          wrap.removeEventListener('pointerup', onUp);
          wrap.removeEventListener('pointercancel', onUp);
          if (moved) { save(); syncPanel(); }
          setTimeout(() => { wrap.dataset.dragged = '0'; }, 80);
        };
        wrap.addEventListener('pointermove', onMove);
        wrap.addEventListener('pointerup', onUp);
        wrap.addEventListener('pointercancel', onUp);
      });

      // Corner resize grip
      grip.addEventListener('pointerdown', (e) => {
        if (!state.editMode) return;
        e.preventDefault();
        e.stopPropagation();
        const sx = e.clientX;
        const startW = item.w;
        grip.setPointerCapture(e.pointerId);
        const onMove = (ev) => {
          item.w = Math.round(clamp(startW + (ev.clientX - sx), 64, 520));
          item.h = Math.round(item.w / meta.aspect);
          wrap.style.width = `${item.w}px`;
          wrap.style.height = `${item.h}px`;
        };
        const onUp = () => {
          grip.removeEventListener('pointermove', onMove);
          grip.removeEventListener('pointerup', onUp);
          grip.removeEventListener('pointercancel', onUp);
          save();
          syncPanel();
        };
        grip.addEventListener('pointermove', onMove);
        grip.addEventListener('pointerup', onUp);
        grip.addEventListener('pointercancel', onUp);
      });
    }
  }

  const palKey = () => {
    const st = getComputedStyle(document.documentElement);
    return ['--crt-bg', '--crt-dim', '--crt-bright', '--crt-accent'].map((p) => st.getPropertyValue(p).trim()).join('|');
  };
  paintShelfThumbs();
  lastThumbPal = palKey();
  paletteObs = new MutationObserver(() => {
    const k = palKey();
    if (k !== lastThumbPal) { lastThumbPal = k; paintShelfThumbs(); }
  });
  paletteObs.observe(document.documentElement, { attributes: true, attributeFilter: ['style'] });
  syncPanel();

  return {
    getCharPos: () => ({ pinned: state.charPinned, xPct: state.charX, yPct: state.charY, editMode: state.editMode && isStudioActive() }),
    setCharPos(xPct, yPct) {
      state.charPinned = true;
      state.charX = Number(clamp(xPct, 0, 96).toFixed(2));
      state.charY = Number(clamp(yPct, 0, 92).toFixed(2));
      save();
      syncPanel();
      onCharMove?.(state.charPinned, state.charX, state.charY);
    },
    mount(allowActive = true, allowMotion = true) {
      studioAllowMotion = Boolean(allowMotion);
      const canShow = Boolean(allowActive) && isStudioActive();
      if (!canShow) {
        clearWidgets();
        boxListeners.abort();
        boxListeners = new AbortController();
        for (const id of BOX_IDS) {
          const el = findBoxEl(id);
          if (!el) continue;
          el.classList.remove('studio-narrow');
          el.style.width = '';
          el.style.maxWidth = '';
          el.style.minHeight = '';
        }
        syncPanel();
        return;
      }
      applyBoxStyles();
      attachBoxHandles();
      mountWidgets();
      syncPanel();
    },
    settings: () => ({ ...state, interests: interests.saved(), boxes: { ...state.boxes }, items: state.items.map((x) => ({ ...x })) }),
    reset() {
      interests.reset();
      Object.assign(state, defaultState());
      try { localStorage.removeItem(STORAGE_KEY); } catch {}
      applyBoxStyles();
      mountWidgets();
      syncPanel();
    },
  };
}
