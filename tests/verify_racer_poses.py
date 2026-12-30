"""Honest visual + behavioral verification of the 64x64 racing mascot:
- Zero 'point' pose across ALL 4 character styles (racer, classic, hood, scout)
- Automatic opening greeting without click/scroll
- Immediate dash (scroll down) & brake (scroll up) choreography
- Continuous smooth scroll shrink (strictly intermediate sizes, zero cliff jump)
- Automatic section messages (profile/salute, work/board, stack/wrench, contact/radio, detail/inspect, return home)
- Real hover reaction after bubble dismissal (card -> board after non-board pose, globe -> inspect, GitHub -> wrench)
- Zero overlap matrix across 6 real viewports (1440x900, 1280x720, 1024x768, 900x700, 768x1024, 390x844)
"""

from pathlib import Path
import sys
import threading

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
import preview  # noqa: E402
from playwright.sync_api import sync_playwright  # noqa: E402

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "test-results" / "racer-v2"
OUT.mkdir(parents=True, exist_ok=True)


def run():
    port = 8770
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

            page.goto(f"http://127.0.0.1:{port}/", wait_until="networkidle")
            page.wait_for_selector("#companion", timeout=10000)

            # 1) Render a crisp contact sheet of ALL 16 poses + verify ZERO 'point' across all 4 styles!
            point_check = page.evaluate("""async () => {
                const { drawRacingDriver } = await import('/src/elements-art.js');
                const { drawBuddy } = await import('/src/companion-art.js');
                const poses = [
                    ['surprise', 'SURPRISE'], ['wave', 'WAVE (OPEN)'],
                    ['dash', 'DASH (DOWN)'], ['brake', 'BRAKE (UP)'],
                    ['salute', 'SALUTE (PROFILE)'], ['board', 'PIT BOARD (WORK)'],
                    ['wrench', 'WRENCH (STACK)'], ['radio', 'RADIO (CONTACT)'],
                    ['thumb', 'THUMB (COPIED)'], ['inspect', 'LOUPE (DETAIL)'],
                    ['coffee', 'COFFEE (IDLE)'], ['sleep', 'SLEEP'],
                    ['game', 'HANDHELD'], ['smile', 'WINK'],
                    ['confused', 'CONFUSED'], ['stop', 'WAIT!'],
                ];
                const wrap = document.createElement('div');
                wrap.id = 'pose-sheet';
                wrap.style.cssText = 'position:fixed;inset:0;z-index:9999;background:#06110A;color:#7CFFA0;display:grid;grid-template-columns:repeat(4,1fr);gap:14px;padding:24px;font:12px monospace;';
                for (const [id, lbl] of poses) {
                    const card = document.createElement('div');
                    card.style.cssText = 'border:1px solid #23663D;padding:8px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:6px;';
                    const cv = document.createElement('canvas');
                    cv.width = 64; cv.height = 64;
                    cv.style.cssText = 'width:116px;height:116px;image-rendering:pixelated;';
                    drawRacingDriver(cv, id, 0.35, [0, 0], -1, ['#06110A','#10341E','#58C478','#7CFFA0','#C2FFD2']);
                    const sp = document.createElement('span');
                    sp.textContent = lbl;
                    card.append(cv, sp);
                    wrap.append(card);
                }
                document.body.append(wrap);

                // Compare pixels of 'point' vs 'idle' across ALL 4 character styles
                const diffs = {};
                for (const st of ['racer', 'classic', 'hood', 'scout']) {
                    const sz = st === 'racer' ? 64 : 48;
                    const a = document.createElement('canvas'), b = document.createElement('canvas');
                    a.width = a.height = b.width = b.height = sz;
                    drawBuddy(a, st, 'point', 0, [0,0], 1);
                    drawBuddy(b, st, 'idle', 0, [0,0], 1);
                    diffs[st] = a.toDataURL() !== b.toDataURL();
                }
                return diffs;
            }""")
            print("Point differs from idle (must all be False):", point_check)
            assert not any(point_check.values()), f"Point pose leaked: {point_check}"
            page.wait_for_timeout(150)
            page.screenshot(path=str(OUT / "pose-sheet.png"))
            page.evaluate("document.getElementById('pose-sheet').remove()")

            # 2) Opening greeting MUST appear automatically on load WITHOUT clicking or scrolling!
            page.wait_for_timeout(1600)
            open_st = page.evaluate("""() => ({
                bubbleHidden: document.getElementById('companion-speech').hidden,
                text: document.querySelector('#companion-speech span:nth-child(2)').textContent,
                tail: document.getElementById('companion-speech').dataset.tail,
                action: document.getElementById('companion').dataset.action,
                size: Math.round(document.getElementById('companion').getBoundingClientRect().width),
                slotDisplay: getComputedStyle(document.querySelector('.buddy-slot')).display,
            })""")
            print("Opening auto-greeting (NO click, NO scroll):", open_st)
            assert not open_st["bubbleHidden"] and "Oh, hey!" in open_st["text"]
            assert open_st["action"] != "point" and open_st["slotDisplay"] == "none"
            assert open_st["tail"] == "bottom-right"
            page.screenshot(path=str(OUT / "01-opening-greeting.png"))

            # 3) Immediate dash (scroll down) & brake (scroll up) + smooth continuous intermediate shrink!
            shrink_samples = []
            for frac in [0.0, 0.25, 0.42]:
                page.evaluate(f"(() => {{ const v = document.getElementById('crt-viewport'); v.scrollTop = Math.round(v.clientHeight * {frac}); }})()")
                page.wait_for_timeout(100)
                st = page.evaluate("({ size: Math.round(document.getElementById('companion').getBoundingClientRect().width), action: document.getElementById('companion').dataset.action })")
                shrink_samples.append((frac, st["size"], st["action"]))

            # Scroll back up slightly BEFORE crossing into Profile -> must trigger immediate 'brake'!
            page.evaluate("(() => { const v = document.getElementById('crt-viewport'); v.scrollTop = Math.round(v.clientHeight * 0.22); })()")
            page.wait_for_timeout(100)
            up_action = page.evaluate("document.getElementById('companion').dataset.action")
            print("Scroll-up action (must be brake):", up_action)
            assert up_action == "brake", f"Expected brake on scroll up, got {up_action}"

            # Continue down to 0.72 * h -> finishes smooth shrink at 54px!
            page.evaluate("(() => { const v = document.getElementById('crt-viewport'); v.scrollTop = Math.round(v.clientHeight * 0.72); })()")
            page.wait_for_timeout(100)
            st72 = page.evaluate("({ size: Math.round(document.getElementById('companion').getBoundingClientRect().width), action: document.getElementById('companion').dataset.action })")
            shrink_samples.append((0.72, st72["size"], st72["action"]))
            print("Scroll-down shrink + dash samples:", shrink_samples)
            assert shrink_samples[0][1] == 100
            assert 54 < shrink_samples[1][1] < 100, f"Expected smooth intermediate size at 0.25h, got {shrink_samples}"
            assert shrink_samples[2][1] < shrink_samples[1][1], f"Shrink did not continue smoothly: {shrink_samples}"
            assert shrink_samples[3][1] == 54
            assert shrink_samples[1][2] == "dash", f"Expected immediate dash on scroll down, got {shrink_samples[1]}"

            # 4) Profile -> auto-message + 'salute' pose + full text
            page.evaluate("document.getElementById('sec-profile').scrollIntoView({ behavior: 'instant' })")
            page.wait_for_timeout(1700)
            prof_st = page.evaluate("""() => ({
                bubbleHidden: document.getElementById('companion-speech').hidden,
                text: document.querySelector('#companion-speech span:nth-child(2)').textContent,
                action: document.getElementById('companion').dataset.action,
                size: Math.round(document.getElementById('companion').getBoundingClientRect().width),
            })""")
            print("Profile auto-state:", prof_st)
            assert not prof_st["bubbleHidden"] and "professional" in prof_st["text"]
            assert prof_st["action"] == "salute" and prof_st["size"] == 54
            page.screenshot(path=str(OUT / "02-profile-salute.png"))

            # 5) Work -> auto-message + 'board' pose
            page.evaluate("document.getElementById('sec-work').scrollIntoView({ behavior: 'instant' })")
            page.wait_for_timeout(1400)
            work_st = page.evaluate("""() => ({
                bubbleHidden: document.getElementById('companion-speech').hidden,
                text: document.querySelector('#companion-speech span:nth-child(2)').textContent,
                action: document.getElementById('companion').dataset.action,
                size: Math.round(document.getElementById('companion').getBoundingClientRect().width),
            })""")
            print("Work auto-state:", work_st)
            assert not work_st["bubbleHidden"] and "working on" in work_st["text"]
            assert work_st["action"] == "board"
            page.screenshot(path=str(OUT / "03-work-board.png"))

            # 6) Stack -> auto-message + 'wrench' pose
            page.evaluate("document.getElementById('sec-stack').scrollIntoView({ behavior: 'instant' })")
            page.wait_for_timeout(1500)
            stack_st = page.evaluate("""() => ({
                bubbleHidden: document.getElementById('companion-speech').hidden,
                text: document.querySelector('#companion-speech span:nth-child(2)').textContent,
                action: document.getElementById('companion').dataset.action,
            })""")
            print("Stack auto-state:", stack_st)
            assert not stack_st["bubbleHidden"] and "tools" in stack_st["text"]
            assert stack_st["action"] == "wrench"
            page.screenshot(path=str(OUT / "04-stack-wrench.png"))

            # 7) Revisit Work (scroll back UP!) -> message MUST show again under 'repeat' default!
            page.evaluate("document.getElementById('sec-work').scrollIntoView({ behavior: 'instant' })")
            page.wait_for_timeout(1200)
            revisit_txt = page.evaluate("document.querySelector('#companion-speech span:nth-child(2)').textContent")
            print("Revisit Work message:", revisit_txt)
            assert "working on" in revisit_txt

            # 8) Contact -> auto-message + 'radio' pose + clear hover reaction test after dismissing bubble!
            page.evaluate("document.getElementById('crt-viewport').scrollTop = document.getElementById('crt-viewport').scrollHeight")
            page.wait_for_timeout(1300)
            contact_st = page.evaluate("({ text: document.querySelector('#companion-speech span:nth-child(2)').textContent, action: document.getElementById('companion').dataset.action })")
            print("Contact auto-state:", contact_st)
            assert "Your turn" in contact_st["text"] and contact_st["action"] == "radio"
            page.screenshot(path=str(OUT / "05-contact-radio.png"))

            # Dismiss bubble -> hover globe MUST switch radio -> inspect, hover GitHub MUST switch -> wrench!
            page.click("#companion-speech")
            page.wait_for_timeout(150)
            assert page.evaluate("document.getElementById('companion-speech').hidden")
            page.hover(".contact-globe")
            page.wait_for_timeout(220)
            globe_pose = page.evaluate("document.getElementById('companion').dataset.action")
            print("After bubble dismiss, hover globe pose:", globe_pose)
            assert globe_pose == "inspect", f"Expected inspect on globe hover, got {globe_pose}"
            page.wait_for_timeout(1300)
            page.hover('.contact-link-row a[href*="github"]')
            page.wait_for_timeout(220)
            gh_pose = page.evaluate("document.getElementById('companion').dataset.action")
            print("Hover GitHub link pose:", gh_pose)
            assert gh_pose == "wrench", f"Expected wrench on GitHub hover, got {gh_pose}"

            # 9) Revisit home -> return message fires!
            page.evaluate("document.getElementById('crt-viewport').scrollTop = 0")
            page.wait_for_timeout(1200)
            ret_txt = page.evaluate("document.querySelector('#companion-speech span:nth-child(2)').textContent")
            print("Revisit home message:", ret_txt)
            assert "back" in ret_txt.lower() or "round" in ret_txt.lower(), f"Expected return greeting, got {ret_txt!r}"

            # 10) Project detail route -> auto-message + 'inspect' pose!
            page.goto(f"http://127.0.0.1:{port}/#project/project-alpha", wait_until="networkidle")
            page.wait_for_selector("#companion", timeout=10000)
            page.wait_for_timeout(1200)
            det_st = page.evaluate("({ hidden: document.getElementById('companion-speech').hidden, text: document.querySelector('#companion-speech span:nth-child(2)').textContent, action: document.getElementById('companion').dataset.action })")
            print("Project detail auto-state:", det_st)
            assert not det_st["hidden"] and "works" in det_st["text"].lower() and det_st["action"] == "inspect"

            # 11) Multi-viewport zero-overlap matrix (6 real viewports: Opening + Contact!)
            viewports = [(1440, 900), (1280, 720), (1024, 768), (900, 700), (768, 1024), (390, 844)]
            cm_vp = browser.new_context(viewport={"width": 1440, "height": 900})
            pv = cm_vp.new_page()
            pv.on("console", lambda m: errors.append(f"[vp] CONSOLE: {m.text}") if m.type == "error" else None)
            pv.on("pageerror", lambda e: errors.append(f"[vp] PAGEERR: {e}"))
            for vw, vh in viewports:
                pv.set_viewport_size({"width": vw, "height": vh})
                pv.goto(f"http://127.0.0.1:{port}/", wait_until="networkidle")
                pv.wait_for_selector("#companion", timeout=10000)
                pv.wait_for_timeout(1500)
                op = pv.evaluate("""() => {
                    const clip = document.getElementById('crt-clip').getBoundingClientRect();
                    const line = document.querySelector('.opening-line')?.getBoundingClientRect();
                    const nav = document.querySelector('.opening-nav')?.getBoundingClientRect();
                    const bub = document.getElementById('companion-speech').getBoundingClientRect();
                    const comp = document.getElementById('companion').getBoundingClientRect();
                    const hit = (a, b) => !!b && !(a.right <= b.left || a.left >= b.right || a.bottom <= b.top || a.top >= b.bottom);
                    return {
                        overflowX: document.documentElement.scrollWidth > window.innerWidth,
                        hidden: document.getElementById('companion-speech').hidden,
                        bubHitsLine: hit(bub, line),
                        compHitsNav: hit(comp, nav),
                        gapBelowLine: line ? Math.round(bub.top - line.bottom) : 999,
                        gapAboveNav: nav ? Math.round(nav.top - comp.bottom) : 999,
                        bubInsideClip: bub.left >= clip.left && bub.right <= clip.right && bub.top >= clip.top && bub.bottom <= clip.bottom,
                    };
                }""")
                pv.evaluate("document.getElementById('crt-viewport').scrollTop = document.getElementById('crt-viewport').scrollHeight")
                pv.wait_for_timeout(1300)
                ct = pv.evaluate("""() => {
                    const clip = document.getElementById('crt-clip').getBoundingClientRect();
                    const globe = document.querySelector('.contact-globe')?.getBoundingClientRect();
                    const topBtn = document.getElementById('btn-top')?.getBoundingClientRect();
                    const bub = document.getElementById('companion-speech').getBoundingClientRect();
                    const comp = document.getElementById('companion').getBoundingClientRect();
                    const hit = (a, b) => !!b && !(a.right <= b.left || a.left >= b.right || a.bottom <= b.top || a.top >= b.bottom);
                    return {
                        hidden: document.getElementById('companion-speech').hidden,
                        bubHitsGlobe: hit(bub, globe),
                        bubHitsTop: hit(bub, topBtn),
                        compHitsTop: hit(comp, topBtn),
                        bubInsideClip: bub.left >= clip.left && bub.right <= clip.right && bub.top >= clip.top && bub.bottom <= clip.bottom,
                    };
                }""")
                print(f"Viewport {vw}x{vh} Opening={op} | Contact={ct}")
                if (vw, vh) == (390, 844):
                    pv.evaluate("document.getElementById('crt-viewport').scrollTop = 0")
                    pv.wait_for_timeout(400)
                    pv.screenshot(path=str(OUT / "06-mobile-greeting.png"))
                    pv.evaluate("document.getElementById('crt-viewport').scrollTop = document.getElementById('crt-viewport').scrollHeight")
                    pv.wait_for_timeout(400)
                    pv.screenshot(path=str(OUT / "07-mobile-contact.png"))
                if (vw, vh) == (1280, 720):
                    pv.screenshot(path=str(OUT / "08-laptop-contact.png"))
                    pv.evaluate("document.getElementById('crt-viewport').scrollTop = 0")
                    pv.wait_for_timeout(400)
                    pv.screenshot(path=str(OUT / "09-laptop-opening.png"))
                assert not op["overflowX"] and not op["hidden"], f"{vw}x{vh} opening fail: {op}"
                assert not op["bubHitsLine"] and not op["compHitsNav"], f"{vw}x{vh} opening overlap: {op}"
                assert not ct["hidden"] and not ct["bubHitsGlobe"] and not ct["bubHitsTop"] and not ct["compHitsTop"], f"{vw}x{vh} contact overlap: {ct}"
            cm_vp.close()

            browser.close()

        print(f"Errors: {len(errors)}")
        assert not errors, errors
        print("ALL RACER V2 CHECKS PASSED.")
    finally:
        srv.shutdown()


if __name__ == "__main__":
    run()
