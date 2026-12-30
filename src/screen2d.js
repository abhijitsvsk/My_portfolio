// Representative live Curved 3D (Mode 2) Canvas 2D screen painter.
// Renders visible aperture slice only (min(dpr, 2), capped 2048px mobile / min(maxTex, 4096px) desktop).
// Zero per-glyph ctx.shadowBlur (prevents scroll stalls); shares processed duotone photo buffer.

import { applyKnobColors, snapPixelSize } from './config.js';
import { PROFILE, PROJECTS, ARCHIVE, INTERESTS } from './data.js';
import { drawProjectProof } from './photo.js';
import { drawIcon } from './icons.js';

function fontStr(family, weight, sizePx, step) {
  const s = step ? snapPixelSize(sizePx, step) : Math.round(sizePx);
  return `${weight} ${s}px ${family}, "Cascadia Mono", Consolas, ui-monospace, monospace`;
}

function wrapLines(ctx, text, maxW) {
  const words = text.split(/\s+/);
  const lines = [];
  let cur = '';
  for (const word of words) {
    const test = cur ? `${cur} ${word}` : word;
    if (ctx.measureText(test).width > maxW && cur) {
      lines.push(cur);
      cur = word;
    } else {
      cur = test;
    }
  }
  if (cur) lines.push(cur);
  return lines;
}

export class Screen2DRenderer {
  constructor() {
    this.canvas = document.createElement('canvas');
    this.ctx = this.canvas.getContext('2d');
    this.hitRects = []; // [{ x, y, w, h, action, slug }] in normalized 0..1 aperture UV
    this.proofCache = document.createElement('canvas');
    this.proofCache.width = 640;
    this.proofCache.height = 320;
  }

  resize(apW, apH, isPhone, maxTexSize = 4096) {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const cap = isPhone ? 2048 : Math.min(maxTexSize, 4096);
    const scale = Math.min(dpr, cap / Math.max(apW, apH, 1));
    const cw = Math.max(256, Math.round(apW * scale));
    const ch = Math.max(256, Math.round(apH * scale));
    const changed = this.canvas.width !== cw || this.canvas.height !== ch;
    if (changed) {
      this.canvas.width = cw;
      this.canvas.height = ch;
    }
    this.scale = scale;
    this.apW = apW;
    this.apH = apH;
    return changed;
  }

  hitTest(u, v) {
    for (const r of this.hitRects) {
      if (u >= r.x && u <= r.x + r.w && v >= r.y && v <= r.y + r.h) {
        return r;
      }
    }
    return null;
  }

  paint(state) {
    const {
      cfg,
      pairing,
      photoCanvas,
      route,          // { view: 'home' | 'project', slug }
      scrollTop,
      cursorOn,
      copiedEmail,
      showColorPeek,
      hoverAction,
    } = state;

    const ctx = this.ctx;
    const w = this.apW;
    const h = this.apH;
    const sc = this.scale || 1;
    const cols = applyKnobColors(cfg);
    this.hitRects = [];

    ctx.save();
    ctx.setTransform(sc, 0, 0, sc, 0, 0);

    // Base dark etched CRT glass
    ctx.fillStyle = cols.bgHex;
    ctx.fillRect(0, 0, w, h);

    // Translate by current scroll offset (visible aperture slice only!)
    const padX = Math.max(20, Math.round(w * 0.065));
    const maxW = Math.min(w - padX * 2, 760);
    const x0 = Math.round((w - maxW) / 2);
    const dispScale = pairing.displayScale || 1;
    const dispWeight = pairing.singleWeightDisplay ? 400 : 700;
    const dispStep = pairing.displayStep || 0;
    const isNarrow = w < 460;

    let y = 26 - scrollTop;

    const regHit = (rx, ry, rw, rh, action, slug = null) => {
      if (ry + rh < 0 || ry > h) return;
      this.hitRects.push({
        x: rx / w,
        y: ry / h,
        w: rw / w,
        h: rh / h,
        action,
        slug,
      });
    };

    const drawArrowNE = (ax, ay, size, color) => {
      ctx.save();
      ctx.strokeStyle = color;
      ctx.lineWidth = Math.max(1.8, size * 0.11);
      ctx.lineCap = 'square';
      ctx.beginPath();
      ctx.moveTo(ax, ay + size);
      ctx.lineTo(ax + size, ay);
      ctx.moveTo(ax + size * 0.35, ay);
      ctx.lineTo(ax + size, ay);
      ctx.lineTo(ax + size, ay + size * 0.65);
      ctx.stroke();
      ctx.restore();
    };

    function paragraph(text, accent=false, href=null) {
      const top=y;
      ctx.textBaseline='top';
      ctx.fillStyle=accent?cols.accentHex:cols.brightHex;
      ctx.font=fontStr(cfg.bodyFamily,accent?600:400,cfg.bodySize,0);
      for(const line of wrapLines(ctx,text,maxW)){
        ctx.fillText(line,x0,y,maxW);
        y+=cfg.bodySize*cfg.lineHeight;
      }
      if(href)regHit(x0,top,maxW,y-top,'link',href);
      y+=8;
    }
    if (route.view === 'project') {
      const proj = PROJECTS.find((p) => p.slug === route.slug) || PROJECTS[0];
      // Top ← BACK button
      const backW = 112;
      const backH = 30;
      const isHoverBack = hoverAction === 'back';
      if (isHoverBack) {
        ctx.fillStyle = cols.brightHex;
        ctx.fillRect(x0, y, backW, backH);
      } else {
        ctx.strokeStyle = cols.dimHex;
        ctx.lineWidth = 1;
        ctx.strokeRect(x0 + 0.5, y + 0.5, backW - 1, backH - 1);
      }
      ctx.fillStyle = isHoverBack ? cols.bgHex : cols.brightHex;
      ctx.font = fontStr(cfg.bodyFamily, 500, cfg.metaSize, 0);
      ctx.textBaseline = 'middle';
      ctx.fillText('<- BACK', x0 + 16, y + backH / 2 + 1);
      regHit(x0, y, backW, backH, 'back');

      ctx.fillStyle = cols.dimHex;
      ctx.font = fontStr(cfg.bodyFamily, 400, cfg.metaSize, 0);
      ctx.fillText(`${proj.code}  /  ${proj.file}  /  ${proj.year}`, x0 + backW + 18, y + backH / 2 + 1, maxW-backW-18);
      y += 54;

      const tSize = Math.round((isNarrow ? cfg.projectTitleSize * 0.85 : cfg.projectTitleSize * 1.18) * dispScale);
      ctx.fillStyle = cols.accentHex;
      ctx.font = fontStr(cfg.displayFamily, dispWeight, tSize, dispStep);
      ctx.textBaseline = 'top';
      ctx.fillText(proj.title, x0, y, maxW);
      y += tSize * 1.2 + 8;

      ctx.fillStyle = cols.dimHex;
      ctx.font = fontStr(cfg.bodyFamily, 400, cfg.metaSize, 0);
      paragraph(proj.hook,true);
      paragraph(proj.role+' · '+proj.stack.join(', '));

      // Proof diagram + [ COLOR ] peek toggle
      const pw = Math.min(maxW, 560);
      const ph = Math.round(pw * 0.5);
      drawProjectProof(this.proofCache, proj, cfg, showColorPeek);
      ctx.drawImage(this.proofCache, x0, y, pw, ph);
      y += ph + 10;

      const peekW = 148;
      const peekH = 26;
      const isHoverPeek = hoverAction === 'peek';
      ctx.fillStyle = isHoverPeek || showColorPeek ? cols.brightHex : 'transparent';
      ctx.strokeStyle = cols.dimHex;
      ctx.strokeRect(x0 + 0.5, y + 0.5, peekW, peekH);
      if (isHoverPeek || showColorPeek) ctx.fillRect(x0, y, peekW, peekH);
      ctx.fillStyle = isHoverPeek || showColorPeek ? cols.bgHex : cols.brightHex;
      ctx.font = fontStr(cfg.bodyFamily, 500, cfg.metaSize - 1, 0);
      ctx.textBaseline = 'middle';
      ctx.fillText(showColorPeek ? 'PHOSPHOR' : 'FULL COLOR', x0 + 14, y + peekH / 2 + 1);
      regHit(x0, y, peekW, peekH, 'peek');
      y += 46;

      ctx.textBaseline = 'top';
      const blocks = [
        ['PROBLEM', proj.problem],
        ['BUILT', proj.built],
        ['KEY DECISION', proj.decision],
        ['THE CHALLENGE',proj.challenge],
        ['STATUS', proj.outcome],
        ['WHAT I’D TRY NEXT',proj.next],
      ];
      for (const [hdr, txt] of blocks) {
        ctx.fillStyle = cols.brightHex;
        ctx.font = fontStr(cfg.displayFamily, dispWeight, Math.round(cfg.skillHeaderSize * dispScale), dispStep);
        ctx.fillText(hdr, x0, y);
        y += Math.round(cfg.skillHeaderSize * dispScale) + 8;
        ctx.fillStyle = cols.brightHex;
        ctx.font = fontStr(cfg.bodyFamily, 400, cfg.bodySize, 0);
        for (const line of wrapLines(ctx, txt, maxW)) {
          ctx.fillText(line, x0, y);
          y += cfg.bodySize * cfg.lineHeight;
        }
        y += 18;
      }

      paragraph('View source ↗',true,proj.links[0].href);
      // Bottom exit bar
      ctx.strokeStyle = cols.dimHex;
      ctx.beginPath();
      ctx.moveTo(x0, y);
      ctx.lineTo(x0 + maxW, y);
      ctx.stroke();
      y += 14;
      ctx.fillStyle = cols.brightHex;
      ctx.font = fontStr(cfg.bodyFamily, 500, cfg.metaSize, 0);
      ctx.fillText('<- INDEX', x0, y);
      regHit(x0, y - 6, 100, 28, 'back');
    } else {
      // --- HOME VIEW ---
      // Opening Plate (Name + Duotone Photo ONLY)
      const heroH = Math.max(h - 32, 340);
      const nameSize = Math.round((isNarrow ? cfg.nameSize * 0.62 : cfg.nameSize) * dispScale);
      const photoW = isNarrow ? Math.min(maxW * 0.66, 220) : Math.min(maxW * 0.36, 270);
      const photoH = Math.round(photoW * (photoCanvas instanceof HTMLImageElement
        ? photoCanvas.naturalHeight / photoCanvas.naturalWidth : 1.2));
      const pX = isNarrow ? x0 : x0 + maxW - photoW;
      const pY = y + (isNarrow ? 12 : Math.max(24, (heroH - photoH) / 2 - 10));

      if (photoCanvas) {
        ctx.drawImage(photoCanvas, pX, pY, photoW, photoH);
        // Subtle 1px corner crop ticks (IBM editorial plate)
        ctx.strokeStyle = cols.brightHex;
        ctx.lineWidth = 1.5;
        const tk = 14;
        const corners = [
          [pX - 6, pY - 6, 1, 1],
          [pX + photoW + 6, pY - 6, -1, 1],
          [pX - 6, pY + photoH + 6, 1, -1],
          [pX + photoW + 6, pY + photoH + 6, -1, -1],
        ];
        for (const [cx, cy, dx, dy] of corners) {
          ctx.beginPath();
          ctx.moveTo(cx, cy + dy * tk);
          ctx.lineTo(cx, cy);
          ctx.lineTo(cx + dx * tk, cy);
          ctx.stroke();
        }
      }

      const fullName = `${PROFILE.nameLine1} ${PROFILE.nameLine2}`;
      const nameY = isNarrow ? pY + photoH + 22 : y + Math.max(60, (heroH - nameSize) / 2);
      const nameMaxW = isNarrow ? maxW - 28 : Math.max(120, pX - x0 - 44);
      let fitSize = nameSize;
      ctx.fillStyle = cols.accentHex;
      ctx.font = fontStr(cfg.displayFamily, dispWeight, fitSize, dispStep);
      const measured = ctx.measureText(fullName).width;
      if (measured > nameMaxW && measured > 0) {
        fitSize = Math.max(18, Math.floor(fitSize * (nameMaxW / measured)));
        ctx.font = fontStr(cfg.displayFamily, dispWeight, fitSize, dispStep);
      }
      ctx.textBaseline = 'top';
      ctx.fillText(fullName, x0, nameY);
      if (cursorOn) {
        const wFull = ctx.measureText(fullName).width;
        ctx.fillStyle = cols.brightHex;
        const cx = x0 + wFull + 8;
        if (cfg.cursorStyle === '█') ctx.fillRect(cx, nameY + fitSize * 0.14, Math.max(10, fitSize * 0.38), fitSize * 0.72);
        else if (cfg.cursorStyle === '|') ctx.fillRect(cx, nameY + fitSize * 0.1, 3, fitSize * 0.8);
        else ctx.fillRect(cx, nameY + fitSize * 0.82, Math.max(16, fitSize * 0.45), 4);
      }

      // Creative v2 parity: subtle bottom-centered ↓ scroll cue inside Curved 3D opening
      if (cfg.checkpoint !== 'cp1') {
        const arrowX = w / 2;
        const arrowY = y + heroH - 22;
        if (arrowY > 0 && arrowY < h) {
          ctx.save();
          ctx.strokeStyle = cols.brightHex;
          ctx.globalAlpha = 0.72;
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.moveTo(arrowX, arrowY - 12);
          ctx.lineTo(arrowX, arrowY);
          ctx.moveTo(arrowX - 5, arrowY - 5);
          ctx.lineTo(arrowX, arrowY);
          ctx.lineTo(arrowX + 5, arrowY - 5);
          ctx.stroke();
          ctx.restore();
        }
      }

      y += heroH + 40;

      paragraph(PROFILE.role,true);
      paragraph(PROFILE.focus);
      paragraph(PROFILE.tagline);
      y+=20;
      // 01 · PROFILE
      const hSize = Math.round(cfg.headingSize * dispScale);
      ctx.fillStyle = cols.brightHex;
      ctx.font = fontStr(cfg.displayFamily, dispWeight, hSize, dispStep);
      ctx.fillText(PROFILE.introHeading, x0, y);
      y += hSize + 14;
      ctx.font = fontStr(cfg.bodyFamily, 400, cfg.bodySize, 0);
      paragraph('WHO AM I',true);
      for (const p of PROFILE.introLines) {
        ctx.fillStyle = cols.brightHex;
        for (const line of wrapLines(ctx, p, maxW)) {
          ctx.fillText(line, x0, y);
          y += cfg.bodySize * cfg.lineHeight;
        }
        y += 8;
      }
      y += 32;

      paragraph('CURRENTLY',true);
      for(const [label,value] of PROFILE.education)paragraph(label+' · '+value);
      paragraph('Exploring · '+PROFILE.exploring);
      paragraph('OFF THE CLOCK',true);
      paragraph(INTERESTS.map(([,name])=>name).join(' / '));
      paragraph('ACHIEVEMENT UNLOCKED',true);
      paragraph(PROFILE.honour+' · '+PROFILE.honourDetail);
      y+=32;
      // 02 · WORK INDEX
      ctx.fillStyle = cols.brightHex;
      ctx.font = fontStr(cfg.displayFamily, dispWeight, hSize, dispStep);
      ctx.fillText(PROFILE.workHeading, x0, y);
      y += hSize + 12;

      for (const proj of PROJECTS) {
        ctx.font = fontStr(cfg.bodyFamily, 400, Math.min(cfg.bodySize,15),0);
        const sLines=wrapLines(ctx,proj.hook+' '+proj.summary,maxW-32);
        const cardH=58+cfg.projectTitleSize*dispScale*1.15+sLines.length*22;
        const isHov = hoverAction === `proj:${proj.slug}`;
        ctx.strokeStyle = isHov ? cols.brightHex : cols.dimHex;
        ctx.lineWidth = isHov ? 2 : 1;
        ctx.strokeRect(x0 + 0.5, y + 0.5, maxW - 1, cardH);

        // Top-right ↗ arrow button (reverse-video on hover!)
        const ab = 34;
        const ax = x0 + maxW - ab - 10;
        const ay = y + 10;
        if (isHov) {
          ctx.fillStyle = cols.brightHex;
          ctx.fillRect(ax, ay, ab, ab);
        } else {
          ctx.strokeStyle = cols.dimHex;
          ctx.strokeRect(ax + 0.5, ay + 0.5, ab - 1, ab - 1);
        }
        drawArrowNE(ax + 10, ay + 10, 14, isHov ? cols.bgHex : cols.brightHex);
        regHit(ax - 8, ay - 6, ab + 14, ab + 12, 'project', proj.slug);

        ctx.fillStyle = cols.dimHex;
        ctx.font = fontStr(cfg.bodyFamily, 400, cfg.metaSize, 0);
        ctx.fillText(`${proj.code}  ${proj.file}  ${proj.year}`, x0 + 16, y + 14, maxW-78);

        const pSize = Math.round((isNarrow ? cfg.projectTitleSize * 0.8 : cfg.projectTitleSize) * dispScale);
        ctx.fillStyle = cols.accentHex;
        ctx.font = fontStr(cfg.displayFamily, dispWeight, pSize, dispStep);
        ctx.fillText(proj.title, x0 + 16, y + 32, maxW-72);

        ctx.fillStyle = cols.brightHex;
        ctx.font = fontStr(cfg.bodyFamily, 400, Math.min(cfg.bodySize, 15), 0);
        sLines.forEach((line,i)=>ctx.fillText(line,x0+16,y+40+pSize*1.1+22*i,maxW-32));
        y += cardH + 16;
      }
      y += 28;

      paragraph('PROJECT ARCHIVE',true);
      for(const p of ARCHIVE){
        paragraph(p.title+' ↗',true,p.href);
        paragraph(p.summary);
      }
      y+=28;
      // 03 · STACK
      ctx.fillStyle = cols.brightHex;
      ctx.font = fontStr(cfg.displayFamily, dispWeight, hSize, dispStep);
      ctx.fillText(PROFILE.stackHeading, x0, y);
      y += hSize + 14;
      const shSize = Math.round(cfg.skillHeaderSize * dispScale);
      for (const grp of PROFILE.stackGroups) {
        ctx.fillStyle = cols.accentHex;
        ctx.font = fontStr(cfg.displayFamily, dispWeight, shSize, dispStep);
        ctx.fillText(grp.title, x0, y, maxW);
        y += shSize + 6;
        ctx.fillStyle = cols.brightHex;
        ctx.font = fontStr(cfg.bodyFamily, 400, cfg.bodySize - 1, 0);
        paragraph(grp.items.join(' / '));
      }
      y += 28;

      paragraph('HOW I BUILD',true);
      PROFILE.process.forEach((step,i)=>paragraph('0'+(i+1)+' · '+step));
      y+=28;
      // 04 · CONTACT
      ctx.fillStyle = cols.brightHex;
      ctx.font = fontStr(cfg.displayFamily, dispWeight, hSize, dispStep);
      ctx.fillText(PROFILE.contactHeading, x0, y);
      y += hSize + 14;

      paragraph(PROFILE.contactTitle,true);
      paragraph(PROFILE.contactClosing);
      const linkHeight = 44;
      const footerY = 90 + linkHeight * PROFILE.links.length;
      const boxH = footerY + 38;
      ctx.strokeStyle = cols.brightHex;
      ctx.lineWidth = 1.5;
      ctx.strokeRect(x0 + 0.5, y + 0.5, maxW - 1, boxH);
      ctx.fillStyle = cols.accentHex;
      ctx.font = fontStr(cfg.displayFamily, dispWeight, Math.round(cfg.skillHeaderSize * dispScale), dispStep);
      drawIcon(ctx,'email',x0+18,y+12,28);
      ctx.fillText(PROFILE.email,x0+54,y+12,maxW-72);
      regHit(x0+18,y+10,maxW-36,36,'link','mailto:'+PROFILE.email);

      // Copy button
      const cbW = 86;
      const cbH = 26;
      const cbX = x0 + maxW - cbW - 18;
      const cbY = y + 50;
      ctx.fillStyle = copiedEmail || hoverAction === 'copy' ? cols.brightHex : 'transparent';
      ctx.strokeStyle = cols.brightHex;
      ctx.strokeRect(cbX + 0.5, cbY + 0.5, cbW, cbH);
      if (copiedEmail || hoverAction === 'copy') ctx.fillRect(cbX, cbY, cbW, cbH);
      ctx.fillStyle = copiedEmail || hoverAction === 'copy' ? cols.bgHex : cols.brightHex;
      ctx.font = fontStr(cfg.bodyFamily, 500, cfg.metaSize - 1, 0);
      ctx.textBaseline = 'middle';
      ctx.fillText(copiedEmail ? 'COPIED' : 'COPY', cbX + 18, cbY + cbH / 2 + 1);
      regHit(cbX, cbY, cbW, cbH, 'copy');

      ctx.textBaseline = 'middle';
      ctx.font = fontStr(cfg.bodyFamily, 400, cfg.metaSize, 0);
      PROFILE.links.forEach((link,i)=>{
        const top=y+82+linkHeight*i;
        const size=isNarrow?28:34;
        ctx.fillStyle=cols.accentHex;
        drawIcon(ctx,link.id,x0+18,top+(linkHeight-size)/2,size);
        ctx.fillStyle=cols.brightHex;
        const suffix=link.id==='phone'?'':' ↗';
        ctx.fillText(link.label+' · '+link.value+suffix,x0+28+size,top+linkHeight/2,maxW-46-size);
        regHit(x0+18,top,maxW-36,linkHeight,'link',link.href);
      });
      ctx.textBaseline = 'top';
      ctx.fillStyle = cols.brightHex;
      ctx.fillText(PROFILE.statusLine, x0 + 18, y + footerY, maxW-36);
      y += boxH + 36;
    }

    // Whisper-light scanlines inside the Curved 3D CanvasTexture
    if (cfg.scanlines > 0.005) {
      ctx.fillStyle = `rgba(0, 0, 0, ${cfg.scanlines.toFixed(3)})`;
      for (let sy = 0; sy < h; sy += 3) {
        ctx.fillRect(0, sy, w, 1);
      }
    }

    // Outer-only vignette framing the curved corners (center reading band untouched!)
    if (cfg.vignette > 0.01) {
      const vg = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.44, w / 2, h / 2, Math.max(w, h) * 0.72);
      vg.addColorStop(0, 'rgba(0,0,0,0)');
      vg.addColorStop(1, `rgba(0,0,0,${Math.min(0.65, cfg.vignette).toFixed(3)})`);
      ctx.fillStyle = vg;
      ctx.fillRect(0, 0, w, h);
    }

    ctx.restore();
    return Math.max(0, y + scrollTop - h + 40);
  }
}
