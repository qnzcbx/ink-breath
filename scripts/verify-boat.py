"""Run against the Vite dev server on port 5194."""
from pathlib import Path
from playwright.sync_api import sync_playwright
from browser_helpers import INIT

out = Path("test-results/boat")
out.mkdir(parents=True, exist_ok=True)
url = "http://127.0.0.1:5194"
errors = []
with sync_playwright() as p:
    browser = p.chromium.launch(args=["--disable-accelerated-2d-canvas", "--enable-unsafe-swiftshader"])
    page = browser.new_page(has_touch=True, viewport=dict(width=1440,height=900))
    page.on("pageerror", lambda e: errors.append(e.stack))
    page.add_init_script(INIT)
    page.goto(url+"/examples/vanilla/")
    page.evaluate("""() => {
      document.querySelector('[data-phrase="轻舟入梦"]').click();
      return document.fonts.ready;
    }""")
    for theme in ["light","dark"]:
        if theme=="dark":
            page.evaluate("document.querySelector('#themeBtn').click()")
        for w,h in [(1440,900),(1024,768),(768,1024),(390,844),(320,568)]:
            page.set_viewport_size(dict(width=w,height=h))
            page.wait_for_function("document.querySelector('[data-motif=boat] canvas')?.width===innerWidth",polling=60)
            page.evaluate("__tick(6,540)")
            page.screenshot(path=out/f"{theme}-{w}.png")
            assert not errors, errors
            print(theme,w,flush=True)
    page.goto(url+"/scripts/harness.html")
    page.evaluate("""async () => {
      window.make=()=>{let container=document.createElement('div');
        container.style.cssText='position:absolute;inset:0';document.body.append(container);
        return new Engine({container,renderer:'canvas',autoInk:false})};
      window.a=make();window.b=make();
      b.setMotif('boat');b.setText('月夜');b.setTheme('dark');
      for(let i=0;i<2;i++) for(const text of ['山','竹','梅','鱼','荷雨','鱼荷','虾','马','一叶扁舟','渔舟唱晚','轻舟过万重山','鱼荷船']){
        a.setText(text);
        if(/[舟船]/.test(text) && (a.stats.motif!=='舟'||a.stats.lotus||a.stats.rain))throw Error(text);
      }
      await Promise.all([a.verse.ready,b.verse.ready]);
      if(document.querySelectorAll('[data-motif=boat]').length!==2)throw Error('instances');
      b.clear();b.destroy();b.host.remove();__tick(1,2000);
      window.pixels=()=>document.querySelector('[data-motif=boat] canvas:last-child').toDataURL();
      window.old=pixels();
    }""")
    page.mouse.click(183,428)
    page.touchscreen.tap(145,461)
    assert page.evaluate("() => {__tick(3,120);return old!==pixels()}")
    page.evaluate("a.pause();old=pixels();__tick(2)")
    assert page.evaluate("old===pixels()")
    page.emulate_media(reduced_motion="reduce")
    page.evaluate("a.resume();__tick();old=pixels();__tick(3)")
    assert page.evaluate("old===pixels()")
    page.evaluate("a.destroy()")
    assert page.evaluate("!__raf()&&!__gpu()&&!document.querySelector('canvas')")
    page.evaluate("""async () => {
      const {InkScene}=await import('/src/vue/index.ts');
      const {createApp,h}=await import(performance.getEntriesByType('resource').find(r=>r.name.includes('/deps/vue.js')).name);
      window.app=createApp(()=>h(InkScene,{motif:'boat',text:'月夜',renderer:'canvas'}));
      const el=document.body.appendChild(document.createElement('div'));
      el.style.cssText='position:absolute;inset:0';app.mount(el);
    }""")
    page.wait_for_selector("[data-motif=boat]",state="attached",timeout=30000)
    page.evaluate("app.unmount()")
    assert not page.locator("[data-motif=boat]").count()
    page.set_viewport_size(dict(width=1440,height=900))
    page.goto(url+"/tasks/assets/ink-boat-v1.html")
    for theme in ["light","dark"]:
        if theme=="dark": page.evaluate("document.querySelector('#night').click()")
        page.evaluate("__tick(3,540)")
        page.screenshot(path=out/f"prototype-{theme}.png")
    browser.close()
    assert not errors,errors
    print("Boat checks passed")
