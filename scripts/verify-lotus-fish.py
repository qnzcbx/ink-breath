"""先执行 node scripts/build-lotus-fish.mjs，随后用 Chromium 离线检查成品。"""
from pathlib import Path
import os
from playwright.sync_api import sync_playwright
from browser_helpers import INIT

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / 'test-results/pond'
OUT.mkdir(exist_ok=True, parents=True)
HTML = (ROOT / 'artifacts/lotus-fish.html').as_uri()
errors = []

with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'),
        args=['--disable-accelerated-2d-canvas', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'])
    for backend, cases in [
        ('webgl', [(1672, 941), (768, 1024), (390, 844)]),
        ('canvas', [(1440, 900), (1024, 768), (768, 560), (844, 390), (320, 568)])
    ]:
        page = browser.new_page(viewport=dict(width=1672, height=941), offline=True)
        page.set_default_timeout(90000)
        page.add_init_script(INIT)
        if backend == 'canvas':
            page.add_init_script("""const get = HTMLCanvasElement.prototype.getContext;
              HTMLCanvasElement.prototype.getContext = function(t,...args){
                return t==='webgl2' ? null : get.call(this,t,...args);
              };""")
        page.on('pageerror', lambda e: errors.append(str(e)))
        page.on('request', lambda r: errors.append(r.url) if r.url.startswith(('http:', 'https:')) else None)
        page.goto(HTML)
        page.wait_for_selector('.ink-breath-root[data-lotus-fish]', state='attached')
        page.wait_for_selector('[data-motif=lotus-fish] canvas',state='attached')
        page.evaluate('document.fonts.ready')
        assert page.locator('#phrase').input_value() == '鱼戏莲叶'
        assert page.evaluate("!!document.querySelector('.ink-breath-layer').getContext('webgl2')") == (backend=='webgl')
        page.evaluate('__tick(1,4200)')
        # 荷层静止时无需重画。触碰卷叶后应出现水纹，回弹结束后恢复底稿。
        page.evaluate("""() => {
          const pond=document.querySelector('[data-motif=lotus-fish] canvas:last-child');
          window.leafPixels=()=>document.querySelector('[data-motif=lotus-fish] canvas:last-child').toDataURL();
          window.still=leafPixels();
          window.paints=0;
          const ctx=pond.getContext('2d'), draw=ctx.drawImage.bind(ctx);
          ctx.drawImage=(...args)=>{paints++;return draw(...args)};
          __tick(1,60);
        }""")
        assert page.evaluate('paints===0 && still===leafPixels()')
        for w, h in cases:
            page.set_viewport_size(dict(width=w, height=h))
            page.wait_for_timeout(100)
            page.evaluate('__tick(1,60)')
            assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
            assert page.locator('.ink-breath-root').get_attribute('data-layout') == ('wide' if w>=1024 else 'stacked')
            page.screenshot(path=OUT/f'lotus-fish-{w}x{h}.png', animations='disabled')
            if backend == 'webgl':
                page.locator('#themeBtn').evaluate('b=>b.click()')
                page.evaluate('__tick(1,80)')
                assert page.locator('body').get_attribute('data-theme') == 'dark'
                page.screenshot(path=OUT/f'dark-{w}x{h}.png', animations='disabled')
                page.locator('#themeBtn').evaluate('b=>b.click()')
                page.evaluate('__tick(1,80)')
            print(backend, w, h, 'passed', flush=True)
        # 切回鱼游浅底再启用组合意象，验证遮挡层与截面动画各自恢复。
        page.locator('button[data-phrase]').nth(3).evaluate('b=>b.click()')
        assert not page.locator('[data-lotus-fish]').count()
        page.locator('button[data-phrase="鱼戏莲叶"]').evaluate('b=>b.click()')
        assert page.locator('[data-lotus-fish]').count()==1
        if backend == 'canvas':
            page.set_viewport_size(dict(width=1672, height=941))
            page.wait_for_timeout(100)
            last = 0
            for t in [4, 8, 12, 16, 20, 24, 28]:
                page.evaluate('dt=>__tick(1,dt)', (t-last)*1000)
                last = t
                page.screenshot(path=OUT/f'pass-{t}.png', clip=dict(x=540, y=485, width=800, height=450))
            page.evaluate('window.original=leafPixels()')
            page.mouse.click(1210, 710)
            page.evaluate('__tick(1,60)')
            assert page.evaluate('original!==leafPixels()')
            page.evaluate('__tick(160,55)')
            assert page.evaluate('original===leafPixels()')
        page.locator('#clearBtn').evaluate('b=>b.click()')
        page.evaluate('__tick()')
        assert not page.locator('[data-lotus-fish]').count()
        assert not errors, errors
        page.close()
    browser.close()
