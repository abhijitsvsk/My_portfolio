// Handcrafted 64×64 pixel-art racing helmet mascot (NO car, NO stray tyres, NO pointing!).
// Fixed rig anchor (baseX = 28) prevents horizontal snapping between poses.
// Rich 6-stop phosphor ramp is derived directly from bg -> bright -> accent (never AA text dim)
// so helmet curvature, suit shading, and bold ≥2px props stay crystal-clear from 44px to 120px.

const DEFAULT_RAMP = ['#040B06', '#10341E', '#23663D', '#43AA66', '#82F2A2', '#D4FFE0'];

function buildRamp(colors) {
  if (!colors || colors.length < 3) return DEFAULT_RAMP;
  if (colors.length >= 6) return colors;
  const bg = colors[0] || '#06110A';
  const bright = colors[3] || colors[2] || '#7CFFA0';
  const accent = colors[4] || bright;
  return [
    `color-mix(in srgb, ${bg} 85%, #000000)`,
    `color-mix(in srgb, ${bright} 20%, ${bg})`,
    `color-mix(in srgb, ${bright} 40%, ${bg})`,
    `color-mix(in srgb, ${bright} 62%, ${bg})`,
    `color-mix(in srgb, ${bright} 86%, ${accent})`,
    accent,
  ];
}

function makePen(ctx, pal) {
  const r = (i, x, y, w = 1, h = 1) => {
    ctx.fillStyle = pal[Math.max(0, Math.min(5, i))];
    ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
  };
  const line = (i, x, y, a, b, w = 1) => {
    const n = Math.max(Math.abs(a - x), Math.abs(b - y), 1);
    for (let k = 0; k <= n; k++) r(i, x + ((a - x) * k) / n, y + ((b - y) * k) / n, w, w);
  };
  const disc = (i, x, y, s) => {
    for (let j = -s; j <= s; j++) {
      const dx = Math.round(Math.sqrt(s * s - j * j));
      r(i, x - dx, y + j, 2 * dx + 1, 1);
    }
  };
  const ring = (i, x, y, ro, ri) => {
    for (let j = -ro; j <= ro; j++) {
      for (let k = -ro; k <= ro; k++) {
        const d2 = k * k + j * j;
        if (d2 <= ro * ro && d2 >= ri * ri) r(i, x + k, y + j, 1, 1);
      }
    }
  };
  return { r, line, disc, ring };
}

function drawChequeredFlag(pen, px, py, t) {
  const { r } = pen;
  // Crisp rim-bordered 6×4 pennant (3×3px tiles) with overlapping vertical wave so cloth never breaks apart.
  const cols = 6;
  const rows = 4;
  const tile = 3;
  // First pass: dark/mid border behind pennant so black tiles read cleanly against CRT glass
  for (let i = 0; i < cols; i++) {
    const wy = Math.round(Math.sin(t * 6.2 - i * 0.72) * 1.1);
    r(2, px + i * tile - 1, py + wy - 1, tile + 2, rows * tile + 2);
  }
  for (let i = 0; i < cols; i++) {
    const wy = Math.round(Math.sin(t * 6.2 - i * 0.72) * 1.1);
    for (let j = 0; j < rows; j++) {
      const light = (i + j) % 2 === 0;
      r(light ? 5 : 1, px + i * tile, py + j * tile + wy, tile, tile);
    }
  }
}

function drawHelmet(pen, hx, hy, gaze, mood, t, eyes = 'normal') {
  const { r, disc } = pen;
  // Curved full-face F1 shell: rounded top, smooth cheeks, ear-pod bump (visor strictly inset!).
  // Outer rim contour (stop 1) lifts shell off dark glass cleanly.
  disc(1, hx, hy - 1, 14);
  r(1, hx - 13, hy - 3, 27, 13);
  // Base shell (stop 3) + crown highlight (stop 4) + crisp top specular (stop 5)
  disc(3, hx, hy - 1, 13);
  r(3, hx - 12, hy - 3, 25, 11);
  r(4, hx - 9, hy - 12, 18, 6);
  r(4, hx - 11, hy - 9, 8, 5);
  r(5, hx - 5, hy - 13, 10, 2);
  // Racing stripe down the left crown (stop 2)
  r(2, hx - 9, hy - 11, 3, 18);
  r(2, hx - 5, hy - 12, 2, 5);
  // Subtle rear ear-pod detail
  r(2, hx - 14, hy - 2, 3, 7);
  r(4, hx - 13, hy, 1, 3);
  // Chin guard bevel (rounded front edge, strictly inside shell)
  r(4, hx - 1, hy + 6, 12, 3);
  r(2, hx + 1, hy + 8, 9, 1);

  // Visor strictly inset 2px inside shell (x: hx-5 .. hx+11) with thin bright lip above & below
  r(4, hx - 5, hy - 5, 15, 1);
  r(0, hx - 5, hy - 4, 16, 9);
  r(0, hx - 3, hy + 5, 13, 1);
  r(1, hx - 4, hy - 3, 14, 7);
  r(2, hx - 4, hy - 3, 12, 1);

  // Expressive visor eyes / glints
  const gx = Math.max(-2, Math.min(2, Math.round(gaze[0])));
  const gy = Math.max(-1, Math.min(1, Math.round(gaze[1])));
  if (mood === 'sleep') {
    // Dim visor + two calm horizontal closed-lid slits
    r(1, hx - 4, hy - 3, 14, 7);
    r(3, hx - 2 + gx, hy + 1, 4, 1);
    r(3, hx + 4 + gx, hy + 1, 4, 1);
  } else if (mood==='surprise'){
    for(const x of [-2,5])r(5,hx+x,hy-2,4,5);
  } else if (mood==='welcome' && eyes==='normal'){
    for(const x of [-2,5]){
      r(5,hx+x+gx,hy-1+gy,4,3);
      r(5,hx+x+1+gx,hy-2+gy,2,1);
      r(0,hx+x+1+gx,hy+1+gy,2,1);
    }
  } else if (mood === 'wink' || mood === 'smile' || eyes === 'happy') {
    // Arched happy ^ ^ visor glints
    r(5, hx - 2, hy, 1, 2);
    r(5, hx - 1, hy - 1, 2, 1);
    r(5, hx + 1, hy, 1, 2);
    r(5, hx + 5, hy, 1, 2);
    r(5, hx + 6, hy - 1, 2, 1);
    r(5, hx + 8, hy, 1, 2);
  } else {
    const blink = t % 4.6 > 4.44;
    if (blink) {
      r(4, hx - 1 + gx, hy, 8, 1);
    } else if (eyes === 'tiny') {
      // Compact dot eyes inside visor
      r(5, hx - 1 + gx, hy + gy, 2, 2);
      r(5, hx + 5 + gx, hy + gy, 2, 2);
    } else {
      // Classic angled racing visor specular glint
      r(4, hx - 2 + gx, hy - 2 + gy, 5, 2);
      r(5, hx + 4 + gx, hy - 2 + gy, 4, 2);
      r(5, hx + 8 + gx, hy - 1 + gy, 1, 2);
      r(3, hx + 1 + gx, hy + 1 + gy, 3, 1);
    }
  }
  // Cheek bolt detail
  r(5, hx - 10, hy + 1, 3, 3);
  r(1, hx - 9, hy + 2, 1, 1);
}

let coarseBuf = null;
export function applyCoarsePixels(canvas, cell = 2) {
  const cw = canvas.width;
  const ch = canvas.height;
  const tw = Math.max(1, Math.floor(cw / cell));
  const th = Math.max(1, Math.floor(ch / cell));
  const ctx = canvas.getContext('2d');
  const src = ctx.getImageData(0, 0, cw, ch).data;
  if (!coarseBuf) coarseBuf = document.createElement('canvas');
  coarseBuf.width = tw;
  coarseBuf.height = th;
  const tctx = coarseBuf.getContext('2d');
  const outImg = tctx.createImageData(tw, th);
  const dst = outImg.data;
  const lum = (r, g, b) => 0.2126 * r + 0.7152 * g + 0.0722 * b;
  for (let by = 0; by < th; by++) {
    for (let bx = 0; bx < tw; bx++) {
      let opa = 0, sr = 0, sg = 0, sb = 0, maxL = -1, minL = 999;
      let br = 0, bg = 0, bb = 0, dr = 0, dg = 0, db = 0;
      for (let dy = 0; dy < cell; dy++) {
        for (let dx = 0; dx < cell; dx++) {
          const idx = ((by * cell + dy) * cw + (bx * cell + dx)) * 4;
          const a = src[idx + 3];
          if (a < 128) continue;
          const rr = src[idx], gg = src[idx + 1], bb2 = src[idx + 2];
          const l = lum(rr, gg, bb2);
          opa++;
          sr += rr; sg += gg; sb += bb2;
          if (l > maxL) { maxL = l; br = rr; bg = gg; bb = bb2; }
          if (l < minL) { minL = l; dr = rr; dg = gg; db = bb2; }
        }
      }
      const o = (by * tw + bx) * 4;
      if (opa < 2) {
        // Keep isolated crisp details (e.g. antenna/spark/thin visor stroke) when surrounded by high-contrast empty bg
        if (opa === 1 && maxL > 130) {
          dst[o] = br; dst[o + 1] = bg; dst[o + 2] = bb; dst[o + 3] = 255;
        }
        continue;
      }
      if (maxL - minL > 95) {
        // Preserve bright visor glints / happy eyes / zipper lines over dark visor or suit!
        dst[o] = br; dst[o + 1] = bg; dst[o + 2] = bb; dst[o + 3] = 255;
      } else if (minL < 35 && opa === cell * cell && maxL - minL > 35) {
        dst[o] = dr; dst[o + 1] = dg; dst[o + 2] = db; dst[o + 3] = 255;
      } else {
        dst[o] = Math.round(sr / opa);
        dst[o + 1] = Math.round(sg / opa);
        dst[o + 2] = Math.round(sb / opa);
        dst[o + 3] = 255;
      }
    }
  }
  tctx.putImageData(outImg, 0, 0);
  ctx.clearRect(0, 0, cw, ch);
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(coarseBuf, 0, 0, tw, th, 0, 0, cw, ch);
}

export function drawRacingDriver(canvas, action = 'wave', time = 0, gaze = [0, 0], facing = 1, colors = null, eyes = 'normal', pixels = 'fine', lift = 0) {
  const ctx = canvas.getContext('2d');
  const cw = canvas.width;
  const ch = canvas.height;
  const pal = buildRamp(colors);
  const pen = makePen(ctx, pal);
  const { r, line, ring } = pen;
  const scale = Math.min(cw, ch) / 64;

  // Normalize pose aliases (NO 'point' pose and NO car on the driver anywhere!).
  let pose = action;
  if (pose === 'point' || pose === 'walk' || pose === 'stand' || pose === 'idle') pose = 'idle';
  if (pose === 'work' || pose === 'file' || pose === 'car') pose = 'board';
  if (pose === 'cheer') pose = 'pose';
  if (pose === 'sit' || pose === 'yawn' || pose === 'stretch') pose = 'idle';

  const isDash = pose === 'dash';
  const isBrake = pose === 'brake';
  const isFlag = pose === 'wave' || pose === 'jump';
  const isPose = pose === 'pose';
  const isSalute = pose === 'salute';
  const isBoard = pose === 'board';
  const isWrench = pose === 'wrench';
  const isRadio = pose === 'radio';
  const isThumb = pose === 'thumb';
  const isInspect = pose === 'inspect';
  const isCoffee = pose === 'coffee';
  const isGame = pose === 'game';
  const isCode = pose === 'code';
  const isBook = pose === 'book';
  const isFilm = pose === 'film';
  const isSleep = pose === 'sleep';
  const isConfused = pose === 'confused' || pose === 'think';
  const isStop = pose === 'stop';
  const isSmile = pose === 'smile';
  const isSurprise = pose === 'surprise';

  ctx.clearRect(0, 0, cw, ch);
  ctx.save();
  ctx.scale(scale, scale);
  if (facing < 0) {
    ctx.translate(64, 0);
    ctx.scale(-1, 1);
  }

  // Fixed single rig anchor across ALL poses (eliminates 10px sideways teleport!).
  const baseX = 27;
  const baseY = 58 - (isRadio || isSurprise || isConfused ? 0 : Math.min(3, Math.round(lift / 4)));
  ctx.translate(baseX, baseY);

  // Subtle vertical body motion per pose (capped so 64x64 top edge never clips!)
  const bob = isSleep
    ? 3
    : isDash
      ? 1 + Math.round(Math.sin(time * 18) * 1)
      : isBrake
        ? -2 + Math.round(Math.sin(time * 13) * 1.4)
        : isSurprise
          ? -3
          : pose === 'jump'
            ? -2
            : isPose
              ? Math.round(Math.sin(time * 6.5) * -1)
              : Math.round(Math.sin(time * 2.8) * 0.6);

  // Ground shadow shrinks during hops / fades during dash
  if (isDash) {
    r(1, -14, 1, 28, 1);
  } else if (isSurprise || isBrake || pose === 'jump') {
    r(1, -10, 0, 21, 2);
  } else {
    r(1, -14, 0, 29, 2);
  }

  // Wind streaks / brake skid puffs (unmistakably distinct scroll choreography!)
  if (isDash) {
    const s = Math.floor(time * 16) % 5;
    r(4, -22 - s, -22, 8, 2);
    r(3, -20 - (s % 4), -12, 6, 1);
    r(5, -23 + (s % 3), -34, 7, 1);
  } else if (isBrake) {
    // Low heavy heel-skid plumes & chevron pushing forward against momentum
    const p = Math.floor(time * 12) % 3;
    r(5, 10 + p, -3, 7, 2);
    r(4, 13 + p, -7, 6, 2);
    r(3, 17, -10 + (p % 2), 4, 2);
    r(4, -17 - p, -4, 6, 2);
    r(3, -19, -8 + (p % 2), 4, 2);
    // Double braking deceleration ticks behind helmet
    r(4, 16, -34, 5, 2);
    r(3, 19, -28, 4, 2);
  }

  // Legs & racing boots (forward lean in dash, braced heels-planted squat in brake)
  const lLegX = isDash ? -10 : isBrake ? -11 : isSalute ? -7 : -6;
  const rLegX = isDash ? 1 : isBrake ? 5 : 3;
  const lLift = isDash ? -3 : isBrake ? 1 : 0;
  const rLift = isDash ? -1 : isBrake ? -1 : 0;

  // Left leg
  r(1, lLegX - 1, -12 + lLift, 8, 10);
  r(2, lLegX, -11 + lLift, 6, 8);
  r(4, lLegX, -6 + lLift, 6, 2);
  r(3, lLegX - 1, -3 + lLift, 9, 3);
  r(5, lLegX + 5, -2 + lLift, 3, 2);
  // Right leg
  r(1, rLegX - 1, -12 + rLift, 8, 10);
  r(2, rLegX, -11 + rLift, 6, 8);
  r(4, rLegX, -6 + rLift, 6, 2);
  r(3, rLegX - 1, -3 + rLift, 9, 3);
  r(5, rLegX + 5, -2 + rLift, 3, 2);

  // Torso (lean forward in dash, brace backward low in brake, compact in sleep)
  const leanX = isDash ? 3 : isBrake ? -3 : 0;
  ctx.translate(leanX, isBrake ? bob + 2 : bob);

  // Racing suit jacket with crisp rim & chest racing bars
  r(1, -10, -28, 20, 18);
  r(2, -9, -27, 18, 16);
  r(3, -8, -26, 15, 13);
  r(1, -4, -25, 8, 13);
  r(4, -8, -14, 16, 2);
  r(5, -2, -22, 1, 5);
  r(5, 0, -22, 1, 5);
  r(5, 2, -22, 1, 5);
  // Shoulder highlight bevel
  r(4, -8, -26, 6, 2);

  // Left arm (pose-aware!)
  if (isPose) {
    // Celebratory double-raised-fists podium victory stance (NO pointing, NO car!)
    const lift = Math.round(Math.sin(time * 6.5) * 1);
    line(3, -9, -24, -17, -38 + lift, 4);
    r(5, -20, -43 + lift, 6, 5);
  } else if (isSalute || isStop) {
    // Hand on hip (salute) or raised palm (stop)
    if (isStop) {
      line(3, -9, -23, -15, -30, 4);
      r(5, -17, -34, 5, 6);
    } else {
      line(2, -9, -23, -13, -18, 3);
      line(2, -13, -18, -9, -14, 3);
      r(4, -10, -16, 4, 4);
    }
  } else if (isBoard) {
    line(2, -9, -22, -12, -15, 3);
    r(4, -11, -16, 4, 4);
  } else if (isRadio) {
    // Calm low greeting wave with left glove
    const lw = Math.round(Math.sin(time * 3));
    line(3, -9, -22, -15, -27 + lw, 4);
    r(5, -17, -31 + lw, 5, 5);
  } else if (isBrake) {
    // Low braced arm angled back for balance during air-brake skid
    line(3, -9, -22, -16, -18, 4);
    r(5, -19, -19, 4, 4);
  } else {
    line(2, -9, -22, -13, -14, 4);
    r(4, -14, -14, 4, 4);
  }

  // Flag pole drawn BEHIND right glove (fixes layering cut & keeps jump inside canvas!)
  if (isFlag) {
    const flagTop = pose === 'jump' ? -50 : -52;
    line(4, 15, -12, 15, flagTop, 2);
    drawChequeredFlag(pen, 17, flagTop, time);
  }

  // Right arm & oversized distinct prop (≥ 2px bold silhouettes!)
  if (isFlag) {
    const fw = Math.round(Math.sin(time * 5) * 1);
    line(3, 7, -23, 14, -28 + fw, 4);
    r(5, 12, -31 + fw, 6, 5);
  } else if (isPose) {
    const lift = Math.round(Math.sin(time * 6.5) * 1);
    line(3, 7, -24, 17, -38 + lift, 4);
    r(5, 15, -43 + lift, 6, 5);
    // Victory sparkles beside raised fists
    r(5, -21, -50, 1, 5);
    r(5, -23, -48, 5, 1);
    r(5, 22, -50, 1, 5);
    r(5, 20, -48, 5, 1);
  } else if (isSalute) {
    // Crisp visor-tip salute
    line(3, 7, -24, 13, -32, 4);
    line(4, 13, -32, 8, -39, 3);
    r(5, 5, -41, 6, 4);
  } else if (isBoard) {
    // Present the board away from the suit. Two bold rows survive scaling down.
    const raise=Math.round(Math.sin(time*2));
    line(3, 7,-23,16,-18+raise,4);
    r(1,14,-33+raise,20,24);
    r(5,15,-32+raise,18,22);
    r(0,17,-30+raise,14,18);
    const activeTop=Math.floor(time*.85)%2===0;
    for(let row=0;row<2;row++){
      const ink=(row===0)===activeTop?5:3;
      r(ink,19,-27+row*7+raise,3,3);
      r(ink,24,-27+row*7+raise,5,3);
    }
    r(4,12,-20+raise,5,5);
  } else if (isWrench) {
    // Oversized Crescent Wrench swung OUTWARD (+x, clear of helmet!) rocking ±9° with a crisp spark at peak!
    const swing = Math.sin(time * 4.2);
    ctx.save();
    ctx.translate(14, -23);
    ctx.rotate(0.54 + swing * 0.105);
    // Shaft
    r(1, -2, -19, 5, 20);
    r(5, -1, -18, 4, 18);
    // U-jaw wrench head
    r(1, -6, -25, 13, 9);
    r(5, -5, -24, 11, 7);
    r(0, -2, -25, 5, 5); // open jaw cut
    // Spark at peak twist
    if (swing > 0.65) {
      r(5, -1, -32, 1, 6);
      r(5, -4, -29, 7, 1);
      r(4, -2, -30, 3, 3);
    }
    ctx.restore();
    line(3, 7, -23, 13, -24, 4);
    r(5, 10, -26, 6, 5);
  } else if (isRadio) {
    // Pit-radio ear antenna + curved mic boom + pulsing signal arcs
    line(4, -14, -36, -14, -50, 1);
    r(5, -15, -52, 3, 3);
    const pulse = Math.floor(time * 2) % 3;
    if (pulse >= 1) {
      r(4, -19, -54, 1, 5);
      r(4, -18, -55, 2, 1);
      r(4, -18, -49, 2, 1);
    }
    if (pulse >= 2) {
      r(5, -23, -56, 1, 9);
    }
    // The hand is drawn after the helmet.
  } else if (isThumb) {
    // Big proud thumbs-up + small sparkle
    const hop = Math.round(Math.max(0, Math.sin(time * 9)) * 1);
    line(3, 7, -22, 15, -26 - hop, 4);
    r(1, 13, -32 - hop, 7, 7);
    r(5, 14, -31 - hop, 5, 5);
    r(5, 15, -36 - hop, 3, 5); // bold upright thumb!
    r(5, 21, -41, 1, 5);
    r(5, 19, -39, 5, 1);
  } else if (isInspect) {
    // Oversized Magnifying Loupe drifting smoothly ±2px
    const dx = Math.round(Math.sin(time * 2.6) * 2);
    line(3, 7, -21, 13 + dx, -23, 3);
    line(4, 13 + dx, -22, 17 + dx, -28, 3);
    ring(1, 19 + dx, -33, 8, 5);
    ring(5, 19 + dx, -33, 7, 5);
    r(1, 15 + dx, -37, 8, 8);
    // Specular diagonal lens sheen
    line(5, 16 + dx, -35, 20 + dx, -31, 1);
    r(5, 11 + dx, -24, 4, 4);
  } else if (isCoffee) {
    // Chunky Coffee Mug + drifting wavy steam
    line(3, 7, -22, 13, -19, 3);
    r(1, 11, -24, 10, 10);
    r(5, 12, -23, 8, 8);
    r(4, 20, -22, 3, 5);
    r(0, 20, -21, 2, 3);
    r(2, 13, -22, 6, 2);
    const sw = Math.round(Math.sin(time * 4) * 1.5);
    r(5, 14 + sw, -29, 2, 3);
    r(4, 16 - sw, -34, 2, 3);
  } else if (isGame) {
    // Upright Retro Handheld (NOT a flat plank!)
    line(3, 7, -22, 13, -19, 3);
    r(1, 10, -28, 12, 15);
    r(4, 11, -27, 10, 13);
    r(0, 12, -25, 8, 6);
    const dot = Math.floor(time * 5) % 4;
    r(5, 13 + dot, -23, 2, 2);
    r(1, 13, -18, 3, 1);
    r(1, 14, -19, 1, 3);
    r(5, 18, -18, 1, 1);
    r(5, 20, -19, 1, 1);
  } else if (isCode) {
    // Mini terminal laptop with scrolling cursor line
    line(3, 7, -21, 13, -18, 3);
    r(1, 10, -26, 16, 11);
    r(0, 11, -25, 14, 8);
    const lw = 3 + (Math.floor(time * 5) % 6);
    r(5, 13, -23, lw, 1);
    r(4, 13, -20, 8, 1);
    r(5, 9, -15, 18, 2);
  } else if (isBook) {
    // Open comic book with panel stripes
    line(3, 7, -21, 13, -18, 3);
    r(1, 9, -27, 18, 13);
    r(4, 10, -26, 7, 11);
    r(5, 19, -26, 7, 11);
    r(0, 17, -26, 2, 11);
    r(2, 11, -24, 5, 2);
    r(2, 11, -20, 5, 2);
    r(2, 20, -23, 5, 4);
  } else if (isFilm) {
    // Clapperboard with hinged striped top bar
    const clap = Math.floor(time * 2.5) % 2 === 0 ? -1 : 0;
    line(3, 7, -21, 13, -18, 3);
    r(1, 10, -26, 16, 12);
    r(4, 11, -22, 14, 7);
    r(0, 13, -20, 10, 3);
    r(4, 10, -26, 2, 2); // left hinge pivot
    r(5, 10, -27 + clap, 16, 3);
    r(0, 12, -27 + clap, 3, 3);
    r(0, 18, -27 + clap, 3, 3);
    r(0, 23, -27 + clap, 3, 3);
  } else if (isStop) {
    line(3, 7, -23, 14, -30, 4);
    r(5, 13, -34, 5, 6);
  } else if (isBrake) {
    // Extended forward bracing glove pushing against stop
    line(3, 7, -23, 16, -24, 4);
    r(5, 15, -27, 5, 6);
  } else {
    line(3, 7, -22, 12, -14, 4);
    r(5, 11, -14, 4, 4);
  }

  // Helmet head (fixed relative to torso)
  const mood = isSleep
    ? 'sleep'
    : isSurprise ? 'surprise'
    : isFlag ? 'welcome'
    : (isSmile || isThumb || isPose)
      ? 'wink'
      : 'normal';
  const headY = isSleep ? -35 : isDash ? -37 : -38;
  drawHelmet(pen, isDash ? 2 : 0, headY, [gaze[0]*facing,gaze[1]], mood, time, eyes);
  // The raised glove and microphone sit in front of the helmet.
  if(isRadio){
    line(3,8,-22,17,-27,4);
    line(4,17,-27,14,-37,4);
    r(1,11,-42,8,11);
    r(5,12,-40,6,7);
    line(4,13,-34,7,-30,2);
    r(5,5,-31,5,3);
  }

  // Floating status glyphs clear above helmet crown
  if (isSleep) {
    const zFloat = Math.round((time * 2.2) % 3);
    // Small 'z'
    r(4, 11, -47 - zFloat, 4, 1);
    line(4, 14, -47 - zFloat, 11, -44 - zFloat);
    r(4, 11, -44 - zFloat, 4, 1);
    // Larger 'Z'
    r(5, 17, -53 - zFloat, 5, 1);
    line(5, 21, -53 - zFloat, 17, -48 - zFloat);
    r(5, 17, -48 - zFloat, 5, 1);
  } else if (isConfused) {
    // Clean legible '?' floating clear above right crown
    r(5, 14, -55, 5, 1);
    r(5, 18, -54, 2, 3);
    r(5, 15, -51, 4, 1);
    r(5, 15, -50, 2, 2);
    r(5, 15, -46, 2, 2);
  } else if (isSurprise) {
    // Crisp '!' spark on double-take greeting hop (strictly inside 64x64 top edge!)
    r(5, 14, -53, 2, 5);
    r(5, 14, -46, 2, 2);
  }

  ctx.restore();
  if (pixels === 'coarse') {
    applyCoarsePixels(canvas, 2);
  }
}

// Standalone F1 car element (exact pit-stop car sprite, separate from the driver!).
export function drawRaceCar(canvas, time = 0, colors = null, rev = false) {
  const ctx = canvas.getContext('2d');
  const cw = canvas.width;
  const ch = canvas.height;
  const pal = buildRamp(colors);
  const pen = makePen(ctx, pal);
  const { r, line, disc } = pen;
  const sc = Math.min(cw / 124, ch / 44);

  const drawTire = (x, y, f, bright) => {
    disc(0, x, y, 10);
    disc(2, x, y, 9);
    disc(0, x, y, 8);
    disc(bright ? 4 : 3, x, y, 5);
    disc(0, x, y, 4);
    for (let j = 0; j < 5; j++) {
      const a = f + j * 1.257;
      line(3, x, y, x + 4 * Math.cos(a), y + 4 * Math.sin(a));
    }
    r(5, x - 1, y - 1, 3, 3);
    r(4, x - 3, y - 9, 6, 1);
  };

  ctx.clearRect(0, 0, cw, ch);
  ctx.save();
  ctx.scale(sc, sc);
  ctx.translate(6, 39 + (rev ? Math.round(Math.sin(time * 28) * 0.6) : 0));

  r(1, 0, 0, 109, 2);
  r(3, 6, -29, 4, 22);
  r(4, 1, -31, 18, 5);
  r(5, 0, -32, 20, 2);
  r(2, 4, -26, 11, 2);
  r(3, 10, -16, 85, 11);
  r(5, 12, -16, 72, 2);
  r(2, 28, -8, 65, 5);
  for (let j = 0; j < 14; j++) r(4, 19 + j, -16 - j, 36 - j, 1);
  r(5, 33, -30, 12, 2);
  r(0, 46, -30, 12, 10);
  disc(5, 55, -23, 5);
  r(0, 55, -25, 6, 3);
  line(4, 60, -20, 71, -16, 3);
  r(0, 28, -14, 38, 7);
  r(2, 36, -13, 23, 2);
  r(4, 42, -14, 3, 7);
  r(4, 47, -14, 3, 7);
  line(4, 76, -16, 107, -7, 3);
  r(5, 97, -7, 17, 3);
  r(3, 92, -4, 23, 3);
  r(2, 108, -10, 6, 6);

  const spin = rev ? time * 12 : 0;
  drawTire(20, -10, spin, false);
  drawTire(85, -10, spin, true);

  if (rev) {
    for (let j = 0; j < 4; j++) r(3, -5 - j * 3, -4 - j * 4, 8 - j, 1);
  }
  ctx.restore();
}
