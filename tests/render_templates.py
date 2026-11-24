"""Renders every template (all variants, both sides) to PNG files at 8 px/mm for a visual check."""
import asyncio, sys, base64
from playwright.async_api import async_playwright
BASE = sys.argv[1] if len(sys.argv) > 1 else 'http://127.0.0.1:8770'
OUT = sys.argv[2] if len(sys.argv) > 2 else '/tmp'
JS = """() => Studio.project.designs.flatMap(d => d.variants.flatMap(v => (d.duplex ? ['front','back'] : ['front']).map(side => {
  const z = 8, c = document.createElement('canvas'); c.width = Math.round(d.w * z); c.height = Math.round(d.h * z);
  const ctx = c.getContext('2d'); ctx.scale(z, z);
  StudioDraw.drawSide(ctx, d, side, v.id, Studio.env({ pxPerMm: z }));
  return [d.name + '_' + v.name + '_' + side, c.toDataURL()]; })))"""
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(); pg = await b.new_page()
        await pg.goto(BASE + '/studio.html'); await pg.wait_for_timeout(1500)
        for name, url in await pg.evaluate(JS):
            open(f"{OUT}/t_{name.replace(' ', '_')}.png", 'wb').write(base64.b64decode(url.split(',')[1]))
        await b.close()
asyncio.run(main())
