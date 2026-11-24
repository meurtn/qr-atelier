"""Editor interaction test: select, drag with snapping, nudge with arrows, rotate, add text, undo; plus the calibration PDF."""
import asyncio, sys, base64, subprocess
from playwright.async_api import async_playwright
BASE = sys.argv[1] if len(sys.argv) > 1 else 'http://127.0.0.1:8770'
OUT = sys.argv[2] if len(sys.argv) > 2 else '/tmp'
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(); pg = await b.new_page(viewport={'width': 1440, 'height': 900})
        errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
        await pg.goto(BASE + '/studio.html'); await pg.wait_for_timeout(1200)
        ok = True
        # thank-you card: single sided, two elements
        await pg.evaluate("() => { const d = Studio.project.designs.find(x => x.name === 'Thank you-kaart'); Editor.state.designId = d.id; Editor.state.zoom = 0; Editor.render(); }")
        st = await pg.evaluate("() => { const d = Editor.D(); const r = document.getElementById('cvFront').getBoundingClientRect(); return { z: Editor.state.z, left: r.left, top: r.top, el: d.front[1] }; }")
        z, el = st['z'], st['el']
        cx = st['left'] + (9 + el['x'] + el['w'] / 2) * z; cy = st['top'] + (9 + el['y'] + el['h'] / 2) * z
        await pg.mouse.move(cx, cy); await pg.mouse.down(); await pg.mouse.move(cx + 3 * z, cy + 2 * z, steps=5); await pg.mouse.up()
        after = await pg.evaluate("() => Editor.D().front[1]")
        print('drag text: x', el['x'], '->', after['x'], ' y', el['y'], '->', after['y'], '(snaps to centre line when close)')
        await pg.keyboard.press('ArrowRight'); await pg.keyboard.press('Shift+ArrowDown')
        after2 = await pg.evaluate("() => Editor.D().front[1]")
        print('nudge: x', after['x'], '->', after2['x'], ' y', after['y'], '->', after2['y'])
        ok &= abs(after2['x'] - after['x'] - 0.5) < 1e-6 and abs(after2['y'] - after['y'] - 5) < 1e-6
        # rotate via the handle
        hx = st['left'] + (9 + after2['x'] + after2['w'] / 2) * z; hy = st['top'] + (9 + after2['y']) * z - 20
        await pg.mouse.move(hx, hy); await pg.mouse.down(); await pg.mouse.move(hx + 40, hy - 2, steps=6); await pg.mouse.up()
        rot = await pg.evaluate("() => Editor.D().front[1].rot")
        print('rotate:', rot)
        ok &= rot != 0
        # add text via the button and type in the panel
        await pg.click('[data-add=text]'); await pg.wait_for_timeout(100)
        await pg.fill('#pText', 'Met liefde gemaakt'); await pg.wait_for_timeout(100)
        n = await pg.evaluate("() => [Editor.D().front.length, Editor.D().front.at(-1).content]")
        print('add text:', n)
        ok &= n == [3, 'Met liefde gemaakt']
        await pg.keyboard.press('Escape'); await pg.keyboard.press('Escape')
        for _ in range(5): await pg.keyboard.press('Control+z')
        back = await pg.evaluate("() => [Editor.D().front.length, Editor.D().front[1].rot, Editor.D().front[1].x]")
        print('after undo:', back)
        ok &= back[0] == 2 and back[1] == el['rot'] and abs(back[2] - el['x']) < 1e-6
        # calibration pdf
        b64 = await pg.evaluate("""async () => { const pr = Studio.project.printers[0];
          const blob = await Sheet.pdf([(c) => Sheet.paintCalFront(c, pr), (c) => Sheet.paintCalBack(c, pr, null)], []);
          const u = new Uint8Array(await blob.arrayBuffer()); let s=''; for (let i=0;i<u.length;i+=0x8000) s += String.fromCharCode.apply(null, u.subarray(i,i+0x8000)); return btoa(s); }""")
        open(OUT + '/cal.pdf', 'wb').write(base64.b64decode(b64))
        subprocess.run(['pdftoppm', '-r', '60', '-png', OUT + '/cal.pdf', OUT + '/cal'], check=True)
        print('errors', errs)
        print('RESULT', 'OK' if ok and not errs else 'FAILED')
        await b.close()
asyncio.run(main())
