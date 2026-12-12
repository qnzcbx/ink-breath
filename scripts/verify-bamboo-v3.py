"""在浏览器中核对 V3 的离线依赖、结构变更、显示模式与高 DPI。"""
from pathlib import Path
from tempfile import TemporaryDirectory
import json
import os
import shutil

from playwright.sync_api import sync_playwright

root = Path(__file__).resolve().parents[1]
prototype = root / "tasks/assets/ink-bamboo-v3.html"
out = root / "screenshots/task06"
out.mkdir(parents=True, exist_ok=True)
errors, network = [], []
results = {}


def open_page(browser, path, width, height, dpr=1):
    page = browser.new_page(viewport={"width": width, "height": height}, device_scale_factor=dpr)
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.on("request", lambda r: network.append(r.url) if not r.url.startswith("file:") else None)
    page.route("http*/**", lambda route: route.abort())
    page.goto(path.as_uri())
    return page


def choose(page, view, mode):
    for key, value in (("view", view), ("mode", mode)):
        button = page.locator(f"button[data-{key}='{value}']")
        if button.get_attribute("aria-pressed") != "true":
            button.click()
        assert button.get_attribute("aria-pressed") == "true"


def capture(page, name):
    page.screenshot(path=out / (name + ".png"))
    assert not errors, errors


with TemporaryDirectory() as temp, sync_playwright() as p:
    chrome = os.getenv("CHROMIUM_PATH")
    browser = p.chromium.launch(executable_path=chrome, args=["--disable-accelerated-2d-canvas"])
    isolated = Path(shutil.copy(prototype, temp))
    page = open_page(browser, isolated, 1440, 900)
    capture(page, "home-ink")
    for mode in ("axis", "shape", "ink"):
        choose(page, "study", mode)
        capture(page, "study-" + mode)
    assert page.evaluate("document.images[0].getAttribute('src')===null")
    results["model"] = page.evaluate("""() => {
        const lines=resolve(scene);
        const parents=new Map(lines.map(s=>[s.id,s]));
        for(const plant of scene.culms)for(const n of plant.nodes){
            const a=unpack(n.center);
            parents.set(n.id,{a,c:a,b:a});
        }
        function check(id, parent, t){
            const s=parents.get(id), p=at(parents.get(parent),t);
            if(Math.hypot(s.a[0]-p[0],s.a[1]-p[1])>1e-6) throw Error(id);
        }
        for(const b of scene.branches)check(b.id,b.parent,b.t);
        for(const g of scene.groups)for(const l of g.leaves)check(l.id,g.parent,clamp(g.t+l.offset));
        if(new Set(lines.map(s=>s.id)).size!==lines.length)throw Error('重复笔画 ID');
        return {culms:scene.culms.length,branches:scene.branches.length,groups:scene.groups.length,
                leaves:lines.filter(s=>s.kind==='leaf').length,strokes:lines.length};
    }""")
    results["changedPixels"] = page.evaluate("""() => {
        const pixels=()=>new Uint32Array(canvas.getContext('2d')
            .getImageData(0,0,canvas.width,canvas.height).data.buffer);
        const original=pixels(), changes={};
        function diff(){
            const updated=pixels();let count=0;
            for(let i=0;i<original.length;i++)if(original[i]!==updated[i])count++;
            return count;
        }
        function test(name,point){
            const x=point.x;
            point.x+=25/W;render();changes[name]=diff();
            point.x=x;render();
            if(diff()!==0)throw Error('还原后渲染不一致 '+name);
        }
        test('leaf',scene.groups.find(g=>g.id==='great').leaves[0].control);
        test('node',scene.culms.find(c=>c.id==='high').nodes[3].center);
        test('branch',scene.branches.find(b=>b.id==='sweep').control);
        return changes;
    }""")
    assert all(50 < n < 60000 for n in results["changedPixels"].values()), results
    page.locator(".theme").click()
    capture(page, "study-dark")
    choose(page, "home", "ink")
    capture(page, "home-dark")
    page.close()

    page = open_page(browser, isolated, 1280, 800, 2)
    choose(page, "close", "ink")
    results["closeBackingSize"] = page.evaluate("[canvas.width,canvas.height]")
    assert results["closeBackingSize"] == [2560, 1600]
    capture(page, "close-ink")
    page.close()

    page = open_page(browser, prototype, 1440, 900)
    choose(page, "compare", "ink")
    page.locator("#source img").evaluate("img=>img.decode()")
    capture(page, "compare-ink")
    choose(page, "compare", "axis")
    capture(page, "compare-axis")
    page.close()

    page = open_page(browser, prototype, 390, 844, 2)
    capture(page, "mobile-home")
    choose(page, "study", "ink")
    page.locator(".theme").click()
    capture(page, "mobile-dark")
    page.locator(".theme").click()
    choose(page, "compare", "ink")
    page.locator("#source img").evaluate("img=>img.decode()")
    capture(page, "mobile-compare")
    browser.close()
    assert not network and not errors, (network, errors)
    results.update(pageErrors=errors, remoteRequests=network, isolatedHTML=True)
    print(results)
    (out / "checks.json").write_text(json.dumps(results, indent=2), encoding="utf-8")
