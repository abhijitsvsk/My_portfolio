// Shared 3-stop duotone photo pipeline (avoids sickly "zombie green" skin tones).
// The portfolio PNG is already graded. Only temporary uploads need the photo filters.

const MAX_DIM = 640;

let sourceCanvas = null;      // original normalized color canvas (max 640px)
let processedCanvas = null;   // filtered output canvas shared by Mode 1 & Mode 2
let activeObjectUrl = null;
let hasCustomPhoto = false;
let portfolioPortrait = null;

export async function loadPortfolioPortrait() {
  const image = new Image();
  image.src = new URL('../assets/portrait.png', import.meta.url).href;
  try {
    await image.decode();
    portfolioPortrait = image;
  } catch {
    // Leave the silhouette available if the asset is offline or corrupt.
    return false;
  }
  return true;
}

function buildPlaceholderSource() {
  const w = 480;
  const h = 580;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');

  // Quiet dark archival plate backdrop (no flashy egg spotlight)
  const bg = ctx.createLinearGradient(0, 0, w, h);
  bg.addColorStop(0, '#2C332F');
  bg.addColorStop(0.55, '#1B201D');
  bg.addColorStop(1, '#101412');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // Subtle registration crosshair & concentric calibration arcs
  ctx.strokeStyle = 'rgba(208, 224, 213, 0.14)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(w / 2, 40);
  ctx.lineTo(w / 2, h - 108);
  ctx.moveTo(44, h * 0.42);
  ctx.lineTo(w - 44, h * 0.42);
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(w / 2, h * 0.41, 132, 0, Math.PI * 2);
  ctx.stroke();

  // Crisp editorial portrait silhouette outline (flat archival plate, not glossy oval)
  ctx.strokeStyle = 'rgba(220, 236, 224, 0.52)';
  ctx.lineWidth = 2;
  ctx.fillStyle = 'rgba(130, 152, 138, 0.16)';

  // Shoulders arc
  ctx.beginPath();
  ctx.moveTo(96, h - 118);
  ctx.quadraticCurveTo(106, h * 0.62, w / 2, h * 0.62);
  ctx.quadraticCurveTo(w - 106, h * 0.62, w - 96, h - 118);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Head ring
  ctx.beginPath();
  ctx.arc(w / 2, h * 0.39, 64, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Clean subtle photographic grain
  const img = ctx.getImageData(0, 0, w, h);
  const d = img.data;
  let seed = 4219;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  for (let i = 0; i < d.length; i += 4) {
    const n = (rand() - 0.5) * 12;
    d[i] = Math.max(0, Math.min(255, d[i] + n));
    d[i + 1] = Math.max(0, Math.min(255, d[i + 1] + n));
    d[i + 2] = Math.max(0, Math.min(255, d[i + 2] + n));
  }
  ctx.putImageData(img, 0, 0);

  return c;
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function lerpRgb(c1, c2, t) {
  return [
    lerp(c1[0], c2[0], t),
    lerp(c1[1], c2[1], t),
    lerp(c1[2], c2[2], t),
  ];
}

// 3-stop archival phosphor duotone:
//   shadow #0D1610 -> neutral-sage midtone #4F8A62 -> mint-cream highlight #CBEED4
const STOP_LOW = [13, 22, 16];
const STOP_MID = [79, 138, 98];
const STOP_HIGH = [203, 238, 212];

export function initPhoto() {
  if (!sourceCanvas) sourceCanvas = buildPlaceholderSource();
  if (!processedCanvas) processedCanvas = document.createElement('canvas');
  return processedCanvas;
}

export function isCustomPhotoLoaded() {
  return hasCustomPhoto;
}

export async function loadLocalPhoto(file) {
  if (!file || !file.type.startsWith('image/')) return false;
  if (activeObjectUrl) {
    URL.revokeObjectURL(activeObjectUrl);
    activeObjectUrl = null;
  }
  const url = URL.createObjectURL(file);
  activeObjectUrl = url;
  try {
    let bitmap;
    if (typeof createImageBitmap === 'function') {
      bitmap = await createImageBitmap(file);
    } else {
      bitmap = await new Promise((resolve, reject) => {
        const img = new Image();
        img.onload = () => resolve(img);
        img.onerror = reject;
        img.src = url;
      });
    }
    const iw = bitmap.width || bitmap.naturalWidth;
    const ih = bitmap.height || bitmap.naturalHeight;
    const scale = Math.min(1, MAX_DIM / Math.max(iw, ih));
    const tw = Math.max(1, Math.round(iw * scale));
    const th = Math.max(1, Math.round(ih * scale));
    const c = document.createElement('canvas');
    c.width = tw;
    c.height = th;
    c.getContext('2d').drawImage(bitmap, 0, 0, tw, th);
    if (typeof bitmap.close === 'function') bitmap.close();
    sourceCanvas = c;
    hasCustomPhoto = true;
    return true;
  } finally {
    // Source pixels are safely copied to sourceCanvas; revoke blob URL immediately.
    if (activeObjectUrl) {
      URL.revokeObjectURL(activeObjectUrl);
      activeObjectUrl = null;
    }
  }
}

export function resetPhoto() {
  sourceCanvas = buildPlaceholderSource();
  hasCustomPhoto = false;
}

export function renderProcessedPhoto(cfg) {
  if (portfolioPortrait && !hasCustomPhoto) return portfolioPortrait;
  if (!sourceCanvas || !processedCanvas) initPhoto();
  const sw = sourceCanvas.width;
  const sh = sourceCanvas.height;

  // Optional pixelation downscale -> crisp nearest-neighbor upscale (no ctx.filter dependency!)
  const pxStep = Math.max(0, Math.round(cfg.photoPixelate || 0));
  const workW = pxStep > 0 ? Math.max(28, Math.round(sw / (1 + pxStep * 1.4))) : sw;
  const workH = pxStep > 0 ? Math.max(28, Math.round(sh / (1 + pxStep * 1.4))) : sh;

  const work = document.createElement('canvas');
  work.width = workW;
  work.height = workH;
  const wctx = work.getContext('2d', { willReadFrequently: true });
  wctx.drawImage(sourceCanvas, 0, 0, workW, workH);

  const img = wctx.getImageData(0, 0, workW, workH);
  const d = img.data;
  const tint = Math.max(0, Math.min(1, cfg.photoTint));
  const contrast = cfg.photoContrast;
  const brightness = cfg.photoBrightness;

  for (let i = 0; i < d.length; i += 4) {
    let r = d[i];
    let g = d[i + 1];
    let b = d[i + 2];

    // Perceived luminance (0..1)
    let lum = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
    // Gentle brightness + contrast + subtle S-curve lift so shadows stay expressive
    lum = (lum - 0.5) * contrast + 0.5;
    lum = Math.max(0, Math.min(1, lum * brightness));
    lum = lum * lum * (3 - 2 * lum) * 0.38 + lum * 0.62;

    const duo = lum < 0.52
      ? lerpRgb(STOP_LOW, STOP_MID, lum / 0.52)
      : lerpRgb(STOP_MID, STOP_HIGH, (lum - 0.52) / 0.48);

    const mono = lum * 255;
    d[i] = Math.round(lerp(mono, duo[0], tint));
    d[i + 1] = Math.round(lerp(mono, duo[1], tint));
    d[i + 2] = Math.round(lerp(mono, duo[2], tint));
  }
  wctx.putImageData(img, 0, 0);

  processedCanvas.width = sw;
  processedCanvas.height = sh;
  const pctx = processedCanvas.getContext('2d');
  pctx.imageSmoothingEnabled = pxStep === 0;
  pctx.drawImage(work, 0, 0, sw, sh);

  // Subtle horizontal CRT scanlines painted onto the portrait plate itself
  const sl = Math.max(0, Math.min(0.45, cfg.photoScanlines || 0));
  if (sl > 0.005) {
    pctx.fillStyle = `rgba(4, 12, 7, ${sl.toFixed(3)})`;
    for (let y = 0; y < sh; y += 3) {
      pctx.fillRect(0, y, sw, 1);
    }
  }
  return processedCanvas;
}

import { applyKnobColors } from './config.js';

// Generates a crisp sample project proof screenshot (either green CRT or original color peek).
export function drawProjectProof(canvas, project, cfg, showColor) {
  const isCreative = cfg.checkpoint !== 'cp1';
  const w = canvas.width;
  const h = canvas.height;
  const ctx = canvas.getContext('2d');
  const cols = applyKnobColors(cfg);
  const accent = showColor ? project.shotAccent : cols.brightHex;
  const bg = showColor ? '#10151C' : cols.bgHex;
  const dim = showColor ? '#8FA1B3' : cols.dimHex;
  const fg = showColor ? '#E8EEF5' : cols.accentHex;
  const tintRgba = (a) => `rgba(${Math.round(cols.brightRgb[0])}, ${Math.round(cols.brightRgb[1])}, ${Math.round(cols.brightRgb[2])}, ${a})`;

  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // Header bar
  ctx.strokeStyle = dim;
  ctx.lineWidth = 2;
  ctx.strokeRect(16, 16, w - 32, h - 32);
  ctx.fillStyle = showColor ? '#1A2330' : tintRgba(0.08);
  ctx.fillRect(17, 17, w - 34, 34);

  ctx.fillStyle = accent;
  ctx.font = '600 13px "IBM Plex Mono", monospace';
  ctx.fillText(`${project.file}  //  ${showColor ? 'COLOR PEEK' : 'PHOSPHOR VIEW'}`, 32, 39);

  const midY = isCreative ? h * 0.52 : h * 0.53;
  if (project.shotKind === 'transfer') {
    const boxH = isCreative ? 112 : 148;
    const boxY = Math.round(midY - boxH / 2);
    ctx.strokeStyle = fg;
    ctx.strokeRect(56, boxY, 150, boxH);
    ctx.strokeRect(w - 206, boxY, 150, boxH);
    ctx.fillStyle = fg;
    ctx.fillText('LAPTOP', 102, boxY + 34);
    ctx.fillText('PHONE', w - 156, boxY + 34);
    ctx.fillStyle = dim;
    ctx.fillText('PAIR DEVICES', 68, boxY + 74);
    ctx.fillText('RECEIVE', w - 184, boxY + 74);
    ctx.strokeStyle = accent;
    ctx.setLineDash([7, 6]);
    ctx.beginPath();
    ctx.moveTo(206, midY);
    ctx.lineTo(w - 206, midY);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = accent;
    ctx.fillText('DIRECT LAN LINK', w / 2 - 64, midY - 12);
  } else if (project.shotKind === 'policy') {
    const rows = [
      ['PAY-104', 'LLM: RETRY', 'RULE: PASS', accent],
      ['PAY-109', 'LLM: RETRY', 'RULE: BLOCK', showColor ? '#F06A6A' : fg],
      ['PAY-117', 'LLM: WAIT', 'RULE: PASS', dim],
      ['PAY-122', 'LLM: RETRY', 'RULE: REVIEW', showColor ? '#E8B84B' : accent],
    ];
    const step = isCreative ? 32 : 42;
    const startY = isCreative ? 82 : 104;
    const rowH = isCreative ? 26 : 32;
    rows.forEach((r, idx) => {
      const y = startY + idx * step;
      ctx.strokeStyle = tintRgba(0.24);
      ctx.strokeRect(48, y - rowH + 10, w - 96, rowH);
      ctx.fillStyle = fg;
      ctx.fillText(r[0], 66, y - 1);
      ctx.fillStyle = dim;
      ctx.fillText(r[1], 190, y - 1);
      ctx.fillStyle = r[3];
      ctx.fillText(r[2], w - 210, y - 1);
    });
  } else {
    const rows = [
      ['PROMPTS TESTED', '150'],
      ['NO-SKILL CASES', '71 / 75 skipped correctly'],
      ['P95 LATENCY', '2.97 ms · 8,000 CPU runs']
    ];
    rows.forEach(([label,value],i)=>{
      const y = (isCreative ? 84 : 100) + i * (isCreative ? 42 : 58);
      ctx.fillStyle = dim;
      ctx.fillText(label, 40, y, 192);
      ctx.fillStyle = accent;
      ctx.fillText(value, 244, y, w - 285);
    });
  }

  ctx.fillStyle = dim;
  ctx.font = '400 11px "IBM Plex Mono", monospace';
  ctx.fillText(project.shotLabel, 32, h - 28);
  if (!showColor && cfg.scanlines > 0.01) {
    ctx.fillStyle = `rgba(4, 12, 7, ${(cfg.scanlines * 1.4).toFixed(3)})`;
    for (let y = 0; y < h; y += 3) ctx.fillRect(0, y, w, 1);
  }
}
