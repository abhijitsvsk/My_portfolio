// Default state, AA-verified green palettes, curated OFL font pairings,
// composited WCAG contrast math, and safe JSON config serialization.

export const PALETTES = {
  ibmSage: {
    id: 'ibmSage',
    label: 'IBM 5151 Sage',
    bg: '#0E1511',
    bright: '#98E6AF',
    dim: '#6EB884',
    accent: '#C9F7D6',
    note: 'Calibrated to real etched 5151 glass + powdery sage-mint phosphor.',
  },
  p31Phosphor: {
    id: 'p31Phosphor',
    label: 'P31 Mint',
    bg: '#06110A',
    bright: '#7CFFA0',
    dim: '#58C478',
    accent: '#C2FFD2',
    note: 'Higher-energy vintage IBM P31 phosphor green.',
  },
  calmRoom: {
    id: 'calmRoom',
    label: 'Calm Dark-Room',
    bg: '#0B120E',
    bright: '#9CE0B0',
    dim: '#6CAE80',
    accent: '#D2F2DB',
    note: 'Lower glare for long reading sessions (AA-lifted dim token).',
  },
  classicHacker: {
    id: 'classicHacker',
    label: 'Classic Hacker',
    bg: '#030A05',
    bright: '#2CFF64',
    dim: '#4EC26C',
    accent: '#A9FFBE',
    note: 'Electric terminal green (opt-in; keep glow restrained).',
  },
};

// All fonts are self-hosted SIL OFL 1.1 under ./assets/fonts/
// Single-weight display faces explicitly forbid faux-bold in CSS/Canvas.
export const FONT_PAIRINGS = {
  ibmClassic: {
    id: 'ibmClassic',
    label: 'IBM Classic',
    desc: 'Full-weight IBM Plex Mono',
    displayFamily: '"IBM Plex Mono"',
    displayWeight: 700,
    displayScale: 1.0,
    displayTracking: '0.015em',
    displayStep: 0,
    bodyFamily: '"IBM Plex Mono"',
    bodyWeight: 400,
    bodyScale: 1.0,
    singleWeightDisplay: false,
  },
  mainframe3270: {
    id: 'mainframe3270',
    label: 'Mainframe 3270',
    desc: 'IBM 3270 vector + Plex Mono',
    displayFamily: '"IBM 3270"',
    displayWeight: 400,
    displayScale: 1.18,
    displayTracking: '0.02em',
    displayStep: 0,
    bodyFamily: '"IBM Plex Mono"',
    bodyWeight: 400,
    bodyScale: 1.0,
    singleWeightDisplay: true,
  },
  crispPixel: {
    id: 'crispPixel',
    label: 'Crisp Pixel',
    desc: 'Departure Mono (11px grid) + Plex',
    displayFamily: '"Departure Mono"',
    displayWeight: 400,
    displayScale: 1.0,
    displayTracking: '0.01em',
    displayStep: 11,
    bodyFamily: '"IBM Plex Mono"',
    bodyWeight: 400,
    bodyScale: 1.0,
    singleWeightDisplay: true,
  },
  nostalgicVt: {
    id: 'nostalgicVt',
    label: 'Nostalgic VT',
    desc: 'VT323 (optical scale) + Plex Mono',
    displayFamily: '"VT323"',
    displayWeight: 400,
    displayScale: 1.38,
    displayTracking: '0.045em',
    displayStep: 0,
    bodyFamily: '"IBM Plex Mono"',
    bodyWeight: 400,
    bodyScale: 1.0,
    singleWeightDisplay: true,
  },
};

export const FONT_OPTIONS = [
  { value: '"IBM Plex Mono"', label: 'IBM Plex Mono', singleWeight: false, step: 0 },
  { value: '"IBM 3270"', label: 'IBM 3270', singleWeight: true, step: 0 },
  { value: '"Departure Mono"', label: 'Departure Mono (11px)', singleWeight: true, step: 11 },
  { value: '"VT323"', label: 'VT323 (CRT)', singleWeight: true, step: 0 },
];

export const STORAGE_KEY = 'crt-portfolio-tune-v2';

// Checkpoint 1 snapshot: exact pre-creative user-tuned state (1-click revert target).
export const CHECKPOINT_CP1 = {
  checkpoint: 'cp1',
  borderDesktopPct: 3,
  borderTopPct: 4,
  borderMobilePx: 14,
  bezelWarmth: 0.55,
  recessDepth: 28,
  cornerRadius: 22,
  showKnobs: true,
  screenMode: 'flat',
  paletteId: 'p31Phosphor',
  bg: PALETTES.p31Phosphor.bg,
  bright: PALETTES.p31Phosphor.bright,
  dim: PALETTES.p31Phosphor.dim,
  accent: PALETTES.p31Phosphor.accent,
  brightness: 1.0,
  contrast: 1.0,
  glow: 0.35,
  scanlines: 0.08,
  vignette: 0.32,
  sheen: 0.05,
  pairingId: 'crispPixel',
  displayFamily: FONT_PAIRINGS.crispPixel.displayFamily,
  bodyFamily: FONT_PAIRINGS.crispPixel.bodyFamily,
  nameSize: 64,
  headingSize: 28,
  projectTitleSize: 34,
  skillHeaderSize: 22,
  bodySize: 16,
  metaSize: 13,
  lineHeight: 1.6,
  photoTint: 0.68,
  photoContrast: 1.06,
  photoBrightness: 1.02,
  photoScanlines: 0.14,
  photoPixelate: 1,
  cursorStyle: '_',
  typingSpeed: 68,
  scrubSpan: 180,
};

// Creative v2 preset: classic IBM 5151 proportions, distinct 11px-grid hierarchy, clean glass.
export const CHECKPOINT_CREATIVE = {
  checkpoint: 'creative',
  borderDesktopPct: 6.4,
  borderTopPct: 7.6,
  borderMobilePx: 16,
  bezelWarmth: 0.62,
  recessDepth: 32,
  cornerRadius: 24,
  showKnobs: true,
  screenMode: 'flat',
  paletteId: 'p31Phosphor',
  bg: PALETTES.p31Phosphor.bg,
  bright: PALETTES.p31Phosphor.bright,
  dim: PALETTES.p31Phosphor.dim,
  accent: PALETTES.p31Phosphor.accent,
  brightness: 0.95,
  contrast: 1.03,
  glow: 0.32,
  scanlines: 0.07,
  vignette: 0.28,
  sheen: 0.035,
  pairingId: 'crispPixel',
  displayFamily: FONT_PAIRINGS.crispPixel.displayFamily,
  bodyFamily: FONT_PAIRINGS.crispPixel.bodyFamily,
  nameSize: 66,
  headingSize: 22,
  projectTitleSize: 44,
  skillHeaderSize: 22,
  bodySize: 16,
  metaSize: 13,
  lineHeight: 1.62,
  photoTint: 0.68,
  photoContrast: 1.06,
  photoBrightness: 1.02,
  photoScanlines: 0.14,
  photoPixelate: 1,
  cursorStyle: '_',
  typingSpeed: 40,
  scrubSpan: 180,
};

export const DEFAULT_CONFIG = {
  ...CHECKPOINT_CREATIVE,
  previewDevice: 'desktop',
  previewView: 'home',
};

export function cloneConfig(cfg = DEFAULT_CONFIG) {
  return { ...cfg };
}

// Export sanitizer: omits ephemeral runtime flags / photo blobs / filenames.
export function exportableConfig(cfg) {
  const {
    previewDevice,
    previewView,
    ...persisted
  } = cfg;
  return persisted;
}

const VALID_SCREEN_MODES = new Set(['flat', 'curved']);
const VALID_CHECKPOINTS = new Set(['creative', 'cp1']);
export const VALID_CURSOR_STYLES = new Set(['_', '█', '|']);
const HEX_COLOR_RE = /^#[0-9a-fA-F]{6}$/;
const FONT_VALUES = new Set(FONT_OPTIONS.map((o) => o.value));

const NUMERIC_BOUNDS = {
  borderDesktopPct: [3, 13],
  borderTopPct: [4, 14],
  borderMobilePx: [6, 28],
  bezelWarmth: [0, 1],
  recessDepth: [12, 48],
  cornerRadius: [6, 38],
  brightness: [0.72, 1.28],
  contrast: [0.78, 1.25],
  glow: [0, 1],
  scanlines: [0, 0.22],
  vignette: [0, 0.65],
  sheen: [0, 0.12],
  nameSize: [34, 96],
  headingSize: [18, 44],
  projectTitleSize: [20, 50],
  skillHeaderSize: [15, 32],
  bodySize: [13, 22],
  metaSize: [11, 17],
  lineHeight: [1.3, 1.95],
  photoTint: [0, 1],
  photoContrast: [0.75, 1.5],
  photoBrightness: [0.75, 1.35],
  photoScanlines: [0, 0.4],
  photoPixelate: [0, 5],
  typingSpeed: [25, 150],
  scrubSpan: [90, 320],
};

// Strict sanitizer for untrusted localStorage JSON (enums, hex format, finite clamped ranges, own props only).
export function sanitizeConfig(raw, base = DEFAULT_CONFIG) {
  const out = cloneConfig(base);
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out;
  const hasOwn = Object.prototype.hasOwnProperty;
  const allowedKeys = Object.keys(exportableConfig(base));

  for (const k of allowedKeys) {
    if (!hasOwn.call(raw, k)) continue;
    const v = raw[k];

    if (k in NUMERIC_BOUNDS) {
      if (typeof v === 'number' && Number.isFinite(v)) {
        const [min, max] = NUMERIC_BOUNDS[k];
        out[k] = Math.max(min, Math.min(max, v));
      }
      continue;
    }
    if (k === 'showKnobs') {
      if (typeof v === 'boolean') out[k] = v;
      continue;
    }
    if (k === 'screenMode') {
      if (typeof v === 'string' && VALID_SCREEN_MODES.has(v)) out[k] = v;
      continue;
    }
    if (k === 'checkpoint') {
      if (typeof v === 'string' && VALID_CHECKPOINTS.has(v)) out[k] = v;
      continue;
    }
    if (k === 'cursorStyle') {
      if (typeof v === 'string' && VALID_CURSOR_STYLES.has(v)) out[k] = v;
      continue;
    }
    if (k === 'paletteId') {
      if (typeof v === 'string' && hasOwn.call(PALETTES, v)) out[k] = v;
      continue;
    }
    if (k === 'pairingId') {
      if (typeof v === 'string' && hasOwn.call(FONT_PAIRINGS, v)) out[k] = v;
      continue;
    }
    if (k === 'displayFamily' || k === 'bodyFamily') {
      if (typeof v === 'string' && FONT_VALUES.has(v)) out[k] = v;
      continue;
    }
    if (k === 'bg' || k === 'bright' || k === 'dim' || k === 'accent') {
      if (typeof v === 'string' && HEX_COLOR_RE.test(v)) out[k] = v.toUpperCase();
    }
  }
  return out;
}

// --- Color & WCAG 2.1 composited contrast helpers ---

export function hexToRgb(hex) {
  const clean = String(hex || '#000000').replace('#', '').trim();
  const full = clean.length === 3
    ? clean.split('').map((c) => c + c).join('')
    : clean.padEnd(6, '0').slice(0, 6);
  const n = parseInt(full, 16);
  if (Number.isNaN(n)) return [0, 0, 0];
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export function rgbToHex([r, g, b]) {
  const cl = (v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0');
  return `#${cl(r)}${cl(g)}${cl(b)}`;
}

function srgbToLinear(c) {
  const s = Math.max(0, Math.min(255, c)) / 255;
  return s <= 0.04045 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
}

export function relativeLuminance(rgb) {
  const [r, g, b] = rgb;
  return 0.2126 * srgbToLinear(r) + 0.7152 * srgbToLinear(g) + 0.0722 * srgbToLinear(b);
}

export function contrastRatio(rgbA, rgbB) {
  const l1 = relativeLuminance(rgbA);
  const l2 = relativeLuminance(rgbB);
  const hi = Math.max(l1, l2);
  const lo = Math.min(l1, l2);
  return (hi + 0.05) / (lo + 0.05);
}

// Alpha-composite src RGB (0–255) at alpha (0–1) over dst RGB.
export function compositeOver(dstRgb, srcRgb, alpha) {
  return [
    srcRgb[0] * alpha + dstRgb[0] * (1 - alpha),
    srcRgb[1] * alpha + dstRgb[1] * (1 - alpha),
    srcRgb[2] * alpha + dstRgb[2] * (1 - alpha),
  ];
}

// Anchored-black-floor knob math: avoids CSS filter: brightness() contrast()
// which collapses text contrast below WCAG AA and breaks position: fixed.
export function applyKnobColors(cfg) {
  const bg = hexToRgb(cfg.bg);
  const bright = hexToRgb(cfg.bright);
  const dim = hexToRgb(cfg.dim);
  const accent = hexToRgb(cfg.accent);
  const b = cfg.brightness;
  const c = cfg.contrast;

  const liftBg = (rgb) => {
    // Brightness nudges background slightly while keeping deep floor dark.
    const delta = (b - 1) * 18;
    return rgb.map((v) => Math.max(0, Math.min(44, v + delta)));
  };
  const adjBg = liftBg(bg);

  const adjFg = (rgb) => rgb.map((v, i) => {
    const scaled = adjBg[i] + (v - adjBg[i]) * c;
    const lifted = scaled * (0.9 + (b - 1) * 0.45 + 0.1);
    return Math.max(0, Math.min(255, lifted));
  });

  return {
    bgRgb: adjBg,
    brightRgb: adjFg(bright),
    dimRgb: adjFg(dim),
    accentRgb: adjFg(accent),
    bgHex: rgbToHex(adjBg),
    brightHex: rgbToHex(adjFg(bright)),
    dimHex: rgbToHex(adjFg(dim)),
    accentHex: rgbToHex(adjFg(accent)),
  };
}

// Computes worst-case center reading-band contrast matching locked overlay order:
//   scanlines (black @ cfg.scanlines) -> sheen (white @ cfg.sheen)
// Outer vignette is deliberately confined outside reading bounds.
export function computeCompositedContrast(cfg) {
  const c = applyKnobColors(cfg);
  const black = [0, 0, 0];
  const white = [255, 255, 255];

  const applyLayers = (baseRgb) => {
    const afterScan = compositeOver(baseRgb, black, cfg.scanlines);
    return compositeOver(afterScan, white, cfg.sheen);
  };

  const bgComp = applyLayers(c.bgRgb);
  const brightComp = applyLayers(c.brightRgb);
  const dimComp = applyLayers(c.dimRgb);

  return {
    brightRatio: contrastRatio(brightComp, bgComp),
    dimRatio: contrastRatio(dimComp, bgComp),
    passBright: contrastRatio(brightComp, bgComp) >= 4.5,
    passDim: contrastRatio(dimComp, bgComp) >= 4.5,
  };
}

export function snapPixelSize(px, step) {
  if (!step || step <= 1) return Math.round(px);
  return Math.max(step, Math.round(px / step) * step);
}
