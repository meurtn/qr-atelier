/* Ontwerpstudio data model: designs (cards and labels) in millimetres, elements, variants and templates. */
const Model = (() => {
  const BROWN = '#76614b', CREAM = '#f8efe8';
  const uid = (p = 'e') => p + Math.random().toString(36).slice(2, 9);
  const clone = (o) => JSON.parse(JSON.stringify(o));

  const PRESETS = [
    { name: 'Bedankkaart', w: 97, h: 149 }, { name: 'Hanglabel', w: 51, h: 79 }, { name: 'Zorglabel', w: 87.5, h: 132 },
    { name: 'Kaart met ronde hoeken', w: 104, h: 161 }, { name: 'A6 kaart', w: 105, h: 148 }, { name: 'Visitekaartje', w: 85, h: 55 },
    { name: 'Vierkant 10 cm', w: 100, h: 100 },
  ];
  // parts of the round logo (fractions of the logo image)
  const CROPS = { geheel: null, motief: [0.1, 0.13, 0.84, 0.375], woordmerk: [0.2, 0.445, 0.62, 0.3] };

  function text(o) {
    return Object.assign({ id: uid(), type: 'text', x: 10, y: 10, w: 60, h: 14, rot: 0, content: 'Tekst', font: 'Quicksand', size: 14, color: BROWN,
      align: 'center', valign: 'middle', lh: 1.2, ls: 0, bold: false, italic: false, para: 3 }, o);
  }
  const image = (o) => Object.assign({ id: uid(), type: 'image', x: 10, y: 10, w: 40, h: 40, rot: 0, asset: 'logo', crop: 'geheel', mask: 'none', fit: 'contain', opacity: 1 }, o);
  const qr = (o) => Object.assign({ id: uid(), type: 'qr', x: 10, y: 10, w: 30, h: 30, rot: 0, source: 'instagram', productId: '', url: '', style: 'klassiek',
    dot: BROWN, eye: BROWN, pupil: BROWN, logo: true, logoSize: 24, quiet: 1 }, o);
  const shape = (o) => Object.assign({ id: uid(), type: 'shape', x: 10, y: 10, w: 10, h: 10, rot: 0, kind: 'heart', fill: BROWN, stroke: BROWN, sw: 0.3, radius: 2 }, o);
  const MAKERS = { text, image, qr, shape };

  function design(o) {
    return Object.assign({ id: uid('d'), name: 'Nieuw ontwerp', w: 97, h: 149, corner: 'recht', radius: 6, snip: 8.5, hole: false, holeD: 5, holeY: 7,
      duplex: false, bg: CREAM, bgBack: CREAM, safe: 3, variants: [{ id: uid('v'), name: 'Standaard' }], front: [], back: [] }, o);
  }

  /** the value of an element for a variant (texts and QR links can differ per variant) */
  function resolve(el, variantId) {
    if (!el.vary || !el.values || !el.values[variantId]) return el;
    return Object.assign({}, el, el.values[variantId]);
  }

  // ---------- templates rebuilt from the Word examples (texts in the first person) ----------
  function templates() {
    const v = (names) => names.map((name) => ({ id: uid('v'), name }));
    const per = (vars, list, key = 'content') => Object.fromEntries(vars.map((vr, i) => [vr.id, { [key]: list[i] }]));

    const bv = v(['Kraamcadeau', 'Dommetje', 'Babykamer item', 'Decoratie item']);
    const bedank = design({
      name: 'Bedankkaart', w: 97, h: 149, duplex: true, variants: bv,
      front: [
        text({ x: 6, y: 8, w: 85, h: 24, font: 'Rage Italic', size: 24, content: 'Een klein cadeautje voor een klein wondertje', vary: true,
          values: per(bv, ['Een klein cadeautje voor een klein wondertje', 'Van draad,\nnaar Dom', '', '']) }),
        image({ x: 13.5, y: 31, w: 70, h: 70 }),
        text({ x: 2, y: 101, w: 93, h: 32, rot: -10, font: 'Rage Italic', size: 48, content: 'Welcome cutie!', vary: true,
          values: per(bv, ['Welcome cutie!', 'Enjoy!', 'Thank you', 'Thank you']) }),
      ],
      back: [
        text({ x: 6, y: 9, w: 85, h: 24, font: 'Rage Italic', size: 24, content: 'Ik ben benieuwd naar het eindresultaat!', vary: true,
          values: per(bv, ['Ik ben benieuwd naar het eindresultaat!', 'Heeft ‘ie al een leuk plekje gekregen?', 'Ik ben benieuwd naar het eindresultaat!', 'Ik ben benieuwd naar het eindresultaat!']) }),
        image({ x: 18.5, y: 36, w: 60, h: 60 }),
        text({ x: 6, y: 100, w: 85, h: 22, font: 'Rage Italic', size: 24, content: 'Tag mij in jullie kamertje!', vary: true,
          values: per(bv, ['Tag mij in jullie kamertje!', 'Tag mij, ik ben benieuwd!', 'Tag mij in jullie kamertje!', 'Tag mij, vind ik leuk!']) }),
        text({ x: 6, y: 123, w: 85, h: 9, font: 'Lucida Handwriting', size: 11, content: '@sasaa.shapes' }),
        shape({ x: 46.25, y: 134.5, w: 4.5, h: 4.5, kind: 'heart' }),
      ],
    });

    const hv = v(['QR Website', 'QR Marktplaats', 'Favoriet']);
    const hang = design({
      name: 'Hanglabel', w: 51, h: 79, corner: 'schuin', snip: 8.5, duplex: true, variants: hv,
      front: [
        image({ x: 5.5, y: 13, w: 40, h: 40 }),
        text({ x: 3, y: 55, w: 45, h: 15, font: 'Rage Italic', size: 26, content: 'Enjoy!' }),
      ],
      back: [
        text({ x: 3, y: 7, w: 45, h: 9, font: 'Rage Italic', size: 15, content: 'Benieuwd naar meer?', vary: true,
          values: per(hv, ['Benieuwd naar meer?', 'Benieuwd naar meer?', 'Welke is jouw favoriet?']) }),
        qr({ x: 8.5, y: 17, w: 34, h: 34, source: 'website', vary: true,
          values: { [hv[0].id]: { source: 'website' }, [hv[1].id]: { source: 'url', url: 'https://www.marktplaats.nl/' }, [hv[2].id]: { source: 'website' } } }),
        text({ x: 3, y: 53, w: 45, h: 6, font: 'Quicksand', size: 7, content: '@sasaa.shapes', ls: 0.05 }),
        shape({ x: 15.5, y: 62, w: 20, h: 2, kind: 'ornament', sw: 0.25 }),
        shape({ x: 23.5, y: 67, w: 4, h: 4, kind: 'heart' }),
      ],
    });

    const zv = v(['Dommetje', 'Klavertje', 'Voetjes', 'Overige items']);
    const body = (intro, how, bullets) => `${intro}\n\n**${how}**\n${bullets.map((b) => `- ${b}`).join('\n')}`;
    const sun = 'Zet hem niet in de volle zon, dit kan het draad op den duur doen verkleuren.';
    const care = 'Handle with care, zodat de vorm mooi blijft.';
    const zorg = design({
      name: 'Zorglabel', w: 87.5, h: 132, variants: zv,
      front: [
        image({ x: 23.75, y: 5, w: 40, h: 16, crop: 'motief' }),
        text({ x: 4, y: 21, w: 79.5, h: 8, font: 'Baguet Script', size: 16, bold: true, content: 'Je eigen Dommetje!', vary: true,
          values: per(zv, ['Je eigen Dommetje!', 'Bedankt voor je bestelling!', 'Bedankt voor je bestelling!', 'Bedankt voor je bestelling!']) }),
        text({ x: 4, y: 29, w: 79.5, h: 6.5, font: 'Baguet Script', size: 11, italic: true, content: 'En wa dâchie wat?!', vary: true,
          values: per(zv, ['En wa dâchie wat?!', 'Hier is jouw geluksmomentje', 'Wat leuk dat ik deze voetjes voor jullie mocht maken', 'Wat leuk dat ik deze creatie voor jullie mocht maken']) }),
        text({ x: 6, y: 37, w: 75.5, h: 71, font: 'Baguet Script', size: 11, align: 'left', valign: 'top', lh: 1.12, para: 3, vary: true,
          content: '', values: per(zv, [
            body('Dit Dommetje is met zorg en veel liefde met de hand gemaakt en bijna klaar om van te genieten op een ‘plekkie’ bij jouw thuis.', 'Zo gebruik je jouw Dommetje:',
              ['Plaats een platte hand tussen jouw Dommetje en de cirkel aan de achterzijde en buig met je andere hand het Dommetje naar voren, zodat hij rechtop kan staan.', sun, care, 'En tot slot! Zet hem goed in het zicht, zodat je er optimaal van kan genieten.']),
            body('Dit geluksklavertje is met zorg en veel liefde met de hand gemaakt en is bijna klaar om jou of iemand anders een extra steuntje in de rug te geven.', 'Zo geef je jouw klavertje een mooi plekje:',
              ['Plaats een platte hand tussen het klavertje en de cirkel aan de achterzijde en buig met je andere hand het klavertje naar voren, zodat hij rechtop kan staan.', sun, care, 'En tot slot! Geef hem een mooi plekje, zodat je er optimaal van kan genieten.']),
            body('Deze voetjes zijn met zorg en veel liefde met de hand gemaakt en bijna klaar om van te genieten of cadeau te geven.', 'Zo zorg je het beste voor deze kleine voetjes:',
              ['Plaats een platte hand tussen de voetjes en de cirkel aan de achterzijde en buig met je andere hand de voetjes naar voren, zodat ze rechtop kunnen staan.', 'Zet ze niet in de volle zon, dit kan het draad op den duur doen verkleuren.', care, 'En tot slot! Zet ze goed in het zicht, zodat je er optimaal van kan genieten.']),
            body('Deze cutie is met zorg en veel liefde met de hand gemaakt en is bijna klaar om zelf van te genieten of cadeau te geven.', 'Zo geef je jouw creatie een mooi plekje:',
              ['Hang hem aan een haakje, plaats hem op een plankje of gebruik de bijgeleverde nano tape plakrondjes om hem een leuk plekje te geven.', sun, care, 'En tot slot! Geef hem een mooi plekje, zodat je er optimaal van kan genieten.']),
          ]) }),
        text({ x: 6, y: 110, w: 54, h: 7, font: 'Baguet Script', size: 11, bold: true, content: 'Geniet van jouw Dommetje!', vary: true,
          values: per(zv, ['Geniet van jouw Dommetje!', 'Good luck!', 'Geniet van jouw voetjes!', 'Enjoy!']) }),
        image({ x: 18, y: 118.5, w: 30, h: 9, crop: 'woordmerk' }),
        qr({ x: 65.5, y: 110, w: 16, h: 16, source: 'website', quiet: 0.5, logo: false }),
      ],
    });
    zorg.front[3].content = zorg.front[3].values[zv[0].id].content;

    const thanks = design({
      name: 'Thank you-kaart', w: 104, h: 161, corner: 'rond', radius: 6,
      front: [image({ x: 17, y: 26, w: 70, h: 70 }), text({ x: 4, y: 104, w: 96, h: 30, font: 'Rage Italic', size: 48, content: 'Thank you' })],
    });
    return [bedank, hang, zorg, thanks];
  }

  function newProject() {
    return {
      version: 1, designs: templates(), assets: [],
      sheet: { rows: [], margin: 5, bleed: 2, marks: true, lines: true },
      printers: [{ id: uid('p'), name: 'HP Smart Tank 5100', flip: 'long', paper: 'Wit karton 220 g', points: [], fit: null }],
      printer: null,
    };
  }

  return { uid, clone, text, image, qr, shape, MAKERS, design, resolve, templates, newProject, PRESETS, CROPS, BROWN, CREAM };
})();
