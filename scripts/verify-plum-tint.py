"""启动 Vanilla 示例后运行 python scripts/verify-plum-tint.py。"""
import os
from pathlib import Path

from playwright.sync_api import sync_playwright
from browser_helpers import INIT

BASE = os.getenv('INK_TEST_URL', 'http://127.0.0.1:5173')
OUT = Path(__file__).resolve().parents[1] / 'artifacts/task18/interaction'
OUT.mkdir(exist_ok=True, parents=True)
READY = '.ink-plum[data-ready=true]'
TINT = '.ink-plum-tint'
errors = []


def advance(page, ms):
    page.evaluate('ms => __tick(1, ms)', ms)


def point(page, x, y):
    box = page.locator(READY).bounding_box()
    return box['x'] + x * box['width'] / 974, box['y'] + (y - 88) * box['height'] / 774


def colors(page):
    return page.locator(TINT).evaluate_all("""layers => layers.map(layer => {
      const {width:w,height:h}=layer, data=layer.getContext('2d').getImageData(0,0,w,h).data;
      let pink=0, alpha=0;
      for(let i=0;i<data.length;i+=4){
        alpha+=data[i+3];
        if(data[i+3]>180 && data[i]-data[i+1]>25) pink++;
      }
      return {pink, alpha, opacity:+getComputedStyle(layer).opacity};
    })""")


with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'),
        args=['--enable-unsafe-swiftshader', '--use-angle=swiftshader', '--disable-accelerated-2d-canvas'])
    page = browser.new_page(viewport={'width': 1440, 'height': 900}, has_touch=True, reduced_motion='reduce')
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.add_init_script(INIT)
    page.goto(BASE + '/examples/vanilla/', wait_until='networkidle')
    page.locator('[data-phrase="梅枝映雪"]').evaluate('el => el.click()')
    page.wait_for_selector(READY, state='attached')
    advance(page, 2000)
    assert page.evaluate("!!document.querySelector('.ink-breath-layer').getContext('webgl2')")
    page.mouse.move(*point(page, 323, 273))
    advance(page, 350)
    initial, = colors(page)
    advance(page, 750)
    full, = colors(page)
    assert initial['alpha'] < full['alpha'] and full['pink'] > 9000
    for _ in range(5):
        page.mouse.click(*point(page, 323, 273))
    advance(page, 1000)
    assert colors(page) == [full]
    page.touchscreen.tap(*point(page, 296, 220))
    page.mouse.click(*point(page, 95, 290))
    advance(page, 1100)
    far, bud, original = colors(page)
    assert far['pink'] and bud['pink'] and original == full
    page.screenshot(path=OUT / 'light.png')
    advance(page, 5400)
    assert [c['opacity'] for c in colors(page)] == [1, 1, 0.5]
    advance(page, 2000)
    assert len(colors(page)) == 2
    advance(page, 2100)
    assert not colors(page)
    page.mouse.move(*point(page, 362, 236))  # 花瓣外、包围盒内
    assert not colors(page)
    page.touchscreen.tap(*point(page, 657, 657))
    assert len(colors(page)) == 1
    page.locator('#themeBtn').evaluate('el => el.click()')
    page.wait_for_selector(READY, state='attached')
    assert not colors(page)
    for w, h in [(1024, 768), (768, 1024), (390, 844), (320, 568)]:
        page.set_viewport_size({'width': w, 'height': h})
        page.wait_for_function('w => document.querySelector("#stage").clientWidth === w', arg=w, polling=50)
        page.touchscreen.tap(*point(page, 323, 273))
        page.touchscreen.tap(*point(page, 296, 220))
        advance(page, 1200)
        bud, bloom = colors(page)
        assert bud['pink'] and bloom['pink'] > 9000
        page.screenshot(path=OUT / f'dark-{w}.png')
        advance(page, 9500)
        assert not colors(page)
    page.touchscreen.tap(*point(page, 657, 657))
    assert len(colors(page)) == 1
    page.locator('[data-phrase="山有清风"]').evaluate('el => el.click()')
    assert not colors(page) and not page.locator('.ink-plum').count()
    page.close()
    print('WebGL hover, repeat, tap, fade, theme and scene changes passed', flush=True)

    page = browser.new_page(viewport={'width': 1024, 'height': 768})
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.add_init_script(INIT)
    page.goto(BASE + '/scripts/harness.html', wait_until='networkidle')
    page.evaluate("""() => {
      const host=document.createElement('div');
      host.style.cssText='width:100vw;height:100vh';
      document.body.style.margin='0'; document.body.append(host);
      window.ink=new Engine({container:host, renderer:'canvas', autoInk:false});
      ink.setMotif('plum');
    }""")
    page.wait_for_selector(READY, state='attached')
    advance(page, 2000)
    page.locator(READY).evaluate("""c => {
      const ctx=c.getContext('2d');
      window.staticDraws=0;
      for (const op of ['clearRect','drawImage']) {
        const original=ctx[op].bind(ctx);
        ctx[op]=(...args)=>{staticDraws++;return original(...args)};
      }
    }""")
    page.mouse.click(*point(page, 657, 657))
    advance(page, 8500)
    faded, = colors(page)
    assert 0 < faded['opacity'] < 1
    page.evaluate('ink.pause()')
    page.mouse.click(*point(page, 95, 290))
    advance(page, 30000)
    assert colors(page) == [faded]
    page.evaluate('ink.resume()')
    page.mouse.click(*point(page, 657, 657))
    advance(page, 400)
    assert faded['opacity'] < colors(page)[0]['opacity'] < 1
    advance(page, 800)
    assert colors(page)[0]['opacity'] == 1 and page.evaluate('staticDraws') == 0
    page.set_viewport_size({'width': 768, 'height': 1024})
    page.evaluate('ink.resize()')
    rect = page.locator(TINT).bounding_box()
    x, y = point(page, 657, 657)
    assert abs(rect['x'] + rect['width']/2 - x) < 1 and abs(rect['y'] + rect['height']/2 - y) < 1
    page.evaluate("ink.clear();ink.setMotif('plum')")
    assert not colors(page)
    centers = page.evaluate("""async () => {
      const {resolvePlum}=await import('/src/core/motifs/plumModel.js');
      return resolvePlum().flowers.map(f => f.stage ? f.center :
        f.center.map((v,i) => v * .75 + f.lobes.at(-1).tip[i] * .25));
    }""")
    for x, y in centers:
        page.mouse.click(*point(page, x, y))
    advance(page, 1200)
    active = colors(page)
    assert len(active) == len(centers) and all(c['pink'] for c in active)
    page.evaluate('ink.destroy()')
    assert not page.locator('canvas').count() and page.evaluate('__raf()') == 0
    assert not errors, errors
    browser.close()
    print('Canvas pause, re-touch, static layer, resize, clear and destroy passed')
