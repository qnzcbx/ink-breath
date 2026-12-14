"""先构建 shrimp 离线首页，并在 5173 启动 Vite 供引擎夹具使用。"""
import os
from pathlib import Path
from playwright.sync_api import sync_playwright
from browser_helpers import INIT

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / 'test-results/shrimp'
OUT.mkdir(exist_ok=True, parents=True)
URL = os.getenv('INK_TEST_URL', 'http://127.0.0.1:5173')
HTML = (ROOT / 'artifacts/shrimp.html').as_uri()
errors = []


def homepage(browser, backend, sizes):
    page = browser.new_page(offline=True, viewport=dict(width=1672, height=941))
    page.set_default_timeout(90000)
    page.add_init_script(INIT)
    if backend == 'canvas':
        page.add_init_script("""const get = HTMLCanvasElement.prototype.getContext;
          HTMLCanvasElement.prototype.getContext = function(t,...a) {
            return t==='webgl2' ? null : get.call(this,t,...a)
          };""")
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.on('request', lambda r: errors.append(r.url) if r.url.startswith(('http:', 'https:')) else None)
    page.goto(HTML)
    page.wait_for_selector('.ink-breath-root[data-shrimp]', state='attached')
    page.evaluate('document.fonts.ready')
    assert page.locator('#phrase').input_value() == '群虾戏水'
    assert page.evaluate("!!document.querySelector('.ink-breath-layer').getContext('webgl2')") == (backend=='webgl')
    page.evaluate('__tick(1,4100)')
    for w, h in sizes:
        page.set_viewport_size(dict(width=w, height=h))
        page.wait_for_timeout(120)
        page.evaluate('__tick(1,80)')
        assert page.evaluate("""() => {
            const buttons = [...document.querySelectorAll('.example')];
            return buttons.length === 9 && buttons.every(b => {
                const {left,right,height} = b.getBoundingClientRect();
                return left>=0 && right<=innerWidth && height<32;
            }) && document.documentElement.scrollWidth<=innerWidth;
        }"""), (w,h)
        for theme in ['light','dark']:
            assert page.locator('body').get_attribute('data-theme') == theme or (
                theme == 'light' and page.locator('body').get_attribute('data-theme') is None)
            page.screenshot(path=OUT/f'{theme}-{w}x{h}.png', animations='disabled')
            page.locator('#themeBtn').evaluate('b=>b.click()')
            page.evaluate('__tick(1,90)')
        print(backend, w, h, 'passed', flush=True)
    for phrase, selector in [('鱼戏莲叶','data-lotus-fish'), ('鱼游浅底','data-fish'), ('群虾戏水','data-shrimp')]:
        page.locator(f'[data-phrase="{phrase}"]').evaluate('b=>b.click()')
        page.evaluate('__tick(1,120)')
        assert page.locator(f'.ink-breath-root[{selector}]').count() == 1
        assert page.locator('[data-shrimp]').count() == int(selector == 'data-shrimp')
    page.locator('#clearBtn').evaluate('b=>b.click()')
    assert not page.locator('[data-shrimp]').count()
    page.close()


def lifecycle(browser):
    page = browser.new_page(viewport=dict(width=1100, height=800))
    page.add_init_script(INIT)
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.goto(URL + '/scripts/harness.html')
    page.wait_for_function('window.ready')
    page.evaluate("""() => {
        const host=document.createElement('div');
        host.style.cssText='position:absolute;inset:0';
        document.body.append(host);
        window.a=new Engine({container:host,renderer:'canvas',autoInk:false});
        window.pixels=()=>a.verse.source.toDataURL();
        const pointer=a.verse.pointer.bind(a.verse)
        a.verse.pointer=(phase,...args)=>{
          const hit=pointer(phase,...args)
          if(phase==='down'&&hit)window.touch=a.stats.time
          return hit
        }
        window.bodies=()=>{
          const c=a.verse.source.getContext('2d')
          const at=(x,y)=>pointer('down',x*c.canvas.width,y*c.canvas.height,0,0)
          const points=c.canvas.width>700?[[.06,.26],[.12,.73],[.28,.7],[.14,.45],[.41,.8]]:[[.3,.70],[.28,.86],[.69,.77]]
          return points.filter(([x,y])=>at(x,y)).length
        }
        a.setText('蝦戏池塘');
    }""")
    page.evaluate('a.verse.ready');page.evaluate('__tick(1,1000)')
    assert page.evaluate("a.stats.motif==='虾' && !a.stats.lotus && bodies()===5")
    page.evaluate("a.setMotif('shrimp');a.setText('');__tick(1,80);window.first=pixels();__tick(1,500)")
    assert page.evaluate("a.stats.motif==='虾' && first!==pixels()")
    x, y = page.evaluate("[451,640]")
    page.mouse.click(x,y)
    assert page.evaluate("window.touch===a.stats.time")
    page.evaluate("a.pause();window.paused=pixels();__tick(4)")
    assert page.evaluate('paused===pixels()')
    page.emulate_media(reduced_motion='reduce')
    page.set_viewport_size(dict(width=390, height=844))
    page.evaluate("a.resize();a.resume();__tick();window.still=pixels();__tick(6)")
    assert page.evaluate("still===pixels()")
    page.emulate_media(reduced_motion='no-preference')
    page.evaluate('__tick()')
    assert page.evaluate('bodies()===3')
    page.evaluate("a.setTheme('dark');__tick()")
    assert page.evaluate('still!==pixels()')
    page.evaluate("a.clear();__tick()")
    assert page.evaluate("!a.verse.source && !a.stats.motif")
    page.evaluate("a.setMotif('shrimp');a.destroy()")
    assert page.evaluate("!a.verse.source && !__raf() && !__gpu() && !document.querySelector('canvas')")
    page.close()
    print('Auto, fixed scene, touch, pause, reduced motion, theme and cleanup passed')


with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'),
        args=['--disable-accelerated-2d-canvas', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'])
    homepage(browser, 'webgl', [(1672,941),(768,1024),(390,844)])
    homepage(browser, 'canvas', [(1440,900),(1024,768),(851,501),(768,560),(844,390),(320,568)])
    lifecycle(browser)
    browser.close()
    assert not errors, errors
