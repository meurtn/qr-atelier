# QR-atelier

Two tools on one GitHub Pages site, plain HTML/CSS/JS without a build step:

- `index.html`: the QR-atelier for the iPhone (QR codes with the SaSaa Shapes logo, print sheet).
- `studio.html`: the Ontwerpstudio for the laptop (cards and labels in mm, front and back, print sheets with cut marks, printer calibration for double-sided printing).

## Files

- `js/qr.js` QR encoder, `js/render.js` QR designs and frames (draws on canvas or into the PDF context), `js/pdf.js` vector PDF writer with a Canvas-2D compatible context, `js/logo.js` the logo as data URL, `js/app.js` the QR-atelier app.
- `js/studio/`: `store.js` (IndexedDB and linked folder), `fonts.js` (bundled and own fonts), `model.js` (designs, templates), `draw.js` (draws a card side in mm, same code for screen and PDF), `sheet.js` (sheet layout, back-side mirroring, calibration fit, PDF), `editor.js`, `sheetui.js`, `main.js`.
- `fonts/`: open-licence fonts (OFL, licences in `fonts/licenses`). Never add the user's own Office fonts (Rage Italic, Lucida Handwriting, Baguet Script) to the repo; they are loaded in the browser only.
- `ontwerpen/` (created by the studio when a folder is linked): `studio.json` plus `afbeeldingen/`.

## Rules

- UI texts in Dutch, first person singular ("ik", "mijn"), no em dashes anywhere.
- After every change raise `VERSION` in `sw.js` and add new files to its `SHELL` list.
- Studio colours only via the tokens in `css/studio.css`; the dark values are set twice there (system setting and `data-theme="dark"`, chosen with the button in the header). Card and sheet canvases keep their real print colours.

## Tests

Requires Python with playwright (Chromium), opencv-python, numpy, plus qpdf and poppler-utils.

```
python3 -m http.server 8770            # in the repo folder
python3 tests/qr_app_test.py   http://127.0.0.1:8770
python3 tests/smoke_studio.py  http://127.0.0.1:8770 /tmp
python3 tests/interact_test.py http://127.0.0.1:8770 /tmp
python3 tests/sheet_test.py    http://127.0.0.1:8770 /tmp   # PDF valid, backs exactly behind fronts, calibration fit
python3 tests/render_templates.py http://127.0.0.1:8770 /tmp  # PNG per template for a visual check
```
