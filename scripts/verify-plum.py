"""启动 Vanilla 示例（5194）后，运行 python scripts/verify-plum.py。"""
import os
from pathlib import Path

from playwright.sync_api import sync_playwright
from browser_helpers import INIT, tick

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / 'test-results/plum'
OUT.mkdir(parents=True, exist_ok=True)
BASE = os.getenv('INK_TEST_URL', 'http://127.0.0.1:5194')
errors = []
ready = '.ink-plum[data-ready=true]'


def check_page(page):
    page.on('pageerror', lambda error: errors.append(str(error)))
    page.set_default_timeout(90000)


def screenshot(page, name):
    assert not errors, errors
    assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
    assert page.locator(ready).count() == 1
    assert not page.locator('.bamboo-setting:visible').count()
    assert page.evaluate("""() => {
        const plum = document.querySelector('.ink-plum');
        const area = plum.getBoundingClientRect(), ctx = plum.getContext('2d');
        const image=ctx.getImageData(0,0,plum.width,plum.height).data;
        if (!image.some((v,i)=>i%4===3 && v>200)) return false;
        const sx=plum.width/area.width,sy=plum.height/area.height;
        for(const item of document.querySelectorAll('#searchbox,.example,h1')){
          const r=item.getBoundingClientRect();
          for(let y=Math.max(0,Math.ceil((r.top-area.top)*sy));y<Math.min(plum.height,(r.bottom-area.top)*sy);y++){
            for(let x=Math.max(0,Math.ceil((r.left-area.left)*sx));x<Math.min(plum.width,(r.right-area.left)*sx);x++){
              if(image[(y*plum.width+x)*4+3]>120)return false;
            }
          }
        }
        return true;
    }"""), name
    page.screenshot(path=OUT / (name + '.png'), animations='disabled', timeout=120000)
    print(name, flush=True)


with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'),
        args=['--enable-unsafe-swiftshader', '--use-angle=swiftshader', '--disable-accelerated-2d-canvas'])
    # 保留真实的让出时机，验证同一张底稿的并发使用和中途销毁。
    page = browser.new_page(viewport={'width': 980, 'height': 760})
    check_page(page)
    page.goto(BASE + '/scripts/harness.html')
    page.wait_for_function('window.ready')
    page.evaluate("""() => {
      const make=()=>{
        const host=document.createElement('div');
        host.style.cssText='width:920px;height:570px;position:relative';
        document.body.append(host);
        const ink=new Engine({container:host,renderer:'canvas',autoInk:false});
        ink.setText('梅枝映雪');
        return ink;
      };
      // Observe the source passed into each instance's plum canvas, without cache internals.
      const draw=CanvasRenderingContext2D.prototype.drawImage
      window.art=new WeakMap()
      CanvasRenderingContext2D.prototype.drawImage=function(source,...args){
        if(this.canvas.matches('.ink-plum'))art.set(this.canvas,source)
        return draw.call(this,source,...args)
      }
      window.paperOf=e=>art.get(e.verse.layers.base)
      window.a=make(); window.b=make();
      window.initial=a.verse.ready;
      b.setTheme('dark'); b.destroy();
      window.c=make();

    }""")
    page.wait_for_function("paperOf(a) && paperOf(c)")
    assert page.evaluate('paperOf(a)===paperOf(c) && a.verse.layers.base!==c.verse.layers.base')
    page.evaluate("""() => {
      c.destroy(); a.setText('梅林'); a.pause();
      if(initial!==a.verse.ready) throw Error('重新创建梅景');
      const layer=()=>a.verse.layers.base;
      window.pixels=()=>new Uint32Array(layer().getContext('2d')
          .getImageData(0,0,layer().width,layer().height).data.buffer);
      window.original=pixels();
      window.unchanged=()=>pixels().every((v,i)=>v===original[i]);
      window.paper=paperOf(a);
      window.born=a.env.state.motifCreateTime;
      a.resume();a.dropInk(.21,.68);
    }""")
    page.mouse.move(12, 360)
    page.mouse.move(290, 450, steps=12)
    page.wait_for_timeout(250)
    assert page.evaluate('unchanged() && a.stats.motif==="梅"')
    page.evaluate("a.setTheme('dark');a.setTheme('light');a.setTheme('dark')")
    page.wait_for_selector(ready, state='attached')
    assert page.evaluate("!unchanged() && paperOf(a)!==paper")
    page.evaluate("a.setTheme('light');a.setMotif('plum');a.setText('')")
    page.wait_for_selector(ready,state='attached')
    assert page.evaluate("unchanged() && paperOf(a)===paper && a.env.state.motifCreateTime===born")
    assert page.evaluate("""async () => {
      a.setText('鱼戏莲叶');
      if(a.stats.motif!=='梅'||a.stats.lotus)return false;
      a.setMotif('auto');
      if(a.stats.motif!=='鱼'||!a.stats.lotus)return false;
      for(const [text, expected] of [['雪',''],['梅雨','雨'],['疏竹曳影','竹'],['山有清风','山'],['寒梅','梅']]){
        a.setText(text);
        if(a.stats.motif!==expected)return false;
      }
      a.configure({motif:false}); if(a.verse.id!=="none")return false;
      a.configure({motif:true});await a.verse.ready; if(paperOf(a)!==paper)return false;
      a.clear(); if(a.verse.id!=="none"||a.stats.motif)return false;
      a.setMotif('plum');a.destroy();
      return !document.querySelector('canvas');
    }""")
    page.close()
    print('Cache, lifecycle and keyword checks passed', flush=True)

    for backend, width, height, dpr in [
        ('canvas', 1440, 900, 1), ('canvas', 768, 560, 1), ('canvas', 320, 568, 2),
        ('webgl', 1440, 900, 1), ('webgl', 390, 844, 2)
    ]:
        page = browser.new_page(viewport={'width':width,'height':height},
                                device_scale_factor=dpr, reduced_motion='reduce')
        check_page(page)
        page.add_init_script(INIT)
        if backend == 'canvas':
            page.add_init_script("""const get=HTMLCanvasElement.prototype.getContext;
                HTMLCanvasElement.prototype.getContext=function(t,...args){
                  return t==='webgl2'?null:get.call(this,t,...args)
                }""")
        page.goto(BASE + '/examples/vanilla/')
        page.locator('.example[data-phrase="梅枝映雪"]').evaluate('el=>el.click()')
        page.wait_for_selector(ready, state='attached')
        page.evaluate('document.fonts.ready')
        assert page.locator('#phrase').input_value() == '梅枝映雪'
        assert page.evaluate("!!document.querySelector('.ink-breath-layer').getContext('webgl2')") == (backend == 'webgl')
        tick(page, 12)
        screenshot(page, f'{backend}-{width}-light')
        if backend == 'webgl':
            page.locator('#themeBtn').evaluate('el=>el.click()')
            page.wait_for_selector(ready, state='attached')
            tick(page, 2)
            screenshot(page, f'{backend}-{width}-dark')
        page.locator('#clearBtn').evaluate('el=>el.click()')
        assert not page.locator('.ink-plum').count()
        assert page.evaluate('__raf()') == 1
        page.close()
    assert not errors, errors
    browser.close()
