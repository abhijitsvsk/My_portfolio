"""Run with preview.py on localhost. Uses a fresh Chrome profile."""
import json
from pathlib import Path
from playwright.sync_api import sync_playwright

out=Path(__file__).resolve().parents[1]/'test-results'/'companion'
out.mkdir(parents=True,exist_ok=True)
url='http://127.0.0.1:8766/'
with sync_playwright() as pw:
    browser=pw.chromium.launch(channel='chrome',headless=True)
    p=browser.new_page(viewport=dict(width=1440,height=900),permissions=['clipboard-read','clipboard-write'])
    p.set_default_timeout(5500)
    errors=[]
    p.on('pageerror',lambda e: errors.append(str(e)))
    p.goto(url+'?opening',wait_until='networkidle')
    buddy=p.locator('#companion')
    buddy.wait_for()
    def snap(name):
        p.screenshot(path=out/(name+'.png'))
    def scroll(value):
        p.eval_on_selector('#crt-viewport','(e,v)=>e.scrollTop=v',value)
        p.wait_for_timeout(360)
    def safe():
        assert buddy.is_visible(), 'Character failed to find a clear spot'
        result=p.evaluate("""()=>{
          const v=document.querySelector('#crt-viewport').getBoundingClientRect(), hits=[];
          for (const el of document.querySelectorAll('#companion, #companion-speech:not([hidden])')) {
            if(getComputedStyle(el).visibility==='hidden')continue;
            const b=el.getBoundingClientRect();
            if (b.left<v.left-1||b.top<v.top-1||b.bottom>v.bottom+1||b.right>v.right+1)hits.push('outside');
            for(const node of document.querySelectorAll('#crt-content a,#crt-content button,.project-card,.portrait-wrap,.proof-stage,.type-reserve,.hero-name-line,.opening-role,.opening-line')) {
              for(const r of node.getClientRects())if(r.width && r.height && b.left<r.right-1 && b.right>r.left+1 && b.top<r.bottom-1 && b.bottom>r.top+1)hits.push(node.className);
            }
          }
          return hits;
        }""")
        assert not result,result
    p.click('[data-tab="character"]')
    p.select_option('#select-act','coffee')
    p.click('#try-act')
    p.wait_for_selector('#companion[data-action="coffee"]')
    scroll(980)
    p.click('#tour')
    p.wait_for_selector('#companion[data-action="wave"]')
    p.click('#tour')
    assert 'Preview' in p.inner_text('#tour')
    p.click('[data-act="greet"]')
    p.wait_for_function("document.querySelector('#companion-speech')?.innerText.includes('there.')")
    safe()
    snap('tuner')
    assert p.locator('.portrait-wrap').bounding_box()['x'] < p.locator('.hero-name').bounding_box()['x']
    for style in ['scout','hood','classic','racer']:
        p.click('.buddy-styles [data-style-id="'+style+'"]')
        assert buddy.get_attribute('data-style-id')==style
    p.fill('#buddy-large','112')
    p.fill('#buddy-small','46')
    p.click('#tune-copy')
    config=json.loads(p.evaluate('navigator.clipboard.readText()'))
    assert config['opening']['character']['small']==46
    p.click('#tune-replay')
    p.wait_for_timeout(900)
    p.keyboard.press('Escape')
    p.wait_for_timeout(3500)
    safe()
    snap('opening')
    h=buddy.bounding_box()['height']
    scroll(220)
    assert buddy.bounding_box()['height']<h
    p.click('.opening-nav button:nth-child(1)')
    p.wait_for_timeout(1400)
    safe()
    snap('profile')
    assert buddy.bounding_box()['height']<=46
    p.click('[data-open-slug="project-alpha"]')
    p.wait_for_selector('.detail-view')
    p.wait_for_timeout(450)
    safe()
    snap('detail')
    p.click('#btn-back')
    p.wait_for_selector('.hero-plate')
    p.wait_for_timeout(400)
    scroll(99999)
    p.wait_for_timeout(1600)
    safe()
    snap('contact')
    assert buddy.get_attribute('data-place')=='contact'
    p.click('#btn-top')
    p.wait_for_timeout(1500)
    assert buddy.bounding_box()['height']==h
    buddy.click()
    p.wait_for_timeout(120)
    assert buddy.get_attribute('data-action') in ('wave','thumb','smile')
    p.click('#tune-trigger')
    p.click('#compare-cp3')
    p.wait_for_selector('[data-look="mobius"]')
    assert not buddy.count()
    p.click('#compare-cp3')
    buddy.wait_for()
    p.reload(wait_until='networkidle')
    buddy.wait_for()
    assert p.input_value('#buddy-small')=='46'
    p.click('#tune-close')
    p.emulate_media(reduced_motion='reduce')
    for w,h in [(1280,720),(768,1024),(390,844),(320,568)]:
        p.set_viewport_size(dict(width=w,height=h))
        p.wait_for_timeout(400)
        scroll(0)
        safe()
        snap(str(w))
        assert p.eval_on_selector('#crt-viewport','e=>e.scrollWidth<=e.clientWidth+1')
        total=p.eval_on_selector('#crt-viewport','e=>e.scrollHeight-e.clientHeight')
        for j in range(1,11):
            scroll(total*j/10)
            try: safe()
            except AssertionError as e: snap('failure'); raise AssertionError((w,j,e))
            if j in (5,10):snap(f'{w}-{j}')
        assert buddy.get_attribute('data-place')=='contact'
    for w,h in [(320,568),(390,844)]:
        p.set_viewport_size(dict(width=w,height=h))
        p.goto(url+'?dev=1',wait_until='networkidle')
        buddy.wait_for()
        safe()
        p.click('.opening-nav button:last-child')
        p.wait_for_selector('#companion[data-place="contact"]')
        p.wait_for_timeout(650)
        snap(f'{w}-hello')
        safe()
        assert p.is_visible('#companion-speech') and 'Your turn' in p.inner_text('#companion-speech'),w
    p.click('#tune-trigger')
    assert p.locator('.tune-panel:visible').count()==1
    p.click('#tune-close')
    scroll(0)
    box=buddy.bounding_box()
    touch=p.context.new_cdp_session(p)
    touch.send('Emulation.setTouchEmulationEnabled',{'enabled':True})
    for step in range(6):
        touch.send('Input.dispatchTouchEvent',{'type':'touchMove' if step else 'touchStart',
            'touchPoints':[dict(x=box['x']+box['width']/2,y=box['y']+box['height']/2-step*25)]})
    touch.send('Input.dispatchTouchEvent',{'type':'touchEnd','touchPoints':[]})
    p.wait_for_function("document.querySelector('#crt-viewport').scrollTop>50")
    assert not errors,errors
    print('PASS companion layout, variants, greeting, scale, activity, tour start/stop, export, CP3, project/back, reverse, 40 scroll positions, reduced motion, mobile Contact, simulated swipe, regular link')
    browser.close()
