"""Run against preview.py with a clean browser profile."""
import json
from pathlib import Path
from playwright.sync_api import sync_playwright

URL = "http://127.0.0.1:8766/"
out = Path(__file__).resolve().parents[1] / 'test-results' / 'opening'
out.mkdir(parents=True, exist_ok=True)

with sync_playwright() as pw:
    browser = pw.chromium.launch(channel='chrome', headless=True)
    page = browser.new_page(viewport=dict(width=1440, height=900),
                            permissions=['clipboard-read', 'clipboard-write'])
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.set_default_timeout(5000)
    page.goto(URL + '?opening', wait_until='networkidle')
    page.click('[data-tab="opening"]')
    assert page.locator('[data-panel="opening"]').is_visible(), errors
    page.wait_for_timeout(1600)
    page.screenshot(path=out/'tuner.png')
    def choose(scene):
        page.click(f'[data-scene="{scene}"]')
        page.wait_for_selector(f'.hero-plate[data-look="{scene}"]')
    assert page.locator('.hero-plate').get_attribute('data-look') == 'companion'
    choose('mobius')
    assert not page.locator('[data-scene="wave"],[data-scene="globe"],[data-scene="desk"]').count()
    assert page.is_visible('#portrait-canvas')
    ribbon = page.locator('.opening-art')
    def pixels():
        return ribbon.locator('canvas').evaluate("e=>e.toDataURL()")
    initial = pixels()
    page.wait_for_timeout(220)
    assert pixels() != initial
    ribbon.click()
    paused = pixels()
    page.wait_for_timeout(220)
    assert pixels() == paused
    bounds = ribbon.bounding_box()
    x, y = bounds['x']+25, bounds['y']+bounds['height']/2
    page.mouse.move(x,y)
    page.mouse.down()
    page.mouse.move(x+55,y,steps=6)
    page.mouse.up()
    assert pixels() != paused and ribbon.get_attribute('aria-pressed') == 'true'
    page.click('#show-contact')
    globe = page.locator('#sec-contact .contact-globe')
    page.wait_for_timeout(1000)
    assert globe.evaluate("e=>e.getBoundingClientRect().bottom<=document.querySelector('#crt-viewport').getBoundingClientRect().bottom+1")
    globe.click()
    assert globe.get_attribute('aria-pressed') == 'true'
    page.screenshot(path=out/'contact-globe.png')
    for scene in ['mobius', 'knot', 'radar', 'kerala', 'policy']:
        choose(scene)
        page.locator('.opening-art').click()
        page.wait_for_timeout(150)
        page.screenshot(path=out/f'{scene}.png')
        assert page.locator('.opening-art').get_attribute('aria-pressed') == 'true'
    choose('kerala')
    page.locator('#opening-boot').fill('2.2')
    page.click('#opening-replay')
    assert page.locator('#crt-powerline').evaluate('e=>getComputedStyle(e).animationDuration') == '2.2s'
    page.click('[data-look-key="chapters"]')
    assert not page.locator('.opening-nav').count()
    page.click('[data-look-key="chapters"]')
    page.click('.opening-nav button:nth-child(2)')
    page.wait_for_function('document.querySelector("#crt-viewport").scrollTop > 50')
    assert 'Curious enough' in page.locator('#opening-pick option:checked').inner_text()
    page.select_option('#opening-pick',label='No tagline')
    assert page.locator('.opening-line').count()==0
    page.select_option('#opening-pick',label='I build tools. Then I try to break them.')
    page.reload(wait_until='networkidle')
    assert page.locator('.opening-line').inner_text()=='I build tools. Then I try to break them.'
    page.click('[data-tab="opening"]')
    page.fill('#opening-line', 'Test <b>as text</b>')
    assert page.locator('.opening-line').inner_text() == 'Test <b>as text</b>'
    page.click('#opening-before')
    assert not page.locator('.opening-art, .contact-globe').count()
    page.click('#opening-before')
    page.click('#tune-replay')
    assert not page.is_visible('#tune-drawer')
    page.keyboard.press('Escape')
    assert not page.locator('#crt-powerline.is-running').count()
    page.reload(wait_until='networkidle')
    assert page.locator('.hero-plate').get_attribute('data-look') == 'kerala'
    page.click('#tune-copy')
    saved = json.loads(page.evaluate('navigator.clipboard.readText()'))
    assert saved['opening']['scene'] == 'kerala'
    assert saved['opening']['seconds'] == 2.2
    assert saved['opening']['line'] == 'Test <b>as text</b>'
    page.click('#tune-reset')
    assert page.locator('.hero-plate').get_attribute('data-look') == 'companion'
    page.click('[data-tab="opening"]')
    page.emulate_media(reduced_motion='reduce')
    for width,height in [(1280,720),(768,1024),(390,844),(320,568)]:
        page.set_viewport_size(dict(width=width,height=height))
        for scene in ['mobius','kerala','policy']:
            choose(scene)
            page.click('#tune-replay')
            page.wait_for_timeout(370)
            assert not page.locator('#crt-powerline.is-running').count()
            assert page.locator('#crt-viewport').evaluate('e=>e.scrollWidth<=e.clientWidth+1'), (width,scene)
            page.screenshot(path=out/f'{width}-{scene}.png')
            if scene == 'mobius':
                page.click('.opening-nav button:last-child')
                globe.scroll_into_view_if_needed()
                assert page.locator('#crt-viewport').evaluate('e=>e.scrollWidth<=e.clientWidth+1')
                assert page.locator('.contact-email .type-reserve').evaluate('e=>e.getClientRects().length === 1')
                page.screenshot(path=out/f'{width}-contact.png')
            page.click('#tune-trigger')
    for old in ['wave','globe','desk']:
        page.evaluate("localStorage.removeItem('crt-opening-choices-v2')")
        page.evaluate("id=>localStorage.setItem('crt-opening-choices-v1',JSON.stringify({scene:id,line:'Saved'}))",old)
        page.reload(wait_until='networkidle')
        assert page.locator('#hero-plate').get_attribute('data-look')=='companion', (old, page.url, errors, page.evaluate("localStorage.getItem('crt-opening-choices-v2')"))
        assert page.locator('.opening-line').inner_text() == 'Saved'
    assert not page.evaluate("localStorage.getItem('crt-portfolio-tune-v2')")
    page.goto(URL, wait_until='networkidle')
    page.wait_for_selector('#companion')
    assert not page.is_visible('#tune-drawer')
    assert not errors, errors
    browser.close()
    print('PASS 5 opening scenes, Contact globe, migration, CP2, Start, skip, persistence, export, reset, responsive layout, reduced motion, original isolation')
