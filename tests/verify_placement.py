"""Regression checks for movement, gesture conflicts, and speech. Use an isolated loopback server."""
from pathlib import Path
import threading
import sys
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
import preview
from playwright.sync_api import sync_playwright

OUT=Path(__file__).resolve().parents[1]/'test-results'/'character-review'
OUT.mkdir(parents=True,exist_ok=True)

def run():
    server=preview.PreviewServer(('127.0.0.1',0),preview.AllowlistHandler)
    threading.Thread(target=server.serve_forever,daemon=True).start()
    try:
        with sync_playwright() as pw:
            browser=pw.chromium.launch(channel='chrome',headless=True)
            check(browser,'http://127.0.0.1:%d/'%server.server_address[1])
            browser.close()
    finally:
        server.shutdown()
        server.server_close()

def check(browser,url):
    errors=[]
    def new(w,h):
        page=browser.new_page(viewport=dict(width=w,height=h))
        page.on("pageerror",lambda e:errors.append(str(e)))
        page.set_default_timeout(7500)
        page.goto(url+'?dev=1',wait_until='networkidle')
        page.wait_for_selector('#companion')
        return page
    p=new(1440,900)
    threshold=p.evaluate("""async()=>{
      const v=document.querySelector('#crt-viewport'),c=document.querySelector('#companion'),r=[];
      for(const off of [-1,0,1]){
        v.scrollTop=Math.floor(v.clientHeight*.35)+off;
        await new Promise(cb=>setTimeout(cb,360));
        r.push(Math.round(c.getBoundingClientRect().y));
      }
      return r;
    }""")
    assert max(threshold)-min(threshold)<12,threshold
    print('35% scroll boundary',threshold)
    p.click('#tune-trigger')
    p.click('[data-tab=character]')
    p.select_option('[data-buddy=talk]','once')
    p.click('#tune-close')
    p.wait_for_timeout(400)
    p.eval_on_selector('#sec-work','e=>e.scrollIntoView({behavior:"instant"})')
    p.wait_for_timeout(600)
    for i in range(2):
        p.click('[data-open-slug="project-alpha"]')
        p.wait_for_selector('.detail-view')
        p.wait_for_timeout(500)
        assert p.is_visible('#companion-speech')==(i==0),i
        p.click('#btn-back')
        p.wait_for_selector('.project-card')
        p.wait_for_timeout(480)
        assert not p.is_visible('#companion-speech')
    p.click('#tune-trigger')
    p.select_option('[data-buddy=talk]','quiet')
    p.click('#tune-close')
    p.eval_on_selector('#crt-viewport','e=>e.scrollTop=e.scrollHeight')
    p.wait_for_timeout(500)
    p.click('#btn-top')
    p.wait_for_function("document.querySelector('#crt-viewport').scrollTop<1")
    p.wait_for_timeout(450)
    for y,pose in [(320,'dash'),(120,'brake')]:
        p.eval_on_selector('#crt-viewport','(e,y)=>e.scrollTop=y',y)
        p.wait_for_selector('#companion[data-action='+pose+']',timeout=1000)
    print('Once, project/back, quiet return and scroll poses passed')
    p.close()
    for w,h in [(390,844),(320,568),(768,1024),(1440,900)]:
        p=new(w,h)
        assert p.get_attribute('#app-stage','data-editing')=='false'
        p.emulate_media(reduced_motion='reduce')
        p.wait_for_timeout(400)
        failures=p.evaluate("""async()=>{
          const $=s=>document.querySelector(s),v=$('#crt-viewport'),c=$('#companion'),b=$('#companion-speech'),hits=[];
          const wait=()=>new Promise(cb=>requestAnimationFrame(()=>requestAnimationFrame(cb)));
          const overlap=(a,r)=>Math.min(a.right,r.right)>Math.max(a.left,r.left)+.5 && Math.min(a.bottom,r.bottom)>Math.max(a.top,r.top)+.5;
          for(let i=0;i<=40;i++){
            v.scrollTop=(v.scrollHeight-v.clientHeight)*i/40;
            await wait();
            if(!c.offsetWidth)hits.push([i,'missing driver']);
            for(const obj of [c,b]){
              if(!obj.offsetWidth||getComputedStyle(obj).visibility==='hidden')continue;
              const a=obj.getBoundingClientRect();
              for(const n of v.querySelectorAll('a,button,.project-card,.type-reserve,.portrait-wrap,.opening-line,.proof-stage,.opening-role,.opening-focus,[data-protect],.opening-nav,.hero-name-line,.contact-foot')){
                for(const r of n.getClientRects())if(r.width&&r.height&&overlap(a,r))hits.push([i,obj.id,n.id||n.className]);
              }
            }
          }
          return hits;
        }""")
        assert not failures,(w,failures[:8])
        print(w,'41 clear stops')
        p.wait_for_timeout(380)
        p.screenshot(path=OUT/f'fixed-contact-{w}.png')
        if w==320:
            for name in ['profile','work','stack','contact']:
                p.eval_on_selector('#sec-'+name,'e=>e.scrollIntoView({behavior:"instant"})')
                p.wait_for_timeout(400)
                assert p.is_visible('#companion-speech'),name
            p.eval_on_selector('[data-open-slug="project-alpha"]','e=>e.click()')
            p.wait_for_selector('.detail-view')
            p.wait_for_timeout(430)
            assert p.is_visible('#companion-speech')
            back=p.locator('#btn-back').bounding_box()
            msg=p.locator('#companion-speech').bounding_box()
            assert msg['x']>back['x']+back['width'] or msg['y']>back['y']+back['height']
        if w==390:
            p.locator('.project-arrow').nth(2).evaluate('e=>e.scrollIntoView({block:"center",behavior:"instant"})')
            p.wait_for_timeout(450)
            p.screenshot(path=OUT/'fixed-arrow.png')
            r=p.locator('.project-arrow').nth(2).bounding_box()
            p.mouse.click(r['x']+r['width']/2,r['y']+r['height']/2)
            p.wait_for_selector('.detail-view')
        p.close()
    assert not errors,errors
    print('PASS racer placement, dialogue, navigation and hit tests')

if __name__=='__main__':
    run()
