"""用真实 Chromium 离线检查独立墨梅原型。运行 python scripts/verify-plum-v1.py。"""
import json
import os
import shutil
from pathlib import Path
from tempfile import TemporaryDirectory
from playwright.sync_api import sync_playwright

root = Path(__file__).resolve().parents[1]
prototype = root / 'tasks/assets/ink-plum-v1.html'
out = root / 'screenshots/task07'
out.mkdir(parents=True, exist_ok=True)
errors, network = [], []
report = {}


def open_page(browser, path, w, h, dpr=1):
    page = browser.new_page(viewport={'width': w, 'height': h}, device_scale_factor=dpr)
    page.on('pageerror', lambda error: errors.append(str(error)))
    page.on('request', lambda request: network.append(request.url) if request.url.startswith('http') else None)
    page.route('http*/**', lambda route: route.abort())
    page.goto(path.as_uri())
    page.evaluate('document.fonts.ready')
    return page


def choose(page, **settings):
    for key, value in settings.items():
        control = page.locator(f'button[data-{key}="{value}"]')
        if control.get_attribute('aria-pressed') != 'true':
            control.click()
        assert control.get_attribute('aria-pressed') == 'true'


def capture(page, name):
    assert not errors, errors
    assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
    page.screenshot(path=out / (name + '.png'))
    print(name, flush=True)


def artwork(page):
    return page.evaluate("""() => {
      const data=new Uint32Array(canvas.getContext('2d').getImageData(0,0,canvas.width,canvas.height).data.buffer);
      let hash=5381, count=0;
      for(let i=0;i<data.length;i++){
        hash=Math.imul(hash,33)^data[i];
        if((data[i]>>>24)>200)count++;
      }
      return {count,hash};
    }""")


with TemporaryDirectory() as temp, sync_playwright() as p:
    browser = p.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'),
                                args=['--disable-accelerated-2d-canvas'])
    page = open_page(browser, prototype, 1825, 862)
    capture(page, 'home-light')
    page.locator('.theme').click()
    capture(page, 'home-dark')
    page.locator('.theme').click()
    page.close()
    page = open_page(browser, prototype, 1360, 850)
    choose(page, view='study')
    capture(page, 'study')
    report['study'] = artwork(page)
    assert page.evaluate("!document.images[0].hasAttribute('src')")
    report['model'] = page.evaluate("""() => {
      const m=resolve(scene), ids=new Set();
      function check(id,p,q){
        if(ids.has(id)||!(lengthOf(sub(p,q))<1e-6)) throw Error(id);
        ids.add(id);
      }
      for(const b of m.stems){
        if(b.parent) check(b.id,b.nodes[0].p,at(m.tree.get(b.parent).nodes,b.u));
        if(!b.outline.flat().every(Number.isFinite)) throw Error(b.id);
      }
      for(const f of m.flowers){
        check(f.id,f.stalk[0],at(m.tree.get(f.parent).nodes,f.u));
        if(!f.stage&&f.lobes.length!==5) throw Error(f.id);
      }
      return {trunks:scene.trunks.length,branches:scene.branches.length,knots:scene.knots.length,
        blossoms:scene.blossoms.length,petals:scene.blossoms.flatMap(b=>b.petals).length,
        stamens:scene.blossoms.flatMap(b=>b.stamens).length,buds:scene.buds.length};
    }""")
    report['changedPixels'] = {}
    for mode in ['axis', 'shape', 'ink']:
        choose(page, mode=mode)
        if mode != 'ink':
            capture(page, mode)
        diff = page.evaluate("""() => {
          const pixels=()=>new Uint32Array(canvas.getContext('2d')
            .getImageData(0,0,canvas.width,canvas.height).data.buffer);
          const before=pixels();
          const count=()=>pixels().reduce((n,v,i)=>n+(v!==before[i]),0);
          function edit(obj,key,delta){
            const original=obj[key];
            obj[key]+=delta; render();
            const changed=count();
            obj[key]=original; render();
            if(count())throw Error('未能复原 '+key);
            return changed;
          }
          return {branch:edit(scene.branches.find(b=>b.id==='east').nodes[3].p,1,22),
                  petal:edit(scene.blossoms[0].petals[1],'length',.35)};
        }""")
        assert all(20 < n < 100000 for n in diff.values()), diff
        report['changedPixels'][mode] = diff
    choose(page, view='close')
    for focus in ['bark', 'bloom', 'buds']:
        choose(page, focus=focus)
        capture(page, 'close-' + focus)
    choose(page, view='compare')
    page.locator('#source img').evaluate('img=>img.decode()')
    capture(page, 'compare')
    page.close()
    for width, height in [(390, 844), (768, 1024)]:
        page = open_page(browser, prototype, width, height, 2)
        capture(page, 'mobile-home' if width == 390 else 'tablet-home')
        if width == 390:
            choose(page, view='compare')
            page.locator('#source img').evaluate('img=>img.decode()')
            capture(page, 'mobile-compare')
            choose(page, view='study')
            page.locator('.theme').click()
            capture(page, 'mobile-study-dark')
        page.close()

    # 独立副本无参考图。以同尺寸、同主题对比整幅墨稿，额外检查缺图时的对照模式。
    isolated = Path(shutil.copy(prototype, temp))
    page = open_page(browser, isolated, 1360, 850)
    choose(page, view='study')
    report['isolated'] = artwork(page)
    assert report['isolated'] == report['study'] and report['study']['count'] > 10000
    choose(page, view='compare')
    page.wait_for_function("document.querySelector('#source img').hidden")
    assert artwork(page)['count'] > 10000
    assert not errors and not network, (errors, network)
    browser.close()
report.update(errors=errors, network=network)
(out / 'checks.json').write_text(json.dumps(report, indent=2), encoding='utf8')
print(report)
