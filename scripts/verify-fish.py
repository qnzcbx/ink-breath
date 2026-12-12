"""Run pnpm dev --port 5173, then python scripts/verify-fish.py."""
import base64
import json
import os
from pathlib import Path

from playwright.sync_api import sync_playwright
from browser_helpers import INIT, tick

OUT = Path(__file__).resolve().parents[1] / 'test-results/fish09'
OUT.mkdir(parents=True, exist_ok=True)
URL = os.getenv('INK_TEST_URL', 'http://127.0.0.1:5173')
SCENES = ['mountain', 'bamboo', 'plum', 'fish', 'lotus-rain', 'lotus-fish']
SIZES = [(1440,900), (1024,768), (768,560), (390,844), (320,568), (844,390)]
errors = []
measurements = []

# Measure the painted glyphs in CSS pixels, including the rotations of individual characters.
PROBE = """() => {
  const ctx=CanvasRenderingContext2D.prototype, draw=ctx.fillText;
  window.letters=[];
  ctx.fillText=function(text,x,y,...args){
    const m=this.getTransform(),s=this.measureText(text);
    const {width,height}=this.canvas;
    if(width===innerWidth && height===innerHeight && !this.canvas.isConnected){
      const p=m.transformPoint({x,y});
      letters.push({text,x:p.x,y:p.y,l:p.x-s.actualBoundingBoxLeft,r:p.x+s.actualBoundingBoxRight,
        t:p.y-s.actualBoundingBoxAscent,b:p.y+s.actualBoundingBoxDescent});
    }
    return draw.call(this,text,x,y,...args);
  };
}"""

CANVAS = """const get=HTMLCanvasElement.prototype.getContext;
HTMLCanvasElement.prototype.getContext=function(t,...args){return t==='webgl2'?null:get.call(this,t,...args)}"""


def open_demo(browser, backend):
    page = browser.new_page(viewport=dict(width=1440,height=900))
    page.set_default_timeout(90000)
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.add_init_script(INIT)
    if backend == 'canvas':
        page.add_init_script(CANVAS)
    page.goto(URL + '/examples/vanilla/',wait_until='networkidle')
    page.evaluate(PROBE)
    assert page.locator('button[data-phrase]').count() == len(SCENES)
    assert page.evaluate("!!document.querySelector('.ink-breath-layer').getContext('webgl2')") == (backend == 'webgl')
    return page


def scene(page, name):
    page.evaluate('letters.length=0')
    page.locator('button[data-phrase]').nth(SCENES.index(name)).evaluate('b=>b.click()')
    page.evaluate('document.fonts.ready')
    if name in ['plum','bamboo','lotus-rain']:
        page.wait_for_selector(f'.ink-{name}[data-ready=true]',state='attached')
    tick(page,12)


def layouts(page):
    for w,h in SIZES:
        page.set_viewport_size(dict(width=w,height=h))
        page.wait_for_timeout(120)
        for name in SCENES:
            scene(page,name)
            metric=page.evaluate("""() => {
              const rows=letters.slice(-4);
              const rect=s=>document.querySelector(s).getBoundingClientRect();
              return {rows,header:rect('.header').bottom, title:rect('h1').top,
                input:rect('#searchbox'),examples:rect('.examples').bottom,
                overflow:document.documentElement.scrollWidth>innerWidth};
            }""")
            measurements.append([w,h,name,metric])
            chars=metric['rows']
            assert len(chars)==4 and not metric['overflow'], (w,name,metric)
            if w<=850:
                assert max(c['y'] for c in chars)-min(c['y'] for c in chars)<1, (w,name,metric)
                assert all(metric['header'] <= c['t'] < c['b'] <= metric['title']
                           and 0 <= c['l'] < c['r'] <= w for c in chars), (w,name,metric)
            else:
                assert max(c['x'] for c in chars)-min(c['x'] for c in chars)<1, (w,name,metric)
                assert min(c['l'] for c in chars)>metric['input']['right'], (w,name,metric)
            page.screenshot(path=OUT/f'{name}-{w}.png',animations='disabled')
            assert not errors,errors
        print(w,'all six layouts passed',flush=True)
    (OUT/'layout.json').write_text(json.dumps(measurements,ensure_ascii=False,indent=2),encoding='utf-8')


def themes(page):
    for w,h in [(1440,900),(390,844)]:
        page.set_viewport_size(dict(width=w,height=h))
        page.wait_for_timeout(120)
        scene(page,'fish')
        for theme in ['light','dark']:
            page.screenshot(path=OUT/f'webgl-{w}-{theme}.png',animations='disabled')
            page.locator('#themeBtn').evaluate('b=>b.click()')
            tick(page,3)


# Playwright renders a continuous series with fixed time increments; no independent movement driver.
def motion(browser):
    page=browser.new_page(viewport=dict(width=1440,height=900))
    page.add_init_script(INIT)
    page.on('pageerror',lambda err:errors.append(str(err)))
    page.goto(URL+'/scripts/harness.html',wait_until='networkidle')
    page.evaluate("""()=>{
      document.body.style.margin='0';
      const host=document.createElement('div');
      host.style.cssText='width:1440px;height:900px;position:relative';
      document.body.append(host);
      window.a=new Engine({container:host,renderer:'canvas',autoInk:false});
      a.setMotif('fish');
      const crop=document.createElement('canvas');
      crop.width=1440;crop.height=580;
      window.readFish=()=>{
        const c=crop.getContext('2d');
        c.fillStyle=a.env.state.dark?'#171c1d':'#f8f6f0';
        c.fillRect(0,0,crop.width,crop.height);
        c.drawImage(a.env.ctxMotif,0,-320);
        return crop.toDataURL('image/jpeg',.95).split(',')[1];
      };
    }""")
    frames=OUT/'frames'
    frames.mkdir(exist_ok=True)
    previous=None
    for start in range(0,200,10):
        if start==50:
            page.mouse.move(718,605)
            page.mouse.move(798,645,steps=6)
        if start==130:
            page.mouse.move(400,800,steps=8)
        batch=page.evaluate('()=>Array.from({length:10},()=>{__tick(1,50);return readFish()})')
        for offset,image in enumerate(batch):
            assert image != previous, f'Frozen at frame {start+offset}'
            previous=image
            (frames/f'{start+offset:03d}.jpg').write_bytes(base64.b64decode(image))
    assert page.evaluate("""()=>{
      const motif=()=>a.env.ctxMotif.toDataURL();
      const current=motif();a.pause();__tick(5);
      if(motif()!==current)return false;
      const render=()=>{a.env.motifCtx.clearRect(0,0,1440,900);a.drawFish(a.env.motifCtx,a.stats.time/1000);return motif()};
      if(render()!==render())return false;
      a.destroy();return !__raf()&&!document.querySelector('canvas');
    }""")
    page.close()
    print('200 motion frames, deterministic redraw, pause and destroy passed',flush=True)


with sync_playwright() as p:
    browser=p.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'),
        args=['--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-accelerated-2d-canvas'])
    page=open_demo(browser,'canvas')
    layouts(page)
    page.close()
    page=open_demo(browser,'webgl')
    themes(page)
    page.close()
    motion(browser)
    browser.close()
    assert not errors, errors
