"""Smoke test of the Ontwerpstudio: loads, renders all templates, reports text overflow and errors."""
import asyncio, sys, json
from playwright.async_api import async_playwright
BASE = sys.argv[1] if len(sys.argv) > 1 else 'http://127.0.0.1:8770'
OUT = sys.argv[2] if len(sys.argv) > 2 else '/tmp'
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch()
        pg = await b.new_page(viewport={'width': 1440, 'height': 900})
        errs = []
        pg.on('pageerror', lambda e: errs.append('pageerror: ' + str(e)))
        pg.on('console', lambda m: errs.append('console: ' + m.text) if m.type == 'error' else None)
        await pg.goto(BASE + '/studio.html'); await pg.wait_for_timeout(1500)
        info = await pg.evaluate("""() => Studio.project.designs.map(d => {
            Editor.state.designId = d.id; Editor.render();
            const res = { name: d.name, variants: d.variants.length, warn: [] };
            for (const v of d.variants) { Editor.state.variants[d.id] = v.id; Editor.render();
              for (const side of ['front','back']) for (const [id, i] of Object.entries(Editor.state.info[side] || {})) if (i.overflow || i.small || i.nolink) res.warn.push(`${v.name}/${side}: ${JSON.stringify(i)}`); }
            return res; })""")
        for i in info: print(i)
        await pg.evaluate("() => { Editor.state.designId = Studio.project.designs[0].id; Editor.state.variants = {}; Editor.render(); }")
        await pg.screenshot(path=OUT + '/studio_editor.png')
        print('errors:', errs)
        await b.close()
asyncio.run(main())
