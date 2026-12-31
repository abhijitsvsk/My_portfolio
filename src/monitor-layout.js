// Read CSS safe-area insets safely (defaults to 0). Subtract any padding already
// applied by #monitor-shell so we never double-pad notched phones.
function readExtraSafeInsets() {
  if (typeof window === 'undefined' || !document.documentElement) {
    return { top: 0, right: 0, bottom: 0, left: 0, sab: 0 };
  }
  const cs = getComputedStyle(document.documentElement);
  const px = (elStyle, prop) => {
    const v = parseFloat(elStyle.getPropertyValue(prop));
    return Number.isFinite(v) && v > 0 ? Math.round(v) : 0;
  };
  const sat = px(cs, '--sat');
  const sar = px(cs, '--sar');
  const sal = px(cs, '--sal');
  const chin = document.getElementById('mobile-chin');
  const chinPadBot = chin ? (parseFloat(getComputedStyle(chin).paddingBottom) || 0) : 0;
  const sab = Math.max(px(cs, '--sab'), Math.round(chinPadBot));
  const shell = document.getElementById('monitor-shell');
  const scs = shell ? getComputedStyle(shell) : null;
  const spTop = scs ? (parseFloat(scs.paddingTop) || 0) : 0;
  const spRight = scs ? (parseFloat(scs.paddingRight) || 0) : 0;
  const spLeft = scs ? (parseFloat(scs.paddingLeft) || 0) : 0;
  const spBot = scs ? (parseFloat(scs.paddingBottom) || 0) : 0;
  return {
    top: Math.max(0, Math.round(sat - spTop)),
    right: Math.max(0, Math.round(sar - spRight)),
    bottom: Math.max(0, Math.round(sab - spBot)),
    left: Math.max(0, Math.round(sal - spLeft)),
    sab,
  };
}

// Compute outer/recess/aperture layout in CSS pixels matching IBM-5150.jpg proportions.
export function computeMonitorLayout(vw, vh, cfg) {
  // Base phone/compact mode on window dimensions (not squeezed container width when
  // left-docked TUNE opens on 768x1024 tablets), while keeping phone preview & landscape phones compact.
  const isPhone = (typeof window !== 'undefined'
    ? (window.innerWidth < 640 || window.innerHeight < 500)
    : (vw < 640 || vh < 500)) || cfg.previewDevice === 'phone';
  const showDesktopStrip = !isPhone && cfg.showKnobs;
  const showPhoneChin = isPhone && cfg.showKnobs;
  const safe = readExtraSafeInsets();

  if (isPhone) {
    const maxB = vh < 420 ? 10 : 28;
    const b = Math.max(6, Math.min(maxB, cfg.borderMobilePx));
    const chinSafe = showPhoneChin ? safe.sab : safe.bottom;
    const chinH = showPhoneChin ? 44 + safe.sab : safe.bottom;
    const padL = b + safe.left;
    const padR = b + safe.right;
    const padT = b + safe.top;
    const x = padL;
    const y = padT;
    const w = Math.max(180, vw - padL - padR);
    const h = Math.max(160, vh - padT - b - chinH);
    const r = Math.max(6, Math.min(cfg.cornerRadius, 22, Math.min(w, h) * 0.08));
    return {
      isPhone: true,
      vw,
      vh,
      outerLeft: padL,
      outerRight: padR,
      outerTop: padT,
      outerBottom: b + chinH,
      stripWidth: 0,
      chinHeight: chinH,
      safeInsets: safe,
      aperture: { x, y, w, h, r },
      recess: {
        x: Math.max(2, padL - Math.max(2, b * 0.55)),
        y: Math.max(2, padT - Math.max(2, b * 0.55)),
        w: vw - Math.max(4, (padL - Math.max(2, b * 0.55)) + (padR - Math.max(2, b * 0.55))),
        h: vh - Math.max(4, (padT - Math.max(2, b * 0.55)) + b * 0.45) - (showPhoneChin ? Math.max(6, chinSafe) : safe.bottom),
        r: Math.max(8, r + 4),
      },
      badgeRect: null,
      knobContrast: null,
      knobBrightness: null,
    };
  }

  // Desktop IBM 5151 proportions:
  // measured side ~6.5–7.1%, brow ~9.7%, chin ~11.4%, right control strip ~15.5% of recess.
  const sidePct = Math.max(3, Math.min(13, cfg.borderDesktopPct)) / 100;
  const topPct = Math.max(4, Math.min(14, cfg.borderTopPct)) / 100;
  const outerLeft = Math.round(vw * sidePct);
  const outerRight = Math.round(vw * sidePct * 0.92);
  const outerTop = Math.round(vh * topPct);
  const outerBottom = Math.round(vh * topPct * 1.16);

  const recX = outerLeft;
  const recY = outerTop;
  const recW = Math.max(280, vw - outerLeft - outerRight);
  const recH = Math.max(280, vh - outerTop - outerBottom);

  const stripW = showDesktopStrip
    ? Math.round(Math.max(84, Math.min(138, recW * 0.135)))
    : 0;
  const ridgeGap = showDesktopStrip ? 14 : 0;
  const gutterBottom = 14;
  const bezelInnerPad = 14;

  const apX = recX + bezelInnerPad;
  const apY = recY + bezelInnerPad;
  const apW = Math.max(240, recW - stripW - ridgeGap - bezelInnerPad * 2);
  const apH = Math.max(240, recH - gutterBottom - bezelInnerPad * 1.45);
  const apR = Math.max(6, Math.min(cfg.cornerRadius, 38, Math.min(apW, apH) * 0.08));

  let badgeRect = null;
  let knobContrast = null;
  let knobBrightness = null;

  if (showDesktopStrip) {
    const sx = recX + recW - stripW;
    const scx = sx + stripW / 2;
    const badgeMaxH = Math.max(28, recH * 0.26);
    const badgeSize = Math.round(Math.min(stripW * 0.64, badgeMaxH, 68));
    const badgeY = recH >= 480 ? recY + recH * 0.16 : recY + Math.max(10, recH * 0.12);
    badgeRect = {
      x: scx - badgeSize / 2,
      y: badgeY,
      w: badgeSize,
      h: badgeSize,
    };
    const badgeBottom = badgeY + badgeSize;
    const usableTop = badgeBottom + 16;
    const usableBot = recY + recH - 12;
    const usableH = Math.max(40, usableBot - usableTop);
    const minGap = 10;
    // Guarantee collar diameters (2 * 1.16 * r) never collide even on short viewports.
    const maxRByH = (usableH - minGap) / (4 * 1.16);
    const maxRByW = Math.min(stripW, recH) * 0.24;
    const kr = Math.max(8, Math.round(Math.min(maxRByW, maxRByH, 24)));
    const collarD = 2 * 1.16 * kr;
    const desiredTopC = recY + recH * 0.66;
    const desiredBotC = recY + recH * 0.81;
    let k1y = desiredTopC;
    let k2y = desiredBotC;
    if (k2y - k1y < collarD + minGap) {
      const span = collarD + minGap;
      const mid = Math.max(usableTop + span / 2, Math.min(usableBot - span / 2, (desiredTopC + desiredBotC) / 2));
      k1y = mid - span / 2;
      k2y = mid + span / 2;
    }
    if (k2y + collarD / 2 > usableBot) {
      const shift = (k2y + collarD / 2) - usableBot;
      k1y -= shift;
      k2y -= shift;
    }
    if (k1y - collarD / 2 < usableTop) {
      const shift = usableTop - (k1y - collarD / 2);
      k1y += shift;
      k2y = Math.min(recY + recH - collarD / 2, k2y + shift);
    }
    knobContrast = { cx: scx, cy: Math.round(k1y), r: kr };
    knobBrightness = { cx: scx, cy: Math.round(k2y), r: kr };
  }

  return {
    isPhone: false,
    vw,
    vh,
    outerLeft,
    outerRight,
    outerTop,
    outerBottom,
    stripWidth: stripW,
    chinHeight: 0,
    aperture: { x: apX, y: apY, w: apW, h: apH, r: apR },
    recess: { x: recX, y: recY, w: recW, h: recH, r: Math.max(12, apR + 8) },
    badgeRect,
    knobContrast,
    knobBrightness,
  };
}
