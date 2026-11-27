/* Fonts for the Ontwerpstudio: open-licence fonts bundled with the app, plus your own font files
   (for example Rage Italic) that you load once. Your own files stay in this browser only. */
const Fonts = (() => {
  const BUNDLED = [
    { name: 'Quicksand', cat: 'Strak' }, { name: 'Nunito', cat: 'Strak' }, { name: 'Josefin Sans', cat: 'Strak' },
    { name: 'Playfair Display', cat: 'Klassiek' },
    { name: 'Sacramento', cat: 'Sierlijk' }, { name: 'Great Vibes', cat: 'Sierlijk' }, { name: 'Parisienne', cat: 'Sierlijk' },
    { name: 'Allura', cat: 'Sierlijk' }, { name: 'Pinyon Script', cat: 'Sierlijk' }, { name: 'Dancing Script', cat: 'Sierlijk' },
    { name: 'Yesteryear', cat: 'Kwast' }, { name: 'Kaushan Script', cat: 'Kwast' }, { name: 'Mr Dafoe', cat: 'Kwast' }, { name: 'Damion', cat: 'Kwast' },
    { name: 'Caveat', cat: 'Handschrift' }, { name: 'Amatic SC', cat: 'Handschrift' },
  ];
  // the fonts from your Word examples; until loaded, the studio shows a look-alike
  const WANTED = [
    // Windows Settings calls Rage Italic just "Rage"; Word uses "Rage Italic"
    { name: 'Rage Italic', aliases: ['Rage'], fallback: 'Yesteryear', where: 'Ophalen van deze pc (in Windows heet hij "Rage")' },
    { name: 'Lucida Handwriting', aliases: ['Lucida Handwriting Italic'], fallback: 'Caveat', where: 'C:\\Windows\\Fonts\\LHANDW.TTF' },
    { name: 'Baguet Script', fallback: 'Dancing Script', where: 'Office-lettertype: %LOCALAPPDATA%\\Microsoft\\FontCache\\4\\CloudFonts\\Baguet Script' },
  ];
  let user = []; // { key, family, style, weight, file }
  const listeners = [];
  const onChange = (fn) => listeners.push(fn);
  const changed = () => listeners.forEach((fn) => fn());

  // ---------- read the family name from a TrueType/OpenType file ----------
  function readNames(buf) {
    const v = new DataView(buf);
    let base = 0;
    const tag = String.fromCharCode(v.getUint8(0), v.getUint8(1), v.getUint8(2), v.getUint8(3));
    if (tag === 'ttcf') base = v.getUint32(12);
    if (tag === 'wOFF' || tag === 'wOF2') return null;
    const numTables = v.getUint16(base + 4);
    let nameOff = -1;
    for (let i = 0; i < numTables; i++) {
      const r = base + 12 + i * 16;
      const t = String.fromCharCode(v.getUint8(r), v.getUint8(r + 1), v.getUint8(r + 2), v.getUint8(r + 3));
      if (t === 'name') nameOff = v.getUint32(r + 8);
    }
    if (nameOff < 0) return null;
    const count = v.getUint16(nameOff + 2), strOff = nameOff + v.getUint16(nameOff + 4);
    const found = {};
    for (let i = 0; i < count; i++) {
      const r = nameOff + 6 + i * 12;
      const platform = v.getUint16(r), lang = v.getUint16(r + 4), id = v.getUint16(r + 6), len = v.getUint16(r + 8), off = v.getUint16(r + 10);
      if (![1, 2, 4, 16, 17].includes(id)) continue;
      let s = '';
      if (platform === 3 || platform === 0) {
        for (let k = 0; k < len; k += 2) s += String.fromCharCode(v.getUint16(strOff + off + k));
      } else if (platform === 1) {
        for (let k = 0; k < len; k++) s += String.fromCharCode(v.getUint8(strOff + off + k));
      } else continue;
      const score = (platform === 3 ? 2 : 1) + (lang === 0x409 || lang === 0 ? 1 : 0);
      if (!found[id] || found[id].score < score) found[id] = { s, score };
    }
    const fam = (found[16] || found[1] || {}).s, sub = ((found[17] || found[2] || {}).s || 'Regular');
    const g = (id) => (found[id] ? found[id].s.trim() : '');
    // every name the font is known by (Word uses id 1, Windows Settings and Chrome often id 16)
    const all = [g(1), g(4), g(16), `${g(1)} ${g(2)}`, `${g(16)} ${g(17)}`].map((x) => x.trim().toLowerCase()).filter(Boolean);
    return fam ? { family: fam.trim(), sub: sub.trim(), all } : null;
  }

  /** the Word font this font file or local font is, by any of its names */
  // compared without spaces, hyphens or case, so "Rage", "Rage Italic", "Rage-Italic" and "RageItalic" all match
  const norm = (x) => String(x || '').toLowerCase().replace(/[^a-z0-9]/g, '');
  const wantedFor = (names) => {
    const n = names.map(norm).filter(Boolean);
    return WANTED.find((w) => [w.name, ...(w.aliases || [])].some((a) => n.includes(norm(a))));
  };

  async function register(rec) {
    const face = new FontFace(rec.family, rec.data, { style: rec.style, weight: String(rec.weight) });
    await face.load();
    document.fonts.add(face);
  }

  async function addData(data, filename) {
    const names = readNames(data);
    if (!names) throw new Error(`${filename} is geen leesbaar lettertypebestand (gebruik .ttf of .otf)`);
    const sub = names.sub.toLowerCase();
    const w = wantedFor(names.all);
    const family = w ? w.name : names.family;
    const rec = {
      key: `${family}|${names.sub}`, family, sub: names.sub, data, file: filename,
      style: /italic|oblique/.test(sub) && !w ? 'italic' : 'normal',
      weight: /bold|black|heavy/.test(sub) ? 700 : 400,
    };
    await register(rec);
    await Store.put('fonts', rec.key, rec);
    user = user.filter((u) => u.key !== rec.key).concat(rec);
    changed();
    return rec.family;
  }

  async function addFiles(files) {
    const out = [], errors = [];
    for (const f of files) {
      try { out.push(await addData(await f.arrayBuffer(), f.name)); } catch (e) { errors.push(e.message); }
    }
    return { added: out, errors };
  }

  /** Local Font Access API (Edge/Chrome on the pc): finds the Word fonts among the installed fonts */
  const canQueryLocal = () => 'queryLocalFonts' in window;
  async function fromComputer() {
    const fonts = await window.queryLocalFonts();
    const namesOf = (f) => [f.family, f.fullName, f.postscriptName, `${f.family} ${f.style}`];
    const hits = fonts.filter((f) => wantedFor(namesOf(f)));
    const added = [], problems = [];
    for (const f of hits) {
      try { added.push(await addData(await (await f.blob()).arrayBuffer(), f.postscriptName)); } catch (e) { problems.push(`${f.fullName}: ${e.message}`); }
    }
    // for the message: what this pc offers that looks like a missing Word font
    const missing = WANTED.filter((w) => !families().includes(w.name));
    const similar = fonts.filter((f) => missing.some((w) => norm(namesOf(f).join(' ')).includes(norm(w.name).slice(0, 4))))
      .map((f) => f.fullName).filter((v, i, a) => a.indexOf(v) === i).slice(0, 8);
    return { added: [...new Set(added)], missing: missing.map((w) => w.name), similar, problems, total: fonts.length };
  }

  async function remove(key) {
    await Store.del('fonts', key);
    user = user.filter((u) => u.key !== key);
    changed();
  }

  async function init() {
    try { user = (await Store.all('fonts')) || []; } catch { user = []; }
    for (const rec of user) { try { await register(rec); } catch { /* broken file */ } }
  }

  const families = () => [...new Set(user.map((u) => u.family))];
  const has = (name) => BUNDLED.some((b) => b.name === name) || families().includes(name);
  const fallbackOf = (name) => (WANTED.find((w) => w.name === name) || {}).fallback;
  /** CSS font-family value with a look-alike fallback when your own font is not loaded */
  function css(name) {
    const fb = fallbackOf(name);
    return `"${name}"${fb ? `, "${fb}"` : ''}, "Quicksand", sans-serif`;
  }
  const shown = (name) => (has(name) ? name : fallbackOf(name) || 'Quicksand');
  async function ensure(names) {
    const list = [...new Set(names.flatMap((n) => [n, fallbackOf(n)]).filter(Boolean))];
    await Promise.all(list.flatMap((n) => ['400', 'bold', 'italic 400'].map((w) => document.fonts.load(`${w} 20px "${n}"`).catch(() => null))));
  }
  function groups() {
    const g = [];
    const mine = families();
    const wantedMissing = WANTED.filter((w) => !mine.includes(w.name)).map((w) => w.name);
    if (mine.length || wantedMissing.length) g.push({ label: 'Jouw lettertypes', items: [...mine, ...wantedMissing] });
    ['Sierlijk', 'Kwast', 'Handschrift', 'Strak', 'Klassiek'].forEach((cat) => g.push({ label: cat, items: BUNDLED.filter((b) => b.cat === cat).map((b) => b.name) }));
    return g;
  }

  return { init, addFiles, fromComputer, canQueryLocal, remove, css, has, shown, ensure, groups, onChange, WANTED, BUNDLED, user: () => user };
})();
