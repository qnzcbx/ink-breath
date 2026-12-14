"""先启动 pnpm dev --port 5194，再运行 python scripts/verify-lotus-rain.py。"""
import os
from pathlib import Path

from playwright.sync_api import sync_playwright
from browser_helpers import INIT, tick

BASE = os.getenv('INK_TEST_URL', 'http://127.0.0.1:5194')
OUT = Path(__file__).resolve().parents[1] / 'test-results/lotus-rain'
OUT.mkdir(parents=True, exist_ok=True)
READY = '.ink-lotus-rain[data-ready=true]'
errors = []


def snapshot(page, name):
    page.wait_for_selector(READY, state='attached')
    page.evaluate('document.fonts.ready')
    tick(page, 11)
    assert page.locator(READY).count() == 1
    assert page.evaluate("""() => {
      const art=document.querySelector('.ink-lotus-rain'), rect=art.getBoundingClientRect();
      if(document.documentElement.scrollWidth>innerWidth || +art.style.opacity<.99)return false;
      const data=art.getContext('2d').getImageData(0,0,art.width,art.height).data;
      if(!data.some((v,i)=>i%4===3 && v>200))return false;
      const sx=art.width/rect.width,sy=art.height/rect.height;
      for(const el of document.querySelectorAll('h1,#searchbox,.example')){
        const r=el.getBoundingClientRect();
        for(let y=Math.max(0,Math.ceil((r.top-rect.top)*sy));y<Math.min(art.height,(r.bottom-rect.top)*sy);y++)
          for(let x=Math.max(0,Math.ceil((r.left-rect.left)*sx));x<Math.min(art.width,(r.right-rect.left)*sx);x++)
            if(data[(y*art.width+x)*4+3]>110)return false;
      }
      return true;
    }"""), name
    page.screenshot(path=OUT / (name + '.png'), animations='disabled', timeout=120000)
    print(name, flush=True)


with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'),
        args=['--enable-unsafe-swiftshader', '--use-angle=swiftshader', '--disable-accelerated-2d-canvas'])
    # 真实时钟下同时生成、缩放、切换和销毁，延迟完成的墨稿不能复活。
    page = browser.new_page()
    page.on('pageerror', lambda err: errors.append(str(err)))
    page.goto(BASE + '/scripts/harness.html')
    page.wait_for_function('window.ready')
    page.evaluate("""() => {
      function make(){
        const host=document.createElement('div');
        host.style.cssText='position:relative;width:700px;height:360px';
        document.body.append(host);
        return new Engine({container:host,renderer:'canvas',autoInk:false});
      }
      window.a=make();window.b=make();
      a.setText('莲塘细雨');b.setMotif('lotus-rain');
      a.destroy();
      b.host.style.width='620px';b.resize();
    }""")
    page.wait_for_selector(READY, state='attached')
    assert page.evaluate("""() => {
      const art=document.querySelector('.ink-lotus-rain'),start=b.env.state.motifCreateTime;
      if(art.clientWidth>620 || !b.stats.lotus || !b.stats.rain)return false;
      b.setText('水光潋滟');
      if(start!==b.env.state.motifCreateTime || !art.isConnected)return false;
      b.setTheme('dark');b.setTheme('light');b.setTheme('dark');
      return !b.verse.layers.water.style.filter;
    }""")
    page.wait_for_selector(READY, state='attached')
    assert page.evaluate("""async () => {
      b.pause()
      const pond=b.verse
      b.setText('荷叶'); b.setMotif('auto');await pond.ready
      const art=pond.layers.base
      let now=b.stats.time
      const advance=ms=>pond.frame(now+=ms)
      const pixels=()=>pond.layers.water.toDataURL()
      const empty=pixels()
      for(const text of ['荷叶','荷花','莲花','荷塘']){
        b.setText(text);advance(4200)
        if(!b.stats.lotus||b.stats.rain||!art.isConnected||pixels()!==empty)return false
      }
      b.setMotif('lotus');b.setText('雨');advance(4200)
      let hit=false
      for(let y=359;y>150&&!hit;y-=5)hit=pond.pointer('move',510,y,15,15)
      advance(100)
      if(!hit||pixels()===empty)return false
      advance(2100)
      if(pixels()!==empty)return false
      b.setMotif('lotus-rain');await pond.ready;advance(4200)
      if(!pond.layers.base.isConnected||pixels()===empty)return false
      b.setMotif('rain');await pond.ready;advance(4200)
      if(art.isConnected||b.stats.lotus||!b.stats.rain||!pond.layers.rgba.style.filter)return false
      b.setMotif('lotus-fish');await pond.ready
      if(!pond.lotusFish||b.stats.rain)return false
      b.setMotif('auto');b.setText('鱼荷雨');advance(4200)
      if(!pond.lotusFish||b.stats.rain||pond.layers.water)return false
      for(const [text,kind] of [['山荷','山'],['荷山','山'],['竹荷','竹'],['山荷雨','山'],['鱼雨','鱼']]){
        b.setText(text);await pond.ready;advance(4200)
        if(b.stats.phrase!==text||b.stats.motif!==kind||pond.lotus||pond.rain||
           pond.layers.water||document.querySelector('.ink-lotus-rain'))return false
      }
      b.setText('鱼戏莲叶');await pond.ready
      if(b.stats.motif!=='鱼'||!pond.lotusFish||pond.layers.front.style.filter)return false
      b.setText('荷叶听雨');b.configure({motif:false});await pond.ready
      if(document.querySelector('.ink-lotus-rain'))return false
      b.configure({motif:true});b.clear();b.destroy()
      return !document.querySelector('canvas')
    }""")
    page.close()

    for backend, w, h, scale in [
        ('canvas', 1821, 864, 1), ('canvas', 1024, 768, 1), ('canvas', 768, 560, 1),
        ('canvas', 320, 568, 2), ('webgl', 1440, 900, 1), ('webgl', 390, 844, 2)
    ]:
        page = browser.new_page(viewport={'width': w, 'height': h}, device_scale_factor=scale)
        page.on('pageerror', lambda err: errors.append(str(err)))
        page.add_init_script(INIT)
        if backend == 'canvas':
            page.add_init_script("""const get=HTMLCanvasElement.prototype.getContext;
                HTMLCanvasElement.prototype.getContext=function(t,...args){
                  return t==='webgl2'?null:get.call(this,t,...args)
                }""")
        page.goto(BASE + '/examples/vanilla/')
        assert page.locator('#phrase').input_value() == '荷叶听雨'
        assert page.evaluate("!!document.querySelector('.ink-breath-layer').getContext('webgl2')") == (backend == 'webgl')
        snapshot(page, f'{backend}-{w}-light')
        if backend == 'webgl':
            page.evaluate('document.querySelector("#themeBtn").click()')
            snapshot(page, f'{backend}-{w}-dark')
        if w == 1024:
            page.evaluate("""() => {
              window.art=document.querySelector('.ink-lotus-rain');
              window.still=art.toDataURL();
              window.rain=()=>art.nextElementSibling.toDataURL();
              window.before=rain();
            }""")
            tick(page, 3)
            assert page.evaluate('rain()!==before && art.toDataURL()===still')
            page.emulate_media(reduced_motion='reduce')
            tick(page, 2)
            page.evaluate('window.before=rain()')
            tick(page, 5)
            assert page.evaluate('rain()===before')
        page.evaluate('document.querySelector("#clearBtn").click()')
        page.wait_for_selector('.ink-lotus-rain',state='detached')
        assert not page.locator('.ink-lotus-rain').count()
        assert page.evaluate('__raf()') == 1
        page.close()
    browser.close()
assert not errors, errors
