/* Phone layer: the app's screenshots or screen recording inside a drawn phone, with five motions.
   All motion = f(p), p = frame / frames, and p = 1 reproduces p = 0, so the loop stays seamless.
   place / textZone tell the engine where the phone stands and how much room is left for the text. */
window.PhoneLayer = (function () {
  const TAU = Math.PI * 2, RATIO = 0.49; // phone width / height, like a current iPhone
  const MODES = {
    static: { label: 'Статично',      hint: 'Телефон стоит на месте.' },
    float:  { label: 'Парит',         hint: 'Телефон плавно покачивается.' },
    scroll: { label: 'Прокрутка',     hint: 'Экран медленно листается вниз и обратно. Подойдёт длинный скриншот; несколько скриншотов встанут друг под друга.' },
    peek:   { label: 'Выглядывает',   hint: 'Крупный телефон выглядывает из-за нижнего края, экран листается.' },
    slides: { label: 'Смена экранов', hint: 'Скриншоты сменяют друг друга по очереди. Загрузи 2–5 штук.' },
  };
  const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
  const ease = t => t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
  // piecewise keyframes [[p, v], ...] with easing between them
  function track(p, keys) {
    for (let i = 1; i < keys.length; i++) if (p <= keys[i][0]) { const [p0, v0] = keys[i - 1], [p1, v1] = keys[i]; return v0 + (v1 - v0) * ease((p - p0) / (p1 - p0)); }
    return keys[keys.length - 1][1];
  }
  function rr(ctx, x, y, w, h, r) { ctx.beginPath(); ctx.roundRect(x, y, w, h, r); }

  // the phone's box in the frame: { cx, top, w, h, side }; side = the phone stands right of the text
  function place(F, mode) {
    const P = F.phone, big = mode === 'peek', h = big ? P.peekH : P.h;
    return { cx: big ? P.peekCx : P.cx, top: big ? P.peekTop : P.top, w: h * RATIO, h, side: P.side };
  }
  // the text never runs under the phone: above it in 9:16, left of it in 1:1
  function textZone(z, F, mode) {
    const b = place(F, mode), gap = F.phone.gap;
    return b.side ? { ...z, maxW: Math.min(z.maxW, b.cx - b.w / 2 - gap - z.x) } : { ...z, bottom: Math.min(z.bottom, b.top - gap) };
  }

  function motion(mode, p, k) {
    if (mode === 'float') return { dy: -18 * k * Math.sin(TAU * 2 * p), rot: 0.035 * Math.sin(TAU * p) };
    if (mode === 'peek') return { dy: -10 * k * Math.sin(TAU * 2 * p), rot: 0.012 * Math.sin(TAU * p) };
    return { dy: 0, rot: 0 };
  }

  // cover-fit, pinned to the top: a screenshot is read from its top
  function drawCover(ctx, m, x, y, w, h) {
    if (!m.source) return;
    const s = Math.max(w / m.w, h / m.h), dw = m.w * s;
    ctx.drawImage(m.source, x + (w - dw) / 2, m.kind === 'video' ? y + (h - m.h * s) / 2 : y, dw, m.h * s);
  }
  function drawScreen(ctx, media, mode, p, x, y, w, h) {
    ctx.fillStyle = '#000'; ctx.fillRect(x, y, w, h);
    if (!media.length) return;
    if (media[0].kind === 'video') return drawCover(ctx, media[0], x, y, w, h);
    const n = media.length;
    if (mode === 'slides' && n > 1) { // each screen holds 75% of its turn, then slides to the next; the last one slides to the first
      const f = p * n, i = Math.floor(f) % n, t = ease(clamp(((f % 1) - 0.75) / 0.25));
      drawCover(ctx, media[i], x - t * w, y, w, h);
      if (t > 0) drawCover(ctx, media[(i + 1) % n], x + (1 - t) * w, y, w, h);
      return;
    }
    if (mode !== 'scroll' && mode !== 'peek') return drawCover(ctx, media[0], x, y, w, h);
    // screenshots stacked into one long page, scrolled down and back
    const heights = media.map(m => m.h * w / m.w), total = heights.reduce((a, b) => a + b, 0);
    if (total <= h) return drawCover(ctx, media[0], x, y, w, h);
    const off = track(p, [[0, 0], [0.1, 0], [0.45, 1], [0.6, 1], [0.92, 0], [1, 0]]) * (total - h);
    let top = y - off;
    media.forEach((m, i) => { if (top < y + h && top + heights[i] > y) ctx.drawImage(m.source, x, top, w, heights[i]); top += heights[i]; });
  }

  // o: { mode, media: [{ kind, source, w, h }] } ; light = light theme
  function draw(ctx, F, o, p, light) {
    const b = place(F, o.mode), w = b.w, h = b.h, k = w / 440, m = motion(o.mode, p, k);
    const x = -w / 2, y = -h / 2, r = w * 0.165, bz = w * 0.04;
    ctx.save();
    ctx.translate(b.cx, b.top + h / 2 + m.dy); ctx.rotate(m.rot);
    ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
    // side buttons, under the frame
    ctx.fillStyle = '#2a2e38';
    for (const [side, at, len] of [[-1, 0.17, 0.045], [-1, 0.25, 0.075], [-1, 0.345, 0.075], [1, 0.27, 0.11]]) {
      rr(ctx, side < 0 ? x - 4 * k : x + w - 1 * k, y + at * h, 5 * k, len * h, 2 * k); ctx.fill();
    }
    // shadow and metal frame
    ctx.save();
    ctx.shadowColor = light ? 'rgba(28,42,100,0.28)' : 'rgba(0,0,0,0.6)'; ctx.shadowBlur = 70 * k; ctx.shadowOffsetY = 34 * k;
    const metal = ctx.createLinearGradient(x, y, x + w, y + h);
    metal.addColorStop(0, '#5a5f6c'); metal.addColorStop(0.3, '#23262e'); metal.addColorStop(0.7, '#30343e'); metal.addColorStop(1, '#5d626e');
    ctx.fillStyle = metal; rr(ctx, x, y, w, h, r); ctx.fill();
    ctx.restore();
    ctx.fillStyle = '#050608'; rr(ctx, x + 3.5 * k, y + 3.5 * k, w - 7 * k, h - 7 * k, r - 3.5 * k); ctx.fill();
    // screen with a faint glare
    const sx = x + bz, sy = y + bz, sw = w - 2 * bz, sh = h - 2 * bz;
    ctx.save();
    rr(ctx, sx, sy, sw, sh, r - bz); ctx.clip();
    drawScreen(ctx, o.media, o.mode, p, sx, sy, sw, sh);
    const glare = ctx.createLinearGradient(sx, sy, sx + sw, sy + sh * 0.55);
    glare.addColorStop(0, 'rgba(255,255,255,0.09)'); glare.addColorStop(0.45, 'rgba(255,255,255,0)');
    ctx.fillStyle = glare; ctx.fillRect(sx, sy, sw, sh);
    ctx.restore();
    // dynamic island and the rim's edge light
    ctx.fillStyle = '#000'; rr(ctx, -w * 0.15, sy + w * 0.035, w * 0.3, w * 0.088, w * 0.044); ctx.fill();
    ctx.strokeStyle = light ? 'rgba(255,255,255,0.35)' : 'rgba(255,255,255,0.2)'; ctx.lineWidth = 1.5 * k;
    rr(ctx, x + 0.75 * k, y + 0.75 * k, w - 1.5 * k, h - 1.5 * k, r); ctx.stroke();
    ctx.restore();
  }

  return { MODES, place, textZone, draw };
})();
