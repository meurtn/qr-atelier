const QRRender = (() => {
  const TAU = Math.PI * 2;
  const SCRIPT = "'Sacramento', 'Snell Roundhand', 'Apple Chancery', cursive";
  const SANS = "'Quicksand', 'Avenir Next', 'Segoe UI', system-ui, sans-serif";

  // path factory: real Path2D on a canvas, a vector recorder when drawing into a PDF
  let NP = () => new Path2D();

  // high quality logo downscaling (Lanczos-3); the browser's own drawImage makes fine line art mushy
  const lanczos = (x) => {
    if (x === 0) return 1;
    if (x <= -3 || x >= 3) return 0;
    const p = Math.PI * x;
    return (3 * Math.sin(p) * Math.sin(p / 3)) / (p * p);
  };
  function resampleAxis(src, sw, sh, dw, dh, horizontal) {
    const inLen = horizontal ? sw : sh, outLen = horizontal ? dw : dh, other = horizontal ? sh : sw;
    const scale = inLen / outLen, fs = Math.max(1, scale), support = 3 * fs;
    const out = new Float32Array(dw * dh * 4);
    for (let o = 0; o < outLen; o++) {
      const center = (o + 0.5) * scale - 0.5;
      const i0 = Math.max(0, Math.floor(center - support) + 1), i1 = Math.min(inLen - 1, Math.floor(center + support));
      const ws = new Float32Array(i1 - i0 + 1);
      let sum = 0;
      for (let i = i0; i <= i1; i++) { const w = lanczos((i - center) / fs); ws[i - i0] = w; sum += w; }
      for (let k = 0; k < ws.length; k++) ws[k] /= sum;
      for (let t = 0; t < other; t++) {
        let r = 0, g = 0, b = 0, a = 0;
        for (let k = 0; k < ws.length; k++) {
          const idx = horizontal ? (t * sw + i0 + k) * 4 : ((i0 + k) * sw + t) * 4, w = ws[k];
          r += src[idx] * w; g += src[idx + 1] * w; b += src[idx + 2] * w; a += src[idx + 3] * w;
        }
        const oi = horizontal ? (t * dw + o) * 4 : (o * dw + t) * 4;
        out[oi] = r; out[oi + 1] = g; out[oi + 2] = b; out[oi + 3] = a;
      }
    }
    return out;
  }
  const hqCache = new WeakMap();
  function hqImage(img, size) {
    const sw = img && (img.naturalWidth || img.width), sh = img && (img.naturalHeight || img.height);
    if (!sw || !sh || size < 2 || size >= Math.min(sw, sh) * 0.92 || typeof document === 'undefined') return img;
    let entry = hqCache.get(img);
    if (!entry || entry.src !== img.src) { entry = { src: img.src, pixels: null, sizes: new Map() }; hqCache.set(img, entry); }
    if (entry.sizes.has(size)) return entry.sizes.get(size);
    try {
      if (!entry.pixels) {
        const sc = document.createElement('canvas'); sc.width = sw; sc.height = sh;
        const sx = sc.getContext('2d'); sx.drawImage(img, 0, 0);
        entry.pixels = new Float32Array(sx.getImageData(0, 0, sw, sh).data);
      }
      const dh = Math.max(1, Math.round((size * sh) / sw));
      const tmp = resampleAxis(entry.pixels, sw, sh, size, sh, true);
      const out = resampleAxis(tmp, size, sh, size, dh, false);
      const c = document.createElement('canvas'); c.width = size; c.height = dh;
      const cx = c.getContext('2d'), id = cx.createImageData(size, dh);
      id.data.set(out);
      cx.putImageData(id, 0, 0);
      if (entry.sizes.size > 16) entry.sizes.clear();
      entry.sizes.set(size, c);
      return c;
    } catch { return img; }
  }

  const hash = (x, y, s = 0) => {
    let h = (x * 374761393 + y * 668265263 + s * 2147483647) | 0;
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  };

  function rr(p, x, y, w, h, r) {
    const [tl, tr, br, bl] = Array.isArray(r) ? r : [r, r, r, r];
    p.moveTo(x + tl, y);
    p.lineTo(x + w - tr, y);
    p.arcTo(x + w, y, x + w, y + tr, tr);
    p.lineTo(x + w, y + h - br);
    p.arcTo(x + w, y + h, x + w - br, y + h, br);
    p.lineTo(x + bl, y + h);
    p.arcTo(x, y + h, x, y + h - bl, bl);
    p.lineTo(x, y + tl);
    p.arcTo(x, y, x + tl, y, tl);
    p.closePath();
  }
  function circle(p, cx, cy, r) { p.moveTo(cx + r, cy); p.arc(cx, cy, r, 0, TAU); p.closePath(); }
  function heart(p, cx, cy, s) {
    const P = (a, b) => [cx + a * s, cy + b * s];
    p.moveTo(...P(0, 0.46));
    p.bezierCurveTo(...P(-0.2, 0.3), ...P(-0.5, 0.1), ...P(-0.5, -0.16));
    p.bezierCurveTo(...P(-0.5, -0.36), ...P(-0.36, -0.46), ...P(-0.24, -0.46));
    p.bezierCurveTo(...P(-0.12, -0.46), ...P(-0.03, -0.39), ...P(0, -0.28));
    p.bezierCurveTo(...P(0.03, -0.39), ...P(0.12, -0.46), ...P(0.24, -0.46));
    p.bezierCurveTo(...P(0.36, -0.46), ...P(0.5, -0.36), ...P(0.5, -0.16));
    p.bezierCurveTo(...P(0.5, 0.1), ...P(0.2, 0.3), ...P(0, 0.46));
    p.closePath();
  }
  // ring (evenodd) helpers; x,y top-left of a k x k pattern
  function ringRR(p, x, y, m, k, ro, ri) { rr(p, x, y, k * m, k * m, ro); rr(p, x + m, y + m, (k - 2) * m, (k - 2) * m, ri); }
  function ringCircle(p, x, y, m, k) { const c = (k * m) / 2; circle(p, x + c, y + c, c); circle(p, x + c, y + c, c - m); }

  // corner: 0 top-left, 1 top-right, 2 bottom-left, 3 alignment
  const STYLES = {
    klassiek: {
      name: 'Klassiek',
      mod(p, cx, cy, m) { const b = m * 0.52; p.rect(cx - b, cy - b, 2 * b, 2 * b); },
      eye(o, i, x, y, m, k) { ringRR(o, x, y, m, k, 0, 0); const q = (k - 4) * m; i.rect(x + 2 * m, y + 2 * m, q, q); },
    },
    parels: {
      name: 'Parels',
      mod(p, cx, cy, m) { circle(p, cx, cy, m * 0.46); },
      eye(o, i, x, y, m, k) { ringRR(o, x, y, m, k, k > 5 ? 2.2 * m : 1.3 * m, k > 5 ? 1.4 * m : 0.6 * m); const c = (k * m) / 2; circle(i, x + c, y + c, ((k - 4) * m) / 2 + 0.1 * m); },
    },
    touwtje: {
      name: 'Touwtje',
      connect: true,
      mod(p, cx, cy, m, nb) {
        const r = m * 0.42;
        circle(p, cx, cy, r);
        if (nb.r) p.rect(cx, cy - r, m, 2 * r);
        if (nb.b) p.rect(cx - r, cy, 2 * r, m);
      },
      eye(o, i, x, y, m, k) {
        const s = k * m;
        rr(o, x + 0.05 * m, y + 0.05 * m, s - 0.1 * m, s - 0.1 * m, k > 5 ? 2.1 * m : 1.4 * m);
        rr(o, x + 0.95 * m, y + 0.95 * m, s - 1.9 * m, s - 1.9 * m, k > 5 ? 1.3 * m : 0.7 * m);
        rr(i, x + 2 * m, y + 2 * m, (k - 4) * m, (k - 4) * m, k > 5 ? 1.2 * m : 0.45 * m);
      },
      texture: 'stitch',
    },
    breisel: {
      name: 'Breisel',
      mod(p, cx, cy, m) {
        // two tilted petals form one knit "V" stitch
        [[-1, -0.46], [1, 0.46]].forEach(([side, rot]) => {
          const ex = cx + side * 0.17 * m, ey = cy - 0.02 * m, rx = 0.22 * m;
          p.moveTo(ex + rx * Math.cos(rot), ey + rx * Math.sin(rot));
          p.ellipse(ex, ey, rx, 0.47 * m, rot, 0, TAU);
          p.closePath();
        });
      },
      eye(o, i, x, y, m, k) { ringRR(o, x, y, m, k, k > 5 ? 1.8 * m : 1.1 * m, k > 5 ? 1.1 * m : 0.4 * m); rr(i, x + 2 * m, y + 2 * m, (k - 4) * m, (k - 4) * m, k > 5 ? 0.9 * m : 0.35 * m); },
      texture: 'knit',
    },
    hartjes: {
      name: 'Hartjes',
      mod(p, cx, cy, m) { heart(p, cx, cy + 0.03 * m, 1.2 * m); },
      eye(o, i, x, y, m, k) {
        ringRR(o, x, y, m, k, k > 5 ? 2 * m : 1.2 * m, k > 5 ? 1.3 * m : 0.5 * m);
        const c = (k * m) / 2;
        if (k > 5) heart(i, x + c, y + c + 0.12 * m, 3.5 * m);
        else heart(i, x + c, y + c + 0.05 * m, 1.3 * m);
      },
    },
    blaadjes: {
      name: 'Blaadjes',
      mod(p, cx, cy, m) { const h = 0.48 * m; rr(p, cx - h, cy - h, 2 * h, 2 * h, [h, 0.06 * m, h, 0.06 * m]); },
      eye(o, i, x, y, m, k, corner) {
        const flip = corner === 1 || corner === 2;
        const R = (a, b) => (flip ? [b, a, b, a] : [a, b, a, b]);
        const big = k > 5;
        rr(o, x, y, k * m, k * m, R(big ? 3 * m : 2 * m, 0.5 * m));
        rr(o, x + m, y + m, (k - 2) * m, (k - 2) * m, R(big ? 2.2 * m : 1.3 * m, 0.25 * m));
        rr(i, x + 2 * m, y + 2 * m, (k - 4) * m, (k - 4) * m, R(big ? 1.45 * m : 0.5 * m, 0.15 * m));
      },
    },
    confetti: {
      name: 'Confetti',
      multi: true,
      mod(p, cx, cy, m, nb, rnd) { circle(p, cx, cy, m * (0.45 + 0.1 * rnd)); },
      eye(o, i, x, y, m, k) { ringRR(o, x, y, m, k, k > 5 ? 2.5 * m : 1.5 * m, k > 5 ? 1.7 * m : 0.8 * m); const c = (k * m) / 2; circle(i, x + c, y + c, ((k - 4) * m) / 2 + 0.05 * m); },
    },
    franjes: {
      name: 'Franjes',
      connect: true,
      mod(p, cx, cy, m, nb) { const r = m * 0.46; circle(p, cx, cy, r); if (nb.b) p.rect(cx - r, cy, 2 * r, m); },
      eye(o, i, x, y, m, k) {
        ringRR(o, x, y, m, k, k > 5 ? 1.6 * m : 1 * m, k > 5 ? 0.9 * m : 0.35 * m);
        const q = (k - 4) * m;
        rr(i, x + 2 * m + 0.08 * q, y + 2 * m, q * 0.84, q, (q * 0.84) / 2);
      },
    },
  };

  // ---------- shapes for the seasonal patterns (all drawn clockwise so overlaps merge) ----------
  function star(p, cx, cy, R, r, pts = 5, rot = -Math.PI / 2) {
    for (let i = 0; i < pts * 2; i++) {
      const a = rot + (i * Math.PI) / pts, d = i % 2 ? r : R;
      const x = cx + d * Math.cos(a), y = cy + d * Math.sin(a);
      if (i) p.lineTo(x, y); else p.moveTo(x, y);
    }
    p.closePath();
  }
  function poly(p, cx, cy, s, pts) {
    pts.forEach(([a, b], i) => (i ? p.lineTo(cx + a * s, cy + b * s) : p.moveTo(cx + a * s, cy + b * s)));
    p.closePath();
  }
  const CROWN = [[-0.48, 0.4], [-0.48, -0.42], [-0.24, -0.06], [0, -0.48], [0.24, -0.06], [0.48, -0.42], [0.48, 0.4]];
  function crown(p, cx, cy, s) { poly(p, cx, cy, s, CROWN); }
  function egg(p, cx, cy, w, h) {
    const X = (a) => cx + a * w, Y = (b) => cy + b * h;
    p.moveTo(X(0), Y(-0.5));
    p.bezierCurveTo(X(0.28), Y(-0.5), X(0.5), Y(-0.22), X(0.5), Y(0.1));
    p.bezierCurveTo(X(0.5), Y(0.36), X(0.28), Y(0.5), X(0), Y(0.5));
    p.bezierCurveTo(X(-0.28), Y(0.5), X(-0.5), Y(0.36), X(-0.5), Y(0.1));
    p.bezierCurveTo(X(-0.5), Y(-0.22), X(-0.28), Y(-0.5), X(0), Y(-0.5));
    p.closePath();
  }
  function ellipse(p, cx, cy, rx, ry, rot = 0) {
    p.moveTo(cx + rx * Math.cos(rot), cy + rx * Math.sin(rot));
    p.ellipse(cx, cy, rx, ry, rot, 0, TAU);
    p.closePath();
  }
  function flower(p, cx, cy, s) {
    for (let k = 0; k < 5; k++) {
      const a = -Math.PI / 2 + (k * TAU) / 5;
      circle(p, cx + 0.27 * s * Math.cos(a), cy + 0.27 * s * Math.sin(a), 0.24 * s);
    }
    circle(p, cx, cy, 0.22 * s);
  }
  function sun(p, cx, cy, s) {
    circle(p, cx, cy, 0.38 * s);
    for (let k = 0; k < 8; k++) {
      const a = (k * TAU) / 8, w = 0.17;
      p.moveTo(cx + 0.3 * s * Math.cos(a - w), cy + 0.3 * s * Math.sin(a - w));
      p.lineTo(cx + 0.56 * s * Math.cos(a), cy + 0.56 * s * Math.sin(a));
      p.lineTo(cx + 0.3 * s * Math.cos(a + w), cy + 0.3 * s * Math.sin(a + w));
      p.closePath();
    }
  }
  function snowflake(p, cx, cy, s) {
    const L = 0.5 * s, t = 0.115 * s;
    for (let k = 0; k < 3; k++) {
      const a = (k * Math.PI) / 3, c = Math.cos(a), sn = Math.sin(a);
      [[-L, -t], [L, -t], [L, t], [-L, t]].forEach(([x, y], i) => {
        const px = cx + x * c - y * sn, py = cy + x * sn + y * c;
        if (i) p.lineTo(px, py); else p.moveTo(px, py);
      });
      p.closePath();
    }
    circle(p, cx, cy, 0.21 * s);
  }
  function nut(p, cx, cy, s, seed) {
    const k = 11, pts = [];
    for (let i = 0; i < k; i++) {
      const a = (i * TAU) / k + seed, r = s * (0.44 + 0.06 * Math.sin(i * 2.7 + seed * 7));
      pts.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]);
    }
    const mid = (i) => { const a = pts[i % k], b = pts[(i + 1) % k]; return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; };
    p.moveTo(...mid(0));
    for (let i = 1; i <= k; i++) { const c = pts[i % k]; p.quadraticCurveTo(c[0], c[1], ...mid(i)); }
    p.closePath();
  }
  function tree(p, cx, cy, s) {
    poly(p, cx, cy, s, [[0, -0.2], [0.56, 0.34], [-0.56, 0.34]]);
    poly(p, cx, cy, s, [[0, -0.55], [0.43, 0.06], [-0.43, 0.06]]);
    p.rect(cx - 0.1 * s, cy + 0.3 * s, 0.2 * s, 0.2 * s);
  }
  function acorn(p, cx, cy, s) {
    rr(p, cx - 0.47 * s, cy - 0.4 * s, 0.94 * s, 0.34 * s, [0.17 * s, 0.17 * s, 0.1 * s, 0.1 * s]);
    p.rect(cx - 0.05 * s, cy - 0.54 * s, 0.1 * s, 0.16 * s);
    ellipse(p, cx, cy + 0.12 * s, 0.37 * s, 0.38 * s);
  }
  function pumpkin(p, cx, cy, s) {
    ellipse(p, cx - 0.2 * s, cy + 0.06 * s, 0.27 * s, 0.39 * s);
    ellipse(p, cx + 0.2 * s, cy + 0.06 * s, 0.27 * s, 0.39 * s);
    ellipse(p, cx, cy + 0.05 * s, 0.25 * s, 0.42 * s);
    rr(p, cx - 0.05 * s, cy - 0.5 * s, 0.1 * s, 0.18 * s, 0.03 * s);
  }
  function leafShape(p, x, y, L, rot) {
    const c = Math.cos(rot), s = Math.sin(rot);
    const P = (a, b) => [x + a * c - b * s, y + a * s + b * c];
    p.moveTo(...P(-L / 2, 0));
    p.quadraticCurveTo(...P(0, -L * 0.42), ...P(L / 2, 0));
    p.quadraticCurveTo(...P(0, L * 0.42), ...P(-L / 2, 0));
    p.closePath();
  }

  // finder eyes for the seasonal patterns: rounded ring (reliable to detect) with a themed centre
  const smallPupil = (p, cx, cy, m) => rr(p, cx - 0.5 * m, cy - 0.5 * m, m, m, 0.3 * m);
  const rrPupil = (r) => (p, cx, cy, m) => rr(p, cx - 1.5 * m, cy - 1.5 * m, 3 * m, 3 * m, r * m);
  const themedEye = (pupil, alignPupil = smallPupil) => (o, i, x, y, m, k) => {
    const big = k > 5, c = (k * m) / 2;
    ringRR(o, x, y, m, k, big ? 1.9 * m : 1.2 * m, big ? 1.15 * m : 0.45 * m);
    (big ? pupil : alignPupil)(i, x + c, y + c, m);
  };

  Object.assign(STYLES, {
    sterren: {
      name: 'Sterretjes', theme: 'oudnieuw',
      mod(p, cx, cy, m) { star(p, cx, cy + 0.06 * m, 0.62 * m, 0.34 * m); },
      eye: themedEye(rrPupil(0.8)),
      mark: (p, cx, cy, m) => star(p, cx, cy + 0.08 * m, 0.9 * m, 0.38 * m),
    },
    kroontjes: {
      name: 'Kroontjes', theme: 'koningsdag',
      mod(p, cx, cy, m) { crown(p, cx, cy + 0.02 * m, m); },
      eye: themedEye(rrPupil(0.8)),
      mark: (p, cx, cy, m) => crown(p, cx, cy + 0.05 * m, 2.1 * m),
    },
    eitjes: {
      name: 'Eitjes', theme: 'pasen', multi: ['dot', 'dot2', 'pupil'],
      mod(p, cx, cy, m) { egg(p, cx, cy, 0.84 * m, 1.02 * m); },
      eye: themedEye((p, cx, cy, m) => egg(p, cx, cy, 2.6 * m, 3.2 * m), (p, cx, cy, m) => egg(p, cx, cy, 0.95 * m, 1.15 * m)),
    },
    bloemetjes: {
      name: 'Bloemetjes', theme: 'lente',
      mod(p, cx, cy, m) { flower(p, cx, cy, 1.02 * m); },
      eye: themedEye((p, cx, cy, m) => flower(p, cx, cy, 3.3 * m), (p, cx, cy, m) => flower(p, cx, cy, 1.2 * m)),
    },
    zonnetjes: {
      name: 'Zonnetjes', theme: 'zomer',
      mod(p, cx, cy, m) { sun(p, cx, cy, m); },
      eye: themedEye((p, cx, cy, m) => circle(p, cx, cy, 1.55 * m), (p, cx, cy, m) => circle(p, cx, cy, 0.6 * m)),
    },
    eikels: {
      name: 'Eikeltjes', theme: 'herfst', multi: true,
      mod(p, cx, cy, m) { acorn(p, cx, cy, m); },
      eye: themedEye(rrPupil(0.9)),
    },
    vlokjes: {
      name: 'Vlokjes', theme: 'winter',
      mod(p, cx, cy, m) { snowflake(p, cx, cy, 1.04 * m); },
      eye: themedEye(rrPupil(0.5)),
    },
    pepernoten: {
      name: 'Pepernoten', theme: 'sinterklaas', multi: ['dot2', 'pupil', 'dot2'],
      mod(p, cx, cy, m, nb, rnd) { nut(p, cx, cy, m, rnd * TAU); },
      eye: themedEye((p, cx, cy, m) => nut(p, cx, cy, 3.3 * m, 0.4)),
    },
    boompjes: {
      name: 'Boompjes', theme: 'kerst',
      mod(p, cx, cy, m) { tree(p, cx, cy, m); },
      eye: themedEye(rrPupil(0.7)),
    },
    pompoenen: {
      name: 'Pompoentjes', theme: 'halloween',
      mod(p, cx, cy, m) { pumpkin(p, cx, cy, m); },
      eye: themedEye(rrPupil(1.1)),
      mark: (p, cx, cy, m) => pumpkin(p, cx, cy + 0.08 * m, 2.2 * m),
    },
  });

  // ---------- text helpers ----------
  function spacedWidth(ctx, text, sp) {
    let w = 0;
    for (const ch of text) w += ctx.measureText(ch).width + sp;
    return Math.max(0, w - sp);
  }
  function spacedText(ctx, text, cx, y, sp) {
    const w = spacedWidth(ctx, text, sp);
    let x = cx - w / 2;
    ctx.textAlign = 'left';
    for (const ch of text) { ctx.fillText(ch, x, y); x += ctx.measureText(ch).width + sp; }
  }
  function fitFont(ctx, text, family, weight, size, maxW, spEm = 0) {
    let s = size;
    for (let n = 0; n < 30; n++) {
      ctx.font = `${weight} ${s}px ${family}`;
      if (spacedWidth(ctx, text, s * spEm) <= maxW) break;
      s *= 0.93;
    }
    return s;
  }
  function ornament(ctx, cx, y, half, color, lw) {
    ctx.save();
    ctx.strokeStyle = color; ctx.fillStyle = color; ctx.lineWidth = lw; ctx.lineCap = 'round';
    const gap = half * 0.18;
    ctx.beginPath();
    ctx.moveTo(cx - half, y); ctx.lineTo(cx - gap, y);
    ctx.moveTo(cx + gap, y); ctx.lineTo(cx + half, y);
    ctx.stroke();
    ctx.beginPath(); ctx.arc(cx, y, lw * 2.2, 0, TAU); ctx.fill();
    ctx.restore();
  }
  function arcText(ctx, text, cx, cy, r, top, size, sp, maxAngle) {
    let w = spacedWidth(ctx, text, sp);
    if (w / r > maxAngle) {
      const k = maxAngle / (w / r);
      size *= k; sp *= k;
      ctx.font = ctx.font.replace(/[\d.]+px/, `${size}px`);
      w = spacedWidth(ctx, text, sp);
    }
    const total = w / r;
    let off = 0;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';
    for (const ch of text) {
      const cw = ctx.measureText(ch).width;
      const mid = (off + cw / 2) / r;
      ctx.save();
      if (top) {
        const a = -Math.PI / 2 - total / 2 + mid;
        ctx.translate(cx + r * Math.cos(a), cy + r * Math.sin(a));
        ctx.rotate(a + Math.PI / 2);
      } else {
        const rb = r + size * 0.72;
        const a = Math.PI / 2 + total / 2 - mid;
        ctx.translate(cx + rb * Math.cos(a), cy + rb * Math.sin(a));
        ctx.rotate(a - Math.PI / 2);
      }
      ctx.fillText(ch, 0, 0);
      ctx.restore();
      off += cw + sp;
    }
  }

  // ---------- frame helpers ----------
  function tagPath(p, W, H, inset) {
    const i = inset, c = W * 0.2, r = W * 0.035;
    p.moveTo(c + i * 0.41, i);
    p.lineTo(W - c - i * 0.41, i);
    p.lineTo(W - i, c + i * 0.41);
    p.lineTo(W - i, H - i - r);
    p.arcTo(W - i, H - i, W - i - r, H - i, r);
    p.lineTo(i + r, H - i);
    p.arcTo(i, H - i, i, H - i - r, r);
    p.lineTo(i, c + i * 0.41);
    p.closePath();
  }
  const cardShape = (p, W, H) => rr(p, 0, 0, W, H, W * 0.035);
  function innerLine(ctx, W, H, C, lw, top = 0) {
    const q = NP(), ins = W * 0.04;
    rr(q, ins, top + ins, W - 2 * ins, H - top - 2 * ins, W * 0.02);
    ctx.strokeStyle = C.accent; ctx.lineWidth = lw; ctx.stroke(q);
  }
  function logoRing(ctx, cx, cy, R, C, lw, marks = true) {
    const gapA = marks ? 0.05 : 0;
    ctx.save();
    ctx.strokeStyle = C.accent; ctx.lineWidth = lw; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.arc(cx, cy, R, -Math.PI / 2 + gapA, Math.PI / 2 - gapA); ctx.stroke();
    ctx.beginPath(); ctx.arc(cx, cy, R, Math.PI / 2 + gapA, (3 * Math.PI) / 2 - gapA); ctx.stroke();
    if (marks) {
      ctx.fillStyle = C.accent;
      ctx.beginPath(); ctx.arc(cx, cy - R, lw * 2.6, 0, TAU); ctx.fill();
      const hp = NP(); heart(hp, cx, cy + R, R * 0.06); ctx.fill(hp);
    }
    ctx.restore();
  }
  function fillPath(ctx, build, color, alpha = 1, rule = 'nonzero') {
    const p = NP(); build(p);
    ctx.save(); ctx.globalAlpha = alpha; ctx.fillStyle = color; ctx.fill(p, rule); ctx.restore();
  }
  function burst(ctx, x, y, r, c1, c2, lw) {
    ctx.save(); ctx.lineCap = 'round'; ctx.lineWidth = lw;
    for (let k = 0; k < 12; k++) {
      const a = (k * TAU) / 12, col = k % 2 ? c2 : c1, f = k % 2 ? 0.8 : 1;
      ctx.strokeStyle = col; ctx.fillStyle = col;
      ctx.beginPath();
      ctx.moveTo(x + r * 0.3 * Math.cos(a), y + r * 0.3 * Math.sin(a));
      ctx.lineTo(x + r * 0.8 * f * Math.cos(a), y + r * 0.8 * f * Math.sin(a));
      ctx.stroke();
      ctx.beginPath(); ctx.arc(x + r * f * Math.cos(a), y + r * f * Math.sin(a), lw * 1.2, 0, TAU); ctx.fill();
    }
    ctx.restore();
  }
  const sparkle = (ctx, x, y, r, col) => fillPath(ctx, (p) => star(p, x, y, r, r * 0.3, 4), col);
  function flake(ctx, x, y, r, col, lw) {
    ctx.save(); ctx.strokeStyle = col; ctx.lineWidth = lw; ctx.lineCap = 'round';
    ctx.beginPath();
    for (let k = 0; k < 6; k++) {
      const a = (k * TAU) / 6, ex = x + r * Math.cos(a), ey = y + r * Math.sin(a);
      ctx.moveTo(x, y); ctx.lineTo(ex, ey);
      const bx = x + r * 0.6 * Math.cos(a), by = y + r * 0.6 * Math.sin(a);
      ctx.moveTo(bx + r * 0.25 * Math.cos(a + 0.9), by + r * 0.25 * Math.sin(a + 0.9)); ctx.lineTo(bx, by);
      ctx.lineTo(bx + r * 0.25 * Math.cos(a - 0.9), by + r * 0.25 * Math.sin(a - 0.9));
    }
    ctx.stroke(); ctx.restore();
  }
  function wave(ctx, x0, x1, y, amp, len, col, lw) {
    ctx.save(); ctx.strokeStyle = col; ctx.lineWidth = lw; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(x0, y);
    for (let x = x0; x < x1; x += len / 2) {
      const up = Math.round((x - x0) / (len / 2)) % 2 === 0;
      ctx.quadraticCurveTo(x + len / 4, y + (up ? -amp : amp) * 2, Math.min(x + len / 2, x1), y);
    }
    ctx.stroke(); ctx.restore();
  }
  function autumnLeaf(ctx, x, y, L, rot, col, C) {
    fillPath(ctx, (p) => leafShape(p, x, y, L, rot), col);
    ctx.save(); ctx.strokeStyle = C.bg; ctx.globalAlpha = 0.7; ctx.lineWidth = L * 0.05; ctx.lineCap = 'round';
    const c = Math.cos(rot), s = Math.sin(rot);
    ctx.beginPath(); ctx.moveTo(x - (L / 2) * 0.8 * c, y - (L / 2) * 0.8 * s); ctx.lineTo(x + (L / 2) * 0.75 * c, y + (L / 2) * 0.75 * s); ctx.stroke();
    ctx.globalAlpha = 1; ctx.strokeStyle = col; ctx.lineWidth = L * 0.06;
    ctx.beginPath(); ctx.moveTo(x - (L / 2) * c, y - (L / 2) * s); ctx.lineTo(x - (L / 2) * 1.3 * c, y - (L / 2) * 1.3 * s); ctx.stroke();
    ctx.restore();
  }
  function endMark(ctx, kind, x, y, W, C) {
    if (!kind) return;
    const s = W * 0.03;
    fillPath(ctx, (p) => {
      if (kind === 'heart') heart(p, x, y, s);
      else if (kind === 'star') star(p, x, y, s * 0.7, s * 0.3);
      else if (kind === 'crown') crown(p, x, y, s * 1.1);
      else if (kind === 'egg') egg(p, x, y, s * 0.8, s);
      else if (kind === 'leaf') leafShape(p, x, y, s * 1.5, -0.5);
    }, C.accent);
  }

  const mitrePath = (p, W, H) => {
    const r = W * 0.05;
    p.moveTo(0, W * 0.62);
    p.quadraticCurveTo(W * 0.02, W * 0.16, W * 0.5, 0);
    p.quadraticCurveTo(W * 0.98, W * 0.16, W, W * 0.62);
    p.lineTo(W, H - r); p.arcTo(W, H, W - r, H, r);
    p.lineTo(r, H); p.arcTo(0, H, 0, H - r, r);
    p.closePath();
  };
  const ghostPath = (p, W, H) => {
    const l = W * 0.06, rt = W * 0.94, cy = W * 0.5, R = W * 0.44, bottom = H - W * 0.1, n = 4, seg = (rt - l) / n;
    p.moveTo(l, bottom);
    p.lineTo(l, cy);
    p.arc(W / 2, cy, R, Math.PI, 0);
    p.lineTo(rt, bottom);
    for (let i = 0; i < n; i++) { const x0 = rt - i * seg; p.quadraticCurveTo(x0 - seg / 2, bottom + W * 0.11, x0 - seg, bottom); }
    p.closePath();
  };
  const globeBase = (p, W) => {
    poly(p, 0, 0, W, [[0.2, 0.8], [0.8, 0.8], [0.9, 1.15], [0.87, 1.19], [0.13, 1.19], [0.1, 1.15]]);
  };
  const DUTCH = ['#c8102e', '#ffffff', '#21468b', '#f28c28'];

  /* Frames: ratio = height / width; box = [x, y, size] of the code area as a fraction of the width;
     quiet = empty modules around the code inside the box; text.mode = card | arc | base. */
  const FRAMES = {
    geen: { name: 'Alleen code', ratio: 1, quiet: 2.5, box: [0, 0, 1], medium: 'qr-code', shape: (p, W, H) => p.rect(0, 0, W, H) },
    kaartje: {
      name: 'Kaartje', ratio: 1.32, quiet: 1.5, box: [0.13, 0.25, 0.74], medium: 'kaartje', shape: cardShape,
      decor: (ctx, W, H, C, lw) => innerLine(ctx, W, H, C, lw),
      text: { mode: 'card', title: 0.195, end: 'heart' },
    },
    label: {
      name: 'Label', ratio: 1.55, quiet: 1.5, box: [0.13, 0.43, 0.74], medium: 'label', rule: 'evenodd',
      shape: (p, W, H) => { tagPath(p, W, H, 0); circle(p, W / 2, W * 0.14, W * 0.045); },
      decor: (ctx, W, H, C, lw) => {
        const q = NP(); tagPath(q, W, H, W * 0.04);
        ctx.strokeStyle = C.accent; ctx.lineWidth = lw; ctx.stroke(q);
        ctx.beginPath(); ctx.arc(W / 2, W * 0.14, W * 0.072, 0, TAU); ctx.stroke();
      },
      text: { mode: 'card', title: 0.37, end: 'heart' },
    },
    rond: {
      name: 'Rond', ratio: 1, quiet: 2.4, box: [0.22, 0.22, 0.56], medium: 'sticker', shape: (p, W) => circle(p, W / 2, W / 2, W / 2),
      decor: (ctx, W, H, C, lw) => logoRing(ctx, W / 2, W / 2, W * 0.468, C, lw),
      text: { mode: 'arc', cy: 0.5, r: 0.392 },
    },
    rondvol: {
      name: 'Rond patroon', ratio: 1, quiet: 0, box: [0.25, 0.25, 0.5], medium: 'sticker', shape: (p, W) => circle(p, W / 2, W / 2, W / 2),
      decor: (ctx, W, H, C, lw) => logoRing(ctx, W / 2, W / 2, W * 0.468, C, lw),
      filler: { cy: 0.5, r: 0.43 },
    },

    vuurwerk: {
      name: 'Vuurwerk', theme: 'oudnieuw', ratio: 1.32, quiet: 1.5, box: [0.13, 0.25, 0.74], medium: 'kaartje', shape: cardShape,
      decor: (ctx, W, H, C, lw) => {
        innerLine(ctx, W, H, C, lw);
        burst(ctx, W * 0.115, W * 0.105, W * 0.058, C.accent, C.pupil, lw * 1.3);
        burst(ctx, W * 0.885, W * 0.095, W * 0.048, C.pupil, C.accent, lw * 1.3);
        burst(ctx, W * 0.12, H - W * 0.085, W * 0.04, C.pupil, C.accent, lw);
        burst(ctx, W * 0.88, H - W * 0.09, W * 0.046, C.accent, C.pupil, lw);
        sparkle(ctx, W * 0.2, W * 0.2, W * 0.013, C.accent);
        sparkle(ctx, W * 0.86, W * 0.2, W * 0.012, C.accent);
        sparkle(ctx, W * 0.3, H - W * 0.06, W * 0.012, C.accent);
        sparkle(ctx, W * 0.7, H - W * 0.07, W * 0.014, C.accent);
      },
      text: { mode: 'card', title: 0.195, titleMax: 0.54, end: 'star' },
    },
    vlaggetjes: {
      name: 'Vlaggetjes', theme: 'koningsdag', ratio: 1.36, quiet: 1.5, box: [0.15, 0.32, 0.7], medium: 'kaartje', shape: cardShape,
      decor: (ctx, W, H, C, lw) => {
        innerLine(ctx, W, H, C, lw);
        const x0 = W * 0.03, x1 = W * 0.97, y0 = W * 0.05, sag = W * 0.075;
        const Q = (t) => [x0 + (x1 - x0) * t, y0 + sag * 4 * t * (1 - t)];
        ctx.save();
        ctx.strokeStyle = C.ink; ctx.globalAlpha = 0.6; ctx.lineWidth = lw;
        ctx.beginPath(); ctx.moveTo(...Q(0));
        for (let t = 0.02; t <= 1.001; t += 0.02) ctx.lineTo(...Q(t));
        ctx.stroke(); ctx.globalAlpha = 1;
        const count = 9, d = 0.042;
        for (let i = 0; i < count; i++) {
          const t = 0.08 + (i * 0.84) / (count - 1);
          const [ax, ay] = Q(t - d), [bx, by] = Q(t + d), [mx, my] = Q(t);
          const p = NP();
          p.moveTo(ax, ay); p.lineTo(bx, by); p.lineTo(mx, my + W * 0.068); p.closePath();
          ctx.fillStyle = DUTCH[i % 4]; ctx.fill(p);
          if (DUTCH[i % 4] === '#ffffff') { ctx.strokeStyle = '#d9d2ca'; ctx.lineWidth = lw * 0.8; ctx.stroke(p); }
        }
        ctx.restore();
      },
      text: { mode: 'card', title: 0.285, end: 'crown' },
    },
    oren: {
      name: 'Paashaas', theme: 'pasen', ratio: 1.55, quiet: 1.5, box: [0.14, 0.45, 0.72], medium: 'kaartje',
      shape: (p, W, H) => {
        ellipse(p, W * 0.36, W * 0.2, W * 0.085, W * 0.19, -0.2);
        ellipse(p, W * 0.64, W * 0.2, W * 0.085, W * 0.19, 0.2);
        rr(p, 0, W * 0.27, W, H - W * 0.27, W * 0.05);
      },
      decor: (ctx, W, H, C, lw) => {
        ctx.save();
        ctx.beginPath(); ctx.rect(0, 0, W, W * 0.27); ctx.clip();
        ctx.strokeStyle = C.accent; ctx.lineWidth = lw;
        [[0.36, -0.2], [0.64, 0.2]].forEach(([x, r]) => {
          const e = NP(); ellipse(e, W * x, W * 0.2, W * 0.085, W * 0.19, r); ctx.stroke(e);
          const inner = NP(); ellipse(inner, W * x, W * 0.215, W * 0.042, W * 0.13, r);
          ctx.globalAlpha = 0.55; ctx.fillStyle = C.accent; ctx.fill(inner); ctx.globalAlpha = 1;
        });
        ctx.restore();
        innerLine(ctx, W, H, C, lw, W * 0.27);
        [[0.12, C.pupil], [0.88, C.dot2]].forEach(([x, col]) => {
          const cx = W * x, cy = H - W * 0.11, w = W * 0.07, h = W * 0.09;
          fillPath(ctx, (p) => egg(p, cx, cy, w, h), col);
          ctx.save(); ctx.strokeStyle = C.bg; ctx.lineWidth = lw * 1.2; ctx.beginPath();
          for (let k = 0; k <= 4; k++) { const x2 = cx - w * 0.42 + (k * w * 0.84) / 4, y2 = cy + (k % 2 ? -h * 0.06 : h * 0.06); if (k) ctx.lineTo(x2, y2); else ctx.moveTo(x2, y2); }
          ctx.stroke(); ctx.restore();
        });
      },
      text: { mode: 'card', title: 0.415, end: 'egg' },
    },
    krans: {
      name: 'Bloemenkrans', theme: 'lente', ratio: 1, quiet: 2.4, box: [0.22, 0.22, 0.56], medium: 'sticker', shape: (p, W) => circle(p, W / 2, W / 2, W / 2),
      decor: (ctx, W, H, C, lw) => {
        const c = W / 2, R = W * 0.462;
        logoRing(ctx, c, c, R, C, lw, false);
        const at = (deg, r = R) => [c + r * Math.sin((deg * Math.PI) / 180), c - r * Math.cos((deg * Math.PI) / 180)];
        [-1, 1].forEach((side) => {
          [62, 84, 106, 128].forEach((deg) => {
            const [x, y] = at(side * deg), rot = (side * deg * Math.PI) / 180;
            fillPath(ctx, (p) => leafShape(p, x, y, W * 0.05, rot), C.pupil);
          });
          [52, 73, 95, 117, 138].forEach((deg, i) => {
            const [x, y] = at(side * deg), s = W * (i % 2 ? 0.05 : 0.064);
            fillPath(ctx, (p) => flower(p, x, y, s), i % 2 ? C.bg : C.accent);
            if (i % 2) { const q = NP(); flower(q, x, y, s); ctx.strokeStyle = C.accent; ctx.lineWidth = lw * 0.8; ctx.stroke(q); }
            fillPath(ctx, (p) => circle(p, x, y, s * 0.16), '#e3b448');
          });
        });
      },
      text: { mode: 'arc', cy: 0.5, r: 0.392 },
    },
    zon: {
      name: 'Zon & zee', theme: 'zomer', ratio: 1.36, quiet: 1.5, box: [0.13, 0.25, 0.74], medium: 'kaartje', shape: cardShape,
      decor: (ctx, W, H, C, lw) => {
        innerLine(ctx, W, H, C, lw);
        const sx = W * 0.115, sy = W * 0.11;
        fillPath(ctx, (p) => circle(p, sx, sy, W * 0.036), C.accent);
        ctx.save(); ctx.strokeStyle = C.accent; ctx.lineWidth = lw * 1.6; ctx.lineCap = 'round'; ctx.beginPath();
        for (let k = 0; k < 12; k++) { const a = (k * TAU) / 12; ctx.moveTo(sx + W * 0.052 * Math.cos(a), sy + W * 0.052 * Math.sin(a)); ctx.lineTo(sx + W * 0.07 * Math.cos(a), sy + W * 0.07 * Math.sin(a)); }
        ctx.stroke();
        ctx.strokeStyle = C.ink; ctx.globalAlpha = 0.55; ctx.lineWidth = lw * 1.1; ctx.beginPath();
        [[0.86, 0.09, 0.022], [0.9, 0.14, 0.016]].forEach(([x, y, s]) => {
          ctx.moveTo(W * x - W * s, W * y); ctx.quadraticCurveTo(W * x - W * s / 2, W * y - W * s * 0.6, W * x, W * y);
          ctx.quadraticCurveTo(W * x + W * s / 2, W * y - W * s * 0.6, W * x + W * s, W * y);
        });
        ctx.stroke(); ctx.restore();
        wave(ctx, W * 0.08, W * 0.92, H - W * 0.1, W * 0.008, W * 0.07, C.pupil, lw * 1.4);
        wave(ctx, W * 0.12, W * 0.88, H - W * 0.07, W * 0.008, W * 0.07, C.dot2, lw * 1.4);
      },
      text: { mode: 'card', title: 0.2, titleMax: 0.56 },
    },
    blad: {
      name: 'Herfstblad', theme: 'herfst', ratio: 1.32, quiet: 1.5, box: [0.13, 0.25, 0.74], medium: 'kaartje', shape: cardShape,
      decor: (ctx, W, H, C, lw) => {
        innerLine(ctx, W, H, C, lw);
        [[0.1, 0.095, 0.08, 0.7, C.accent], [0.1, 0.2, 0.05, -0.5, C.pupil], [0.9, 0.11, 0.07, 2.3, C.dot2],
          [0.11, H / W - 0.1, 0.07, -0.9, C.dot2], [0.87, H / W - 0.11, 0.09, 0.9, C.accent], [0.78, H / W - 0.065, 0.05, 2.1, C.pupil]]
          .forEach(([x, y, L, r, col]) => autumnLeaf(ctx, W * x, W * y, W * L, r, col, C));
      },
      text: { mode: 'card', title: 0.195, titleMax: 0.56, end: 'leaf' },
    },
    sneeuwbol: {
      name: 'Sneeuwbol', theme: 'winter', ratio: 1.2, quiet: 2.4, box: [0.22, 0.19, 0.56], medium: 'sticker',
      shape: (p, W) => { globeBase(p, W); circle(p, W * 0.5, W * 0.47, W * 0.45); },
      decor: (ctx, W, H, C, lw) => {
        fillPath(ctx, (p) => globeBase(p, W), C.eye);
        fillPath(ctx, (p) => circle(p, W * 0.5, W * 0.47, W * 0.45), C.bg);
        ctx.save();
        ctx.beginPath(); ctx.arc(W * 0.5, W * 0.47, W * 0.45, 0, TAU); ctx.clip();
        fillPath(ctx, (p) => { p.moveTo(0, W * 0.86); p.quadraticCurveTo(W * 0.3, W * 0.77, W * 0.55, W * 0.83); p.quadraticCurveTo(W * 0.8, W * 0.88, W, W * 0.8); p.lineTo(W, W); p.lineTo(0, W); p.closePath(); }, C.accent, 0.35);
        ctx.restore();
        ctx.save(); ctx.strokeStyle = C.accent; ctx.lineWidth = lw * 1.4;
        ctx.beginPath(); ctx.arc(W * 0.5, W * 0.47, W * 0.45 - lw, 0, TAU); ctx.stroke();
        ctx.strokeStyle = '#ffffff'; ctx.globalAlpha = 0.8; ctx.lineWidth = W * 0.012; ctx.lineCap = 'round';
        ctx.beginPath(); ctx.arc(W * 0.5, W * 0.47, W * 0.4, Math.PI * 1.08, Math.PI * 1.32); ctx.stroke();
        ctx.restore();
        [[0.12, 0.44, 0.022], [0.17, 0.66, 0.016], [0.88, 0.4, 0.02], [0.84, 0.64, 0.015], [0.36, 0.1, 0.016], [0.62, 0.08, 0.02], [0.5, 0.13, 0.012]]
          .forEach(([x, y, r]) => flake(ctx, W * x, W * y, W * r, C.accent, lw * 0.9));
        [[0.25, 0.27], [0.76, 0.26], [0.2, 0.8], [0.8, 0.77], [0.45, 0.06]].forEach(([x, y]) => fillPath(ctx, (p) => circle(p, W * x, W * y, W * 0.006), C.accent));
      },
      text: { mode: 'base', l1: 1.0, l2: 1.09, maxW: 0.62 },
    },
    mijter: {
      name: 'Mijter', theme: 'sinterklaas', ratio: 1.62, quiet: 1.5, box: [0.15, 0.56, 0.7], medium: 'kaartje', shape: mitrePath,
      decor: (ctx, W, H, C, lw) => {
        fillPath(ctx, (p) => mitrePath(p, W, H), C.eye);
        ctx.save(); ctx.translate(W * 0.035, W * 0.045); ctx.scale(0.93, (H - W * 0.08) / H);
        const edge = NP(); mitrePath(edge, W, H);
        ctx.strokeStyle = C.accent; ctx.lineWidth = lw * 2; ctx.stroke(edge); ctx.restore();
        fillPath(ctx, (p) => { p.rect(W * 0.475, W * 0.11, W * 0.05, W * 0.22); p.rect(W * 0.41, W * 0.175, W * 0.18, W * 0.05); }, C.accent);
        fillPath(ctx, (p) => rr(p, W * 0.07, W * 0.42, W * 0.86, H - W * 0.5, W * 0.03), C.bg);
        const q = NP(); rr(q, W * 0.095, W * 0.445, W * 0.81, H - W * 0.55, W * 0.02);
        ctx.strokeStyle = C.accent; ctx.lineWidth = lw; ctx.stroke(q);
      },
      text: { mode: 'card', title: 0.525, titleMax: 0.68 },
    },
    kerstbal: {
      name: 'Kerstbal', theme: 'kerst', ratio: 1.14, quiet: 2.4, box: [0.22, 0.35, 0.56], medium: 'sticker',
      rule: 'evenodd',
      shape: (p, W) => { circle(p, W * 0.5, W * 0.042, W * 0.036); circle(p, W * 0.5, W * 0.042, W * 0.02); rr(p, W * 0.4, W * 0.08, W * 0.2, W * 0.06, W * 0.012); circle(p, W * 0.5, W * 0.63, W * 0.49); },
      decor: (ctx, W, H, C, lw) => {
        fillPath(ctx, (p) => { circle(p, W * 0.5, W * 0.042, W * 0.036); circle(p, W * 0.5, W * 0.042, W * 0.02); }, C.accent, 1, 'evenodd');
        fillPath(ctx, (p) => rr(p, W * 0.4, W * 0.08, W * 0.2, W * 0.06, W * 0.012), C.accent);
        ctx.save(); ctx.strokeStyle = C.ink; ctx.globalAlpha = 0.25; ctx.lineWidth = lw; ctx.beginPath();
        [0.45, 0.5, 0.55].forEach((x) => { ctx.moveTo(W * x, W * 0.09); ctx.lineTo(W * x, W * 0.13); });
        ctx.stroke(); ctx.restore();
        const c = [W * 0.5, W * 0.63], R = W * 0.455;
        logoRing(ctx, c[0], c[1], R, C, lw, false);
        const at = (deg) => [c[0] + R * Math.sin((deg * Math.PI) / 180), c[1] - R * Math.cos((deg * Math.PI) / 180)];
        [-1, 1].forEach((side) => {
          [58, 90, 122].forEach((deg, i) => { const [x, y] = at(side * deg); sparkle(ctx, x, y, W * (i === 1 ? 0.03 : 0.022), C.accent); });
          [74, 106].forEach((deg) => { const [x, y] = at(side * deg); fillPath(ctx, (p) => circle(p, x, y, W * 0.011), C.pupil); });
        });
      },
      text: { mode: 'arc', cy: 0.63, r: 0.392 },
    },
    spook: {
      name: 'Spookje', theme: 'halloween', ratio: 1.4, quiet: 1.5, box: [0.15, 0.34, 0.7], medium: 'kaartje', shape: ghostPath,
      decor: (ctx, W, H, C, lw) => {
        const g = NP(); ghostPath(g, W, H);
        ctx.save(); ctx.clip(g);
        ctx.strokeStyle = C.eye; ctx.lineWidth = lw * 3; ctx.stroke(g);
        ctx.restore();
        fillPath(ctx, (p) => { ellipse(p, W * 0.4, W * 0.2, W * 0.03, W * 0.045); ellipse(p, W * 0.6, W * 0.2, W * 0.03, W * 0.045); ellipse(p, W * 0.5, W * 0.285, W * 0.026, W * 0.034); }, C.eye);
        fillPath(ctx, (p) => { circle(p, W * 0.33, W * 0.27, W * 0.022); circle(p, W * 0.67, W * 0.27, W * 0.022); }, C.accent, 0.45);
      },
      text: { mode: 'card', title: null },
    },
  };

  function shapePath(frameKey, W, pdf = false) {
    NP = pdf ? () => new PDFKit.PDFPath() : () => new Path2D();
    const F = FRAMES[frameKey] || FRAMES.geen;
    const H = Math.round(W * F.ratio);
    const p = NP();
    F.shape(p, W, H);
    return { path: p, H };
  }

  /**
   * opts: { qr, text, style, frame, colors:{bg,dot,dot2,eye,pupil,accent,ink}, gradient, logo (image|null),
   *         logoSize (fraction of code width), logoRing, texts:{title,line1,line2}, width }
   */
  function draw(canvas, opts) {
    const F = FRAMES[opts.frame] || FRAMES.geen;
    const W = Math.round(opts.width);
    const H = Math.round(W * F.ratio);
    canvas.width = W; canvas.height = H;
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, W, H);
    return paint(ctx, W, H, opts, !!canvas.isPdf, 0);
  }

  /** Draw a code (with its frame) into an existing context at the current transform.
      pxPerUnit = 0 means canvas pixels; otherwise free units (for example mm) at that many device pixels per unit. */
  function drawInto(ctx, size, opts, isPdf = false, pxPerUnit = 1) {
    const F = FRAMES[opts.frame] || FRAMES.geen;
    return paint(ctx, size, size * F.ratio, opts, isPdf, pxPerUnit);
  }

  function paint(ctx, W, H, opts, isPdf, pxPerUnit) {
    const st = STYLES[opts.style] || STYLES.klassiek;
    const F = FRAMES[opts.frame] || FRAMES.geen;
    NP = isPdf ? () => new PDFKit.PDFPath() : () => new Path2D();
    const C = opts.colors;
    const pixel = !pxPerUnit;
    const snap = pixel ? Math.round : (v) => v;

    const qr = opts.qr || QREncoder.encode(opts.text || ' ', 'H');
    const n = qr.size;
    const T = opts.texts || {};
    const lw = pixel ? Math.max(1, W * 0.004) : W * 0.004;

    const shape = NP();
    F.shape(shape, W, H);
    if (!opts.noBg) {
      ctx.fillStyle = C.bg;
      ctx.fill(shape, F.rule || 'nonzero');
    }
    if (F.decor) F.decor(ctx, W, H, C, lw);

    const box = { x: F.box[0] * W, y: F.box[1] * W, s: F.box[2] * W };
    const quiet = opts.quiet != null ? opts.quiet : F.quiet;
    let m = box.s / (n + 2 * quiet);
    if (pixel && m >= 6) m = Math.floor(m);
    const ox = snap(box.x + (box.s - n * m) / 2);
    const oy = snap(box.y + (box.s - n * m) / 2);

    // logo zone
    const logoR = opts.logo ? (opts.logoSize || 0.26) * n * m * 0.5 : 0;
    const ccx = ox + (n * m) / 2, ccy = oy + (n * m) / 2;
    const clearR = logoR > 0 ? logoR + m * 0.55 : 0;
    const cleared = (x, y) => {
      if (!clearR) return false;
      return Math.hypot(ox + (x + 0.5) * m - ccx, oy + (y + 0.5) * m - ccy) < clearR;
    };
    const alignCells = new Set();
    (qr.aligns || []).forEach(([ax, ay]) => {
      for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) alignCells.add((ay + dy) * n + ax + dx);
    });
    const isData = (x, y) => x >= 0 && y >= 0 && x < n && y < n && qr.kind[y][x] !== 1 && !alignCells.has(y * n + x) && !cleared(x, y);
    const dark = (x, y) => isData(x, y) && qr.modules[y][x];

    // data modules
    const colorsMulti = (Array.isArray(st.multi) ? st.multi : ['dot', 'dot2', 'eye']).map((k) => C[k]);
    const paths = st.multi ? colorsMulti.map(() => NP()) : [NP()];
    const cells = [];
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      if (!dark(x, y)) continue;
      const cx = ox + (x + 0.5) * m, cy = oy + (y + 0.5) * m;
      const nb = st.connect ? { r: dark(x + 1, y), b: dark(x, y + 1), l: dark(x - 1, y), t: dark(x, y - 1) } : {};
      const pi = st.multi ? Math.floor(hash(x, y, 7) * 3) : 0;
      st.mod(paths[pi], cx, cy, m, nb, hash(x, y));
      cells.push({ cx, cy, nb });
    }

    // decorative filler around the code (round pattern frame)
    if (F.filler) {
      const fp = NP();
      const fcx = W / 2, fcy = F.filler.cy * W, R = F.filler.r * W;
      const g0 = Math.floor(-Math.max(ox, oy) / m) - 1, g1 = Math.ceil(Math.max(W, H) / m) + 1;
      for (let gy = g0; gy < g1; gy++) for (let gx = g0; gx < g1; gx++) {
        if (gx >= -2 && gy >= -2 && gx < n + 2 && gy < n + 2) continue;
        const cx = ox + (gx + 0.5) * m, cy = oy + (gy + 0.5) * m;
        if (Math.hypot(cx - fcx, cy - fcy) + m * 0.6 > R) continue;
        if (hash(gx + 500, gy + 500, 3) < 0.5) continue;
        st.mod(fp, cx, cy, m, {}, hash(gx, gy));
      }
      ctx.save(); ctx.globalAlpha = 0.34; ctx.fillStyle = C.dot; ctx.fill(fp); ctx.restore();
    }

    let fill = C.dot;
    if (opts.gradient && !st.multi) {
      const g = ctx.createLinearGradient(ox, oy, ox + n * m, oy + n * m);
      g.addColorStop(0, C.dot); g.addColorStop(1, C.dot2);
      fill = g;
    }
    paths.forEach((p, i) => { ctx.fillStyle = st.multi ? colorsMulti[i] : fill; ctx.fill(p); });

    // finder eyes and alignment patterns
    const outer = NP(), inner = NP();
    st.eye(outer, inner, ox, oy, m, 7, 0);
    st.eye(outer, inner, ox + (n - 7) * m, oy, m, 7, 1);
    st.eye(outer, inner, ox, oy + (n - 7) * m, m, 7, 2);
    const aOuter = NP(), aInner = NP();
    (qr.aligns || []).forEach(([ax, ay]) => {
      if (cleared(ax, ay)) return;
      st.eye(aOuter, aInner, ox + (ax - 2) * m, oy + (ay - 2) * m, m, 5, 3);
    });
    ctx.fillStyle = C.eye; ctx.fill(outer, 'evenodd'); ctx.fill(aOuter, 'evenodd');
    ctx.fillStyle = C.pupil; ctx.fill(inner); ctx.fill(aInner);
    if (st.mark) {
      // themed symbol lightly printed on the eye centres; kept faint so the eyes stay dark for scanners
      const mk = NP();
      [[ox, oy], [ox + (n - 7) * m, oy], [ox, oy + (n - 7) * m]].forEach(([ex, ey]) => st.mark(mk, ex + 3.5 * m, ey + 3.5 * m, m));
      ctx.save(); ctx.globalAlpha = st.markAlpha || 0.2; ctx.fillStyle = C.bg; ctx.fill(mk); ctx.restore();
    }

    // textures (subtle, low contrast so scanning is unaffected)
    if (st.texture === 'stitch') {
      ctx.save();
      ctx.strokeStyle = C.bg; ctx.globalAlpha = 0.3; ctx.lineWidth = m * 0.07; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      ctx.beginPath();
      cells.forEach(({ cx, cy, nb }) => {
        const s = m * 0.19;
        if (nb.t || nb.b || !(nb.l || nb.r)) { ctx.moveTo(cx - s, cy - s * 0.6); ctx.lineTo(cx, cy + s * 0.4); ctx.lineTo(cx + s, cy - s * 0.6); }
        else { ctx.moveTo(cx - s * 0.6, cy - s); ctx.lineTo(cx + s * 0.4, cy); ctx.lineTo(cx - s * 0.6, cy + s); }
      });
      ctx.stroke(); ctx.restore();
    } else if (st.texture === 'knit') {
      ctx.save();
      ctx.strokeStyle = C.bg; ctx.globalAlpha = 0.26; ctx.lineWidth = m * 0.05; ctx.lineCap = 'round';
      ctx.beginPath();
      cells.forEach(({ cx, cy }) => {
        ctx.moveTo(cx - 0.33 * m, cy - 0.36 * m); ctx.lineTo(cx - 0.06 * m, cy + 0.26 * m);
        ctx.moveTo(cx + 0.33 * m, cy - 0.36 * m); ctx.lineTo(cx + 0.06 * m, cy + 0.26 * m);
      });
      const eyeKnit = (ex, ey) => {
        for (let yy = 0; yy < 7; yy++) for (let xx = 0; xx < 7; xx++) {
          if (Math.max(Math.abs(xx - 3), Math.abs(yy - 3)) === 2) continue;
          const cx = ex + (xx + 0.5) * m, cy = ey + (yy + 0.5) * m;
          ctx.moveTo(cx - 0.3 * m, cy - 0.3 * m); ctx.lineTo(cx, cy + 0.25 * m); ctx.lineTo(cx + 0.3 * m, cy - 0.3 * m);
        }
      };
      eyeKnit(ox, oy); eyeKnit(ox + (n - 7) * m, oy); eyeKnit(ox, oy + (n - 7) * m);
      ctx.stroke(); ctx.restore();
    }

    // logo
    if (opts.logo && logoR > 0) {
      ctx.save();
      ctx.beginPath(); ctx.arc(ccx, ccy, logoR, 0, TAU); ctx.closePath();
      ctx.fillStyle = C.bg; ctx.fill();
      ctx.clip();
      // PDF: the original image, placed as vector; canvas: a Lanczos-resampled copy at the exact pixel size
      const src = isPdf ? opts.logo : hqImage(opts.logo, Math.round(2 * logoR * (pixel ? 1 : pxPerUnit)));
      ctx.drawImage(src, ccx - logoR, ccy - logoR, 2 * logoR, 2 * logoR);
      ctx.restore();
      if (opts.logoRing) {
        ctx.save(); ctx.strokeStyle = C.eye; ctx.lineWidth = Math.max(1, m * 0.16);
        ctx.beginPath(); ctx.arc(ccx, ccy, logoR + m * 0.08, 0, TAU); ctx.stroke(); ctx.restore();
      }
    }

    // texts
    const tx = F.text;
    ctx.fillStyle = C.ink; ctx.textBaseline = 'alphabetic';
    if (tx && tx.mode === 'card') {
      const below = box.y + box.s;
      if (tx.title && T.title) {
        const y = tx.title * W;
        const s = fitFont(ctx, T.title, SCRIPT, 400, W * 0.125, W * (tx.titleMax || 0.74));
        ctx.textAlign = 'center';
        ctx.fillText(T.title, W / 2, y);
        ctx.strokeStyle = C.ink; ctx.lineWidth = s * 0.018; ctx.strokeText(T.title, W / 2, y);
      }
      ornament(ctx, W / 2, below + W * 0.045, W * 0.2, C.accent, lw);
      if (T.line1) {
        const t1 = T.line1.toUpperCase();
        const s = fitFont(ctx, t1, SANS, 600, W * 0.048, W * 0.76, 0.28);
        ctx.fillStyle = C.ink;
        spacedText(ctx, t1, W / 2, below + W * 0.125, s * 0.28);
      }
      if (T.line2) {
        const s = fitFont(ctx, T.line2, SANS, 500, W * 0.044, W * 0.76, 0.08);
        ctx.fillStyle = C.ink; ctx.globalAlpha = 0.85;
        spacedText(ctx, T.line2, W / 2, below + W * 0.195, s * 0.08);
        ctx.globalAlpha = 1;
      }
      endMark(ctx, tx.end, W / 2, H - W * 0.075, W, C);
    } else if (tx && tx.mode === 'arc') {
      ctx.fillStyle = C.ink;
      const r = W * tx.r, cy = W * tx.cy;
      if (T.line1) {
        const size = W * 0.044;
        ctx.font = `600 ${size}px ${SANS}`;
        arcText(ctx, T.line1.toUpperCase(), W / 2, cy, r, true, size, size * 0.3, 1.25);
      }
      if (T.line2) {
        const size = W * 0.04;
        ctx.font = `600 ${size}px ${SANS}`;
        arcText(ctx, T.line2, W / 2, cy, r, false, size, size * 0.18, 1.25);
      }
    } else if (tx && tx.mode === 'base') {
      ctx.fillStyle = C.bg;
      if (T.line1) {
        const t1 = T.line1.toUpperCase();
        const s = fitFont(ctx, t1, SANS, 600, W * 0.046, W * tx.maxW, 0.24);
        spacedText(ctx, t1, W / 2, W * tx.l1, s * 0.24);
      }
      if (T.line2) {
        const s = fitFont(ctx, T.line2, SANS, 500, W * 0.042, W * tx.maxW, 0.06);
        ctx.globalAlpha = 0.88;
        spacedText(ctx, T.line2, W / 2, W * tx.l2, s * 0.06);
        ctx.globalAlpha = 1;
      }
    }
    if (F.after) F.after(ctx, W, H, C, lw);
    return { version: qr.version, modules: n, moduleSize: m };
  }

  return { draw, drawInto, STYLES, FRAMES, shapePath, heart, hqImage };
})();
