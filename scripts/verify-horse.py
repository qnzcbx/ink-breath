"""启动 pnpm dev --port 5173 后运行。检查正式首页、风层与引擎生命周期。"""
import os
from pathlib import Path
from urllib.parse import unquote

from playwright.sync_api import sync_playwright
from browser_helpers import INIT

ROOT = Path(__file__).resolve().parents[1]
URL = os.getenv('INK_TEST_URL', 'http://127.0.0.1:5173')
OUT = Path(os.getenv('INK_VERIFY_OUTPUT', ROOT / 'test-results/horse-live'))
OUT.mkdir(exist_ok=True, parents=True)
READY = '.ink-horse[data-ready=true]'
SIZES = [(1440, 900), (1280, 720), (1024, 768), (852, 510), (768, 1024),
         (768, 560), (390, 844), (320, 568), (844, 390)]
errors = []


def new_page(browser, url):
    page = browser.new_page(viewport=dict(width=1440, height=900))
    page.on('pageerror', lambda e: errors.append(str(e)))
    # Vite 还会解析原有墨竹对照图的 URL 模块。马景不得请求参考图或研究稿。
    def check_asset(request):
        url = unquote(request.url)
        if '墨息骏马踏风.png' in url or 'ink-horse-v1.html' in url:
            errors.append(url)
    page.on('request', check_asset)
    page.add_init_script(INIT)
    page.goto(url, wait_until='networkidle')
    return page


def demo(browser):
    page = new_page(browser, URL + '/examples/vanilla/')
    page.locator('button[data-phrase="骏马踏风"]').evaluate('b=>b.click()')
    assert page.locator('#phrase').input_value() == '骏马踏风'
    page.evaluate('document.fonts.ready')
    for mode in ('light', 'dark'):
        if mode == 'dark':
            page.locator('#themeBtn').evaluate('b=>b.click()')
        page.wait_for_selector(READY, state='attached')
        for w, h in SIZES:
            page.set_viewport_size(dict(width=w, height=h))
            page.wait_for_function("document.querySelector('.ink-horse canvas').width === innerWidth",
                                   polling=50)
            page.locator('button[data-phrase="骏马踏风"]').evaluate('b=>b.click()')
            page.evaluate('__tick(1, 3300)')
            assert page.evaluate("""() => {
                const rect = s => document.querySelector(s).getBoundingClientRect();
                const box=rect('.searchbox');
                return parseFloat(getComputedStyle(document.querySelector('h1')).fontSize)>=18 &&
                  box.left>0 && box.right<innerWidth && rect('h1').bottom<=box.top &&
                  rect('.examples').top>=box.bottom && document.documentElement.scrollWidth<=innerWidth &&
                  [...document.querySelectorAll('.example')].every(b=>b.getBoundingClientRect().width>0);
            }"""), (w, h)
            page.screenshot(path=OUT / f'{mode}-{w}x{h}.png', animations='disabled')
    page.locator('button[data-phrase="鱼游浅底"]').evaluate('b=>b.click()')
    page.wait_for_selector('.ink-horse',state='detached')
    assert not page.locator('.ink-horse').count()
    page.locator('#motif').select_option('horse', force=True)
    page.wait_for_selector(READY, state='attached')
    assert page.locator('#phrase').input_value() == '鱼游浅底'
    page.locator('#clearBtn').evaluate('b=>b.click()')
    page.wait_for_selector('.ink-horse',state='detached')
    assert not page.locator('.ink-horse').count()
    page.close()


def engine(browser):
    page = new_page(browser, URL + '/scripts/harness.html')
    page.wait_for_function('window.ready')
    page.evaluate("""() => {
        const host=document.createElement('div');
        host.style.cssText='position:absolute;inset:0';
        document.body.append(host);
        window.a=new Engine({container:host,renderer:'canvas',autoInk:false});
        a.setText('駿馬'); a.setTheme('dark'); a.clear();
        a.setTheme('light'); a.setText('快马踏风'); __tick(1,1300);
        window.pixels=i=>host.querySelectorAll('.ink-horse canvas')[i].toDataURL();
    }""")
    page.wait_for_selector(READY, state='attached')
    assert page.evaluate("""() => {
        const base=pixels(0), wind=pixels(1);
        __tick(1,750);
        return a.stats.motif==='马' && base===pixels(0) && wind!==pixels(1)
          && a.verse.pointer('down',300,350) && !a.verse.pointer('down',1200,100);
    }""")
    page.evaluate("a.pause();window.still=pixels(1);__tick(4)")
    assert page.evaluate("still===pixels(1)")
    page.emulate_media(reduced_motion='reduce')
    page.evaluate("a.resume();__tick();window.fixed=pixels(1);__tick(1,3600000)")
    assert page.evaluate("""fixed===pixels(1) && document.querySelector('.ink-horse').style.opacity==='1'""")
    page.evaluate("a.setMotif('horse');a.setText('');a.setTheme('dark')")
    page.wait_for_selector(READY, state='attached')
    assert page.evaluate("a.stats.motif==='马' && fixed!==pixels(1)")
    page.evaluate('a.destroy()')
    assert page.evaluate("!__raf() && !__gpu() && !document.querySelector('.ink-horse,canvas')")
    page.close()


with sync_playwright() as p:
    browser = p.chromium.launch(args=['--disable-accelerated-2d-canvas', '--use-angle=swiftshader',
                                      '--enable-unsafe-swiftshader'])
    demo(browser)
    engine(browser)
    browser.close()
    assert not errors, errors
    print('Horse scene, theme, motion, pause, reduced motion and cleanup passed')
