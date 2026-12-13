"""本机 Vite 启动后运行。研究稿只在验收时读取，不进入正式首页。"""
import json
import os
from pathlib import Path

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
OUT = Path(os.getenv('INK_VERIFY_OUTPUT', ROOT / 'test-results/horse-v2'))
OUT.mkdir(exist_ok=True, parents=True)
URL = os.getenv('INK_TEST_URL', 'http://127.0.0.1:5173')

# 两份画稿共用原画坐标。绕过导航和取景差异，尾锋也完整入画。
VIEWS = {
    'horse': (-175, 0, 850, 770, 0.86),
    'head': (440, 10, 227, 206, 2),
    'shoulder': (216, 123, 305, 391, 1.5),
    'mane': (-5, 5, 526, 352, 1.22),
    'tail': (-165, 286, 362, 300, 1.6),
}
GEOMETRY = """layers => layers.map(v => ({
  id:v.id, chain:v.part, outline:v.nodes,
  washes:v.muscles?.map(m=>m.nodes), locks:v.locks?.map(m=>m.nodes)
}))"""

# V2 仅为近观叠放静态原画和 t=0 的风层，不改动实际渲染器。
RENDER = """async () => {
  const {paintHorse,paintWind,paintLandscape,crop}=await import('/src/core/motifs/horseArt.js');
  const start=performance.now();
  const art=await paintHorse(false,new AbortController().signal);
  const cold=performance.now()-start;
  const sheet=document.createElement('canvas');
  sheet.width=art.canvas.width; sheet.height=art.canvas.height;
  const ctx=sheet.getContext('2d');
  ctx.drawImage(art.canvas,0,0);
  const density=sheet.width/crop.width;
  ctx.scale(density,density);
  paintWind(ctx,false,{x:crop.left,y:crop.top,s:1},art,[],0);
  window.printV2=sheet;
  const view={x:0,y:(900-948*1440/1659)/2,s:1440/1659,stack:false};
  const layer=()=> {
    const canvas=document.createElement('canvas');
    canvas.width=1440;canvas.height=900;
    return canvas.getContext('2d');
  };
  const base=layer(),wind=layer();
  const grasses=paintLandscape(base,false,1440,900,view,art);
  const samples=[];
  for(let i=0;i<110;i++){
    const t=performance.now();
    wind.clearRect(0,0,1440,900);
    paintWind(wind,false,view,art,grasses,i/20);
    if(i>=10)samples.push(performance.now()-t);
  }
  samples.sort((a,b)=>a-b);
  return {coldMs:Math.round(cold),windFrames:samples.length,
          windSubmitMedianMs:samples[49],windSubmitP95Ms:samples[94]};
}"""
COMPARE = """async ({url,views}) => {
  const img=new Image();
  img.src=url;await img.decode();
  document.body.style.cssText='margin:0;background:#faf7f0';
  for(const [name,[x,y,w,h,s]] of Object.entries(views)){
    const canvas=document.createElement('canvas'), width=Math.round(w*s);
    canvas.width=2*width+1;canvas.height=Math.round(h*s)+40;
    canvas.style.display='block';
    canvas.id=name;
    document.body.append(canvas);
    const c=canvas.getContext('2d');
    c.imageSmoothingQuality='high';
    c.fillStyle='#534b42';
    c.font='16px Georgia';
    [img,printV2].forEach((source,i)=>{
      const scale=source.width/900;
      c.drawImage(source,(x+191)*scale,(y+14)*scale,w*scale,h*scale,
                  (width+1)*i,40,width,canvas.height-40);
      c.fillText(i?'V2':'V1',i*(width+1)+16,26);
    });
    c.fillStyle='#d7d1c4';c.fillRect(width,0,1,canvas.height);
  }
}"""

with sync_playwright() as p:
    browser = p.chromium.launch(args=['--disable-accelerated-2d-canvas'])
    page = browser.new_page(viewport=dict(width=1520, height=900))
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.goto((ROOT / 'tasks/assets/ink-horse-v1.html').as_uri(), wait_until='networkidle')
    page.wait_for_function('typeof master !== "undefined" && master.sheet')
    v1 = page.evaluate(f'({GEOMETRY})(layers)')
    sheet = page.evaluate('master.sheet.toDataURL()')
    page.locator('[data-mode="axis"]').click()
    page.evaluate("() => new Promise(resolve => requestAnimationFrame(() => resolve()))")
    assert page.evaluate("state.mode==='axis'")
    page.screenshot(path=OUT / 'skeleton-v1.png')
    page.goto(URL + '/scripts/harness.html', wait_until='networkidle')
    v2 = page.evaluate(f"""async () => {{
        const m=await import('/src/core/motifs/horseModel.js');
        return ({GEOMETRY})(m.createHorseModel());
    }}""")
    assert len(v1) == len(v2)
    for before, after in zip(v1, v2):
        assert before == after, (before.get('id'), before.get('chain'))
    results = page.evaluate(RENDER)
    results.update(surfaces=sum(v['outline'] is not None for v in v2),
                   muscles=sum(len(v['washes'] or []) for v in v2),
                   locks=sum(len(v['locks'] or []) for v in v2))
    page.evaluate(COMPARE, dict(url=sheet, views=VIEWS))
    for name in VIEWS:
        page.locator('#' + name).screenshot(path=OUT / f'compare-{name}.png')
    browser.close()
    assert not errors, errors
    (OUT / 'metrics.json').write_text(json.dumps(results, indent=2), encoding='utf8')
    print(results)
