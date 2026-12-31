"""Run the visitor journey locally with Playwright Firefox, WebKit and Chrome."""
from pathlib import Path
import sys
import threading
from playwright.sync_api import sync_playwright

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import preview

OUT = preview.ROOT / 'test-results' / 'release'


def journey(browser, name, url, width, height, scale=1):
    page = browser.new_page(viewport=dict(width=width, height=height),
                            device_scale_factor=scale, reduced_motion='reduce')
    page.set_default_timeout(10500)
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.goto(url, wait_until='networkidle')
    page.wait_for_selector('#companion')
    assert page.locator('#portrait-canvas').evaluate('c=>c.width===1200')
    assert not page.locator('#corner-controls').is_visible()
    page.screenshot(path=OUT/f'{name}-{width}.png')
    viewport = page.locator('#crt-viewport')
    assert viewport.evaluate('v=>v.scrollWidth<=v.clientWidth+1')
    for slug in ('project-alpha','project-beta','project-gamma'):
        selector = f'[data-open-slug="{slug}"]'
        link = page.locator(selector).first
        link.evaluate("a=>a.scrollIntoView({block:'center',behavior:'instant'})")
        page.wait_for_timeout(220)
        previous = viewport.evaluate('v=>v.scrollTop')
        link.focus()
        page.keyboard.press('Enter')
        page.wait_for_selector('#btn-back')
        assert page.locator('#project-proof-canvas').get_attribute('aria-label')
        assert viewport.evaluate('v=>v.scrollWidth<=v.clientWidth+1')
        page.click('#btn-back')
        page.wait_for_selector(selector)
        page.wait_for_timeout(210)
        assert page.evaluate('s=>document.activeElement.matches(s)',selector)
        assert abs(viewport.evaluate('v=>v.scrollTop') - previous) < 5
    page.locator('.archive summary').first.click()
    assert page.locator('.archive details[open]').count() == 1
    page.click('[data-skill="Python"]')
    assert page.locator('.evidence:visible a').count() == 2
    page.keyboard.press('/')
    page.fill('.prompt input','fact')
    page.keyboard.press('Enter')
    page.wait_for_function("document.querySelector('.prompt output').textContent.length>0")
    page.keyboard.press('Escape')
    page.locator('.contact-email').scroll_into_view_if_needed()
    assert page.locator('.contact-email').get_attribute('href').startswith('mailto:')
    for target in ['tel:', 'https://github.com/', 'https://www.linkedin.com/', 'assets/Abhijit-S.pdf']:
        assert page.locator(f'.contact-links a[href^="{target}"]').count()==1, target
    if width < 500:
        page.click('#mini-contrast-btn')
        page.set_viewport_size(dict(width=height,height=width))
        page.wait_for_timeout(400)
        assert viewport.evaluate('v=>v.scrollWidth<=v.clientWidth+1')
        assert page.locator('#mini-brightness-btn').is_visible()
    page.emulate_media(reduced_motion='no-preference')
    page.wait_for_timeout(200)
    page.emulate_media(reduced_motion='reduce')
    assert not errors, errors
    print('PASS', name, width, height, 'scale', scale, flush=True)
    page.close()


def run():
    OUT.mkdir(parents=True,exist_ok=True)
    server = preview.PreviewServer(('127.0.0.1',0), preview.AllowlistHandler)
    threading.Thread(target=server.serve_forever, daemon=True).start()
    url=f'http://127.0.0.1:{server.server_port}/'
    failures=[]
    try:
        with sync_playwright() as pw:
            for name, engine, sizes in [
                ('Firefox', pw.firefox, [(1280,720,1),(390,844,1)]),
                ('WebKit', pw.webkit, [(1280,720,1),(390,844,1)]),
                ('Chrome', pw.chromium, [(320,568,2),(1536,864,1.25),(1280,720,1.5)])
            ]:
                browser=engine.launch(headless=True, **({'channel':'chrome'} if name=='Chrome' else {}))
                for size in sizes:
                    try:
                        journey(browser,name,url,*size)
                    except Exception as exc:
                        import traceback
                        failures.append((name,size,traceback.format_exc(limit=2)[-680:]))
                        print(failures[-1],flush=True)
                browser.close()
        assert not failures, len(failures)
    finally:
        server.shutdown()
        server.server_close()


if __name__ == '__main__':
    run()
