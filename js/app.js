(() => {
  const $ = (id) => document.getElementById(id);
  const DEFAULT_LOGO = window.QRA_DEFAULT_LOGO;
  const KEY = 'qra.state.v1', FAV_KEY = 'qra.favs.v1', LOGO_KEY = 'qra.logo.v1';

  const PALETTES = {
    naturel: { name: 'Naturel', bg: '#f8efe8', dot: '#5c4838', dot2: '#8a6a4e', eye: '#5c4838', pupil: '#7a5c44', accent: '#b89c80', ink: '#5c4838' },
    karamel: { name: 'Karamel', bg: '#fcf5ee', dot: '#7b4b2a', dot2: '#a0663a', eye: '#6b3e22', pupil: '#a0663a', accent: '#d4a373', ink: '#6b3e22' },
    salie: { name: 'Salie', bg: '#f3f1ea', dot: '#465a48', dot2: '#5e735c', eye: '#3c4e3f', pupil: '#5e735c', accent: '#a7b59e', ink: '#3c4e3f' },
    oudroze: { name: 'Oudroze', bg: '#fbf1ef', dot: '#7e4a50', dot2: '#9c5d64', eye: '#6e3e45', pupil: '#9c5d64', accent: '#d9a7ac', ink: '#6e3e45' },
    nacht: { name: 'Nacht', bg: '#f6f2ea', dot: '#2f3a4a', dot2: '#4a5a72', eye: '#2f3a4a', pupil: '#9a6440', accent: '#c9a27e', ink: '#2f3a4a' },
    inkt: { name: 'Inkt', bg: '#ffffff', dot: '#1f1a17', dot2: '#1f1a17', eye: '#1f1a17', pupil: '#1f1a17', accent: '#9c8a7a', ink: '#1f1a17' },
    middernacht: { name: 'Middernacht', theme: 'oudnieuw', bg: '#fbf6ea', dot: '#1f2a44', dot2: '#34466b', eye: '#1f2a44', pupil: '#9a7426', accent: '#c9a24b', ink: '#1f2a44' },
    oranje: { name: 'Oranje', theme: 'koningsdag', bg: '#fff6ec', dot: '#a8440f', dot2: '#c2551a', eye: '#a8440f', pupil: '#1e3a78', accent: '#f28c28', ink: '#7a300b' },
    pastel: { name: 'Pastel', theme: 'pasen', bg: '#fbf7ee', dot: '#5b6e4e', dot2: '#6d5580', eye: '#5b6e4e', pupil: '#b0634a', accent: '#e7b7a3', ink: '#4f5e43' },
    bloesem: { name: 'Bloesem', theme: 'lente', bg: '#fff7f5', dot: '#7a3e55', dot2: '#9a5470', eye: '#6a3448', pupil: '#4e7a4a', accent: '#e9a7b8', ink: '#6a3448' },
    zee: { name: 'Zee', theme: 'zomer', bg: '#fff8ea', dot: '#1f5e73', dot2: '#2f7a8c', eye: '#1f5e73', pupil: '#b5541c', accent: '#f2b544', ink: '#1f5e73' },
    herfst: { name: 'Herfst', theme: 'herfst', bg: '#fbf3e6', dot: '#6b3f1d', dot2: '#8c4a1f', eye: '#5a3316', pupil: '#a34a1a', accent: '#d98a3d', ink: '#5a3316' },
    ijs: { name: 'IJsblauw', theme: 'winter', bg: '#f4f8fa', dot: '#23415a', dot2: '#3f6680', eye: '#23415a', pupil: '#3f6680', accent: '#8fb6cc', ink: '#23415a' },
    sint: { name: 'Sint', theme: 'sinterklaas', bg: '#fff7ee', dot: '#7a1f1f', dot2: '#6b4423', eye: '#7a1f1f', pupil: '#8e6a1e', accent: '#c9a13b', ink: '#7a1f1f' },
    kerst: { name: 'Kerst', theme: 'kerst', bg: '#fbf6ee', dot: '#1f4d35', dot2: '#2e6446', eye: '#1f4d35', pupil: '#9e2a2b', accent: '#c9a24b', ink: '#1f4d35' },
    griezel: { name: 'Griezel', theme: 'halloween', bg: '#fff4e6', dot: '#a8430f', dot2: '#7a2f0a', eye: '#2b2233', pupil: '#a8430f', accent: '#e07a2a', ink: '#2b2233' },
  };

  // seasons and holidays: each picks a pattern, a frame, colours and a title in one tap
  const md = (m, d) => [m - 1, d];
  function easter(y) {
    const a = y % 19, b = Math.floor(y / 100), c = y % 100, d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25);
    const g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4;
    const l = (32 + 2 * e + 2 * i - h - k) % 7, mm = Math.floor((a + 11 * h + 22 * l) / 451);
    const month = Math.floor((h + l - 7 * mm + 114) / 31), day = ((h + l - 7 * mm + 114) % 31) + 1;
    return new Date(y, month - 1, day);
  }
  const span = (from, to) => (y) => {
    const s = new Date(y, from[0], from[1]);
    const e = new Date(to[0] < from[0] ? y + 1 : y, to[0], to[1], 23, 59);
    return [s, e];
  };
  const THEMES = {
    oudnieuw: { name: 'Oud & nieuw', style: 'sterren', frame: 'vuurwerk', palette: 'middernacht', range: span(md(12, 27), md(1, 10)),
      title: () => { const d = new Date(); return `Gelukkig ${d.getMonth() >= 6 ? d.getFullYear() + 1 : d.getFullYear()}!`; } },
    koningsdag: { name: 'Koningsdag', style: 'kroontjes', frame: 'vlaggetjes', palette: 'oranje', range: span(md(4, 1), md(4, 27)), title: () => 'Fijne Koningsdag!' },
    pasen: { name: 'Pasen', style: 'eitjes', frame: 'oren', palette: 'pastel', title: () => 'Vrolijk Pasen!',
      range: (y) => { const e = easter(y); return [new Date(y, e.getMonth(), e.getDate() - 21), new Date(y, e.getMonth(), e.getDate() + 1, 23, 59)]; } },
    lente: { name: 'Lente', style: 'bloemetjes', frame: 'krans', palette: 'bloesem', range: span(md(3, 1), md(5, 31)), title: () => 'Hallo lente!' },
    zomer: { name: 'Zomer', style: 'zonnetjes', frame: 'zon', palette: 'zee', range: span(md(6, 1), md(8, 31)), title: () => 'Zonnige groet!' },
    herfst: { name: 'Herfst', style: 'eikels', frame: 'blad', palette: 'herfst', range: span(md(9, 1), md(11, 30)), title: () => 'Knus de herfst in' },
    halloween: { name: 'Halloween', style: 'pompoenen', frame: 'spook', palette: 'griezel', range: span(md(10, 10), md(10, 31)), title: () => 'Boe!' },
    sinterklaas: { name: 'Sinterklaas', style: 'pepernoten', frame: 'mijter', palette: 'sint', range: span(md(11, 10), md(12, 5)), title: () => 'Heerlijk avondje!' },
    kerst: { name: 'Kerst', style: 'boompjes', frame: 'kerstbal', palette: 'kerst', range: span(md(12, 6), md(12, 26)), title: () => 'Fijne feestdagen' },
    winter: { name: 'Winter', style: 'vlokjes', frame: 'sneeuwbol', palette: 'ijs', range: span(md(12, 1), md(2, 28)), title: () => 'Warme wintergroet' },
  };
  // themes that are on now come first, then the next ones on the calendar
  function themeOrder(now = new Date()) {
    const y = now.getFullYear();
    return Object.keys(THEMES).map((k) => {
      const rs = [y - 1, y, y + 1].map(THEMES[k].range);
      const active = rs.some(([a, b]) => now >= a && now <= b);
      const next = rs.map(([a]) => a).filter((a) => a > now).sort((a, b) => a - b)[0];
      return { k, active, t: active ? 0 : next - now };
    }).sort((a, b) => (b.active - a.active) || (a.t - b.t));
  }
  const ORDER = themeOrder();
  // smallest comfortable module size per pattern in mm (weaker shapes need a bit more room)
  const MOD_MM = { klassiek: 0.45, hartjes: 0.7, franjes: 0.7, confetti: 0.7, sterren: 0.7, eitjes: 0.7, bloemetjes: 0.7, zonnetjes: 0.7, pepernoten: 0.7, vlokjes: 0.7, boompjes: 0.7 };
  const COLOR_FIELDS = [['bg', 'Achtergrond'], ['dot', 'Patroon'], ['dot2', 'Tweede tint'], ['eye', 'Hoekogen'], ['pupil', 'Oogkern'], ['accent', 'Lijntjes'], ['ink', 'Tekst']];

  const DEFAULT = {
    linkType: 'instagram',
    website: 'https://sasaa-shapes.nl',
    instagram: 'sasaa.shapes',
    custom: '',
    products: [{ id: 'p1', name: 'Luchtballon met naam', url: 'https://sasaa-shapes.nl/luchtballon' }],
    productId: 'p1',
    utm: false,
    campaign: 'welkom',
    style: 'breisel',
    frame: 'kaartje',
    palette: 'naturel',
    colors: { ...PALETTES.naturel },
    gradient: false,
    theme: null,
    textsAuto: true,
    texts: { title: '', line1: '', line2: '' },
    logoSize: 26,
    logoRing: true,
    example: true,
    sheetW: 5,
    cutLines: true,
  };

  const store = {
    get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch { return false; } },
    raw(k) { try { return localStorage.getItem(k); } catch { return null; } },
    setRaw(k, v) { try { localStorage.setItem(k, v); return true; } catch { return false; } },
    del(k) { try { localStorage.removeItem(k); } catch { /* ignore */ } },
  };

  let S = Object.assign(structuredClone(DEFAULT), store.get(KEY) || {});
  delete S.colors.name;
  let favs = store.get(FAV_KEY) || [];

  // ---------- helpers ----------
  const slug = (t) => (t || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  const normUrl = (u) => {
    u = (u || '').trim();
    if (!u) return '';
    if (/^[a-z][a-z0-9+.-]*:/i.test(u)) return u;
    if (/^[\w-]+(\.[\w-]+)+(\/|$|\?)/.test(u)) return 'https://' + u;
    return u;
  };
  const host = (u) => { try { return new URL(u).host.replace(/^www\./, ''); } catch { return ''; } };
  const handle = () => (S.instagram || '').trim().replace(/^@/, '').replace(/^https?:\/\/(www\.)?instagram\.com\//i, '').replace(/[/?#].*$/, '');
  const product = () => S.products.find((p) => p.id === S.productId) || S.products[0] || null;

  function targetUrl() {
    let u = '';
    if (S.linkType === 'website') u = normUrl(S.website);
    else if (S.linkType === 'instagram') u = handle() ? 'https://instagram.com/' + handle() : '';
    else if (S.linkType === 'product') u = normUrl(product()?.url);
    else u = normUrl(S.custom);
    if (S.utm && S.linkType !== 'instagram' && /^https?:\/\//i.test(u)) {
      try {
        const url = new URL(u);
        url.searchParams.set('utm_source', 'qr');
        url.searchParams.set('utm_medium', (QRRender.FRAMES[S.frame] || {}).medium || 'qr-code');
        const camp = slug(S.campaign);
        url.searchParams.set('utm_campaign', S.theme && (!camp || camp === 'welkom') ? S.theme : camp || 'welkom');
        u = url.toString();
      } catch { /* keep plain */ }
    }
    return u;
  }
  function autoTexts() {
    const t = linkTexts();
    if (S.theme && THEMES[S.theme]) t.title = THEMES[S.theme].title();
    return t;
  }
  function linkTexts() {
    if (S.linkType === 'website') return { title: 'Welkom!', line1: 'Ontdek al mijn creaties', line2: host(normUrl(S.website)) || 'handmade little things' };
    if (S.linkType === 'instagram') return { title: 'Hallo!', line1: 'Volg mij op Instagram', line2: handle() ? '@' + handle() : '' };
    if (S.linkType === 'product') return { title: 'Voor jou', line1: 'Bekijk dit cadeautje', line2: product()?.name || '' };
    return { title: 'Welkom!', line1: 'Scan mij', line2: 'handmade little things' };
  }
  const texts = () => (S.textsAuto ? autoTexts() : S.texts);

  const lum = (hex) => {
    const n = parseInt(hex.slice(1), 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
      .map((c) => { c /= 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; })
      .reduce((a, c, i) => a + c * [0.2126, 0.7152, 0.0722][i], 0);
  };
  const contrast = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };

  // ---------- logo ----------
  const logoImg = new Image();
  const brandLogo = $('brandLogo');
  function loadLogo() {
    const custom = store.raw(LOGO_KEY);
    logoImg.src = custom || DEFAULT_LOGO;
    brandLogo.src = DEFAULT_LOGO;
    $('btnLogoReset').hidden = !custom;
  }
  logoImg.onload = () => scheduleRender(true);

  // ---------- rendering ----------
  let qrCache = { text: null, qr: null };
  function currentQR(text) {
    if (qrCache.text !== text) qrCache = { text, qr: QREncoder.encode(text || ' ', 'H') };
    return qrCache.qr;
  }
  function opts(extra) {
    const text = targetUrl();
    return Object.assign({
      qr: currentQR(text), text, style: S.style, frame: S.frame, colors: S.colors, gradient: S.gradient,
      logo: logoImg.complete && logoImg.naturalWidth ? logoImg : null, logoSize: S.logoSize / 100, logoRing: S.logoRing, texts: texts(),
    }, extra);
  }

  const previewCanvas = document.createElement('canvas');
  let previewUrl = null;
  let exportBlob = null, exportToken = 0;
  let renderTimer = null, thumbsDirty = true;

  function scheduleRender(thumbs) {
    if (thumbs) thumbsDirty = true;
    clearTimeout(renderTimer);
    renderTimer = setTimeout(render, 40);
  }

  function render() {
    const text = targetUrl();
    let info;
    try {
      info = QRRender.draw(previewCanvas, opts({ width: 1000 }));
    } catch (e) {
      showWarn(e.message);
      return;
    }
    previewCanvas.toBlob((b) => {
      if (!b) return;
      if (previewUrl) URL.revokeObjectURL(previewUrl);
      previewUrl = URL.createObjectURL(b);
      $('preview').src = previewUrl;
    }, 'image/png');

    $('finalUrl').textContent = text || '(nog geen link ingevuld)';
    const testable = /^https?:\/\//i.test(text);
    $('testLink').hidden = !testable;
    if (testable) $('testLink').href = text;

    // size advice: module of about 0.6 mm (0.45 mm for the plain style) plus the frame around the code
    const FR = QRRender.FRAMES[S.frame] || QRRender.FRAMES.geen;
    const frac = FR.box[2], quiet = 2 * FR.quiet;
    const modMM = MOD_MM[S.style] || 0.6;
    const minCm = Math.ceil((((info.modules + quiet) * modMM) / frac / 10) * 2) / 2;
    $('meta').textContent = `${info.modules} x ${info.modules} blokjes · print minimaal ${String(minCm).replace('.', ',')} cm breed`;
    S._minCm = minCm;

    // warnings
    const C = S.colors;
    const used = [C.dot, C.eye, C.pupil];
    if (S.gradient || S.style === 'confetti') used.push(C.dot2);
    const minC = Math.min(...used.map((c) => contrast(c, C.bg)));
    const lighter = used.some((c) => lum(c) > lum(C.bg));
    let w = '';
    if (!text) w = 'Vul eerst een link in.';
    else if (lighter) w = 'De code is lichter dan de achtergrond. Donker op licht scant veel beter.';
    else if (minC < 3) w = 'Weinig contrast tussen code en achtergrond: scannen kan mislukken. Kies donkerdere kleuren of een lichtere achtergrond.';
    else if (S.linkType === 'anders' && text && !/^[a-z][a-z0-9+.-]*:/i.test(text)) w = 'Dit is geen link maar gewone tekst. Wie scant, ziet alleen deze tekst.';
    showWarn(w);

    $('exampleNote').hidden = !S.example;

    if (thumbsDirty) { renderThumbs(); thumbsDirty = false; }
    store.set(KEY, S);
    prepareExport();
  }
  function showWarn(msg) { $('warn').hidden = !msg; $('warn').textContent = msg || ''; }

  function renderThumbs() {
    document.querySelectorAll('#styleTiles canvas').forEach((c) => {
      QRRender.draw(c, opts({ style: c.dataset.key, frame: 'geen', width: 160, texts: {} }));
    });
    document.querySelectorAll('#frameTiles canvas').forEach((c) => {
      QRRender.draw(c, opts({ frame: c.dataset.key, width: 150 }));
      fitThumb(c, QRRender.FRAMES[c.dataset.key].ratio);
    });
    document.querySelectorAll('#themeTiles canvas').forEach((c) => {
      const th = THEMES[c.dataset.key];
      if (th) {
        const pal = { ...PALETTES[th.palette] };
        QRRender.draw(c, opts({ style: th.style, frame: th.frame, colors: pal, gradient: false, width: 150, texts: { ...linkTexts(), title: th.title() } }));
        fitThumb(c, QRRender.FRAMES[th.frame].ratio);
      } else {
        QRRender.draw(c, opts({ style: 'breisel', frame: 'kaartje', colors: { ...PALETTES.naturel }, gradient: false, width: 150, texts: linkTexts() }));
        fitThumb(c, QRRender.FRAMES.kaartje.ratio);
      }
    });
    document.querySelectorAll('#themeTiles .tile').forEach((t) => t.setAttribute('aria-pressed', (t.dataset.key || null) === (S.theme || null)));
    document.querySelectorAll('#styleTiles .tile').forEach((t) => t.setAttribute('aria-pressed', t.dataset.key === S.style));
    document.querySelectorAll('#frameTiles .tile').forEach((t) => t.setAttribute('aria-pressed', t.dataset.key === S.frame));
    document.querySelectorAll('#swatches .swatch').forEach((t) => t.setAttribute('aria-pressed', t.dataset.key === S.palette));
    if (!tilesScrolled) {
      tilesScrolled = true;
      ['themeTiles', 'styleTiles', 'frameTiles', 'swatches'].forEach((id) => {
        const box = $(id), sel = box.querySelector('[aria-pressed="true"]');
        if (sel) box.scrollLeft = Math.max(0, sel.offsetLeft - box.offsetLeft - 8);
      });
    }
  }
  let tilesScrolled = false;
  function fitThumb(c, ratio) {
    if (ratio >= 1) { c.style.height = '80px'; c.style.width = 80 / ratio + 'px'; }
    else { c.style.width = '80px'; c.style.height = 80 * ratio + 'px'; }
  }

  // export at print quality; prepared ahead so the share sheet opens straight from the tap
  const EXPORT_W = 2400;
  function prepareExport() {
    const token = ++exportToken;
    exportBlob = null;
    setTimeout(() => {
      if (token !== exportToken) return;
      const c = document.createElement('canvas');
      QRRender.draw(c, opts({ width: EXPORT_W }));
      c.toBlob((b) => { if (token === exportToken) exportBlob = b; }, 'image/png');
    }, 450);
  }
  function fileName(ext) {
    const what = S.linkType === 'product' ? slug(product()?.name) || 'product' : S.linkType;
    return `qr-${what}-${S.style}-${S.frame}.${ext}`;
  }
  async function deliver(blob, name) {
    const file = new File([blob], name, { type: blob.type });
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      try {
        await navigator.share({ files: [file] });
        return 'shared';
      } catch (e) {
        if (e.name === 'AbortError') return 'cancel';
        if (e.name === 'NotAllowedError') return 'retry';
      }
    }
    try {
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = name;
      document.body.appendChild(a);
      a.click();
      setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 4000);
      return 'download';
    } catch {
      return 'fail';
    }
  }
  let toastTimer;
  function toast(msg, ms = 2600) {
    const t = $('toast');
    t.textContent = msg; t.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => (t.hidden = true), ms);
  }

  $('btnSave').addEventListener('click', async () => {
    const btn = $('btnSave');
    let blob = exportBlob;
    if (!blob) {
      btn.disabled = true;
      const c = document.createElement('canvas');
      QRRender.draw(c, opts({ width: EXPORT_W }));
      blob = await new Promise((r) => c.toBlob(r, 'image/png'));
      exportBlob = blob;
      btn.disabled = false;
    }
    const res = await deliver(blob, fileName('png'));
    if (res === 'retry') toast('Klaar. Tik nog een keer op Bewaar.');
    else if (res === 'shared') toast('Kies "Bewaar afbeelding" om hem in Foto\'s te zetten.');
    else if (res === 'download') toast('Afbeelding gedownload. Werkt dat niet, houd dan het voorbeeld ingedrukt.', 4200);
    else if (res === 'fail') toast('Opslaan lukt hier niet. Houd het voorbeeld ingedrukt om te bewaren.', 4200);
  });

  // ---------- print sheet ----------
  const A4 = { w: 2480, h: 3508, dpi: 300 };
  function sheetLayout(scale = 1) {
    const px = (cm) => (cm / 2.54) * A4.dpi * scale;
    const W = A4.w * scale, H = A4.h * scale;
    const itemW = Math.round(px(S.sheetW));
    const itemH = Math.round(itemW * QRRender.FRAMES[S.frame].ratio);
    const margin = px(1), gap = px(0.4);
    const cols = Math.max(1, Math.floor((W - 2 * margin + gap) / (itemW + gap)));
    const rows = Math.max(1, Math.floor((H - 2 * margin + gap) / (itemH + gap)));
    const gw = cols * itemW + (cols - 1) * gap, gh = rows * itemH + (rows - 1) * gap;
    return { W, H, itemW, itemH, cols, rows, x0: (W - gw) / 2, y0: (H - gh) / 2, gap, fits: itemH <= H - 2 * margin };
  }
  function drawSheet(canvas, scale) {
    const L = sheetLayout(scale);
    canvas.width = Math.round(L.W); canvas.height = Math.round(L.H);
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, canvas.width, canvas.height);
    const item = document.createElement('canvas');
    QRRender.draw(item, opts({ width: L.itemW }));
    const cut = QRRender.shapePath(S.frame, L.itemW).path;
    for (let r = 0; r < L.rows; r++) for (let c = 0; c < L.cols; c++) {
      const x = Math.round(L.x0 + c * (L.itemW + L.gap)), y = Math.round(L.y0 + r * (L.itemH + L.gap));
      if (S.cutLines) {
        // stroke the outline first, then the item covers the inner half: only the outer contour stays visible
        ctx.save(); ctx.translate(x, y); ctx.strokeStyle = '#c9c2bb'; ctx.lineWidth = Math.max(2, 5 * scale); ctx.stroke(cut); ctx.restore();
      }
      ctx.drawImage(item, x, y);
    }
    return L;
  }
  function updateSheet() {
    $('sheetWVal').textContent = String(S.sheetW).replace('.', ',') + ' cm';
    const L = drawSheet($('sheetPreview'), 0.12);
    const n = L.cols * L.rows;
    let msg = `${n} ${n === 1 ? 'stuk' : 'stuks'} per A4`;
    if (S._minCm && S.sheetW < S._minCm) msg += ` · let op: kleiner dan ${String(S._minCm).replace('.', ',')} cm scant minder goed`;
    $('sheetMeta').textContent = msg;
    $('btnMakePdf').textContent = 'Maak PDF';
    sheetPdf = null;
    store.set(KEY, S);
  }
  // vector PDF: every shape stays razor sharp at any print size; the logo is embedded once at full resolution
  const TEXT_DPI = 1800;
  function jpegBytes(src) {
    const m = /^data:image\/jpe?g;base64,(.+)$/i.exec(src || '');
    if (!m) return null;
    try {
      const bin = atob(m[1]);
      const out = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
      return out;
    } catch { return null; }
  }
  async function buildSheetPdf() {
    const F = QRRender.FRAMES[S.frame];
    const CM = 72 / 2.54, PW = 595.28, PH = 841.89;
    const U = 1000, HU = Math.round(U * F.ratio);
    const k = (S.sheetW * CM) / U; // points per drawing unit
    const iw = U * k, ih = HU * k, margin = CM, gap = 0.4 * CM;
    const cols = Math.max(1, Math.floor((PW - 2 * margin + gap) / (iw + gap)));
    const rows = Math.max(1, Math.floor((PH - 2 * margin + gap) / (ih + gap)));
    const x0 = (PW - (cols * iw + (cols - 1) * gap)) / 2, y0 = (PH - (rows * ih + (rows - 1) * gap)) / 2;

    const doc = new PDFKit.Doc();
    const bytes = jpegBytes(logoImg.src);
    if (bytes) doc.registerJpeg(logoImg, bytes, logoImg.naturalWidth, logoImg.naturalHeight);
    const surface = doc.surface((k / 72) * TEXT_DPI);
    QRRender.draw(surface, opts({ width: U }));

    const fmt = PDFKit.fmt, out = [];
    const cut = S.cutLines ? QRRender.shapePath(S.frame, U, true).path.emit() : '';
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
      const x = x0 + c * (iw + gap), top = y0 + r * (ih + gap);
      // outline first, the card covers its inner half: only a thin cut line stays visible around it
      if (cut) out.push(`q ${fmt(k)} 0 0 ${fmt(-k)} ${fmt(x)} ${fmt(PH - top)} cm 0.79 0.76 0.73 RG ${fmt(1.2 / k)} w 1 j`, cut, 'S Q');
      out.push(`q ${fmt(k)} 0 0 ${fmt(k)} ${fmt(x)} ${fmt(PH - top - ih)} cm /Fm0 Do Q`);
    }
    return doc.build({ w: PW, h: PH }, [{ name: 'Fm0', surface, width: U, height: HU }], out.join('\n'));
  }
  let sheetPdf = null;
  $('btnPrint').addEventListener('click', () => { updateSheet(); $('printDlg').showModal(); });
  $('inSheetW').addEventListener('input', (e) => { S.sheetW = +e.target.value; updateSheet(); });
  $('inCutLines').addEventListener('change', (e) => { S.cutLines = e.target.checked; updateSheet(); });
  $('btnMakePdf').addEventListener('click', async () => {
    const btn = $('btnMakePdf');
    if (sheetPdf) {
      const res = await deliver(sheetPdf, fileName('pdf'));
      if (res === 'download') toast('PDF gedownload.');
      else if (res === 'fail') toast('Downloaden lukt hier niet. Open de app via Safari of je beginscherm.', 4200);
      return;
    }
    btn.disabled = true; btn.textContent = 'Bezig...';
    await new Promise((r) => setTimeout(r, 30));
    try {
      sheetPdf = await buildSheetPdf();
    } catch (e) {
      btn.disabled = false; btn.textContent = 'Maak PDF';
      toast('PDF maken lukte niet: ' + e.message, 4200);
      return;
    }
    btn.disabled = false; btn.textContent = 'Deel PDF';
    const res = await deliver(sheetPdf, fileName('pdf'));
    if (res === 'retry') toast('PDF is klaar. Tik op Deel PDF.');
    else if (res === 'download') toast('PDF gedownload.');
  });

  // ---------- favourites ----------
  function renderFavs() {
    const box = $('favs');
    box.replaceChildren();
    $('favsEmpty').hidden = favs.length > 0;
    favs.forEach((f, i) => {
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'fav';
      b.setAttribute('aria-label', 'Laad ontwerp ' + f.name);
      const img = document.createElement('img'); img.src = f.thumb; img.alt = '';
      const sp = document.createElement('span'); sp.textContent = f.name;
      const del = document.createElement('span');
      del.className = 'del'; del.textContent = '×'; del.setAttribute('role', 'button'); del.setAttribute('aria-label', 'Verwijder ' + f.name); del.tabIndex = 0;
      b.append(img, sp, del);
      b.addEventListener('click', (e) => {
        if (e.target === del) {
          favs.splice(i, 1); store.set(FAV_KEY, favs); renderFavs(); toast('Verwijderd'); return;
        }
        const keep = { products: S.products, website: S.website, instagram: S.instagram, sheetW: S.sheetW, cutLines: S.cutLines, example: S.example };
        S = Object.assign(structuredClone(DEFAULT), f.cfg, keep);
        syncInputs(); scheduleRender(true);
        toast('Ontwerp geladen');
        window.scrollTo({ top: 0, behavior: 'smooth' });
      });
      box.append(b);
    });
  }
  $('btnFav').addEventListener('click', () => {
    const c = document.createElement('canvas');
    QRRender.draw(c, opts({ width: 220 }));
    const names = { website: 'Website', instagram: 'Instagram', product: product()?.name || 'Product', anders: 'Eigen link' };
    const cfg = structuredClone(S); delete cfg._minCm;
    favs.unshift({ name: `${names[S.linkType]} · ${QRRender.FRAMES[S.frame].name.toLowerCase()}`, cfg, thumb: c.toDataURL('image/png') });
    favs = favs.slice(0, 24);
    if (!store.set(FAV_KEY, favs)) toast('Bewaren lukt niet: het geheugen van de browser is vol.');
    else toast('Bewaard onderaan bij Bewaard');
    renderFavs();
  });

  // ---------- inputs ----------
  function tile(key, name, onClick, sub) {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'tile'; b.dataset.key = key || '';
    const c = document.createElement('canvas'); c.dataset.key = key || '';
    const s = document.createElement('span'); s.textContent = name;
    b.append(c, s);
    if (sub) { const e = document.createElement('em'); e.className = 'badge'; e.textContent = sub; b.append(e); }
    b.addEventListener('click', onClick);
    return b;
  }
  const sep = () => { const d = document.createElement('div'); d.className = 'tile-sep'; d.setAttribute('aria-hidden', 'true'); return d; };
  const byThemeOrder = (items) => items.sort((a, b) => ORDER.findIndex((o) => o.k === a[1].theme) - ORDER.findIndex((o) => o.k === b[1].theme));

  function buildTiles() {
    const th = $('themeTiles');
    th.append(tile('', 'Basis', () => applyTheme(null)));
    th.append(sep());
    ORDER.forEach(({ k, active }) => th.append(tile(k, THEMES[k].name, () => applyTheme(k), active ? 'nu' : '')));

    const st = $('styleTiles');
    const styles = Object.entries(QRRender.STYLES);
    styles.filter(([, v]) => !v.theme).forEach(([k, v]) => st.append(tile(k, v.name, () => { S.style = k; scheduleRender(true); })));
    st.append(sep());
    byThemeOrder(styles.filter(([, v]) => v.theme)).forEach(([k, v]) => st.append(tile(k, v.name, () => { S.style = k; scheduleRender(true); })));

    const fr = $('frameTiles');
    const frames = Object.entries(QRRender.FRAMES);
    const frameClick = (k) => () => { S.frame = k; syncTextSection(); scheduleRender(true); };
    frames.filter(([, v]) => !v.theme).forEach(([k, v]) => fr.append(tile(k, v.name, frameClick(k))));
    fr.append(sep());
    byThemeOrder(frames.filter(([, v]) => v.theme)).forEach(([k, v]) => fr.append(tile(k, v.name, frameClick(k))));

    const sw = $('swatches');
    const pals = Object.entries(PALETTES);
    const swatch = ([k, p]) => {
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'swatch'; b.dataset.key = k;
      const i = document.createElement('i');
      i.style.background = `radial-gradient(circle at 50% 50%, ${p.bg} 0 34%, transparent 35%), conic-gradient(${p.dot} 0 50%, ${p.pupil} 0 75%, ${p.accent} 0)`;
      const s = document.createElement('span'); s.textContent = p.name;
      b.append(i, s);
      b.addEventListener('click', () => {
        S.palette = k; S.colors = { ...p }; delete S.colors.name; delete S.colors.theme;
        syncColorInputs(); scheduleRender(true);
      });
      return b;
    };
    pals.filter(([, p]) => !p.theme).forEach((e) => sw.append(swatch(e)));
    sw.append(sep());
    byThemeOrder(pals.filter(([, p]) => p.theme)).forEach((e) => sw.append(swatch(e)));

    const ci = $('colorInputs');
    COLOR_FIELDS.forEach(([k, label]) => {
      const l = document.createElement('label'); l.className = 'color';
      const inp = document.createElement('input'); inp.type = 'color'; inp.id = 'col-' + k;
      inp.addEventListener('input', () => { S.colors[k] = inp.value; S.palette = 'eigen'; scheduleRender(true); });
      const s = document.createElement('span'); s.textContent = label;
      l.append(inp, s); ci.append(l);
    });
  }
  function applyTheme(k) {
    const t = k ? THEMES[k] : { style: 'breisel', frame: 'kaartje', palette: 'naturel' };
    S.theme = k;
    S.style = t.style; S.frame = t.frame; S.palette = t.palette;
    S.colors = { ...PALETTES[t.palette] }; delete S.colors.name; delete S.colors.theme;
    S.gradient = false;
    S.textsAuto = true;
    syncInputs();
    scheduleRender(true);
    ['styleTiles', 'frameTiles', 'swatches'].forEach((id) => {
      const box = $(id), sel = box.querySelector(`[data-key="${id === 'styleTiles' ? S.style : id === 'frameTiles' ? S.frame : S.palette}"]`);
      if (sel) box.scrollTo({ left: Math.max(0, sel.offsetLeft - box.offsetLeft - 8), behavior: 'smooth' });
    });
    if (k) toast(`${THEMES[k].name}: patroon, vorm, kleur en titel aangepast`);
  }
  function syncColorInputs() { COLOR_FIELDS.forEach(([k]) => { $('col-' + k).value = S.colors[k]; }); }

  function syncProduct() {
    const sel = $('inProduct');
    sel.replaceChildren(...S.products.map((p) => { const o = document.createElement('option'); o.value = p.id; o.textContent = p.name || '(naamloos)'; return o; }));
    if (!product() && S.products[0]) S.productId = S.products[0].id;
    sel.value = S.productId;
    const p = product();
    $('productEdit').hidden = !p;
    $('btnDelProduct').hidden = !p;
    sel.disabled = !p;
    if (p) { $('inProdName').value = p.name; $('inProdUrl').value = p.url; }
  }
  function syncPanels() {
    document.querySelectorAll('[data-panel]').forEach((el) => { el.hidden = el.dataset.panel !== S.linkType; });
    const insta = S.linkType === 'instagram';
    $('inUtm').disabled = insta;
    $('inCampaign').disabled = insta || !S.utm;
    $('utmHelp').textContent = insta
      ? 'Bij Instagram-links werkt meten niet: Instagram laat die labels weg.'
      : 'Je website-statistieken (bijv. Google Analytics of Shopify) laten dan apart zien hoeveel bezoekers via een QR-code binnenkomen, en via welk soort kaartje.';
  }
  function syncTextSection() {
    const tx = QRRender.FRAMES[S.frame].text;
    const mode = tx ? tx.mode : null;
    $('textSection').hidden = !mode;
    $('titleField').hidden = !(mode === 'card' && tx.title);
    $('line1Label').textContent = { arc: 'Tekst boven (in de rondte)', base: 'Tekst op de voet (hoofdletters)' }[mode] || 'Regel 1 (hoofdletters)';
    $('line2Label').textContent = { arc: 'Tekst onder (in de rondte)', base: 'Tweede regel op de voet' }[mode] || 'Regel 2';
    const t = texts();
    $('inTitle').value = t.title; $('inLine1').value = t.line1; $('inLine2').value = t.line2;
    $('btnAutoText').hidden = S.textsAuto;
  }
  function syncInputs() {
    document.querySelectorAll('input[name="linkType"]').forEach((r) => (r.checked = r.value === S.linkType));
    $('inWebsite').value = S.website; $('inInstagram').value = S.instagram; $('inCustom').value = S.custom;
    $('inUtm').checked = S.utm; $('inCampaign').value = S.campaign;
    $('inGradient').checked = S.gradient;
    $('inLogoSize').value = S.logoSize; $('logoSizeVal').textContent = S.logoSize + '%';
    $('inLogoRing').checked = S.logoRing;
    $('inSheetW').value = S.sheetW; $('inCutLines').checked = S.cutLines;
    syncProduct(); syncPanels(); syncTextSection(); syncColorInputs();
  }

  const onLink = () => { S.example = false; if (S.textsAuto) syncTextSection(); scheduleRender(true); };
  document.querySelectorAll('input[name="linkType"]').forEach((r) => r.addEventListener('change', () => {
    S.linkType = r.value; syncPanels(); syncTextSection(); scheduleRender(true);
  }));
  $('inWebsite').addEventListener('input', (e) => { S.website = e.target.value; onLink(); });
  $('inInstagram').addEventListener('input', (e) => { S.instagram = e.target.value; onLink(); });
  $('inCustom').addEventListener('input', (e) => { S.custom = e.target.value; onLink(); });
  $('inProduct').addEventListener('change', (e) => { S.productId = e.target.value; syncProduct(); syncTextSection(); scheduleRender(true); });
  $('inProdName').addEventListener('input', (e) => {
    const p = product(); if (!p) return;
    p.name = e.target.value;
    const o = $('inProduct').selectedOptions[0]; if (o) o.textContent = p.name || '(naamloos)';
    onLink();
  });
  $('inProdUrl').addEventListener('input', (e) => { const p = product(); if (!p) return; p.url = e.target.value; onLink(); });
  $('btnAddProduct').addEventListener('click', () => {
    const id = 'p' + Date.now().toString(36);
    S.products.push({ id, name: 'Nieuw product', url: '' });
    S.productId = id; syncProduct(); syncTextSection(); scheduleRender(true);
    $('inProdName').focus(); $('inProdName').select();
  });
  $('btnDelProduct').addEventListener('click', () => {
    S.products = S.products.filter((p) => p.id !== S.productId);
    S.productId = S.products[0]?.id || null;
    syncProduct(); syncTextSection(); scheduleRender(true);
  });
  $('inUtm').addEventListener('change', (e) => { S.utm = e.target.checked; syncPanels(); scheduleRender(true); });
  $('inCampaign').addEventListener('input', (e) => { S.campaign = e.target.value; scheduleRender(true); });
  $('inGradient').addEventListener('change', (e) => { S.gradient = e.target.checked; scheduleRender(true); });

  const onText = () => {
    S.textsAuto = false;
    S.texts = { title: $('inTitle').value, line1: $('inLine1').value, line2: $('inLine2').value };
    $('btnAutoText').hidden = false;
    scheduleRender(true);
  };
  ['inTitle', 'inLine1', 'inLine2'].forEach((id) => $(id).addEventListener('input', onText));
  $('btnAutoText').addEventListener('click', () => { S.textsAuto = true; syncTextSection(); scheduleRender(true); });

  $('inLogoSize').addEventListener('input', (e) => { S.logoSize = +e.target.value; $('logoSizeVal').textContent = S.logoSize + '%'; scheduleRender(true); });
  $('inLogoRing').addEventListener('change', (e) => { S.logoRing = e.target.checked; scheduleRender(true); });
  $('inLogoFile').addEventListener('change', async (e) => {
    const f = e.target.files[0]; if (!f) return;
    const url = URL.createObjectURL(f);
    const img = new Image();
    img.onload = () => {
      const side = Math.min(img.naturalWidth, img.naturalHeight);
      const c = document.createElement('canvas'); c.width = c.height = Math.min(1000, side);
      const ctx = c.getContext('2d');
      ctx.fillStyle = S.colors.bg; ctx.fillRect(0, 0, c.width, c.height);
      ctx.drawImage(img, (img.naturalWidth - side) / 2, (img.naturalHeight - side) / 2, side, side, 0, 0, c.width, c.height);
      const data = c.toDataURL('image/jpeg', 0.92);
      URL.revokeObjectURL(url);
      if (!store.setRaw(LOGO_KEY, data)) toast('Logo gebruikt, maar niet bewaard: browsergeheugen vol.');
      logoImg.src = data;
      $('btnLogoReset').hidden = false;
      e.target.value = '';
    };
    img.onerror = () => toast('Dit bestand kan niet als afbeelding geopend worden.');
    img.src = url;
  });
  $('btnLogoReset').addEventListener('click', () => { store.del(LOGO_KEY); loadLogo(); });

  // ---------- boot ----------
  buildTiles();
  syncInputs();
  renderFavs();
  loadLogo();
  scheduleRender(true);
  if (document.fonts && document.fonts.load) {
    Promise.all([
      document.fonts.load("400 40px 'Sacramento'"),
      document.fonts.load("600 20px 'Quicksand'"),
      document.fonts.load("500 20px 'Quicksand'"),
    ]).then(() => scheduleRender(true)).catch(() => {});
  }
  if ('serviceWorker' in navigator && !window.QRA_NO_SW && location.protocol === 'https:') {
    navigator.serviceWorker.register('sw.js').catch(() => {});
  }
  window.QRA = { opts, state: () => S, render };
})();
