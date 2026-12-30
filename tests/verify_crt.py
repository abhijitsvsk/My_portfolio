"""Stage 1 verification suite (honest, non-mutating, falsifying checks across all P0 paths)."""

from pathlib import Path
import json
import subprocess
import sys
import threading
import urllib.request
import urllib.error

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
import preview  # noqa: E402
from playwright.sync_api import sync_playwright  # noqa: E402
from PIL import Image, ImageDraw  # noqa: E402

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "test-results" / "shots"
OUT.mkdir(parents=True, exist_ok=True)


def load_real_config():
    """Import PALETTES, DEFAULT_CONFIG, STORAGE_KEY directly from src/config.js using Node ESM."""
    js = "import { PALETTES, DEFAULT_CONFIG, STORAGE_KEY } from './src/config.js'; console.log(JSON.stringify({ PALETTES, DEFAULT_CONFIG, STORAGE_KEY }));"
    res = subprocess.run(
        ["node", "--input-type=module", "-e", js],
        cwd=str(ROOT),
        capture_output=True,
        text=True,
        check=True,
    )
    return json.loads(res.stdout)


def check_wcag_palettes():
    def h2r(h):
        h = h.lstrip("#")
        return tuple(int(h[i:i + 2], 16) for i in (0, 2, 4))

    def lin(c):
        s = c / 255.0
        return s / 12.92 if s <= 0.04045 else ((s + 0.055) / 1.055) ** 2.4

    def lum(rgb):
        return 0.2126 * lin(rgb[0]) + 0.7152 * lin(rgb[1]) + 0.0722 * lin(rgb[2])

    def comp(dst, src, a):
        return tuple(src[i] * a + dst[i] * (1 - a) for i in range(3))

    def cr(a, b):
        l1, l2 = sorted([lum(a), lum(b)], reverse=True)
        return (l1 + 0.05) / (l2 + 0.05)

    cfg_mod = load_real_config()
    pals = cfg_mod["PALETTES"]
    defaults = cfg_mod["DEFAULT_CONFIG"]
    storage_key = cfg_mod["STORAGE_KEY"]
    print("=== WCAG AA Composited Check (live src/config.js PALETTES, scanlines 8% -> sheen 5%) ===")
    for name, tok in pals.items():
        layer = lambda hx: comp(comp(h2r(hx), (0, 0, 0), 0.08), (255, 255, 255), 0.05)
        r_br = cr(layer(tok["bright"]), layer(tok["bg"]))
        r_dm = cr(layer(tok["dim"]), layer(tok["bg"]))
        print(f"  {name:14s} | bright={r_br:5.2f}:1 | dim={r_dm:5.2f}:1")
        assert r_br >= 4.5, f"{name} bright failed AA: {r_br}"
        assert r_dm >= 4.5, f"{name} dim failed AA: {r_dm}"
    return defaults, storage_key


def make_test_portrait(path):
    img = Image.new("RGB", (320, 400), (88, 92, 98))
    d = ImageDraw.Draw(img)
    d.ellipse((90, 60, 230, 230), fill=(214, 178, 152))
    d.ellipse((40, 240, 280, 460), fill=(44, 52, 66))
    img.save(path)


def check_server(port):
    def req(method, p):
        r_obj = urllib.request.Request(f"http://127.0.0.1:{port}{p}", method=method)
        try:
            with urllib.request.urlopen(r_obj, timeout=5) as r:
                return r.status, {k.lower(): v for k, v in r.headers.items()}
        except urllib.error.HTTPError as e:
            return e.code, {k.lower(): v for k, v in e.headers.items()}

    st, hd = req("GET", "/assets/fonts/ibm-plex-mono-400.woff2")
    print("MIME .woff2:", st, hd.get("content-type"), "| nosniff:", hd.get("x-content-type-options"))
    assert st == 200 and "font/woff2" in (hd.get("content-type") or "")
    st_w, hd_w = req("GET", "/assets/fonts/3270-Regular.woff")
    print("MIME .woff :", st_w, hd_w.get("content-type"))
    assert st_w == 200 and "font/woff" in (hd_w.get("content-type") or "")

    blocked_paths = [
        "/docs/design-decisions.md",
        "/.git/config",
        "/preview.py",
        "/README.md",
        "/tests/verify_crt.py",
        "/assets/%252e%252e/preview.py",
        "/assets/..%5cpreview.py",
    ]
    for method in ("GET", "HEAD"):
        for bp in blocked_paths:
            code, _ = req(method, bp)
            assert code == 403, f"Expected 403 for {method} {bp}, got {code}"
    print(f"Server allowlist GET+HEAD checks: {len(blocked_paths) * 2} blocked paths returned HTTP 403")


def run():
    defaults, storage_key = check_wcag_palettes()
    expected_defaults = {
        "checkpoint": "creative",
        "borderDesktopPct": 6.4,
        "borderTopPct": 7.6,
        "borderMobilePx": 16,
        "paletteId": "p31Phosphor",
        "pairingId": "crispPixel",
        "nameSize": 66,
        "headingSize": 22,
        "projectTitleSize": 44,
        "photoTint": 0.68,
        "photoPixelate": 1,
        "typingSpeed": 68,
        "scrubSpan": 180,
    }
    for k, v in expected_defaults.items():
        assert defaults[k] == v, f"Default mismatch {k}: {defaults[k]} != {v}"
    print("User-locked DEFAULT_CONFIG assertions: OK")

    port = 8767
    srv = preview.PreviewServer(("127.0.0.1", port), preview.AllowlistHandler)
    t = threading.Thread(target=srv.serve_forever, daemon=True)
    t.start()
    try:
        check_server(port)
        sample_photo = OUT / "sample_upload.png"
        make_test_portrait(sample_photo)

        console_errors = []
        page_errors = []

        with sync_playwright() as p:
            browser = p.chromium.launch(channel="chrome", headless=True)
            ctx = browser.new_context(
                viewport={"width": 1440, "height": 900},
                permissions=["clipboard-read", "clipboard-write"],
            )
            page = ctx.new_page()
            page.on("console", lambda m: console_errors.append(m.text) if m.type == "error" else None)
            page.on("pageerror", lambda e: page_errors.append(str(e)))

            page.goto(f"http://127.0.0.1:{port}/?dev=1", wait_until="networkidle")
            page.wait_for_selector("#sec-profile", timeout=10000)
            page.wait_for_timeout(750)

            unmasked = page.evaluate("""() => {
                const gl = document.getElementById('bezel-canvas').getContext('webgl2') || document.getElementById('bezel-canvas').getContext('webgl');
                if (!gl) return 'NO_WEBGL';
                const dbg = gl.getExtension('WEBGL_debug_renderer_info');
                return dbg ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER);
            }""")
            print("Unmasked WebGL renderer:", unmasked)
            assert "Arc" in unmasked, f"Unexpected GPU renderer: {unmasked}"

            # Opening invariants + P0-1 .type-reserve text-shadow check
            metrics = page.evaluate("""() => {
                const clip = document.getElementById('crt-clip').getBoundingClientRect();
                const vp = document.getElementById('crt-viewport').getBoundingClientRect();
                const sec1 = document.getElementById('sec-profile').getBoundingClientRect();
                const cue = document.getElementById('btn-scroll-cue').getBoundingClientRect();
                const hero = document.getElementById('hero-plate').getBoundingClientRect();
                const res = document.querySelector('.type-reserve');
                const resShadow = res ? getComputedStyle(res).textShadow : 'MISSING';
                return {
                    ap: { x: clip.x, y: clip.y, w: clip.width, h: clip.height },
                    heroH: Number(hero.height.toFixed(1)),
                    cue: { top: Math.round(cue.top), bottom: Math.round(cue.bottom) },
                    vpDiff: Math.abs(vp.width - clip.width) + Math.abs(vp.height - clip.height),
                    areaPct: Number(((clip.width * clip.height) / (window.innerWidth * window.innerHeight) * 100).toFixed(1)),
                    sec1TopBelowVp: Number((sec1.top - vp.bottom).toFixed(1)),
                    reserveShadow: resShadow,
                    overflowX: document.documentElement.scrollWidth > window.innerWidth,
                };
            }""")
            print("Desktop 1440x900 opening metrics:", json.dumps(metrics))
            assert metrics["sec1TopBelowVp"] >= -2
            assert metrics["cue"]["bottom"] <= metrics["ap"]["y"] + metrics["ap"]["h"]
            assert metrics["reserveShadow"] == "none", f"P0-1 leak: .type-reserve textShadow={metrics['reserveShadow']}"
            assert not metrics["overflowX"]
            page.screenshot(path=str(OUT / "desktop-opening.png"))

            # Bezel wheel + keyboard forwarding
            page.mouse.move(32, 450)
            page.mouse.wheel(0, 520)
            page.wait_for_timeout(300)
            assert page.evaluate("document.getElementById('crt-viewport').scrollTop") > 200
            page.evaluate("document.getElementById('crt-viewport').focus()")
            page.keyboard.press("End")
            page.wait_for_timeout(200)
            end_y = page.evaluate("document.getElementById('crt-viewport').scrollTop")
            page.keyboard.press("Home")
            page.wait_for_timeout(200)
            home_y = page.evaluate("document.getElementById('crt-viewport').scrollTop")
            print(f"Key forwarding End/Home: {end_y} -> {home_y}")
            assert end_y > 800 and home_y == 0

            # Work index + P0-2 NEXT: -> ← INDEX / ← BACK check
            page.evaluate("document.getElementById('sec-work').scrollIntoView({ behavior: 'instant' })")
            page.wait_for_timeout(1600)
            page.hover('[data-open-slug="project-alpha"]')
            page.wait_for_timeout(150)
            page.screenshot(path=str(OUT / "desktop-work.png"))
            saved_scroll = page.evaluate("document.getElementById('crt-viewport').scrollTop")

            page.click('[data-card-slug="project-alpha"] .project-card-title')
            page.wait_for_timeout(700)
            assert "#project/project-alpha" in page.url
            # Verify SOURCE link rendered & slimmer proof plate height (240px in Creative v2)
            det_check = page.evaluate("""() => ({
                proofH: document.getElementById('project-proof-canvas')?.height,
                hasSource: [...document.querySelectorAll('.proof-actions a')].some(a => a.textContent.includes('SOURCE')),
                h2Size: getComputedStyle(document.querySelector('.detail-block h2')).fontSize,
            })""")
            print("Creative v2 detail check (whole card clicked!):", det_check)
            assert det_check["proofH"] == 240 and det_check["hasSource"]
            page.screenshot(path=str(OUT / "desktop-project.png"))

            page.click("#btn-color-peek")
            page.wait_for_timeout(250)
            assert "PHOSPHOR" in page.text_content("#btn-color-peek")
            page.screenshot(path=str(OUT / "desktop-project-color.png"))

            # Chain to NEXT project (project-beta), then click ← INDEX — must go straight to HOME!
            page.click('[data-next-slug="project-beta"]')
            page.wait_for_timeout(600)
            assert "#project/project-beta" in page.url
            page.click("#btn-index")
            page.wait_for_timeout(700)
            assert "#project/" not in page.url, f"P0-2 bug: INDEX went to {page.url}"
            restored_scroll = page.evaluate("document.getElementById('crt-viewport').scrollTop")
            focused_slug = page.evaluate("document.activeElement?.dataset?.openSlug || ''")
            print(f"NEXT->INDEX restore: url={page.url} saved={saved_scroll} restored={restored_scroll} focus={focused_slug}")
            assert abs(restored_scroll - saved_scroll) <= 8
            assert focused_slug == "project-beta", f"Expected focus on last viewed project-beta, got {focused_slug}"

            # Contact box + COPY + verify ALL 4 clockwise edge bars are fully closed (scale === 1, no gaps!)
            page.evaluate("document.getElementById('crt-viewport').scrollTop = document.getElementById('crt-viewport').scrollHeight")
            page.wait_for_timeout(1100)
            assert page.evaluate("document.querySelector('.contact-box').classList.contains('is-drawn')")
            edge_check = page.evaluate("""() => {
                const box = document.querySelector('.contact-box').getBoundingClientRect();
                return ['cb-top','cb-right','cb-bottom','cb-left'].map(cls => {
                    const r = document.querySelector('.' + cls).getBoundingClientRect();
                    return { cls, w: Math.round(r.width), h: Math.round(r.height), boxW: Math.round(box.width), boxH: Math.round(box.height) };
                });
            }""")
            print("Contact box 4 edges closed:", edge_check)
            for ed in edge_check:
                if ed["cls"] in ("cb-top", "cb-bottom"):
                    assert abs(ed["w"] - ed["boxW"]) <= 2, f"Broken horizontal edge: {ed}"
                else:
                    assert abs(ed["h"] - ed["boxH"]) <= 2, f"Broken vertical edge: {ed}"
            work_typed_down = page.evaluate("document.querySelector('#sec-work .section-heading .type-overlay')?.textContent || ''")
            page.click("#btn-copy-email")
            page.wait_for_timeout(150)
            assert "COPIED" in page.text_content("#btn-copy-email")
            page.screenshot(path=str(OUT / "desktop-contact.png"))

            # Scroll back UP to top — typing MUST smoothly retract/delete to 0 and un-draw contact box!
            page.evaluate("document.getElementById('crt-viewport').scrollTo({ top: 0, behavior: 'instant' })")
            page.wait_for_timeout(1400)
            retracted = page.evaluate("""() => ({
                workOverlayLen: (document.querySelector('#sec-work .section-heading .type-overlay')?.textContent || '').length,
                contactDrawn: document.querySelector('.contact-box')?.classList.contains('is-drawn'),
                scrollTop: document.getElementById('crt-viewport').scrollTop,
            })""")
            print(f"Bidirectional scroll-typing: downLen={len(work_typed_down)} -> up={retracted}")
            assert len(work_typed_down) > 8, f"Work heading did not type on scroll down: {work_typed_down!r}"
            assert retracted["workOverlayLen"] == 0, f"Work heading did not retract on scroll up: {retracted}"
            assert not retracted["contactDrawn"], "Contact box stayed drawn after scrolling back to top!"

            # Rotary knob color math (no CSS filter!)
            c_before = page.evaluate("getComputedStyle(document.documentElement).getPropertyValue('--crt-bright').trim()")
            page.focus("#knob-contrast")
            page.keyboard.press("ArrowUp")
            page.keyboard.press("ArrowUp")
            page.wait_for_timeout(120)
            c_after = page.evaluate("getComputedStyle(document.documentElement).getPropertyValue('--crt-bright').trim()")
            assert c_before != c_after and page.evaluate("getComputedStyle(document.getElementById('crt-viewport')).filter") == "none"

            # Tuner drawer checks: Presets screenshot + live typing speed preview + slider sync
            page.evaluate("document.getElementById('crt-viewport').scrollTop = 0")
            page.click("#tune-trigger")
            page.wait_for_timeout(450)
            assert not page.evaluate("document.getElementById('knob-contrast').getBoundingClientRect().left < document.getElementById('tune-drawer').getBoundingClientRect().right")
            # Capture Presets tab AT DEFAULT SCROLL — confirm Typing Speed is visible above the fold? Scroll slightly if needed.
            page.evaluate("document.getElementById('tune-body').scrollTop = 0")
            page.wait_for_timeout(200)
            speed_rect = page.evaluate("""() => {
                const r = document.getElementById('sl-typingSpeed-quick').getBoundingClientRect();
                const d = document.getElementById('tune-body').getBoundingClientRect();
                return { top: Math.round(r.top), bodyBottom: Math.round(d.bottom), inFold: r.bottom <= d.bottom };
            }""")
            print("Typing Speed quick slider fold check:", speed_rect)
            page.screenshot(path=str(OUT / "desktop-tuner-presets.png"))
            prev_t1 = page.evaluate("document.getElementById('speed-preview-text')?.textContent || ''")
            page.wait_for_timeout(420)
            prev_t2 = page.evaluate("document.getElementById('speed-preview-text')?.textContent || ''")
            print(f"Live typing-speed preview: {prev_t1!r} -> {prev_t2!r}")
            assert prev_t1 != prev_t2, "Speed preview box did not animate!"

            # Scroll Presets drawer to check quick typingSpeed slider + sync with Layout & Type tab
            page.locator("#sl-typingSpeed-quick").fill("150")
            page.locator("#sl-typingSpeed-quick").dispatch_event("input")
            page.wait_for_timeout(150)
            q_lbl = page.text_content("#val-typingSpeed-quick")
            t_lbl = page.text_content("#val-typingSpeed")
            t_val = page.input_value("#sl-typingSpeed")
            assert q_lbl == "150 cps" and t_lbl == "150 cps" and t_val == "150", f"Speed sync failed: {q_lbl}, {t_lbl}, {t_val}"
            page.click('.tune-tab[data-tab="type"]')
            page.locator("#sl-typingSpeed").fill("42")
            page.locator("#sl-typingSpeed").dispatch_event("input")
            page.wait_for_timeout(150)
            assert page.input_value("#sl-typingSpeed-quick") == "42" and page.text_content("#val-typingSpeed-quick") == "42 cps"
            print("Typing speed slider sync (both tabs): OK")
            page.click('.tune-tab[data-tab="presets"]')

            # localStorage persistence across reload + ↻ Start replay + Reset clears storage
            page.locator("#sl-borderDesktopPct").fill("8")
            page.locator("#sl-borderDesktopPct").dispatch_event("input")
            page.wait_for_timeout(150)
            saved_raw = page.evaluate(f"window.localStorage.getItem({storage_key!r})")
            assert saved_raw is not None
            saved_obj = json.loads(saved_raw)
            assert saved_obj["borderDesktopPct"] == 8 and saved_obj["typingSpeed"] == 42
            assert "previewDevice" not in saved_obj and "previewView" not in saved_obj

            # Reload and verify persistence!
            page.reload(wait_until="networkidle")
            page.wait_for_selector("#sec-profile", timeout=10000)
            page.wait_for_timeout(450)
            reloaded_ap_x = page.evaluate("document.getElementById('crt-clip').getBoundingClientRect().x")
            print(f"Reload persistence borderDesktopPct=8 -> aperture.x={reloaded_ap_x:.1f}px")
            assert reloaded_ap_x > 95, f"Expected ~115px border after reload, got {reloaded_ap_x}"

            # Scroll down, open tuner, click ↻ Start -> drawer closes, top Home, settings kept, retracted!
            page.evaluate("document.getElementById('sec-work').scrollIntoView({ behavior: 'instant' })")
            page.wait_for_timeout(400)
            page.click("#tune-trigger")
            page.wait_for_timeout(200)
            page.click("#tune-replay")
            page.wait_for_timeout(650)
            replay_st = page.evaluate("""() => ({
                drawerHidden: document.getElementById('tune-drawer').hidden,
                scrollTop: document.getElementById('crt-viewport').scrollTop,
                apX: document.getElementById('crt-clip').getBoundingClientRect().x,
                workOverlayLen: (document.querySelector('#sec-work .section-heading .type-overlay')?.textContent || '').length,
                url: location.href,
            })""")
            print("↻ Start replay state:", replay_st)
            assert replay_st["drawerHidden"] and replay_st["scrollTop"] == 0 and "#project/" not in replay_st["url"]
            assert replay_st["apX"] > 95 and replay_st["workOverlayLen"] == 0

            # Re-open tuner, test photo upload does NOT leak into localStorage, then Reset clears localStorage!
            page.click("#tune-trigger")
            page.wait_for_timeout(300)
            page.set_input_files("#photo-file", str(sample_photo))
            page.wait_for_timeout(200)
            ls_after_photo = page.evaluate(f"window.localStorage.getItem({storage_key!r})") or ""
            assert "blob:" not in ls_after_photo and "sample_upload" not in ls_after_photo and "data:image" not in ls_after_photo
            page.click("#photo-reset")
            page.click("#tune-reset")
            page.wait_for_timeout(250)
            assert page.evaluate(f"window.localStorage.getItem({storage_key!r})") is None
            assert page.input_value("#sl-borderDesktopPct") == "6.4"
            print("localStorage persistence, photo privacy, ↻ Start, and Reset: OK")

            # One-click Checkpoint 1 Revert (#cp-trigger) -> reload persistence -> back to Creative v2!
            page.click("#tune-close")
            page.wait_for_timeout(300)
            page.click("#cp-trigger")
            page.wait_for_timeout(450)
            cp1_state = page.evaluate("""() => ({
                cp: document.getElementById('app-stage').getAttribute('data-checkpoint'),
                apX: Math.round(document.getElementById('crt-clip').getBoundingClientRect().x),
                label: document.getElementById('cp-trigger').textContent.trim(),
                headingSz: getComputedStyle(document.documentElement).getPropertyValue('--sz-heading').trim(),
                projSz: getComputedStyle(document.documentElement).getPropertyValue('--sz-project').trim(),
            })""")
            print("1-click CP1 revert state:", cp1_state)
            assert cp1_state["cp"] == "cp1" and cp1_state["apX"] < 70 and cp1_state["label"] == "→ v2"
            assert cp1_state["headingSz"] == "33px" and cp1_state["projSz"] == "33px"
            page.screenshot(path=str(OUT / "desktop-cp1-reverted.png"))

            # Reload while on CP1 — must stay on CP1!
            page.reload(wait_until="networkidle")
            page.wait_for_selector("#sec-profile", timeout=10000)
            page.wait_for_timeout(350)
            assert page.evaluate("document.getElementById('app-stage').getAttribute('data-checkpoint')") == "cp1"

            # One-click toggle BACK to Creative v2!
            page.click("#cp-trigger")
            page.wait_for_timeout(450)
            v2_state = page.evaluate("""() => ({
                cp: document.getElementById('app-stage').getAttribute('data-checkpoint'),
                apX: Math.round(document.getElementById('crt-clip').getBoundingClientRect().x),
                headingSz: getComputedStyle(document.documentElement).getPropertyValue('--sz-heading').trim(),
                projSz: getComputedStyle(document.documentElement).getPropertyValue('--sz-project').trim(),
            })""")
            print("1-click back to Creative v2 state:", v2_state)
            assert v2_state["cp"] == "creative" and v2_state["apX"] > 90
            assert v2_state["headingSz"] == "22px" and v2_state["projSz"] == "44px"
            # P0-2 diff-gate regression: #tune-reset clicked WHILE ON CP1 must re-render Creative v2 DOM (.cb-edge + data-card-slug)!
            page.click("#cp-trigger")
            page.wait_for_timeout(300)
            assert page.evaluate("document.querySelectorAll('.cb-edge').length") == 0
            page.click("#tune-trigger")
            page.wait_for_timeout(200)
            page.click("#tune-reset")
            page.wait_for_timeout(300)
            reset_dom = page.evaluate("""() => ({
                cp: document.getElementById('app-stage').getAttribute('data-checkpoint'),
                edgeCount: document.querySelectorAll('.cb-edge').length,
                cardClickableCount: document.querySelectorAll('[data-card-slug]').length,
            })""")
            print("Reset from CP1 DOM sync check:", reset_dom)
            assert reset_dom["cp"] == "creative" and reset_dom["edgeCount"] == 4 and reset_dom["cardClickableCount"] == 3

            for pid in ("mainframe3270", "crispPixel", "nostalgicVt", "ibmClassic"):
                page.click(f'[data-pairing="{pid}"]')
                page.wait_for_timeout(250)
            loaded = sorted(set(page.evaluate("[...document.fonts].filter(f => f.status === 'loaded').map(f => `${f.family}:${f.weight}`)")))
            print("All loaded self-hosted font faces:", loaded)
            for req_f in ["IBM Plex Mono:400", "IBM Plex Mono:700", "IBM 3270:400", "Departure Mono:400", "VT323:400"]:
                assert req_f in loaded, f"Font missing from loaded set: {req_f}"
            page.click("#tune-reset")
            page.wait_for_timeout(200)

            # Photo upload + clean JSON export
            page.set_input_files("#photo-file", str(sample_photo))
            page.wait_for_timeout(250)
            page.click("#tune-copy")
            page.wait_for_timeout(250)
            exported = page.evaluate("document.getElementById('tune-export-fallback').value")
            parsed = json.loads(exported)
            assert "blob:" not in exported and "sample_upload" not in exported
            print("Exported config keys:", len(parsed), "| valid JSON OK")
            page.click("#photo-reset")
            page.wait_for_timeout(200)

            # Curved 3D Mode 2: falsifying check (#crt-viewport MUST be hidden + raycast click works + scroll restores!)
            page.click('.seg-row[data-seg="screenMode"] [data-val="curved"]')
            page.wait_for_timeout(500)
            vp_vis = page.evaluate("getComputedStyle(document.getElementById('crt-viewport')).visibility")
            assert vp_vis == "hidden", f"Curved 3D failed to hide Flat HTML viewport: {vp_vis}"
            curved_path = OUT / "desktop-tuner-curved.png"
            page.screenshot(path=str(curved_path))
            # Check bright green phosphor pixels exist while Flat HTML is hidden!
            cimg = Image.open(curved_path).convert("RGB").crop((440, 140, 1220, 740))
            curved_green = sum(1 for (r, g, b) in cimg.getdata() if g > 120 and g > r + 15)
            print("Curved 3D (viewport hidden!) bright green pixels:", curved_green)
            assert curved_green > 500, f"Curved 3D mesh blank: {curved_green}"

            # Scroll in Curved 3D to Work Index, scan aperture right side for ↗ arrow via raycast!
            page.mouse.move(800, 450)
            # The expanded profile now includes the education ledger and interests.
            page.mouse.wheel(0, 1600)
            page.wait_for_timeout(350)
            ap_rect = page.evaluate("document.getElementById('crt-clip').getBoundingClientRect()")
            hit_url = None
            x_start = int(ap_rect["x"] + ap_rect["width"] * 0.78)
            x_end = int(ap_rect["x"] + ap_rect["width"] * 0.96)
            y_start = int(ap_rect["y"] + 40)
            y_end = int(ap_rect["y"] + ap_rect["height"] * 0.65)
            for xx in range(x_end, x_start, -18):
                for yy in range(y_start, y_end, 16):
                    page.mouse.move(xx, yy)
                    page.wait_for_timeout(12)
                    if page.evaluate("document.getElementById('curved-hit-surface').classList.contains('is-pointer')"):
                        page.mouse.click(xx, yy)
                        page.wait_for_timeout(500)
                        hit_url = page.url
                        break
                if hit_url:
                    break
            print("Curved 3D raycast click result:", hit_url)
            assert hit_url and "#project/" in hit_url, f"Curved 3D raycast failed to hit project arrow: {hit_url}"
            page.click('.tune-tab[data-tab="advanced"]')
            page.click('.seg-row[data-seg="previewView"] [data-val="home"]')
            page.wait_for_timeout(600)
            assert "#project/" not in page.url, f"P0-2 tuner Home failed: {page.url}"
            print("Tuner Home from Curved 3D project: OK")
            page.click('.tune-tab[data-tab="presets"]')

            # Switch back to Flat, knobs OFF shot
            page.click('.seg-row[data-seg="screenMode"] [data-val="flat"]')
            page.locator("#chk-showKnobs").uncheck()
            page.wait_for_timeout(250)
            page.screenshot(path=str(OUT / "desktop-knobs-off.png"))
            page.locator("#chk-showKnobs").check()

            # P0-1 diff-gate regression check: Curved 3D + WebGL context loss must fall back to VISIBLE HTML, then restore Curved!
            page.click('.seg-row[data-seg="screenMode"] [data-val="curved"]')
            page.wait_for_timeout(300)
            curved_lost = page.evaluate("""() => {
                const c = document.getElementById('bezel-canvas');
                const ev = new Event('webglcontextlost', { cancelable: true });
                c.dispatchEvent(ev);
                return {
                    prevented: ev.defaultPrevented,
                    fallback: document.getElementById('monitor-wrap').classList.contains('is-fallback'),
                    vpVis: getComputedStyle(document.getElementById('crt-viewport')).visibility,
                    overlaysVis: getComputedStyle(document.getElementById('crt-overlays')).visibility,
                    hitDisplay: getComputedStyle(document.getElementById('curved-hit-surface')).display,
                };
            }""")
            curved_rest = page.evaluate("""() => {
                document.getElementById('bezel-canvas').dispatchEvent(new Event('webglcontextrestored'));
                return {
                    fallback: document.getElementById('monitor-wrap').classList.contains('is-fallback'),
                    vpVis: getComputedStyle(document.getElementById('crt-viewport')).visibility,
                };
            }""")
            print("Curved 3D + WebGL context loss/restore:", curved_lost, curved_rest)
            assert curved_lost["prevented"] and curved_lost["fallback"]
            assert curved_lost["vpVis"] == "visible" and curved_lost["overlaysVis"] == "visible" and curved_lost["hitDisplay"] == "none"
            assert not curved_rest["fallback"] and curved_rest["vpVis"] == "hidden"
            page.click('.seg-row[data-seg="screenMode"] [data-val="flat"]')
            page.wait_for_timeout(150)

            # P0-2 diff-gate regression check: malformed localStorage must reject XSS, bogus enums, bad hex, out-of-range numbers!
            c_mal = browser.new_context(viewport={"width": 1280, "height": 720})
            pgm = c_mal.new_page()
            pgm.on("console", lambda m: console_errors.append(f"[malformed] {m.text}") if m.type == "error" else None)
            pgm.on("pageerror", lambda e: page_errors.append(f"[malformed] {e}"))
            pgm.add_init_script(f"""
                window.localStorage.setItem({storage_key!r}, JSON.stringify({{
                    cursorStyle: '" onmouseover="window.__xss=1" data-x="',
                    screenMode: 'bogus',
                    paletteId: 'toString',
                    pairingId: 'nope',
                    displayFamily: 'bogus',
                    bodyFamily: 'bogus',
                    bg: 'not-a-color',
                    bright: '#xyz',
                    scanlines: 10,
                    lineHeight: 0,
                    borderDesktopPct: 999,
                    typingSpeed: -50,
                    showKnobs: 'yes'
                }}));
            """)
            pgm.goto(f"http://127.0.0.1:{port}/", wait_until="networkidle")
            pgm.wait_for_selector("#sec-profile", timeout=10000)
            pgm.wait_for_timeout(300)
            mal_res = pgm.evaluate("""() => ({
                cursorAttr: document.querySelector('.term-cursor')?.getAttribute('data-style'),
                xssHit: Boolean(document.querySelector('[onmouseover]')),
                mode: document.getElementById('app-stage').getAttribute('data-screen-mode'),
                scanlines: getComputedStyle(document.documentElement).getPropertyValue('--crt-scan-alpha').trim(),
                lineHeight: getComputedStyle(document.documentElement).getPropertyValue('--line-height').trim(),
                borderVal: document.getElementById('sl-borderDesktopPct').value,
                speedVal: document.getElementById('sl-typingSpeed').value,
                bg: getComputedStyle(document.documentElement).getPropertyValue('--crt-bg').trim(),
                displayFont: getComputedStyle(document.documentElement).getPropertyValue('--font-display').trim(),
                contrastText: document.getElementById('contrast-readout').textContent,
                knobsChecked: document.getElementById('chk-showKnobs').checked,
            })""")
            print("Malformed localStorage sanitized:", mal_res)
            assert mal_res["cursorAttr"] == "_" and not mal_res["xssHit"]
            assert mal_res["mode"] == "flat" and mal_res["knobsChecked"] is True
            assert mal_res["scanlines"] == "0.220" and mal_res["lineHeight"] == "1.30"
            assert mal_res["borderVal"] == "13" and mal_res["speedVal"] == "25"
            # With DEFAULT_CONFIG.bg=#06110A and user-tuned brightness=0.95, liftBg produces [5,16,9] = #051009.
            assert mal_res["bg"].upper() == "#051009" and "Departure Mono" in mal_res["displayFont"]
            assert "NaN" not in mal_res["contrastText"] and " -" not in mal_res["contrastText"]
            c_mal.close()

            # Synthetic webglcontextlost + restored check (Flat mode)
            lost = page.evaluate("""() => {
                const c = document.getElementById('bezel-canvas');
                const ev = new Event('webglcontextlost', { cancelable: true });
                c.dispatchEvent(ev);
                return { prevented: ev.defaultPrevented, fallback: document.getElementById('monitor-wrap').classList.contains('is-fallback') };
            }""")
            rest = page.evaluate("""() => {
                document.getElementById('bezel-canvas').dispatchEvent(new Event('webglcontextrestored'));
                return { fallback: document.getElementById('monitor-wrap').classList.contains('is-fallback') };
            }""")
            print("WebGL context loss/restore (synthetic):", lost, rest)
            assert lost["prevented"] and lost["fallback"] and not rest["fallback"]

            # Cold-load #project/project-alpha check (tuner previewView must start on 'project', BACK must stay on site!)
            c_cold = browser.new_context(viewport={"width": 1280, "height": 720})
            pgc = c_cold.new_page()
            pgc.goto(f"http://127.0.0.1:{port}/#project/project-alpha", wait_until="networkidle")
            pgc.wait_for_selector("#btn-back", timeout=10000)
            pgc.wait_for_timeout(300)
            cold_seg = pgc.evaluate("document.querySelector('.seg-row[data-seg=\"previewView\"] .seg-btn.is-active')?.dataset?.val")
            print("Cold-load #project/project-alpha previewView seg:", cold_seg)
            assert cold_seg == "project", f"Cold-load previewView mismatch: {cold_seg}"
            pgc.click("#btn-back")
            pgc.wait_for_timeout(500)
            assert pgc.url.startswith(f"http://127.0.0.1:{port}/") and "#project/" not in pgc.url
            c_cold.close()

            # Multi-viewport captures
            for label, vw, vh in [("1280x720", 1280, 720), ("768x1024", 768, 1024), ("390x844", 390, 844), ("320x568", 320, 568)]:
                c2 = browser.new_context(viewport={"width": vw, "height": vh})
                pg = c2.new_page()
                pg.on("console", lambda m: console_errors.append(f"[{label}] {m.text}") if m.type == "error" else None)
                pg.on("pageerror", lambda e: page_errors.append(f"[{label}] {e}"))
                pg.goto(f"http://127.0.0.1:{port}/", wait_until="networkidle")
                pg.wait_for_timeout(650)
                m = pg.evaluate("""() => {
                    const clip = document.getElementById('crt-clip').getBoundingClientRect();
                    const corner = document.getElementById('corner-controls');
                    const tuneHidden = getComputedStyle(corner).display === 'none';
                    const tune = document.getElementById('tune-trigger').getBoundingClientRect();
                    const chin = document.getElementById('mobile-chin').getBoundingClientRect();
                    return {
                        areaPct: Number(((clip.width * clip.height) / (window.innerWidth * window.innerHeight) * 100).toFixed(1)),
                        overflowX: document.documentElement.scrollWidth > window.innerWidth,
                        hasChin: document.getElementById('monitor-wrap').classList.contains('has-mobile-chin'),
                        tuneHidden,
                        tuneOffGlass: tuneHidden || tune.top >= clip.bottom - 1,
                        chinTop: Math.round(chin.top),
                        tuneTop: Math.round(tune.top),
                    };
                }""")
                print(f"Viewport {label}: {m}")
                assert not m["overflowX"]
                assert m["tuneHidden"], f"Public URL should hide TUNE/CP1 at {label}: {m}"
                pg.screenshot(path=str(OUT / f"vp-{label}.png"))
                c2.close()

            browser.close()

        print(f"Console errors: {len(console_errors)} | Page errors: {len(page_errors)}")
        for e in console_errors + page_errors:
            print("  ERR:", e)
        assert not console_errors and not page_errors
        print("ALL HONEST CHECKS PASSED.")
    finally:
        srv.shutdown()


if __name__ == "__main__":
    run()
