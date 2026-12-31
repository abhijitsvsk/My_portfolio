import {
  CHECKPOINT_CP1,
  CHECKPOINT_CREATIVE,
  DEFAULT_CONFIG,
  FONT_OPTIONS,
  FONT_PAIRINGS,
  PALETTES,
  STORAGE_KEY as BASE_KEY,
  VALID_CURSOR_STYLES,
  applyKnobColors,
  cloneConfig,
  computeCompositedContrast,
  exportableConfig,
  sanitizeConfig,
  snapPixelSize,
} from './config.js';
import { PROFILE, PROJECTS } from './data.js';
import { drawProjectProof, isCustomPhotoLoaded, loadLocalPhoto, loadPortfolioPortrait, renderProcessedPhoto, resetPhoto } from './photo.js';
import { computeMonitorLayout } from './monitor-layout.js';
import { createOpening } from './opening.js';
import { Screen2DRenderer } from './screen2d.js';
import { TypingController } from './typing.js';

const SVG_ARROW_NE = `<svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="square" aria-hidden="true"><path d="M3.5 12.5L12.5 3.5M6.5 3.5H12.5V9.5"/></svg>`;
const SVG_ARROW_LEFT = `<svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="square" aria-hidden="true"><path d="M13 8H3M7 4L3 8L7 12"/></svg>`;
const SVG_ARROW_RIGHT = `<svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="square" aria-hidden="true"><path d="M3 8H13M9 4L13 8L9 12"/></svg>`;
const SVG_ARROW_DOWN = `<svg width="18" height="18" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="square" aria-hidden="true"><path d="M8 2.5V13M4 9L8 13L12 9"/></svg>`;

const previewOpening = new URLSearchParams(location.search).has('opening');
const isDev = new URLSearchParams(location.search).get('dev') === '1';
const showTuner = isDev || previewOpening;
const STORAGE_KEY = previewOpening ? BASE_KEY + '-opening' : BASE_KEY;
let opening;
const stage = document.getElementById('app-stage');
if (isDev && stage) stage.dataset.dev = 'true';
if (showTuner && stage) stage.dataset.tuner = 'true';
const monitorWrap = document.getElementById('monitor-wrap');
const bezelCanvas = document.getElementById('bezel-canvas');
const crtClip = document.getElementById('crt-clip');
const crtViewport = document.getElementById('crt-viewport');
const crtContent = document.getElementById('crt-content');
const crtPowerline = document.getElementById('crt-powerline');
const crtWipe = document.getElementById('crt-wipe');
const curvedHitSurface = document.getElementById('curved-hit-surface');
const knobContrastEl = document.getElementById('knob-contrast');
const knobBrightnessEl = document.getElementById('knob-brightness');
const miniContrastBtn = document.getElementById('mini-contrast-btn');
const miniBrightnessBtn = document.getElementById('mini-brightness-btn');
const gpuStatusEl = document.getElementById('gpu-status');

const tuneTrigger = document.getElementById('tune-trigger');
const cpTrigger = document.getElementById('cp-trigger');
const cpStatusLabel = document.getElementById('cp-status-label');
const cpToggleBtn = document.getElementById('cp-toggle-btn');
const tuneDrawer = document.getElementById('tune-drawer');
const tuneScrim = document.getElementById('tune-scrim');
const tuneClose = document.getElementById('tune-close');
const curvedNote = document.getElementById('curved-note');
const contrastReadout = document.getElementById('contrast-readout');
const exportFallback = document.getElementById('tune-export-fallback');

function isPhoneScreenGuard() {
  const coarse = Boolean(window.matchMedia?.('(pointer: coarse)').matches);
  return (coarse && Math.min(window.innerWidth, window.innerHeight) < 600) || window.innerWidth < 720;
}

function getCurvedPhoneNote() {
  let note = document.getElementById('curved-phone-note');
  if (!note && curvedNote?.parentElement) {
    note = document.createElement('p');
    note.className = 'tune-note';
    note.id = 'curved-phone-note';
    note.hidden = true;
    note.textContent = 'Curved 3D is desktop-only for crisp touch scrolling.';
    curvedNote.after(note);
  }
  return note;
}

function syncScreenModeGuard() {
  const guarded = isPhoneScreenGuard();
  const curvedBtn = document.querySelector('.seg-row[data-seg="screenMode"] [data-val="curved"]');
  if (curvedBtn) {
    curvedBtn.disabled = guarded;
    curvedBtn.setAttribute('aria-disabled', String(guarded));
    curvedBtn.style.opacity = guarded ? '0.45' : '';
    curvedBtn.style.cursor = guarded ? 'not-allowed' : '';
  }
  const phoneNote = getCurvedPhoneNote();
  if (phoneNote) phoneNote.hidden = !guarded;
  if (curvedNote) curvedNote.hidden = guarded || state.cfg.screenMode !== 'curved';

  // Gate dev-only checkpoint switcher quietly on phones unless ?dev=1
  const hideDevUi = guarded && !isDev;
  if (cpTrigger) cpTrigger.hidden = hideDevUi;
  const cpBar = document.querySelector('.checkpoint-bar');
  if (cpBar) cpBar.hidden = hideDevUi;
}

function syncVisualViewport() {
  const vv = window.visualViewport;
  const h = vv ? vv.height : window.innerHeight;
  document.documentElement.style.setProperty('--vvh', `${Math.round(h)}px`);
  const active = document.activeElement;
  if (vv && active?.matches?.('input, select, textarea') && window.innerHeight - vv.height > 120) {
    active.scrollIntoView({ block: 'center', behavior: 'nearest' });
  }
}

// Truthful minimalist diagram renderer: polishes Super Send schematic and
// removes the duplicate shotLabel caption painted inside the canvas frame.
function renderProjectDiagram(canvas, proj, cfg, showColor) {
  if (!canvas) return;
  const cols = applyKnobColors(cfg);
  const bg = showColor ? '#10151C' : cols.bgHex;
  const dim = showColor ? '#8FA1B3' : cols.dimHex;
  const fg = showColor ? '#E8EEF5' : cols.accentHex;
  const accent = showColor ? proj.shotAccent : cols.brightHex;
  const tintRgba = (a) =>
    `rgba(${Math.round(cols.brightRgb[0])}, ${Math.round(cols.brightRgb[1])}, ${Math.round(cols.brightRgb[2])}, ${a})`;

  if (proj.shotKind === 'transfer') {
    const w = canvas.width;
    const h = canvas.height;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    // Outer frame + header bar (no duplicate shotLabel caption at bottom)
    ctx.strokeStyle = dim;
    ctx.lineWidth = 2;
    ctx.strokeRect(16, 16, w - 32, h - 32);
    ctx.fillStyle = showColor ? '#1A2330' : tintRgba(0.08);
    ctx.fillRect(17, 17, w - 34, 34);
    ctx.fillStyle = accent;
    ctx.font = '600 13px "IBM Plex Mono", monospace';
    ctx.textBaseline = 'alphabetic';
    ctx.fillText(`${proj.file}  //  ${showColor ? 'COLOR PEEK' : 'PHOSPHOR VIEW'}`, 32, 39);

    const midY = Math.round(h * 0.56);

    // Left: Laptop silhouette (Windows / Fedora)
    const lx = 58;
    const lw = 128;
    const lh = 76;
    const ly = midY - Math.round(lh / 2) - 8;
    ctx.strokeStyle = fg;
    ctx.lineWidth = 2;
    ctx.strokeRect(lx, ly, lw, lh);
    ctx.fillStyle = tintRgba(showColor ? 0.04 : 0.06);
    ctx.fillRect(lx + 4, ly + 4, lw - 8, lh - 8);
    // Laptop keyboard base lip
    ctx.beginPath();
    ctx.moveTo(lx - 14, ly + lh + 2);
    ctx.lineTo(lx + lw + 14, ly + lh + 2);
    ctx.lineTo(lx + lw + 6, ly + lh + 11);
    ctx.lineTo(lx - 6, ly + lh + 11);
    ctx.closePath();
    ctx.stroke();

    ctx.textAlign = 'center';
    ctx.fillStyle = fg;
    ctx.font = '600 12px "IBM Plex Mono", monospace';
    ctx.fillText('WIN / FEDORA', lx + lw / 2, ly + 28);
    ctx.fillStyle = dim;
    ctx.font = '400 11px "IBM Plex Mono", monospace';
    ctx.fillText('PAIR ONCE', lx + lw / 2, ly + 48);
    ctx.fillText('OUTBOX QUEUE', lx + lw / 2, ly + 64);

    // Right: Phone silhouette (Android)
    const px = w - 154;
    const pw = 88;
    const ph = 110;
    const py = midY - Math.round(ph / 2);
    ctx.strokeStyle = fg;
    ctx.lineWidth = 2;
    ctx.strokeRect(px, py, pw, ph);
    ctx.fillStyle = tintRgba(showColor ? 0.04 : 0.06);
    ctx.fillRect(px + 6, py + 12, pw - 12, ph - 28);
    // Home bar tick
    ctx.fillStyle = dim;
    ctx.fillRect(px + pw / 2 - 14, py + ph - 9, 28, 3);
    ctx.fillStyle = fg;
    ctx.font = '600 12px "IBM Plex Mono", monospace';
    ctx.fillText('ANDROID', px + pw / 2, py + 36);
    ctx.fillStyle = dim;
    ctx.font = '400 10.5px "IBM Plex Mono", monospace';
    ctx.fillText('DIRECT', px + pw / 2, py + 58);
    ctx.fillText('PEER', px + pw / 2, py + 72);
    ctx.fillText('INBOX', px + pw / 2, py + 86);

    // Center: Direct LAN / QUIC peer link with subtle directional chevrons
    const x1 = lx + lw + 18;
    const x2 = px - 14;
    const linkY = midY - 6;
    ctx.strokeStyle = accent;
    ctx.lineWidth = 2;
    ctx.setLineDash([7, 5]);
    ctx.beginPath();
    ctx.moveTo(x1, linkY);
    ctx.lineTo(x2, linkY);
    ctx.stroke();
    ctx.setLineDash([]);

    // Forward & return arrowheads
    ctx.beginPath();
    ctx.moveTo(x2 - 9, linkY - 6);
    ctx.lineTo(x2, linkY);
    ctx.lineTo(x2 - 9, linkY + 6);
    ctx.moveTo(x1 + 9, linkY - 6);
    ctx.lineTo(x1, linkY);
    ctx.lineTo(x1 + 9, linkY + 6);
    ctx.stroke();

    const cx = Math.round((x1 + x2) / 2);
    ctx.fillStyle = accent;
    ctx.font = '600 11.5px "IBM Plex Mono", monospace';
    ctx.fillText('LOCAL WI-FI · QUIC', cx, linkY - 14);
    ctx.fillStyle = dim;
    ctx.font = '400 10.5px "IBM Plex Mono", monospace';
    ctx.fillText('FILES + NOTES', cx, linkY + 20);
    ctx.fillText('NO CLOUD · NO RELAY', cx, linkY + 36);

    ctx.textAlign = 'left';
    if (!showColor && cfg.scanlines > 0.01) {
      ctx.fillStyle = `rgba(4, 12, 7, ${(cfg.scanlines * 1.4).toFixed(3)})`;
      for (let y = 0; y < h; y += 3) ctx.fillRect(0, y, w, 1);
    }
    return;
  }

  drawProjectProof(canvas, proj, cfg, showColor);
  // Mask out the duplicate shotLabel caption drawn inside photo.js (already shown in .proof-bar)
  const w = canvas.width;
  const h = canvas.height;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = bg;
  ctx.fillRect(18, h - 46, w - 36, 29);
  if (!showColor && cfg.scanlines > 0.01) {
    ctx.fillStyle = `rgba(4, 12, 7, ${(cfg.scanlines * 1.4).toFixed(3)})`;
    for (let y = h - 46; y < h - 17; y += 3) ctx.fillRect(18, y, w - 36, 1);
  }
}

const SHOT_ICONS = {
  transfer: `<svg class="proj-glyph" width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4" aria-hidden="true"><rect x="1.5" y="4" width="5" height="8"/><rect x="9.5" y="4" width="5" height="8"/><path d="M6.5 8h3"/></svg>`,
  policy: `<svg class="proj-glyph" width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4" aria-hidden="true"><path d="M8 1.5l5.5 2.5v4.5c0 3.2-2.4 5.2-5.5 6-3.1-.8-5.5-2.8-5.5-6V4L8 1.5z"/><path d="M5.5 8.2l1.8 1.8 3.4-3.6"/></svg>`,
  eval: `<svg class="proj-glyph" width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4" aria-hidden="true"><path d="M2 13h12M3.5 13V9M8 13V4M12.5 13V6.5"/></svg>`,
};

function safeCursorStyle() {
  return VALID_CURSOR_STYLES.has(state.cfg.cursorStyle) ? state.cfg.cursorStyle : '_';
}

function isCurvedActive() {
  return state.cfg.screenMode === 'curved' && Boolean(bezel?.ok) && !monitorWrap.classList.contains('is-fallback');
}

function loadPersistedConfig() {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return cloneConfig(DEFAULT_CONFIG);
    const saved = JSON.parse(raw);
    return sanitizeConfig(saved, DEFAULT_CONFIG);
  } catch {
    return cloneConfig(DEFAULT_CONFIG);
  }
}

function persistConfig() {
  try {
    const out = exportableConfig(state.cfg);
    // Preserve desktop Curved 3D preference when visiting on a guarded phone
    if (isPhoneScreenGuard() && state.savedCurvedOnDesktop) {
      out.screenMode = 'curved';
    }
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(out));
  } catch {
    // Ignore quota/storage errors
  }
}

const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
const initialCfg = loadPersistedConfig();
const initialSavedCurved = initialCfg.screenMode === 'curved';
if (isPhoneScreenGuard() && initialCfg.screenMode === 'curved') {
  initialCfg.screenMode = 'flat';
}
const state = {
  cfg: initialCfg,
  savedCurvedOnDesktop: initialSavedCurved,
  route: parseHash(),
  mainScrollTop: 0,
  curvedHomeScrollTop: 0,
  lastProjectSlug: null,
  copiedEmail: false,
  showColorPeek: false,
  cursorOn: true,
  hoverAction: null,
  curvedMaxScroll: 0,
  curvedScrollTop: 0,
};
state.cfg.previewView = state.route.view;
let lastPhoneGuard = isPhoneScreenGuard();

let photoCanvas = null;
let portraitPending = true;
let portraitEl = null;
let proofCanvasEl = null;
let screen2D = new Screen2DRenderer();
let bezel = null;
let currentLayout = null;
let activeDprMedia = null;
let rafCurvedId = null;

const typing = new TypingController(crtViewport, () => state.cfg, () => {
  if (state.cfg.screenMode === 'curved') scheduleCurvedPaint();
});

function parseHash() {
  const h = window.location.hash || '';
  const m = h.match(/^#project\/([a-z0-9-]+)$/i);
  if (m && PROJECTS.some((p) => p.slug === m[1])) {
    return { view: 'project', slug: m[1] };
  }
  return { view: 'home', slug: null };
}

function activePairingMeta() {
  const p = FONT_PAIRINGS[state.cfg.pairingId] || FONT_PAIRINGS.ibmClassic;
  const dOpt = FONT_OPTIONS.find((f) => f.value === state.cfg.displayFamily) || FONT_OPTIONS[0];
  return {
    ...p,
    singleWeightDisplay: dOpt.singleWeight,
    displayStep: dOpt.step,
    displayScale: state.cfg.displayFamily === p.displayFamily ? p.displayScale : (
      dOpt.value === '"VT323"' ? 1.38 : dOpt.value === '"IBM 3270"' ? 1.18 : 1.0
    ),
  };
}

// --- CSS Token & Color Application ---
function applyCssVars() {
  const root = document.documentElement.style;
  const cfg = state.cfg;
  const cols = applyKnobColors(cfg);
  const pair = activePairingMeta();

  root.setProperty('--crt-bg', cols.bgHex);
  root.setProperty('--crt-bright', cols.brightHex);
  root.setProperty('--crt-dim', cols.dimHex);
  root.setProperty('--crt-accent', cols.accentHex);
  const toTriplet = (rgb) => rgb.map((n) => Math.round(n)).join(', ');
  root.setProperty('--crt-bright-rgb', toTriplet(cols.brightRgb));
  root.setProperty('--crt-dim-rgb', toTriplet(cols.dimRgb));
  root.setProperty('--crt-accent-rgb', toTriplet(cols.accentRgb));
  root.setProperty('--crt-glow-alpha', (cfg.glow * 0.56).toFixed(3));
  root.setProperty('--crt-scan-alpha', cfg.scanlines.toFixed(3));
  root.setProperty('--crt-vig-alpha', cfg.vignette.toFixed(3));
  root.setProperty('--crt-sheen-alpha', cfg.sheen.toFixed(3));

  root.setProperty('--font-display', `${cfg.displayFamily}, "Cascadia Mono", Consolas, ui-monospace, monospace`);
  root.setProperty('--font-body', `${cfg.bodyFamily}, "Cascadia Mono", Consolas, ui-monospace, monospace`);
  root.setProperty('--display-weight', pair.singleWeightDisplay ? '400' : '700');
  root.setProperty('--display-tracking', pair.displayTracking || '0.015em');
  root.setProperty('--display-scale', String(pair.displayScale || 1));

  const s = (px) => `${pair.displayStep ? snapPixelSize(px, pair.displayStep) : Math.round(px)}px`;
  root.setProperty('--sz-name', s(cfg.nameSize));
  root.setProperty('--sz-heading', s(cfg.headingSize));
  root.setProperty('--sz-project', s(cfg.projectTitleSize));
  root.setProperty('--sz-skill', s(cfg.skillHeaderSize));
  root.setProperty('--sz-email', s(cfg.checkpoint === 'cp1' ? cfg.skillHeaderSize * 1.15 : Math.max(cfg.skillHeaderSize, 33)));
  root.setProperty('--sz-detail-title', s(cfg.checkpoint === 'cp1' ? cfg.projectTitleSize * 1.3 : cfg.projectTitleSize * 1.25));
  root.setProperty('--sz-project-mobile', s(cfg.checkpoint === 'cp1' ? cfg.projectTitleSize * 0.8 : Math.min(33, cfg.projectTitleSize * 0.75)));
  root.setProperty('--sz-body', `${Math.round(cfg.bodySize)}px`);
  root.setProperty('--sz-meta', `${Math.round(cfg.metaSize)}px`);
  root.setProperty('--line-height', cfg.lineHeight.toFixed(2));

  stage.setAttribute('data-screen-mode', cfg.screenMode);
  stage.setAttribute('data-preview', cfg.previewDevice);
  stage.setAttribute('data-checkpoint', cfg.checkpoint || 'creative');
  monitorWrap.setAttribute('data-preview', cfg.previewDevice);
  syncCheckpointUI();

  // Update ARIA knob readouts
  knobContrastEl.setAttribute('aria-valuenow', String(Math.round(cfg.contrast * 100)));
  knobBrightnessEl.setAttribute('aria-valuenow', String(Math.round(cfg.brightness * 100)));

  // Update live cursor glyphs
  const curStyle = safeCursorStyle();
  crtContent.querySelectorAll('.term-cursor').forEach((c) => {
    c.setAttribute('data-style', curStyle);
  });
  const spdCur = document.getElementById('speed-cursor');
  if (spdCur) spdCur.textContent = curStyle;
  typing.syncCursorStyle?.();

  // Update composited WCAG contrast readout inside tuner
  const cr = computeCompositedContrast(cfg);
  const badge = (ratio, pass) =>
    `<span class="${pass ? 'contrast-pass' : 'contrast-fail'}">${ratio.toFixed(2)}:1 ${pass ? 'AA OK' : 'LOW'}</span>`;
  contrastReadout.innerHTML =
    `Center composited (scanlines → sheen):<br>` +
    `Bright ${badge(cr.brightRatio, cr.passBright)} · Dim ${badge(cr.dimRatio, cr.passDim)}<br>` +
    `<small>Outer vignette excluded from text area; WCAG omits text-shadow glow.</small>`;

  syncScreenModeGuard();
}

import { profile, archive, skillItem, processBlock, consoleBlock, mountContent } from './content.js';
import { icon } from './icons.js';
let disposeContent;
// --- Render Home / Project DOM ---
function renderView({ playPower = false, skipTyping = false } = {}) {
  disposeContent?.();
  disposeContent = null;
  state.copiedEmail = false;
  portraitEl = null;
  proofCanvasEl = null;

  if (state.route.view === 'project') {
    const idx = PROJECTS.findIndex((p) => p.slug === state.route.slug);
    const pIdx = idx >= 0 ? idx : 0;
    const proj = PROJECTS[pIdx];
    const nextProj = PROJECTS[(pIdx + 1) % PROJECTS.length];
    state.showColorPeek = false;

    const isCreative = state.cfg.checkpoint !== 'cp1';
    const proofH = isCreative ? 240 : 320;
    const sourceLinksHtml = Array.isArray(proj.links) && proj.links.length
      ? proj.links.map((lk) => `<a href="${lk.href}" target="_blank" rel="noopener noreferrer" class="crt-btn is-quiet">${lk.label} ${SVG_ARROW_NE}</a>`).join('')
      : '';

    crtContent.innerHTML = `
      <article class="detail-view" data-section="detail">
        <div class="detail-topbar">
          <button type="button" class="crt-btn" id="btn-back">${SVG_ARROW_LEFT}<span>BACK</span></button>
          <span class="detail-meta-id" data-type="copy">${proj.code} / ${proj.file} / ${proj.year}</span>
        </div>
        <h1 class="detail-title" data-type="heading">${proj.title}</h1>
        <p class="project-hook" data-type="body" data-protect>${proj.hook}</p>
        <p class="detail-sub" data-type="body">${proj.role} — ${proj.stack.join(', ')}</p>

        <div class="proof-wrap">
          <div class="proof-stage" id="proof-stage">
            <canvas id="project-proof-canvas" role="img" width="640" height="${proofH}" aria-label="${proj.diagramAlt}"></canvas>
          </div>
          <div class="proof-bar">
            <span data-type="copy">${proj.shotLabel}</span>
            <div class="proof-actions">
              ${sourceLinksHtml}
              <button type="button" class="crt-btn proof-toggle" id="btn-color-peek" data-mode="phosphor">FULL COLOR</button>
            </div>
          </div>
        </div>

        <div class="detail-block">
          <h2 data-type="heading">PROBLEM</h2>
          <p data-type="body">${proj.problem}</p>
        </div>
        <div class="detail-block">
          <h2 data-type="heading">WHAT WAS BUILT</h2>
          <p data-type="body">${proj.built}</p>
        </div>
        <div class="detail-block">
          <h2 data-type="heading">KEY DECISION</h2>
          <p data-type="body">${proj.decision}</p>
        </div>
        <div class="detail-block">
          <h2 data-type="heading">THE CHALLENGE</h2>
          <p data-type="body">${proj.challenge}</p>
        </div>
        <div class="detail-block">
          <h2 data-type="heading">STATUS &amp; LIMITS</h2>
          <p data-type="body">${proj.outcome}</p>
        </div>

        <div class="detail-block">
          <h2 data-type="heading">WHAT I’D TRY NEXT</h2>
          <p data-type="body">${proj.next}</p>
        </div>
        <div class="detail-footer">
          <button type="button" class="crt-btn" id="btn-index">${SVG_ARROW_LEFT}<span>INDEX</span></button>
          <a href="#project/${nextProj.slug}" class="crt-btn" data-next-slug="${nextProj.slug}">
            <span>NEXT: ${nextProj.title}</span>${SVG_ARROW_RIGHT}
          </a>
        </div>
      </article>
    `;

    proofCanvasEl = document.getElementById('project-proof-canvas');
    renderProjectDiagram(proofCanvasEl, proj, state.cfg, state.showColorPeek);

    document.getElementById('btn-back').addEventListener('click', goBackToHome);
    document.getElementById('btn-index').addEventListener('click', () => returnExplicitlyToHome());
    document.getElementById('btn-color-peek').addEventListener('click', () => {
      state.showColorPeek = !state.showColorPeek;
      syncColorPeekUI();
      if (isCreative && !reducedMotion.matches) {
        const ps = document.getElementById('proof-stage');
        if (ps) {
          ps.classList.remove('is-color-wiping');
          void ps.offsetWidth;
          ps.classList.add('is-color-wiping');
        }
        setTimeout(() => {
          if (!ps?.isConnected || !proofCanvasEl) return;
          renderProjectDiagram(proofCanvasEl, proj, state.cfg, state.showColorPeek);
          scheduleCurvedPaint();
        }, 70);
      } else {
        renderProjectDiagram(proofCanvasEl, proj, state.cfg, state.showColorPeek);
        scheduleCurvedPaint();
      }
    });
    const nextLink = crtContent.querySelector('[data-next-slug]');
    nextLink.addEventListener('click', (e) => {
      e.preventDefault();
      openProject(nextProj.slug, false, true);
    });

    crtViewport.scrollTo({ top: 0, behavior: 'instant' });
    state.curvedScrollTop = 0;
  } else {
    const isCreative = state.cfg.checkpoint !== 'cp1';
    const projectCards = PROJECTS.map((p) => `
      <article class="project-card" data-section="proj-${p.slug}" data-card-slug="${p.slug}">
        <a
          class="project-arrow"
          href="#project/${p.slug}"
          data-open-slug="${p.slug}"
          aria-label="Open ${p.title} details"
        >${SVG_ARROW_NE}</a>
        <div class="project-card-meta">
          ${isCreative ? (SHOT_ICONS[p.shotKind] || '') : ''}
          <span data-type="copy">${p.code}</span>
          <span class="file-name" data-type="copy">${p.file}</span>
          <span data-type="copy">${p.year}</span>
        </div>
        <h3 class="project-card-title" data-type="heading">${p.title}</h3>
        <p class="project-hook" data-type="body">${p.hook}</p>
        <p class="project-card-summary" data-type="body">${p.summary}</p>
      </article>
    `).join('');

    const stackGroups = PROFILE.stackGroups.map((g) => `
      <div class="stack-group" data-section="stack-${g.title}">
        <h3 class="stack-title" data-type="heading">${g.title}</h3>
        <ul class="stack-items">
          ${g.items.map(skillItem).join('')}
        </ul>
        <p class="evidence" data-protect aria-live="polite" hidden></p>
      </div>
    `).join('');

    const linkRows = PROFILE.links.map((lk) => `
      <div class="contact-link-row">
        <a href="${lk.href}" ${lk.id==='phone' ? '' : 'target="_blank" rel="noopener noreferrer"'}>
          <span class="contact-link-key">${icon(lk.id)}<span data-type="copy">${lk.label}</span></span>
          <span class="contact-value" data-type="attr">${lk.value}</span>
        </a>
      </div>
    `).join('');

    crtContent.innerHTML = `
      <section class="hero-plate ${playPower && !reducedMotion.matches ? 'is-entering' : ''}" id="hero-plate" aria-label="Opening">
        <div class="hero-name-col">
          <h1 class="hero-name">
            <span class="hero-name-line is-single"><span data-type="copy">${PROFILE.nameLine1} ${PROFILE.nameLine2}</span><span class="term-cursor" data-style="${safeCursorStyle()}" aria-hidden="true"></span></span>
          </h1>
        </div>
        <div class="portrait-wrap">
          <span class="crop-tick crop-tl" aria-hidden="true"></span>
          <span class="crop-tick crop-tr" aria-hidden="true"></span>
          <span class="crop-tick crop-bl" aria-hidden="true"></span>
          <span class="crop-tick crop-br" aria-hidden="true"></span>
          <canvas id="portrait-canvas" role="img" aria-label="Portrait of Abhijit S."></canvas>
        </div>
        <button type="button" class="scroll-cue" id="btn-scroll-cue" aria-label="Scroll to profile">
          ${SVG_ARROW_DOWN}
        </button>
      </section>

      <section class="crt-section" id="sec-profile" data-section="profile">
        <h2 class="section-heading" data-type="heading">${PROFILE.introHeading}</h2>
        ${profile}
      </section>

      <section class="crt-section" id="sec-work" data-section="work">
        <h2 class="section-heading" data-type="heading">${PROFILE.workHeading}</h2>
        <p class="section-meta" data-type="body">${PROFILE.workMeta}</p>
        <div class="project-list">${projectCards}</div>
        ${archive}
      </section>

      <section class="crt-section" id="sec-stack" data-section="stack">
        <h2 class="section-heading" data-type="heading">${PROFILE.stackHeading}</h2>
        <p class="skill-proof" data-type="body" data-protect>Select an underlined skill to see where I used it.</p>
        <div class="stack-grid">${stackGroups}</div>
        ${processBlock}
      </section>

      <section class="crt-section" id="sec-contact" data-section="contact">
        <h2 class="section-heading" data-type="heading">${PROFILE.contactHeading}</h2>
        <h3 class="chapter-label" data-protect><span data-type="heading">${PROFILE.contactTitle}</span></h3>
        <div class="contact-box" data-type="box">
          ${isCreative ? `<span class="cb-edge cb-top" aria-hidden="true"></span><span class="cb-edge cb-right" aria-hidden="true"></span><span class="cb-edge cb-bottom" aria-hidden="true"></span><span class="cb-edge cb-left" aria-hidden="true"></span>` : ''}
          <div class="contact-email-row">${icon("email")}
            <a class="contact-email" href="mailto:${PROFILE.email}" data-type="heading">${PROFILE.email}</a>
            <button type="button" class="crt-btn" id="btn-copy-email">${icon("copy")} COPY</button>
          </div>
          <div class="contact-links">${linkRows}</div>
          <p class="contact-closing" data-type="body">${PROFILE.contactClosing}</p>
          <div class="contact-foot">
            <span data-protect>${icon("pin")} <span data-type="copy">${PROFILE.statusLine}</span><span class="term-cursor" data-style="${safeCursorStyle()}" aria-hidden="true" style="margin-left:8px;"></span></span>
            <button type="button" class="crt-btn" id="btn-top">↑ TOP</button>
          </div>
        </div>
        ${consoleBlock}
      </section>
    `;

    portraitEl = document.getElementById('portrait-canvas');
    syncPortrait();

    document.getElementById('btn-scroll-cue').addEventListener('click', () => {
      document.getElementById('sec-profile')?.scrollIntoView({ behavior: reducedMotion.matches ? 'instant' : 'smooth' });
    });
    document.getElementById('btn-top').addEventListener('click', () => {
      crtViewport.scrollTo({ top: 0, behavior: reducedMotion.matches ? 'instant' : 'smooth' });
    });
    document.getElementById('btn-copy-email').addEventListener('click', handleCopyEmail);

    crtContent.querySelectorAll('[data-open-slug]').forEach((a) => {
      a.addEventListener('click', (e) => {
        e.preventDefault();
        openProject(a.dataset.openSlug, true);
      });
    });

    if (isCreative) {
      crtContent.querySelectorAll('[data-card-slug]').forEach((card) => {
        card.addEventListener('click', (e) => {
          if (e.target.closest('a, button')) return;
          if (window.getSelection?.()?.toString().trim()) return;
          openProject(card.dataset.cardSlug, true);
        });
      });
    }
  }

  opening?.mount(state.cfg.checkpoint,playPower);
  if (state.route.view !== 'project') disposeContent = mountContent(crtViewport, openProject);
  typing.mount(crtContent, playPower ? crtPowerline : null);
  if (skipTyping) typing.revealAll();
  syncAllLayouts();
  scheduleCurvedPaint();

  if (playPower) runPowerOnFlicker();
}

function syncPortrait() {
  const custom = isCustomPhotoLoaded();
  document.querySelectorAll('input[data-key^="photo"]').forEach(input => {
    input.disabled = !custom;
  });
  // A pending photograph needs no placeholder processing or duplicate canvas paint.
  if (portraitPending && !custom) return;
  photoCanvas = renderProcessedPhoto(state.cfg);
  if (!portraitEl) return;
  portraitEl.setAttribute('aria-label', custom ? 'Local portrait preview' :
    photoCanvas instanceof HTMLImageElement ? 'Portrait of Abhijit S.' : 'Portrait silhouette');
  portraitEl.classList.toggle('portfolio-portrait', photoCanvas instanceof HTMLImageElement);
  portraitEl.width = photoCanvas.width;
  portraitEl.height = photoCanvas.height;
  const ctx = portraitEl.getContext('2d');
  ctx.drawImage(photoCanvas, 0, 0);
}

function syncProof() {
  if (!proofCanvasEl || state.route.view !== 'project') return;
  const proj = PROJECTS.find((p) => p.slug === state.route.slug) || PROJECTS[0];
  renderProjectDiagram(proofCanvasEl, proj, state.cfg, state.showColorPeek);
}

async function handleCopyEmail() {
  const btn = document.getElementById('btn-copy-email');
  try {
    await navigator.clipboard.writeText(PROFILE.email);
    crtViewport.dispatchEvent(new Event('emailcopied'));
    state.copiedEmail = true;
    if (btn) {
      btn.innerHTML = icon('check')+' COPIED';
      btn.classList.add('is-active');
    }
    setTimeout(() => {
      state.copiedEmail = false;
      if (btn) {
        btn.innerHTML = icon('copy')+' COPY';
        btn.classList.remove('is-active');
      }
      scheduleCurvedPaint();
    }, 1800);
  } catch {
    const address = crtContent.querySelector('.contact-email');
    if (address) window.getSelection()?.selectAllChildren(address);
    if (btn) btn.textContent = '[ SELECT ]';
  }
  scheduleCurvedPaint();
}

function runPowerOnFlicker() {
  if (reducedMotion.matches) return;
  crtPowerline.classList.remove('is-running');
  void crtPowerline.offsetWidth;
  crtPowerline.classList.add('is-running');
}

function runWipe(cb) {
  if (reducedMotion.matches) {
    cb();
    return;
  }
  crtWipe.classList.remove('is-wiping');
  void crtWipe.offsetWidth;
  crtWipe.classList.add('is-wiping');
  setTimeout(cb, 95);
}

function syncColorPeekUI() {
  const btn = document.getElementById('btn-color-peek');
  if (!btn) return;
  btn.textContent = state.showColorPeek ? 'PHOSPHOR' : 'FULL COLOR';
  btn.dataset.mode = state.showColorPeek ? 'color' : 'phosphor';
  btn.classList.toggle('is-active', state.showColorPeek);
}

function openProject(slug, saveHomeScroll = true, replaceHistory = false) {
  if (saveHomeScroll && state.route.view === 'home') {
    state.mainScrollTop = crtViewport.scrollTop;
    state.curvedHomeScrollTop = state.curvedScrollTop;
  }
  state.lastProjectSlug = slug;
  state.route = { view: 'project', slug };
  state.cfg.previewView = 'project';
  syncSegUI('previewView', 'project');
  const nextState = { fromHome: Boolean(history.state?.fromHome || saveHomeScroll), slug };
  if (replaceHistory) history.replaceState(nextState, '', `#project/${slug}`);
  else history.pushState(nextState, '', `#project/${slug}`);
  runWipe(() => renderView({ playPower: false }));
}

function returnExplicitlyToHome() {
  if (history.state?.fromHome) {
    history.back();
    return;
  }
  history.replaceState({}, '', '#');
  restoreHome();
}

function goBackToHome() {
  returnExplicitlyToHome();
}

function restoreHome() {
  state.route = { view: 'home', slug: null };
  state.cfg.previewView = 'home';
  syncSegUI('previewView', 'home');
  runWipe(() => {
    renderView({ playPower: false, skipTyping: false });
    crtViewport.scrollTo({ top: state.mainScrollTop, behavior: 'instant' });
    state.curvedScrollTop = state.curvedHomeScrollTop;
    typing.evaluate();
    if (state.lastProjectSlug) {
      const cardArrow = crtContent.querySelector(`[data-open-slug="${state.lastProjectSlug}"]`);
      cardArrow?.focus({ preventScroll: true });
    }
    scheduleCurvedPaint();
  });
}

window.addEventListener('popstate', () => {
  const next = parseHash();
  if (next.view === 'home' && state.route.view === 'project') {
    restoreHome();
  } else if (next.view === 'project') {
    state.route = next;
    state.cfg.previewView = 'project';
    syncSegUI('previewView', 'project');
    renderView({ playPower: false });
  }
});

// --- Aperture & Bezel3D Synchronization ---
function syncAllLayouts() {
  const rect = monitorWrap.getBoundingClientRect();
  const vw = Math.max(260, Math.round(rect.width));
  const vh = Math.max(260, Math.round(rect.height));

  if (bezel && bezel.ok) {
    const texChanged = screen2D.resize(
      computeMonitorLayout(vw, vh, state.cfg).aperture.w,
      computeMonitorLayout(vw, vh, state.cfg).aperture.h,
      window.innerWidth < 640 || window.innerHeight < 500 || state.cfg.previewDevice === 'phone',
      bezel.maxTexSize,
    );
    currentLayout = bezel.updateLayout(vw, vh, state.cfg, screen2D.canvas);
    if (texChanged && state.cfg.screenMode === 'curved') scheduleCurvedPaint();
    const rawGpu = bezel.rendererName || '';
    gpuStatusEl.textContent = isDev
      ? (rawGpu.includes('Arc') ? 'Intel Arc GPU (D3D11)' : rawGpu.replace(/^ANGLE \((.*)\)$/, '$1').slice(0, 38))
      : '3D bezel active';
    gpuStatusEl.title = rawGpu || '3D bezel active';
  } else {
    monitorWrap.classList.add('is-fallback');
    currentLayout = computeMonitorLayout(vw, vh, state.cfg);
    gpuStatusEl.textContent = isDev ? 'CSS fallback (WebGL unavailable)' : 'Compact CSS bezel';
    gpuStatusEl.title = 'WebGL unavailable — using CSS bezel';
  }

  if (!bezelRequested && !currentLayout.isPhone) {
    upgradeFrame().catch(() => {
      monitorWrap.classList.add('is-fallback');
      gpuStatusEl.textContent = 'CSS bezel';
    });
  }

  const ap = currentLayout.aperture;
  const rStyle = document.documentElement.style;
  rStyle.setProperty('--ap-x', `${ap.x}px`);
  rStyle.setProperty('--ap-y', `${ap.y}px`);
  rStyle.setProperty('--ap-w', `${ap.w}px`);
  rStyle.setProperty('--ap-h', `${ap.h}px`);
  rStyle.setProperty('--ap-r', `${ap.r}px`);

  monitorWrap.classList.toggle('has-mobile-chin', currentLayout.isPhone && state.cfg.showKnobs);

  // Position accessible HTML role="slider" overlays directly over projected 3D knobs
  const kRects = bezel?.getProjectedKnobRects?.();
  if (kRects && !currentLayout.isPhone && state.cfg.showKnobs) {
    const place = (el, r) => {
      el.style.display = 'block';
      el.style.left = `${r.x}px`;
      el.style.top = `${r.y}px`;
      el.style.width = `${r.w}px`;
      el.style.height = `${r.h}px`;
    };
    place(knobContrastEl, kRects.contrast);
    place(knobBrightnessEl, kRects.brightness);
  } else {
    knobContrastEl.style.display = 'none';
    knobBrightnessEl.style.display = 'none';
  }

  // Re-evaluate typing offsets after resize
  typing.evaluate();
}

function scheduleCurvedPaint() {
  if (!isCurvedActive()) return;
  if (rafCurvedId) return;
  rafCurvedId = requestAnimationFrame(() => {
    rafCurvedId = null;
    if (!currentLayout) return;
    screen2D.resize(currentLayout.aperture.w, currentLayout.aperture.h, currentLayout.isPhone, bezel.maxTexSize);
    state.curvedMaxScroll = screen2D.paint({
      cfg: state.cfg,
      pairing: activePairingMeta(),
      photoCanvas,
      route: state.route,
      scrollTop: state.curvedScrollTop,
      cursorOn: state.cursorOn,
      copiedEmail: state.copiedEmail,
      showColorPeek: state.showColorPeek,
      hoverAction: state.hoverAction,
    });
    bezel.markScreenDirty();
    bezel.render();
  });
}

// --- Wheel & Keyboard Forwarding Over Thick Bezel ---
monitorWrap.addEventListener('wheel', (e) => {
  if (e.ctrlKey || e.target.closest?.('.knob-hit')) return;
  if (e.target.closest?.('#crt-viewport') && !isCurvedActive()) return;
  e.preventDefault();
  if (isCurvedActive()) {
    state.curvedScrollTop = Math.max(0, Math.min(state.curvedMaxScroll, state.curvedScrollTop + e.deltaY));
    scheduleCurvedPaint();
  } else {
    const max = Math.max(0, crtViewport.scrollHeight - crtViewport.clientHeight);
    crtViewport.scrollTop = Math.max(0, Math.min(max, crtViewport.scrollTop + e.deltaY));
  }
}, { passive: false });

crtViewport.addEventListener('scroll', () => {
  // Clamp against macOS/trackpad negative/overscroll bounce
  const max = Math.max(0, crtViewport.scrollHeight - crtViewport.clientHeight);
  if (crtViewport.scrollTop < 0) crtViewport.scrollTop = 0;
  else if (crtViewport.scrollTop > max) crtViewport.scrollTop = max;
  typing.evaluate();
}, { passive: true });

window.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && !tuneDrawer.hidden) {
    e.preventDefault();
    closeTuneDrawer?.();
    return;
  }
  if (e.target.matches('input, select, textarea, button, a, [role="slider"]')) return;
  const page = crtViewport.clientHeight * 0.85;
  const delta = { Space: e.shiftKey ? -page : page, PageDown: page, PageUp: -page, ArrowDown: 80, ArrowUp: -80 }[e.code];
  if (delta !== undefined) {
    e.preventDefault();
    if (isCurvedActive()) {
      state.curvedScrollTop = Math.max(0, Math.min(state.curvedMaxScroll, state.curvedScrollTop + delta));
      scheduleCurvedPaint();
    } else {
      crtViewport.scrollTop += delta;
    }
  } else if (e.code === 'Home') {
    if (isCurvedActive()) { state.curvedScrollTop = 0; scheduleCurvedPaint(); }
    else crtViewport.scrollTop = 0;
  } else if (e.code === 'End') {
    if (isCurvedActive()) { state.curvedScrollTop = state.curvedMaxScroll; scheduleCurvedPaint(); }
    else crtViewport.scrollTop = crtViewport.scrollHeight;
  }
});

// Mode 2 raycasted UV click & hover handling
curvedHitSurface.addEventListener('pointermove', (e) => {
  if (!isCurvedActive()) return;
  const uv = bezel.raycastScreenUV(e.clientX, e.clientY);
  const hit = uv ? screen2D.hitTest(uv.u, uv.v) : null;
  const act = hit ? (hit.action === 'project' ? `proj:${hit.slug}` : hit.action) : null;
  if (act !== state.hoverAction) {
    state.hoverAction = act;
    curvedHitSurface.classList.toggle('is-pointer', Boolean(act));
    scheduleCurvedPaint();
  }
});
curvedHitSurface.addEventListener('click', (e) => {
  if (!isCurvedActive()) return;
  const uv = bezel.raycastScreenUV(e.clientX, e.clientY);
  const hit = uv ? screen2D.hitTest(uv.u, uv.v) : null;
  if (!hit) return;
  if (hit.action === 'project') openProject(hit.slug, true, false);
  else if (hit.action === 'link') {
    if (hit.slug.startsWith('tel:') || hit.slug.startsWith('mailto:')) location.href = hit.slug;
    else window.open(hit.slug, '_blank', 'noopener,noreferrer');
  }
  else if (hit.action === 'back') goBackToHome();
  else if (hit.action === 'copy') handleCopyEmail();
  else if (hit.action === 'peek') {
    state.showColorPeek = !state.showColorPeek;
    syncColorPeekUI();
    syncProof();
    scheduleCurvedPaint();
  }
});

// --- Working 3D Rotary Knob Sliders (Drag, Wheel, Keyboard) ---
function bindKnobSlider(el, key, min, max, step) {
  let dragStartY = null;
  let startVal = 1;
  const setVal = (v) => {
    const clamped = Math.max(min, Math.min(max, Math.round(v / step) * step));
    state.cfg[key] = clamped;
    applyCssVars();
    persistConfig();
    if (bezel?.ok) {
      bezel.updateKnobAngles(state.cfg);
      bezel.render();
    }
    syncProof();
    scheduleCurvedPaint();
  };
  el.addEventListener('pointerdown', (e) => {
    dragStartY = e.clientY;
    startVal = state.cfg[key];
    el.setPointerCapture(e.pointerId);
    e.preventDefault();
  });
  el.addEventListener('pointermove', (e) => {
    if (dragStartY === null) return;
    setVal(startVal + (dragStartY - e.clientY) * 0.0045);
  });
  const end = () => { dragStartY = null; };
  el.addEventListener('pointerup', end);
  el.addEventListener('pointercancel', end);
  el.addEventListener('wheel', (e) => {
    e.preventDefault();
    setVal(state.cfg[key] + (e.deltaY < 0 ? step * 2 : -step * 2));
  }, { passive: false });
  el.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowUp' || e.key === 'ArrowRight') { e.preventDefault(); setVal(state.cfg[key] + step * 2); }
    else if (e.key === 'ArrowDown' || e.key === 'ArrowLeft') { e.preventDefault(); setVal(state.cfg[key] - step * 2); }
  });
}
bindKnobSlider(knobContrastEl, 'contrast', 0.78, 1.25, 0.01);
bindKnobSlider(knobBrightnessEl, 'brightness', 0.72, 1.28, 0.01);

const cycleSteps = (key, stops) => {
  const cur = state.cfg[key];
  const next = stops.find((v) => v > cur + 0.02) ?? stops[0];
  state.cfg[key] = next;
  applyCssVars();
  persistConfig();
  bezel?.updateKnobAngles(state.cfg);
  bezel?.render();
  syncProof();
  scheduleCurvedPaint();
};
miniContrastBtn.addEventListener('click', () => cycleSteps('contrast', [0.88, 1.0, 1.15, 1.25]));
miniBrightnessBtn.addEventListener('click', () => cycleSteps('brightness', [0.84, 1.0, 1.14, 1.26]));

// --- 3-Tab [ TUNE ] Drawer Wiring ---
function buildTunerCards() {
  const palGrid = document.getElementById('palette-grid');
  palGrid.innerHTML = Object.values(PALETTES).map((p) => `
    <button type="button" class="palette-card ${state.cfg.paletteId === p.id ? 'is-active' : ''}" data-palette="${p.id}" style="background:${p.bg};color:${p.bright};border-color:${p.dim};">
      <div class="palette-swatches">
        <i style="background:${p.bright}"></i>
        <i style="background:${p.dim}"></i>
        <i style="background:${p.accent}"></i>
      </div>
      ${p.label}
    </button>
  `).join('');
  palGrid.querySelectorAll('[data-palette]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const p = PALETTES[btn.dataset.palette];
      state.cfg.paletteId = p.id;
      state.cfg.bg = p.bg;
      state.cfg.bright = p.bright;
      state.cfg.dim = p.dim;
      state.cfg.accent = p.accent;
      syncTunerControls();
      applyCssVars();
      persistConfig();
      syncAllLayouts();
      syncProof();
      scheduleCurvedPaint();
    });
  });

  const pairGrid = document.getElementById('pairing-grid');
  pairGrid.innerHTML = Object.values(FONT_PAIRINGS).map((pr) => `
    <button type="button" class="pair-card ${state.cfg.pairingId === pr.id ? 'is-active' : ''}" data-pairing="${pr.id}">
      <span class="pair-info"><strong>${pr.label}</strong><small>${pr.desc}</small></span>
      <span class="pair-sample" style="font-family:${pr.displayFamily}, monospace;font-weight:${pr.displayWeight};">Aa</span>
    </button>
  `).join('');
  pairGrid.querySelectorAll('[data-pairing]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const pr = FONT_PAIRINGS[btn.dataset.pairing];
      state.cfg.pairingId = pr.id;
      state.cfg.displayFamily = pr.displayFamily;
      state.cfg.bodyFamily = pr.bodyFamily;
      await ensureFontsLoaded();
      syncTunerControls();
      applyCssVars();
      persistConfig();
      typing.evaluate();
      scheduleCurvedPaint();
    });
  });

  const fillSel = (id) => {
    const sel = document.getElementById(id);
    sel.innerHTML = FONT_OPTIONS.map((f) => `<option value='${f.value}'>${f.label}</option>`).join('');
  };
  fillSel('sel-displayFamily');
  fillSel('sel-bodyFamily');
}

function fmtVal(key, v) {
  if (key.endsWith('Pct')) return `${Number(v).toFixed(1)}%`;
  if (key.endsWith('Px') || key.endsWith('Size') || key === 'cornerRadius' || key === 'scrubSpan') return `${Math.round(v)}px`;
  if (key === 'typingSpeed') return `${Math.round(v)} cps`;
  if (key === 'lineHeight' || key === 'photoContrast' || key === 'photoBrightness') return Number(v).toFixed(2);
  if (['bezelWarmth', 'glow', 'scanlines', 'vignette', 'sheen', 'photoTint', 'photoScanlines'].includes(key)) return `${Math.round(v * 100)}%`;
  return String(v);
}

function syncSegUI(segName, val) {
  document.querySelectorAll(`.seg-row[data-seg="${segName}"] .seg-btn`).forEach((b) => {
    b.classList.toggle('is-active', b.dataset.val === val);
  });
}

let speedPreviewTimer = null;
const SPEED_SAMPLE = 'Typing forward... and erasing back up.';

function runSpeedPreview() {
  const el = document.getElementById('speed-preview-text');
  if (!el) return;
  if (speedPreviewTimer) {
    clearTimeout(speedPreviewTimer);
    speedPreviewTimer = null;
  }
  if (reducedMotion.matches) {
    el.textContent = SPEED_SAMPLE;
    return;
  }
  const cps = Math.max(25, state.cfg.typingSpeed || DEFAULT_CONFIG.typingSpeed);
  const ms = 1000 / cps;
  let i = 0;
  let dir = 1;
  el.textContent = '';

  const step = () => {
    i += dir;
    el.textContent = SPEED_SAMPLE.slice(0, Math.max(0, Math.min(SPEED_SAMPLE.length, i)));
    if (dir === 1 && i >= SPEED_SAMPLE.length) {
      dir = -1;
      speedPreviewTimer = setTimeout(step, 420);
      return;
    }
    if (dir === -1 && i <= 0) {
      dir = 1;
      speedPreviewTimer = setTimeout(step, 260);
      return;
    }
    speedPreviewTimer = setTimeout(step, ms);
  };
  step();
}

function syncTunerControls() {
  document.querySelectorAll('#tune-drawer input[data-key], #tune-drawer select[data-key]').forEach((el) => {
    const k = el.dataset.key;
    el.value = state.cfg[k];
    const lbl = document.getElementById(`val-${k}`);
    if (lbl) lbl.textContent = fmtVal(k, state.cfg[k]);
  });
  const qLbl = document.getElementById('val-typingSpeed-quick');
  if (qLbl) qLbl.textContent = fmtVal('typingSpeed', state.cfg.typingSpeed);
  document.getElementById('chk-showKnobs').checked = Boolean(state.cfg.showKnobs);
  syncSegUI('screenMode', state.cfg.screenMode);
  syncScreenModeGuard();
  syncSegUI('cursorStyle', state.cfg.cursorStyle);
  syncSegUI('previewDevice', state.cfg.previewDevice);
  syncSegUI('previewView', state.cfg.previewView);
  document.querySelectorAll('[data-palette]').forEach((b) => b.classList.toggle('is-active', b.dataset.palette === state.cfg.paletteId));
  document.querySelectorAll('[data-pairing]').forEach((b) => b.classList.toggle('is-active', b.dataset.pairing === state.cfg.pairingId));
}

function syncCheckpointUI() {
  const isCp1 = state.cfg.checkpoint === 'cp1';
  if (cpTrigger) {
    cpTrigger.textContent = isCp1 ? '→ v2' : '↩ CP1';
    cpTrigger.classList.toggle('is-cp1', isCp1);
  }
  if (cpStatusLabel) {
    cpStatusLabel.textContent = isCp1 ? 'CP1 active (saved)' : 'Creative v2 active';
  }
  if (cpToggleBtn) {
    cpToggleBtn.textContent = isCp1 ? '→ Use Creative v2' : '↩ Revert CP1';
  }
}

function switchCheckpoint(targetCp) {
  const preset = targetCp === 'cp1' ? CHECKPOINT_CP1 : CHECKPOINT_CREATIVE;
  const keepDev = state.cfg.previewDevice;
  const keepView = state.cfg.previewView;
  state.cfg = {
    ...cloneConfig(preset),
    previewDevice: keepDev,
    previewView: keepView,
  };
  persistConfig();
  syncTunerControls();
  applyCssVars();
  renderView({ playPower: false, skipTyping: false });
  syncPortrait();
  syncProof();
  syncAllLayouts();
  runSpeedPreview();
  scheduleCurvedPaint();
}

let closeTuneDrawer = null;

function wireTuner() {
  const toggleDrawer = (open) => {
    if (open && !showTuner) return;
    const wasOpen = !tuneDrawer.hidden;
    tuneDrawer.hidden = !open;
    if (tuneScrim) tuneScrim.hidden = !open;
    stage.classList.toggle('is-tuning', open);
    tuneTrigger.setAttribute('aria-expanded', String(open));
    if (open) {
      runSpeedPreview();
      requestAnimationFrame(() => tuneClose.focus({ preventScroll: true }));
    } else {
      if (speedPreviewTimer) { clearTimeout(speedPreviewTimer); speedPreviewTimer = null; }
      if (wasOpen) tuneTrigger.focus({ preventScroll: true });
    }
    // Re-sync 3D bezel after stage padding shifts!
    requestAnimationFrame(() => syncAllLayouts());
    setTimeout(() => syncAllLayouts(), 260);
  };
  closeTuneDrawer = () => toggleDrawer(false);
  tuneTrigger.addEventListener('click', () => toggleDrawer(tuneDrawer.hidden));
  tuneClose.addEventListener('click', () => toggleDrawer(false));
  tuneScrim?.addEventListener('click', () => toggleDrawer(false));

  const handleCpToggle = () => switchCheckpoint(state.cfg.checkpoint === 'cp1' ? 'creative' : 'cp1');
  cpTrigger?.addEventListener('click', handleCpToggle);
  cpToggleBtn?.addEventListener('click', handleCpToggle);

  document.querySelectorAll('.tune-tab').forEach((tab) => {
    tab.addEventListener('click', () => {
      document.querySelectorAll('.tune-tab').forEach((t) => {
        const on = t === tab;
        t.classList.toggle('is-active', on);
        t.setAttribute('aria-selected', String(on));
      });
      document.querySelectorAll('.tune-panel').forEach((p) => {
        p.hidden = p.dataset.panel !== tab.dataset.tab;
      });
    });
  });

  document.querySelectorAll('#tune-drawer input[data-key], #tune-drawer select[data-key]').forEach((el) => {
    el.addEventListener('input', async () => {
      const k = el.dataset.key;
      state.cfg[k] = el.type === 'range' ? parseFloat(el.value) : el.value;
      if (k === 'displayFamily' || k === 'bodyFamily') await ensureFontsLoaded();
      // Sync duplicate typingSpeed sliders and labels cleanly
      document.querySelectorAll(`#tune-drawer input[data-key="${k}"]`).forEach((peer) => {
        if (peer !== el) peer.value = state.cfg[k];
      });
      const lbl = document.getElementById(`val-${k}`);
      if (lbl) lbl.textContent = fmtVal(k, state.cfg[k]);
      if (k === 'typingSpeed') {
        const qLbl = document.getElementById('val-typingSpeed-quick');
        if (qLbl) qLbl.textContent = fmtVal(k, state.cfg[k]);
        runSpeedPreview();
      }
      applyCssVars();
      persistConfig();
      if (['borderDesktopPct', 'borderTopPct', 'borderMobilePx', 'bezelWarmth', 'recessDepth', 'cornerRadius', 'bg', 'sheen'].includes(k)) {
        syncAllLayouts();
      }
      if (k.startsWith('photo')) syncPortrait();
      if (['bg', 'bright', 'dim', 'scanlines'].includes(k)) syncProof();
      if (k === 'scrubSpan') typing.evaluate();
      scheduleCurvedPaint();
    });
  });

  document.getElementById('chk-showKnobs').addEventListener('change', (e) => {
    state.cfg.showKnobs = e.target.checked;
    persistConfig();
    syncAllLayouts();
    scheduleCurvedPaint();
  });

  document.querySelectorAll('.seg-row .seg-btn').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const seg = btn.parentElement.dataset.seg;
      const val = btn.dataset.val;
      if (seg === 'screenMode') {
        if (val === 'curved' && isPhoneScreenGuard()) return;
        if (!isPhoneScreenGuard()) state.savedCurvedOnDesktop = val === 'curved';
      }
      state.cfg[seg] = val;
      syncSegUI(seg, val);
      if (seg === 'previewView') {
        if (val === 'project' && state.route.view !== 'project') openProject(PROJECTS[0].slug, true);
        else if (val === 'home' && state.route.view !== 'home') goBackToHome();
        return;
      }
      if (seg === 'screenMode') {
        if (val === 'curved') {
          state.curvedScrollTop = crtViewport.scrollTop;
          await ensureFontsLoaded();
        } else {
          crtViewport.scrollTo({ top: state.curvedScrollTop, behavior: 'instant' });
          typing.evaluate();
        }
      }
      applyCssVars();
      if (seg === 'screenMode') opening?.mount(state.cfg.checkpoint);
      if (seg === 'screenMode' && val === 'curved' && currentLayout && bezel?.ok) {
        screen2D.resize(currentLayout.aperture.w, currentLayout.aperture.h, currentLayout.isPhone, bezel.maxTexSize);
        state.curvedMaxScroll = screen2D.paint({
          cfg: state.cfg,
          pairing: activePairingMeta(),
          photoCanvas,
          route: state.route,
          scrollTop: state.curvedScrollTop,
          cursorOn: state.cursorOn,
          copiedEmail: state.copiedEmail,
          showColorPeek: state.showColorPeek,
          hoverAction: state.hoverAction,
        });
      }
      if (seg === 'screenMode' || seg === 'cursorStyle') persistConfig();
      syncAllLayouts();
      if (val === 'curved') bezel?.markScreenDirty?.();
      bezel?.render?.();
      scheduleCurvedPaint();
    });
  });

  document.getElementById('photo-file').addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    await loadLocalPhoto(file);
    syncPortrait();
    scheduleCurvedPaint();
  });
  document.getElementById('photo-reset').addEventListener('click', () => {
    resetPhoto();
    document.getElementById('photo-file').value = '';
    syncPortrait();
    scheduleCurvedPaint();
  });

  document.getElementById('btn-replay-power').addEventListener('click', () => {
    crtViewport.scrollTo({ top: 0, behavior: 'instant' });
    state.curvedScrollTop = 0;
    runPowerOnFlicker();
  });
  document.getElementById('btn-replay-type').addEventListener('click', () => {
    typing.resetToStart();
  });

  document.getElementById('tune-replay').addEventListener('click', () => {
    persistConfig();
    toggleDrawer(false);
    // Replay clean visitor opening from Home top with all current customized settings!
    state.route = { view: 'home', slug: null };
    state.cfg.previewView = 'home';
    state.mainScrollTop = 0;
    state.curvedScrollTop = 0;
    state.curvedHomeScrollTop = 0;
    history.replaceState({}, '', '#');
    syncSegUI('previewView', 'home');
    crtViewport.scrollTo({ top: 0, behavior: 'instant' });
    renderView({ playPower: true, skipTyping: false });
    typing.resetToStart();
  });

  document.getElementById('tune-reset').addEventListener('click', () => {
    opening?.reset();
    try { window.localStorage.removeItem(STORAGE_KEY); } catch {}
    state.cfg = cloneConfig(DEFAULT_CONFIG);
    state.savedCurvedOnDesktop = false;
    state.route = { view: 'home', slug: null };
    state.mainScrollTop = 0;
    state.curvedScrollTop = 0;
    state.curvedHomeScrollTop = 0;
    history.replaceState({}, '', '#');
    crtViewport.scrollTo({ top: 0, behavior: 'instant' });
    syncTunerControls();
    applyCssVars();
    renderView({ playPower: false, skipTyping: false });
    syncPortrait();
    syncProof();
    syncAllLayouts();
    runSpeedPreview();
    scheduleCurvedPaint();
  });

  document.getElementById('tune-copy').addEventListener('click', async (e) => {
    const btn = e.currentTarget;
    const config = exportableConfig(state.cfg);
    const json = JSON.stringify(opening ? { ...config, opening: opening.settings() } : config, null, 2);
    exportFallback.value = json;
    try {
      await navigator.clipboard.writeText(json);
      exportFallback.hidden = true;
      btn.textContent = 'Copied!';
      setTimeout(() => { btn.textContent = 'Copy Config'; }, 1600);
    } catch {
      exportFallback.hidden = false;
      exportFallback.focus();
      exportFallback.select();
      btn.textContent = 'Select JSON';
    }
  });
}

async function ensureFontsLoaded() {
  if (!document.fonts?.load) return;
  const fams = [
    `400 16px ${state.cfg.bodyFamily}`,
    `500 16px ${state.cfg.bodyFamily}`,
    `${activePairingMeta().singleWeightDisplay ? 400 : 700} 32px ${state.cfg.displayFamily}`,
  ];
  await Promise.allSettled(fams.map((f) => document.fonts.load(f)));
}

function listenDprChange() {
  if (activeDprMedia) activeDprMedia.removeEventListener('change', onDprChange);
  activeDprMedia = window.matchMedia(`(resolution: ${window.devicePixelRatio}dppx)`);
  activeDprMedia.addEventListener('change', onDprChange);
}
function onDprChange() {
  syncAllLayouts();
  scheduleCurvedPaint();
  listenDprChange();
}

// --- Boot ---
// Compact screens use HTML controls and the CSS frame. Keep the GPU bundle
// out of their loading path, including when a phone starts sideways.
let bezelRequested = false;
async function upgradeFrame() {
  if (bezelRequested || currentLayout?.isPhone) return;
  bezelRequested = true;
  const { Bezel3D } = await import('./bezel3d.js');
  bezel = new Bezel3D(
    bezelCanvas,
    () => {
      monitorWrap.classList.add('is-fallback');
      gpuStatusEl.textContent = isDev ? 'WebGL context lost (CSS fallback)' : 'Compact CSS bezel';
      // Ensure flat HTML typing positions stay fresh if Curved 3D dropped to fallback
      typing.evaluate();
    },
    () => {
      monitorWrap.classList.remove('is-fallback');
      syncAllLayouts();
      scheduleCurvedPaint();
    },
  );

  if (bezel.ok) {
    monitorWrap.classList.remove('is-fallback');
    syncAllLayouts();
    scheduleCurvedPaint();
  }
}

async function boot() {
  const portraitReady = loadPortfolioPortrait();
  if (showTuner) buildTunerCards();
  {
    if (previewOpening) state.cfg.screenMode = 'flat';
    opening = createOpening(() => {
      if (state.cfg.checkpoint === 'cp1') switchCheckpoint('creative');
      crtViewport.scrollTop = 0;
      if (state.route.view !== 'home') {
        state.route = { view: 'home', slug: null };
        state.cfg.previewView = 'home';
        history.replaceState({}, '', '#');
        syncSegUI('previewView', 'home');
        renderView({ playPower: false });
      } else {
        opening.mount(state.cfg.checkpoint);
        typing.evaluate();
      }
    },previewOpening,state.cfg.screenMode);
  }
  if (showTuner) wireTuner();
  syncTunerControls();
  applyCssVars();
  if (previewOpening) {
    document.querySelector('[data-tab="character"]').click();
    if (innerWidth > 720) tuneTrigger.click();
  }

  // Render immediately with fallbacks, then refresh cleanly once self-hosted fonts finish loading
  renderView({ playPower: true });
  portraitReady.then(() => {
    portraitPending = false;
    if (!isCustomPhotoLoaded()) {
      syncPortrait();
      scheduleCurvedPaint();
    }
  });
  await ensureFontsLoaded();
  bezel?.refreshBadgeTexture?.();
  typing.evaluate();
  syncAllLayouts();
  scheduleCurvedPaint();

  syncVisualViewport();
  if (window.visualViewport) {
    window.visualViewport.addEventListener('resize', syncVisualViewport, { passive: true });
    window.visualViewport.addEventListener('scroll', syncVisualViewport, { passive: true });
  }
  window.addEventListener('focusin', (e) => {
    const vv = window.visualViewport;
    if (vv && e.target?.matches?.('input, select, textarea') && window.innerHeight - vv.height > 120) {
      setTimeout(() => e.target.scrollIntoView({ block: 'center', behavior: 'nearest' }), 120);
    }
  });

  // Gentle cursor blink for Mode 2 Curved 3D compare
  setInterval(() => {
    if (isCurvedActive() && !reducedMotion.matches && !document.hidden) {
      state.cursorOn = !state.cursorOn;
      scheduleCurvedPaint();
    }
  }, 530);

  const ro = new ResizeObserver(() => {
    const guarded = isPhoneScreenGuard();
    if (guarded !== lastPhoneGuard) {
      lastPhoneGuard = guarded;
      if (guarded && state.cfg.screenMode === 'curved') {
        state.savedCurvedOnDesktop = true;
        state.cfg.screenMode = 'flat';
        applyCssVars();
        syncSegUI('screenMode', 'flat');
        opening?.mount(state.cfg.checkpoint);
        typing.evaluate();
      } else if (!guarded && state.savedCurvedOnDesktop && state.cfg.screenMode === 'flat') {
        state.cfg.screenMode = 'curved';
        applyCssVars();
        syncSegUI('screenMode', 'curved');
        opening?.mount(state.cfg.checkpoint);
      } else {
        syncScreenModeGuard();
      }
    }
    syncAllLayouts();
    scheduleCurvedPaint();
  });
  ro.observe(monitorWrap);
  listenDprChange();
}

boot();
