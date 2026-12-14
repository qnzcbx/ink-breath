"""真实 Chromium 对照与生命周期验收。先启动 pnpm dev --port 5194。"""
from pathlib import Path
import os, json, hashlib
from playwright.sync_api import sync_playwright

ROOT=Path(__file__).resolve().parents[1]
OUT=Path(os.environ.get('INK_VERIFY_OUTPUT', ROOT/'notes/verification'))
OUT.mkdir(exist_ok=True)
BASE=os.environ.get('INK_TEST_URL','http://127.0.0.1:5194')
CHROME=os.environ.get('CHROMIUM_PATH',r'C:/Users/86151/AppData/Local/ms-playwright/chromium-1243/chrome-win64/chrome.exe')
from browser_helpers import INIT, tick

def page_for(browser,renderer,width=1440,height=900):
    page=context.new_page();page.set_viewport_size({'width':width,'height':height})
    # 原版 HTML 引用了外部字体。离线验收仅访问本地夹具与随包资源。
    page.route('https://**/*', lambda route: route.abort())
    page.set_default_navigation_timeout(120000)
    errors=[]
    page.on('pageerror',lambda e:errors.append(str(e)))
    page.add_init_script(INIT)
    if renderer=='canvas':
        page.add_init_script("const original=HTMLCanvasElement.prototype.getContext;HTMLCanvasElement.prototype.getContext=function(type,...args){return type==='webgl2'?null:original.call(this,type,...args)}")
    return page,errors

results={'baselineSha256':hashlib.sha256((ROOT/'tasks/assets/ink-breath-v4.4.html').read_bytes()).hexdigest(),'visual':[],'functional':[]}
with sync_playwright() as p:
    browser=p.chromium.launch(executable_path=CHROME,headless=True,args=['--enable-webgl','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-accelerated-2d-canvas'])
    context=browser.new_context(device_scale_factor=1)
    cases=[('idle',''),('mountain','山有清风'),('bamboo','疏竹曳影'),('fish','鱼游浅底'),('lotus-rain','荷叶听雨'),('lotus-fish','鱼戏莲叶'),('dark','鱼戏莲叶'),('mobile','鱼戏莲叶')]
    for renderer in ['webgl','canvas']:
        for case,text in cases:
            for side in ['baseline','demo']:
                page,errors=page_for(browser,renderer,400 if case=='mobile' else 1440,800 if case=='mobile' else 900)
                path='/tasks/assets/ink-breath-v4.4.html' if side=='baseline' else '/examples/vanilla/index.html'
                print('open',renderer,case,side,flush=True);page.goto(BASE+path)
                page.evaluate('document.fonts.ready')
                if case=='dark':page.locator('#themeBtn').evaluate("el=>el.click()")
                if case=='idle' and side=='demo':page.evaluate("document.querySelector('#clearBtn').click();document.querySelector('#toast').classList.remove('show')")
                # 留存的 v4.4 对照页使用当时的竹景名称。
                phrase = '竹影入窗' if side == 'baseline' and case == 'bamboo' else text
                if phrase:page.locator(f'.example[data-phrase="{phrase}"]').evaluate("el=>el.click()")
                if case=='lotus-rain' and side=='demo':
                    page.wait_for_selector('.ink-lotus-rain[data-ready=true]',state='attached')
                tick(page,12)
                # 证明验收的路径确实使用目标后端。
                actual=page.evaluate("""() => {
                  const c=document.querySelector('#ink-canvas')||document.querySelector('.ink-breath-layer');
                  return !!c.getContext('webgl2');
                }""")
                assert actual==(renderer=='webgl'),(renderer,side,case,'错误渲染路径')
                assert not errors,(renderer,side,case,errors)
                file=f'{renderer}-{case}-{side}.png'
                page.screenshot(path=str(OUT/file),timeout=120000)
                results['visual'].append({'renderer':renderer,'case':case,'side':side,'screenshot':file,'errors':errors})
                page.close()
            print('visual',renderer,case,flush=True)
        page,errors=page_for(browser,renderer)
        page.goto(BASE+'/scripts/harness.html');page.wait_for_function('window.ready',polling=50);page.wait_for_load_state('networkidle')
        setup=page.evaluate("""(renderer)=>{
          document.body.style.margin='13px';
          window.before=document.body.getAttribute('style');
          const host=document.createElement('div');host.style.cssText='position:relative;width:768px;height:560px;border:3px solid red';document.body.append(host);
          const second=document.createElement('div');second.style.cssText='width:400px;height:320px';document.body.append(second);
          const content=document.createElement('span');content.textContent='宿主已有内容';second.append(content);window.contentTop=content.getBoundingClientRect().top;
          window.a=new Engine({container:host,renderer,autoInk:false});
          window.b=new Engine({container:second,renderer,interactive:false,autoInk:false});
          window.host=host;window.second=second;return [a.stats,b.stats];
        }""",renderer)
        assert setup[0]['renderer']==renderer
        assert setup[0]['dimensions']==[768,560] and setup[1]['dimensions']==[400,320]
        assert page.evaluate('second.querySelector("span").getBoundingClientRect().top===contentTop')
        assert page.evaluate('__raf()')==2
        for text,motif in [('山有清风','山'),('疏竹曳影','竹'),('鱼游浅底','鱼'),('群虾戏水','虾'),('骏马踏风','马'),('荷叶听雨','荷'),('鱼戏莲叶','鱼')]:
            page.evaluate('(s)=>a.setText(s)',text);page.evaluate('a.verse.ready');tick(page,12)
            stats=page.evaluate('a.stats'); assert stats['motif']==motif and stats['progress']==1
        assert page.evaluate('a.stats.lotus') and not page.evaluate('a.stats.rain')
        # 重复文字重播、显式覆盖、空字符串。
        page.evaluate("a.setText('鱼游浅底');a.setText('鱼游浅底')");assert page.evaluate('a.stats.progress')==0
        page.evaluate("a.setMotif('bamboo')"); assert page.evaluate('a.stats.motif')=='竹'
        page.evaluate("a.setMotif('none')");assert page.evaluate('a.stats.motif')==''
        page.evaluate("a.setMotif('lotus-fish');a.setText('')");page.evaluate('a.verse.ready');tick(page,12)
        assert page.evaluate('a.stats.lotus') and page.evaluate('a.env.state.opacity')==1
        page.evaluate('a.clear()');tick(page,2)
        assert page.evaluate('a.stats.motif')=='' and not page.evaluate('a.stats.lotus')
        page.evaluate("a.setText('重现')");assert page.evaluate('a.stats.lotus')
        page.evaluate("a.setMotif('auto');a.setText('荷叶听雨')");page.evaluate('a.verse.ready');tick(page,12)
        page.wait_for_selector('.ink-lotus-rain[data-ready=true]',state='attached')
        assert page.evaluate('a.stats.rain && a.stats.lotus')
        tick(page,1)
        assert page.evaluate("a.verse.pointer('move',430,490,10,10)")
        assert page.evaluate("()=>{const c=a.verse.layers.water,v=c.toDataURL();__tick();return c.toDataURL()!==v}")
        page.evaluate("a.setTheme('dark')")
        assert page.evaluate("!a.verse.layers.water?.style.filter && !a.verse.layers.front?.style.filter")
        page.evaluate("a.setTheme('light');a.setText('细雨')");page.evaluate('a.verse.ready');tick(page,12)
        assert page.evaluate("()=>{const c=a.verse.layers.rgba,v=c.toDataURL();__tick();return c.toDataURL()!==v}")
        # 原画法的字形擦除、荷叶弹性和指针投墨确实进入画布。
        page.evaluate("a.setText('山有清风')");page.evaluate('a.verse.ready');tick(page,12)
        def alpha():return page.evaluate("a.env.glyphCtx.getImageData(0,0,a.env.ctxGlyph.width,a.env.ctxGlyph.height).data.reduce((n,v,i)=>n+(i%4===3?v:0),0)")
        before=alpha()
        r=page.evaluate('a.env.glyphRect');box=page.locator('body > div').first.bounding_box()
        for i in range(9):
            page.mouse.move(box['x']+3+r['x']+r['w']*i/8,box['y']+3+r['y']+r['h']/2,steps=5)
        assert alpha()<before
        page.evaluate("a.setText('鱼戏莲叶')");page.evaluate('a.verse.ready');tick(page,12)
        page.mouse.move(box['x']+3+768*.72-20,box['y']+3+560*.82)
        page.mouse.move(box['x']+3+768*.72+20,box['y']+3+560*.82,steps=4)
        assert page.evaluate("()=>{const c=a.verse.layers.front,v=c.toDataURL();__tick();return v!==c.toDataURL()}")
        page.mouse.click(box['x']+100,box['y']+100)
        page.evaluate("a.dropInk(.2,.3);a.setTheme('dark')")
        assert page.evaluate("!a.verse.layers.water?.style.filter && !a.verse.layers.front?.style.filter")
        page.evaluate("a.setText('雨');a.verse.ready")
        assert page.evaluate("a.stats.rain && !a.stats.lotus && a.verse.layers.rgba.style.filter.includes('invert')")
        page.evaluate("host.style.width='500px';host.style.height='380px'")
        page.wait_for_function('a.stats.dimensions[0]===500',polling=50)
        assert page.evaluate('b.stats.dimensions')==[400,320]
        assert page.evaluate('b.stats.phrase')==''
        # GPU resize 不让资源登记表增长；帧循环不创建新纹理。
        gpu=page.evaluate('__gpu()');tick(page,20);assert page.evaluate('__gpu()')==gpu
        page.evaluate("for(let i=0;i<6;i++){host.style.width=(510+i)+'px';a.resize()}")
        assert page.evaluate('__gpu()')==gpu
        page.evaluate('a.pause();a.pause()');old=page.evaluate('a.stats.time');tick(page,20)
        assert page.evaluate('a.stats.time')==old and page.evaluate('__raf()')==1
        page.evaluate('a.resume();a.resume()');assert page.evaluate('__raf()')==2
        tick(page,1);assert page.evaluate('a.stats.time')>old
        page.evaluate("window.hidden=true;Object.defineProperty(document,'hidden',{configurable:true,get:()=>hidden});document.dispatchEvent(new Event('visibilitychange'))")
        old=page.evaluate('a.stats.time');tick(page,5)
        assert page.evaluate('a.stats.time')==old and page.evaluate('__raf()')==0
        page.evaluate("hidden=false;document.dispatchEvent(new Event('visibilitychange'));delete document.hidden")
        assert page.evaluate('__raf()')==2
        page.evaluate('a.destroy();a.destroy();b.destroy()')
        assert page.evaluate('__raf()')==0 and page.evaluate('__gpu()')==0
        assert page.locator('.ink-breath-root').count()==0
        assert page.evaluate("document.body.getAttribute('style')===before")
        assert page.evaluate("second.style.position===''")
        # 已销毁实例不再响应指针或 resize，也不会重新开始 RAF。
        old=page.evaluate('a.stats.time');page.mouse.move(100,200);page.mouse.click(100,200)
        page.evaluate("host.style.width='300px';a.resume();a.dropInk(.5,.5)");tick(page,20)
        assert page.evaluate('a.stats.time')==old and page.evaluate('__raf()')==0
        page.evaluate("renderer=>{for(let i=0;i<8;i++){const c=new Engine({container:host,renderer});c.destroy()}}",renderer)
        assert page.evaluate('__raf()')==0 and page.locator('canvas').count()==0
        assert page.evaluate('__gpu()')==0
        assert not errors,errors
        results['functional'].append({'renderer':renderer,'status':'passed','checks':['keywords','replay','explicit override','empty','rain/ripples','glyph erasure','leaf perturbation','drop','theme','resize','static host','multi-instance','GPU steady allocation','pause/resume','destroy','repeat mount','no body mutation','no uncaught errors']})
        print('functional',renderer,'passed',flush=True);page.close()
    # Demo 的 IME、回车和移动尺寸控件。
    page,errors=page_for(browser,'canvas',400,800);page.goto(BASE+'/examples/vanilla/');page.wait_for_load_state('networkidle')
    page.locator('#phrase').dispatch_event('compositionstart')
    page.locator('#phrase').fill('鱼游浅底');page.wait_for_timeout(500)
    page.locator('#phrase').dispatch_event('compositionend');page.locator('#phrase').press('Enter');page.wait_for_selector('[data-motif=fish] canvas',state='attached');tick(page,12)
    page.locator('#settingsBtn').evaluate("el=>el.click()");page.locator('#size').select_option('small');page.wait_for_timeout(100)
    page.locator('#quality').select_option('low');page.locator('#renderer').select_option('canvas')
    tick(page,12)
    assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
    assert not errors,errors
    page.close()
    results['nativeRAF']=[]
    for renderer in ['webgl','canvas']:
        native=context.new_page();native_errors=[]
        native.on('pageerror',lambda e:native_errors.append(str(e)))
        native.goto(BASE+'/scripts/harness.html');native.wait_for_function('window.ready')
        native.evaluate("""renderer=>{
          const request=window.requestAnimationFrame,cancel=window.cancelAnimationFrame,active=new Set();
          window.pending=()=>active.size;
          window.requestAnimationFrame=fn=>{let id=request(t=>{active.delete(id);fn(t)});active.add(id);return id};
          window.cancelAnimationFrame=id=>{active.delete(id);cancel(id)};
          const host=document.createElement('div');host.style.cssText='width:600px;height:400px';document.body.append(host);
          window.ink=new Engine({container:host,renderer});ink.setText('鱼戏莲叶');
          host.dispatchEvent(new PointerEvent('pointerdown',{bubbles:true,pointerType:'touch',clientX:50,clientY:100}));
          host.dispatchEvent(new PointerEvent('pointerup',{bubbles:true,pointerType:'touch',clientX:50,clientY:100}));
        }""",renderer)
        native.wait_for_timeout(350)
        stats=native.evaluate('ink.stats');assert stats['time']>0 and stats['renderer']==renderer
        assert native.evaluate('pending()')==1
        native.evaluate('ink.pause()');old=native.evaluate('ink.stats.time');native.wait_for_timeout(120)
        assert native.evaluate('ink.stats.time')==old and native.evaluate('pending()')==0
        native.evaluate('ink.resume()');native.wait_for_timeout(150)
        assert native.evaluate('ink.stats.time')>old
        native.evaluate('ink.destroy()');assert native.evaluate('pending()')==0
        assert not native_errors,native_errors
        results['nativeRAF'].append({'renderer':renderer,'status':'passed','timeAdvanced':stats['time'],'pendingAfterDestroy':0})
        native.close()
    browser.close()
(OUT/'results.json').write_text(json.dumps(results,ensure_ascii=False,indent=2),encoding='utf-8')
print('All checks passed. Results:',OUT/'results.json')
