/* Headline layer: wraps H1 / H2 into the format's text zone at a fixed size.
   More text means more lines, not a smaller font: the size only drops (to MIN_SCALE at most)
   when the text would not fit the whole zone, i.e. top..bottom.
   doc: { h1: field, h2: field, line, pos: 'top' | 'center' | 'bottom' } ; field: { text, styles[] }.
   styles[i] = null or { c: '#hex', b: true | false, i: true, u: true } for character i. */
window.TextLayer = (function () {
  const TK = window.TOKENS;
  const MIN_SCALE = 0.85, H1_LEADING = 1.1, H2_LEADING = 1.4, LINE_W = 100, LINE_H = 6;
  // one-letter words (pl "i, w, z", ru/uk "в, с, и, я") never end a line: they travel with the next word
  const GLUE = /^[\p{L}\p{N}]$/u;
  const FIELDS = {
    h1: { color: TK.textPrimary, bold: true,  boldW: 900, lightW: 500 },
    h2: { color: TK.textSub,     bold: false, boldW: 800, lightW: 500 },
  };
  let cacheKey = '', cache = null;

  const fontOf = (u, size) => `${u.i ? 'italic ' : ''}${u.w} ${size}px Raleway, Arial, sans-serif`;

  // one display unit per source character; upper-casing may turn a character into two (ß)
  function toUnits(field, def) {
    return [...Array(field.text.length).keys()].map(n => {
      const st = field.styles[n] || {}, ch = field.text[n];
      return { s: st.u ? ch.toUpperCase() : ch, c: st.c || def.color, i: !!st.i, w: (st.b === undefined ? def.bold : st.b) ? def.boldW : def.lightW };
    });
  }
  // calls fn(text, unit) for each run of units with the same font and colour
  function eachRun(units, fn) {
    for (let from = 0, n = 1; n <= units.length; n++) {
      const a = units[from], b = units[n];
      if (b && a.c === b.c && a.i === b.i && a.w === b.w) continue;
      fn(units.slice(from, n).map(u => u.s).join(''), a);
      from = n;
    }
  }
  function setFont(ctx, font, spacing) {
    ctx.font = font;
    if ('letterSpacing' in ctx) ctx.letterSpacing = spacing + 'px';
  }
  function measure(ctx, units, size, spacing) {
    let w = 0;
    eachRun(units, (text, u) => { setFont(ctx, fontOf(u, size), spacing); w += ctx.measureText(text).width; });
    return w;
  }

  const blank = u => /^\s$/.test(u.s);

  // splits units into words (arrays of units); a one-letter word is joined with the space and word after it.
  // A forced break is the word '\n'.
  function words(units) {
    const out = [];
    for (let n = 0; n < units.length;) {
      if (units[n].s === '\n') { out.push('\n'); n++; continue; }
      if (blank(units[n])) { n++; continue; }
      let end = n; while (end < units.length && !blank(units[end]) && units[end].s !== '\n') end++;
      out.push(units.slice(n, end));
      n = end;
    }
    for (let k = out.length - 2; k >= 0; k--) {
      const w = out[k], next = out[k + 1];
      if (w !== '\n' && next !== '\n' && w.length === 1 && GLUE.test(w[0].s)) out.splice(k, 2, w.concat({ ...w[0], s: ' ' }, next));
    }
    return out;
  }

  // greedy wrap at width maxW; tooWide = a single word did not fit and had to be split
  function greedy(ctx, list, size, spacing, maxW) {
    const lines = []; let tooWide = false, cur = [];
    const fits = l => measure(ctx, l, size, spacing) <= maxW;
    const push = () => { lines.push(cur); cur = []; };
    for (const word of list) {
      if (word === '\n') { push(); continue; }
      const next = cur.length ? cur.concat({ ...word[0], s: ' ' }, word) : word;
      if (fits(next)) { cur = next; continue; }
      if (cur.length) push();
      if (fits(word)) cur = word.slice();
      else {
        tooWide = true;
        for (const u of word) { if (u.s === ' ' && !cur.length) continue; if (cur.length && !fits(cur.concat(u))) push(); cur.push(u); }
      }
    }
    push();
    for (const l of lines) while (l.length && blank(l[l.length - 1])) l.pop();
    while (lines.length && !lines[lines.length - 1].length) lines.pop();
    return { lines, tooWide };
  }

  // same number of lines as the greedy wrap, but at the narrowest width that keeps that count,
  // so lines come out even and no lone word is left on the last line ("balanced", like CSS text-wrap: balance)
  function wrap(ctx, units, size, spacing, maxW) {
    const list = words(units);
    const full = greedy(ctx, list, size, spacing, maxW);
    if (full.tooWide || full.lines.length < 2) return full;
    let lo = maxW * 0.5, hi = maxW, best = full;
    for (let k = 0; k < 12; k++) {
      const mid = (lo + hi) / 2, r = greedy(ctx, list, size, spacing, mid);
      if (!r.tooWide && r.lines.length <= full.lines.length) { best = r; hi = mid; } else lo = mid;
    }
    return best;
  }

  function layout(ctx, doc, z) {
    const c = doc.colors || {};
    const u1 = toUnits(doc.h1, { ...FIELDS.h1, color: c.h1 || FIELDS.h1.color }), u2 = toUnits(doc.h2, { ...FIELDS.h2, color: c.h2 || FIELDS.h2.color });
    const room = z.bottom - z.top;
    let last;
    for (let scale = 1; scale >= MIN_SCALE - 1e-6; scale -= 0.03) {
      const s1 = Math.round(z.h1 * scale), s2 = Math.round(z.h2 * scale), sp = -s1 / 76;
      const a = wrap(ctx, u1, s1, sp, z.maxW), b = wrap(ctx, u2, s2, 0, z.maxW);
      const hasRule = doc.line && a.lines.length > 0;
      const gap = Math.round(s1 * 0.32);
      let height = a.lines.length * s1 * H1_LEADING;
      if (hasRule) height += gap + LINE_H;
      if (b.lines.length) height += (a.lines.length ? gap : 0) + b.lines.length * s2 * H2_LEADING;
      last = { s1, s2, sp, gap, h1: a.lines, h2: b.lines, hasRule, height };
      last.overflow = a.tooWide || b.tooWide || height > room;
      if (!last.overflow) break;
    }
    return last;
  }

  function drawLine(ctx, units, x, base, size, spacing) {
    eachRun(units, (text, u) => {
      setFont(ctx, fontOf(u, size), spacing);
      ctx.fillStyle = u.c;
      ctx.fillText(text, x, base);
      x += ctx.measureText(text).width;
    });
  }

  function draw(ctx, doc, z) {
    const key = JSON.stringify([doc.h1, doc.h2, doc.line, doc.colors, z]);
    if (key !== cacheKey) { cache = layout(ctx, doc, z); cacheKey = key; }
    const L = cache;
    ctx.textBaseline = 'alphabetic'; ctx.textAlign = 'left';
    let y = doc.pos === 'bottom' ? z.bottom - L.height
      : doc.pos === 'center' ? z.top + Math.max(0, (z.bottom - z.top - L.height) / 2) : z.top;

    for (const line of L.h1) { drawLine(ctx, line, z.x, y + L.s1 * 0.9, L.s1, L.sp); y += L.s1 * H1_LEADING; }
    if (L.hasRule) {
      y += L.gap;
      ctx.fillStyle = TK.accentMain; ctx.fillRect(z.x, y, LINE_W, LINE_H);
      y += LINE_H;
    }
    if (L.h2.length) {
      if (L.h1.length) y += L.gap;
      for (const line of L.h2) { drawLine(ctx, line, z.x, y + L.s2, L.s2, 0); y += L.s2 * H2_LEADING; }
    }
    if ('letterSpacing' in ctx) ctx.letterSpacing = '0px';
    return { overflow: L.overflow };
  }

  // the mark, then "Vectrum" in the text colour and the accent word in blue, centred on the mark
  function drawLogo(ctx, mark, L, word, color) {
    if (!mark.complete || !mark.naturalWidth) return;
    const mw = L.h * mark.naturalWidth / mark.naturalHeight, size = Math.round(L.h * 0.56);
    ctx.drawImage(mark, L.x, L.y, mw, L.h);
    ctx.textBaseline = 'middle'; ctx.textAlign = 'left';
    setFont(ctx, `800 ${size}px Raleway, Arial, sans-serif`, -size / 60);
    let x = L.x + mw + L.h * 0.3; const y = L.y + L.h / 2 + size * 0.04;
    ctx.fillStyle = color; ctx.fillText('Vectrum ', x, y);
    x += ctx.measureText('Vectrum ').width;
    ctx.fillStyle = TK.accentMain; ctx.fillText(word, x, y);
    if ('letterSpacing' in ctx) ctx.letterSpacing = '0px';
  }

  return { draw, drawLogo, FIELDS };
})();
