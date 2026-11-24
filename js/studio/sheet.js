/* Print sheets: rows of cards placed edge to edge, cut marks, bleed, the mirrored back side,
   the printer correction from the calibration sheet, and the vector PDF. All sizes in mm. */
const Sheet = (() => {
  const A4 = { w: 210, h: 297 };
  const mul = (a, b) => PDFKit.mul(a, b);
  const apply = (m, x, y) => PDFKit.apply(m, x, y);
  const ID = [1, 0, 0, 1, 0, 0];
  const CAL_POINTS = [[20, 20], [190, 20], [20, 277], [190, 277], [105, 148.5]];

  /** how the sheet is turned over between front and back (point on the front -> point behind it on the back) */
  const flipMatrix = (flip) => (flip === 'short' ? [1, 0, 0, -1, 0, A4.h] : [-1, 0, 0, 1, A4.w, 0]);

  function variantFor(row, d, slot) {
    if (row.variant && row.variant !== 'mix' && d.variants.some((v) => v.id === row.variant)) return row.variant;
    if (row.variant === 'mix') return d.variants[slot % d.variants.length].id;
    return d.variants[0].id;
  }

  function layout(project) {
    const s = project.sheet;
    // cards must stay inside the paper margin; the bleed may run into the margin
    const avail = A4.w - 2 * s.margin;
    const rows = [];
    let y = 0, maxW = 0, slot = 0;
    s.rows.forEach((r) => {
      const d = project.designs.find((x) => x.id === r.designId);
      if (!d) return;
      const rot = r.rotate ? 90 : 0;
      const iw = rot ? d.h : d.w, ih = rot ? d.w : d.h;
      const fit = Math.max(0, Math.floor((avail + 1e-6) / iw));
      const n = Math.min(r.per > 0 ? r.per : fit, fit);
      for (let k = 0; k < Math.max(1, r.repeat || 1); k++) {
        if (n > 0) { rows.push({ row: r, d, rot, iw, ih, n, y }); y += ih; }
        maxW = Math.max(maxW, n * iw);
      }
    });
    const height = y, room = A4.h - 2 * s.margin;
    // the block is centred on the sheet, so the cut marks get the same room on all sides
    const x0 = (A4.w - maxW) / 2, y0 = Math.max(s.margin, (A4.h - height) / 2);
    const items = [];
    rows.forEach((R, ri) => {
      R.x = x0; R.w = R.n * R.iw; R.y += y0;
      for (let i = 0; i < R.n; i++) {
        const x = x0 + i * R.iw;
        const F = R.rot ? [0, 1, -1, 0, x + R.d.h, R.y] : [1, 0, 0, 1, x, R.y];
        items.push({ d: R.d, variantId: variantFor(R.row, R.d, slot++), rot: R.rot, x, y: R.y, w: R.iw, h: R.ih, row: ri, F });
      }
    });
    return { rows, items, x0, maxW, top: y0, bottom: y0 + height, fits: height <= room + 1e-6, free: room - height, duplex: items.some((it) => it.d.duplex) };
  }

  /** back placement of a card: behind its front, turned so the back reads upright when you flip the card itself */
  function backMatrix(item, flip) {
    const M = [-1, 0, 0, 1, item.d.w, 0];
    return mul(flipMatrix(flip), mul(item.F, M));
  }

  const mix = (a, b, t) => {
    const p = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
    const A = p(a), B = p(b);
    return '#' + A.map((v, i) => Math.round(v + (B[i] - v) * t).toString(16).padStart(2, '0')).join('');
  };

  function bleedRect(ctx, item, side, bleed, M) {
    const d = item.d;
    ctx.save();
    ctx.transform(...M);
    ctx.fillStyle = side === 'back' ? d.bgBack : d.bg;
    ctx.fillRect(-bleed, -bleed, d.w + 2 * bleed, d.h + 2 * bleed);
    ctx.restore();
  }

  /** marks at every card corner, pointing away from the card, only where they do not touch another card */
  function cutMarks(ctx, L, s) {
    const segs = [];
    const blocked = (x1, y1, x2, y2) => L.items.some((it) => {
      const b = s.bleed - 0.01;
      const minx = Math.min(x1, x2), maxx = Math.max(x1, x2), miny = Math.min(y1, y2), maxy = Math.max(y1, y2);
      return maxx > it.x - b && minx < it.x + it.w + b && maxy > it.y - b && miny < it.y + it.h + b;
    });
    const gap = s.bleed + 1, len = 5;
    const key = new Set();
    L.items.forEach((it) => {
      const xs = [it.x, it.x + it.w], ys = [it.y, it.y + it.h];
      xs.forEach((x, xi) => ys.forEach((y, yi) => {
        const dx = xi ? 1 : -1, dy = yi ? 1 : -1;
        // horizontal mark along the line y, outwards in x
        const hx1 = x + dx * gap, hx2 = x + dx * (gap + len);
        if (!blocked(hx1, y, hx2, y)) {
          const ext = dx < 0 ? (hx2 < s.margin + 0.01 ? 0 : hx2) : (hx2 > A4.w - s.margin - 0.01 ? A4.w : hx2);
          const k = `h${y.toFixed(2)}${dx}${hx1.toFixed(1)}`;
          if (!key.has(k)) { key.add(k); segs.push([hx1, y, ext, y]); }
        }
        const vy1 = y + dy * gap, vy2 = y + dy * (gap + len);
        if (!blocked(x, vy1, x, vy2)) {
          const ext = dy < 0 ? (vy2 < s.margin + 0.01 ? 0 : vy2) : (vy2 > A4.h - s.margin - 0.01 ? A4.h : vy2);
          const k = `v${x.toFixed(2)}${dy}${vy1.toFixed(1)}`;
          if (!key.has(k)) { key.add(k); segs.push([x, vy1, x, ext]); }
        }
      }));
    });
    ctx.save();
    ctx.strokeStyle = '#4a4038'; ctx.lineWidth = 0.15; ctx.lineCap = 'butt';
    ctx.beginPath();
    segs.forEach(([a, b, c, e]) => { ctx.moveTo(a, b); ctx.lineTo(c, e); });
    ctx.stroke();
    ctx.restore();
  }

  /** fine lines on the shared edges between cards that touch */
  function innerLines(ctx, L) {
    ctx.save();
    ctx.lineWidth = 0.1;
    const line = (x1, y1, x2, y2, bg) => { ctx.strokeStyle = mix(bg, Model.BROWN, 0.3); ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke(); };
    L.items.forEach((a, i) => L.items.forEach((b, j) => {
      if (j <= i) return;
      if (Math.abs(a.x + a.w - b.x) < 0.01 || Math.abs(b.x + b.w - a.x) < 0.01) {
        const x = Math.abs(a.x + a.w - b.x) < 0.01 ? b.x : a.x;
        const y1 = Math.max(a.y, b.y), y2 = Math.min(a.y + a.h, b.y + b.h);
        if (y2 - y1 > 0.01) line(x, y1, x, y2, a.d.bg);
      }
      if (Math.abs(a.y + a.h - b.y) < 0.01 || Math.abs(b.y + b.h - a.y) < 0.01) {
        const y = Math.abs(a.y + a.h - b.y) < 0.01 ? b.y : a.y;
        const x1 = Math.max(a.x, b.x), x2 = Math.min(a.x + a.w, b.x + b.w);
        if (x2 - x1 > 0.01) line(x1, y, x2, y, a.d.bg);
      }
    }));
    ctx.restore();
  }

  /** paint one A4 side in mm. env as for StudioDraw.drawSide; printer = profile with flip and correction */
  function paint(ctx, project, L, side, env, printer) {
    const s = project.sheet;
    const penv = Object.assign({}, env, { print: true });
    if (side === 'front') {
      L.items.forEach((it) => bleedRect(ctx, it, 'front', s.bleed, it.F));
      L.items.forEach((it) => { ctx.save(); ctx.transform(...it.F); StudioDraw.drawSide(ctx, it.d, 'front', it.variantId, Object.assign({}, penv, { guideColor: mix(it.d.bg, Model.BROWN, 0.35) })); ctx.restore(); });
      if (s.lines) innerLines(ctx, L);
      if (s.marks) cutMarks(ctx, L, s);
      return;
    }
    const flip = (printer && printer.flip) || 'long';
    ctx.save();
    if (printer && printer.fit) ctx.transform(...printer.fit);
    const backs = L.items.filter((it) => it.d.duplex);
    backs.forEach((it) => bleedRect(ctx, it, 'back', s.bleed, backMatrix(it, flip)));
    backs.forEach((it) => { ctx.save(); ctx.transform(...backMatrix(it, flip)); StudioDraw.drawSide(ctx, it.d, 'back', it.variantId, penv); ctx.restore(); });
    ctx.restore();
  }

  // ---------- calibration ----------
  function txt(ctx, t, x, y, size, opts = {}) {
    ctx.save();
    ctx.fillStyle = opts.color || '#3c332b';
    ctx.font = `${opts.bold ? 'bold ' : ''}${size}px "Quicksand", sans-serif`;
    ctx.textAlign = opts.align || 'left'; ctx.textBaseline = 'alphabetic';
    ctx.fillText(t, x, y);
    ctx.restore();
  }
  function paintCalFront(ctx, printer) {
    ctx.save();
    ctx.strokeStyle = '#000'; ctx.lineWidth = 0.1;
    CAL_POINTS.forEach(([x, y], i) => {
      ctx.beginPath(); ctx.moveTo(x - 7, y); ctx.lineTo(x + 7, y); ctx.moveTo(x, y - 7); ctx.lineTo(x, y + 7); ctx.stroke();
      ctx.beginPath(); ctx.arc(x, y, 2.5, 0, Math.PI * 2); ctx.stroke();
      txt(ctx, String(i + 1), x + 3.5, y - 3.5, 3.5, { bold: true });
    });
    ctx.restore();
    txt(ctx, 'Kalibratievel: voorkant', 105, 60, 7, { align: 'center', bold: true });
    txt(ctx, `${printer.name}  ·  ${printer.paper}`, 105, 68, 4, { align: 'center' });
    [
      '1. Print deze pagina op 100% (niet passend maken), op het papier dat je echt gebruikt.',
      '2. Prik met een speld precies door het midden van elk kruisje (5 stuks).',
      '3. Leg het vel terug in de printer zoals je dat altijd doet voor de achterkant',
      '    en print pagina 2.',
      '4. Lees op de achterkant per gaatje af waar het zit en vul het in de app in.',
    ].forEach((l, i) => txt(ctx, l, 30, 90 + i * 7, 3.6));
    ctx.save(); ctx.fillStyle = '#3c332b';
    ctx.beginPath(); ctx.moveTo(105, 26); ctx.lineTo(99, 36); ctx.lineTo(111, 36); ctx.closePath(); ctx.fill();
    ctx.restore();
    txt(ctx, 'boven', 105, 42, 4, { align: 'center' });
  }
  function grid(ctx, cx, cy, n) {
    const R = 8;
    ctx.save();
    for (let k = -R; k <= R; k += 0.5) {
      const major = Math.abs(k % 1) < 1e-9, axis = Math.abs(k) < 1e-9;
      ctx.strokeStyle = axis ? '#000' : major ? '#555' : '#aaa';
      ctx.lineWidth = axis ? 0.16 : major ? 0.08 : 0.05;
      ctx.beginPath();
      ctx.moveTo(cx + k, cy - R); ctx.lineTo(cx + k, cy + R);
      ctx.moveTo(cx - R, cy + k); ctx.lineTo(cx + R, cy + k);
      ctx.stroke();
    }
    for (let k = -R; k <= R; k += 2) {
      if (!k) continue;
      txt(ctx, String(k), cx + k, cy - R - 1, 1.7, { align: 'center' });
      txt(ctx, String(k), cx - R - 1.2, cy + k + 0.6, 1.7, { align: 'right' });
    }
    txt(ctx, 'rechts +', cx + R + 1, cy + 0.6, 1.8);
    txt(ctx, 'omlaag +', cx, cy + R + 2.6, 1.8, { align: 'center' });
    txt(ctx, String(n), cx - R - 1.2, cy - R - 1, 3, { align: 'right', bold: true });
    ctx.restore();
  }
  /** back of the calibration sheet; with `correction` it becomes the check sheet */
  function paintCalBack(ctx, printer, correction) {
    const Phi = flipMatrix(printer.flip);
    ctx.save();
    if (correction) ctx.transform(...correction);
    CAL_POINTS.forEach((p, i) => { const [x, y] = apply(Phi, p[0], p[1]); grid(ctx, x, y, i + 1); });
    ctx.restore();
    txt(ctx, correction ? 'Controlevel: achterkant' : 'Kalibratievel: achterkant', 105, 60, 7, { align: 'center', bold: true });
    [
      'Draai het vel om zoals een bladzijde in een boek. Staat deze tekst dan op zijn kop,',
      'kies in de app bij Omdraaien de andere kant en print het kalibratievel opnieuw.',
      '',
      'Lees per nummer af waar het gaatje in het raster zit, in mm:',
      'horizontaal (rechts is plus) en verticaal (omlaag is plus). Een hokje is 0,5 mm.',
      correction ? 'Bij een goede uitlijning zitten alle gaatjes (bijna) op het kruispunt.' : '',
    ].forEach((l, i) => txt(ctx, l, 26, 86 + i * 7, 3.6));
  }

  /** least-squares fit of shift, rotation and scale from the measured holes */
  function fit(printer, readings, printedWith) {
    const Phi = flipMatrix(printer.flip);
    const pairs = [];
    readings.forEach((r, i) => {
      if (r == null || r.dx === '' || r.dy === '' || r.dx == null || r.dy == null || isNaN(r.dx) || isNaN(r.dy)) return;
      const n = apply(Phi, CAL_POINTS[i][0], CAL_POINTS[i][1]);
      const g = printedWith ? apply(printedWith, n[0], n[1]) : n;
      pairs.push({ p: n, q: [g[0] + Number(r.dx), g[1] + Number(r.dy)] });
    });
    if (!pairs.length) return null;
    const mx = pairs.reduce((a, b) => a + b.p[0], 0) / pairs.length, my = pairs.reduce((a, b) => a + b.p[1], 0) / pairs.length;
    const qx = pairs.reduce((a, b) => a + b.q[0], 0) / pairs.length, qy = pairs.reduce((a, b) => a + b.q[1], 0) / pairs.length;
    let a = 1, b = 0;
    if (pairs.length >= 2) {
      let sxx = 0, sab = 0, sba = 0;
      pairs.forEach(({ p, q }) => {
        const px = p[0] - mx, py = p[1] - my, ux = q[0] - qx, uy = q[1] - qy;
        sxx += px * px + py * py; sab += px * ux + py * uy; sba += px * uy - py * ux;
      });
      a = sab / sxx; b = sba / sxx;
    }
    const tx = qx - (a * mx - b * my), ty = qy - (b * mx + a * my);
    const M = [a, b, -b, a, tx, ty];
    const residual = Math.max(...pairs.map(({ p, q }) => { const r = apply(M, p[0], p[1]); return Math.hypot(r[0] - q[0], r[1] - q[1]); }));
    const at = apply(M, 105, 148.5);
    return { M, shift: [at[0] - 105, at[1] - 148.5], angle: (Math.atan2(b, a) * 180) / Math.PI, scale: Math.hypot(a, b), residual, n: pairs.length };
  }

  // ---------- PDF ----------
  function jpegBytes(src) {
    const m = /^data:image\/jpe?g;base64,(.+)$/i.exec(src || '');
    if (!m) return null;
    const bin = atob(m[1]);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }
  /** pages: array of painter functions (ctx) => void, each one A4 page in mm */
  async function pdf(pages, images) {
    const doc = new PDFKit.Doc();
    (images || []).forEach((im) => { if (im && im.img && im.jpeg) doc.registerJpeg(im.img, im.jpeg, im.img.naturalWidth, im.img.naturalHeight); });
    const k = 72 / 25.4, PW = A4.w * k, PH = A4.h * k;
    const forms = [], list = [];
    pages.forEach((painter, i) => {
      const surface = doc.surface(1200 / 25.4);
      surface.width = A4.w; surface.height = A4.h;
      painter(surface.getContext('2d'));
      forms.push({ name: 'Pg' + i, surface, width: A4.w, height: A4.h, flip: false });
      list.push({ w: PW, h: PH, content: `q ${PDFKit.fmt(k)} 0 0 ${PDFKit.fmt(-k)} 0 ${PDFKit.fmt(PH)} cm /Pg${i} Do Q` });
    });
    return doc.build(list, forms);
  }

  return { A4, layout, paint, backMatrix, flipMatrix, paintCalFront, paintCalBack, fit, pdf, jpegBytes, CAL_POINTS, mix, ID };
})();
