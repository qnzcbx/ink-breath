"""Run with the Vite fixture on 5194 and the single-file lotus-fish demo built."""
from pathlib import Path
import os
from playwright.sync_api import sync_playwright
from browser_helpers import INIT

url = os.getenv('INK_TEST_URL', 'http://127.0.0.1:5194')
ids = 'mountain bamboo plum fish lotus-rain lotus-fish shrimp horse boat'.split()
errors = []
with sync_playwright() as p:
    browser = p.chromium.launch(args=['--disable-accelerated-2d-canvas'])
    page = browser.new_page(offline=True, viewport=dict(width=768, height=560))
    page.add_init_script(INIT)
    page.add_init_script("""const get=HTMLCanvasElement.prototype.getContext
    HTMLCanvasElement.prototype.getContext=function(t,...a){return t==='webgl2'?null:get.call(this,t,...a)}""")
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.on('request', lambda r: errors.append(r.url) if r.url.startswith('http') else None)
    page.goto(Path('artifacts/lotus-fish.html').resolve().as_uri())
    buttons = page.locator('button[data-phrase]')
    assert buttons.count() == len(ids)
    for index, name in enumerate(ids):
        buttons.nth(index).evaluate('b=>b.click()')
        page.wait_for_selector(f'[data-motif="{name}"] canvas', state='attached')
        if name in ['horse','bamboo','lotus-rain','plum']:
            page.wait_for_selector(f'[data-motif="{name}"] [data-ready=true]',state='attached')
        assert page.evaluate('__tick(3,1200)') == 1
        assert not errors, errors
    page.close()
    print('Offline nine scenes passed')
    page = browser.new_page(viewport=dict(width=768,height=560))
    page.add_init_script(INIT)
    page.on('pageerror', lambda e:errors.append(str(e)))
    page.route('**/Horse-*.js*', lambda route:route.abort())
    page.goto(url+'/scripts/harness.html')
    assert page.evaluate("""async()=>{
      const host=document.body
      host.style.cssText='margin:0;height:100vh'
      const a=new Engine({container:host,renderer:'canvas',autoInk:false})
      let failures=0
      host.addEventListener('ink-scene-error',()=>failures++)
      a.setMotif('horse');await a.verse.ready
      if(failures!==1)return false
      for(const text of ['山竹','鱼虾','梅','荷雨','竹','鱼戏莲叶','轻舟过万重山']){
        a.setText(text);a.setMotif('auto')
      }
      a.setTheme('dark');host.style.height='420px';a.resize()
      await a.verse.ready
      if(failures!==1||!a.verse.layers.river||a.stats.motif!=='舟')return false
      a.setMotif('bamboo')
      a.configure({bamboo:{view:'compare',mode:'shape',reference:'data:image/gif;base64,R0lGODlhAQABAAD/ACwAAAAAAQABAAACADs='}})
      await a.verse.ready
      const img=host.querySelector('img')
      if(!img||!host.querySelector('[data-mode=shape]'))return false
      await img.decode()
      a.setMotif('plum');a.clear();await a.verse.ready
      if(host.querySelector('.ink-verse canvas,img'))return false
      a.destroy()
      return !__raf()&&!host.querySelector('canvas')&&failures===1
    }""")
    assert not errors,errors
    print('Chunk failure recovery, race, compare, shape, cancellation passed')
    browser.close()
