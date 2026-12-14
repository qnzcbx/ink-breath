"""Record the actual Vanilla canvas at 20 fps with the shared test clock."""
import base64
import os
from pathlib import Path

from playwright.sync_api import sync_playwright
from browser_helpers import INIT

URL = os.getenv('INK_TEST_URL', 'http://127.0.0.1:5173')
OUT = Path(__file__).resolve().parents[1] / 'test-results/swim13'
FRAMES = OUT / 'frames'
FRAMES.mkdir(parents=True, exist_ok=True)

# Select the Canvas backend, observe the engine's pointer result and bubble arcs.
CANVAS = """const get=HTMLCanvasElement.prototype.getContext;
        HTMLCanvasElement.prototype.getContext=function(t,...args){
          return t==='webgl2'?null:get.call(this,t,...args)
        }"""
PROBE = """async () => {
  const {VerseBridge}=await import(performance.getEntriesByType('resource').find(r=>r.name.includes('/src/core/scenery/VerseBridge.ts')).name);
  const hit=VerseBridge.prototype.pointer;
  window.hits=[];
  VerseBridge.prototype.pointer=function(...args){
    const result=hit.apply(this,args);
    if(['down','move'].includes(args[0]))hits.push([performance.now(),...args.slice(1,3),result]);
    return result;
  };
  const canvas=document.querySelectorAll('.ink-breath-layer')[1];
  if(canvas.style.display!=='block')throw Error('expected Canvas backend');
  const crop=document.createElement('canvas');
  crop.width=1440;crop.height=580;
  const ctx=crop.getContext('2d');
  const proto=CanvasRenderingContext2D.prototype,arc=proto.arc;
  window.bubbles=[];
  proto.arc=function(x,y,r,a,b,...rest){
    if(a===-2.95 && b===-.38){
      const p=this.getTransform().transformPoint({x,y});
      bubbles.push([performance.now(),p.x,p.y,r]);
    }
    return arc.call(this,x,y,r,a,b,...rest);
  };
  window.capture=(count,marker)=>Array.from({length:count},()=>{
    __tick(1,50);
    ctx.drawImage(canvas,0,-320);
    if(marker){
      ctx.beginPath();
      ctx.arc(marker[0],marker[1]-320,10,0,2*Math.PI);
      ctx.lineWidth=2;ctx.strokeStyle='#bd4534c9';ctx.stroke();
    }
    return crop.toDataURL('image/jpeg',.95).split(',')[1];
  });
}"""


def record(page):
    page.evaluate(PROBE)
    page.locator('button[data-phrase]').nth(3).evaluate('b=>b.click()')
    page.wait_for_selector('[data-motif=fish] canvas',state='attached')
    page.evaluate('document.fonts.ready')
    frame = 0
    def run(count, point=None):
        nonlocal frame
        while count:
            n = min(10, count)
            batch = page.evaluate('([n,p])=>capture(n,p)', [n, point])
            for data in batch:
                (FRAMES/f'{frame:03d}.jpg').write_bytes(base64.b64decode(data))
                frame += 1
            count -= n

    def check(expected=True):
        hits = page.evaluate('hits.splice(0)')
        print(frame, hits[-2:], flush=True)
        assert hits and any(row[-1] for row in hits) == expected, hits

    run(80)
    page.mouse.move(797, 520)
    check(False)
    run(20, [797, 520])
    page.touchscreen.tap(751, 565)
    check()
    run(10, [751, 565])
    run(50)
    for j in range(21):
        point = [640, 593+j*6]
        page.mouse.move(*point)
        run(1, point)
    check()
    run(39)
    page.touchscreen.tap(426, 605)
    check()
    run(10, [426, 605])
    run(50)
    page.mouse.move(613, 653)
    page.mouse.down()
    for j in range(42):
        point = [613+j%6, 653+j%3]
        page.mouse.move(*point)
        run(2, point)
    page.mouse.up()
    check()
    run(620-frame)
    samples = page.evaluate('bubbles')
    assert samples and samples[0][0] > 15000 and samples[-1][0] < 31000
    times = sorted(set(s[0] for s in samples))
    counts = [sum(s[0]==t for s in samples) for t in times]
    assert max(counts)==3
    highest = [min(s[2] for s in samples if s[0]==t) for t in times]
    assert highest[0]-min(highest)>75
    print('Bubble interval', times[0], times[-1], 'peak count', max(counts), flush=True)


def mobile(browser):
    # A genuine touch sequence also checks that browser panning doesn't cancel the swipe.
    page = browser.new_page(viewport=dict(width=390, height=844), has_touch=True,
                            is_mobile=True, device_scale_factor=2)
    page.add_init_script(INIT)
    page.add_init_script(CANVAS)
    page.goto(URL+'/examples/vanilla/',wait_until='networkidle')
    page.evaluate(PROBE)
    page.locator('button[data-phrase]').nth(3).evaluate('b=>b.click()')
    page.wait_for_selector('[data-motif=fish] canvas',state='attached')
    page.evaluate('document.fonts.ready')
    page.evaluate('__tick(1,4000)')
    page.screenshot(path=OUT/'phone.png', animations='disabled', scale='css')
    page.touchscreen.tap(300,583)
    assert page.evaluate('hits.splice(0).some(h=>h[3])')
    page.evaluate('__tick(1,2400)')
    session = page.context.new_cdp_session(page)
    page.evaluate("""window.events=[];
        for(let e of ['pointercancel','pointerup'])document.addEventListener(e,ev=>events.push(ev.type))""")
    for y in range(555,690,8):
        session.send('Input.dispatchTouchEvent',dict(type='touchStart' if y==555 else 'touchMove',
                                                    touchPoints=[dict(x=235,y=y)]))
        page.evaluate('__tick(1,50)')
    session.send('Input.dispatchTouchEvent',dict(type='touchEnd', touchPoints=[]))
    assert page.evaluate('events.join() === "pointerup" && !hits[0][3] && hits.some(h=>h[3]) && !hits.at(-1)[3]')
    print('Mobile tap and swipe passed', flush=True)
    page.close()


def lifecycle(browser):
    # Compare the engine against the same pose with no contact, at identical clock times.
    page = browser.new_page(viewport=dict(width=1440,height=900),has_touch=True)
    page.add_init_script(INIT)
    page.goto(URL+'/scripts/harness.html',wait_until='networkidle')
    result = page.evaluate("""async () => {

      const host=document.createElement('div');
      document.body.style.margin='0';
      host.style.cssText='position:relative;width:1440px;height:900px';
      document.body.append(host);
      const a=new Engine({container:host,renderer:'canvas',autoInk:false});
      const clone=host.cloneNode(false);document.body.append(clone)
      const calm=new Engine({container:clone,renderer:'canvas',interactive:false,autoInk:false})
      const set=async id=>{
        a.setMotif(id);calm.setMotif(id)
        await Promise.all([a.verse.ready,calm.verse.ready])
      }
      const diff=()=>{
        const actual=a.verse.source.getContext('2d'),c=calm.verse.source.getContext('2d')
        const pixels=ctx=>ctx.getImageData(0,380,1440,520).data;
        const A=pixels(actual),B=pixels(c);
        let n=0,right=0;
        for(let i=3;i<A.length;i+=4)if(Math.abs(A[i]-B[i])>24){
          n++;right=Math.max(right,(i>>2)%1440);
        }
        return {n,right};
      };
      const test=(ok,label)=>{if(!ok)throw Error(label)};
      const pointer=(type,x,y)=>host.dispatchEvent(new PointerEvent(type,{clientX:x,clientY:y,pointerType:'touch'}));
      await set('fish');
      __tick(1,4000);
      pointer('pointermove',800,510);
      __tick(1,420);
      test(!diff().n,'false positive near head');
      pointer('pointerdown',748,563);
      __tick(1,420);
      const contact=diff();
      test(contact.n>300&&contact.right<560,JSON.stringify(contact));
      pointer('pointerup',748,563);
      pointer('pointerdown',748,563);
      __tick(1,1020);
      test(!diff().n,'repeated taps stacked');
      for(let i=0;i<30;i++){
        pointer('pointermove',748+i%3,563);
        __tick(1,85);
      }
      test(!diff().n,'holding retriggered');
      pointer('pointerup',749,563);
      pointer('pointerdown',620,560);
      pointer('pointermove',620,740);
      pointer('pointerup',620,740);
      __tick(1,430);
      test(diff().n>300,'sparse swipe skipped the fish');
      await set('lotus-fish');
      __tick(1,60);
      test(!diff().n,'impulse leaked into pond');
      // Hit a visible part of the largest pond fish.
      const x=Math.round(720+(449-836)*1440/1672),y=Math.round(900+(680-941)*1440/1672);
      // Pond pose now starts at scene time zero. Target the body behind the snout.
      pointer('pointerdown',x-64,y-20);
      __tick(1,435);
      const pond=diff();
      test(pond.n>50,'pond did not respond '+JSON.stringify(pond));
      pointer('pointercancel',x,y);
      await set('fish');
      __tick(1,26700);
      let arcs=0;
      const proto=CanvasRenderingContext2D.prototype,arc=proto.arc;
      proto.arc=function(...args){if(this.canvas===a.verse.source&&args[3]===-2.95)arcs++;return arc.apply(this,args)};
      __tick(1,60);
      test(arcs===3,'bubble count');
      const snapshot=a.verse.source.toDataURL();
      a.pause();
      __tick(10,1000);
      test(snapshot===a.verse.source.toDataURL()&&arcs===3,'paused');
      a.resume();
      __tick(1,60);
      test(arcs===6,'resume skipped release');
      await set('lotus-fish');
      __tick(1,26700);
      test(arcs===6,'pond bubbles');
      await set('fish');
      __tick(1,26700);
      test(arcs===9,'scene restart');
      a.clear();
      __tick(1,80);
      test(!a.stats.motif&&!a.verse.pointer('down',740,560),'clear');
      a.destroy();calm.destroy();
      test(!__raf(),'raf after destroy');
      return {contact,pond};
    }""")
    print('Contact bounds, swipe, cooldown, pause, clear and destroy passed', result, flush=True)
    page.close()


with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'),
                                args=['--disable-accelerated-2d-canvas'])
    page = browser.new_page(viewport=dict(width=1440,height=900), has_touch=True)
    errors = []
    page.on('pageerror',lambda err: errors.append(str(err)))
    page.set_default_timeout(90000)
    page.add_init_script(INIT)
    page.add_init_script(CANVAS)
    page.goto(URL+'/examples/vanilla/',wait_until='networkidle')
    record(page)
    assert not errors, errors
    page.close()
    mobile(browser)
    lifecycle(browser)
    browser.close()
