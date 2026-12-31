"""Measure uncached phone startup on a controlled link and exercise public mode."""
import sys
import threading
from pathlib import Path
from statistics import median
from playwright.sync_api import sync_playwright

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import preview

OBSERVER = """
window.bootTrace = {tasks: []};
new PerformanceObserver(list => {
  for (const entry of list.getEntries()) bootTrace.tasks.push(Math.round(entry.duration));
}).observe({type:'longtask', buffered:true});
const observer = new MutationObserver(() => {
  if (document.querySelector('#portrait-canvas')) {
    observer.disconnect();
    bootTrace.content = Math.round(performance.now());
    requestAnimationFrame(() => requestAnimationFrame(() => {
      bootTrace.paint = Math.round(performance.now());
    }));
  }
});
observer.observe(document, {childList:true,subtree:true});
"""


def measure(browser, url):
    p = browser.new_page(viewport={'width': 390, 'height': 844}, device_scale_factor=2,
                         is_mobile=True, has_touch=True)
    p.add_init_script(OBSERVER)
    errors = []
    p.on('pageerror', lambda err: errors.append(str(err)))
    session = p.context.new_cdp_session(p)
    session.send('Network.enable')
    session.send('Network.setCacheDisabled', {'cacheDisabled': True})
    session.send('Network.emulateNetworkConditions', {'offline': False, 'latency': 75,
                 'downloadThroughput': 800000, 'uploadThroughput': 400000})
    session.send('Emulation.setCPUThrottlingRate', {'rate': 4})
    p.goto(url, wait_until='commit')
    p.wait_for_function('bootTrace.paint && document.querySelector("#portrait-canvas")?.width===1200')
    p.wait_for_timeout(1150)
    result = p.evaluate("""() => {
      const resources = performance.getEntriesByType('resource');
      return {...bootTrace, bytes:resources.reduce((n,r)=>n+r.encodedBodySize,0),
        three:resources.some(r=>r.name.includes('/vendor/three')),
        longest:resources.sort((a,b)=>b.responseEnd-a.responseEnd).slice(0,5)
          .map(r=>[r.name.split('/').pop(),Math.round(r.responseEnd)])};
    }""")
    assert not errors, errors
    assert not p.locator('#corner-controls').is_visible()
    p.close()
    return result


def run():
    server = preview.PreviewServer(('127.0.0.1', 0), preview.AllowlistHandler)
    threading.Thread(target=server.serve_forever, daemon=True).start()
    url = f'http://127.0.0.1:{server.server_port}/'
    try:
        with sync_playwright() as pw:
            browser = pw.chromium.launch(channel='chrome', headless=True)
            runs = []
            for _ in range(3):
                runs.append(measure(browser, url))
                print(runs[-1], flush=True)
            print('Median time until first content frames (ms):', median(r['paint'] for r in runs))
            assert not any(r['three'] for r in runs), 'Compact phone should not need the 3D engine'
            browser.close()
    finally:
        server.shutdown()
        server.server_close()


if __name__ == '__main__':
    run()
