/* Ontwerpstudio editor: cards in true proportions in mm, front and back side by side,
   drag, resize and rotate with snapping, and a properties panel. */
const Editor = (() => {
  const $ = (id) => document.getElementById(id);
  const PAD = 9; // mm of room around each card on screen
  const BRAND = ['#76614b', '#5c4838', '#a88a6e', '#b89c80', '#f8efe8', '#ffffff', '#1f1a17'];
  const TYPE_NAMES = { text: 'Tekst', image: 'Afbeelding', qr: 'QR-code', shape: 'Vorm' };
  const E = { designId: null, side: 'front', sel: null, zoom: 0, z: 4, variants: {}, guides: true, grid: false, drag: null, snap: [], info: {}, undo: [], redo: [] };

  const P = () => Studio.project;
  const D = () => P().designs.find((d) => d.id === E.designId) || P().designs[0];
  const list = (d, side) => (side === 'back' ? d.back : d.front);
  const sides = (d) => (d.duplex ? ['front', 'back'] : ['front']);
  const variantOf = (d) => (d.variants.some((v) => v.id === E.variants[d.id]) ? E.variants[d.id] : d.variants[0].id);
  const selEl = () => { const d = D(); return E.sel ? list(d, E.sel.side).find((e) => e.id === E.sel.id) || null : null; };
  const r1 = (v) => Math.round(v * 10) / 10;

  // ---------- undo ----------
  let lastKey = null, lastTime = 0;
  function begin(key) {
    const now = Date.now();
    if (key && key === lastKey && now - lastTime < 1500) { lastTime = now; return; }
    lastKey = key; lastTime = now;
    E.undo.push(JSON.stringify(D()));
    if (E.undo.length > 150) E.undo.shift();
    E.redo = [];
  }
  function swapIn(json) {
    const d = JSON.parse(json);
    const i = P().designs.findIndex((x) => x.id === d.id);
    if (i >= 0) P().designs[i] = d; else P().designs.push(d);
    E.designId = d.id;
    if (E.sel && !list(d, E.sel.side).some((e) => e.id === E.sel.id)) E.sel = null;
  }
  function undo() { if (!E.undo.length) return; E.redo.push(JSON.stringify(D())); swapIn(E.undo.pop()); lastKey = null; commit(true); }
  function redo() { if (!E.redo.length) return; E.undo.push(JSON.stringify(D())); swapIn(E.redo.pop()); lastKey = null; commit(true); }
  function commit(rebuildPanel) {
    Studio.changed('design');
    render();
    if (rebuildPanel) { panel(); left(); }
  }

  // ---------- geometry ----------
  function toLocal(el, x, y) {
    const a = (-(el.rot || 0) * Math.PI) / 180, cx = el.x + el.w / 2, cy = el.y + el.h / 2;
    const dx = x - cx, dy = y - cy;
    return [dx * Math.cos(a) - dy * Math.sin(a) + el.w / 2, dx * Math.sin(a) + dy * Math.cos(a) + el.h / 2];
  }
  function aabb(el) {
    const a = ((el.rot || 0) * Math.PI) / 180, c = Math.abs(Math.cos(a)), s = Math.abs(Math.sin(a));
    const hw = (el.w * c + el.h * s) / 2, hh = (el.w * s + el.h * c) / 2, cx = el.x + el.w / 2, cy = el.y + el.h / 2;
    return { l: cx - hw, r: cx + hw, t: cy - hh, b: cy + hh, cx, cy };
  }
  const HANDLES = { nw: [0, 0], n: [0.5, 0], ne: [1, 0], e: [1, 0.5], se: [1, 1], s: [0.5, 1], sw: [0, 1], w: [0, 0.5] };
  function handleAt(el, x, y) {
    const [u, v] = toLocal(el, x, y), t = 7 / E.z;
    if (Math.abs(u - el.w / 2) < t && Math.abs(v + 20 / E.z) < t) return 'rot';
    for (const [k, [fx, fy]] of Object.entries(HANDLES)) if (Math.abs(u - fx * el.w) < t && Math.abs(v - fy * el.h) < t) return k;
    return null;
  }
  function hit(d, side, x, y) {
    const els = list(d, side), tol = 3 / E.z;
    for (let i = els.length - 1; i >= 0; i--) {
      const el = els[i], [u, v] = toLocal(el, x, y);
      const ex = Math.max(0, (4 / E.z - el.w) / 2), ey = Math.max(0, (4 / E.z - el.h) / 2);
      if (u >= -tol - ex && u <= el.w + tol + ex && v >= -tol - ey && v <= el.h + tol + ey) return el;
    }
    return null;
  }

  // ---------- rendering ----------
  function fitZoom() {
    const st = $('stage'), d = D(), n = sides(d).length;
    const w = st.clientWidth - 48 - (n - 1) * 36, h = st.clientHeight - 64;
    return Math.max(1, Math.min(w / n / (d.w + 2 * PAD), h / (d.h + 2 * PAD), 14));
  }
  function render() {
    const d = D();
    if (!d) return;
    E.z = E.zoom || fitZoom();
    $('zoomVal').textContent = Math.round((E.z / (96 / 25.4)) * 100) + '%';
    $('wrapBack').hidden = !d.duplex;
    $('lblFront').textContent = d.duplex ? 'Voorkant' : 'Enkelzijdig';
    sides(d).forEach((side) => paintSide(side === 'front' ? $('cvFront') : $('cvBack'), d, side));
  }
  function paintSide(cv, d, side) {
    const z = E.z, dpr = window.devicePixelRatio || 1;
    const W = (d.w + 2 * PAD) * z, H = (d.h + 2 * PAD) * z;
    cv.style.width = W + 'px'; cv.style.height = H + 'px';
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    const ctx = cv.getContext('2d');
    ctx.setTransform(dpr * z, 0, 0, dpr * z, PAD * dpr * z, PAD * dpr * z);
    const bg = side === 'back' ? d.bgBack : d.bg;
    ctx.save();
    ctx.shadowColor = 'rgba(60, 45, 30, 0.28)'; ctx.shadowBlur = 14 * dpr; ctx.shadowOffsetY = 4 * dpr;
    StudioDraw.cardPath(ctx, d); ctx.fillStyle = bg; ctx.fill();
    ctx.restore();
    E.info[side] = StudioDraw.drawSide(ctx, d, side, variantOf(d), Studio.env({ pxPerMm: z * dpr, holeColor: getComputedStyle(document.body).getPropertyValue('--stage').trim() || '#e7ded4' }));
    const px = 1 / z;
    // safe margin
    if (E.guides && d.safe > 0) {
      ctx.save(); ctx.setLineDash([4 * px, 3 * px]); ctx.strokeStyle = 'rgba(47, 125, 225, 0.45)'; ctx.lineWidth = px;
      ctx.strokeRect(d.safe, d.safe, d.w - 2 * d.safe, d.h - 2 * d.safe); ctx.restore();
    }
    // warnings
    list(d, side).forEach((el) => {
      const inf = E.info[side][el.id] || {};
      if (inf.overflow || inf.small || inf.nolink) {
        StudioDraw.withBox(ctx, el, () => { ctx.save(); ctx.setLineDash([3 * px, 2 * px]); ctx.strokeStyle = '#d64545'; ctx.lineWidth = 1.2 * px; ctx.strokeRect(0, 0, el.w, el.h); ctx.restore(); });
      }
    });
    // snap guides
    if (E.drag && E.side === side && E.snap.length) {
      ctx.save(); ctx.strokeStyle = '#e0368c'; ctx.lineWidth = px;
      E.snap.forEach(([o, v]) => { ctx.beginPath(); if (o === 'x') { ctx.moveTo(v, -PAD); ctx.lineTo(v, d.h + PAD); } else { ctx.moveTo(-PAD, v); ctx.lineTo(d.w + PAD, v); } ctx.stroke(); });
      ctx.restore();
    }
    // selection
    const el = selEl();
    if (el && E.sel.side === side) {
      StudioDraw.withBox(ctx, el, () => {
        ctx.save();
        ctx.strokeStyle = el.lock ? '#9a8572' : '#2f7de1'; ctx.lineWidth = 1.3 * px; ctx.strokeRect(0, 0, el.w, el.h);
        if (!el.lock) {
          ctx.beginPath(); ctx.moveTo(el.w / 2, 0); ctx.lineTo(el.w / 2, -20 * px); ctx.stroke();
          ctx.fillStyle = '#fff';
          ctx.beginPath(); ctx.arc(el.w / 2, -20 * px, 5 * px, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
          Object.values(HANDLES).forEach(([fx, fy]) => { const s = 7 * px; ctx.fillRect(fx * el.w - s / 2, fy * el.h - s / 2, s, s); ctx.strokeRect(fx * el.w - s / 2, fy * el.h - s / 2, s, s); });
        }
        ctx.restore();
      });
    }
  }

  // ---------- pointer interaction ----------
  function mmAt(cv, e) {
    const r = cv.getBoundingClientRect();
    return [(e.clientX - r.left) / E.z - PAD, (e.clientY - r.top) / E.z - PAD];
  }
  function snapMove(d, side, el, nx, ny) {
    const lines = [], thr = 6 / E.z;
    const moved = Object.assign({}, el, { x: nx, y: ny }), box = aabb(moved);
    const xs = [0, d.w / 2, d.w], ys = [0, d.h / 2, d.h];
    if (d.safe > 0) { xs.push(d.safe, d.w - d.safe); ys.push(d.safe, d.h - d.safe); }
    list(d, side).forEach((o) => { if (o.id === el.id) return; const b = aabb(o); xs.push(b.l, b.cx, b.r); ys.push(b.t, b.cy, b.b); });
    const best = (vals, edges) => {
      let res = null;
      vals.forEach((t) => edges.forEach((e) => { const dd = t - e; if (Math.abs(dd) < thr && (!res || Math.abs(dd) < Math.abs(res.d))) res = { d: dd, t }; }));
      return res;
    };
    const bx = best(xs, [box.l, box.cx, box.r]), by = best(ys, [box.t, box.cy, box.b]);
    if (bx) { nx += bx.d; lines.push(['x', bx.t]); } else if (E.grid) nx = Math.round(nx * 2) / 2;
    if (by) { ny += by.d; lines.push(['y', by.t]); } else if (E.grid) ny = Math.round(ny * 2) / 2;
    return [nx, ny, lines];
  }
  function onDown(e, side) {
    if (e.button !== 0) return;
    const d = D(), cv = e.currentTarget, [x, y] = mmAt(cv, e);
    E.side = side;
    const cur = selEl();
    if (cur && E.sel.side === side && !cur.lock) {
      const h = handleAt(cur, x, y);
      if (h) { begin(); E.drag = { mode: h === 'rot' ? 'rot' : 'size', h, el: cur, orig: Object.assign({}, cur), sx: x, sy: y }; cv.setPointerCapture(e.pointerId); return; }
    }
    const el = hit(d, side, x, y);
    if (!el) { E.sel = null; render(); panel(); return; }
    const changedSel = !E.sel || E.sel.id !== el.id;
    E.sel = { id: el.id, side };
    if (!el.lock) { begin(); E.drag = { mode: 'move', el, orig: Object.assign({}, el), sx: x, sy: y, moved: false }; cv.setPointerCapture(e.pointerId); }
    render();
    if (changedSel) panel();
  }
  function onMove(e, side) {
    const cv = e.currentTarget, [x, y] = mmAt(cv, e), d = D();
    const g = E.drag;
    if (!g) {
      const cur = selEl();
      const h = cur && E.sel.side === side && !cur.lock ? handleAt(cur, x, y) : null;
      cv.style.cursor = h === 'rot' ? 'grab' : h ? (/^(n|s)$/.test(h) ? 'ns-resize' : /^(e|w)$/.test(h) ? 'ew-resize' : /^(nw|se)$/.test(h) ? 'nwse-resize' : 'nesw-resize') : hit(d, side, x, y) ? 'move' : 'default';
      return;
    }
    const el = g.el, o = g.orig;
    if (g.mode === 'move') {
      let nx = o.x + (x - g.sx), ny = o.y + (y - g.sy);
      if (e.shiftKey) { if (Math.abs(x - g.sx) > Math.abs(y - g.sy)) ny = o.y; else nx = o.x; }
      let lines = [];
      if (!e.altKey) [nx, ny, lines] = snapMove(d, side, el, nx, ny);
      el.x = Math.round(nx * 100) / 100; el.y = Math.round(ny * 100) / 100;
      E.snap = lines; g.moved = true;
    } else if (g.mode === 'rot') {
      const cx = o.x + o.w / 2, cy = o.y + o.h / 2;
      let a = (Math.atan2(y - cy, x - cx) * 180) / Math.PI + 90;
      if (e.shiftKey) a = Math.round(a / 15) * 15;
      else { const n = Math.round(a / 90) * 90; if (Math.abs(a - n) < 3) a = n; }
      a = ((a + 540) % 360) - 180;
      el.rot = Math.round(a * 10) / 10;
    } else {
      resize(g, x, y, e.shiftKey);
    }
    render();
    livePos();
  }
  function resize(g, x, y, shift) {
    const el = g.el, o = g.orig, h = g.h;
    const [u, v] = toLocal(o, x, y);
    let l = 0, t = 0, r = o.w, b = o.h;
    const min = 1;
    if (h.includes('w')) l = Math.min(u, r - min);
    if (h.includes('e')) r = Math.max(u, l + min);
    if (h.includes('n')) t = Math.min(v, b - min);
    if (h.includes('s')) b = Math.max(v, t + min);
    const keep = (el.type === 'qr') || ((el.type === 'image') !== shift && h.length === 2) || (el.type === 'image' && el.fit !== 'stretch');
    if (keep) {
      const ratio = o.w / o.h;
      if (h.length === 2) {
        let w = r - l, hh = b - t;
        if (w / hh > ratio) hh = w / ratio; else w = hh * ratio;
        if (h.includes('w')) l = r - w; else r = l + w;
        if (h.includes('n')) t = b - hh; else b = t + hh;
      } else if (h === 'e' || h === 'w') { const hh = (r - l) / ratio; t = o.h / 2 - hh / 2; b = t + hh; }
      else { const w = (b - t) * ratio; l = o.w / 2 - w / 2; r = l + w; }
    }
    const a = ((o.rot || 0) * Math.PI) / 180;
    const lcx = (l + r) / 2 - o.w / 2, lcy = (t + b) / 2 - o.h / 2;
    const cx = o.x + o.w / 2 + lcx * Math.cos(a) - lcy * Math.sin(a), cy = o.y + o.h / 2 + lcx * Math.sin(a) + lcy * Math.cos(a);
    el.w = Math.round((r - l) * 100) / 100; el.h = Math.round((b - t) * 100) / 100;
    el.x = Math.round((cx - el.w / 2) * 100) / 100; el.y = Math.round((cy - el.h / 2) * 100) / 100;
  }
  function onUp() {
    if (!E.drag) return;
    const moved = E.drag.mode !== 'move' || E.drag.moved;
    if (!moved) E.undo.pop();
    E.drag = null; E.snap = [];
    if (moved) commit(); else render();
    panel();
  }
  function livePos() {
    const el = selEl();
    if (!el) return;
    [['pX', el.x], ['pY', el.y], ['pW', el.w], ['pH', el.h], ['pR', el.rot]].forEach(([id, v]) => { const inp = $(id); if (inp && document.activeElement !== inp) inp.value = r1(v); });
  }

  // ---------- keyboard ----------
  let clip = null;
  function onKey(e) {
    if (Studio.S.tab !== 'ontwerpen') return;
    const tag = (e.target.tagName || '').toLowerCase();
    if (['input', 'textarea', 'select'].includes(tag) || e.target.isContentEditable) {
      if (e.key === 'Escape') e.target.blur();
      return;
    }
    const mod = e.ctrlKey || e.metaKey, el = selEl();
    if (mod && e.key.toLowerCase() === 'z') { e.preventDefault(); if (e.shiftKey) redo(); else undo(); return; }
    if (mod && e.key.toLowerCase() === 'y') { e.preventDefault(); redo(); return; }
    if (mod && e.key.toLowerCase() === 'c' && el) { clip = JSON.parse(JSON.stringify(el)); return; }
    if (mod && e.key.toLowerCase() === 'v' && clip) { e.preventDefault(); paste(clip, E.side); return; }
    if (!el) return;
    if (mod && e.key.toLowerCase() === 'd') { e.preventDefault(); paste(el, E.sel.side, 3); return; }
    if (e.key === 'Escape') { E.sel = null; render(); panel(); return; }
    if ((e.key === 'Delete' || e.key === 'Backspace') && !el.lock) { e.preventDefault(); begin(); remove(el); return; }
    const step = e.altKey ? 0.1 : e.shiftKey ? 5 : 0.5;
    const mv = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[e.key];
    if (mv && !el.lock) {
      e.preventDefault(); begin('nudge' + el.id);
      el.x = Math.round((el.x + mv[0]) * 100) / 100; el.y = Math.round((el.y + mv[1]) * 100) / 100;
      commit(); livePos();
    }
  }
  function paste(src, side, offset = 0) {
    begin();
    const el = JSON.parse(JSON.stringify(src));
    el.id = Model.uid(); el.x += offset; el.y += offset; el.lock = false;
    list(D(), side).push(el);
    E.sel = { id: el.id, side }; E.side = side;
    commit(true);
  }
  function remove(el) {
    const d = D();
    ['front', 'back'].forEach((s) => { const arr = list(d, s); const i = arr.findIndex((x) => x.id === el.id); if (i >= 0) arr.splice(i, 1); });
    E.sel = null;
    commit(true);
  }

  // ---------- small form helpers ----------
  function h(tag, props = {}, ...kids) {
    const n = document.createElement(tag);
    Object.entries(props).forEach(([k, v]) => {
      if (k === 'class') n.className = v; else if (k.startsWith('on')) n.addEventListener(k.slice(2), v);
      else if (k === 'html') n.innerHTML = v; else if (v !== undefined && v !== null && v !== false) n.setAttribute(k, v === true ? '' : v);
    });
    kids.flat().forEach((k) => { if (k != null && k !== false) n.append(k.nodeType ? k : document.createTextNode(k)); });
    return n;
  }
  const field = (label, ...ctrl) => h('label', { class: 'fld' }, h('span', {}, label), ...ctrl);
  function num(id, value, onset, o = {}) {
    return h('input', { id, type: 'number', class: 'in', value: r1(value), step: o.step || 0.1, min: o.min, max: o.max,
      oninput: (e) => { const v = parseFloat(e.target.value); if (!isNaN(v)) { begin(id + (selEl() || {}).id); onset(v); commit(); } } });
  }
  function color(value, onset, key) {
    const wrap = h('div', { class: 'colors' });
    const inp = h('input', { type: 'color', value: value && value !== 'none' ? value : '#ffffff', oninput: (e) => { begin(key); onset(e.target.value); commit(); } });
    wrap.append(inp);
    BRAND.forEach((c) => wrap.append(h('button', { type: 'button', class: 'sw', style: `background:${c}`, title: c, onclick: () => { begin(); onset(c); inp.value = c; commit(); } })));
    return wrap;
  }
  function seg(options, value, onset) {
    const w = h('div', { class: 'seg' });
    options.forEach(([v, label, title]) => w.append(h('button', { type: 'button', 'aria-pressed': String(v === value), title: title || label,
      onclick: () => { begin(); onset(v); commit(); panel(); } }, label)));
    return w;
  }
  function select(options, value, onset, id) {
    const s = h('select', { class: 'in', id, onchange: (e) => { begin(); onset(e.target.value); commit(true); } });
    options.forEach((o) => {
      if (o.group) { const g = h('optgroup', { label: o.group }); o.items.forEach(([v, l]) => g.append(h('option', { value: v, selected: v === value }, l))); s.append(g); }
      else s.append(h('option', { value: o[0], selected: o[0] === value }, o[1]));
    });
    return s;
  }
  function toggle(label, value, onset) {
    return h('label', { class: 'tog' }, h('input', { type: 'checkbox', checked: !!value, onchange: (e) => { begin(); onset(e.target.checked); commit(true); } }), h('span', {}, label));
  }

  // values that may differ per variant
  function getV(el, key) { const vid = variantOf(D()); return el.vary && el.values && el.values[vid] && key in el.values[vid] ? el.values[vid][key] : el[key]; }
  function setV(el, key, val) {
    if (!el.vary) { el[key] = val; return; }
    const vid = variantOf(D());
    el.values = el.values || {};
    el.values[vid] = Object.assign({}, el.values[vid], { [key]: val });
  }
  function setVary(el, on, keys) {
    if (on) { el.vary = true; el.values = el.values || {}; D().variants.forEach((v) => { el.values[v.id] = Object.assign(Object.fromEntries(keys.map((k) => [k, el[k]])), el.values[v.id]); }); }
    else { keys.forEach((k) => { el[k] = getV(el, k); }); el.vary = false; delete el.values; }
  }

  // ---------- properties panel ----------
  function panel() {
    const box = $('props');
    box.replaceChildren();
    const el = selEl(), d = D();
    if (!el) { designPanel(box, d); return; }
    const inf = (E.info[E.sel.side] || {})[el.id] || {};
    box.append(h('div', { class: 'ph' }, h('h3', {}, TYPE_NAMES[el.type]), h('span', { class: 'muted' }, E.sel.side === 'back' ? 'achterkant' : 'voorkant')));
    box.append(h('div', { class: 'tools' },
      h('button', { type: 'button', class: 'btn sm', title: 'Dupliceren (Ctrl+D)', onclick: () => paste(el, E.sel.side, 3) }, 'Dupliceer'),
      d.duplex ? h('button', { type: 'button', class: 'btn sm', title: 'Kopie op de andere kant zetten', onclick: () => paste(el, E.sel.side === 'front' ? 'back' : 'front') }, E.sel.side === 'front' ? 'Kopie naar achter' : 'Kopie naar voor') : null,
      h('button', { type: 'button', class: 'btn sm', title: 'Eén laag naar voren', onclick: () => layer(el, 1) }, '↑'),
      h('button', { type: 'button', class: 'btn sm', title: 'Eén laag naar achteren', onclick: () => layer(el, -1) }, '↓'),
      h('button', { type: 'button', class: 'btn sm', 'aria-pressed': String(!!el.lock), title: 'Vastzetten zodat je hem niet per ongeluk versleept', onclick: () => { begin(); el.lock = !el.lock; commit(true); } }, el.lock ? 'Vast' : 'Zet vast'),
      h('button', { type: 'button', class: 'btn sm danger', onclick: () => { begin(); remove(el); } }, 'Verwijder')));

    const pos = h('div', { class: 'grid4' },
      field('X (mm)', num('pX', el.x, (v) => (el.x = v))), field('Y (mm)', num('pY', el.y, (v) => (el.y = v))),
      field('Breedte', num('pW', el.w, (v) => { if (el.type === 'qr') el.h = v; el.w = Math.max(0.5, v); })), field('Hoogte', num('pH', el.h, (v) => { if (el.type === 'qr') el.w = v; el.h = Math.max(0.5, v); })));
    box.append(sec('Plaats en maat', pos,
      h('div', { class: 'row' }, field('Draaiing (°)', num('pR', el.rot || 0, (v) => (el.rot = v), { step: 0.5, min: -180, max: 180 })),
        h('input', { type: 'range', min: -45, max: 45, step: 0.5, value: el.rot || 0, class: 'grow', oninput: (e) => { begin('rot' + el.id); el.rot = +e.target.value; $('pR').value = el.rot; commit(); } })),
      h('div', { class: 'tools' },
        h('button', { type: 'button', class: 'btn sm', onclick: () => { begin(); el.x = Math.round(((d.w - el.w) / 2) * 100) / 100; commit(true); } }, 'Midden horizontaal'),
        h('button', { type: 'button', class: 'btn sm', onclick: () => { begin(); el.y = Math.round(((d.h - el.h) / 2) * 100) / 100; commit(true); } }, 'Midden verticaal'),
        h('button', { type: 'button', class: 'btn sm', onclick: () => { begin(); el.rot = 0; commit(true); } }, 'Recht zetten'))));

    if (el.type === 'text') textPanel(box, el, inf);
    if (el.type === 'image') imagePanel(box, el);
    if (el.type === 'qr') qrPanel(box, el, inf);
    if (el.type === 'shape') shapePanel(box, el);
  }
  function sec(title, ...kids) { return h('section', { class: 'psec' }, h('h4', {}, title), ...kids); }
  function layer(el, dir) {
    const arr = list(D(), E.sel.side), i = arr.indexOf(el), j = i + dir;
    if (j < 0 || j >= arr.length) return;
    begin(); arr.splice(i, 1); arr.splice(j, 0, el); commit();
  }
  function varyToggle(el, keys) {
    if (D().variants.length < 2) return null;
    return h('div', { class: 'vary' }, toggle('Verschilt per variant', el.vary, (on) => setVary(el, on, keys)),
      el.vary ? h('span', { class: 'muted' }, `Je bewerkt nu: ${D().variants.find((v) => v.id === variantOf(D())).name}`) : null);
  }

  function fontOptions() {
    return Fonts.groups().map((g) => ({ group: g.label, items: g.items.map((n) => [n, Fonts.has(n) ? n : `${n} (nog laden)`]) }));
  }
  function textPanel(box, el, inf) {
    const ta = h('textarea', { id: 'pText', class: 'in', rows: 6, oninput: (e) => { begin('text' + el.id); setV(el, 'content', e.target.value); commit(); } });
    ta.value = getV(el, 'content') || '';
    const missing = !Fonts.has(el.font);
    box.append(sec('Tekst', varyToggle(el, ['content']), ta,
      h('p', { class: 'hint' }, '**vet**, *cursief*, begin een regel met "- " voor een opsommingsteken'),
      inf.overflow ? h('p', { class: 'warn' }, 'De tekst past niet in het kader. Maak het kader groter of de letter kleiner.') : null));
    box.append(sec('Letter',
      field('Lettertype', select(fontOptions(), el.font, async (v) => { el.font = v; await Fonts.ensure([v]); render(); }, 'pFont')),
      missing ? h('p', { class: 'warn' }, `${el.font} is nog niet geladen; je ziet nu ${Fonts.shown(el.font)}. Laad het bij Lettertypes (links).`) : null,
      h('div', { class: 'grid2' }, field('Grootte (pt)', num('pSize', el.size, (v) => (el.size = Math.max(2, v)), { step: 0.5, min: 2 })), field('Kleur', color(el.color, (v) => (el.color = v), 'col' + el.id))),
      h('div', { class: 'row' }, seg([['left', 'Links'], ['center', 'Midden'], ['right', 'Rechts']], el.align, (v) => (el.align = v)),
        seg([['top', '⤒', 'Boven'], ['middle', '↕', 'Midden'], ['bottom', '⤓', 'Onder']], el.valign, (v) => (el.valign = v))),
      h('div', { class: 'row' }, toggle('Vet', el.bold, (v) => (el.bold = v)), toggle('Cursief', el.italic, (v) => (el.italic = v))),
      h('div', { class: 'grid3' }, field('Regelafstand', num('pLh', el.lh, (v) => (el.lh = v), { step: 0.05, min: 0.6 })),
        field('Letterafstand', num('pLs', el.ls || 0, (v) => (el.ls = v), { step: 0.01 })), field('Na alinea (pt)', num('pPara', el.para || 0, (v) => (el.para = Math.max(0, v)), { step: 1, min: 0 })))));
  }
  function imagePanel(box, el) {
    const opts = [['logo|geheel', 'Logo (rond)'], ['logo|motief', 'Logo: alleen het hartje-motief'], ['logo|woordmerk', 'Logo: alleen de naam']];
    Studio.project.assets.forEach((a) => opts.push([`${a.id}|`, a.name]));
    const cur = el.asset === 'logo' ? `logo|${el.crop || 'geheel'}` : `${el.asset}|`;
    const file = h('input', { type: 'file', accept: 'image/png,image/jpeg', class: 'visually-hidden', id: 'pImgFile',
      onchange: async (e) => { const f = e.target.files[0]; if (!f) return; const id = await Studio.addImageFile(f); begin(); el.asset = id; el.crop = ''; commit(true); } });
    box.append(sec('Afbeelding',
      field('Bron', select(opts, cur, (v) => { const [a, c] = v.split('|'); el.asset = a; el.crop = c || ''; })),
      h('div', { class: 'tools' }, h('label', { class: 'btn sm', for: 'pImgFile' }, 'Eigen afbeelding toevoegen'), file),
      h('p', { class: 'hint' }, 'Gebruik een zo groot mogelijk bestand: hij komt op volle resolutie in de PDF.'),
      field('Vorm', seg([['none', 'Zoals hij is'], ['circle', 'Rond uitsnijden']], el.mask, (v) => (el.mask = v))),
      field('Verhouding', seg([['contain', 'Behouden'], ['stretch', 'Uitrekken']], el.fit, (v) => (el.fit = v))),
      field('Dekking', h('input', { type: 'range', min: 0.1, max: 1, step: 0.05, value: el.opacity, oninput: (e) => { begin('op' + el.id); el.opacity = +e.target.value; commit(); } }))));
  }
  function qrPanel(box, el, inf) {
    const L = Studio.links();
    const src = getV(el, 'source');
    const opts = [['instagram', 'Instagram'], ['website', 'Website'], ['product', 'Product'], ['url', 'Eigen link']];
    const resolved = Studio.linkFor(Model.resolve(el, variantOf(D())));
    const prodSel = select([['', 'Kies een product'], ...L.products.map((p) => [p.id, p.name])], getV(el, 'productId'), (v) => setV(el, 'productId', v));
    const url = h('input', { class: 'in', type: 'url', placeholder: 'https://...', value: getV(el, 'url') || '', oninput: (e) => { begin('url' + el.id); setV(el, 'url', e.target.value); commit(); } });
    box.append(sec('Link', varyToggle(el, ['source', 'url', 'productId']),
      field('Linkt naar', select(opts, src, (v) => setV(el, 'source', v))),
      src === 'product' ? field('Product', prodSel) : null,
      src === 'url' ? field('Adres', url) : null,
      h('code', { class: 'url' }, resolved || 'nog geen link'),
      h('p', { class: 'hint' }, 'Website, Instagram en producten komen uit de QR-atelier en pas je daar aan.')));
    const styles = Object.entries(QRRender.STYLES).map(([k, v]) => [k, v.name]);
    box.append(sec('Uiterlijk',
      field('Patroon', select(styles, el.style, (v) => (el.style = v))),
      field('Patroon', color(el.dot, (v) => (el.dot = v), 'dot' + el.id)),
      field('Hoekogen', color(el.eye, (v) => (el.eye = v), 'eye' + el.id)),
      field('Oogkern', color(el.pupil, (v) => (el.pupil = v), 'pup' + el.id)),
      toggle('Logo in het midden', el.logo, (v) => (el.logo = v)),
      el.logo ? field('Logo grootte (%)', num('pLogo', el.logoSize, (v) => (el.logoSize = Math.max(14, Math.min(32, v))), { step: 1, min: 14, max: 32 })) : null,
      field('Witrand (blokjes)', num('pQuiet', el.quiet, (v) => (el.quiet = Math.max(0, Math.min(4, v))), { step: 0.5, min: 0, max: 4 })),
      inf.modules ? h('p', { class: inf.small ? 'warn' : 'hint' }, `${inf.modules} × ${inf.modules} blokjes van ${inf.moduleMm.toFixed(2).replace('.', ',')} mm. ${inf.small ? 'Te klein om betrouwbaar te scannen: maak de code groter of de link korter.' : 'Scant goed als een blokje minstens 0,45 mm is.'}`) : null));
  }
  function shapePanel(box, el) {
    box.append(sec('Vorm',
      field('Soort', select([['heart', 'Hartje'], ['circle', 'Rondje of ovaal'], ['rect', 'Vlak'], ['line', 'Lijn'], ['ornament', 'Lijn met stip']], el.kind, (v) => (el.kind = v))),
      ['heart', 'circle', 'rect'].includes(el.kind) ? field('Vulling', color(el.fill, (v) => (el.fill = v), 'fill' + el.id)) : null,
      ['circle', 'rect'].includes(el.kind) ? toggle('Geen vulling', el.fill === 'none', (v) => (el.fill = v ? 'none' : Model.BROWN)) : null,
      el.kind !== 'heart' ? field('Lijnkleur', color(el.stroke, (v) => (el.stroke = v), 'str' + el.id)) : null,
      el.kind !== 'heart' ? field('Lijndikte (mm)', num('pSw', el.sw, (v) => (el.sw = Math.max(0, v)), { step: 0.05, min: 0 })) : null,
      el.kind === 'rect' ? field('Hoekradius (mm)', num('pRad', el.radius || 0, (v) => (el.radius = Math.max(0, v)), { step: 0.5, min: 0 })) : null));
  }

  function designPanel(box, d) {
    box.append(h('div', { class: 'ph' }, h('h3', {}, 'Ontwerp'), h('span', { class: 'muted' }, `${r1(d.w)} × ${r1(d.h)} mm`)));
    const name = h('input', { class: 'in', value: d.name, oninput: (e) => { begin('name'); d.name = e.target.value; commit(); left(); } });
    const preset = select([['', 'Kies een maat...'], ...Model.PRESETS.map((p) => [`${p.w}x${p.h}`, `${p.name} (${p.w} × ${p.h} mm)`])], '', (v) => {
      if (!v) return; const [w, hh] = v.split('x').map(Number); d.w = w; d.h = hh; E.zoom = 0;
    });
    box.append(sec('Algemeen', field('Naam', name), field('Formaat', preset),
      h('div', { class: 'grid2' }, field('Breedte (mm)', num('dW', d.w, (v) => { d.w = Math.max(10, v); E.zoom = 0; }, { step: 0.5, min: 10 })),
        field('Hoogte (mm)', num('dH', d.h, (v) => { d.h = Math.max(10, v); E.zoom = 0; }, { step: 0.5, min: 10 }))),
      toggle('Dubbelzijdig (voor- en achterkant)', d.duplex, (v) => { d.duplex = v; E.zoom = 0; if (!v && E.sel && E.sel.side === 'back') E.sel = null; })));
    box.append(sec('Vorm',
      seg([['recht', 'Recht'], ['rond', 'Ronde hoeken'], ['schuin', 'Schuine hoeken']], d.corner, (v) => (d.corner = v)),
      d.corner === 'rond' ? field('Hoekradius (mm), gelijk aan je hoekafronder', num('dRad', d.radius, (v) => (d.radius = Math.max(0, v)), { step: 0.5, min: 0 })) : null,
      d.corner === 'schuin' ? field('Schuine hoek (mm)', num('dSnip', d.snip, (v) => (d.snip = Math.max(0, v)), { step: 0.5, min: 0 })) : null,
      toggle('Gaatje voor een touwtje', d.hole, (v) => (d.hole = v)),
      d.hole ? h('div', { class: 'grid2' }, field('Gaatje (mm)', num('dHd', d.holeD, (v) => (d.holeD = Math.max(1, v)), { step: 0.5 })), field('Vanaf boven (mm)', num('dHy', d.holeY, (v) => (d.holeY = v), { step: 0.5 }))) : null,
      h('p', { class: 'hint' }, d.corner === 'schuin' ? 'Op het printvel komt een dun hulplijntje waar je met de schaar knipt.' : d.corner === 'rond' ? 'Op het printvel blijven de hoeken recht, zodat je hoekafronder genoeg papier heeft.' : '')));
    box.append(sec('Kleur en marge',
      field(d.duplex ? 'Achtergrond voorkant' : 'Achtergrond', color(d.bg, (v) => (d.bg = v), 'bg')),
      d.duplex ? field('Achtergrond achterkant', color(d.bgBack, (v) => (d.bgBack = v), 'bgb')) : null,
      field('Veilige marge (mm)', num('dSafe', d.safe, (v) => (d.safe = Math.max(0, v)), { step: 0.5, min: 0 })),
      h('p', { class: 'hint' }, 'Houd tekst binnen de blauwe stippellijn: dan maakt een snee die net iets mis is niets uit.')));
    const vs = h('div', { class: 'variants' });
    d.variants.forEach((v) => vs.append(h('div', { class: 'row' },
      h('input', { class: 'in grow', value: v.name, oninput: (e) => { begin('vn' + v.id); v.name = e.target.value; commit(); toolbar(); } }),
      d.variants.length > 1 ? h('button', { type: 'button', class: 'btn sm danger', title: 'Variant verwijderen', onclick: () => { if (!confirm(`Variant "${v.name}" verwijderen?`)) return; begin(); d.variants = d.variants.filter((x) => x !== v); commit(true); toolbar(); } }, '×') : null)));
    box.append(sec('Varianten', h('p', { class: 'hint' }, 'Dezelfde kaart met andere tekst of link, zoals Kraamcadeau en Dommetje. Zet bij een tekst of QR-code "Verschilt per variant" aan.'), vs,
      h('button', { type: 'button', class: 'btn sm', onclick: () => { begin(); const v = { id: Model.uid('v'), name: `Variant ${d.variants.length + 1}` }; d.variants.push(v); E.variants[d.id] = v.id; commit(true); toolbar(); } }, '+ Variant')));
    box.append(sec('Bediening', h('p', { class: 'hint' }, 'Klik een element aan om het te wijzigen. Slepen verschuift, de hoekjes veranderen de maat, het rondje erboven draait. Shift: in stappen van 15° draaien of recht verschuiven. Alt: zonder magneet. Pijltjes: 0,5 mm (Shift 5 mm, Alt 0,1 mm). Ctrl+Z: ongedaan maken.')));
  }

  // ---------- left column ----------
  function thumb(d) {
    const c = document.createElement('canvas');
    const hh = 54, z = hh / d.h, dpr = window.devicePixelRatio || 1;
    c.width = Math.round(d.w * z * dpr); c.height = Math.round(hh * dpr);
    c.style.width = d.w * z + 'px'; c.style.height = hh + 'px';
    const ctx = c.getContext('2d');
    ctx.setTransform(z * dpr, 0, 0, z * dpr, 0, 0);
    try { StudioDraw.drawSide(ctx, d, 'front', d.variants[0].id, Studio.env({ pxPerMm: z * dpr })); } catch { /* ignore */ }
    return c;
  }
  function left() {
    const box = $('designList');
    box.replaceChildren();
    P().designs.forEach((d) => box.append(h('button', { type: 'button', class: 'dl', 'aria-pressed': String(d.id === D().id),
      onclick: () => { E.designId = d.id; E.sel = null; E.zoom = 0; render(); panel(); left(); toolbar(); } },
      thumb(d), h('span', {}, h('b', {}, d.name), h('small', {}, `${r1(d.w)} × ${r1(d.h)} mm${d.duplex ? ' · dubbelzijdig' : ''}`)))));
    fontsBox();
  }
  function fontsBox() {
    const box = $('fontList');
    box.replaceChildren();
    Fonts.WANTED.forEach((w) => box.append(h('div', { class: 'fontrow' }, h('span', { class: Fonts.has(w.name) ? 'ok' : 'miss' }, Fonts.has(w.name) ? '✓' : '!'),
      h('span', {}, h('b', { style: `font-family:${Fonts.css(w.name)}` }, w.name), Fonts.has(w.name) ? null : h('small', {}, `nu vervangen door ${w.fallback}`)))));
    Fonts.user().filter((u) => !Fonts.WANTED.some((w) => w.name === u.family)).forEach((u) => box.append(h('div', { class: 'fontrow' }, h('span', { class: 'ok' }, '✓'),
      h('span', {}, h('b', { style: `font-family:"${u.family}"` }, u.family), h('small', {}, u.sub)),
      h('button', { type: 'button', class: 'btn sm ghost', title: 'Verwijderen', onclick: () => Fonts.remove(u.key) }, '×'))));
    $('btnLocalFonts').hidden = !Fonts.canQueryLocal() || Fonts.WANTED.every((w) => Fonts.has(w.name));
  }
  function toolbar() {
    const d = D(), s = $('variantSel');
    s.replaceChildren(...d.variants.map((v) => h('option', { value: v.id, selected: v.id === variantOf(d) }, v.name)));
    $('variantWrap').hidden = d.variants.length < 2;
    $('designTitle').textContent = d.name;
  }

  function addElement(type, extra = {}) {
    const d = D(), side = d.duplex ? E.side : 'front';
    const el = Model.MAKERS[type](Object.assign({}, extra));
    if (type === 'text') Object.assign(el, { w: Math.min(d.w - 2 * d.safe, 60), h: 12, font: 'Quicksand', size: 12 });
    el.x = Math.round(((d.w - el.w) / 2) * 10) / 10; el.y = Math.round(((d.h - el.h) / 2) * 10) / 10;
    begin();
    list(d, side).push(el);
    E.sel = { id: el.id, side }; E.side = side;
    commit(true);
    if (type === 'text') setTimeout(() => { const t = $('pText'); if (t) { t.focus(); t.select(); } }, 30);
  }

  function newDesign(v) {
    let d;
    if (v.startsWith('t:')) d = Model.templates().find((t) => t.name === v.slice(2));
    else { const [w, hh] = v.slice(2).split('x').map(Number); d = Model.design({ w, h: hh, name: (Model.PRESETS.find((p) => p.w === w && p.h === hh) || {}).name || 'Nieuw ontwerp' }); }
    if (!d) return;
    if (P().designs.some((x) => x.name === d.name)) d.name += ' (nieuw)';
    P().designs.push(d);
    E.designId = d.id; E.sel = null; E.zoom = 0;
    Studio.fontsInUse().then(() => commit(true));
    toolbar();
  }

  function init() {
    E.designId = P().designs[0] && P().designs[0].id;
    [['cvFront', 'front'], ['cvBack', 'back']].forEach(([id, side]) => {
      const cv = $(id);
      cv.addEventListener('pointerdown', (e) => onDown(e, side));
      cv.addEventListener('pointermove', (e) => onMove(e, side));
      cv.addEventListener('pointerup', onUp);
      cv.addEventListener('pointercancel', onUp);
      cv.addEventListener('dblclick', () => { const el = selEl(); if (el && el.type === 'text') { const t = $('pText'); if (t) t.focus(); } });
    });
    document.addEventListener('keydown', onKey);
    window.addEventListener('resize', () => { if (!E.zoom && Studio.S.tab === 'ontwerpen') render(); });
    $('zoomIn').addEventListener('click', () => { E.zoom = Math.min(30, E.z * 1.2); render(); });
    $('zoomOut').addEventListener('click', () => { E.zoom = Math.max(0.8, E.z / 1.2); render(); });
    $('zoomFit').addEventListener('click', () => { E.zoom = 0; render(); });
    $('zoom100').addEventListener('click', () => { E.zoom = 96 / 25.4; render(); });
    $('tgGuides').addEventListener('change', (e) => { E.guides = e.target.checked; render(); });
    $('tgGrid').addEventListener('change', (e) => { E.grid = e.target.checked; });
    $('variantSel').addEventListener('change', (e) => { E.variants[D().id] = e.target.value; render(); panel(); });
    $('btnUndo').addEventListener('click', undo);
    $('btnRedo').addEventListener('click', redo);
    document.querySelectorAll('[data-add]').forEach((b) => b.addEventListener('click', () => {
      const [type, kind] = b.dataset.add.split(':');
      if (type === 'shape') addElement('shape', Object.assign({ kind }, { line: { w: 30, h: 2, sw: 0.3 }, ornament: { w: 30, h: 2, sw: 0.25 }, heart: { w: 6, h: 6 }, circle: { w: 10, h: 10 }, rect: { w: 30, h: 15, fill: '#ffffff' } }[kind]));
      else if (type === 'logo') addElement('image', { w: 40, h: 40 });
      else if (type === 'image') $('addImgFile').click();
      else addElement(type);
    }));
    $('addImgFile').addEventListener('change', async (e) => {
      const f = e.target.files[0]; if (!f) return;
      const id = await Studio.addImageFile(f);
      const a = Studio.assets().get(id), r = a.img.naturalWidth / a.img.naturalHeight;
      addElement('image', { asset: id, crop: '', w: 40, h: 40 / r });
      e.target.value = '';
    });
    const nd = $('newDesign');
    nd.replaceChildren(h('option', { value: '' }, '+ Nieuw ontwerp...'),
      h('optgroup', { label: 'Sjablonen' }, ...Model.templates().map((t) => h('option', { value: 't:' + t.name }, t.name))),
      h('optgroup', { label: 'Leeg' }, ...Model.PRESETS.map((p) => h('option', { value: `b:${p.w}x${p.h}` }, `${p.name} (${p.w} × ${p.h} mm)`))));
    nd.addEventListener('change', () => { if (nd.value) newDesign(nd.value); nd.value = ''; });
    $('btnDupDesign').addEventListener('click', () => {
      const c = JSON.parse(JSON.stringify(D()));
      c.id = Model.uid('d'); c.name += ' (kopie)';
      const idMap = {};
      c.variants.forEach((v) => { const n = Model.uid('v'); idMap[v.id] = n; v.id = n; });
      [...c.front, ...c.back].forEach((el) => { el.id = Model.uid(); if (el.values) el.values = Object.fromEntries(Object.entries(el.values).map(([k, v]) => [idMap[k] || k, v])); });
      P().designs.push(c); E.designId = c.id; E.sel = null; commit(true); toolbar();
    });
    $('btnDelDesign').addEventListener('click', () => {
      if (P().designs.length < 2) { Studio.toast('Er moet minstens één ontwerp blijven.'); return; }
      if (!confirm(`"${D().name}" verwijderen? Dit kun je niet ongedaan maken.`)) return;
      P().designs = P().designs.filter((x) => x.id !== D().id);
      P().sheet.rows = P().sheet.rows.filter((r) => P().designs.some((x) => x.id === r.designId));
      E.designId = P().designs[0].id; E.sel = null; E.undo = []; E.redo = []; commit(true); toolbar();
    });
    $('btnLocalFonts').addEventListener('click', async () => {
      try {
        const r = await Fonts.fromComputer();
        const parts = [];
        if (r.added.length) parts.push(`Geladen: ${r.added.join(', ')}.`);
        if (r.missing.length) parts.push(`Niet gevonden: ${r.missing.join(', ')}.`);
        if (r.missing.length && r.similar.length) parts.push(`Wel op deze pc: ${r.similar.join(', ')}.`);
        if (r.missing.length && !r.similar.length) parts.push(`De browser ziet ${r.total} lettertypes, geen daarvan lijkt erop. Kies het bestand zelf.`);
        if (r.problems.length) parts.push(`Probleem: ${r.problems.join('; ')}`);
        Studio.toast(parts.join(' '), r.missing.length ? 12000 : 4000);
      } catch (e) { Studio.toast('Ophalen lukte niet: ' + e.message, 4000); }
    });
    $('fontFile').addEventListener('change', async (e) => {
      const res = await Fonts.addFiles([...e.target.files]);
      Studio.toast(res.added.length ? `Geladen: ${[...new Set(res.added)].join(', ')}` : res.errors[0] || 'Niets geladen', 4000);
      e.target.value = '';
    });
    Studio.on('fonts', () => { render(); left(); panel(); });
    Studio.on('load', () => { if (!P().designs.some((d) => d.id === E.designId)) E.designId = P().designs[0].id; E.sel = null; render(); left(); panel(); toolbar(); });
    Studio.on('tab', () => { if (Studio.S.tab === 'ontwerpen') { render(); left(); } });
    left(); toolbar(); panel(); render();
  }

  return { init, render, state: E, D, addElement, select: (id, side) => { E.sel = { id, side }; render(); panel(); } };
})();
