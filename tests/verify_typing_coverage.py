"""Exercise actual typing on static and interactive portfolio content."""
from pathlib import Path
import sys
import threading
from playwright.sync_api import sync_playwright
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import preview

def run(browser, url, width):
    p = browser.new_page(viewport=dict(width=width,height=844), reduced_motion='no-preference')
    p.set_default_timeout(6000)
    errors=[]
    p.on('pageerror',lambda err: errors.append(str(err)))
    p.add_init_script("""window.steps = new WeakSet();
      new MutationObserver(changes=>{
        for(const {target:e} of changes){
          const covered = +getComputedStyle(document.querySelector('#crt-powerline')).opacity > .6;
          if(!covered && e.dataset.typed && e.dataset.typed.length<e.textContent.length) steps.add(e);
        }
      }).observe(document,{subtree:true,attributes:true,attributeFilter:['data-typed']});""")
    p.goto(url, wait_until='networkidle')
    def typed(selector):
        p.wait_for_function("""s=>{const el=document.querySelector(s);
          return el && steps.has(el) && el.dataset.typed===el.textContent}""",arg=selector)
    def show(selector):
        p.locator(selector).first.evaluate("el=>el.scrollIntoView({block:'center',behavior:'instant'})")
    typed('.hero-name-line [data-type="copy"]')
    typed('.opening-role')
    typed('.opening-line')
    show('.interest-board')
    typed('.interest-tile span[data-type]')
    p.locator('.interest-tile').first.click()
    typed('.interest-output')
    show('.project-card')
    typed('.project-card-meta .file-name')
    show('.archive')
    p.locator('.archive summary').first.click()
    typed('.archive details[open] p')
    show('[data-skill="Python"]')
    p.click('[data-skill="Python"]')
    typed('.evidence:not([hidden]) a span')
    show('.contact-links')
    typed('.contact-link-key span[data-type]')
    p.keyboard.press('/')
    p.fill('.prompt input','credits')
    p.keyboard.press('Enter')
    typed('.prompt output span')
    p.keyboard.press('Escape')
    p.locator('.project-arrow').first.click()
    typed('.detail-meta-id')
    show('.proof-bar')
    typed('.proof-bar > span')
    p.emulate_media(reduced_motion='reduce')
    p.wait_for_function("""[...document.querySelectorAll('[data-type="copy"]')].every(
      el => el.dataset.typed === el.textContent)""")
    assert not errors, errors
    print('PASS',width,'opening, interests, cards, archive, skill evidence, contact, terminal, detail, reduced motion',flush=True)
    p.close()

if __name__ == '__main__':
    srv=preview.PreviewServer(('127.0.0.1',0),preview.AllowlistHandler)
    threading.Thread(target=srv.serve_forever,daemon=True).start()
    try:
        with sync_playwright() as pw:
            browser=pw.chromium.launch(channel='chrome', headless=True)
            for width in (390,1440):
                run(browser,f'http://127.0.0.1:{srv.server_port}/',width)
            browser.close()
    finally:
        srv.shutdown()
        srv.server_close()
