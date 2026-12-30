// CLS-free, accessible BIDIRECTIONAL scroll-typing controller (Option A).
// - Full semantic text stays in normal DOM flow with color: transparent; text-shadow: none (zero CLS, Ctrl+F works!)
// - Sliced visible text renders inside an aria-hidden="true" pointer-events: none overlay
// - Scroll DOWN types characters forward; scroll UP smoothly deletes/retracts characters backward!
// - Typing Speed (cfg.typingSpeed cps) controls the smooth chase velocity in both directions
// - Tab focus pins that focused section visible; prefers-reduced-motion shows all text instantly

export class TypingController {
  constructor(scrollEl, getCfg, onDirty) {
    this.scrollEl = scrollEl;
    this.getCfg = getCfg;
    this.onDirty = onDirty;
    this.items = [];
    this.rafId = null;
    this.settleTimer = null;
    this.lastScrollTop = 0;
    this.lastScrollDir = 0;
    this.isSettled = false;
    this.lastTick = 0;
    this.reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    window.matchMedia('(prefers-reduced-motion: reduce)').addEventListener?.('change', (e) => {
      this.reduced = e.matches;
      if (this.reduced) this.revealAll();
      else this.evaluate();
    });
  }

  mount(container) {
    this.cancelTimers();
    this.items = [];
    this.isSettled = false;
    this.lastScrollDir = 0;
    this.lastScrollTop = this.scrollEl.scrollTop;

    const nodes = container.querySelectorAll('[data-type]');
    nodes.forEach((el) => {
      const mode = el.getAttribute('data-type'); // 'heading' | 'body' | 'attr' | 'box'
      if (mode === 'box') {
        const item = { el, mode, drawn: this.reduced, pinned: false };
        el.classList.toggle('is-drawn', this.reduced);
        this.items.push(item);
        return;
      }

      const raw = el.dataset.fullText ?? el.textContent.trim();
      el.dataset.fullText = raw;

      // Text-preserving inline mode: keeps exact textContent (e.g. phone/link rows)
      // and renders the typed slice via CSS ::before { content: attr(data-typed) }.
      if (mode === 'attr') {
        el.classList.add('type-attr');
        el.dataset.typed = this.reduced ? raw : '';
        el.classList.toggle('is-typed', this.reduced);
        this.items.push({
          el,
          mode,
          full: raw,
          total: raw.length,
          shown: this.reduced ? raw.length : 0,
          target: this.reduced ? raw.length : 0,
          frac: this.reduced ? raw.length : 0,
          pinned: false,
        });
        return;
      }

      el.classList.add('type-host');

      el.textContent = '';
      const reserve = document.createElement('span');
      reserve.className = 'type-reserve';
      reserve.textContent = raw;

      const overlay = document.createElement('span');
      overlay.className = 'type-overlay';
      overlay.setAttribute('aria-hidden', 'true');
      const textNode = document.createTextNode(this.reduced ? raw : '');
      const caret = document.createElement('span');
      caret.className = 'type-caret';
      caret.setAttribute('data-style', this._cursorStyle());
      overlay.appendChild(textNode);
      overlay.appendChild(caret);

      el.appendChild(reserve);
      el.appendChild(overlay);

      this.items.push({
        el,
        mode,
        overlay,
        textNode,
        caret,
        full: raw,
        total: raw.length,
        shown: this.reduced ? raw.length : 0,
        target: this.reduced ? raw.length : 0,
        frac: this.reduced ? raw.length : 0,
        pinned: false,
      });
    });

    if (this._focusBound && this._boundContainer) {
      this._boundContainer.removeEventListener('focusin', this._focusBound);
    }
    this._boundContainer = container;
    this._focusBound = (e) => {
      // Only pin on keyboard focus (:focus-visible) so mouse clicks (e.g. [ COPY ])
      // don't lock a section open when the user scrolls back up under Option A.
      let isKeyboard = true;
      try {
        isKeyboard = Boolean(e.target.matches?.(':focus-visible'));
      } catch {
        isKeyboard = false;
      }
      if (!isKeyboard) return;
      const section = e.target.closest?.('[data-section], .project-card, .contact-box');
      if (!section) return;
      for (const item of this.items) {
        if (section.contains(item.el) || item.el.contains(section)) {
          item.pinned = true;
          this._applyInstant(item, item.mode === 'box' ? true : item.total);
        }
      }
    };
    container.addEventListener('focusin', this._focusBound);

    this.evaluate();
  }

  _cursorStyle() {
    const s = this.getCfg().cursorStyle;
    return s === '█' || s === '|' ? s : '_';
  }

  syncCursorStyle() {
    const s = this._cursorStyle();
    for (const item of this.items) {
      if (item.caret) item.caret.setAttribute('data-style', s);
    }
  }

  _updateCaret(activeItem) {
    const isCreative = this.getCfg().checkpoint !== 'cp1';
    for (const item of this.items) {
      if (!item.caret) continue;
      const on = isCreative && !this.reduced && item === activeItem;
      item.caret.classList.toggle('is-active', on);
    }
  }

  _applyInstant(item, val) {
    if (item.mode === 'box') {
      item.drawn = Boolean(val);
      item.el.classList.toggle('is-drawn', item.drawn);
      return;
    }
    item.shown = Math.max(0, Math.min(item.total, Math.round(val)));
    item.target = item.shown;
    item.frac = item.shown;
    if (item.mode === 'attr') {
      item.el.dataset.typed = item.full.slice(0, item.shown);
    } else {
      item.textNode.nodeValue = item.full.slice(0, item.shown);
    }
    item.el.classList.toggle('is-typed', item.shown >= item.total);
  }

  _computeTarget(item, vpTop, vpH, atBottom) {
    if (this.reduced || atBottom) {
      return item.mode === 'box' ? true : item.total;
    }
    const r = item.el.getBoundingClientRect();
    const topRel = r.top - vpTop;

    // Release keyboard pin once the user scrolls this block fully back below the fold.
    if (item.pinned) {
      if (topRel >= vpH) item.pinned = false;
      else return item.mode === 'box' ? true : item.total;
    }

    if (item.mode === 'box') {
      return topRel < vpH * 0.88;
    }

    const enterY = vpH * 0.98;
    const baseSpan = this.getCfg().scrubSpan || 180;
    const span = item.mode === 'heading'
      ? Math.max(70, baseSpan * 0.62)
      : Math.max(85, baseSpan * 0.68);

    // After scrolling pauses, finish any clearly visible line so fast flicks never hang mid-word.
    if (this.isSettled && r.bottom > vpTop + 8 && topRel < vpH - 8) {
      return item.total;
    }
    if (topRel >= enterY) return 0; // Below fold -> erased / retracted cleanly!
    const progress = Math.min(1, Math.max(0, (enterY - topRel) / span));
    // Short inline link values (e.g. "View PDF") type out cleanly without stalling mid-phrase on a space.
    if (item.mode === 'attr' && item.total <= 18 && progress >= 0.08) {
      return item.total;
    }
    // Scrub both directions, but let the current word finish when scrolling pauses.
    let target = Math.round(item.total * progress);
    while (target > 0 && target < item.total && !/\s/.test(item.full[target])) target++;
    return target;
  }

  _scheduleSettle() {
    if (this.settleTimer) clearTimeout(this.settleTimer);
    this.settleTimer = setTimeout(() => {
      this.settleTimer = null;
      this.isSettled = true;
      this.evaluate(true);
    }, 500);
  }

  evaluate(fromSettle = false) {
    if (!this.items.length) return;
    const curTop = this.scrollEl.scrollTop;
    if (!fromSettle) {
      const delta = curTop - this.lastScrollTop;
      if (Math.abs(delta) > 0.5) {
        this.lastScrollDir = delta > 0 ? 1 : -1;
        this.isSettled = false;
        this._scheduleSettle();
      } else if (!this.isSettled && !this.settleTimer && curTop > 0) {
        this._scheduleSettle();
      }
      this.lastScrollTop = curTop;
    }
    const vp = this.scrollEl.getBoundingClientRect();
    const vpH = Math.max(1, vp.height);
    const atBottom = curTop + vpH >= this.scrollEl.scrollHeight - 16;
    this.isAtBottom = atBottom;

    let needsLoop = false;
    for (const item of this.items) {
      const tgt = this._computeTarget(item, vp.top, vpH, atBottom);
      if (item.mode === 'box') {
        if (tgt !== item.drawn) {
          item.drawn = tgt;
          item.el.classList.toggle('is-drawn', tgt);
          if (this.onDirty) this.onDirty();
        }
        continue;
      }

      if (this.reduced || item.pinned) {
        if (item.shown !== item.total) this._applyInstant(item, item.total);
        continue;
      }

      item.target = tgt;
      if (item.shown !== item.target) needsLoop = true;
    }

    if (needsLoop && !this.rafId) {
      this.lastTick = performance.now();
      this.rafId = requestAnimationFrame((now) => this._step(now));
    } else if (!needsLoop) {
      // Creative v2: keep cursor parked at last partially visible line (if any) when paused mid-scroll.
      let partial = null;
      for (const it of this.items) {
        if (it.mode !== 'box' && it.shown > 0 && it.shown < it.total) partial = it;
      }
      this._updateCaret(partial);
    }
  }

  _step(now) {
    this.rafId = null;
    const dt = Math.min(0.08, Math.max(0.001, (now - this.lastTick) / 1000));
    this.lastTick = now;

    // Chase target smoothly forward (typing) OR backward (erasing) at cfg.typingSpeed cps.
    const cfg = this.getCfg();
    const isCreative = cfg.checkpoint !== 'cp1';
    const baseSpeed = Math.max(25, cfg.typingSpeed || 68);
    let active = false;
    let changed = false;

    const textItems = this.items.filter((it) => it.mode !== 'box');
    const pendingForward = textItems.filter((it) => it.shown < it.target);
    const pendingBack = textItems.filter((it) => it.shown > it.target);
    let caretItem = null;

    if (isCreative) {
      // Single-beam feel when scrolling gently (<= 2 pending items);
      // flush briskly in parallel during fast scrolls / jumps so lines never strand half-typed!
      const leadFwd = pendingForward[0] || null;
      const leadBack = pendingBack[pendingBack.length - 1] || null;
      const isJump = pendingForward.length > 2 || pendingBack.length > 2 || this.isAtBottom || this.isSettled;
      const targetsToMove = isJump
        ? textItems.filter((it) => Math.abs(it.target - it.frac) > 0.01 || it.shown !== it.target)
        : [leadFwd, leadBack].filter(Boolean);

      for (const item of targetsToMove) {
        const diff = item.target - item.frac;
        const dist = Math.abs(diff);
        const speedBoost = this.isSettled ? 4.5 : (isJump ? 2.4 : 1.0);
        const scale = Math.max(1.5, item.total / 22, dist / 11) * speedBoost;
        const step = baseSpeed * scale * dt;
        if (dist <= step) item.frac = item.target;
        else item.frac += Math.sign(diff) * step;

        const nextShown = Math.max(0, Math.min(item.total, Math.round(item.frac)));
        if (nextShown !== item.shown) {
          item.shown = nextShown;
          if (item.mode === 'attr') item.el.dataset.typed = item.full.slice(0, item.shown);
          else item.textNode.nodeValue = item.full.slice(0, item.shown);
          item.el.classList.toggle('is-typed', item.shown >= item.total);
          changed = true;
        }
        if (item.shown !== item.target) active = true;
      }
      caretItem = leadFwd || leadBack || textItems.findLast((it) => it.caret && it.shown > 0 && it.shown < it.total) || null;
      this._updateCaret(caretItem);
      if (textItems.some((it) => it.shown !== it.target)) active = true;
    } else {
      for (const item of textItems) {
        const diff = item.target - item.frac;
        if (Math.abs(diff) < 0.01 && item.shown === item.target) continue;

        const dist = Math.abs(diff);
        const scale = Math.max(1, item.total / 34, dist / 18);
        const step = baseSpeed * scale * dt;
        if (dist <= step) item.frac = item.target;
        else item.frac += Math.sign(diff) * step;

        const nextShown = Math.max(0, Math.min(item.total, Math.round(item.frac)));
        if (nextShown !== item.shown) {
          item.shown = nextShown;
          if (item.mode === 'attr') item.el.dataset.typed = item.full.slice(0, item.shown);
          else item.textNode.nodeValue = item.full.slice(0, item.shown);
          item.el.classList.toggle('is-typed', item.shown >= item.total);
          changed = true;
        }
        if (item.shown !== item.target) active = true;
      }
      this._updateCaret(null);
    }

    if (changed && this.onDirty) this.onDirty();
    if (active) {
      this.rafId = requestAnimationFrame((t) => this._step(t));
    }
  }

  resetToStart() {
    this.cancelTimers();
    this.lastScrollTop = 0;
    this.lastScrollDir = 0;
    this.isSettled = false;
    for (const item of this.items) {
      item.pinned = false;
      if (this.reduced) {
        this._applyInstant(item, item.mode === 'box' ? true : item.total);
      } else {
        this._applyInstant(item, item.mode === 'box' ? false : 0);
      }
    }
    this.evaluate();
    if (this.onDirty) this.onDirty();
  }

  revealAll() {
    this.cancelTimers();
    for (const item of this.items) {
      this._applyInstant(item, item.mode === 'box' ? true : item.total);
    }
    this._updateCaret(null);
    if (this.onDirty) this.onDirty();
  }

  cancelTimers() {
    if (this.rafId) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    if (this.settleTimer) {
      clearTimeout(this.settleTimer);
      this.settleTimer = null;
    }
  }
}
