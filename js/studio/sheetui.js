/* Printvel and Printer tabs of the Ontwerpstudio. */
const SheetUI = (() => {
  const $ = (id) => document.getElementById(id);
  const P = () => Studio.project;
  const h = (tag, props = {}, ...kids) => {
    const n = document.createElement(tag);
    Object.entries(props).forEach(([k, v]) => {
      if (k === 'class') n.className = v; else if (k.startsWith('on')) n.addEventListener(k.slice(2), v);
      else if (v !== undefined && v !== null && v !== false) n.setAttribute(k, v === true ? '' : v);
    });
    kids.flat().forEach((k) => { if (k != null && k !== false) n.append(k.nodeType ? k : document.createTextNode(k)); });
    return n;
  };
  const fmt = (v, d = 1) => String(Math.round(v * 10 ** d) / 10 ** d).replace('.', ',');
  const printer = () => P().printers.find((p) => p.id === P().printer) || P().printers[0];
  const designOf = (id) => P().designs.find((d) => d.id === id);
  const changed = () => { Studio.changed('sheet'); render(); };

  // ---------- printvel ----------
  function rowsPanel() {
    const box = $('sheetRows');
    box.replaceChildren();
    const s = P().sheet, L = Sheet.layout(P());
    s.rows.forEach((r, i) => {
      const d = designOf(r.designId);
      if (!d) return;
      const placed = L.rows.filter((R) => R.row === r);
      const n = placed.length ? placed[0].n : 0;
      const dsel = h('select', { class: 'in', onchange: (e) => { r.designId = e.target.value; r.variant = ''; changed(); rowsPanel(); } },
        ...P().designs.map((x) => h('option', { value: x.id, selected: x.id === r.designId }, x.name)));
      const vsel = h('select', { class: 'in', onchange: (e) => { r.variant = e.target.value; changed(); } },
        ...d.variants.map((v) => h('option', { value: v.id, selected: v.id === r.variant }, v.name)),
        d.variants.length > 1 ? h('option', { value: 'mix', selected: r.variant === 'mix' }, 'Afwisselend') : null);
      box.append(h('div', { class: 'rowcard' },
        h('div', { class: 'row' }, h('b', { class: 'grow' }, `Rij ${i + 1}`),
          h('button', { type: 'button', class: 'btn sm', title: 'Omhoog', onclick: () => { if (i) { s.rows.splice(i - 1, 0, s.rows.splice(i, 1)[0]); changed(); rowsPanel(); } } }, '↑'),
          h('button', { type: 'button', class: 'btn sm', title: 'Omlaag', onclick: () => { if (i < s.rows.length - 1) { s.rows.splice(i + 1, 0, s.rows.splice(i, 1)[0]); changed(); rowsPanel(); } } }, '↓'),
          h('button', { type: 'button', class: 'btn sm danger', title: 'Rij verwijderen', onclick: () => { s.rows.splice(i, 1); changed(); rowsPanel(); } }, '×')),
        dsel, d.variants.length > 1 ? vsel : null,
        h('div', { class: 'grid3' },
          h('label', { class: 'fld' }, h('span', {}, 'Per rij'), h('input', { class: 'in', type: 'number', min: 0, max: 20, value: r.per || 0, title: '0 = zoveel als past', oninput: (e) => { r.per = Math.max(0, parseInt(e.target.value, 10) || 0); changed(); } })),
          h('label', { class: 'fld' }, h('span', {}, 'Rijen'), h('input', { class: 'in', type: 'number', min: 1, max: 20, value: r.repeat || 1, oninput: (e) => { r.repeat = Math.max(1, parseInt(e.target.value, 10) || 1); changed(); } })),
          h('label', { class: 'tog' }, h('input', { type: 'checkbox', checked: !!r.rotate, onchange: (e) => { r.rotate = e.target.checked; changed(); rowsPanel(); } }), h('span', {}, 'Gedraaid'))),
        h('small', { class: 'muted' }, `${n} per rij · ${fmt(r.rotate ? d.h : d.w)} × ${fmt(r.rotate ? d.w : d.h)} mm${d.duplex ? ' · dubbelzijdig' : ''}`)));
    });
    if (!s.rows.length) box.append(h('p', { class: 'hint' }, 'Nog leeg. Voeg een rij toe, bijvoorbeeld twee bedankkaarten, en vul de rest op met hanglabels.'));
    const fillSel = $('fillDesign');
    fillSel.replaceChildren(...P().designs.map((x) => h('option', { value: x.id }, x.name)));
    const ed = Editor.D();
    if (ed) fillSel.value = ed.id;
  }

  function addRow(designId) {
    P().sheet.rows.push({ id: Model.uid('r'), designId, variant: '', per: 0, repeat: 1, rotate: false });
    changed(); rowsPanel();
  }
  function fillRest() {
    const d = designOf($('fillDesign').value);
    if (!d) return;
    const L = Sheet.layout(P()), s = P().sheet;
    const avail = Sheet.A4.w - 2 * s.margin;
    const opt = [false, true].map((rot) => {
      const iw = rot ? d.h : d.w, ih = rot ? d.w : d.h;
      const per = Math.floor((avail + 1e-6) / iw), rows = Math.floor((L.free + 1e-6) / ih);
      return { rot, per, rows, total: per * rows };
    }).sort((a, b) => b.total - a.total)[0];
    if (!opt.total) { Studio.toast('Daar is geen ruimte meer voor.'); return; }
    s.rows.push({ id: Model.uid('r'), designId: d.id, variant: '', per: 0, repeat: opt.rows, rotate: opt.rot });
    changed(); rowsPanel();
    Studio.toast(`${opt.total} × ${d.name} toegevoegd${opt.rot ? ' (gedraaid)' : ''}`);
  }

  function pageCanvas(cv, painter, maxH) {
    const dpr = window.devicePixelRatio || 1, z = maxH / Sheet.A4.h;
    cv.style.width = Sheet.A4.w * z + 'px'; cv.style.height = Sheet.A4.h * z + 'px';
    cv.width = Math.round(Sheet.A4.w * z * dpr); cv.height = Math.round(Sheet.A4.h * z * dpr);
    const ctx = cv.getContext('2d');
    ctx.setTransform(dpr * z, 0, 0, dpr * z, 0, 0);
    ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, Sheet.A4.w, Sheet.A4.h);
    const m = P().sheet.margin;
    ctx.save(); ctx.setLineDash([2, 1.5]); ctx.strokeStyle = 'rgba(47,125,225,0.35)'; ctx.lineWidth = 0.3;
    ctx.strokeRect(m, m, Sheet.A4.w - 2 * m, Sheet.A4.h - 2 * m); ctx.restore();
    painter(ctx, z * dpr);
  }

  function render() {
    if (Studio.S.tab !== 'printvel') return;
    const L = Sheet.layout(P()), pr = printer();
    const stage = $('sheetStage');
    const maxH = Math.max(300, Math.min(stage.clientHeight - 70, (stage.clientWidth / (L.duplex ? 2 : 1) - 60) * (297 / 210)));
    pageCanvas($('pgFront'), (ctx, px) => Sheet.paint(ctx, P(), L, 'front', Studio.env({ pxPerMm: px }), pr), maxH);
    $('pgBackWrap').hidden = !L.duplex;
    if (L.duplex) pageCanvas($('pgBack'), (ctx, px) => Sheet.paint(ctx, P(), L, 'back', Studio.env({ pxPerMm: px }), pr), maxH);
    // summary
    const sum = $('sheetSummary');
    sum.replaceChildren();
    const counts = {};
    L.items.forEach((it) => { const v = it.d.variants.find((x) => x.id === it.variantId); const k = `${it.d.name}${it.d.variants.length > 1 ? ': ' + v.name : ''}`; counts[k] = (counts[k] || 0) + 1; });
    Object.entries(counts).forEach(([k, n]) => sum.append(h('div', { class: 'row' }, h('span', { class: 'grow' }, k), h('b', {}, String(n)))));
    if (!L.items.length) sum.append(h('p', { class: 'hint' }, 'Nog niets op het vel.'));
    sum.append(h('p', { class: L.fits ? 'hint' : 'warn' }, L.fits ? `Nog ${fmt(Math.max(0, L.free))} mm vrij onderaan.` : `Past niet: ${fmt(-L.free)} mm te hoog. Haal een rij weg of zet minder rijen.`));
    const steps = $('printSteps');
    steps.replaceChildren();
    if (L.duplex) {
      if (!pr.fit) steps.append(h('p', { class: 'warn' }, `${pr.name} is nog niet uitgelijnd. Print eerst het kalibratievel bij Printer en uitlijning, dan sluiten voor- en achterkant precies aan.`));
      steps.append(h('ol', {},
        h('li', {}, 'Print alleen pagina 1, op 100% (niet passend maken).'),
        h('li', {}, `Leg het vel terug zoals bij het kalibratievel: omgedraaid over de ${pr.flip === 'short' ? 'korte' : 'lange'} kant.`),
        h('li', {}, 'Print pagina 2.'),
        h('li', {}, 'Snijden: eerst de lange lijnen die over het hele vel lopen, dan per strook. Schuine hoeken knip je langs het dunne lijntje.')));
    } else {
      steps.append(h('ol', {}, h('li', {}, 'Print op 100% (niet passend maken).'), h('li', {}, 'Snijden: eerst de lange lijnen die over het hele vel lopen, dan per strook.')));
    }
  }

  async function makePdf() {
    const L = Sheet.layout(P());
    if (!L.items.length) { Studio.toast('Het vel is nog leeg.'); return; }
    const btn = $('btnSheetPdf');
    btn.disabled = true; btn.textContent = 'Bezig...';
    try {
      await Studio.fontsInUse();
      const pr = printer(), env = Studio.env({ isPdf: true, pxPerMm: 1200 / 25.4 });
      const pages = [(ctx) => Sheet.paint(ctx, P(), L, 'front', env, pr)];
      if (L.duplex) pages.push((ctx) => Sheet.paint(ctx, P(), L, 'back', env, pr));
      const blob = await Sheet.pdf(pages, images());
      const name = [...new Set(L.items.map((it) => it.d.name))].join('-').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
      Studio.download(blob, `printvel-${name || 'ontwerp'}.pdf`);
    } catch (e) { console.error(e); Studio.toast('PDF maken lukte niet: ' + e.message, 5000); }
    btn.disabled = false; btn.textContent = 'Maak PDF';
  }
  function images() {
    const list = [Studio.logo()];
    Studio.assets().forEach((a) => list.push(a));
    return list;
  }

  // ---------- printer and alignment ----------
  function printerPanel() {
    const box = $('printerView');
    box.replaceChildren();
    const pr = printer();
    pr.readings = pr.readings || [];
    const save = () => { Studio.changed('printer'); };
    const profSel = h('select', { class: 'in', onchange: (e) => { P().printer = e.target.value; save(); printerPanel(); } },
      ...P().printers.map((p) => h('option', { value: p.id, selected: p.id === pr.id }, p.name)));
    box.append(h('section', { class: 'card' }, h('h3', {}, 'Printer'),
      h('div', { class: 'grid3' },
        h('label', { class: 'fld' }, h('span', {}, 'Profiel'), profSel),
        h('label', { class: 'fld' }, h('span', {}, 'Naam'), h('input', { class: 'in', value: pr.name, oninput: (e) => { pr.name = e.target.value; save(); } })),
        h('label', { class: 'fld' }, h('span', {}, 'Papier'), h('input', { class: 'in', value: pr.paper, oninput: (e) => { pr.paper = e.target.value; save(); } }))),
      h('label', { class: 'fld' }, h('span', {}, 'Hoe draai je het vel om voor de achterkant?'),
        h('select', { class: 'in', onchange: (e) => { pr.flip = e.target.value; pr.fit = null; pr.readings = []; save(); printerPanel(); } },
          h('option', { value: 'long', selected: pr.flip !== 'short' }, 'Over de lange kant, zoals een bladzijde in een boek'),
          h('option', { value: 'short', selected: pr.flip === 'short' }, 'Over de korte kant, zoals een kalender'))),
      h('div', { class: 'tools' },
        h('button', { type: 'button', class: 'btn sm', onclick: () => { const p = Object.assign(Model.clone(pr), { id: Model.uid('p'), name: pr.name + ' (ander papier)', fit: null, readings: [] }); P().printers.push(p); P().printer = p.id; save(); printerPanel(); } }, '+ Profiel voor ander papier'),
        P().printers.length > 1 ? h('button', { type: 'button', class: 'btn sm danger', onclick: () => { if (!confirm(`Profiel "${pr.name}" verwijderen?`)) return; P().printers = P().printers.filter((x) => x !== pr); P().printer = P().printers[0].id; save(); printerPanel(); } }, 'Verwijder profiel') : null)));

    box.append(h('section', { class: 'card' }, h('h3', {}, '1. Kalibratievel printen'),
      h('p', {}, 'Elke printer legt het vel bij de tweede keer net iets anders in. Met dit vel meet je dat precies op, daarna corrigeert de studio de achterkant automatisch.'),
      h('ol', {},
        h('li', {}, 'Print pagina 1 op 100% op het papier dat je echt gebruikt.'),
        h('li', {}, 'Prik met een speld precies door het midden van de 5 kruisjes.'),
        h('li', {}, 'Leg het vel terug zoals je altijd doet en print pagina 2.'),
        h('li', {}, 'Lees aan de achterkant per nummer af waar het gaatje in het raster zit.')),
      h('div', { class: 'tools' },
        h('button', { type: 'button', class: 'btn primary', onclick: () => calPdf(false) }, 'Kalibratievel (PDF)'),
        pr.fit ? h('button', { type: 'button', class: 'btn', onclick: () => calPdf(true) }, 'Controlevel met correctie (PDF)') : null)));

    const tbl = h('table', { class: 'readings' }, h('tr', {}, h('th', {}, 'Gaatje'), h('th', {}, 'Horizontaal (mm), rechts is plus'), h('th', {}, 'Verticaal (mm), omlaag is plus')));
    Sheet.CAL_POINTS.forEach((_, i) => {
      const r = pr.readings[i] || {};
      const inp = (k) => h('input', { class: 'in', type: 'number', step: 0.25, value: r[k] == null ? '' : r[k], placeholder: '0',
        oninput: (e) => { pr.readings[i] = Object.assign({}, pr.readings[i], { [k]: e.target.value === '' ? null : parseFloat(e.target.value) }); save(); result(); } });
      tbl.append(h('tr', {}, h('td', {}, String(i + 1)), h('td', {}, inp('dx')), h('td', {}, inp('dy'))));
    });
    const basis = h('select', { class: 'in', onchange: (e) => { pr.basis = e.target.value; save(); result(); } },
      h('option', { value: 'cal', selected: pr.basis !== 'check' }, 'het kalibratievel (zonder correctie)'),
      pr.fit ? h('option', { value: 'check', selected: pr.basis === 'check' }, 'het controlevel (met de huidige correctie)') : null);
    box.append(h('section', { class: 'card' }, h('h3', {}, '2. Metingen invullen'),
      h('label', { class: 'fld' }, h('span', {}, 'Mijn metingen komen van'), basis), tbl,
      h('p', { class: 'hint' }, 'Een hokje in het raster is 0,5 mm. Een kwart millimeter schatten mag. Vul minstens gaatje 1 in; met alle vijf meet de studio ook een scheve invoer.'),
      h('div', { id: 'calResult' })));
    result();
  }
  function result() {
    const pr = printer(), box = $('calResult');
    if (!box) return;
    box.replaceChildren();
    const based = pr.basis === 'check' && pr.fit ? pr.fit : null;
    const f = Sheet.fit(pr, pr.readings || [], based);
    if (pr.fit) {
      const a = Math.atan2(pr.fit[1], pr.fit[0]) * 180 / Math.PI;
      const c = PDFKit.apply(pr.fit, 105, 148.5);
      box.append(h('p', { class: 'ok' }, `Huidige correctie: ${fmt(c[0] - 105, 2)} mm horizontaal, ${fmt(c[1] - 148.5, 2)} mm verticaal, ${fmt(a, 2)}° gedraaid.`));
    }
    if (!f) { box.append(h('p', { class: 'hint' }, 'Nog geen metingen.')); return; }
    box.append(h('p', {}, `Gemeten: ${fmt(f.shift[0], 2)} mm horizontaal en ${fmt(f.shift[1], 2)} mm verticaal${f.n > 1 ? `, ${fmt(f.angle, 2)}° gedraaid, schaal ${fmt(f.scale * 100, 2)}%` : ''}.`));
    if (f.n > 1 && f.residual > 0.6) box.append(h('p', { class: 'warn' }, `De metingen sluiten niet goed op elkaar aan (tot ${fmt(f.residual, 1)} mm verschil). Kijk de getallen en de plus- en mintekens nog even na.`));
    if (Math.abs(f.scale - 1) > 0.01) box.append(h('p', { class: 'warn' }, 'De gemeten schaal wijkt meer dan 1% af. Print je wel op 100%?'));
    box.append(h('div', { class: 'tools' }, h('button', { type: 'button', class: 'btn primary', onclick: () => {
      pr.fit = f.M; pr.readings = []; pr.basis = 'check'; Studio.changed('printer'); printerPanel();
      Studio.toast('Correctie opgeslagen. Print het controlevel om het te checken.');
    } }, pr.fit && based ? 'Correctie bijwerken' : 'Correctie opslaan'),
    pr.fit ? h('button', { type: 'button', class: 'btn danger', onclick: () => { if (!confirm('Correctie wissen?')) return; pr.fit = null; pr.basis = 'cal'; Studio.changed('printer'); printerPanel(); } }, 'Correctie wissen') : null));
  }
  async function calPdf(check) {
    const pr = printer();
    try {
      await Fonts.ensure(['Quicksand']);
      const blob = await Sheet.pdf([(ctx) => Sheet.paintCalFront(ctx, pr), (ctx) => Sheet.paintCalBack(ctx, pr, check ? pr.fit : null)], []);
      pr.basis = check ? 'check' : 'cal'; pr.readings = []; Studio.changed('printer'); printerPanel();
      Studio.download(blob, check ? 'controlevel.pdf' : 'kalibratievel.pdf');
    } catch (e) { Studio.toast('PDF maken lukte niet: ' + e.message, 5000); }
  }

  function init() {
    $('btnAddRow').addEventListener('click', () => addRow((Editor.D() || P().designs[0]).id));
    $('btnFill').addEventListener('click', fillRest);
    $('btnSheetPdf').addEventListener('click', makePdf);
    $('btnClearSheet').addEventListener('click', () => { if (!P().sheet.rows.length || !confirm('Alle rijen weghalen?')) return; P().sheet.rows = []; changed(); rowsPanel(); });
    [['shMargin', 'margin'], ['shBleed', 'bleed']].forEach(([id, k]) => $(id).addEventListener('input', (e) => { const v = parseFloat(e.target.value); if (!isNaN(v)) { P().sheet[k] = Math.max(0, v); changed(); rowsPanel(); } }));
    [['shMarks', 'marks'], ['shLines', 'lines']].forEach(([id, k]) => $(id).addEventListener('change', (e) => { P().sheet[k] = e.target.checked; changed(); }));
    $('shPrinter').addEventListener('change', (e) => { P().printer = e.target.value; changed(); });
    const sync = () => {
      const s = P().sheet;
      $('shMargin').value = s.margin; $('shBleed').value = s.bleed; $('shMarks').checked = s.marks; $('shLines').checked = s.lines;
      $('shPrinter').replaceChildren(...P().printers.map((p) => h('option', { value: p.id, selected: p.id === P().printer }, p.name)));
    };
    Studio.on('tab', () => { if (Studio.S.tab === 'printvel') { sync(); rowsPanel(); render(); } if (Studio.S.tab === 'printer') printerPanel(); });
    Studio.on('load', () => { sync(); });
    Studio.on('fonts', () => render());
    window.addEventListener('resize', () => render());
  }
  return { init, render, makePdf };
})();
