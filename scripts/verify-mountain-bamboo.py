"""运行 Vite 后，复现任务 05 的真实页面截图。"""
from pathlib import Path
import os
from playwright.sync_api import sync_playwright
from browser_helpers import INIT, tick

root = Path(__file__).resolve().parents[1]
out = root / 'screenshots/task05'
out.mkdir(parents=True, exist_ok=True)
base = os.getenv('INK_TEST_URL', 'http://127.0.0.1:5194')
with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH', str(Path.home()/'AppData/Local/ms-playwright/chromium-1243/chrome-win64/chrome.exe')), args=['--disable-accelerated-2d-canvas','--enable-unsafe-swiftshader','--use-angle=swiftshader'])
    page = browser.new_page(viewport={'width':1440,'height':900})
    page.route('https://**/*', lambda r: r.abort())
    page.add_init_script(INIT)
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    def shot(name):
        page.screenshot(path=out / (name+'.png'),timeout=120000)
        assert not errors, errors
    page.goto((root/'tasks/assets/ink-mountain-v1.html').as_uri(),timeout=120000)
    page.evaluate('renderAt(4)')
    shot('reference')
    page.goto(base+'/examples/vanilla/')
    choose = page.locator('.example[data-phrase="山有清风"]')
    choose.evaluate('e=>e.click()')
    tick(page,12)
    shot('mountain-light')
    page.locator('#themeBtn').evaluate('e=>e.click()')
    tick(page,2)
    shot('mountain-dark')
    page.set_viewport_size({'width':390,'height':844})
    page.reload()
    choose.evaluate('e=>e.click()')
    tick(page,12)
    shot('mountain-mobile')
    page.set_viewport_size({'width':1440,'height':900})
    page.goto((root/'tasks/assets/ink-bamboo-v2.html').as_uri())
    for mode in ('home','study','detail'):
        page.locator(f'[data-mode="{mode}"]').click()
        shot('bamboo-'+mode)
    page.locator('[data-mode="home"]').click()
    page.locator('#theme').click()
    shot('bamboo-dark')
    page.set_viewport_size({'width':390,'height':844})
    shot('bamboo-mobile')
    page.goto(base+'/scripts/harness.html')
    page.wait_for_function('window.ready', polling=50)
    page.evaluate("""() => {
      const host = document.createElement('div');
      host.style.cssText = 'width:360px;height:400px';
      document.body.append(host);
      window.ink = new Engine({container:host,renderer:'canvas',autoInk:false});
      ink.setText('山有清风');
    }""")
    born = page.evaluate('ink.env.state.motifCreateTime')
    tick(page, 3)
    assert 0 < page.evaluate('ink.stats.time') - born < 2000
    tick(page, 149)
    assert page.evaluate('ink.stats.time') - born > 50000
    page.evaluate("ink.setText('山有清风')")
    assert page.evaluate('ink.env.state.motifCreateTime') == born
    page.evaluate("ink.setText('竹影入窗');ink.setText('山有清风')")
    assert page.evaluate('ink.env.state.motifCreateTime') > born
    page.evaluate('ink.dropInk(.2,.75);ink.destroy()')
    assert not errors, errors
    browser.close()

