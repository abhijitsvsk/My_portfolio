"""Exercise the content, layout editor and interaction layer using a fresh Chrome profile."""
from pathlib import Path
from io import BytesIO
from PIL import Image
import sys, threading
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import preview
from playwright.sync_api import sync_playwright

OUT=preview.ROOT/'test-results'/'content'
OUT.mkdir(parents=True,exist_ok=True)
def run():
    srv=preview.PreviewServer(('127.0.0.1',0),preview.AllowlistHandler)
    threading.Thread(target=srv.serve_forever,daemon=True).start()
    try:
        with sync_playwright() as pw:
            b=pw.chromium.launch(channel='chrome',headless=True)
            p=b.new_page(viewport=dict(width=1440,height=900),reduced_motion='reduce')
            p.set_default_timeout(8500)
            p.set_default_navigation_timeout(30000)
            errors=[]
            p.on('pageerror',lambda e:errors.append(str(e)))
            p.goto(f'http://127.0.0.1:{srv.server_port}/?dev=1',wait_until='networkidle')
            p.wait_for_selector('.interest-tile',state='attached')
            assert p.locator('.interest-tile').count()==5
            # The selected crop already contains its CRT treatment. Verify all RGBA
            # values against the PNG without printing or exporting portrait pixels.
            def check_portrait():
                p.wait_for_function("document.querySelector('#portrait-canvas')?.width===1200")
                assert p.eval_on_selector('#portrait-canvas',"""async c=>{
                  const img=new Image();
                  img.src='assets/portrait.png';
                  await img.decode();
                  if(c.width!==img.naturalWidth || c.height!==img.naturalHeight)return false;
                  const ref=document.createElement('canvas');
                  ref.width=c.width;ref.height=c.height;
                  ref.getContext('2d').drawImage(img,0,0);
                  const pixels=e=>e.getContext('2d').getImageData(0,0,c.width,c.height).data;
                  const a=pixels(c),b=pixels(ref);
                  return a.every((v,i)=>v===b[i]);
                }""")
            check_portrait()
            assert p.locator('#sl-photoTint').is_disabled()
            sample=BytesIO()
            Image.new('RGB',(90,110),'green').save(sample,format='PNG')
            p.set_input_files('#photo-file',dict(name='test.png',mimeType='image/png',buffer=sample.getvalue()))
            p.wait_for_function("document.querySelector('#portrait-canvas').width===90")
            assert p.locator('#sl-photoTint').is_enabled()
            p.eval_on_selector('#photo-reset','button=>button.click()')
            check_portrait()
            print('PASS exact portrait, temporary photo preview and reset')
            assert 'Stubborn enough' in p.inner_text('.opening-line')
            assert 'WHO AM I' in p.inner_text('#sec-profile')
            assert '9.25' in p.inner_text('#sec-profile')
            assert 'example.com' not in p.inner_text('#crt-content')
            phone=p.locator('#sec-contact a[href^="tel:"]')
            assert phone.count()==1
            number=phone.locator('.contact-value').text_content().replace(' ','')
            assert number.startswith('+91') and len(number)==13 and number[1:].isdigit()
            assert phone.get_attribute('href')=='tel:'+number and not phone.get_attribute('target')
            assert p.locator('.contact-box a').first.get_attribute('href').startswith('mailto:')
            assert p.request.get(p.locator('a[href$=".pdf"]').first.evaluate('e=>e.href')).body().startswith(b'%PDF')
            base=f'http://127.0.0.1:{srv.server_port}/'
            assert p.request.get(base+'docs/checkpoints/cp7-pre-content/README.md').status==403
            assert p.request.get(base+'assets/private.pdf').status==403
            assert p.locator('.project-card').count()==3
            assert p.locator('.archive details').count()==3
            assert p.locator('.contact-box [data-icon]').evaluate_all(
                "a=>a.map(n=>n.dataset.icon)") == ['email','copy','phone','github','linkedin','resume','pin']
            def show(selector):
                p.eval_on_selector(selector,'e=>e.scrollIntoView({block:"center",behavior:"instant"})')
                p.wait_for_timeout(380)
            def snap(name):
                p.screenshot(path=OUT/(name+'.png'))
            def check_tiles():
                assert p.eval_on_selector('.interest-board',"""e=>{
                  const bounds=e.getBoundingClientRect(), rs=[...e.children].map(t=>t.getBoundingClientRect());
                  return rs.every((r,i)=>r.x>=bounds.x-.1 && r.right<=bounds.right+.1 &&
                    r.y>=bounds.y-.1 && r.bottom<=bounds.bottom+.1 &&
                    rs.every((b,j)=>i===j || b.x>=r.right || b.right<=r.x || b.y>=r.bottom || b.bottom<=r.y))
                }""")
            snap('opening')
            show('#sec-profile')
            snap('profile')
            show('.interest-board')
            check_tiles()
            def motions():
                return p.eval_on_selector_all('.interest-tile svg',"""icons=>icons.map(icon=>
                  icon.getAnimations({subtree:true}).map(a=>a.animationName))""")
            assert not any(motions())
            p.emulate_media(reduced_motion='no-preference')
            idle=motions()
            assert all(idle) and len({m[0] for m in idle})==5,idle
            for i in range(5):
                tile=p.locator('.interest-tile').nth(i)
                tile.evaluate("""e=>{
                  const [a]=e.querySelector('svg').getAnimations({subtree:true});
                  a.currentTime=a.effect.getTiming().delay+3000;
                }""")
                tile.hover()
                assert tile.evaluate("""e=>{
                  const [a]=e.querySelector('svg').getAnimations({subtree:true});
                  return a.currentTime-a.effect.getTiming().delay<1000;
                }"""),i
            show('.contact-links')
            def contact_motions():
                return p.eval_on_selector_all('.contact-box .pixel-icon',"""icons=>icons.flatMap(icon=>
                  icon.getAnimations({subtree:true}).map(a=>a.animationName))""")
            assert len(set(contact_motions()))==6,contact_motions()
            for control in p.locator('.contact-email, .contact-link-row a').all():
                row=control.locator('..')
                icon=row.locator('.pixel-icon').first
                icon.evaluate("""e=>{
                  const [a]=e.getAnimations({subtree:true});
                  a.currentTime=a.effect.getTiming().delay+3000;
                }""")
                control.hover()
                assert icon.evaluate("""e=>{
                  const [a]=e.getAnimations({subtree:true});
                  return a.currentTime-a.effect.getTiming().delay<1000;
                }""")
            p.emulate_media(reduced_motion='reduce')
            assert not contact_motions()
            print('PASS staggered contact gestures, hover and reduced motion')
            show('.interest-board')
            assert not any(motions())
            print('PASS five distinct icon animations, hover, reduced motion')
            for i,word in enumerate(['Movies','round','Lights','engineering','post-credits']):
                p.locator('.interest-tile').nth(i).click()
                assert word in p.inner_text('.interest-output')
            snap('interests')
            p.click('#tune-trigger')
            p.click('[data-tab=elements]')
            p.click('#el-edit-toggle')
            p.click('#tune-close')
            show('.interest-board')
            def drag(el,dx,dy):
                r=el.bounding_box()
                x,y=r['x']+r['width']/2,r['y']+r['height']/2
                p.mouse.move(x,y)
                p.mouse.down()
                p.mouse.move(x+dx,y+dy,steps=8)
                p.mouse.up()
                p.wait_for_timeout(140)
                check_tiles()
            tile=p.locator('.interest-tile').first
            before=tile.bounding_box()
            drag(tile,before['width']+10,0)
            assert tile.bounding_box()['x']>before['x']+50
            drag(tile.locator('i'),-31,0)
            assert tile.bounding_box()['width']<before['width']-15
            tile.focus()
            p.keyboard.press('ArrowRight')
            changed=tile.bounding_box()
            assert changed['x']>before['x']+before['width']+10
            p.reload(wait_until='networkidle')
            p.wait_for_selector('.interest-tile',state='attached')
            assert p.get_attribute('#app-stage','data-editing')=='false'
            after=tile.bounding_box()
            assert abs(changed['x']-after['x'])<1 and abs(changed['width']-after['width'])<1
            print('PASS tap, swap, resize, keyboard, reload')
            for w,h in [(320,568),(390,844),(768,1024),(1280,720),(1440,900)]:
                p.set_viewport_size(dict(width=w,height=h))
                show('.interest-board')
                check_tiles()
                assert p.eval_on_selector('#sec-profile',"""e=>{
                  const ordered=[...e.querySelectorAll('.chapter-label,.intro-line,.bio-facts,.interest-board,.interest-output,.achievement')];
                  return ordered.every((n,i)=>!i || n.getBoundingClientRect().top>=ordered[i-1].getBoundingClientRect().bottom-1);
                }"""),w
                assert p.eval_on_selector('#crt-viewport','e=>e.scrollWidth<=e.clientWidth+1'),w
                assert p.eval_on_selector('.contact-email .type-reserve','e=>e.getClientRects().length===1'),w
                if w==390:
                    assert tile.bounding_box()['x']<50
                    snap('interests-mobile')
                show('.contact-email-row')
                assert p.eval_on_selector_all('.contact-link-row',"""rows=>rows.length===4 && rows.every(row=>{
                  const svg=row.querySelector('svg').getBoundingClientRect();
                  const label=row.querySelector('.contact-link-key').getBoundingClientRect();
                  const value=row.querySelector('.contact-value');
                  const v=value.getBoundingClientRect();
                  const a=row.querySelector('a').getBoundingClientRect();
                  return svg.width>=28 && svg.height>=28 && a.height>=44 && label.right<=v.left &&
                    value.scrollWidth<=value.clientWidth+1 && v.right<=a.right+1 && v.height<36;
                })"""),w
                if w in [390,1440]:snap('contact-'+str(w))
                if w==320:
                    p.keyboard.press('/')
                    p.fill('.prompt input','fact')
                    p.keyboard.press('Enter')
                    p.wait_for_timeout(450)
                    assert p.inner_text('.prompt output')
                    assert p.eval_on_selector('.prompt output','e=>e.getBoundingClientRect().bottom<=document.querySelector("#crt-viewport").getBoundingClientRect().bottom')
                    snap('terminal-mobile')
                    p.keyboard.press('Escape')
                if w==1440:assert abs(tile.bounding_box()['x']-changed['x'])<1
            p.click('#tune-trigger')
            p.click('[data-tab=elements]')
            p.click('#interest-reset')
            p.click('#tune-close')
            show('.interest-board')
            assert abs(tile.bounding_box()['x']-before['x'])<1
            for d in p.locator('.archive details').all():
                d.locator('summary').click()
                assert d.locator('a').is_visible()
                assert 'github.com/' in d.locator('a').get_attribute('href')
            show('.archive')
            snap('archive')
            p.click('[data-skill="Python"]')
            assert p.locator('.evidence:visible a').count()==2
            p.locator('.evidence:visible a').last.click()
            p.wait_for_selector('.detail-title')
            assert 'The Commandment' in p.inner_text('.detail-title')
            assert '71 of 75' in p.inner_text('.detail-view')
            snap('commandment')
            p.click('#btn-back')
            p.wait_for_selector('#sec-profile')
            check_portrait()
            p.keyboard.press('/')
            p.fill('.prompt input','projects')
            p.keyboard.press('Enter')
            assert not p.is_visible('.prompt')
            assert p.eval_on_selector('#sec-work','e=>document.activeElement===e')
            p.eval_on_selector('#crt-viewport','e=>e.scrollTop=e.scrollHeight')
            p.wait_for_function("document.querySelector('.credit').textContent.includes('WILL RETURN')",timeout=13000)
            print('PASS archive, project evidence, navigation, terminal, credits, five sizes')
            assert not errors,errors
            b.close()
            print('PASS content, links and private checkpoint')
    finally:
        srv.shutdown()
        srv.server_close()

if __name__=='__main__':
    run()
