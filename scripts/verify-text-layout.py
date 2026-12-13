"""文字布局与固定意象回归；先启动 pnpm dev --port 5198。"""
import argparse
import json
from pathlib import Path
from playwright.sync_api import sync_playwright
from browser_helpers import INIT

parser = argparse.ArgumentParser()
parser.add_argument('--url', default='http://127.0.0.1:5198')
args = parser.parse_args()
results = []
with sync_playwright() as p:
    browser = p.chromium.launch(headless=True, args=['--enable-unsafe-swiftshader'])
    for backend in ['canvas', 'webgl']:
        page = browser.new_page()
        page.add_init_script(INIT)
        page.goto(args.url + '/scripts/harness.html')
        page.wait_for_function('window.ready')
        result = page.evaluate('''async backend => {
          const host = document.createElement('div');
          host.style.cssText = 'width:1368px;height:900px'; document.body.append(host);
          const e = new Engine({container:host,renderer:backend,quality:'medium',textLayout:'top'});
          e.setMotif('lotus-fish'); __tick(20);
          let opacity=0, r=e.renderer;
          if(backend==='webgl') {
            const use=r.use.bind(r); r.use=(p,target,u)=>{if(u.uMotifOpacity!==undefined)opacity=u.uMotifOpacity;return use(p,target,u)};
          } else {
            const draw=r.ctx.drawImage.bind(r.ctx);
            r.ctx.drawImage=(...a)=>{if(a[0]===e.env.ctxMotif)opacity=r.ctx.globalAlpha;return draw(...a)};
          }
          __tick(); const beforeOpacity=opacity;
          e.pause();const pond=e.env.pondScene,art=pond.flowerArt,start=e.env.state.motifCreateTime;
          let resets=0;const original=pond.setPhrase.bind(pond);
          pond.setPhrase=text=>{resets++;original(text)};pond.rings.push({marker:true});
          for(const text of ['邓','邓紫','邓紫棋','荷叶听雨',''])e.setText(text);
          if(resets || !pond.rings.some(r=>r.marker) || art!==pond.flowerArt || start!==e.env.state.motifCreateTime)throw Error('fixed motif reset');
          e.resume();__tick();if(opacity!==beforeOpacity)throw Error('motif opacity restarted');e.pause();
          e.setMotif('auto');e.setText('竹影');if(e.stats.motif!=='竹')throw Error('auto bamboo');
          e.setText('荷叶');if(!e.stats.lotus)throw Error('auto lotus');
          e.clear();if(e.stats.lotus)throw Error('clear');e.setMotif('lotus-fish');
          const layouts=[];
          for(const [w,h] of [[1368,900],[696,560],[390,785],[390,501]]) {
            host.style.width=w+'px';host.style.height=h+'px';e.resize();
            for(const text of ['邓紫棋','这是一个用于验证长文字不会遮挡首页问候语和搜索框的测试']) {
              e.setText(text);const rect={...e.env.glyphRect};
              if(w<=850 && rect.y+rect.h>h*.24)throw Error('horizontal text outside top band');
              layouts.push({w,h,text,rect});
            }
          }
          e.configure({textLayout:'original'});const old=e.env.glyphRect.y;
          e.configure({textLayout:'top'});if(e.env.glyphRect.y>=old)throw Error('layout configure');
          const english=[];
          const chinese=[];
          for(const width of [390,696]){
            host.style.width=width+'px';host.style.height='785px';e.resize();
            const ctx=e.env.glyphCtx,draw=ctx.fillText.bind(ctx),ys=new Set();
            ctx.fillText=(text,x,y,...args)=>{ys.add(y);return draw(text,x,y,...args)};
            e.setText('这是一个用于验证长文字不会遮挡首页问候语和搜索框的测试');
            chinese.push({width,rows:ys.size,font:ctx.font});ctx.fillText=draw;
          }
          if(chinese[1].rows>=chinese[0].rows)throw Error('Chinese wrapping did not use width');
          for(const width of [1368,390]){
            host.style.width=width+'px';e.resize();
            const ctx=e.env.glyphCtx,draw=ctx.fillText.bind(ctx),lines=[];
            ctx.fillText=(text,...args)=>{lines.push(text);return draw(text,...args)};
            e.setText('Stories');
            if(e.env.glyphDirection!==0 || lines.join('|')!=='Stories')throw Error('English word split');
            lines.length=0;e.setText('Stories from the other side');
            if(!lines.some(line=>line.includes('Stories')))throw Error('English wrap split word');
            english.push({width,lines:[...lines]});ctx.fillText=draw;
          }
          // 快进跨过旧的 28–50 秒衰减区间，同时读取合成层、独立画布和荷叶实际绘制浓度。
          const background = {};
          const drawPond=pond.g.drawImage.bind(pond.g);
          let leafAlpha=0;
          pond.g.drawImage=(image,...args)=>{
            if(image===(pond.lotusFish?.leaf.canvas ?? pond.leafArt[0]))leafAlpha=pond.g.globalAlpha;
            return drawPond(image,...args);
          };
          e.resume();
          for(const name of ['mountain','bamboo','plum','horse','fish','shrimp','lotus','lotus-rain','lotus-fish']){
            e.setMotif(name);
            const layer=host.querySelector('.ink-bamboo,.ink-plum,.ink-horse,.ink-lotus-rain');
            if(layer){
              for(let i=0;i<1500 && layer.dataset.ready!=='true';i++)
                await new Promise(resolve=>setTimeout(resolve,20));
              if(layer.dataset.ready!=='true')throw Error(name+' not ready');
            }
            const art=name==='horse' ? layer : layer?.querySelector('canvas') ?? layer;
            const values=[];
            let last=0;
            leafAlpha=0;
            for(const seconds of [4,39,60,3600]){
              opacity=0;
              if(!pond.settled)leafAlpha=0;
              __tick(1,(seconds-last)*1000);last=seconds;
              if(name==='lotus-fish' && !pond.settled)throw Error('idle lotus repainted');
              const sample=[];
              if(art)sample.push(+getComputedStyle(art).opacity);
              if(['mountain','fish','shrimp','lotus-fish'].includes(name))sample.push(opacity);
              if(['lotus','lotus-fish'].includes(name))sample.push(leafAlpha);
              if(!sample.length || sample.some((v,i)=>v<.89 || (values.length && v!==values[0][i])))
                throw Error(name+' faded at '+seconds+'s: '+sample);
              if(seconds>=60 && e.env.state.opacity>=1)throw Error('glyph fading disabled');
              values.push(sample);
            }
            background[name]=values;
          }
          // 同一时间切换主题，验证字形只在暗色莲池保留较高的静置浓度。
          const lightArt=pond.lotusFish;
          e.setTheme('dark');
          const darkArt=pond.lotusFish;
          e.setText('鱼戏莲叶');
          __tick(1,4200);
          if(!darkArt || darkArt===lightArt || e.env.state.opacity!==1)throw Error('night pond reveal');
          __tick(1,51000);
          const resting=e.env.state.opacity;
          if(resting<.7 || resting>=1)throw Error('night pond lettering');
          for(let i=0;i<2;i++){
            e.setTheme('light');__tick();
            if(pond.lotusFish!==lightArt || e.env.state.opacity!==.38)throw Error('day pond restore');
            e.setTheme('dark');__tick();
            if(pond.lotusFish!==darkArt || e.env.state.opacity!==resting)throw Error('night pond restore');
          }
          e.setMotif('fish');__tick(1,55000);
          if(e.env.state.opacity!==.38)throw Error('night pond opacity leaked to fish');
          e.destroy();host.remove();
          if(__gpu()||__raf())throw Error('resources leaked');
          return {backend,fixedTextResets:0,motifOpacityPreserved:true,background,layouts,english,chinese,gpu:__gpu(),raf:__raf()};
        }''', backend)
        results.append(result)
        page.close()
    browser.close()
out = Path(__file__).resolve().parents[1] / 'notes/verification/text-layout-0.2.1.json'
out.write_text(json.dumps(results, ensure_ascii=False, indent=2), encoding='utf-8')
print('Text layout, fixed motif, opacity and cleanup passed for Canvas + WebGL')
