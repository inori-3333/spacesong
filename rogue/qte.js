/* SPACESONG ROGUE — QTE state machine + canvas presentation.
 *
 *   Rogue.QTE.start(spec)
 *   Rogue.QTE.active()            -> boolean
 *   Rogue.QTE.update(dt)
 *   Rogue.QTE.key(code)           -> true when this QTE consumed the keydown
 *   Rogue.QTE.keyUp(code)         -> true when this QTE consumed the keyup
 *   Rogue.QTE.click()             -> true when this QTE consumed the click
 *   Rogue.QTE.cancel()
 *   Rogue.QTE.draw(ctx, w, h)
 *
 * `keyUp` is an addition to the contract: the hold beat needs a release edge and
 * `key()` only mirrors keydown events. When the caller does not wire keyUp, a
 * passive window keyup listener (installed below) releases KeyE automatically,
 * so hold still works out of the box. Both paths are idempotent.
 *
 * Optional spec extras: `seed` (rhythm prompt determinism) and
 * `zoneScale` / `windowScale` / `judgeScale` (1 = contract windows, 1.2 = the
 * engineer perk's "+20% judgment zone"). Starting a QTE while another is active
 * silently abandons the old one without firing its callbacks.
 *
 * No DOM is created by this module.
 */
(function () {
  'use strict';

  const R = (window.Rogue = window.Rogue || {});
  const U = R.util;
  if (!U) {
    if (typeof console !== 'undefined' && console.error) {
      console.error('[Rogue.QTE] Rogue.util must load before Rogue.qte');
    }
    return;
  }

  const TAU = U.TAU;
  const clamp = U.clamp;
  const lerp = U.lerp;
  const mulberry32 = U.mulberry32;
  const shuffle = U.shuffle;

  /* ------------------------------------------------------------------ */
  /* palette + small helpers                                            */
  /* ------------------------------------------------------------------ */

  const COL = {
    text: '#eaffff',
    cyan: '#7fe9ff',
    cyanSoft: 'rgba(127,233,255,0.66)',
    cyanDim: 'rgba(127,233,255,0.24)',
    cyanFaint: 'rgba(127,233,255,0.09)',
    amber: '#ffb454',
    amberSoft: 'rgba(255,180,84,0.7)',
    green: '#58e6a6',
    greenDim: 'rgba(88,230,166,0.22)',
    danger: '#ff5f6d'
  };

  const FONT_STACK =
    'ui-monospace, SFMono-Regular, Menlo, Consolas, "PingFang SC", "Microsoft YaHei", monospace';

  const DEFAULT_TITLE = { timing: 'RESONANCE', hold: 'TENSION', rhythm: 'RHYTHM' };
  const DEFAULT_SUB = {
    timing: 'PRESS SPACE OR CLICK WHEN THE RING ALIGNS',
    hold: 'HOLD [E] · RELEASE INSIDE THE GREEN',
    rhythm: 'PRESS THE SHOWN KEY IN TIME'
  };

  const isNum = (v) => typeof v === 'number' && Number.isFinite(v);
  const text = (v, fallback) => (typeof v === 'string' && v.length ? v : fallback);
  const nowMs =
    typeof performance !== 'undefined' && performance && typeof performance.now === 'function'
      ? () => performance.now()
      : () => Date.now();

  function setFont(ctx, px, weight) {
    ctx.font = `${weight || 500} ${Math.max(7, Math.round(px))}px ${FONT_STACK}`;
  }

  function rrPath(ctx, x, y, w, h, r) {
    r = Math.max(0, Math.min(r, Math.abs(w) / 2, Math.abs(h) / 2));
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r);
    ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
  }

  function diamond(ctx, x, y, r) {
    ctx.beginPath();
    ctx.moveTo(x, y - r);
    ctx.lineTo(x + r, y);
    ctx.lineTo(x, y + r);
    ctx.lineTo(x - r, y);
    ctx.closePath();
  }

  function drawRing(ctx, x, y, r, color, lw, glow) {
    if (!(r > 0)) return;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, TAU);
    if (glow) {
      ctx.shadowColor = color;
      ctx.shadowBlur = glow;
    }
    ctx.strokeStyle = color;
    ctx.lineWidth = lw;
    ctx.stroke();
    if (glow) ctx.shadowBlur = 0;
  }

  function kindColor(kind) {
    return kind === 'perfect' ? COL.amber : kind === 'good' ? COL.cyan : COL.danger;
  }

  function keyLabel(code) {
    return code === 'Space' ? 'SPACE' : code === 'KeyA' ? 'A' : code === 'KeyD' ? 'D' : '?';
  }

  function normKey(code) {
    if (typeof code !== 'string') return '';
    if (code === ' ' || code === 'Space' || code === 'Spacebar') return 'Space';
    if (code.length === 1) {
      const c = code.toUpperCase();
      return c === ' ' ? 'Space' : 'Key' + c;
    }
    if (code === 'KeyA' || code === 'KeyD' || code === 'KeyE') return code;
    return code;
  }

  /* ------------------------------------------------------------------ */
  /* state                                                              */
  /* ------------------------------------------------------------------ */

  let S = null; // active beat state
  let lastSpec = null; // kept for the post-completion flash afterglow
  let flash = null; // { kind, text, sub, start, until, dur }

  /* ------------------------------------------------------------------ */
  /* beat setup                                                         */
  /* ------------------------------------------------------------------ */

  function makePrompts(n, seed) {
    const rnd = mulberry32(isNum(seed) ? seed >>> 0 : (Math.random() * 0x100000000) >>> 0);
    const keys = ['KeyA', 'KeyD', 'Space'];
    if (n <= 3) return shuffle(rnd, keys).slice(0, n);
    const out = [];
    for (let i = 0; i < n; i++) {
      let k = keys[Math.floor(rnd() * keys.length) % keys.length];
      if (i > 0 && k === out[i - 1]) {
        k = keys[(keys.indexOf(k) + 1 + (Math.floor(rnd() * 2) % 2)) % keys.length];
      }
      out.push(k);
    }
    return out;
  }

  function start(raw) {
    const src = raw && typeof raw === 'object' ? raw : {};
    const type = src.type === 'hold' || src.type === 'rhythm' ? src.type : 'timing';
    const difficulty = clamp(isNum(src.difficulty) ? src.difficulty : 1, 0.8, 1.4);

    let zoneRaw = 1;
    if (isNum(src.zoneScale)) zoneRaw = src.zoneScale;
    else if (isNum(src.windowScale)) zoneRaw = src.windowScale;
    else if (isNum(src.judgeScale)) zoneRaw = src.judgeScale;
    const zoneScale = clamp(zoneRaw, 0.5, 2);

    let beats = 3;
    if (type !== 'hold') {
      const b = isNum(src.beats) ? Math.round(src.beats) : 3;
      beats = clamp(b || 3, 1, 8);
    } else {
      beats = 1;
    }

    const spec = {
      type,
      title: text(src.title, DEFAULT_TITLE[type]),
      subtitle: text(src.subtitle, DEFAULT_SUB[type]),
      x: isNum(src.x) ? src.x : null,
      y: isNum(src.y) ? src.y : null,
      difficulty,
      zoneScale,
      total: beats,
      onDone: typeof src.onDone === 'function' ? src.onDone : null,
      onCancel: typeof src.onCancel === 'function' ? src.onCancel : null
    };

    const zoneHalf = clamp(0.085 * zoneScale, 0.05, 0.16);
    const zoneC = 0.8;

    S = {
      spec,
      type,
      total: beats,
      difficulty,
      duration: 1.1 / difficulty,
      perfectWin: 0.07 * zoneScale,
      goodWin: 0.18 * zoneScale,
      beatIndex: 0,
      beatT: 0,
      phase: type === 'hold' ? 'wait' : 'run',
      gapT: 0,
      gapDur: 0.28,
      finishT: 0,
      results: new Array(beats),
      prompts: type === 'rhythm' ? makePrompts(beats, src.seed) : null,
      t: 0,
      holdT: 0,
      holdV: 0,
      ramp: 1.35 / difficulty,
      zoneC,
      zone0: zoneC - zoneHalf,
      zone1: zoneC + zoneHalf,
      sweetHalf: zoneHalf * 0.45,
      idleT: 0,
      idleLimit: 4,
      onDone: spec.onDone,
      onCancel: spec.onCancel
    };

    lastSpec = spec;
    flash = null;
  }

  /* ------------------------------------------------------------------ */
  /* completion                                                         */
  /* ------------------------------------------------------------------ */

  function safeCall(fn, arg) {
    if (!fn) return;
    try {
      fn(arg);
    } catch (err) {
      if (typeof console !== 'undefined' && console.error) {
        console.error('[Rogue.QTE] callback threw', err);
      }
    }
  }

  function summarize(s) {
    let perfects = 0;
    let goods = 0;
    let misses = 0;
    for (let i = 0; i < s.total; i++) {
      const r = s.results[i];
      if (r === 'perfect') perfects++;
      else if (r === 'good') goods++;
      else misses++;
    }
    const quality = clamp((perfects + 0.5 * goods) / s.total, 0, 1);
    return { quality, perfects, goods, misses, canceled: false };
  }

  function finish(canceled) {
    const s = S;
    if (!s) return;
    S = null;
    if (canceled) {
      flash = null;
      safeCall(s.onCancel);
      return;
    }
    const result = summarize(s);
    safeCall(s.onDone, result);
  }

  /* ------------------------------------------------------------------ */
  /* judgment                                                           */
  /* ------------------------------------------------------------------ */

  function triggerFlash(kind, sub) {
    const k = kind === 'perfect' ? 'perfect' : kind === 'good' ? 'good' : 'miss';
    const t = nowMs();
    flash = {
      kind: k,
      text: k === 'perfect' ? 'PERFECT' : k === 'good' ? 'GOOD' : 'MISS',
      sub: sub || '',
      dur: 0.62,
      start: t,
      until: t + 620
    };
  }

  function resolveBeat(kind, sub) {
    const s = S;
    if (!s) return;
    s.results[s.beatIndex] = kind;
    triggerFlash(kind, sub);
    if (s.beatIndex >= s.total - 1) {
      // Hold the overlay open for a beat so the last judgment flash is visible
      // (callers typically leave "QTE mode" in onDone).
      s.phase = 'finish';
      s.finishT = 0.4;
      return;
    }
    s.phase = 'gap';
    s.gapT = s.gapDur;
  }

  function pressTiming() {
    const s = S;
    if (!s || s.type !== 'timing' || s.phase !== 'run') return;
    const err = s.beatT - s.duration;
    if (Math.abs(err) <= s.perfectWin) resolveBeat('perfect', '');
    else if (Math.abs(err) <= s.goodWin) resolveBeat('good', '');
    else resolveBeat('miss', err < 0 ? 'EARLY' : 'LATE');
  }

  function pressRhythm(k) {
    const s = S;
    if (!s || s.type !== 'rhythm' || s.phase !== 'run') return;
    if (k !== s.prompts[s.beatIndex]) {
      resolveBeat('miss', 'WRONG KEY');
      return;
    }
    const err = s.beatT - s.duration;
    if (Math.abs(err) <= s.perfectWin) resolveBeat('perfect', '');
    else if (Math.abs(err) <= s.goodWin) resolveBeat('good', '');
    else resolveBeat('miss', err < 0 ? 'EARLY' : 'LATE');
  }

  function releaseHold() {
    const s = S;
    if (!s || s.type !== 'hold' || s.phase !== 'hold') return;
    const v = clamp(s.holdT / s.ramp, 0, 1);
    s.holdV = v;
    if (v < s.zone0) resolveBeat('miss', 'WEAK');
    else if (v > s.zone1) resolveBeat('miss', 'SNAP');
    else if (Math.abs(v - s.zoneC) > s.sweetHalf) resolveBeat('good', '');
    else resolveBeat('perfect', '');
  }

  /* ------------------------------------------------------------------ */
  /* public input                                                       */
  /* ------------------------------------------------------------------ */

  function active() {
    return S !== null;
  }

  function key(code) {
    if (!S) return false;
    const k = normKey(code);
    if (S.type === 'timing') {
      if (k !== 'Space') return false;
      if (S.phase === 'run') pressTiming();
      return true;
    }
    if (S.type === 'hold') {
      if (k !== 'KeyE') return false;
      if (S.phase === 'wait') {
        S.phase = 'hold';
        S.holdT = 0;
        S.holdV = 0;
      }
      return true;
    }
    if (k !== 'KeyA' && k !== 'KeyD' && k !== 'Space') return false;
    if (S.phase === 'run') pressRhythm(k);
    return true;
  }

  function keyUp(code) {
    if (!S || S.type !== 'hold') return false;
    if (normKey(code) !== 'KeyE') return false;
    if (S.phase === 'hold') releaseHold();
    return true;
  }

  function click() {
    if (!S || S.type !== 'timing') return false;
    if (S.phase === 'run') pressTiming();
    return true;
  }

  function cancel() {
    if (!S) return false;
    finish(true);
    return true;
  }

  /* Passive safety net: make hold work even if the caller only mirrors keydowns
     through QTE.key(). It never prevents default and does nothing unless a hold
     QTE is currently waiting for its release edge. */
  if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
    window.addEventListener(
      'keyup',
      function (ev) {
        if (!S || S.type !== 'hold') return;
        const code = ev && (ev.code || ev.key);
        if (normKey(code) === 'KeyE') keyUp('KeyE');
      },
      { passive: true }
    );
  }

  /* ------------------------------------------------------------------ */
  /* update                                                             */
  /* ------------------------------------------------------------------ */

  function update(dt) {
    const raw = Number(dt);
    if (!Number.isFinite(raw) || raw <= 0) return;
    const step = Math.min(raw, 0.1);

    if (!S) return;
    const s = S;
    s.t += step;

    if (s.phase === 'finish') {
      s.finishT -= step;
      if (s.finishT <= 0) finish(false);
      return;
    }

    if (s.type === 'hold') {
      if (s.phase === 'wait') {
        s.idleT += step;
        if (s.idleT >= s.idleLimit) resolveBeat('miss', 'NO INPUT');
        return;
      }
      if (s.phase === 'hold') {
        s.holdT += step;
        const v = s.holdT / s.ramp;
        s.holdV = clamp(v, 0, 1);
        if (v >= 1) resolveBeat('miss', 'SNAP');
      }
      return;
    }

    if (s.phase === 'gap') {
      s.gapT -= step;
      if (s.gapT <= 0) {
        s.beatIndex += 1;
        s.beatT = 0;
        s.phase = 'run';
      }
      return;
    }

    // 'run'
    s.beatT += step;
    if (s.beatT > s.duration + s.goodWin) {
      resolveBeat('miss', s.type === 'rhythm' ? 'NO INPUT' : 'LATE');
    }
  }

  /* ------------------------------------------------------------------ */
  /* layout                                                             */
  /* ------------------------------------------------------------------ */

  function layout(spec, w, h) {
    const sc = clamp(Math.min(w, h) / 760, 0.62, 1.3);
    let cx = isNum(spec.x) ? spec.x : w / 2;
    let cy = isNum(spec.y) ? spec.y : h / 2;

    if (spec.type === 'rhythm') {
      const n = spec.total;
      let r = 42 * sc;
      let spacing = r * 2.9;
      let span = (n - 1) * spacing + r * 2;
      const maxW = Math.max(80, w - 56);
      if (span > maxW) {
        const k = maxW / span;
        r *= k;
        spacing *= k;
        span *= k;
      }
      const half = span / 2;
      cx = clamp(cx, half + 12, Math.max(half + 12, w - half - 12));
      cy = clamp(cy, r + 120 * sc, Math.max(r + 120 * sc, h - r - 84 * sc));
      return { s: sc, cx, cy, r, spacing, total: n, type: spec.type };
    }

    if (spec.type === 'hold') {
      let bw = clamp(w * 0.52, 220 * sc, 520 * sc);
      if (bw > w - 48) bw = Math.max(90, w - 48);
      const half = bw / 2;
      cx = clamp(cx, half + 16, Math.max(half + 16, w - half - 16));
      cy = clamp(cy, 142 * sc, Math.max(142 * sc, h - 84 * sc));
      return { s: sc, cx, cy, bw, bh: 14 * sc, type: spec.type };
    }

    const R0 = 176 * sc;
    const R1 = 56 * sc;
    const half = R0 + 16;
    cx = clamp(cx, half, Math.max(half, w - half));
    cy = clamp(cy, R0 + 70 * sc, Math.max(R0 + 70 * sc, h - R0 - 60 * sc));
    return { s: sc, cx, cy, R0, R1, type: spec.type };
  }

  /* ------------------------------------------------------------------ */
  /* drawing                                                            */
  /* ------------------------------------------------------------------ */

  function drawHeading(ctx, spec, cx, titleY, subY, sc) {
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    setFont(ctx, 9.5 * sc, 600);
    ctx.fillStyle = COL.cyanDim;
    ctx.fillText('— ' + String(spec.type).toUpperCase() + ' —', cx, titleY - 21 * sc);
    setFont(ctx, 19 * sc, 700);
    ctx.fillStyle = COL.text;
    ctx.fillText(spec.title, cx, titleY);
    setFont(ctx, 11 * sc, 500);
    ctx.fillStyle = COL.cyanSoft;
    ctx.fillText(spec.subtitle, cx, subY);
  }

  function drawPips(ctx, x, y, sc, total, results, current) {
    const gap = 18 * sc;
    const start = x - ((total - 1) * gap) / 2;
    for (let i = 0; i < total; i++) {
      const px = start + i * gap;
      const r = 4.3 * sc;
      diamond(ctx, px, y, r);
      const res = results[i];
      if (res) {
        ctx.globalAlpha = 0.9;
        ctx.fillStyle = kindColor(res);
        ctx.fill();
        ctx.globalAlpha = 1;
      } else if (i === current) {
        ctx.fillStyle = COL.amber;
        ctx.fill();
      } else {
        ctx.strokeStyle = COL.cyanDim;
        ctx.lineWidth = 1;
        ctx.stroke();
      }
    }
  }

  function drawOverlay(ctx, L, w, h) {
    ctx.fillStyle = 'rgba(2,7,10,0.30)';
    ctx.fillRect(0, 0, w, h);
    if (typeof ctx.createRadialGradient === 'function') {
      const g = ctx.createRadialGradient(L.cx, L.cy, 0, L.cx, L.cy, Math.max(w, h) * 0.55);
      g.addColorStop(0, 'rgba(30,96,118,0.18)');
      g.addColorStop(0.6, 'rgba(8,26,34,0.06)');
      g.addColorStop(1, 'rgba(2,7,10,0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
    }
  }

  function drawTimingView(ctx, L) {
    const s = S;
    const sc = L.s;
    const cx = L.cx;
    const cy = L.cy;
    const R0 = L.R0;
    const R1 = L.R1;

    drawHeading(ctx, s.spec, cx, cy - R0 - 50 * sc, cy - R0 - 28 * sc, sc);

    drawRing(ctx, cx, cy, R0, COL.cyanFaint, 1, 0);
    const rot = s.t * 0.45;
    ctx.strokeStyle = COL.cyanFaint;
    ctx.lineWidth = 1;
    for (let i = 0; i < 12; i++) {
      const a = rot + (i * TAU) / 12;
      const r1 = R0 + 3 * sc;
      const r2 = R0 + (i % 3 === 0 ? 13 : 8) * sc;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1);
      ctx.lineTo(cx + Math.cos(a) * r2, cy + Math.sin(a) * r2);
      ctx.stroke();
    }

    const dv = (R0 - R1) / Math.max(0.05, s.duration);
    const goodHalf = Math.max(5, dv * s.goodWin);
    const perfHalf = Math.max(2.5, dv * s.perfectWin);

    ctx.beginPath();
    ctx.arc(cx, cy, R1, 0, TAU);
    ctx.lineWidth = goodHalf * 2;
    ctx.strokeStyle = 'rgba(127,233,255,0.18)';
    ctx.stroke();

    drawRing(ctx, cx, cy, R1 + goodHalf, 'rgba(127,233,255,0.18)', 1, 0);
    drawRing(ctx, cx, cy, Math.max(4, R1 - goodHalf), 'rgba(127,233,255,0.18)', 1, 0);

    ctx.beginPath();
    ctx.arc(cx, cy, R1, 0, TAU);
    ctx.lineWidth = perfHalf * 2;
    ctx.strokeStyle = 'rgba(255,180,84,0.34)';
    ctx.stroke();

    drawRing(ctx, cx, cy, R1, COL.amberSoft, 1.4, 8);

    if (s.phase === 'run') {
      const p = s.beatT / Math.max(0.05, s.duration);
      const rr = lerp(R0, R1, Math.min(p, 1 + s.goodWin / s.duration));
      const hot = rr <= R1 + goodHalf && rr >= R1 - goodHalf;
      drawRing(ctx, cx, cy, rr, hot ? COL.amber : COL.cyan, hot ? 3.4 * sc : 2.2 * sc, hot ? 18 : 9);
    }

    if (!flash) {
      setFont(ctx, 12 * sc, 700);
      ctx.fillStyle = COL.cyanSoft;
      ctx.fillText(String(s.beatIndex + 1) + ' / ' + String(s.total), cx, cy - 6 * sc);
    }

    drawPips(ctx, cx, cy + R0 + 30 * sc, sc, s.total, s.results, s.beatIndex);

    if (!flash) {
      setFont(ctx, 9.5 * sc, 500);
      ctx.fillStyle = COL.cyanDim;
      ctx.fillText('SPACE / CLICK', cx, cy + R0 + 50 * sc);
    }
  }

  function drawHoldView(ctx, L) {
    const s = S;
    const sc = L.s;
    const bw = L.bw;
    const bh = L.bh;
    const x0 = L.cx - bw / 2;
    const y0 = L.cy - bh / 2;

    drawHeading(ctx, s.spec, L.cx, L.cy - 108 * sc, L.cy - 84 * sc, sc);

    const v = s.phase === 'hold' ? clamp(s.holdT / s.ramp, 0, 1) : clamp(s.holdV || 0, 0, 1);

    rrPath(ctx, x0 - 2, y0 - 2, bw + 4, bh + 4, bh);
    ctx.fillStyle = 'rgba(3,12,16,0.86)';
    ctx.fill();
    ctx.strokeStyle = COL.cyanDim;
    ctx.lineWidth = 1;
    ctx.stroke();

    const zx0 = x0 + s.zone0 * bw;
    const zx1 = x0 + s.zone1 * bw;
    ctx.fillStyle = COL.greenDim;
    ctx.fillRect(zx0, y0, zx1 - zx0, bh);
    ctx.strokeStyle = COL.green;
    ctx.lineWidth = 1.5;
    ctx.strokeRect(zx0, y0, zx1 - zx0, bh);

    const sx = x0 + s.zoneC * bw;
    ctx.beginPath();
    ctx.moveTo(sx, y0 - 4 * sc);
    ctx.lineTo(sx, y0 + bh + 4 * sc);
    ctx.strokeStyle = COL.amberSoft;
    ctx.lineWidth = 1;
    ctx.stroke();

    if (v > 0) {
      if (typeof ctx.createLinearGradient === 'function') {
        const g = ctx.createLinearGradient(x0, 0, x0 + bw, 0);
        g.addColorStop(0, 'rgba(127,233,255,0.05)');
        g.addColorStop(1, 'rgba(127,233,255,0.30)');
        ctx.fillStyle = g;
      } else {
        ctx.fillStyle = 'rgba(127,233,255,0.18)';
      }
      ctx.fillRect(x0, y0, bw * v, bh);
    }

    const nx = x0 + bw * v;
    ctx.beginPath();
    ctx.moveTo(nx, y0 - 12 * sc);
    ctx.lineTo(nx, y0 + bh + 12 * sc);
    ctx.strokeStyle = COL.amber;
    ctx.lineWidth = 2.4 * sc;
    ctx.shadowColor = COL.amber;
    ctx.shadowBlur = 12;
    ctx.stroke();
    ctx.shadowBlur = 0;
    diamond(ctx, nx, y0 + bh + 17 * sc, 4.2 * sc);
    ctx.fillStyle = COL.amber;
    ctx.fill();

    const pulse = 0.7 + 0.3 * (0.5 + 0.5 * Math.sin(s.t * 4));
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    setFont(ctx, 11 * sc, 700);
    if (s.phase === 'finish') {
      // the judgment flash carries the result; no prompt during the finish beat
    } else if (s.phase === 'hold') {
      ctx.fillStyle = COL.amber;
      ctx.fillText('RELEASE IN THE GREEN', L.cx, L.cy + 38 * sc);
    } else {
      ctx.globalAlpha = pulse;
      ctx.fillStyle = COL.cyanSoft;
      ctx.fillText('HOLD [ E ]', L.cx, L.cy + 38 * sc);
      ctx.globalAlpha = 1;
    }

    drawPips(ctx, L.cx, L.cy + 68 * sc, sc, s.total, s.results, s.beatIndex);
  }

  function drawRhythmView(ctx, L) {
    const s = S;
    const sc = L.s;
    const cx = L.cx;
    const cy = L.cy;
    const r = L.r;

    drawHeading(ctx, s.spec, cx, cy - r - 94 * sc, cy - r - 72 * sc, sc);

    const dv = (r * 0.9) / Math.max(0.05, s.duration);
    const goodHalf = Math.max(4, dv * s.goodWin);
    const perfHalf = Math.max(2, dv * s.perfectWin);

    for (let i = 0; i < s.total; i++) {
      const x = cx + (i - (s.total - 1) / 2) * L.spacing;
      const isActive = i === s.beatIndex && s.phase === 'run';
      const res = s.results[i];

      if (isActive) {
        ctx.beginPath();
        ctx.arc(x, cy, r, 0, TAU);
        ctx.strokeStyle = 'rgba(127,233,255,0.14)';
        ctx.lineWidth = goodHalf * 2;
        ctx.stroke();

        ctx.beginPath();
        ctx.arc(x, cy, r, 0, TAU);
        ctx.strokeStyle = 'rgba(255,180,84,0.28)';
        ctx.lineWidth = perfHalf * 2;
        ctx.stroke();

        drawRing(ctx, x, cy, r, COL.amberSoft, 1.3, 8);

        const p = s.beatT / Math.max(0.05, s.duration);
        const rr = lerp(r * 1.9, r, Math.min(p, 1 + s.goodWin / s.duration));
        const hot = rr <= r + goodHalf && rr >= r - goodHalf;
        drawRing(ctx, x, cy, rr, hot ? COL.amber : COL.cyan, hot ? 3 * sc : 2 * sc, hot ? 16 : 8);
      } else if (res) {
        ctx.beginPath();
        ctx.arc(x, cy, r, 0, TAU);
        ctx.fillStyle =
          res === 'perfect'
            ? 'rgba(255,180,84,0.10)'
            : res === 'good'
            ? 'rgba(127,233,255,0.10)'
            : 'rgba(255,95,109,0.10)';
        ctx.fill();
        drawRing(
          ctx,
          x,
          cy,
          r,
          res === 'perfect'
            ? 'rgba(255,180,84,0.55)'
            : res === 'good'
            ? 'rgba(127,233,255,0.55)'
            : 'rgba(255,95,109,0.55)',
          1.6 * sc,
          0
        );
      } else {
        drawRing(ctx, x, cy, r, COL.cyanFaint, 1, 0);
      }

      const prompt = s.prompts[i];
      setFont(ctx, prompt === 'Space' ? 11.5 * sc : 21 * sc, 700);
      let color;
      if (isActive) color = COL.amber;
      else if (res === 'perfect') color = 'rgba(255,180,84,0.55)';
      else if (res === 'good') color = 'rgba(127,233,255,0.70)';
      else if (res === 'miss') color = 'rgba(255,95,109,0.75)';
      else color = 'rgba(127,233,255,0.40)';
      ctx.fillStyle = color;
      ctx.fillText(keyLabel(prompt), x, cy + 1 * sc);
    }

    drawPips(ctx, cx, cy + r + 74 * sc, sc, s.total, s.results, s.beatIndex);
  }

  function flashPosition(spec, L) {
    if (spec.type === 'hold') return { x: L.cx, y: L.cy - 54 * L.s };
    if (spec.type === 'rhythm') return { x: L.cx, y: L.cy + L.r + 38 * L.s };
    return { x: L.cx, y: L.cy };
  }

  function drawFlash(ctx, x, y, sc) {
    if (!flash) return;
    const remain = (flash.until - nowMs()) / 1000;
    if (remain <= 0) {
      flash = null;
      return;
    }
    const alpha = clamp(remain / 0.32, 0, 1);
    const elapsed = flash.dur - remain;
    const pop = 1 + 0.12 * clamp(1 - elapsed / 0.16, 0, 1);
    const color = kindColor(flash.kind);

    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(x, y);
    ctx.scale(pop, pop);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    setFont(ctx, 30 * sc, 700);
    ctx.fillStyle = color;
    ctx.shadowColor = color;
    ctx.shadowBlur = 22;
    ctx.fillText(flash.text, 0, 0);
    ctx.shadowBlur = 0;
    if (flash.sub) {
      setFont(ctx, 10.5 * sc, 700);
      ctx.globalAlpha = alpha * 0.8;
      ctx.fillStyle = flash.kind === 'miss' ? COL.danger : COL.cyanSoft;
      ctx.fillText(flash.sub, 0, 25 * sc);
    }
    ctx.restore();
  }

  function draw(ctx, w, h) {
    if (!ctx) return;
    if (!isNum(w) || w <= 0) w = (ctx.canvas && ctx.canvas.width) || 800;
    if (!isNum(h) || h <= 0) h = (ctx.canvas && ctx.canvas.height) || 600;
    if (flash && flash.until <= nowMs()) flash = null;
    if (!S && !flash) return;

    const spec = S ? S.spec : lastSpec;
    if (!spec) return;

    const L = layout(spec, w, h);
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    if (S) {
      drawOverlay(ctx, L, w, h);
      if (S.type === 'timing') drawTimingView(ctx, L);
      else if (S.type === 'hold') drawHoldView(ctx, L);
      else drawRhythmView(ctx, L);
    }

    if (flash) {
      const fp = flashPosition(spec, L);
      drawFlash(ctx, fp.x, fp.y, L.s);
    }

    ctx.restore();
  }

  /* ------------------------------------------------------------------ */
  /* exports                                                            */
  /* ------------------------------------------------------------------ */

  R.QTE = {
    start,
    active,
    update,
    key,
    keyUp,
    click,
    cancel,
    draw
  };
})();
