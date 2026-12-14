"""启动 Vanilla 示例后，检查山竹的触碰反馈、留白落墨与底稿完整性。"""
import os
from pathlib import Path
from playwright.sync_api import sync_playwright
from browser_helpers import INIT, tick

BASE = os.getenv('INK_TEST_URL', 'http://127.0.0.1:5194')
OUT = Path(__file__).resolve().parents[1] / 'test-results/scenery'
OUT.mkdir(exist_ok=True, parents=True)

with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'),
        args=['--enable-unsafe-swiftshader', '--use-angle=swiftshader', '--disable-accelerated-2d-canvas'])
    for renderer, mobile in [('canvas', False), ('webgl', True)]:
        errors = []
        w, h = (390, 844) if mobile else (1050, 740)
        page = browser.new_page(viewport={'width': w, 'height': h}, has_touch=mobile,
                                device_scale_factor=2 if mobile else 1)
        page.on('pageerror', lambda error: errors.append(str(error)))
        page.add_init_script(INIT)
        page.goto(BASE + '/scripts/harness.html')
        page.wait_for_function('window.ready', polling=50)
        page.evaluate("""renderer => {
          document.body.style.margin='0';
          const container = document.createElement('div');
          container.style.cssText='position:relative;width:100vw;height:100vh';
          document.body.append(container);
          window.ink = new Engine({container, renderer, autoInk:false, bamboo:{breeze:false},
            theme:renderer==='webgl'?'dark':'light'});
          window.drops=0;
          const drop=ink.dropInk.bind(ink);
          ink.dropInk=(...args)=>{drops++;drop(...args)};
          window.pixels=()=>{
            const c=document.querySelector('.ink-bamboo canvas') || ink.verse.source;
            return new Uint32Array(c.getContext('2d').getImageData(0,0,c.width,c.height).data.buffer);
          };
          window.intact=()=>pixels().every((p,i)=>p===original[i]);
          ink.setText('山有清风');
        }""", renderer)
        page.evaluate('ink.verse.ready')
        tick(page, 12)
        tap = page.touchscreen.tap if mobile else page.mouse.click
        x, y = (102, 642) if mobile else (155, 433)
        mist = page.locator('.ink-mountain-mist')
        page.evaluate('window.original=pixels(); void 0')
        assert page.evaluate('original.some(p=>p)')
        tap(x, y)
        tick(page, 1)
        assert mist.count() == 1 and mist.evaluate('el=>+el.style.opacity') > .5
        assert page.evaluate('drops===0 && intact()')
        page.screenshot(path=OUT / (renderer + '-mist.png'), timeout=90000)
        page.mouse.move(x, y)
        page.mouse.move(x + 65, y + 30, steps=6)
        assert page.evaluate('intact()')
        tick(page, 7)
        assert mist.count() == 0 and page.evaluate('intact()')
        if not mobile:
            # 快速连续横扫，旧雾有时间淡出，离开后不留痕。
            for i in range(12):
                page.mouse.move(45 + 70 * (i % 5), 542)
                tick(page, 1)
                assert 0 < mist.count() <= 6
            tick(page, 7)
            assert mist.count() == 0 and page.evaluate('intact()')
        tap(x, y)
        assert mist.count() == 1
        page.evaluate("ink.setMotif('bamboo');ink.setText('');ink.verse.ready")
        assert mist.count() == 0
        page.wait_for_selector('.ink-bamboo[data-ready=true]', state='attached')
        tick(page, 3)
        page.evaluate('window.original=pixels(); void 0')
        x, y = (148, 685) if mobile else (213, 522)
        tap(x, y)
        tick(page, 1)
        assert page.evaluate('drops===0 && !intact()')
        page.mouse.move(x, y)
        page.mouse.move(x + 35, y + 17, steps=5)
        tick(page, 6)
        assert page.evaluate('intact()')
        tap(w - 45, 65)
        assert page.evaluate('drops===1')
        page.evaluate('ink.destroy()')
        assert page.evaluate('__raf()===0 && __gpu()===0')
        assert not errors, errors
        print(renderer, 'touch' if mobile else 'mouse', 'passed', flush=True)
        page.close()
    browser.close()
