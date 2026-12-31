"""Check visible typing cadence after a section jump and reverse scrolling."""
from pathlib import Path
import sys
import threading
from playwright.sync_api import sync_playwright

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import preview


def check(browser, url, width, height):
    page = browser.new_page(viewport=dict(width=width, height=height), reduced_motion='no-preference')
    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)))
    page.goto(url, wait_until='networkidle')
    page.wait_for_selector('#sec-profile')
    result = page.evaluate("""async () => {
      const section = document.querySelector('#sec-profile');
      const fields = [...section.querySelectorAll('.section-heading,.intro-line')].slice(0,3);
      const lengths = fields.map(el => el.dataset.fullText.length);
      const chars = el => el.querySelector('.type-overlay').textContent.length;
      const frames = fields.map(() => []);
      const start = performance.now();
      section.scrollIntoView({behavior:'instant'});
      while (performance.now() - start < 2600) {
        await new Promise(requestAnimationFrame);
        fields.forEach((el,i) => {
          const count = chars(el);
          if (count && count !== frames[i].at(-1)?.count) {
            frames[i].push({count,ms:Math.round(performance.now()-start)});
          }
        });
        if (fields.every((el,i) => chars(el) === lengths[i])) break;
      }
      return frames.map((f,i) => [lengths[i],f.length,f[0]?.ms,f.at(-1)?.ms,f.at(-1)?.count]);
    }""")
    print(width, 'length, steps, first ms, last ms, shown', result, flush=True)
    for length, steps, first, last, shown in result:
        assert shown == length and last < 2500, result
        assert steps >= min(7,length) and last-first >= min(800,(length-1)*15), result
    assert result[0][2] < result[2][2], result
    page.eval_on_selector('#crt-viewport', 'v => v.scrollTop = 0')
    page.wait_for_function("!document.querySelector('#sec-profile .type-overlay').textContent", timeout=1800)
    page.emulate_media(reduced_motion='reduce')
    page.wait_for_function("""[...document.querySelectorAll('.type-host')].every(
      el => el.querySelector('.type-overlay').textContent === el.dataset.fullText)""")
    assert not errors, errors
    page.close()


if __name__ == '__main__':
    srv = preview.PreviewServer(('127.0.0.1', 0), preview.AllowlistHandler)
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    try:
        with sync_playwright() as pw:
            b = pw.chromium.launch(channel='chrome', headless=True)
            for w,h in [(390,844),(1440,900),(320,568)]:
                check(b, f'http://127.0.0.1:{srv.server_port}/', w,h)
            b.close()
    finally:
        srv.shutdown()
        srv.server_close()
