const PDFKit = (() => {
  const TAU = Math.PI * 2;
  const enc = new TextEncoder();
  const f = (v) => {
    if (!Number.isFinite(v)) v = 0;
    const r = Math.round(v * 10000) / 10000;
    return String(Object.is(r, -0) ? 0 : r);
  };
  const mul = (a, b) => [
    a[0] * b[0] + a[2] * b[1], a[1] * b[0] + a[3] * b[1],
    a[0] * b[2] + a[2] * b[3], a[1] * b[2] + a[3] * b[3],
    a[0] * b[4] + a[2] * b[5] + a[4], a[1] * b[4] + a[3] * b[5] + a[5],
  ];
  const apply = (m, x, y) => [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];
  const mat = (m) => m.map(f).join(' ');
  const scaleOf = (m) => Math.sqrt(Math.abs(m[0] * m[3] - m[1] * m[2]));

  function rgb(style) {
    let s = String(style || '#000').trim();
    let m = s.match(/^#([0-9a-f]{3})$/i);
    if (m) s = '#' + m[1].split('').map((c) => c + c).join('');
    m = s.match(/^#([0-9a-f]{6})/i);
    if (m) { const n = parseInt(m[1], 16); return [(n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255]; }
    m = s.match(/rgba?\(([^)]+)\)/i);
    if (m) { const p = m[1].split(/[ ,/]+/).map(parseFloat); return [p[0] / 255, p[1] / 255, p[2] / 255]; }
    return [0, 0, 0];
  }

  // ---------- path recorder (same API as Path2D) ----------
  class PDFPath {
    constructor(T) { this.segs = []; this.T = T || null; this.u = null; this.us = null; }
    _push(op, pts) {
      const out = [op];
      for (let i = 0; i < pts.length; i += 2) {
        if (this.T) out.push(...this.T(pts[i], pts[i + 1])); else out.push(pts[i], pts[i + 1]);
      }
      this.segs.push(out);
    }
    moveTo(x, y) { this._push('m', [x, y]); this.u = [x, y]; this.us = [x, y]; }
    lineTo(x, y) { if (!this.u) { this.moveTo(x, y); return; } this._push('l', [x, y]); this.u = [x, y]; }
    bezierCurveTo(a, b, c, d, x, y) { if (!this.u) this.moveTo(a, b); this._push('c', [a, b, c, d, x, y]); this.u = [x, y]; }
    quadraticCurveTo(qx, qy, x, y) {
      if (!this.u) this.moveTo(qx, qy);
      const [x0, y0] = this.u;
      this.bezierCurveTo(x0 + (2 / 3) * (qx - x0), y0 + (2 / 3) * (qy - y0), x + (2 / 3) * (qx - x), y + (2 / 3) * (qy - y), x, y);
    }
    closePath() { if (!this.u) return; this.segs.push(['h']); this.u = this.us ? [...this.us] : null; }
    rect(x, y, w, h) { this.moveTo(x, y); this.lineTo(x + w, y); this.lineTo(x + w, y + h); this.lineTo(x, y + h); this.closePath(); }
    arc(cx, cy, r, a0, a1, ccw) { this._arc(cx, cy, r, r, 0, a0, a1, ccw); }
    ellipse(cx, cy, rx, ry, rot, a0, a1, ccw) { this._arc(cx, cy, rx, ry, rot, a0, a1, ccw); }
    _arc(cx, cy, rx, ry, rot, a0, a1, ccw) {
      let sweep;
      if (!ccw) { sweep = a1 - a0; if (sweep >= TAU) sweep = TAU; else { sweep %= TAU; if (sweep < 0) sweep += TAU; } }
      else { sweep = a0 - a1; if (sweep >= TAU) sweep = TAU; else { sweep %= TAU; if (sweep < 0) sweep += TAU; } sweep = -sweep; }
      const cr = Math.cos(rot), sr = Math.sin(rot);
      const P = (t) => { const x = rx * Math.cos(t), y = ry * Math.sin(t); return [cx + x * cr - y * sr, cy + x * sr + y * cr]; };
      const D = (t) => { const x = -rx * Math.sin(t), y = ry * Math.cos(t); return [x * cr - y * sr, x * sr + y * cr]; };
      const p0 = P(a0);
      if (this.u) this.lineTo(p0[0], p0[1]); else this.moveTo(p0[0], p0[1]);
      if (Math.abs(sweep) < 1e-12) return;
      const n = Math.max(1, Math.ceil(Math.abs(sweep) / (Math.PI / 2) - 1e-9));
      const dt = sweep / n, k = (4 / 3) * Math.tan(dt / 4);
      for (let i = 0; i < n; i++) {
        const t0 = a0 + i * dt, t1 = t0 + dt, q0 = P(t0), q1 = P(t1), d0 = D(t0), d1 = D(t1);
        this.bezierCurveTo(q0[0] + k * d0[0], q0[1] + k * d0[1], q1[0] - k * d1[0], q1[1] - k * d1[1], q1[0], q1[1]);
      }
    }
    arcTo(x1, y1, x2, y2, r) {
      if (!this.u) this.moveTo(x1, y1);
      const [x0, y0] = this.u;
      const v1x = x0 - x1, v1y = y0 - y1, v2x = x2 - x1, v2y = y2 - y1;
      const l1 = Math.hypot(v1x, v1y), l2 = Math.hypot(v2x, v2y);
      const cross = v1x * v2y - v1y * v2x;
      if (r <= 1e-9 || l1 < 1e-9 || l2 < 1e-9 || Math.abs(cross) < 1e-9 * l1 * l2) { this.lineTo(x1, y1); return; }
      const u1x = v1x / l1, u1y = v1y / l1, u2x = v2x / l2, u2y = v2y / l2;
      const theta = Math.acos(Math.max(-1, Math.min(1, u1x * u2x + u1y * u2y)));
      const d = r / Math.tan(theta / 2);
      const t1x = x1 + u1x * d, t1y = y1 + u1y * d, t2x = x1 + u2x * d, t2y = y1 + u2y * d;
      let bx = u1x + u2x, by = u1y + u2y;
      const bl = Math.hypot(bx, by); bx /= bl; by /= bl;
      const h = r / Math.sin(theta / 2), ccx = x1 + bx * h, ccy = y1 + by * h;
      this.lineTo(t1x, t1y);
      this._arc(ccx, ccy, r, r, 0, Math.atan2(t1y - ccy, t1x - ccx), Math.atan2(t2y - ccy, t2x - ccx), cross > 0);
    }
    emit(m) {
      const P = m ? (x, y) => apply(m, x, y) : (x, y) => [x, y];
      const out = [];
      for (const s of this.segs) {
        if (s[0] === 'h') { out.push('h'); continue; }
        const pts = [];
        for (let i = 1; i < s.length; i += 2) pts.push(...P(s[i], s[i + 1]));
        out.push(pts.map(f).join(' ') + ' ' + s[0]);
      }
      return out.join('\n');
    }
  }

  // ---------- Canvas 2D compatible context ----------
  const CAP = { butt: 0, round: 1, square: 2 };
  const JOIN = { miter: 0, round: 1, bevel: 2 };
  const PROPS = ['fillStyle', 'strokeStyle', 'lineWidth', 'lineCap', 'lineJoin', 'globalAlpha', 'font', 'textAlign', 'textBaseline', 'globalCompositeOperation', 'imageSmoothingEnabled', 'imageSmoothingQuality'];

  class Ctx {
    constructor(surface) {
      this.s = surface;
      this.out = [];
      this.stack = [];
      this.st = { m: [1, 0, 0, 1, 0, 0], fillStyle: '#000000', strokeStyle: '#000000', lineWidth: 1, lineCap: 'butt', lineJoin: 'miter', globalAlpha: 1,
        font: '10px sans-serif', textAlign: 'start', textBaseline: 'alphabetic', globalCompositeOperation: 'source-over', imageSmoothingEnabled: true, imageSmoothingQuality: 'low' };
      this.path = this._newPath();
      this._mc = document.createElement('canvas').getContext('2d');
    }
    _newPath() { return new PDFPath((x, y) => apply(this.st.m, x, y)); }
    save() { this.stack.push({ ...this.st, m: [...this.st.m] }); this.out.push('q'); }
    restore() { if (!this.stack.length) return; this.st = this.stack.pop(); this.out.push('Q'); }
    translate(x, y) { this.st.m = mul(this.st.m, [1, 0, 0, 1, x, y]); }
    scale(x, y) { this.st.m = mul(this.st.m, [x, 0, 0, y, 0, 0]); }
    rotate(a) { const c = Math.cos(a), s = Math.sin(a); this.st.m = mul(this.st.m, [c, s, -s, c, 0, 0]); }
    transform(a, b, c, d, e, g) { this.st.m = mul(this.st.m, [a, b, c, d, e, g]); }
    setTransform(a, b, c, d, e, g) { this.st.m = typeof a === 'object' ? [a.a, a.b, a.c, a.d, a.e, a.f] : [a, b, c, d, e, g]; }
    resetTransform() { this.st.m = [1, 0, 0, 1, 0, 0]; }
    beginPath() { this.path = this._newPath(); }
    moveTo(...a) { this.path.moveTo(...a); }
    lineTo(...a) { this.path.lineTo(...a); }
    bezierCurveTo(...a) { this.path.bezierCurveTo(...a); }
    quadraticCurveTo(...a) { this.path.quadraticCurveTo(...a); }
    arc(...a) { this.path.arc(...a); }
    arcTo(...a) { this.path.arcTo(...a); }
    ellipse(...a) { this.path.ellipse(...a); }
    rect(...a) { this.path.rect(...a); }
    closePath() { this.path.closePath(); }
    clearRect() { /* the PDF page starts empty */ }
    fillRect(x, y, w, h) { const p = new PDFPath(); p.rect(x, y, w, h); this.fill(p); }
    strokeRect(x, y, w, h) { const p = new PDFPath(); p.rect(x, y, w, h); this.stroke(p); }
    createLinearGradient(x0, y0, x1, y1) {
      return { pdfGradient: true, x0, y0, x1, y1, stops: [], addColorStop(o, c) { this.stops.push([o, c]); } };
    }
    _alpha(o) { const a = this.st.globalAlpha; if (a < 0.999) o.push(`/${this.s.alpha(a)} gs`); }
    fill(a, b) {
      const path = a instanceof PDFPath ? a : this.path;
      const rule = (typeof a === 'string' ? a : b) === 'evenodd' ? 'f*' : 'f';
      const own = path === this.path, st = this.st, o = this.out;
      o.push('q');
      if (!own) o.push(`${mat(st.m)} cm`);
      this._alpha(o);
      const fs = st.fillStyle;
      if (fs && fs.pdfGradient) o.push(`/Pattern cs /${this.s.pattern(fs, st.m)} scn`);
      else o.push(rgb(fs).map(f).join(' ') + ' rg');
      o.push(path.emit(), rule, 'Q');
    }
    stroke(a) {
      const path = a instanceof PDFPath ? a : this.path;
      const own = path === this.path, st = this.st, o = this.out;
      o.push('q');
      if (!own) o.push(`${mat(st.m)} cm`);
      this._alpha(o);
      const lw = own ? st.lineWidth * scaleOf(st.m) : st.lineWidth;
      o.push(rgb(st.strokeStyle).map(f).join(' ') + ' RG', `${f(lw)} w ${CAP[st.lineCap] || 0} J ${JOIN[st.lineJoin] || 0} j 10 M`);
      o.push(path.emit(), 'S', 'Q');
    }
    clip(a, b) {
      const path = a instanceof PDFPath ? a : this.path;
      const rule = (typeof a === 'string' ? a : b) === 'evenodd' ? 'W*' : 'W';
      this.out.push(path === this.path ? path.emit() : path.emit(this.st.m), `${rule} n`);
    }
    drawImage(img, ...args) {
      let sx = 0, sy = 0, sw = img.naturalWidth || img.width, sh = img.naturalHeight || img.height, dx, dy, dw, dh;
      if (args.length === 2) { [dx, dy] = args; dw = sw; dh = sh; }
      else if (args.length === 4) [dx, dy, dw, dh] = args;
      else [sx, sy, sw, sh, dx, dy, dw, dh] = args;
      const name = this.s.image(img, sx, sy, sw, sh);
      if (!name) return;
      const o = this.out;
      o.push('q', `${mat(this.st.m)} cm`);
      this._alpha(o);
      o.push(`${f(dw)} 0 0 ${f(-dh)} ${f(dx)} ${f(dy + dh)} cm /${name} Do`, 'Q');
    }
    measureText(t) { this._mc.font = this.st.font; return this._mc.measureText(t); }
    fillText(t, x, y) { this._text(t, x, y, false); }
    strokeText(t, x, y) { this._text(t, x, y, true); }
    _text(t, x, y, stroke) {
      const st = this.st, mc = this._mc;
      mc.font = st.font; mc.textAlign = st.textAlign; mc.textBaseline = st.textBaseline;
      const mt = mc.measureText(t);
      const lw = stroke ? st.lineWidth : 0;
      const pad = 1 + lw;
      const left = (mt.actualBoundingBoxLeft || 0) + pad, right = (mt.actualBoundingBoxRight || mt.width) + pad;
      const asc = (mt.actualBoundingBoxAscent || 0) + pad, desc = (mt.actualBoundingBoxDescent || 0) + pad;
      const wU = left + right, hU = asc + desc;
      if (!(wU > 0 && hU > 0)) return;
      let px = this.s.pxPerUnit * scaleOf(st.m);
      px = Math.min(px, 4096 / wU, 4096 / hU);
      const color = stroke ? st.strokeStyle : st.fillStyle;
      const key = [t, st.font, st.textAlign, st.textBaseline, color, lw, px.toFixed(2), stroke].join('|');
      const cw = Math.max(1, Math.ceil(wU * px)), ch = Math.max(1, Math.ceil(hU * px));
      const name = this.s.textImage(key, cw, ch, color, (c) => {
        c.scale(px, px);
        c.font = st.font; c.textAlign = st.textAlign; c.textBaseline = st.textBaseline;
        if (stroke) { c.lineWidth = lw; c.lineJoin = 'round'; c.strokeStyle = '#000'; c.strokeText(t, left, asc); }
        else { c.fillStyle = '#000'; c.fillText(t, left, asc); }
      });
      const o = this.out;
      o.push('q', `${mat(st.m)} cm`);
      this._alpha(o);
      o.push(`${f(cw / px)} 0 0 ${f(-ch / px)} ${f(x - left)} ${f(y - asc + ch / px)} cm /${name} Do`, 'Q');
    }
  }
  PROPS.forEach((p) => Object.defineProperty(Ctx.prototype, p, {
    get() { return this.st[p]; },
    set(v) { if (p === 'lineWidth' || p === 'globalAlpha') { v = +v; if (!Number.isFinite(v)) return; } this.st[p] = v; },
  }));

  // ---------- drawing surface: behaves like a <canvas> for QRRender.draw ----------
  class Surface {
    constructor(doc, pxPerUnit) {
      this.doc = doc; this.isPdf = true; this.width = 300; this.height = 150; this.pxPerUnit = pxPerUnit;
      this.gs = new Map(); this.patterns = []; this.xobj = new Map(); this.ctx = null;
    }
    getContext() { return this.ctx || (this.ctx = new Ctx(this)); }
    alpha(a) {
      const k = a.toFixed(3);
      if (!this.gs.has(k)) this.gs.set(k, 'GS' + this.gs.size);
      return this.gs.get(k);
    }
    pattern(g, m) {
      const name = 'P' + this.patterns.length;
      this.patterns.push({ name, g, m: [...m] });
      return name;
    }
    _ref(obj) {
      for (const [n, o] of this.xobj) if (o === obj) return n;
      const n = 'Im' + this.xobj.size;
      this.xobj.set(n, obj);
      return n;
    }
    image(img, sx, sy, sw, sh) {
      const full = sx === 0 && sy === 0 && sw === (img.naturalWidth || img.width) && sh === (img.naturalHeight || img.height);
      let obj = full ? this.doc.images.get(img) : null;
      if (!obj) {
        // the same picture (or the same part of it) is embedded only once, however often it is placed
        let m = this.doc.rasterCache.get(img);
        if (!m) { m = new Map(); this.doc.rasterCache.set(img, m); }
        const key = [sx, sy, sw, sh].map((v) => Math.round(v)).join(',');
        obj = m.get(key);
        if (!obj) { obj = this.doc.rasterImage(img, sx, sy, sw, sh); m.set(key, obj); }
      }
      return obj ? this._ref(obj) : null;
    }
    textImage(key, w, h, color, paint) {
      let obj = this.doc.texts.get(key);
      if (!obj) {
        const c = document.createElement('canvas');
        c.width = w; c.height = h;
        const x = c.getContext('2d');
        paint(x);
        const data = x.getImageData(0, 0, w, h).data;
        const alpha = new Uint8Array(w * h);
        for (let i = 0; i < w * h; i++) alpha[i] = data[i * 4 + 3];
        const [r, g, b] = rgb(color).map((v) => Math.round(v * 255));
        obj = { kind: 'mask', w, h, alpha, color: [r, g, b] };
        this.doc.texts.set(key, obj);
      }
      return this._ref(obj);
    }
  }

  async function deflate(u8) {
    if (typeof CompressionStream === 'undefined') return null;
    try {
      const stream = new Blob([u8]).stream().pipeThrough(new CompressionStream('deflate'));
      return new Uint8Array(await new Response(stream).arrayBuffer());
    } catch { return null; }
  }

  class Doc {
    constructor() { this.images = new Map(); this.texts = new Map(); this.rasters = []; this.rasterCache = new Map(); }
    /** register the original JPEG bytes of an image so it is embedded without recompression */
    registerJpeg(img, bytes, w, h) { if (img && bytes && w && h) this.images.set(img, { kind: 'jpeg', bytes, w, h }); }
    rasterImage(img, sx, sy, sw, sh) {
      try {
        const c = document.createElement('canvas');
        c.width = Math.max(1, Math.round(sw)); c.height = Math.max(1, Math.round(sh));
        const x = c.getContext('2d');
        x.drawImage(img, sx, sy, sw, sh, 0, 0, c.width, c.height);
        const d = x.getImageData(0, 0, c.width, c.height).data;
        const n = c.width * c.height, rgbBytes = new Uint8Array(n * 3), alpha = new Uint8Array(n);
        let opaque = true;
        for (let i = 0; i < n; i++) {
          rgbBytes[i * 3] = d[i * 4]; rgbBytes[i * 3 + 1] = d[i * 4 + 1]; rgbBytes[i * 3 + 2] = d[i * 4 + 2];
          alpha[i] = d[i * 4 + 3]; if (alpha[i] < 255) opaque = false;
        }
        const obj = { kind: 'raw', w: c.width, h: c.height, rgb: rgbBytes, alpha: opaque ? null : alpha };
        this.rasters.push(obj);
        return obj;
      } catch { return null; }
    }
    surface(pxPerUnit) { return new Surface(this, pxPerUnit); }

    /**
     * page: { w, h } in points; forms: [{ name, surface, width, height }]; content: page content stream (string)
     */
    /** build(page, forms, content) for one page, or build([{ w, h, content }, ...], forms) for several pages.
        A form with flip: false keeps its y-down drawing units (place it with your own matrix). */
    async build(page, forms, content) {
      const pageList = Array.isArray(page) ? page : [{ w: page.w, h: page.h, content }];
      const chunks = [];
      let len = 0;
      const offsets = [];
      const add = (x) => { const b = typeof x === 'string' ? enc.encode(x) : x; chunks.push(b); len += b.length; };
      let next = 1;
      const reserve = () => next++;
      const pending = [];
      const obj = (num, dict, stream) => pending.push({ num, dict, stream });
      const streamObj = async (num, dict, bytes, compress = true) => {
        let data = bytes, filter = '';
        if (compress) { const z = await deflate(bytes); if (z && z.length < bytes.length) { data = z; filter = ' /Filter /FlateDecode'; } }
        obj(num, `<< ${dict}${filter} /Length ${data.length} >>`, data);
      };

      const catalog = reserve(), pages = reserve();
      const pageNums = pageList.map(() => [reserve(), reserve()]);
      const imageNums = new Map();
      const imageObj = async (im) => {
        if (imageNums.has(im)) return imageNums.get(im);
        const num = reserve();
        imageNums.set(im, num);
        if (im.kind === 'jpeg') {
          obj(num, `<< /Type /XObject /Subtype /Image /Width ${im.w} /Height ${im.h} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Interpolate true /Filter /DCTDecode /Length ${im.bytes.length} >>`, im.bytes);
        } else if (im.kind === 'mask') {
          const sm = reserve();
          await streamObj(sm, `/Type /XObject /Subtype /Image /Width ${im.w} /Height ${im.h} /ColorSpace /DeviceGray /BitsPerComponent 8 /Interpolate true`, im.alpha);
          const col = new Uint8Array(im.w * im.h * 3);
          for (let i = 0; i < col.length; i += 3) { col[i] = im.color[0]; col[i + 1] = im.color[1]; col[i + 2] = im.color[2]; }
          await streamObj(num, `/Type /XObject /Subtype /Image /Width ${im.w} /Height ${im.h} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Interpolate true /SMask ${sm} 0 R`, col);
        } else {
          let smask = '';
          if (im.alpha) {
            const sm = reserve();
            await streamObj(sm, `/Type /XObject /Subtype /Image /Width ${im.w} /Height ${im.h} /ColorSpace /DeviceGray /BitsPerComponent 8`, im.alpha);
            smask = ` /SMask ${sm} 0 R`;
          }
          await streamObj(num, `/Type /XObject /Subtype /Image /Width ${im.w} /Height ${im.h} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Interpolate true${smask}`, im.rgb);
        }
        return num;
      };

      const formRefs = [];
      for (const fm of forms) {
        const s = fm.surface, num = reserve();
        const xo = [];
        for (const [n, im] of s.xobj) xo.push(`/${n} ${await imageObj(im)} 0 R`);
        const gs = [...s.gs].map(([a, n]) => `/${n} << /Type /ExtGState /ca ${a} /CA ${a} >>`);
        const pats = [];
        for (const p of s.patterns) {
          const pn = reserve();
          const st = [...p.g.stops].sort((a, b) => a[0] - b[0]);
          const c0 = rgb(st[0] ? st[0][1] : '#000').map(f).join(' ');
          const c1 = rgb(st.length ? st[st.length - 1][1] : '#000').map(f).join(' ');
          obj(pn, `<< /Type /Pattern /PatternType 2 /Matrix [${mat(p.m)}] /Shading << /ShadingType 2 /ColorSpace /DeviceRGB /Coords [${[p.g.x0, p.g.y0, p.g.x1, p.g.y1].map(f).join(' ')}] /Function << /FunctionType 2 /Domain [0 1] /C0 [${c0}] /C1 [${c1}] /N 1 >> /Extend [true true] >> >>`);
          pats.push(`/${p.name} ${pn} 0 R`);
        }
        const res = `<< /ProcSet [/PDF /ImageC /ImageB] /XObject << ${xo.join(' ')} >> /ExtGState << ${gs.join(' ')} >> /Pattern << ${pats.join(' ')} >> >>`;
        const body = enc.encode(s.getContext().out.join('\n'));
        await streamObj(num, `/Type /XObject /Subtype /Form /FormType 1 /BBox [0 0 ${f(fm.width)} ${f(fm.height)}] /Matrix [${fm.flip === false ? '1 0 0 1 0 0' : `1 0 0 -1 0 ${f(fm.height)}`}] /Resources ${res}`, body);
        formRefs.push(`/${fm.name} ${num} 0 R`);
      }

      obj(catalog, `<< /Type /Catalog /Pages ${pages} 0 R >>`);
      obj(pages, `<< /Type /Pages /Kids [${pageNums.map(([p]) => `${p} 0 R`).join(' ')}] /Count ${pageList.length} >>`);
      for (let i = 0; i < pageList.length; i++) {
        const [pageObj, contentObj] = pageNums[i], pg = pageList[i];
        obj(pageObj, `<< /Type /Page /Parent ${pages} 0 R /MediaBox [0 0 ${f(pg.w)} ${f(pg.h)}] /Resources << /ProcSet [/PDF] /XObject << ${formRefs.join(' ')} >> >> /Contents ${contentObj} 0 R >>`);
        await streamObj(contentObj, '', enc.encode(pg.content));
      }

      add('%PDF-1.5\n');
      add(new Uint8Array([0x25, 0xe2, 0xe3, 0xcf, 0xd3, 0x0a]));
      pending.sort((a, b) => a.num - b.num);
      for (const p of pending) {
        offsets[p.num] = len;
        add(`${p.num} 0 obj\n${p.dict}\n`);
        if (p.stream) { add('stream\n'); add(p.stream); add('\nendstream\n'); }
        add('endobj\n');
      }
      const xref = len;
      let x = `xref\n0 ${next}\n0000000000 65535 f \n`;
      for (let i = 1; i < next; i++) x += String(offsets[i] || 0).padStart(10, '0') + ' 00000 n \n';
      add(x + `trailer\n<< /Size ${next} /Root ${catalog} 0 R >>\nstartxref\n${xref}\n%%EOF\n`);
      return new Blob(chunks, { type: 'application/pdf' });
    }
  }

  return { Doc, PDFPath, fmt: f, mul, apply, mat };
})();

/* QR-atelier renderer: draws a styled QR code with logo and frame onto a canvas. */
