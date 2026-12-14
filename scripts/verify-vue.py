"""验证 tgz 的 Vue 适配层。启动消费 Demo（5196），或在 verify:package 后设置 INK_VUE_BUILT=1。"""
from pathlib import Path
from urllib.parse import urlsplit
import json, os
from playwright.sync_api import sync_playwright
from browser_helpers import INIT, tick

ROOT=Path(__file__).resolve().parents[1]
OUT=Path(os.environ.get('INK_VERIFY_OUTPUT', ROOT/'notes/verification'))
OUT.mkdir(parents=True, exist_ok=True)
BASE=os.environ.get('INK_VUE_URL','http://127.0.0.1:5196')
CHROME=os.environ.get('CHROMIUM_PATH',r'C:/Users/86151/AppData/Local/ms-playwright/chromium-1243/chrome-win64/chrome.exe')
TRACK="""(() => {
 const active=new Set(),RO=window.ResizeObserver;
 window.ResizeObserver=class extends RO { constructor(fn){super(fn);active.add(this)} disconnect(){super.disconnect();active.delete(this)} };
 window.__observers=()=>active.size;
 const listeners=new Set(),add=EventTarget.prototype.addEventListener;
 EventTarget.prototype.addEventListener=function(type,fn,opts){
   if(opts?.signal){const key={};listeners.add(key);add.call(opts.signal,'abort',()=>listeners.delete(key),{once:true})}
   return add.call(this,type,fn,opts);
 };
 window.__listeners=()=>listeners.size;
})();"""
results={'packageImport':'ink-breath/vue','sourceAlias':False,'functional':[],'visual':[]}
with sync_playwright() as p:
    browser=p.chromium.launch(executable_path=CHROME,headless=True,args=['--enable-webgl','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-accelerated-2d-canvas'])
    context=browser.new_context(device_scale_factor=1)
    if os.getenv('INK_VUE_BUILT') == '1':
        # 直接使用新装 tgz 的构建产物，避免开发服务器复用上一次预构建的依赖。
        dist = ROOT / 'test-results/package-verification/vue-consumer/dist'
        def serve_build(route):
            name = urlsplit(route.request.url).path.lstrip('/') or 'index.html'
            path = (dist / name).resolve()
            if path.is_relative_to(dist) and path.is_file():
                route.fulfill(path=path)
            else:
                route.fulfill(status=404)
        context.route(BASE + '/**', serve_build)
    def open_page(backend='webgl',width=1440,height=900,unsupported=False):
        page=context.new_page();page.set_viewport_size({'width':width,'height':height})
        errors=[];page.on('pageerror',lambda error:errors.append(str(error)))
        page.add_init_script(INIT+'\n'+TRACK)
        if unsupported:
            page.add_init_script("const get=HTMLCanvasElement.prototype.getContext;HTMLCanvasElement.prototype.getContext=function(type,...args){return type==='webgl2'?null:get.call(this,type,...args)}")
        page.goto(BASE+'/?test=1');page.wait_for_load_state('networkidle')
        page.wait_for_function('window.consumer?.instances.size===1',polling=50)
        page.evaluate('(renderer)=>consumer.update({renderer})',backend)
        page.evaluate('document.fonts.ready')
        return page,errors
    def stats(page):return page.evaluate("consumer.instances.get('main').stats")
    def update(page,**values):page.evaluate('(values)=>consumer.update(values)',values)
    def toggle(page,key,value):page.evaluate('([key,value])=>consumer.toggle(key,value)',[key,value])
    def native_click(page):
        box=page.locator('[data-testid=click]').bounding_box()
        page.mouse.click(box['x']+box['width']/2,box['y']+box['height']/2)

    # 真实组件生命周期：监听/RO/RAF/GPU 均在浏览器层计数。
    for backend in ['webgl','canvas']:
        page,errors=open_page(backend)
        assert stats(page)['renderer']==backend
        assert page.evaluate('__raf()')==1 and page.evaluate('__observers()')==1
        initial_listeners=page.evaluate('__listeners()')
        page.evaluate("window.original=consumer.instances.get('main');window.bodyBefore=document.body.getAttribute('style');window.htmlBefore=document.documentElement.getAttribute('style')")
        tick(page,12);gpu=page.evaluate('__gpu()')
        page.evaluate("async()=>{for(let i=0;i<40;i++){consumer.settings.text='鱼戏莲叶'+i;consumer.settings.theme=i%2?'dark':'light';consumer.settings.motif=i%2?'lotus-fish':'bamboo'}await consumer.update({text:'山有清风',motif:'auto',theme:'dark',autoInk:false})}")
        assert page.evaluate("original===consumer.instances.get('main')")
        assert stats(page)['phrase']=='山有清风' and stats(page)['motif']=='山'
        assert page.evaluate("document.querySelector('.ink-scene').dataset.theme")=='dark'
        update(page,motif='rain')
        page.wait_for_selector('[data-motif=rain] canvas',state='attached')
        assert page.evaluate("document.querySelector('[data-motif=rain] canvas').style.filter")=='invert(0.9) grayscale(1)'
        update(page,motif='auto')
        assert page.evaluate('__gpu()')==gpu and page.evaluate('__observers()')==1
        assert page.evaluate('__listeners()')==initial_listeners
        tick(page,12);assert '字在水中' in page.locator('[data-testid=status]').inner_text()
        native_click(page);assert '1' in page.locator('[data-testid=click]').inner_text()
        # active 和 KeepAlive 同时为真才运行；document.hidden 的恢复不能突破手动暂停。
        update(page,active=False);old=stats(page)['time'];tick(page,12)
        assert stats(page)['time']==old and page.evaluate('__raf()')==0
        toggle(page,'cached',False);toggle(page,'cached',True)
        assert page.evaluate('__raf()')==0
        update(page,active=True);tick(page,2);assert stats(page)['time']>old
        toggle(page,'cached',False);old=stats(page)['time'];tick(page,5)
        assert stats(page)['time']==old and page.evaluate('__raf()')==0
        page.evaluate("window.hidden=true;Object.defineProperty(document,'hidden',{configurable:true,get:()=>hidden});document.dispatchEvent(new Event('visibilitychange'));hidden=false;document.dispatchEvent(new Event('visibilitychange'));delete document.hidden")
        assert page.evaluate('__raf()')==0
        for _ in range(4):toggle(page,'cached',True);toggle(page,'cached',False)
        toggle(page,'cached',True);assert page.evaluate('__raf()')==1
        assert page.evaluate("original===consumer.instances.get('main')")
        # 初始选项改变只重建一次，原实例确实销毁。
        update(page,quality='low',interactive=True)
        assert page.evaluate("original.stats.destroyed && original!==consumer.instances.get('main')")
        assert page.evaluate('__raf()')==1 and page.evaluate('__observers()')==1
        native_click(page);assert '2' in page.locator('[data-testid=click]').inner_text()
        page.evaluate('consumer.clear()');assert stats(page)['phrase']=='' and stats(page)['motif']==''
        page.evaluate('consumer.drop(.2,.7)');tick(page,1)
        update(page,text='鱼戏莲叶',motif='lotus-fish');tick(page,12)
        assert stats(page)['lotus'] and stats(page)['motif']=='鱼'
        toggle(page,'local',True)
        page.wait_for_function("consumer.instances.get('main').stats.dimensions[0]===768",polling=50)
        assert stats(page)['dimensions']==[768,560]
        page.evaluate("document.querySelector('[data-testid=host]').style.cssText='width:500px;height:350px'")
        page.wait_for_function("consumer.instances.get('main').stats.dimensions[0]===500",polling=50)
        assert stats(page)['dimensions']==[500,350]
        update(page, motif='plum', text='')
        page.wait_for_selector('.ink-plum[data-ready=true]', state='attached')
        assert stats(page)['motif']=='梅' and not stats(page)['lotus']
        update(page, motif='auto', text='梅枝映雪', theme='dark')
        page.wait_for_selector('.ink-plum[data-ready=true]', state='attached')
        assert stats(page)['motif']=='梅' and page.locator('.ink-plum').count()==1
        # 同一引擎在骨架与笔墨间切换，独立观竹可与默认首页实例并存。
        page.evaluate("window.bambooEngine=consumer.instances.get('main')")
        update(page,motif='bamboo',bamboo={'mode':'axis','view':'study'})
        page.wait_for_selector('.ink-bamboo[data-mode=axis][data-ready=true]',state='attached')
        assert not page.locator('.ink-plum').count()
        update(page,bamboo={'mode':'ink','view':'close','breeze':False})
        page.wait_for_selector('.ink-bamboo[data-view=close][data-ready=true]',state='attached')
        assert page.evaluate("bambooEngine===consumer.instances.get('main') && __raf()===1")
        # 第二实例来自同一个安装包；销毁主实例后仍保持自身时钟及场景。
        toggle(page,'secondary',True);tick(page,2)
        assert page.evaluate('__raf()')==2 and page.evaluate('__observers()')==2
        page.wait_for_selector('.ink-bamboo[data-view=home]',state='attached')
        assert page.locator('.ink-bamboo[data-view=home]').count()==1
        assert page.locator('.ink-bamboo[data-view=close]').count()==1
        secondary_before=page.evaluate("consumer.instances.get('secondary').stats")
        assert secondary_before['motif']=='竹' and secondary_before['renderer']=='canvas'
        toggle(page,'mounted',False);tick(page,2)
        assert page.evaluate("consumer.instances.get('secondary').stats.time")>secondary_before['time']
        assert page.evaluate('__raf()')==1 and page.evaluate('__observers()')==1
        toggle(page,'secondary',False)
        assert page.evaluate('__raf()')==page.evaluate('__observers()')==page.evaluate('__gpu()')==page.evaluate('__listeners()')==0
        for _ in range(8):
            toggle(page,'mounted',True);tick(page,1);toggle(page,'mounted',False)
        assert page.locator('canvas').count()==0
        assert page.evaluate('__raf()')==page.evaluate('__observers()')==page.evaluate('__gpu()')==page.evaluate('__listeners()')==0
        assert page.evaluate("document.body.getAttribute('style')===bodyBefore && document.documentElement.getAttribute('style')===htmlBefore")
        assert not errors,errors
        results['functional'].append({'backend':backend,'passed':True,'gpuAtSteadyState':gpu,'remainingRAF':0,'remainingGPU':0,'remainingObservers':0,'remainingSignalListeners':0,'checks':['props batch reuses instance','text/motif/theme/autoInk','status forwarding','overlay clicks (interactive off/on)','active','KeepAlive','visibility','controlled rebuild','expose clear/drop','container resize','bamboo modes','multi-instance isolation','8 repeated mounts','no global styles','no browser errors']})
        print('Vue lifecycle',backend,'passed',flush=True);page.close()

    # 禁用 WebGL 时 auto 降级；强制 webgl 则 error，之后可恢复。
    page,errors=open_page('auto',unsupported=True)
    assert stats(page)['renderer']=='canvas'
    update(page,renderer='webgl')
    assert page.locator('[role=alert]').count()==1 and 'WebGL2 unavailable' in page.locator('[role=alert]').inner_text()
    assert page.locator('canvas').count()==0 and page.evaluate('__raf()')==page.evaluate('__observers()')==page.evaluate('__listeners()')==0
    update(page,renderer='canvas');assert stats(page)['renderer']=='canvas' and page.evaluate('__raf()')==1
    toggle(page,'mounted',False);assert page.evaluate('__raf()')==0
    assert not errors,errors
    results['unsupportedWebGL']={'auto':'canvas fallback','forced':'error emitted; no leaked resources','recovery':'passed'}
    page.close()

    cases=[('idle',{'motif':'none','text':''}),('lotus-fish',{'motif':'lotus-fish','text':''}),('mountain',{'motif':'auto','text':'山有清风'}),('bamboo',{'motif':'auto','text':'疏竹曳影'}),('glyph',{'motif':'none','text':'心有所念'}),('dark',{'motif':'lotus-fish','text':'鱼戏莲叶','theme':'dark'})]
    cases.append(('plum', {'motif':'plum','text':'梅枝映雪'}))
    if os.getenv('INK_PLUM_ONLY') == '1':
        cases = [(name, values) for name, values in cases if name == 'plum']
    elif os.getenv('INK_BAMBOO_ONLY') == '1':
        cases = [(name, values) for name, values in cases if name == 'bamboo']
    for backend in ['webgl','canvas']:
        for width,height in [(1440,900),(768,560),(400,800)]:
            for name,values in cases:
                page,errors=open_page(backend,width,height)
                # 只改变消费方的控件可见性，未调用任何源码绘制模块。
                page.evaluate("document.documentElement.dataset.capture='true'")
                update(page,theme='light',**values) if 'theme' not in values else update(page,**values)
                tick(page,12)
                assert stats(page)['dimensions']==[width,height] and stats(page)['renderer']==backend
                if name=='lotus-fish':assert stats(page)['phrase']=='' and stats(page)['lotus']
                if name=='plum':
                    page.wait_for_selector('.ink-plum[data-ready=true]', state='attached')
                    assert stats(page)['motif']=='梅'
                assert not errors,errors
                assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
                file=f'stage-b-{backend}-{width}-{name}.png'
                page.screenshot(path=str(OUT/file),timeout=120000)
                results['visual'].append({'backend':backend,'size':[width,height],'case':name,'file':file})
                page.close()
            print('Vue visuals',backend,width,'passed',flush=True)
    browser.close()
(OUT/'stage-b-vue.json').write_text(json.dumps(results,ensure_ascii=False,indent=2),encoding='utf-8')
print('Vue package browser verification passed:',OUT/'stage-b-vue.json')
