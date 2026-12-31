# Abhijit S. — Portfolio

My personal portfolio designed like a vintage IBM 5151 green-phosphor CRT terminal.

**Live site:** https://portfolio.abhijit-svsk05.workers.dev

## What’s inside

- **Vintage CRT monitor:** Compact phones use a lightweight CSS frame with touch controls. Desktop screens add a Three.js bezel and rotary knobs after the text loads.
- **Scroll-synced typing:** Text types out as you scroll down and deletes smoothly as you scroll back up.
- **Interactive touches:** Pixel companion, clickable skill proofs, draggable **Off the Clock** interest board, and a mini terminal (press `/` or tap `>_ [ / ]`).
- **Featured projects:** *Super Send*, *RecoverAI*, and *The Commandment* — each with its own terminal-style write-up page.
- **Mobile & accessibility friendly:** Built for portrait and sideways phones, reduced-motion mode, and WebGL fallback.

## Built with

- Vanilla HTML, CSS, and ES modules
- Three.js r180 (vendored locally)
- Self-hosted SIL OFL 1.1 fonts (`Departure Mono`, `IBM Plex Mono`, `IBM 3270`, `VT323`)

## Run locally

```bash
python3 -X utf8 preview.py
```

Open `http://127.0.0.1:8766/`. Add `?dev=1` to the URL to open the customizer (`TUNE`), developer checkpoints, and JSON config export.

## Checks

Leave the local server running for the opening and companion tests. The public browser check uses Playwright Firefox, WebKit and installed Chrome. Run the startup check by itself for consistent throttled timings.

```bash
python3 -X utf8 tests/verify_crt.py --quiet
python3 -X utf8 tests/verify_content.py --quiet
python3 -X utf8 tests/verify_opening.py --quiet
python3 -X utf8 tests/verify_racer_poses.py --quiet
python3 -X utf8 tests/verify_elements.py --quiet
python3 -X utf8 tests/verify_companion.py --quiet
python3 -X utf8 tests/verify_placement.py --quiet
python3 -X utf8 tests/verify_public.py --quiet
python3 -X utf8 tests/verify_startup.py --quiet
python3 -X utf8 tests/verify_typing.py --quiet
python3 -X utf8 tests/verify_typing_coverage.py --quiet
```

## Notes

- Edit profile and project copy in `src/data.js`.
- Only `assets/Abhijit-S.pdf` is committed as a public PDF (all other `*.pdf` files are ignored by `.gitignore`).
- For static hosting, deploy only `index.html`, `styles.css`, `src/`, `assets/`, and `vendor/`.
