/* Ontwerpstudio: shared state, saving, links from the QR-atelier, tabs and start-up. */
const Studio = (() => {
  const $ = (id) => document.getElementById(id);
  const S = {
    project: null, assets: new Map(), logo: { img: null, jpeg: null }, qrCache: new Map(), listeners: {},
  };

  // ---------- links (shared with the QR-atelier on the same site) ----------
  function links() {
    let st = null;
    try { st = JSON.parse(localStorage.getItem('qra.state.v1')); } catch { st = null; }
    const own = st && !st.example;
    const handle = ((own && st.instagram) || 'sasaa.shapes').trim().replace(/^@/, '').replace(/^https?:\/\/(www\.)?instagram\.com\//i, '').replace(/[/?#].*$/, '');
    const norm = (u) => { u = (u || '').trim(); if (!u) return ''; if (/^[a-z][a-z0-9+.-]*:/i.test(u)) return u; return 'https://' + u; };
    return {
      instagram: handle ? 'https://instagram.com/' + handle : '',
      website: norm((own && st.website) || 'https://sasaa-shapes.nl'),
      products: ((st && st.products) || []).map((p) => ({ id: p.id, name: p.name, url: norm(p.url) })),
      norm,
    };
  }
  function linkFor(el) {
    const L = links();
    if (el.source === 'instagram') return L.instagram;
    if (el.source === 'website') return L.website;
    if (el.source === 'product') { const p = L.products.find((x) => x.id === el.productId); return p ? p.url : ''; }
    return L.norm(el.url);
  }
  function qrFor(url) {
    if (!S.qrCache.has(url)) S.qrCache.set(url, QREncoder.encode(url, 'H'));
    return S.qrCache.get(url);
  }
  function env(o = {}) {
    return Object.assign({
      isPdf: false, pxPerMm: 4, print: false, holeColor: '#e7ded4',
      asset: (id) => (id === 'logo' ? S.logo : S.assets.get(id)), link: linkFor, qrFor, logoImg: S.logo.img,
    }, o);
  }

  // ---------- assets ----------
  function loadImage(src) {
    return new Promise((resolve, reject) => { const im = new Image(); im.onload = () => resolve(im); im.onerror = reject; im.src = src; });
  }
  async function blobToAsset(rec) {
    const url = URL.createObjectURL(rec.blob);
    const img = await loadImage(url);
    let jpeg = null;
    if (/jpe?g/i.test(rec.mime)) jpeg = new Uint8Array(await rec.blob.arrayBuffer());
    S.assets.set(rec.id, { img, jpeg, name: rec.name, mime: rec.mime });
  }
  async function addImageFile(file) {
    const id = Model.uid('a');
    const rec = { id, name: file.name.replace(/\.[^.]+$/, ''), mime: file.type || 'image/png', blob: file };
    await Store.put('assets', id, rec);
    await blobToAsset(rec);
    S.project.assets.push({ id, name: rec.name, mime: rec.mime });
    changed('assets');
    return id;
  }

  // ---------- saving ----------
  let saveTimer = null, folderTimer = null, folder = 'none';
  function changed(kind = 'design') {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(save, 350);
    if (folder === 'granted') { clearTimeout(folderTimer); folderTimer = setTimeout(saveFolder, 1500); }
    emit(kind);
  }
  async function save() {
    S.project.savedAt = Date.now();
    try { await Store.put('kv', 'project', S.project); setStatus(); } catch (e) { setStatus('Opslaan in de browser mislukt: ' + e.message); }
  }
  async function saveFolder() {
    try {
      await Store.writeFile('studio.json', JSON.stringify(S.project, null, 1));
      for (const a of S.project.assets) {
        const ext = /png/i.test(a.mime) ? 'png' : 'jpg';
        const path = `afbeeldingen/${a.id}.${ext}`;
        if (!(await Store.fileExists(path))) {
          const rec = await Store.get('assets', a.id);
          if (rec) await Store.writeFile(path, rec.blob);
        }
      }
      setStatus();
    } catch (e) { folder = 'prompt'; setStatus(); }
  }
  async function loadFromFolder() {
    const text = await Store.readFile('studio.json');
    if (!text) return false;
    let p;
    try { p = JSON.parse(text); } catch { return false; }
    if (S.project && (S.project.savedAt || 0) >= (p.savedAt || 0)) return false;
    for (const a of p.assets || []) {
      if (await Store.get('assets', a.id)) continue;
      const ext = /png/i.test(a.mime) ? 'png' : 'jpg';
      const blob = await Store.readFile(`afbeeldingen/${a.id}.${ext}`, true);
      if (blob) await Store.put('assets', a.id, { id: a.id, name: a.name, mime: a.mime, blob });
    }
    S.project = p;
    return true;
  }
  function setStatus(msg) {
    const el = $('saveState'), btn = $('btnFolder');
    if (!el) return;
    if (msg) { el.textContent = msg; return; }
    if (!Store.folderSupported()) { el.textContent = 'Bewaard in deze browser'; btn.hidden = true; return; }
    if (folder === 'granted') { el.textContent = `Bewaard in map ${Store.folderName()}`; btn.hidden = true; }
    else if (folder === 'prompt') { el.textContent = 'Bewaard in deze browser'; btn.hidden = false; btn.textContent = 'Map weer toestaan'; }
    else { el.textContent = 'Bewaard in deze browser'; btn.hidden = false; btn.textContent = 'Map koppelen'; }
  }
  async function folderButton() {
    try {
      if (folder === 'prompt') {
        if (await Store.regrant()) { folder = 'granted'; if (await loadFromFolder()) await afterLoad(); else saveFolder(); }
      } else {
        const name = await Store.linkFolder();
        folder = 'granted';
        if (await loadFromFolder()) await afterLoad(); else await saveFolder();
        toast(`Gekoppeld: ${name}`);
      }
    } catch (e) { if (e.name !== 'AbortError') toast('Koppelen lukte niet: ' + e.message); }
    setStatus();
  }

  // ---------- events ----------
  // ---------- light / dark: automatic (follows Windows), light or dark, remembered in this browser ----------
  const THEMES = [
    { id: 'auto', label: 'Automatisch', icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="8"/><path d="M12 4a8 8 0 0 1 0 16z" fill="currentColor"/></svg>' },
    { id: 'light', label: 'Licht', icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M2 12h2M20 12h2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>' },
    { id: 'dark', label: 'Donker', icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z"/></svg>' },
  ];
  function themeNow() { try { const t = localStorage.getItem('qra.studio.theme'); return THEMES.some((x) => x.id === t) ? t : 'auto'; } catch { return 'auto'; } }
  function applyTheme(id) {
    if (id === 'auto') delete document.documentElement.dataset.theme; else document.documentElement.dataset.theme = id;
    try { if (id === 'auto') localStorage.removeItem('qra.studio.theme'); else localStorage.setItem('qra.studio.theme', id); } catch { /* private window */ }
    const t = THEMES.find((x) => x.id === id), btn = $('btnTheme');
    btn.innerHTML = `${t.icon}<span>${t.label}</span>`;
    btn.title = 'Kleur van de studio: automatisch volgt Windows. Klik om te wisselen.';
    emit('tab'); // canvases use the stage colour, so draw them again
  }
  function initTheme() {
    // the button may be missing while the browser still holds an older studio.html: make it here then
    if (!$('btnTheme')) {
      const b = document.createElement('button');
      b.type = 'button'; b.id = 'btnTheme'; b.className = 'btn sm theme';
      const bar = document.querySelector('.bar'), at = $('saveState');
      if (bar) bar.insertBefore(b, at && at.parentNode === bar ? at : null);
      else return;
    }
    const saved = themeNow();
    if (saved !== 'auto') document.documentElement.dataset.theme = saved;
    applyTheme(saved);
    $('btnTheme').addEventListener('click', () => {
      const i = THEMES.findIndex((x) => x.id === themeNow());
      applyTheme(THEMES[(i + 1) % THEMES.length].id);
    });
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    if (mq.addEventListener) mq.addEventListener('change', () => { if (themeNow() === 'auto') emit('tab'); });
  }

  function on(kind, fn) { (S.listeners[kind] = S.listeners[kind] || []).push(fn); }
  function emit(kind) { (S.listeners[kind] || []).concat(S.listeners['*'] || []).forEach((fn) => fn(kind)); }

  let toastTimer;
  function toast(msg, ms = 2800) {
    const t = $('toast');
    t.textContent = msg; t.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => (t.hidden = true), ms);
  }
  function download(blob, name) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = name;
    document.body.appendChild(a); a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 4000);
  }

  function tab(name) {
    document.querySelectorAll('.tabs button').forEach((b) => b.setAttribute('aria-selected', b.dataset.tab === name));
    document.querySelectorAll('[data-view]').forEach((v) => { v.hidden = v.dataset.view !== name; });
    S.tab = name;
    emit('tab');
  }

  async function fontsInUse() {
    const names = new Set(['Quicksand']);
    S.project.designs.forEach((d) => [...d.front, ...d.back].forEach((el) => { if (el.type === 'text') names.add(el.font); }));
    await Fonts.ensure([...names]);
  }

  async function afterLoad() {
    S.assets.clear();
    for (const a of S.project.assets || []) {
      const rec = await Store.get('assets', a.id).catch(() => null);
      if (rec) { try { await blobToAsset(rec); } catch { /* unreadable image */ } }
    }
    await fontsInUse();
    emit('load');
  }

  /** the logo without its cream square, so it blends into any card colour (soft edges are kept) */
  function knockout(img) {
    const w = img.naturalWidth, h = img.naturalHeight, c = document.createElement('canvas');
    c.width = w; c.height = h;
    const ctx = c.getContext('2d');
    ctx.drawImage(img, 0, 0);
    const id = ctx.getImageData(0, 0, w, h), px = id.data;
    const bg = [0, 0, 0];
    [[2, 2], [w - 3, 2], [2, h - 3], [w - 3, h - 3]].forEach(([x, y]) => { const i = (y * w + x) * 4; bg[0] += px[i] / 4; bg[1] += px[i + 1] / 4; bg[2] += px[i + 2] / 4; });
    for (let i = 0; i < px.length; i += 4) {
      const dr = px[i] - bg[0], dg = px[i + 1] - bg[1], db = px[i + 2] - bg[2];
      const a = Math.max(0, Math.min(1, (Math.sqrt(dr * dr + dg * dg + db * db) - 7) / 38));
      if (a <= 0) { px[i] = bg[0]; px[i + 1] = bg[1]; px[i + 2] = bg[2]; px[i + 3] = 0; continue; }
      px[i] = bg[0] + dr / a; px[i + 1] = bg[1] + dg / a; px[i + 2] = bg[2] + db / a; px[i + 3] = a * 255;
    }
    ctx.putImageData(id, 0, 0);
    // inner part without the circle line, for the parts of the logo (motif, name)
    const inner = document.createElement('canvas');
    inner.width = w; inner.height = h;
    const ic = inner.getContext('2d');
    ic.beginPath(); ic.arc(w / 2, h / 2, w * 0.452, 0, Math.PI * 2); ic.clip();
    ic.drawImage(c, 0, 0);
    // the heart motif alone: everything above the name (the pompom hangs a little lower on the right)
    const motif = document.createElement('canvas');
    motif.width = w; motif.height = h;
    const mc = motif.getContext('2d');
    mc.beginPath(); mc.moveTo(0, 0); mc.lineTo(w, 0); mc.lineTo(w, h * 0.5); mc.lineTo(w * 0.79, h * 0.5); mc.lineTo(w * 0.79, h * 0.443); mc.lineTo(0, h * 0.443); mc.closePath(); mc.clip();
    mc.drawImage(inner, 0, 0);
    return { img: c, inner, motif };
  }

  async function boot() {
    initTheme();
    await Fonts.init();
    const logoJpeg = await loadImage(window.QRA_DEFAULT_LOGO);
    const k = knockout(logoJpeg);
    S.logo.img = k.img; S.logo.inner = k.inner; S.logo.motif = k.motif;
    S.logo.jpeg = null;
    S.project = (await Store.get('kv', 'project').catch(() => null)) || Model.newProject();
    if (!S.project.printer) S.project.printer = S.project.printers[0].id;
    folder = Store.folderSupported() ? await Store.folderState() : 'none';
    if (folder === 'granted') await loadFromFolder();
    await afterLoad();
    setStatus();
    document.querySelectorAll('.tabs button').forEach((b) => b.addEventListener('click', () => tab(b.dataset.tab)));
    $('btnFolder').addEventListener('click', folderButton);
    Fonts.onChange(async () => { await fontsInUse(); emit('fonts'); });
    Editor.init();
    SheetUI.init();
    tab('ontwerpen');
    if (!S.project.savedAt) save();
  }

  return {
    get project() { return S.project; }, set project(p) { S.project = p; },
    S, env, links, linkFor, qrFor, changed, on, emit, toast, download, addImageFile, boot, tab, fontsInUse,
    assets: () => S.assets, logo: () => S.logo,
  };
})();

window.addEventListener('DOMContentLoaded', () => Studio.boot().catch((e) => {
  console.error(e);
  const t = document.getElementById('toast');
  if (t) { t.textContent = 'Opstarten mislukt: ' + e.message; t.hidden = false; }
}));
