/* Draws one side of a card or label in millimetres. The same code paints the editor (canvas)
   and the print PDF (PDFKit context), so what you see is exactly what gets printed. */
const StudioDraw = (() => {
  const PT = 25.4 / 72; // 1 pt in mm
  const TAU = Math.PI * 2;

  // ---------- text ----------
  /** **vet** and *cursief* inside a line */
  function runs(line) {
    const out = [];
    let b = false, i = false, buf = '';
    const flush = () => { if (buf) out.push({ t: buf, b, i }); buf = ''; };
    for (let k = 0; k < line.length; k++) {
      if (line.startsWith('**', k)) { flush(); b = !b; k++; continue; }
      if (line[k] === '*') { flush(); i = !i; continue; }
      buf += line[k];
    }
    flush();
    return out;
  }
  const fontOf = (el, b, i, size) => `${el.italic || i ? 'italic ' : ''}${el.bold || b ? 'bold ' : ''}${size}px ${Fonts.css(el.font)}`;

  function measure(ctx, t, font, ls) {
    ctx.font = font;
    return ctx.measureText(t).width + (ls ? ls * [...t].length : 0);
  }

  function layout(ctx, el, content) {
    const size = el.size * PT, lh = size * (el.lh || 1.2), ls = (el.ls || 0) * size, para = (el.para || 0) * PT;
    const lines = [];
    let y = 0, widest = 0;
    String(content == null ? '' : content).split('\n').forEach((p, pi, arr) => {
      const m = /^\s*[-•]\s+(.*)$/.exec(p);
      const bullet = !!m, txt = bullet ? m[1] : p;
      const indent = bullet ? size * 1.15 : 0, maxW = el.w - indent;
      if (!txt.trim()) { lines.push({ y, segs: [], w: 0, indent: 0 }); y += lh; return; }
      // words with their font
      const words = [];
      runs(txt).forEach((r) => r.t.split(/(\s+)/).forEach((t) => { if (t) words.push({ t, font: fontOf(el, r.b, r.i, size), space: /^\s+$/.test(t) }); }));
      let cur = [], curW = 0, first = true;
      const push = () => {
        while (cur.length && cur[cur.length - 1].space) { curW -= cur[cur.length - 1].w; cur.pop(); }
        const segs = [];
        cur.forEach((wd) => { const last = segs[segs.length - 1]; if (last && last.font === wd.font) { last.t += wd.t; last.w += wd.w; } else segs.push({ t: wd.t, font: wd.font, w: wd.w }); });
        lines.push({ y, segs, w: curW, indent, bullet: bullet && first, maxW });
        widest = Math.max(widest, curW + indent);
        y += lh; cur = []; curW = 0; first = false;
      };
      words.forEach((wd) => {
        wd.w = measure(ctx, wd.t, wd.font, ls);
        if (wd.space && !cur.length) return;
        if (!wd.space && cur.length && curW + wd.w > maxW + 0.01) push();
        if (wd.space && !cur.length) return;
        cur.push(wd); curW += wd.w;
      });
      push();
      if (pi < arr.length - 1) y += para;
    });
    return { lines, height: y, size, lh, ls, overflow: y > el.h + 0.3 || widest > el.w + 0.3 };
  }

  function drawText(ctx, el, content) {
    const L = layout(ctx, el, content);
    const top = el.valign === 'bottom' ? el.h - L.height : el.valign === 'middle' ? (el.h - L.height) / 2 : 0;
    ctx.fillStyle = el.color;
    ctx.textBaseline = 'alphabetic';
    ctx.textAlign = 'left';
    L.lines.forEach((ln) => {
      if (!ln.segs.length) return;
      const base = top + ln.y + (L.lh - L.size) / 2 + L.size * 0.8;
      const room = ln.maxW - ln.w;
      let x = ln.indent + (el.align === 'center' ? room / 2 : el.align === 'right' ? room : 0);
      if (ln.bullet) { ctx.font = fontOf(el, false, false, L.size); ctx.fillText('•', L.size * 0.25, base); }
      ln.segs.forEach((s) => {
        ctx.font = s.font;
        if (!L.ls) ctx.fillText(s.t, x, base);
        else { let cx = x; for (const ch of s.t) { ctx.fillText(ch, cx, base); cx += ctx.measureText(ch).width + L.ls; } }
        x += s.w;
      });
    });
    return { overflow: L.overflow, height: L.height };
  }

  // ---------- images ----------
  const cropCache = new WeakMap();
  function cropped(img, crop) {
    if (!crop) return img;
    let m = cropCache.get(img);
    if (!m) { m = new Map(); cropCache.set(img, m); }
    const key = crop.join(',');
    if (!m.has(key)) {
      const nw = img.naturalWidth || img.width, nh = img.naturalHeight || img.height;
      const c = document.createElement('canvas');
      c.width = Math.round(crop[2] * nw); c.height = Math.round(crop[3] * nh);
      c.getContext('2d').drawImage(img, crop[0] * nw, crop[1] * nh, c.width, c.height, 0, 0, c.width, c.height);
      m.set(key, c);
    }
    return m.get(key);
  }
  function drawImage(ctx, el, env) {
    const a = env.asset(el.asset);
    if (!a || !a.img || !(a.img.naturalWidth || a.img.width)) { placeholder(ctx, el, 'Afbeelding ontbreekt'); return {}; }
    const crop = el.asset === 'logo' ? Model.CROPS[el.crop] || null : null;
    const img = el.crop === 'motief' && a.motif ? a.motif : crop && a.inner ? a.inner : a.img, nw = img.naturalWidth || img.width, nh = img.naturalHeight || img.height;
    const sw = crop ? crop[2] * nw : nw, sh = crop ? crop[3] * nh : nh, r = sw / sh;
    let dw = el.w, dh = el.h;
    if (el.fit !== 'stretch') { if (dw / dh > r) dw = dh * r; else dh = dw / r; }
    const dx = (el.w - dw) / 2, dy = (el.h - dh) / 2;
    ctx.save();
    if (el.opacity < 1) ctx.globalAlpha = el.opacity;
    if (el.mask === 'circle') { ctx.beginPath(); ctx.ellipse(el.w / 2, el.h / 2, dw / 2, dh / 2, 0, 0, TAU); ctx.clip(); }
    if (env.isPdf) {
      if (crop) ctx.drawImage(img, crop[0] * nw, crop[1] * nh, sw, sh, dx, dy, dw, dh);
      else ctx.drawImage(img, dx, dy, dw, dh);
    } else {
      const src = cropped(img, crop);
      const px = Math.round(dw * env.pxPerMm);
      ctx.drawImage(px > 1 ? QRRender.hqImage(src, px) : src, dx, dy, dw, dh);
    }
    ctx.restore();
    return {};
  }

  // ---------- QR code ----------
  function drawQr(ctx, el, design, side, env) {
    const url = env.link(el);
    if (!url) { placeholder(ctx, el, 'Kies een link'); return { nolink: true }; }
    const s = Math.min(el.w, el.h);
    const qr = env.qrFor(url);
    ctx.save();
    ctx.translate((el.w - s) / 2, (el.h - s) / 2);
    const bg = side === 'back' ? design.bgBack : design.bg;
    QRRender.drawInto(ctx, s, {
      qr, style: el.style, frame: 'geen', noBg: true, quiet: el.quiet, gradient: false,
      colors: { bg, dot: el.dot, dot2: el.dot, eye: el.eye, pupil: el.pupil, accent: el.dot, ink: el.dot },
      logo: el.logo ? env.logoImg : null, logoSize: (el.logoSize || 24) / 100, logoRing: true,
    }, env.isPdf, env.pxPerMm);
    ctx.restore();
    const mm = s / (qr.size + 2 * (el.quiet || 0));
    return { modules: qr.size, moduleMm: mm, small: mm < 0.45 };
  }

  // ---------- shapes ----------
  function roundRect(ctx, x, y, w, h, r) {
    r = Math.max(0, Math.min(r, w / 2, h / 2));
    ctx.moveTo(x + r, y); ctx.lineTo(x + w - r, y); ctx.arcTo(x + w, y, x + w, y + r, r);
    ctx.lineTo(x + w, y + h - r); ctx.arcTo(x + w, y + h, x + w - r, y + h, r);
    ctx.lineTo(x + r, y + h); ctx.arcTo(x, y + h, x, y + h - r, r);
    ctx.lineTo(x, y + r); ctx.arcTo(x, y, x + r, y, r); ctx.closePath();
  }
  function drawShape(ctx, el) {
    const w = el.w, h = el.h, sw = el.sw || 0;
    const paint = () => {
      if (el.fill && el.fill !== 'none') { ctx.fillStyle = el.fill; ctx.fill(); }
      if (sw > 0 && el.stroke && el.stroke !== 'none' && el.kind !== 'heart') { ctx.strokeStyle = el.stroke; ctx.lineWidth = sw; ctx.stroke(); }
    };
    ctx.beginPath();
    if (el.kind === 'heart') { QRRender.heart(ctx, w / 2, h / 2 + h * 0.02, Math.min(w, h / 0.92)); paint(); }
    else if (el.kind === 'circle') { ctx.ellipse(w / 2, h / 2, w / 2, h / 2, 0, 0, TAU); paint(); }
    else if (el.kind === 'rect') { roundRect(ctx, 0, 0, w, h, el.radius || 0); paint(); }
    else {
      ctx.strokeStyle = el.stroke || el.fill; ctx.lineWidth = Math.max(0.05, sw); ctx.lineCap = 'round';
      if (el.kind === 'line') { ctx.moveTo(0, h / 2); ctx.lineTo(w, h / 2); ctx.stroke(); }
      else { // ornament: line, dot, line (as on the QR cards)
        const gap = Math.max(w * 0.09, sw * 4);
        ctx.moveTo(0, h / 2); ctx.lineTo(w / 2 - gap, h / 2); ctx.moveTo(w / 2 + gap, h / 2); ctx.lineTo(w, h / 2); ctx.stroke();
        ctx.beginPath(); ctx.arc(w / 2, h / 2, Math.max(sw * 2.2, 0.35), 0, TAU); ctx.fillStyle = el.stroke || el.fill; ctx.fill();
      }
    }
    return {};
  }

  function placeholder(ctx, el, label) {
    ctx.save();
    ctx.strokeStyle = '#c0a890'; ctx.lineWidth = 0.25;
    ctx.beginPath(); ctx.rect(0, 0, el.w, el.h); ctx.stroke();
    ctx.fillStyle = '#9a8572'; ctx.font = `${Math.min(3, el.h / 3)}px "Quicksand", sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(label, el.w / 2, el.h / 2);
    ctx.restore();
  }

  // ---------- the card ----------
  function cardPath(ctx, d) {
    ctx.beginPath();
    if (d.corner === 'rond') roundRect(ctx, 0, 0, d.w, d.h, d.radius);
    else if (d.corner === 'schuin') {
      const c = Math.min(d.snip, d.w / 2, d.h / 2);
      ctx.moveTo(c, 0); ctx.lineTo(d.w - c, 0); ctx.lineTo(d.w, c); ctx.lineTo(d.w, d.h); ctx.lineTo(0, d.h); ctx.lineTo(0, c); ctx.closePath();
    } else ctx.rect(0, 0, d.w, d.h);
  }
  function withBox(ctx, el, fn) {
    ctx.save();
    ctx.translate(el.x + el.w / 2, el.y + el.h / 2);
    if (el.rot) ctx.rotate((el.rot * Math.PI) / 180);
    ctx.translate(-el.w / 2, -el.h / 2);
    const r = fn();
    ctx.restore();
    return r;
  }
  function drawElement(ctx, el, d, side, env) {
    if (el.type === 'text') return drawText(ctx, el, el.content);
    if (el.type === 'image') return drawImage(ctx, el, env);
    if (el.type === 'qr') return drawQr(ctx, el, d, side, env);
    if (el.type === 'shape') return drawShape(ctx, el);
    return {};
  }

  /** env: { isPdf, pxPerMm, print, asset(id), link(el), qrFor(url), logoImg, holeColor, guideColor } */
  function drawSide(ctx, d, side, variantId, env) {
    const els = side === 'back' ? d.back : d.front;
    const bg = side === 'back' ? d.bgBack : d.bg;
    const info = {};
    ctx.save();
    if (env.print) { ctx.fillStyle = bg; ctx.fillRect(0, 0, d.w, d.h); } // full rectangle: corners are cut or punched afterwards
    else { cardPath(ctx, d); ctx.fillStyle = bg; ctx.fill(); cardPath(ctx, d); ctx.clip(); }
    els.forEach((raw) => {
      const el = Model.resolve(raw, variantId);
      info[el.id] = withBox(ctx, el, () => drawElement(ctx, el, d, side, env)) || {};
    });
    if (d.hole && !env.print) {
      ctx.beginPath(); ctx.arc(d.w / 2, d.holeY, d.holeD / 2, 0, TAU);
      ctx.fillStyle = env.holeColor || '#ffffff'; ctx.fill();
    }
    ctx.restore();
    if (env.print && side === 'front') drawGuides(ctx, d, env.guideColor || '#c9b7a4');
    return info;
  }
  /** fine guide lines for cutting by hand: snipped corners and the punch hole */
  function drawGuides(ctx, d, color) {
    ctx.save();
    ctx.strokeStyle = color; ctx.lineWidth = 0.12; ctx.lineCap = 'round';
    if (d.corner === 'schuin') {
      const c = Math.min(d.snip, d.w / 2, d.h / 2);
      ctx.beginPath(); ctx.moveTo(c, 0); ctx.lineTo(0, c); ctx.moveTo(d.w - c, 0); ctx.lineTo(d.w, c); ctx.stroke();
    }
    if (d.hole) { ctx.beginPath(); ctx.arc(d.w / 2, d.holeY, d.holeD / 2, 0, TAU); ctx.stroke(); }
    ctx.restore();
  }

  return { drawSide, layout, cardPath, roundRect, PT, withBox };
})();
