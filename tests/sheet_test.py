"""Print-sheet test: builds a real PDF, checks it with qpdf, and verifies that every back lands exactly
behind its front (also for rotated rows and both ways of turning the sheet). Also checks the calibration fit."""
import asyncio, sys, base64, subprocess, json
import numpy as np, cv2
from playwright.async_api import async_playwright
BASE = sys.argv[1] if len(sys.argv) > 1 else 'http://127.0.0.1:8770'
OUT = sys.argv[2] if len(sys.argv) > 2 else '/tmp'

SETUP = """(flip) => {
  const P = Studio.project;
  const d = Model.design({ name: 'Test', w: 50, h: 70, duplex: true, bg: '#f8efe8', bgBack: '#f8efe8',
    front: [Model.shape({ kind: 'circle', x: 6, y: 10, w: 4, h: 4, fill: '#ff0000', sw: 0 })],
    back:  [Model.shape({ kind: 'circle', x: 50 - 6 - 4, y: 10, w: 4, h: 4, fill: '#ff0000', sw: 0 })] });
  P.designs.push(d);
  const bed = P.designs.find(x => x.name === 'Bedankkaart');
  P.sheet.rows = [ { id: 'r1', designId: bed.id, variant: 'mix', per: 0, repeat: 1, rotate: false },
                   { id: 'r2', designId: d.id, variant: '', per: 0, repeat: 1, rotate: true },
                   { id: 'r3', designId: d.id, variant: '', per: 3, repeat: 1, rotate: false } ];
  const pr = P.printers[0]; pr.flip = flip; pr.fit = null;
  return { L: (() => { const L = Sheet.layout(P); return { n: L.items.length, fits: L.fits, free: L.free, items: L.items.map(i => [i.d.name, i.x, i.y, i.w, i.h, i.rot]) }; })() };
}"""
PDF = """async () => {
  const P = Studio.project, L = Sheet.layout(P), pr = P.printers[0];
  const env = Studio.env({ isPdf: true, pxPerMm: 1200 / 25.4 });
  const blob = await Sheet.pdf([(c) => Sheet.paint(c, P, L, 'front', env, pr), (c) => Sheet.paint(c, P, L, 'back', env, pr)], [Studio.logo()]);
  const b = new Uint8Array(await blob.arrayBuffer()); let s = ''; for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode.apply(null, b.subarray(i, i + 0x8000));
  return btoa(s);
}"""
CAL = """() => {
  // simulate a printer that places the back 1.2 mm right, 0.8 mm up and 0.3 degree turned
  const pr = { flip: 'long' };
  const a = 0.3 * Math.PI / 180, T = [Math.cos(a), Math.sin(a), -Math.sin(a), Math.cos(a), 0, 0];
  const c = [105, 148.5], Tc = PDFKit.apply(T, c[0], c[1]); T[4] = 1.2 + c[0] - Tc[0]; T[5] = -0.8 + c[1] - Tc[1];
  const Phi = Sheet.flipMatrix('long');
  const readings = Sheet.CAL_POINTS.map(p => { const n = PDFKit.apply(Phi, p[0], p[1]); const g = PDFKit.apply(T, n[0], n[1]); return { dx: n[0] - g[0], dy: n[1] - g[1] }; });
  const f = Sheet.fit(pr, readings, null);
  // with the correction, where does back content end up physically?
  let worst = 0;
  for (const p of [[10,10],[200,10],[10,287],[200,287],[105,148.5]]) { const q = PDFKit.apply(T, ...PDFKit.apply(f.M, p[0], p[1])); worst = Math.max(worst, Math.hypot(q[0]-p[0], q[1]-p[1])); }
  // second round: check sheet printed with correction, read again, refine
  const readings2 = Sheet.CAL_POINTS.map(p => { const n = PDFKit.apply(Phi, p[0], p[1]); const g = PDFKit.apply(T, ...PDFKit.apply(f.M, n[0], n[1])); return { dx: n[0] - g[0], dy: n[1] - g[1] }; });
  const f2 = Sheet.fit(pr, readings2, f.M);
  let worst2 = 0;
  for (const p of [[10,10],[200,10],[10,287],[200,287],[105,148.5]]) { const q = PDFKit.apply(T, ...PDFKit.apply(f2.M, p[0], p[1])); worst2 = Math.max(worst2, Math.hypot(q[0]-p[0], q[1]-p[1])); }
  return { shift: f.shift, angle: f.angle, worst, worst2 };
}"""

def dots(img):
    b, g, r = img[:, :, 0].astype(int), img[:, :, 1].astype(int), img[:, :, 2].astype(int)
    m = ((r > 200) & (g < 80) & (b < 80)).astype(np.uint8)
    n, lab, stats, cent = cv2.connectedComponentsWithStats(m)
    return sorted([tuple(c) for c, s in zip(cent[1:], stats[1:]) if s[4] > 20])

async def main():
    async with async_playwright() as p:
        br = await p.chromium.launch()
        ok = True
        for flip in ['long', 'short']:
            pg = await br.new_page(viewport={'width': 1440, 'height': 900})
            errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
            await pg.goto(BASE + '/studio.html'); await pg.wait_for_timeout(1200)
            res = await pg.evaluate(SETUP, flip)
            print(flip, 'layout:', res['L']['n'], 'items, fits', res['L']['fits'], 'free', round(res['L']['free'], 1))
            pdf = base64.b64decode(await pg.evaluate(PDF))
            path = f'{OUT}/sheet_{flip}.pdf'; open(path, 'wb').write(pdf)
            chk = subprocess.run(['qpdf', '--check', path], capture_output=True, text=True).stdout.strip().splitlines()[-1]
            subprocess.run(['pdftoppm', '-r', '300', '-png', path, f'{OUT}/sheet_{flip}'], check=True)
            front = cv2.imread(f'{OUT}/sheet_{flip}-1.png'); back = cv2.imread(f'{OUT}/sheet_{flip}-2.png')
            # physically turn the back over: long edge = mirror left-right, short edge = mirror top-bottom
            behind = cv2.flip(back, 1 if flip == 'long' else 0)
            f, bk = dots(front), dots(behind)
            px = 25.4 / 300
            dist = [min(np.hypot(a[0] - b[0], a[1] - b[1]) for b in bk) * px for a in f] if bk else [99]
            worst = max(dist)
            print(f'  pdf: {len(pdf)//1024} kB, qpdf: {chk}')
            print(f'  red dots front {len(f)}, behind {len(bk)}, worst offset {worst:.3f} mm')
            ok &= len(f) == len(bk) and worst < 0.1
            if flip == 'long':
                if errs: print('  errors', errs)
                cal = await pg.evaluate(CAL)
                print(f"  calibration: measured shift {cal['shift'][0]:.2f}/{cal['shift'][1]:.2f} mm, angle {cal['angle']:.3f}; after correction worst {cal['worst']:.3f} mm, after check round {cal['worst2']:.4f} mm")
                ok &= cal['worst'] < 0.05 and cal['worst2'] < 0.01
                await pg.evaluate("() => Studio.tab('printvel')"); await pg.wait_for_timeout(600)
                await pg.screenshot(path=f'{OUT}/studio_sheet.png')
            await pg.close()
        print('RESULT', 'OK' if ok else 'FAILED')
        await br.close()
asyncio.run(main())
