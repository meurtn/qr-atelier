/* QR encoder (byte mode, versions 1-40, all EC levels). Based on the public QR spec (ISO 18004). */
const QREncoder = (() => {
  const ECL = { L: { ord: 0, bits: 1 }, M: { ord: 1, bits: 0 }, Q: { ord: 2, bits: 3 }, H: { ord: 3, bits: 2 } };
  const ECC_CODEWORDS_PER_BLOCK = [
    [-1, 7, 10, 15, 20, 26, 18, 20, 24, 30, 18, 20, 24, 26, 30, 22, 24, 28, 30, 28, 28, 28, 28, 30, 30, 26, 28, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30],
    [-1, 10, 16, 26, 18, 24, 16, 18, 22, 22, 26, 30, 22, 22, 24, 24, 28, 28, 26, 26, 26, 26, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28],
    [-1, 13, 22, 18, 26, 18, 24, 18, 22, 20, 24, 28, 26, 24, 20, 30, 24, 28, 28, 26, 30, 28, 30, 30, 30, 30, 28, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30],
    [-1, 17, 28, 22, 16, 22, 28, 26, 26, 24, 28, 24, 28, 22, 24, 24, 30, 28, 28, 26, 28, 30, 24, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30],
  ];
  const NUM_BLOCKS = [
    [-1, 1, 1, 1, 1, 1, 2, 2, 2, 2, 4, 4, 4, 4, 4, 6, 6, 6, 6, 7, 8, 8, 9, 9, 10, 12, 12, 12, 13, 14, 15, 16, 17, 18, 19, 19, 20, 21, 22, 24, 25],
    [-1, 1, 1, 1, 2, 2, 4, 4, 4, 5, 5, 5, 8, 9, 9, 10, 10, 11, 13, 14, 16, 17, 17, 18, 20, 21, 23, 25, 26, 28, 29, 31, 33, 35, 37, 38, 40, 43, 45, 47, 49],
    [-1, 1, 1, 2, 2, 4, 4, 6, 6, 8, 8, 8, 10, 12, 16, 12, 17, 16, 18, 21, 20, 23, 23, 25, 27, 29, 34, 34, 35, 38, 40, 43, 45, 48, 51, 53, 56, 59, 62, 65, 68],
    [-1, 1, 1, 2, 4, 4, 4, 5, 6, 8, 8, 11, 11, 16, 16, 18, 16, 19, 21, 25, 25, 25, 34, 30, 32, 35, 37, 40, 42, 45, 48, 51, 54, 57, 60, 63, 66, 70, 74, 77, 81],
  ];

  const bit = (x, i) => ((x >>> i) & 1) !== 0;

  function rawDataModules(ver) {
    let r = (16 * ver + 128) * ver + 64;
    if (ver >= 2) {
      const na = Math.floor(ver / 7) + 2;
      r -= (25 * na - 10) * na - 55;
      if (ver >= 7) r -= 36;
    }
    return r;
  }
  function dataCodewords(ver, e) {
    return Math.floor(rawDataModules(ver) / 8) - ECC_CODEWORDS_PER_BLOCK[e.ord][ver] * NUM_BLOCKS[e.ord][ver];
  }
  function rsMul(x, y) {
    let z = 0;
    for (let i = 7; i >= 0; i--) {
      z = (z << 1) ^ ((z >>> 7) * 0x11d);
      z ^= ((y >>> i) & 1) * x;
    }
    return z;
  }
  function rsDivisor(degree) {
    const res = new Array(degree).fill(0);
    res[degree - 1] = 1;
    let root = 1;
    for (let i = 0; i < degree; i++) {
      for (let j = 0; j < res.length; j++) {
        res[j] = rsMul(res[j], root);
        if (j + 1 < res.length) res[j] ^= res[j + 1];
      }
      root = rsMul(root, 0x02);
    }
    return res;
  }
  function rsRemainder(data, div) {
    const res = div.map(() => 0);
    for (const b of data) {
      const f = b ^ res.shift();
      res.push(0);
      div.forEach((c, i) => (res[i] ^= rsMul(c, f)));
    }
    return res;
  }

  function encode(text, eclName = 'H', minVersion = 1) {
    const e = ECL[eclName];
    const bytes = Array.from(new TextEncoder().encode(text));
    let ver, capBits, usedBits;
    for (ver = Math.max(1, minVersion); ver <= 40; ver++) {
      capBits = dataCodewords(ver, e) * 8;
      const ccBits = ver <= 9 ? 8 : 16;
      usedBits = 4 + ccBits + bytes.length * 8;
      if (usedBits <= capBits) break;
    }
    if (ver > 40) throw new Error('Tekst te lang voor een QR-code');
    const ccBits = ver <= 9 ? 8 : 16;
    const bb = [];
    const push = (val, len) => { for (let i = len - 1; i >= 0; i--) bb.push((val >>> i) & 1); };
    push(4, 4);
    push(bytes.length, ccBits);
    bytes.forEach((b) => push(b, 8));
    push(0, Math.min(4, capBits - bb.length));
    push(0, (8 - (bb.length % 8)) % 8);
    for (let pad = 0xec; bb.length < capBits; pad ^= 0xec ^ 0x11) push(pad, 8);
    const data = [];
    for (let i = 0; i < bb.length; i += 8) {
      let v = 0;
      for (let j = 0; j < 8; j++) v = (v << 1) | bb[i + j];
      data.push(v);
    }

    // error correction and interleaving
    const nb = NUM_BLOCKS[e.ord][ver];
    const eccLen = ECC_CODEWORDS_PER_BLOCK[e.ord][ver];
    const raw = Math.floor(rawDataModules(ver) / 8);
    const nShort = nb - (raw % nb);
    const shortLen = Math.floor(raw / nb);
    const div = rsDivisor(eccLen);
    const blocks = [];
    for (let i = 0, k = 0; i < nb; i++) {
      const dl = shortLen - eccLen + (i < nShort ? 0 : 1);
      const dat = data.slice(k, k + dl);
      k += dl;
      const ecc = rsRemainder(dat, div);
      if (i < nShort) dat.push(0);
      blocks.push(dat.concat(ecc));
    }
    const cw = [];
    for (let i = 0; i < blocks[0].length; i++) {
      blocks.forEach((blk, j) => {
        if (i !== shortLen - eccLen || j >= nShort) cw.push(blk[i]);
      });
    }

    const size = ver * 4 + 17;
    const mods = Array.from({ length: size }, () => new Array(size).fill(false));
    const kind = Array.from({ length: size }, () => new Array(size).fill(0)); // 0 data, 1 finder, 2 align, 3 other function
    const setF = (x, y, dark, k) => { mods[y][x] = dark; kind[y][x] = k; };

    for (let i = 0; i < size; i++) { setF(6, i, i % 2 === 0, 3); setF(i, 6, i % 2 === 0, 3); }
    const finder = (cx, cy) => {
      for (let dy = -4; dy <= 4; dy++) for (let dx = -4; dx <= 4; dx++) {
        const d = Math.max(Math.abs(dx), Math.abs(dy)), x = cx + dx, y = cy + dy;
        if (x >= 0 && x < size && y >= 0 && y < size) setF(x, y, d !== 2 && d !== 4, 1);
      }
    };
    finder(3, 3); finder(size - 4, 3); finder(3, size - 4);

    const alignPos = [];
    if (ver > 1) {
      const na = Math.floor(ver / 7) + 2;
      const step = ver === 32 ? 26 : Math.ceil((ver * 4 + 4) / (na * 2 - 2)) * 2;
      alignPos.push(6);
      for (let p = size - 7; alignPos.length < na; p -= step) alignPos.splice(1, 0, p);
    }
    const na = alignPos.length;
    const aligns = [];
    for (let i = 0; i < na; i++) for (let j = 0; j < na; j++) {
      if ((i === 0 && j === 0) || (i === 0 && j === na - 1) || (i === na - 1 && j === 0)) continue;
      aligns.push([alignPos[i], alignPos[j]]);
      for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++)
        setF(alignPos[i] + dx, alignPos[j] + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1, 2);
    }

    const drawFormat = (mask) => {
      const d = (e.bits << 3) | mask;
      let r = d;
      for (let i = 0; i < 10; i++) r = (r << 1) ^ ((r >>> 9) * 0x537);
      const bits = ((d << 10) | r) ^ 0x5412;
      for (let i = 0; i <= 5; i++) setF(8, i, bit(bits, i), 3);
      setF(8, 7, bit(bits, 6), 3);
      setF(8, 8, bit(bits, 7), 3);
      setF(7, 8, bit(bits, 8), 3);
      for (let i = 9; i < 15; i++) setF(14 - i, 8, bit(bits, i), 3);
      for (let i = 0; i < 8; i++) setF(size - 1 - i, 8, bit(bits, i), 3);
      for (let i = 8; i < 15; i++) setF(8, size - 15 + i, bit(bits, i), 3);
      setF(8, size - 8, true, 3);
    };
    drawFormat(0);
    if (ver >= 7) {
      let r = ver;
      for (let i = 0; i < 12; i++) r = (r << 1) ^ ((r >>> 11) * 0x1f25);
      const bits = (ver << 12) | r;
      for (let i = 0; i < 18; i++) {
        const b = bit(bits, i), a = size - 11 + (i % 3), c = Math.floor(i / 3);
        setF(a, c, b, 3); setF(c, a, b, 3);
      }
    }
    // re-mark finder separators as finder kind (they were overwritten by timing in some cells)
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      const inTL = x < 8 && y < 8, inTR = x >= size - 8 && y < 8, inBL = x < 8 && y >= size - 8;
      if (inTL || inTR || inBL) kind[y][x] = 1;
    }

    // codewords
    let i = 0;
    for (let right = size - 1; right >= 1; right -= 2) {
      if (right === 6) right = 5;
      for (let vert = 0; vert < size; vert++) for (let j = 0; j < 2; j++) {
        const x = right - j, up = ((right + 1) & 2) === 0, y = up ? size - 1 - vert : vert;
        if (kind[y][x] === 0 && i < cw.length * 8) { mods[y][x] = bit(cw[i >>> 3], 7 - (i & 7)); i++; }
      }
    }
    // format area cells that are part of the finder zone must not be masked; track function cells separately
    const isFunc = (x, y) => kind[y][x] !== 0;

    const maskFn = [
      (x, y) => (x + y) % 2 === 0, (x, y) => y % 2 === 0, (x) => x % 3 === 0, (x, y) => (x + y) % 3 === 0,
      (x, y) => (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0, (x, y) => ((x * y) % 2) + ((x * y) % 3) === 0,
      (x, y) => (((x * y) % 2) + ((x * y) % 3)) % 2 === 0, (x, y) => (((x + y) % 2) + ((x * y) % 3)) % 2 === 0,
    ];
    const applyMask = (m) => {
      for (let y = 0; y < size; y++) for (let x = 0; x < size; x++)
        if (!isFunc(x, y) && maskFn[m](x, y)) mods[y][x] = !mods[y][x];
    };
    const penalty = () => {
      let p = 0;
      const line = (get) => {
        let run = 1;
        for (let k = 1; k <= size; k++) {
          if (k < size && get(k) === get(k - 1)) run++;
          else { if (run >= 5) p += 3 + (run - 5); run = 1; }
        }
        for (let k = 0; k + 11 <= size; k++) {
          let s = '';
          for (let t = 0; t < 11; t++) s += get(k + t) ? '1' : '0';
          if (s === '10111010000' || s === '00001011101') p += 40;
        }
      };
      for (let y = 0; y < size; y++) line((x) => mods[y][x]);
      for (let x = 0; x < size; x++) line((y) => mods[y][x]);
      let dark = 0;
      for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
        if (mods[y][x]) dark++;
        if (x < size - 1 && y < size - 1) {
          const c = mods[y][x];
          if (c === mods[y][x + 1] && c === mods[y + 1][x] && c === mods[y + 1][x + 1]) p += 3;
        }
      }
      const total = size * size;
      p += Math.ceil(Math.abs(dark * 20 - total * 10) / total - 1) * 10;
      return p;
    };
    let best = 0, bestP = Infinity;
    for (let m = 0; m < 8; m++) {
      applyMask(m); drawFormat(m);
      const pp = penalty();
      if (pp < bestP) { bestP = pp; best = m; }
      applyMask(m);
    }
    applyMask(best); drawFormat(best);
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      const inTL = x < 8 && y < 8, inTR = x >= size - 8 && y < 8, inBL = x < 8 && y >= size - 8;
      if (inTL || inTR || inBL) kind[y][x] = 1;
    }
    return { size, version: ver, mask: best, modules: mods, kind, aligns };
  }
  return { encode };
})();

/* Minimal vector PDF writer with a Canvas-2D compatible drawing context.
   QRRender.draw() runs unchanged on it: shapes become real vector paths, the logo is embedded once at its
   full source resolution, and text is rasterised at print resolution. Every copy on the sheet reuses one
   Form XObject, so the file stays small and every copy is identical. */
