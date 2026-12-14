"""Run pnpm dev --port 5173, then python scripts/verify-fish.py."""
import base64
import json
import os
from pathlib import Path

from playwright.sync_api import sync_playwright
from browser_helpers import INIT, tick

OUT = Path(os.getenv('INK_VERIFY_OUTPUT', Path(__file__).resolve().parents[1] / 'test-results/fish09'))
OUT.mkdir(parents=True, exist_ok=True)
URL = os.getenv('INK_TEST_URL', 'http://127.0.0.1:5173')
SCENES = ['mountain', 'bamboo', 'plum', 'fish', 'lotus-rain', 'lotus-fish', 'shrimp', 'horse','boat']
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
    page.wait_for_selector(f'[data-motif={name}] canvas',state='attached')
    page.evaluate('document.fonts.ready')
    if name in ['plum','bamboo','lotus-rain','horse']:
        page.wait_for_selector(f'.ink-{name}[data-ready=true]',state='attached')
    tick(page,12)


def layouts(page):
    page.evaluate("document.querySelectorAll('.hero .fade-in').forEach(el => el.getAnimations().forEach(a => a.finish()))")
    for w,h in SIZES:
        page.set_viewport_size(dict(width=w,height=h))
        page.wait_for_timeout(120)
        controls = None
        for name in SCENES:
            scene(page,name)
            metric=page.evaluate("""() => {
              const rows=letters.slice(-4);
              const rect=s=>document.querySelector(s).getBoundingClientRect();
              return {rows,controls:['#greeting','#searchbox','#phrase'].map(rect),header:rect('.header').bottom, title:rect('h1').top,
                input:rect('#searchbox'),examples:rect('.examples').bottom,
                overflow:document.documentElement.scrollWidth>innerWidth};
            }""")
            if controls is None:
                controls = metric['controls']
            assert metric['controls'] == controls, (w, name, controls, metric['controls'])
            measurements.append([w,h,name,metric])
            chars=metric['rows']
            assert len(chars)==4 and not metric['overflow'], (w,name,metric)
            if w<=850 or (name=='boat' and w<=1024):
                assert max(c['y'] for c in chars)-min(c['y'] for c in chars)<1, (w,name,metric)
                assert all(metric['header'] <= c['t'] < c['b'] <= metric['title']
                           and 0 <= c['l'] < c['r'] <= w for c in chars), (w,name,metric)
            else:
                assert max(c['x'] for c in chars)-min(c['x'] for c in chars)<1, (w,name,metric)
                assert min(c['l'] for c in chars)>metric['input']['right'], (w,name,metric)
            page.screenshot(path=OUT/f'{name}-{w}.png',animations='disabled')
            assert not errors,errors
        print(w,'all nine layouts passed',flush=True)
    (OUT/'layout.json').write_text(json.dumps(measurements,ensure_ascii=False,indent=2),encoding='utf-8')


def pupils(page):
    # 直接在公开画层记录主鱼两侧瞳孔落笔位置，再采样画完的像素。
    values = page.evaluate("""async () => {
      const {VerseBridge}=await import('/src/core/scenery/VerseBridge.ts')
      const host=document.createElement('div'), scene=new VerseBridge(host,{container:host})
      scene.resize(1672,941,1.55)
      scene.select('鱼',0);await scene.ready
      const values=[]
      for(const dark of [false,true]){
        scene.theme(dark?'dark':'light')
        const c=scene.source.getContext('2d'),ellipse=c.ellipse.bind(c),eyes=[]
        c.ellipse=(x,y,rx,ry,...args)=>{
          if(Math.abs(rx-4.6)<1e-4||Math.abs(rx-4.6*.86)<1e-4)
            eyes.push(c.getTransform().transformPoint({x,y}))
          ellipse(x,y,rx,ry,...args)
        }
        for(const beat of [100,2000,4000]){
          eyes.length=0;scene.frame(beat)
          if(eyes.length<2)throw Error('missing pupils')
          for(const {x,y} of eyes.slice(-2)){
            const [r,g,b]=c.getImageData(x,y,1,1).data
            values.push({dark,beat,x,y,lightness:(r+g+b)/3})
          }
        }
      }
      scene.destroy()
      return values
    }""")
    for eye in values:
        assert eye['lightness'] < 80, eye
    print('Dark pupils in both themes passed', flush=True)


def themes(page):
    for w,h in [(1440,900),(390,844)]:
        page.set_viewport_size(dict(width=w,height=h))
        page.wait_for_timeout(120)
        scene(page,'fish')
        for theme in ['light','dark']:
            page.screenshot(path=OUT/f'webgl-{w}-{theme}.png',animations='disabled')
            page.locator('#themeBtn').evaluate('b=>b.click()')
            tick(page,3)


# 复用真实画笔和轨迹。按列比较可见像素边界，同时覆盖自然游动及指针干扰。
CLEARANCE = """// 分别读取左下锦鲤与主鱼在同一帧的实际轮廓。水纹、气泡、浮萍不计入遮挡。
async ({w,h,frames})=>{
  const {VerseBridge}=await import('/src/core/scenery/VerseBridge.ts')
  const host=document.createElement('div'),scene=new VerseBridge(host,{container:host})
  scene.resize(w,h,1);scene.select('鱼',0);await scene.ready
  const width=Math.ceil(w*.72),height=Math.ceil(h*.54)
  const ctx=scene.source.getContext('2d')
  ctx.translate(0,height-h);
  const capture=()=>ctx.getImageData(0,0,width,height).data;
  const reset=()=>{ctx.save();ctx.resetTransform();ctx.clearRect(0,0,width,height);ctx.restore()};
  const gradient=ctx.createLinearGradient.bind(ctx);
  let inWater=true, koi, count;
  // 每尾鱼先铺水色，再从第一道鳍膜渐变开始落笔。下一尾鱼落笔前取出上一尾。
  ctx.drawImage=()=>{inWater=true};
  const fill=ctx.fill.bind(ctx),stroke=ctx.stroke.bind(ctx);
  ctx.fill=(...a)=>{if(!inWater)fill(...a)};
  ctx.stroke=(...a)=>{if(!inWater)stroke(...a)};
  ctx.createLinearGradient=(...a)=>{
    if(inWater){
      if(++count===(w<=600?2:3))koi=capture();
      reset();
      inWater=false;
    }
    return gradient(...a);
  };
  // The ready frame already contains the shoal. Verify reuse before measuring 800 new frames.
  count=0;
  scene.frame(0);
  if(count!==0 || !ctx.getImageData(0,0,w,h).data.some((v,i)=>i%4===3&&v>0))
    throw Error('missing or repainted ready frame');
  let min=Infinity, closest, samples=0;
  for(let n=0;n<frames;n++){
    const t=(n+1)*.15;
    count=0;
    scene.frame(t*1000);
    if(n>=200)scene.pointer('move',w*(.36+.22*Math.cos(t*.84)),h*(.77+.15*Math.sin(t*1.65)));
    if(count!==(w<=600?2:3))throw Error('unexpected fish count '+count);
    const main=capture();
    let gap=height;
    for(let x=0;x<width;x++){
      let top=0, bottom=height-1;
      while(top<height && koi[4*(top*width+x)+3]<4)top++;
      if(top===height)continue;
      while(bottom>=0 && main[4*(bottom*width+x)+3]<4)bottom--;
      if(bottom>=0)gap=Math.min(gap,top-bottom-1);
    }
    if(gap<height)samples++;
    if(gap<min){min=gap;closest=+t.toFixed(2)}
  }
  scene.destroy();return {w,h,frames,samples,min,closest};
}"""


def clearance(page):
    report = []
    for w,h in [(1440,900), (768,560), (390,844), (320,568)]:
        result = page.evaluate(CLEARANCE, dict(w=w,h=h,frames=800))
        assert result['samples'] > 0 and result['min'] > 0, result
        report.append(result)
        print('Fish clearance', result, flush=True)
    (OUT/'clearance.json').write_text(json.dumps(report, indent=2), encoding='utf-8')


# 使用真实游线和画笔，单独采样鱼体。绕叶小鱼走完一圈，检查长尾与邻鱼的遮挡。
POND_CYCLE = """async ([W, H, count]) => {
  const {VerseBridge}=await import('/src/core/scenery/VerseBridge.ts')
  const host=document.createElement('div'),scene=new VerseBridge(host,{container:host})
  scene.resize(W,H,1);scene.select('鱼荷',0);await scene.ready
  const w=Math.round(W*.5),h=Math.round(H*.31),c=scene.source.getContext('2d')
  c.translate(0, h-H*.5);
  c.scale(.5,.5);
  const gradient = c.createLinearGradient.bind(c), stroke = c.stroke.bind(c), fill = c.fill.bind(c);
  const pixels = () => c.getImageData(0,0,w,h).data;
  let water, fish;
  // 每尾以一块水色起笔，从第一道鳍膜渐变开始采集，排除鱼身周围的水波。
  c.drawImage = () => {
    if(!water) fish.push(pixels());
    water = true;
    c.save(); c.resetTransform(); c.clearRect(0,0,w,h); c.restore();
  };
  c.createLinearGradient = (...args) => {water=false; return gradient(...args)};
  c.stroke = (...args) => {if(!water) stroke(...args)};
  c.fill = (...args) => {if(!water) fill(...args)};
  const frames = 240;
  let worst = 0;
  for(let i=0; i<frames; i++){
    fish = [];
    water = true;
    scene.frame(i*2000*Math.PI/.22/frames);
    fish.push(pixels());
    if(fish.length!==count) throw Error('Fish count '+fish.length);
    for(let k=1; k<count; k++){
      let size=0, common=0;
      for(let j=3; j<fish[k].length; j+=4) if(fish[k][j]>=8){
        size++;
        if(fish[0][j]>=8 || (k===2 && fish[1][j]>=8)) common++;
      }
      if(size<50) throw Error('Empty contour');
      worst = Math.max(worst,common/size);
    }
  }
  scene.destroy();return {W,H,frames,worst};
}"""


def pond_cycle(page):
    sizes = [(1672,941,3), (768,1024,2), (390,844,2), (375,720,2), (320,568,2)]
    report = [page.evaluate(POND_CYCLE, case) for case in sizes]
    assert all(frame['worst'] < .01 for frame in report), report
    (OUT/'pond-cycle.json').write_text(json.dumps(report, indent=2), encoding='utf-8')
    print('Pond swimming cycle passed', report, flush=True)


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
        c.drawImage(a.verse.source,0,-320);
        return crop.toDataURL('image/jpeg',.95).split(',')[1];
      };
    }""")
    page.evaluate('a.verse.ready')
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
      const motif=()=>a.verse.source.toDataURL();
      const current=motif();a.pause();__tick(5);
      if(motif()!==current)return false;
      const render=()=>{a.verse.engine.frame(a.stats.time);return motif()};
      if(render()!==render())return false;
      a.destroy();return !__raf()&&!document.querySelector('canvas');
    }""")
    page.close()
    print('200 motion frames, deterministic redraw, pause and destroy passed',flush=True)


with sync_playwright() as p:
    browser=p.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'),
        args=['--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-accelerated-2d-canvas'])
    page=open_demo(browser,'canvas')
    pupils(page)
    layouts(page)
    pond_cycle(page)
    clearance(page)
    page.close()
    page=open_demo(browser,'webgl')
    themes(page)
    page.close()
    motion(browser)
    browser.close()
    assert not errors, errors
