"""运行 5194 端口的示例后，验证实际引擎中的竹景、局部风动及输入交互。"""
import json
import os
from pathlib import Path
from playwright.sync_api import sync_playwright
from browser_helpers import INIT, tick

ROOT = Path(__file__).resolve().parents[1]
BASE = os.getenv('INK_TEST_URL', 'http://127.0.0.1:5194')
OUT = ROOT / 'test-results/bamboo'
OUT.mkdir(exist_ok=True, parents=True)
errors = []
with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'),
        args=['--enable-unsafe-swiftshader', '--use-angle=swiftshader', '--disable-accelerated-2d-canvas'])
    page = browser.new_page(viewport={'width': 1080, 'height': 760})
    page.on('pageerror', lambda error: errors.append(str(error)))
    page.add_init_script(INIT)
    page.goto(BASE + '/scripts/harness.html')
    page.wait_for_function('window.ready', polling=50)
    page.evaluate("""() => {
      document.body.style.margin='0';
      const container = document.createElement('div');
      container.style.cssText = 'position:relative;width:1050px;height:740px';
      document.body.append(container);
      window.ink = new Engine({container, renderer:'canvas',autoInk:false});
      ink.setText('疏竹曳影');
    }""")
    page.wait_for_selector('.ink-bamboo[data-ready=true]', state='attached')
    tick(page, 3)
    page.evaluate("""() => {
      const canvas = () => ink.verse.layers.base;
      window.pixels = () => new Uint32Array(canvas().getContext('2d')
        .getImageData(0,0,canvas().width,canvas().height).data.buffer);
      window.base = pixels();
      window.diff = () => {
        const p=pixels();
        let changed=0, stem=0;
        for(let i=0;i<p.length;i++) if(p[i]!==base[i]){
          changed++;
          if(i%canvas().width < canvas().width*.12 && i/canvas().width > canvas().height*.42) stem++;
        }
        return [changed,stem];
      };
    }""")
    changes = []
    for _ in range(28):
        tick(page, 1)
        changes.append(page.evaluate('diff()'))
    assert any(n > 20 for n, _ in changes) and max(n for n, _ in changes) < 0.04 * page.evaluate("base.length"), changes
    assert not any(stem for _, stem in changes), changes
    assert changes[-3:] == [[0, 0]] * 3, changes
    page.evaluate('ink.configure({bamboo:{breeze:false}})')
    tick(page, 16)
    assert page.evaluate('diff()') == [0, 0]
    page.emulate_media(reduced_motion='reduce')
    page.evaluate('ink.configure({bamboo:{breeze:true}})')
    tick(page, 35)
    assert page.evaluate('diff()') == [0, 0]
    page.mouse.click(213, 522)
    tick(page, 1)
    assert page.evaluate('diff()') == [0, 0]
    page.emulate_media(reduced_motion='no-preference')
    page.evaluate('ink.configure({bamboo:{breeze:false}})')
    page.mouse.move(40, 385)
    page.mouse.move(75, 392, steps=4)
    tick(page, 1)
    assert page.evaluate('diff()[1]') == 0
    tick(page, 5)
    assert page.evaluate('diff()') == [0, 0]
    page.mouse.click(213, 522)
    tick(page, 1)
    moved, stem = page.evaluate('diff()')
    assert moved > 20 and stem == 0, (moved, stem)
    tick(page, 5)
    assert page.evaluate('diff()') == [0, 0]
    page.evaluate('ink.pause()')
    assert page.evaluate('__raf()') == 0
    page.evaluate("ink.resume();ink.setMotif('none');ink.verse.ready")
    assert page.locator('.ink-bamboo').count() == 0
    page.evaluate("ink.setMotif('bamboo');ink.setTheme('dark');ink.configure({bamboo:{mode:'axis'}})")
    page.wait_for_selector('.ink-bamboo[data-mode=axis][data-ready=true]', state='attached')
    page.evaluate('ink.clear();ink.destroy()')
    assert page.evaluate('__raf()') == 0 and not page.locator('canvas').count()
    (OUT / 'motion.json').write_text(json.dumps(changes), encoding='utf8')
    print('wind changed pixels:', changes, flush=True)
    page.close()

    # 真实时钟覆盖首次绘制让出主线程、快速切换和缩放。
    page = browser.new_page(viewport={'width': 390, 'height': 844}, device_scale_factor=2)
    page.on('pageerror', lambda error: errors.append(str(error)))
    page.goto(BASE + '/examples/vanilla/')
    page.locator('.example[data-phrase="疏竹曳影"]').click()
    page.locator('#themeBtn').click()
    page.wait_for_selector('.ink-bamboo[data-ready=true]')
    page.locator('#phrase').fill('疏竹曳影')
    page.locator('#phrase').press('Enter')
    page.wait_for_timeout(1300)
    page.screenshot(path=OUT / 'mobile.png', timeout=90000)
    page.locator('#settingsBtn').click()
    page.locator('#bambooView').select_option('close')
    page.locator('#bambooMode').select_option('shape')
    page.locator('#bambooMode').select_option('ink')
    page.set_viewport_size({'width': 1280, 'height': 800})
    page.wait_for_selector('.ink-bamboo[data-mode=ink][data-view=close][data-ready=true]')
    page.keyboard.press('Escape')
    page.wait_for_timeout(400)
    page.screenshot(path=OUT / 'close.png', timeout=90000)
    page.locator('#settingsBtn').click()
    page.locator('#bambooView').select_option('home')
    page.wait_for_selector('.ink-bamboo[data-view=home][data-ready=true]')
    page.keyboard.press('Escape')
    page.set_viewport_size({'width': 390, 'height': 844})
    page.locator('#clearBtn').click()
    assert not page.locator('.ink-bamboo').count()
    assert not errors, errors
    browser.close()
    print('Bamboo browser checks passed')

