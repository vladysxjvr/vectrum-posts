/* Mascot layer: Glitch, the Vectrum Dev mascot, playing one of his 12 reactions (transparent WebM, 2.4 s, 30 fps).
   The clips start and end on the signature face "> <", so the 10 s loop plays one 4 times, 2.5 s apart, and stays seamless.
   Frames are decoded once with Mediabunny (alpha kept): the preview and the MP4 draw exactly the same pictures. */
window.MascotLayer = (function () {
  const CLIPS = {
    happy:      { file: '01-happy',      label: '😄 Радость' },
    joy:        { file: '02-joy',        label: '😁 Восторг' },
    love:       { file: '03-love',       label: '😍 Влюблённость' },
    wink:       { file: '04-wink',       label: '😉 Подмигивание' },
    surprised:  { file: '05-surprised',  label: '😮 Удивление' },
    thinking:   { file: '06-thinking',   label: '🤔 Замешательство' },
    angry:      { file: '07-angry',      label: '😡 Злость' },
    error:      { file: '08-error',      label: '❗ Ошибка' },
    sleepy:     { file: '09-sleepy',     label: '😴 Сон' },
    sad:        { file: '10-sad',        label: '😢 Грусть' },
    cool:       { file: '11-cool',       label: '😎 Крутой' },
    frustrated: { file: '12-frustrated', label: '😖 Фрустрация' },
  };
  const PLAYS = 4; // per 10 s loop; the frames between two plays hold the first (signature) face
  // where Glitch's body starts inside his square frame (hood to sneakers: 0.27..0.985 of the height)
  const BODY = { left: 0.25 };

  async function load(id) {
    const M = window.Mediabunny;
    const input = new M.Input({ formats: M.ALL_FORMATS, source: new M.UrlSource(`mascot/glitch-${CLIPS[id].file}.webm`) });
    try {
      const track = await input.getPrimaryVideoTrack();
      if (!track || !(await track.canDecode())) throw new Error('mascot');
      const frames = [];
      for await (const { canvas } of new M.CanvasSink(track, { alpha: true, poolSize: 0 }).canvases()) frames.push(canvas);
      return frames;
    } finally { if (input.dispose) input.dispose(); }
  }

  // the square frame in the post: { cx, top, s }; next to the phone Glitch is smaller and stands by its corner
  function place(F, withPhone) { return withPhone ? F.mascot.withPhone : F.mascot; }
  // alone, he keeps the text away like the phone does: above him in 9:16, left of him in 1:1
  function textZone(z, F) {
    const b = F.mascot, gap = b.gap;
    return b.side ? { ...z, maxW: Math.min(z.maxW, b.cx + (BODY.left - 0.5) * b.s - gap - z.x) } : { ...z, bottom: Math.min(z.bottom, b.top + 0.12 * b.s - gap) };
  }

  // o: { frames, withPhone } ; p = loop phase 0..1
  function draw(ctx, F, o, p) {
    if (!o.frames || !o.frames.length) return;
    const b = place(F, o.withPhone), x = b.cx - b.s / 2, n = o.frames.length;
    // one play = 2.5 s = 75 frames at 30 fps: the 72 of the clip, then 3 that hold its first face
    const i = Math.round(p * PLAYS * 75) % 75;
    ctx.imageSmoothingEnabled = true; // the clips carry their own soft ground shadow ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(o.frames[i < n ? i : 0], x, b.top, b.s, b.s);
  }

  return { CLIPS, BODY, load, place, textZone, draw };
})();
