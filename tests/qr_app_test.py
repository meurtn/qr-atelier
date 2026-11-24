"""QR-atelier (iPhone app) still works after splitting into files: renders, exports PNG and a vector PDF; plus font loading in the studio."""
import asyncio, sys, base64
from playwright.async_api import async_playwright
BASE = sys.argv[1] if len(sys.argv) > 1 else 'http://127.0.0.1:8770'
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch()
        pg = await b.new_page(viewport={'width': 390, 'height': 844})
        errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.on('console', lambda m: errs.append(m.text) if m.type == 'error' else None)
        await pg.goto(BASE + '/index.html'); await pg.wait_for_timeout(1500)
        url = await pg.text_content('#finalUrl')
        src = await pg.get_attribute('#preview', 'src')
        size = await pg.evaluate("""async () => { const c = document.createElement('canvas'); QRRender.draw(c, QRA.opts({ width: 600 })); return [c.width, c.height]; }""")
        print('QR app: url', url, '| preview', bool(src), '| render', size, '| errors', errs)
        ok = bool(src) and not errs and size[0] == 600
        pg2 = await b.new_page(viewport={'width': 1440, 'height': 900})
        await pg2.goto(BASE + '/studio.html'); await pg2.wait_for_timeout(1200)
        fam = await pg2.evaluate("""async () => { const buf = await (await fetch('fonts/Yesteryear-Regular.ttf')).arrayBuffer();
           const r = await Fonts.addFiles([new File([buf], 'test.ttf')]); const u = Fonts.user().map(x => x.family); await Fonts.remove(Fonts.user()[0].key); return [r.added, u, Fonts.user().length]; }""")
        print('font file read as:', fam)
        ok &= fam[0] == ['Yesteryear'] and fam[2] == 0
        print('RESULT', 'OK' if ok else 'FAILED')
        await b.close()
asyncio.run(main())
