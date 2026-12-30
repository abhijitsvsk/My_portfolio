// Authentic IBM 5151-inspired procedural 3D monitor bezel in Three.js r180.
// Uses PerspectiveCamera (1 world unit = 1 CSS px at z = 0), lofted rounded-rect
// BufferGeometry rings (z >= 0, normalized [0,1] UVs), on-demand rendering,
// projected Box3 knob rects for accessible HTML sliders, and a bowed Mode 2
// CRT mesh (toneMapped: false, SRGBColorSpace, generateMipmaps: false).

import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

const PI = Math.PI;

// Build a hollow rounded-rect lofted ring from a list of concentric sections:
// each section = { x, y, w, h, r, z, uScale? }.
// Outer-to-inner loops sit strictly forward (z >= 0) with normalized UVs.
function buildHollowLoft(outerRings, innerRings, samples = 10) {
  // We connect consecutive rings by building a flat annular mesh between ring A and ring B.
  const ptsPerRing = 4 * (samples + 1);
  const positions = [];
  const uvs = [];
  const indices = [];

  const allRings = [...outerRings, ...innerRings];
  // Compute total bounding box for normalized [0,1] UVs (no world-unit tiling!).
  let maxW = 1;
  let maxH = 1;
  for (const r of allRings) {
    maxW = Math.max(maxW, Math.abs(r.x) * 2 + r.w);
    maxH = Math.max(maxH, Math.abs(r.y) * 2 + r.h);
  }

  for (let ri = 0; ri < allRings.length; ri++) {
    const { x = 0, y = 0, w, h, r, z = 0 } = allRings[ri];
    const cr = Math.max(0, Math.min(r, w / 2 - 0.5, h / 2 - 0.5));
    for (let q = 0; q < 4; q++) {
      for (let k = 0; k <= samples; k++) {
        const ang = (q + k / samples) * (PI / 2);
        const sx = q === 0 || q === 3 ? 1 : -1;
        const sy = q < 2 ? 1 : -1;
        const px = x + sx * (w / 2 - cr) + cr * Math.cos(ang);
        const py = y + sy * (h / 2 - cr) + cr * Math.sin(ang);
        positions.push(px, py, z);
        uvs.push(0.5 + px / maxW, 0.5 + py / maxH);
      }
    }
  }

  for (let ri = 0; ri < allRings.length - 1; ri++) {
    const baseA = ri * ptsPerRing;
    const baseB = (ri + 1) * ptsPerRing;
    for (let i = 0; i < ptsPerRing; i++) {
      const i2 = (i + 1) % ptsPerRing;
      const a = baseA + i;
      const b = baseA + i2;
      const c = baseB + i;
      const d = baseB + i2;
      // Front-facing CCW winding toward +Z:
      // At θ=0: (b-a) = +Y tangent, (c-a) = -X inward -> (+Y) × (-X) = +Z!
      indices.push(a, b, c, b, d, c);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

// Create a solid rounded rectangle plate at z (for flat putty recess strip / backing).
function buildRoundedPlate(x, y, w, h, r, z, depth = 4) {
  const cr = Math.max(0, Math.min(r, w / 2 - 0.5, h / 2 - 0.5));
  const hw = w / 2;
  const hh = h / 2;
  const shape = new THREE.Shape();
  shape.moveTo(-hw + cr, -hh);
  shape.lineTo(hw - cr, -hh);
  shape.quadraticCurveTo(hw, -hh, hw, -hh + cr);
  shape.lineTo(hw, hh - cr);
  shape.quadraticCurveTo(hw, hh, hw - cr, hh);
  shape.lineTo(-hw + cr, hh);
  shape.quadraticCurveTo(-hw, hh, -hw, hh - cr);
  shape.lineTo(-hw, -hh + cr);
  shape.quadraticCurveTo(-hw, -hh, -hw + cr, -hh);
  const geo = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false, curveSegments: 10 });
  // Normalize UVs to [0,1]
  const uvAttr = geo.attributes.uv;
  for (let i = 0; i < uvAttr.count; i++) {
    uvAttr.setXY(i, (uvAttr.getX(i) + hw) / w, (uvAttr.getY(i) + hh) / h);
  }
  uvAttr.needsUpdate = true;
  geo.translate(x, y, z);
  return geo;
}

// Molded ABS plastic subtle grain texture (color variance + roughness map).
function makePlasticGrain(size = 256) {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  const img = ctx.createImageData(size, size);
  let seed = 1981;
  const rand = () => {
    seed = (seed * 48271) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  for (let i = 0; i < img.data.length; i += 4) {
    const v = 236 + Math.round((rand() - 0.5) * 18);
    img.data[i] = v;
    img.data[i + 1] = v - 1;
    img.data[i + 2] = v - 3;
    img.data[i + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 2);
  tex.colorSpace = THREE.NoColorSpace;
  return tex;
}

// Subtle procedural studio light-card environment via PMREMGenerator (zero HDR fetch).
function makeStudioEnv(renderer) {
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envScene = new THREE.Scene();
  envScene.background = new THREE.Color('#8e8b82');

  const topPanel = new THREE.Mesh(
    new THREE.PlaneGeometry(18, 12),
    new THREE.MeshBasicMaterial({ color: new THREE.Color(1.75, 1.72, 1.66), side: THREE.DoubleSide }),
  );
  topPanel.position.set(0, 7.5, 4);
  topPanel.lookAt(0, 0, 0);
  envScene.add(topPanel);

  const sideFill = new THREE.Mesh(
    new THREE.PlaneGeometry(12, 10),
    new THREE.MeshBasicMaterial({ color: new THREE.Color(1.1, 1.08, 1.02), side: THREE.DoubleSide }),
  );
  sideFill.position.set(-10, 1, 7);
  sideFill.lookAt(0, 0, 0);
  envScene.add(sideFill);

  const rightWarm = new THREE.Mesh(
    new THREE.PlaneGeometry(10, 10),
    new THREE.MeshBasicMaterial({ color: new THREE.Color(0.95, 0.9, 0.8), side: THREE.DoubleSide }),
  );
  rightWarm.position.set(10, -2, 6);
  rightWarm.lookAt(0, 0, 0);
  envScene.add(rightWarm);

  const rt = pmrem.fromScene(envScene, 0.04);
  pmrem.dispose();
  envScene.traverse((o) => {
    if (o.geometry) o.geometry.dispose();
    if (o.material) o.material.dispose();
  });
  return rt.texture;
}

// IBM 5151-inspired square recessed badge texture:
// striped ABHIJIT mark + 3 stacked left-aligned lines.
function makeBadgeTexture(lineTop = 'ABHIJIT', subLines = ['Personal', 'Portfolio']) {
  const s = 256;
  const c = document.createElement('canvas');
  c.width = s;
  c.height = s;
  const ctx = c.getContext('2d');

  // Silver-putty brushed plate matching real 5151 badge
  const g = ctx.createLinearGradient(0, 0, s, s);
  g.addColorStop(0, '#D7D2C6');
  g.addColorStop(1, '#BEB7A7');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, s, s);

  // Thin dark recessed hairline border
  ctx.strokeStyle = '#554E42';
  ctx.lineWidth = 6;
  ctx.strokeRect(10, 10, s - 20, s - 20);

  // Striped horizontal IBM-nod wordmark at top
  ctx.fillStyle = '#25231E';
  ctx.font = '700 44px "IBM Plex Mono", monospace';
  ctx.textBaseline = 'top';
  ctx.fillText(lineTop, 28, 32);
  // Thin putty stripes cutting across wordmark
  ctx.fillStyle = '#CBC5B7';
  for (let y = 38; y < 74; y += 7) {
    ctx.fillRect(26, y, s - 52, 2.2);
  }

  // Hairline rule under mark
  ctx.fillStyle = '#4B453B';
  ctx.fillRect(26, 94, s - 52, 2.5);

  // Stacked left-aligned lines (evoking Personal / Computer / Display)
  ctx.fillStyle = '#2D2A24';
  ctx.font = '600 28px "IBM Plex Mono", monospace';
  const rows = [subLines[0] || 'Personal', subLines[1] || 'Portfolio', 'Display'];
  rows.forEach((line, idx) => {
    ctx.fillText(line, 28, 114 + idx * 38);
  });

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

// Knob front cap icon textures:
// Contrast = left-dark / right-white split circle.
// Brightness = hollow ring with radial sunburst ticks.
function makeKnobCapTexture(kind) {
  const s = 256;
  const c = document.createElement('canvas');
  c.width = s;
  c.height = s;
  const ctx = c.getContext('2d');
  const cx = s / 2;
  const cy = s / 2;

  ctx.fillStyle = '#181A18';
  ctx.fillRect(0, 0, s, s);

  // Subtle recessed dark-plastic ring groove
  ctx.strokeStyle = '#333633';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.arc(cx, cy, s * 0.42, 0, PI * 2);
  ctx.stroke();

  if (kind === 'contrast') {
    const r = s * 0.25;
    ctx.strokeStyle = '#ECEAE2';
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#ECEAE2';
    ctx.beginPath();
    ctx.arc(cx, cy, r - 2, -PI / 2, PI / 2);
    ctx.closePath();
    ctx.fill();
  } else {
    const r = s * 0.14;
    ctx.strokeStyle = '#ECEAE2';
    ctx.lineWidth = 9;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, PI * 2);
    ctx.stroke();
    ctx.lineCap = 'round';
    ctx.lineWidth = 8;
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * PI * 2;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * (r + 16), cy + Math.sin(a) * (r + 16));
      ctx.lineTo(cx + Math.cos(a) * (r + 34), cy + Math.sin(a) * (r + 34));
      ctx.stroke();
    }
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

// Build a ridged knurled black IBM 5151 knob (fluted cylinder + glossy front cap).
function buildKnob(kind) {
  const group = new THREE.Group();
  const radius = 22;
  const depth = 16;

  // Outer fluted body
  const fluteGeo = new THREE.CylinderGeometry(radius * 0.94, radius, depth, 28, 1);
  // Subtle rib displacement along circumference for authentic knurling
  const pos = fluteGeo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const r = Math.hypot(x, z);
    if (r > radius * 0.5) {
      const a = Math.atan2(z, x);
      const rib = 1 + Math.sin(a * 14) * 0.045;
      pos.setX(i, x * rib);
      pos.setZ(i, z * rib);
    }
  }
  fluteGeo.computeVertexNormals();
  fluteGeo.rotateX(PI / 2);

  const bodyMat = new THREE.MeshStandardMaterial({
    color: '#191B19',
    roughness: 0.42,
    metalness: 0.08,
  });
  const body = new THREE.Mesh(fluteGeo, bodyMat);
  body.position.z = depth / 2;
  group.add(body);

  // Subtle machined collar base
  const collar = new THREE.Mesh(
    new THREE.CylinderGeometry(radius * 1.12, radius * 1.16, 4, 28).rotateX(PI / 2),
    new THREE.MeshStandardMaterial({ color: '#111211', roughness: 0.6 }),
  );
  collar.position.z = 2;
  group.add(collar);

  // Icon cap
  const cap = new THREE.Mesh(
    new THREE.CircleGeometry(radius * 0.84, 32),
    new THREE.MeshStandardMaterial({
      map: makeKnobCapTexture(kind),
      roughness: 0.34,
      metalness: 0.05,
    }),
  );
  cap.position.z = depth + 0.3;
  group.add(cap);

  return group;
}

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

// Compute cream outer vs warmer putty-tan inner cavity colors matching IBM-5150.jpg (~22% drop, warmer R-B).
function computeBezelColors(warmth = 0.55) {
  const t = Math.max(0, Math.min(1, warmth));
  const lerpHex = (a, b, k) => {
    const ca = new THREE.Color(a);
    const cb = new THREE.Color(b);
    return ca.lerp(cb, k);
  };
  return {
    outer: lerpHex('#EAE8E2', '#DBD5C8', t),     // clean off-white <-> aged warm ivory
    putty: lerpHex('#C8C3B7', '#AEA592', t),     // ~22% darker warmer putty-tan cavity
    overhang: lerpHex('#6A6254', '#504532', t),  // deep top overhang shadow shelf
    sideSlope: lerpHex('#ABA394', '#928773', t), // beveled side/bottom walls
  };
}

  // Subtle overhead studio lighting matching IBM-5150.jpg
  // Soft rounded inner cavity shadow texture (Creative v2: replaces straight overhang bar!)
  function makeCavityShadowTexture() {
    const s = 512;
    const c = document.createElement('canvas');
    c.width = s;
    c.height = s;
    const ctx = c.getContext('2d');
    ctx.clearRect(0, 0, s, s);
    const topG = ctx.createLinearGradient(0, 0, 0, s * 0.11);
    topG.addColorStop(0, 'rgba(34, 26, 14, 0.52)');
    topG.addColorStop(0.5, 'rgba(44, 34, 20, 0.18)');
    topG.addColorStop(1, 'rgba(44, 34, 20, 0)');
    ctx.fillStyle = topG;
    ctx.fillRect(0, 0, s, s * 0.11);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  // Tactile debossed tick ring & soft contact AO shadow under each rotary knob (Creative v2).
  function makeKnobBaseDecalTexture() {
    const s = 256;
    const c = document.createElement('canvas');
    c.width = s;
    c.height = s;
    const ctx = c.getContext('2d');
    ctx.clearRect(0, 0, s, s);
    const cx = s / 2;
    const cy = s / 2;
    // Soft ambient-occlusion shadow halo extending cleanly outside the 1.16*kr collar (decalSize = 3.8*kr -> collar = 78.2 texels)
    const ao = ctx.createRadialGradient(cx + 7, cy + 12, 66, cx + 7, cy + 12, 108);
    ao.addColorStop(0, 'rgba(28, 22, 12, 0.44)');
    ao.addColorStop(0.55, 'rgba(38, 30, 18, 0.19)');
    ao.addColorStop(1, 'rgba(38, 30, 18, 0)');
    ctx.fillStyle = ao;
    ctx.beginPath();
    ctx.arc(cx + 7, cy + 12, 108, 0, PI * 2);
    ctx.fill();
    // 11 debossed hairline dial tick marks strictly outside the 78.2-texel collar (r0=86 .. r1=114 -> ~10px visible ticks!)
    for (let i = 0; i <= 10; i++) {
      const a = -PI * 0.5 + ((i - 5) / 5) * 2.15;
      const major = i === 0 || i === 5 || i === 10;
      const r0 = major ? 85 : 88;
      const r1 = major ? 114 : 107;
      ctx.strokeStyle = major ? 'rgba(54, 46, 34, 0.68)' : 'rgba(66, 58, 44, 0.42)';
      ctx.lineWidth = major ? 3.5 : 2.2;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0);
      ctx.lineTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1);
      ctx.stroke();
    }
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    return tex;
  }

// Subtle glass specular overlay texture for Mode 2 Curved 3D screen.
function makeGlassSheenTexture(includeDots = false) {
  const w = 512;
  const h = 384;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, w, h);

  // Broad soft diagonal studio reflection across upper glass
  const g = ctx.createLinearGradient(w * 0.12, 0, w * 0.72, h * 0.72);
  g.addColorStop(0, 'rgba(225, 245, 232, 0.20)');
  g.addColorStop(0.32, 'rgba(225, 245, 232, 0.06)');
  g.addColorStop(0.7, 'rgba(225, 245, 232, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);

  // Keep fluorescent diffuser dots strictly on CP1 rollback mode (clean glass in Creative v2).
  if (includeDots) {
    ctx.fillStyle = 'rgba(235, 248, 240, 0.13)';
    for (let row = 0; row < 2; row++) {
      for (let col = 0; col < 5; col++) {
        ctx.beginPath();
        ctx.ellipse(w * 0.72 + col * 15, h * 0.16 + row * 18 + col * 2.5, 4.5, 2.0, -0.18, 0, PI * 2);
        ctx.fill();
      }
    }
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export class Bezel3D {
  constructor(canvas, onContextLost, onContextRestored) {
    this.canvas = canvas;
    this.wrap = canvas.closest('#monitor-wrap');
    this.ok = false;
    this.disposed = false;
    this.needsRender = true;
    this.layout = null;
    this.curvedMesh = null;
    this.sheenMesh = null;
    this.screenTex = null;
    this.screenCanvas = null;
    this.raycaster = new THREE.Raycaster();
    this.pointer = new THREE.Vector2();
    this.maxTexSize = 2048;

    const isCoarse = typeof window !== 'undefined' && Boolean(window.matchMedia?.('(pointer: coarse)').matches);
    this._isCoarse = isCoarse;
    this._lastLayoutW = 0;
    this._lastLayoutH = 0;
    this._lastConfigSig = '';
    try {
      this.renderer = new THREE.WebGLRenderer({
        canvas,
        antialias: true,
        alpha: false,
        powerPreference: isCoarse ? 'default' : 'high-performance',
      });
    } catch {
      this.ok = false;
      return;
    }

    this.ok = true;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.NeutralToneMapping;
    this.renderer.toneMappingExposure = 1.04;
    this.maxTexSize = this.renderer.capabilities.maxTextureSize || 2048;

    // Report actual GPU backend honestly (verified by QA scripts!)
    const gl = this.renderer.getContext();
    const dbg = gl.getExtension('WEBGL_debug_renderer_info');
    this.rendererName = dbg
      ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL)
      : gl.getParameter(gl.RENDERER);

    canvas.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
      this.wrap?.classList.remove('is-webgl-ready');
      if (onContextLost) onContextLost();
    });
    canvas.addEventListener('webglcontextrestored', () => {
      this.needsRender = true;
      this.render();
      if (onContextRestored) onContextRestored();
    });

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#0E1511');
    this.scene.environment = makeStudioEnv(this.renderer);

    this.fov = 26;
    this.camera = new THREE.PerspectiveCamera(this.fov, 16 / 9, 10, 8000);

    // Subtle overhead studio lighting matching IBM-5150.jpg
    const key = new THREE.DirectionalLight('#FFFBF2', 1.35);
    key.position.set(-180, 520, 680);
    this.scene.add(key);

    const fill = new THREE.DirectionalLight('#EAE4D6', 0.55);
    fill.position.set(420, -160, 520);
    this.scene.add(fill);

    const amb = new THREE.AmbientLight('#F2EFE6', 0.52);
    this.scene.add(amb);

    this.grainTex = makePlasticGrain(256);
    this.badgeTex = makeBadgeTexture();
    this.sheenTexClean = makeGlassSheenTexture(false);
    this.sheenTexDots = makeGlassSheenTexture(true);
    this.cavityShadowTex = makeCavityShadowTexture();
    this.knobDecalTex = makeKnobBaseDecalTexture();

    this.group = new THREE.Group();
    this.scene.add(this.group);

    this.knobContrastGroup = buildKnob('contrast');
    this.knobBrightnessGroup = buildKnob('brightness');
    this.knobsRoot = new THREE.Group();
    this.knobsRoot.add(this.knobContrastGroup, this.knobBrightnessGroup);
    this.scene.add(this.knobsRoot);

    this.screenRoot = new THREE.Group();
    this.scene.add(this.screenRoot);
  }

  _clearDynamicGroup() {
    while (this.group.children.length) {
      const m = this.group.children.pop();
      if (m.geometry) m.geometry.dispose();
      if (m.material) {
        if (Array.isArray(m.material)) m.material.forEach((mt) => mt.dispose());
        else m.material.dispose();
      }
    }
  }

  _clearScreenMeshes() {
    while (this.screenRoot.children.length) {
      const m = this.screenRoot.children.pop();
      if (m.geometry) m.geometry.dispose();
      if (m.material) m.material.dispose();
    }
    this.curvedMesh = null;
    this.sheenMesh = null;
  }

  // Convert CSS rect top-left (x, y, w, h) into Three.js world center coords at z=0.
  _toWorld(x, y, w, h, vw, vh) {
    return {
      cx: x + w / 2 - vw / 2,
      cy: vh / 2 - (y + h / 2),
    };
  }

  updateLayout(vw, vh, cfg, screenCanvas) {
    if (!this.ok || this.disposed) return null;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(vw, vh, false);

    this.camera.aspect = vw / Math.max(1, vh);
    const halfH = vh / 2;
    const camZ = halfH / Math.tan((this.fov * PI) / 360);
    this.camera.position.set(0, 0, camZ);
    this.camera.lookAt(0, 0, 0);
    this.camera.near = Math.max(10, camZ - 900);
    this.camera.far = camZ + 900;
    this.camera.updateProjectionMatrix();

    this.scene.background.set(cfg.bg || '#0E1511');

    const layout = computeMonitorLayout(vw, vh, cfg);
    this.layout = layout;

    // Fallback guard: never construct curved WebGL CRT dome on narrow/coarse phones
    const coarse = typeof window !== 'undefined' && Boolean(window.matchMedia?.('(pointer: coarse)').matches);
    const blockCurved = typeof window !== 'undefined' && ((coarse && Math.min(window.innerWidth, window.innerHeight) < 600) || window.innerWidth < 720);
    const allowCurved = cfg.screenMode === 'curved' && !blockCurved && Boolean(screenCanvas);

    const safeSig = layout.safeInsets
      ? `${layout.safeInsets.top},${layout.safeInsets.right},${layout.safeInsets.bottom},${layout.safeInsets.left},${layout.safeInsets.sab}`
      : '0,0,0,0,0';
    const configSig = [
      layout.isPhone, cfg.borderDesktopPct, cfg.borderTopPct, cfg.borderMobilePx,
      cfg.bezelWarmth, cfg.recessDepth, cfg.cornerRadius, cfg.showKnobs,
      cfg.bg, cfg.checkpoint, cfg.previewDevice, allowCurved, safeSig,
    ].join('|');

    // On touch mobile, skip expensive BufferGeometry/material rebuilds for minor (<100px) height-only wobbles
    if (
      coarse &&
      !allowCurved &&
      this._lastLayoutW === vw &&
      this._lastLayoutH > 0 &&
      Math.abs(vh - this._lastLayoutH) < 100 &&
      this._lastConfigSig === configSig &&
      this.group.children.length > 0
    ) {
      this.group.scale.set(1, vh / this._lastLayoutH, 1);
      this.updateKnobAngles(cfg);
      this.needsRender = true;
      this.render();
      return layout;
    }

    this.group.scale.set(1, 1, 1);
    this._lastLayoutW = vw;
    this._lastLayoutH = vh;
    this._lastConfigSig = configSig;
    this._clearDynamicGroup();

    const colors = computeBezelColors(cfg.bezelWarmth);
    const depth = Math.max(12, Math.min(48, cfg.recessDepth));
    const ap = layout.aperture;
    const rec = layout.recess;
    const apW = this._toWorld(ap.x, ap.y, ap.w, ap.h, vw, vh);
    const recW = this._toWorld(rec.x, rec.y, rec.w, rec.h, vw, vh);

    const outerMat = new THREE.MeshStandardMaterial({
      color: colors.outer,
      map: this.grainTex,
      roughness: 0.56,
      metalness: 0.02,
    });
    const puttyMat = new THREE.MeshStandardMaterial({
      color: colors.putty,
      map: this.grainTex,
      roughness: 0.68,
      metalness: 0.02,
    });
    const slopeMat = new THREE.MeshStandardMaterial({
      color: colors.sideSlope,
      roughness: 0.72,
      metalness: 0.02,
    });
    const shadowMat = new THREE.MeshStandardMaterial({
      color: colors.overhang,
      roughness: 0.85,
      metalness: 0.0,
    });

    // 1) Outer cream front frame: extends past viewport edges so zero room leaks in!
    const padOuter = 40;
    const outerFrameGeo = buildHollowLoft(
      [
        { x: 0, y: 0, w: vw + padOuter * 2, h: vh + padOuter * 2, r: 0, z: depth + 4 },
        { x: recW.cx, y: recW.cy, w: rec.w + 18, h: rec.h + 18, r: rec.r + 8, z: depth + 6 },
        { x: recW.cx, y: recW.cy, w: rec.w + 4, h: rec.h + 4, r: rec.r + 2, z: depth + 2 },
      ],
      [
        // Steep lip dropping straight down into the unified putty-tan recess!
        { x: recW.cx, y: recW.cy, w: rec.w, h: rec.h, r: rec.r, z: depth * 0.42 },
      ],
      10,
    );
    this.group.add(new THREE.Mesh(outerFrameGeo, outerMat));

    // 2) Top brow shadow:
    //    - Creative v2: smooth rounded inner shadow draped seamlessly inside rec.r (no straight cardboard bar!)
    //    - CP1 rollback: original straight overhang shelf bar
    const isCreative = cfg.checkpoint !== 'cp1';
    if (isCreative) {
      // Hollow rounded inner-lip shadow ring: conforms to rec.r AND leaves CRT hole completely clear in Curved 3D!
      const shGeo = buildHollowLoft(
        [{ x: recW.cx, y: recW.cy, w: rec.w - 0.5, h: rec.h - 0.5, r: rec.r, z: depth * 0.42 + 0.18 }],
        [{ x: apW.cx, y: apW.cy, w: ap.w + 18, h: ap.h + 18, r: ap.r + 7, z: depth * 0.42 + 0.18 }],
        12,
      );
      const sPos = shGeo.attributes.position;
      const uvs = shGeo.attributes.uv;
      for (let i = 0; i < sPos.count; i++) {
        const u = (sPos.getX(i) - (recW.cx - rec.w / 2)) / Math.max(1, rec.w);
        const v = (sPos.getY(i) - (recW.cy - rec.h / 2)) / Math.max(1, rec.h);
        uvs.setXY(i, u, v);
      }
      uvs.needsUpdate = true;
      const shMat = new THREE.MeshBasicMaterial({
        map: this.cavityShadowTex,
        transparent: true,
        depthWrite: false,
      });
      this.group.add(new THREE.Mesh(shGeo, shMat));

      // Subtle molded top rim highlight along outer bezel opening (authentic plastic catchlight)
      const rimGeo = buildHollowLoft(
        [{ x: recW.cx, y: recW.cy, w: rec.w + 22, h: rec.h + 22, r: rec.r + 10, z: depth + 5.7 }],
        [{ x: recW.cx, y: recW.cy, w: rec.w + 14, h: rec.h + 14, r: rec.r + 6, z: depth + 6.1 }],
        12,
      );
      const rimMat = new THREE.MeshBasicMaterial({
        color: '#FFFDF7',
        transparent: true,
        opacity: 0.28,
        depthWrite: false,
      });
      this.group.add(new THREE.Mesh(rimGeo, rimMat));
    } else {
      const shelfR = Math.min(8, rec.r * 0.25);
      const shelfW = Math.max(40, rec.w - rec.r * 1.45);
      const shelfDepth = 1.6;
      const shelfZ = depth * 0.42 - shelfDepth - 0.5;
      const shelfGeo = buildRoundedPlate(
        recW.cx,
        recW.cy + rec.h / 2 - 9,
        shelfW,
        14,
        shelfR,
        shelfZ,
        shelfDepth,
      );
      this.group.add(new THREE.Mesh(shelfGeo, shadowMat));
    }

    // 3) Unified warmer putty-tan inner cavity plate (wraps BOTH around the CRT aperture
    //    AND across the right control strip + continuous lower horizontal gutter!)
    const puttyRingGeo = buildHollowLoft(
      [
        { x: recW.cx, y: recW.cy, w: rec.w + 2, h: rec.h + 2, r: rec.r, z: depth * 0.42 },
      ],
      [
        { x: apW.cx, y: apW.cy, w: ap.w + 22, h: ap.h + 22, r: ap.r + 8, z: depth * 0.42 },
        { x: apW.cx, y: apW.cy, w: ap.w + 10, h: ap.h + 10, r: ap.r + 4, z: depth * 0.16 },
        { x: apW.cx, y: apW.cy, w: ap.w - 1, h: ap.h - 1, r: ap.r, z: 0 },
      ],
      12,
    );
    this.group.add(new THREE.Mesh(puttyRingGeo, puttyMat));

    // Slightly darker sloped inner glass bevel ring right against z=0 so CRT feels recessed
    const lipGeo = buildHollowLoft(
      [
        { x: apW.cx, y: apW.cy, w: ap.w + 18, h: ap.h + 18, r: ap.r + 7, z: depth * 0.36 },
      ],
      [
        { x: apW.cx, y: apW.cy, w: ap.w - 1, h: ap.h - 1, r: ap.r, z: 0.4 },
      ],
      12,
    );
    this.group.add(new THREE.Mesh(lipGeo, slopeMat));

    // Subtle vertical stepped ridge dividing CRT well from right control strip
    if (!layout.isPhone && cfg.showKnobs && layout.stripWidth > 0) {
      const ridgeX = recW.cx + rec.w / 2 - layout.stripWidth - 6;
      const ridgeH = Math.max(40, rec.h - 46);
      const ridge = new THREE.Mesh(
        new RoundedBoxGeometry(4.5, ridgeH, 4.0, 2, 1.5),
        puttyMat,
      );
      ridge.position.set(ridgeX, recW.cy - 9, depth * 0.42 + 1.6);
      this.group.add(ridge);

      // Recessed square badge plate high at ~16–21% down the strip
      if (layout.badgeRect) {
        const b = layout.badgeRect;
        const bw = this._toWorld(b.x, b.y, b.w, b.h, vw, vh);
        const surround = new THREE.Mesh(
          new RoundedBoxGeometry(b.w + 8, b.h + 8, 3, 2, 2),
          slopeMat,
        );
        surround.position.set(bw.cx, bw.cy, depth * 0.42 + 1.2);
        this.group.add(surround);

        const badge = new THREE.Mesh(
          new THREE.PlaneGeometry(b.w, b.h),
          new THREE.MeshStandardMaterial({
            map: this.badgeTex,
            roughness: 0.45,
            metalness: 0.14,
          }),
        );
        badge.position.set(bw.cx, bw.cy, depth * 0.42 + 3.2);
        this.group.add(badge);
      }

      // Position real 3D knurled knobs on the right strip
      this.knobsRoot.visible = true;
      const kScale = (layout.knobContrast.r || 22) / 22;
      const kc = this._toWorld(
        layout.knobContrast.cx - layout.knobContrast.r,
        layout.knobContrast.cy - layout.knobContrast.r,
        layout.knobContrast.r * 2,
        layout.knobContrast.r * 2,
        vw,
        vh,
      );
      const kb = this._toWorld(
        layout.knobBrightness.cx - layout.knobBrightness.r,
        layout.knobBrightness.cy - layout.knobBrightness.r,
        layout.knobBrightness.r * 2,
        layout.knobBrightness.r * 2,
        vw,
        vh,
      );
      this.knobContrastGroup.scale.setScalar(kScale);
      this.knobContrastGroup.position.set(kc.cx, kc.cy, depth * 0.42);
      this.knobBrightnessGroup.scale.setScalar(kScale);
      this.knobBrightnessGroup.position.set(kb.cx, kb.cy, depth * 0.42);

      // Creative v2: debossed hairline tick rings & contact AO shadow under both knobs
      if (isCreative) {
        const decalSize = (layout.knobContrast.r || 22) * 3.8;
        const decalMat = new THREE.MeshBasicMaterial({
          map: this.knobDecalTex,
          transparent: true,
          depthWrite: false,
        });
        for (const pt of [kc, kb]) {
          const dm = new THREE.Mesh(new THREE.PlaneGeometry(decalSize, decalSize), decalMat);
          dm.position.set(pt.cx, pt.cy, depth * 0.42 + 0.55);
          this.group.add(dm);
        }
      }
    } else {
      this.knobsRoot.visible = false;
    }

    // Subtle dark backing well behind both flat viewport and bowed Mode 2 dome (z = -24 < -16 corners!)
    const rimBacking = new THREE.Mesh(
      buildRoundedPlate(apW.cx, apW.cy, ap.w + 20, ap.h + 20, ap.r + 6, -24, 1),
      new THREE.MeshBasicMaterial({ color: cfg.bg || '#0E1511' }),
    );
    this.group.add(rimBacking);

    this.updateKnobAngles(cfg);

    // 4) Curved 3D Screen Mesh (Mode 2 compare — guarded off on touch/narrow phones)
    this._clearScreenMeshes();
    if (allowCurved) {
      this.screenCanvas = screenCanvas;
      if (this.screenTex) this.screenTex.dispose();
      const tex = new THREE.CanvasTexture(screenCanvas);
      // Mandatory r180 CRT texture flags: exact sRGB hexes, no mipmap stalls, no tone mapping shift!
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.generateMipmaps = false;
      tex.minFilter = THREE.LinearFilter;
      tex.magFilter = THREE.LinearFilter;
      this.screenTex = tex;

      const geo = new THREE.PlaneGeometry(ap.w + 4, ap.h + 4, 36, 36);
      const pos = geo.attributes.position;
      const hw = (ap.w + 4) / 2;
      const hh = (ap.h + 4) / 2;
      // Gentle convex CRT dome curving back behind z=0 at corners so it never clips bezel lip.
      for (let i = 0; i < pos.count; i++) {
        const nx = pos.getX(i) / hw;
        const ny = pos.getY(i) / hh;
        const bulge = (1 - (nx * nx * 0.65 + ny * ny * 0.65));
        pos.setZ(i, -16 + bulge * 14);
      }
      geo.computeVertexNormals();

      const screenMat = new THREE.MeshBasicMaterial({
        map: tex,
        toneMapped: false, // Prevents ACES/Neutral from shifting phosphor greens!
      });
      this.curvedMesh = new THREE.Mesh(geo, screenMat);
      this.curvedMesh.position.set(apW.cx, apW.cy, -0.5);
      this.screenRoot.add(this.curvedMesh);

      // Subtle translucent curved glass reflection sheen sitting slightly in front of text
      const sheenGeo = geo.clone();
      const sheenMat = new THREE.MeshBasicMaterial({
        map: isCreative ? this.sheenTexClean : this.sheenTexDots,
        transparent: true,
        opacity: Math.max(0, Math.min(0.45, (cfg.sheen || 0.05) * (isCreative ? 3.0 : 4.5))),
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      });
      this.sheenMesh = new THREE.Mesh(sheenGeo, sheenMat);
      this.sheenMesh.position.set(apW.cx, apW.cy, 0.2);
      this.screenRoot.add(this.sheenMesh);
    } else if (this.screenTex) {
      this.screenTex.dispose();
      this.screenTex = null;
    }

    this.needsRender = true;
    this.render();
    return layout;
  }

  updateKnobAngles(cfg) {
    // Rotate knobs smoothly with brightness/contrast (radians)
    const cNorm = (cfg.contrast - 0.78) / (1.25 - 0.78);
    const bNorm = (cfg.brightness - 0.72) / (1.28 - 0.72);
    this.knobContrastGroup.rotation.z = (0.5 - cNorm) * 2.6;
    this.knobBrightnessGroup.rotation.z = (0.5 - bNorm) * 2.6;
    this.needsRender = true;
  }

  refreshBadgeTexture() {
    if (!this.ok || this.disposed) return;
    if (this.badgeTex) this.badgeTex.dispose();
    this.badgeTex = makeBadgeTexture();
    this.needsRender = true;
  }

  markScreenDirty() {
    if (this.screenTex) {
      this.screenTex.needsUpdate = true;
    }
    this.needsRender = true;
  }

  // Project 3D knob Box3 bounds into CSS pixels for accessible HTML role="slider" overlays.
  getProjectedKnobRects() {
    if (!this.ok || !this.knobsRoot.visible || !this.layout) return null;
    const { vw, vh } = this.layout;
    const proj = (obj) => {
      const box = new THREE.Box3().setFromObject(obj);
      const corners = [
        new THREE.Vector3(box.min.x, box.min.y, box.max.z),
        new THREE.Vector3(box.max.x, box.max.y, box.max.z),
        new THREE.Vector3(box.min.x, box.max.y, box.max.z),
        new THREE.Vector3(box.max.x, box.min.y, box.max.z),
      ];
      let minX = Infinity;
      let maxX = -Infinity;
      let minY = Infinity;
      let maxY = -Infinity;
      for (const p of corners) {
        p.project(this.camera);
        const sx = (p.x * 0.5 + 0.5) * vw;
        const sy = (-p.y * 0.5 + 0.5) * vh;
        minX = Math.min(minX, sx);
        maxX = Math.max(maxX, sx);
        minY = Math.min(minY, sy);
        maxY = Math.max(maxY, sy);
      }
      const pad = 6;
      return {
        x: minX - pad,
        y: minY - pad,
        w: maxX - minX + pad * 2,
        h: maxY - minY + pad * 2,
      };
    };
    return {
      contrast: proj(this.knobContrastGroup),
      brightness: proj(this.knobBrightnessGroup),
    };
  }

  // Raycast bowed CRT mesh UVs (top-left origin 0..1) for Mode 2 clickable links.
  raycastScreenUV(clientX, clientY) {
    if (!this.curvedMesh) return null;
    const rect = this.canvas.getBoundingClientRect();
    this.pointer.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    this.pointer.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    this.raycaster.setFromCamera(this.pointer, this.camera);
    const hits = this.raycaster.intersectObject(this.curvedMesh, false);
    if (!hits.length || !hits[0].uv) return null;
    return { u: hits[0].uv.x, v: 1 - hits[0].uv.y };
  }

  render() {
    if (!this.ok || this.disposed || !this.needsRender) return;
    this.renderer.render(this.scene, this.camera);
    this.needsRender = false;
    const gl = this.renderer.getContext();
    if (gl && !gl.isContextLost?.()) {
      this.wrap?.classList.add('is-webgl-ready');
    }
  }

  dispose() {
    this.disposed = true;
    this._clearDynamicGroup();
    this._clearScreenMeshes();
    if (this.grainTex) this.grainTex.dispose();
    if (this.badgeTex) this.badgeTex.dispose();
    if (this.sheenTexClean) this.sheenTexClean.dispose();
    if (this.sheenTexDots) this.sheenTexDots.dispose();
    if (this.cavityShadowTex) this.cavityShadowTex.dispose();
    if (this.knobDecalTex) this.knobDecalTex.dispose();
    if (this.screenTex) this.screenTex.dispose();
    if (this.scene?.environment) this.scene.environment.dispose();
    this.renderer?.dispose();
  }
}
