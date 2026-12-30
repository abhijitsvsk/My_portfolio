"""Honest end-to-end verification for Racing Driver (no car), Elements tab, drag-to-move, and resizable boxes."""

from pathlib import Path
import json
import sys
import threading

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
import preview  # noqa: E402
from playwright.sync_api import sync_playwright  # noqa: E402

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "test-results" / "elements"
OUT.mkdir(parents=True, exist_ok=True)


def run():
    port = 8769
    srv = preview.PreviewServer(("127.0.0.1", port), preview.AllowlistHandler)
    t = threading.Thread(target=srv.serve_forever, daemon=True)
    t.start()
    errors = []
    try:
        with sync_playwright() as p:
            browser = p.chromium.launch(channel="chrome", headless=True)
            ctx = browser.new_context(
                viewport={"width": 1440, "height": 900},
                permissions=["clipboard-read", "clipboard-write"],
            )
            page = ctx.new_page()
            page.on("console", lambda m: errors.append(f"CONSOLE: {m.text}") if m.type == "error" else None)
            page.on("pageerror", lambda e: errors.append(f"PAGEERR: {e}"))

            page.goto(f"http://127.0.0.1:{port}/?dev=1", wait_until="networkidle")
            page.wait_for_selector("#companion", timeout=10000)
            page.wait_for_timeout(1600)

            # 1) Default companion must be the racing character (64x64 canvas, style === 'racer', NO car widget spawned!)
            comp_info = page.evaluate("""() => {
                const c = document.getElementById('companion');
                const cv = c.querySelector('canvas');
                return {
                    style: c.dataset.styleId,
                    w: cv.width,
                    h: cv.height,
                    widgets: document.querySelectorAll('.studio-widget').length,
                    editing: document.getElementById('app-stage').dataset.editing,
                    tabs: [...document.querySelectorAll('.tune-tab')].map(b => b.textContent.trim()),
                };
            }""")
            print("Initial state:", comp_info)
            assert comp_info["style"] == "racer" and comp_info["w"] == 64 and comp_info["h"] == 64
            assert comp_info["widgets"] == 0 and comp_info["editing"] == "false"
            assert "Elements" in comp_info["tabs"]
            page.screenshot(path=str(OUT / "opening-racer.png"))

            # 2) Open TUNE -> Elements tab, screenshot clean 2x3 tabs + shelf!
            page.click("#tune-trigger")
            page.wait_for_timeout(350)
            page.click('[data-tab="elements"]')
            page.wait_for_timeout(350)
            page.click("#el-edit-toggle")
            page.screenshot(path=str(OUT / "tune-elements-tab.png"))

            # 3) Add F1 Car & Kerala Globe from Elements shelf -> verify placed widgets exist & appear on screen
            page.click('[data-el-id="car"]')
            page.click('[data-el-id="globe"]')
            page.wait_for_timeout(300)
            assert page.evaluate("document.querySelectorAll('.studio-widget').length") == 2

            # 4) Drag Racing Character directly inside #crt-clip -> assert pinned + persisted across reload!
            # Layout dragging remains available with reactions disabled.
            page.click('[data-tab="character"]')
            page.locator('summary').filter(has_text="Interactions & idle").click()
            page.uncheck('[data-buddy="interact"]')
            page.click('[data-tab="elements"]')
            page.wait_for_timeout(350)
            assert not page.locator('#companion').is_disabled()
            b_before = page.locator("#companion").bounding_box()
            assert b_before is not None
            page.mouse.move(b_before["x"] + b_before["width"] / 2, b_before["y"] + b_before["height"] / 2)
            page.mouse.down()
            page.mouse.move(b_before["x"] - 140, b_before["y"] - 80, steps=8)
            page.mouse.up()
            page.wait_for_timeout(250)
            pinned_st = page.evaluate("""() => {
                const c = document.getElementById('companion');
                const saved = JSON.parse(localStorage.getItem('crt-studio-layout-v2') || '{}');
                return { pinned: c.dataset.pinned, charPinned: saved.charPinned, x: saved.charX, y: saved.charY };
            }""")
            print("After dragging character:", pinned_st)
            assert pinned_st["pinned"] == "true" and pinned_st["charPinned"] is True
            assert abs(pinned_st["x"] - 88.38) > 1 or abs(pinned_st["y"] - 78.3) > 1, f"Drag did not update coords: {pinned_st}"
            page.screenshot(path=str(OUT / "opening-with-elements.png"))

            # 5) Scroll to Work Index, resize Project Card 01 via corner grip (must NOT navigate to #project/!)
            page.evaluate("document.getElementById('sec-work').scrollIntoView({ behavior: 'instant' })")
            page.wait_for_timeout(500)
            card_before = page.locator('[data-section="proj-project-alpha"]').bounding_box()
            grip = page.locator('[data-section="proj-project-alpha"] .studio-resize-grip').bounding_box()
            assert card_before and grip
            page.mouse.move(grip["x"] + grip["width"] / 2, grip["y"] + grip["height"] / 2)
            page.mouse.down()
            page.mouse.move(grip["x"] - 160, grip["y"] + 48, steps=8)
            page.mouse.up()
            page.wait_for_timeout(250)
            assert "#project/" not in page.url, f"Resizing card accidentally navigated to {page.url}"
            card_after = page.locator('[data-section="proj-project-alpha"]').bounding_box()
            print(f"Card 01 resized: {card_before['width']:.0f}x{card_before['height']:.0f} -> {card_after['width']:.0f}x{card_after['height']:.0f}")
            assert card_after["width"] < card_before["width"] - 80 and card_after["height"] > card_before["height"] + 25
            assert int(page.input_value('#el-box-w'))==round(card_after['width'])
            page.fill('#el-box-h','760')
            assert page.locator('#el-val-box-h').inner_text()=='760px'
            assert page.locator('.project-card').first.bounding_box()['height']==760
            page.fill('#el-box-h',str(round(card_after['height'])))
            page.screenshot(path=str(OUT / "work-resized.png"))

            # 6) Resize Contact Box via slider check / corner grip
            page.evaluate("document.getElementById('sec-contact').scrollIntoView({ behavior: 'instant' })")
            page.wait_for_timeout(600)
            c_before = page.locator(".contact-box").bounding_box()
            cg = page.locator(".contact-box .studio-resize-grip").bounding_box()
            page.mouse.move(cg["x"] + cg["width"] / 2, cg["y"] + cg["height"] / 2)
            page.mouse.down()
            page.mouse.move(cg["x"] - 140, cg["y"] + 32, steps=6)
            page.mouse.up()
            page.wait_for_timeout(250)
            c_after = page.locator(".contact-box").bounding_box()
            print(f"Contact box resized: {c_before['width']:.0f}x{c_before['height']:.0f} -> {c_after['width']:.0f}x{c_after['height']:.0f}")
            assert c_after["width"] < c_before["width"] - 80
            assert int(page.input_value('#el-box-w'))==round(c_after['width'])
            page.fill('#el-box-w','180')
            assert page.eval_on_selector('.contact-box','e=>e.scrollWidth<=e.clientWidth+1')
            page.fill('#el-box-w',str(round(c_after['width'])))

            # 7) Copy Config includes layout + racing character, NO blob URLs!
            page.click("#tune-copy")
            page.wait_for_timeout(200)
            exported = page.evaluate("document.getElementById('tune-export-fallback').value")
            data = json.loads(exported)
            assert data["opening"]["character"]["style"] == "racer"
            assert data["opening"]["layout"]["charPinned"] is True
            assert len(data["opening"]["layout"]["items"]) == 2
            assert "proj-project-alpha" in data["opening"]["layout"]["boxes"]
            assert "contact" in data["opening"]["layout"]["boxes"]
            print("Copy Config exports racer + pinned pos + 2 elements + resized boxes: OK")

            # 8) Reload page -> ALL layout edits persist!
            page.reload(wait_until="networkidle")
            page.wait_for_selector("#companion", timeout=10000)
            page.wait_for_timeout(600)
            persisted = page.evaluate("""() => ({
                pinned: document.getElementById('companion').dataset.pinned,
                widgets: document.querySelectorAll('.studio-widget').length,
                cardW: Math.round(document.querySelector('[data-section="proj-project-alpha"]').getBoundingClientRect().width),
            })""")
            print("After reload:", persisted)
            assert persisted["pinned"] == "true" and persisted["widgets"] == 2 and persisted["cardW"] < card_before["width"] - 80

            # 9) Verify touch-action === 'none' on companion, widget, and resize grip while editing (P0-2!)
            assert page.get_attribute('#app-stage','data-editing')=='false'
            page.click("#tune-trigger")
            page.click('[data-tab="elements"]')
            page.click("#el-edit-toggle")
            page.click("#tune-close")
            page.wait_for_timeout(350)
            ta = page.evaluate("""() => ({
                companion: getComputedStyle(document.getElementById('companion')).touchAction,
                widget: getComputedStyle(document.querySelector('.studio-widget')).touchAction,
                grip: getComputedStyle(document.querySelector('.studio-resize-grip')).touchAction,
            })""")
            print("Touch-action while editing:", ta)
            assert ta["companion"] == "none" and ta["widget"] == "none" and ta["grip"] == "none"

            # Toggle F1 Car to FIXED, then verify ZERO widget/grip leaks across CP1, Curved 3D, CP2 original, & Project Detail (P0-1!)
            page.click("#tune-trigger")
            page.wait_for_timeout(250)
            page.click('[data-tab="elements"]')
            page.click('[data-row-id="car"] [data-act="pin"]')
            page.wait_for_timeout(200)
            assert page.evaluate("document.querySelector('.studio-widget.is-fixed') !== null")

            # Check CP2 original hides widgets & grips
            page.click('[data-tab="opening"]')
            page.click("#opening-before")
            page.wait_for_timeout(250)
            cp2_leak = page.evaluate("({w: document.querySelectorAll('.studio-widget').length, grips: [...document.querySelectorAll('.studio-resize-grip')].filter(g => getComputedStyle(g).display !== 'none').length})")
            print("CP2 original leak check:", cp2_leak)
            assert cp2_leak["w"] == 0 and cp2_leak["grips"] == 0
            page.click("#opening-before")
            page.wait_for_timeout(250)

            # Check Curved 3D hides widgets & grips
            page.click('[data-tab="presets"]')
            page.click('.seg-row[data-seg="screenMode"] [data-val="curved"]')
            page.wait_for_timeout(250)
            curved_leak = page.evaluate("({w: document.querySelectorAll('.studio-widget').length, grips: [...document.querySelectorAll('.studio-resize-grip')].filter(g => getComputedStyle(g).display !== 'none').length})")
            print("Curved 3D leak check:", curved_leak)
            assert curved_leak["w"] == 0 and curved_leak["grips"] == 0
            page.click('.seg-row[data-seg="screenMode"] [data-val="flat"]')
            page.wait_for_timeout(250)

            # Check Project Detail hides widgets
            page.click('[data-tab="advanced"]')
            page.click('.seg-row[data-seg="previewView"] [data-val="project"]')
            page.wait_for_timeout(450)
            proj_leak = page.evaluate("document.querySelectorAll('.studio-widget').length")
            print("Project detail leak check:", proj_leak)
            assert proj_leak == 0
            page.click('.seg-row[data-seg="previewView"] [data-val="home"]')
            page.wait_for_timeout(450)

            # Toggle Edit: OFF -> grips hidden!
            page.click('[data-tab="elements"]')
            page.click("#el-edit-toggle")
            page.wait_for_timeout(150)
            assert page.evaluate("getComputedStyle(document.querySelector('.studio-resize-grip')).display") == "none"

            # 10) Switch to CP1 -> widgets (including FIXED car!) & grips hidden cleanly!
            page.click("#tune-close")
            page.wait_for_timeout(200)
            page.click("#cp-trigger")
            page.wait_for_timeout(350)
            cp1_leak = page.evaluate("({w: document.querySelectorAll('.studio-widget').length, grips: [...document.querySelectorAll('.studio-resize-grip')].filter(g => getComputedStyle(g).display !== 'none').length})")
            print("CP1 leak check (with Fixed car):", cp1_leak)
            assert cp1_leak["w"] == 0 and cp1_leak["grips"] == 0
            page.click("#cp-trigger")
            page.wait_for_timeout(350)
            assert page.evaluate("document.querySelectorAll('.studio-widget').length") == 2

            # 11) Reset All Layout & Elements -> back to clean racer (no car, 0 widgets, default pinned 88.38/78.3)
            page.click("#tune-trigger")
            page.click('[data-tab="elements"]')
            page.click("#el-reset-all")
            page.wait_for_timeout(250)
            assert page.evaluate("document.querySelectorAll('.studio-widget').length") == 0
            assert page.evaluate("localStorage.getItem('crt-studio-layout-v2')") is None
            assert page.evaluate("document.getElementById('companion').dataset.pinned") == "true"

            # 12) Mobile 390x844 sanity check
            cm = browser.new_context(viewport={"width": 390, "height": 844})
            pgm = cm.new_page()
            pgm.on("console", lambda m: errors.append(f"[390] CONSOLE: {m.text}") if m.type == "error" else None)
            pgm.on("pageerror", lambda e: errors.append(f"[390] PAGEERR: {e}"))
            pgm.goto(f"http://127.0.0.1:{port}/", wait_until="networkidle")
            pgm.wait_for_selector("#companion", timeout=10000)
            pgm.wait_for_timeout(900)
            assert not pgm.evaluate("document.documentElement.scrollWidth > window.innerWidth")
            pgm.screenshot(path=str(OUT / "mobile-racer.png"))
            cm.close()

            browser.close()

        print(f"Errors: {len(errors)}")
        for e in errors:
            print("  ERR:", e)
        assert not errors
        print("ALL ELEMENTS STUDIO CHECKS PASSED.")
    finally:
        srv.shutdown()


if __name__ == "__main__":
    run()
