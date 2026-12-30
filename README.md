# Abhijit S. · CRT Terminal Portfolio

Minimalist vintage IBM 5151-inspired green phosphor terminal portfolio — built with vanilla ES modules, Three.js r180 (vendored locally), self-hosted SIL OFL 1.1 fonts, and an interactive `[ TUNE ]` drawer.

Live preview: https://crt-portfolio-preview.abhijit-svsk05.workers.dev

## Run locally

```bash
python3 -X utf8 preview.py
```

Open `http://127.0.0.1:8766/`. Click **`TUNE`** (bottom-left matte label on desktop, bottom control bar on phones) to adjust bezel thickness, knobs/badge toggle, green phosphor palettes, font pairings/per-role sizes, and portrait filters. Add `?dev=1` to reveal developer checkpoints, GPU driver details, and JSON config export (**Copy Config**).

## Pixel companion

The [portfolio](http://127.0.0.1:8766/) starts with the pixel character in Flat Sharp mode.
Open [Character](http://127.0.0.1:8766/?opening) to try the four designs and **Preview journey**.
On phones, open **TUNE** first. **Start** closes the drawer and replays the opening.
Tap the character for a reaction, or tap a speech bubble to dismiss it.
At Contact, drag the globe or tap to center Kerala.

**Opening size** and **Scroll size** set the preferred sizes. The character starts at 100 px
and shrinks toward 54 px on desktop by default. Its preferred position is 88.38% across and
78.3% down the glass. The layout can shrink it further, move it, or omit a bubble when space
is tight. Long messages appear in shorter phrases on phones. Adjust the path, activities, dialogue
and motion under **Character**. System reduced motion takes priority.

For manual placement, open **TUNE → Elements** and switch **Edit** on. Drag the racer
or the corner grips on the cards, Contact and portrait. Width and minimum height are also
adjustable from the drawer. The content can grow taller than the minimum. Close the drawer
to edit at full size. Saved preferences survive a reload, which turns editing off so touch
scrolling works normally. **Unpin Character** enables automatic placement. Checking the pin
box again restores the preferred coordinates. The car is a separate optional element.

Use **↩ CP3** to compare the previous Möbius layout. **Opening** also offers other drawings
and **CP2 original**. Curved 3D and CP1 retain their original presentation without a companion.
The preview link uses Flat Sharp and separate monitor settings. Opening and character choices
are shared between both URLs in this browser and included in **Copy Config**.
The character is drawn in code. Optional portrait uploads stay in page memory.

## Run verification suite

With the preview running, use `python -X utf8 tests/verify_companion.py` and `python -X utf8 tests/verify_opening.py`.
The other checks start their own temporary loopback servers.

```powershell
python -X utf8 tests\verify_content.py --quiet
python -X utf8 tests\verify_placement.py --quiet
python -X utf8 tests\verify_racer_poses.py --quiet
python -X utf8 tests\verify_elements.py --quiet
python -X utf8 tests\verify_crt.py --quiet
```

## Content and layout

Edit `src/data.js` for the profile, education, interests, project write-ups, archive, skills and contact details. The displayed evaluation numbers in `src/photo.js` refer to the same project snapshot. Update them alongside the project copy. `assets/portrait.png` is the pre-graded public portrait (pixel-for-pixel copy of the selected local crop; falls back to the archival silhouette if missing), and only `assets/Abhijit-S.pdf` is allowed as a public PDF. Keep original uncropped photos and private résumé drafts out of the web folder. `.gitignore` ignores all `*.pdf` files except `assets/Abhijit-S.pdf` (`!assets/Abhijit-S.pdf`).

In Flat Sharp, open **TUNE → Elements → Edit**, close the drawer and scroll to **Off the Clock**. Drag a tile into open space or over another tile to trade places. Drag its lower corner to resize. Use the arrow keys to move a focused tile and Shift + arrows to resize it. The drawer provides spacing, snap and reset controls. Layouts are local to the browser and separate for narrow and wide boards. Edit mode ends on reload. Tap tiles with Edit off to see their captions. Press `/` or click `>_` for terminal commands.

For a static preview, stage only `index.html`, `styles.css`, `src/`, `assets/` and `vendor/`. Never publish the workspace root, backups, docs, tests or reports.
