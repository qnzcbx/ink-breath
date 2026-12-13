import type { InkFonts, InkRuntime } from "../types";
import { stacked, titleBand } from '../sceneLayout';
// 实例依赖由 env 注入。
import { clamp, lerp, smooth } from "../math";
const chineseFallback = ['Ma Shan Zheng', 'STXingkai', 'KaiTi', 'Kaiti SC', 'AR PL KaitiM GB'];
const latinFallback = ['Allura'];
const generic = new Set(['serif', 'sans-serif', 'cursive', 'monospace', 'system-ui']);

function fontStack(fallback: readonly string[], families: readonly string[] = []) {
  const names = new Set([...families.map(name => name.trim()).filter(Boolean), ...fallback, 'cursive']);
  return [...names].map(name => generic.has(name) ? name : JSON.stringify(name)).join(',');
}

export function createCalligraphy(env: InkRuntime, fonts?: InkFonts) {
let chinese = fontStack(chineseFallback, fonts?.chinese);
let latin = fontStack(latinFallback, fonts?.latin);
const c = env.glyphCtx;
function setFonts(next?: InkFonts) {
  chinese = fontStack(chineseFallback, next?.chinese);
  latin = fontStack(latinFallback, next?.latin);
}
function runs(text: string) {
  if (chinese === latin) return [{ text, stack: chinese }];
  // 保留连续的西文笔画和字距，仅在切换文字系统时拆分绘制。
  return (text.match(/[\p{Script=Latin}\x20-\x7e’]+|[^\p{Script=Latin}\x20-\x7e’]+/gu) ?? [])
    .map(value => ({ text: value, stack: /^[\p{Script=Latin}\x20-\x7e’]/u.test(value) ? latin : chinese }));
}
function glyphFont(size: number, stack: string) { return `${Math.round(size)}px ${stack}`; }
function measure(text: string, size: number) {
  return runs(text).reduce((width, run) => {
    c.font = glyphFont(size, run.stack);
    return width + c.measureText(run.text).width;
  }, 0);
}
function paint(text: string, x: number, y: number, size: number) {
  const parts = runs(text);
  if (parts.length === 1) {
    c.font = glyphFont(size, parts[0].stack);
    c.fillText(text, x, y);
    return;
  }
  const spans = parts.map(run => {
    const font = glyphFont(size, run.stack);
    c.font = font;
    return { ...run, font, width: c.measureText(run.text).width };
  });
  let left = x - spans.reduce((width, span) => width + span.width, 0) / 2;
  for (const span of spans) {
    c.font = span.font;
    c.fillText(span.text, left + span.width / 2, y);
    left += span.width;
  }
}
function loadFonts(text: string) {
  const samples = new Map<string, string>();
  for (const run of runs(text)) samples.set(run.stack, (samples.get(run.stack) ?? '') + run.text);
  return Promise.allSettled([...samples].map(([stack, sample]) =>
    document.fonts.load(glyphFont(56, stack), sample)));
}
function createGlyph(phrase: string){
  c.clearRect(0,0,env.W,env.H);env.glyphRect=null;env.dirtyGlyph=true;
  const content=[...phrase].filter((s: string)=>s.trim());if(!content.length)return;
  const hasLatin = /\p{Script=Latin}/u.test(phrase);
  const compact = !!env.state.motifKind && (stacked(env.W, env.H) || (env.state.motifKind === '舟' && env.W <= 1024));
  const band = compact && env.state.textLayout !== 'top' ? titleBand(env.W, env.H) : undefined;
  const isVertical=env.state.vertical&&env.W>850&&!compact&&!hasLatin;env.glyphDirection=isVertical?1:0;
  const pond = !!(env.pondScene?.lotusRain || env.pondScene?.lotusFish);
  const horse = ['马', '舟'].includes(env.state.motifKind);
  const mountain = env.state.motifKind === '山';
  const top = env.state.textLayout === 'top' || compact || ((pond || horse || mountain) && !isVertical);
  c.textBaseline='middle';c.textAlign='center';c.fillStyle='white';
  if(isVertical){
    const maxRows=env.H<720?5:7;
    const groups=[];for(let i=0;i<Math.min(24,content.length);i+=maxRows)groups.push(content.slice(i,i+maxRows));
    const fs=pond || horse || mountain
      ? Math.min(top?74:96, env.W*.055/(1+(groups.length-1)*1.4), env.H*(top?.34:.45)/(Math.min(maxRows,content.length)*1.2))
      : top
      ? Math.min(74, env.H * .34 / (Math.min(maxRows,content.length) * 1.2))
      : clamp(Math.min(98,env.H/(Math.min(maxRows,content.length)+2.0)*.95),48,98);
    const step=fs*1.20;
    const centerY = top ? env.H * .22 : mountain ? env.H*.52 : horse ? env.H*.45 : pond ? env.H*.3 : env.H*(/[荷莲池塘雨]/.test(phrase)?.42:.58);
    const firstX= mountain ? env.W*.84 : horse ? env.W*.834 : pond || env.W>1370 ? env.W*.79:env.W*.855,cols=groups.length;
    const left=firstX-(cols-1)*step*1.17;
    groups.forEach((group: string[],k: number)=>{let x=firstX-k*step*1.17;let height=group.length*step;let start=centerY-height*.5;
      group.forEach((ch: string,i: number)=>{
        let y=start+(i+.5)*step;
        c.save();c.translate(x,y);c.rotate((Math.sin(i*3.7+k)*.014));paint(ch,0,0,fs);c.restore();
      });
    });
    env.glyphRect={x:left-fs*.7,y:centerY-Math.min(maxRows,content.length)*step*.5-fs*.4,w:(cols-1)*step*1.17+fs*1.5,h:Math.min(maxRows,content.length)*step+fs*.8};
  }else if(hasLatin){
    // 保留英文单词和字距，不把 Stories 拆成字母竖排或按字符截行。
    const text = [...phrase.trim()].slice(0, 28).join('');
    const tokens = text.match(/[\p{Script=Latin}0-9]+(?:['’-][\p{Script=Latin}0-9]+)*|[^\p{Script=Latin}0-9]/gu) ?? [];
    const maxWidth = env.W * .78;
    const maxHeight = band?.height ?? (top ? env.H * .16 : env.H * .28);
    let size = Math.min(env.W * .092, 74);
    let lines: string[] = [];
    for(let attempt = 0; attempt < 5; attempt++){
      const longest = Math.max(1, ...tokens.map(token => measure(token, size)));
      if(longest > maxWidth) size *= maxWidth / longest;
      lines = [];
      let line = '';
      for(const token of tokens){
        if(line && measure(line + token, size) > maxWidth){
          lines.push(line.trim()); line = token.trimStart();
        }else line += token;
      }
      if(line.trim()) lines.push(line.trim());
      if(lines.length * size * 1.3 <= maxHeight) break;
      size *= maxHeight / (lines.length * size * 1.3);
    }
    const centerY = band?.center ?? env.H * (top ? .14 : .76);
    const step = size * 1.3;
    lines.forEach((line, index) => paint(line, env.W / 2, centerY + (index - (lines.length - 1) / 2) * step, size));
    const width = Math.max(...lines.map(line => measure(line, size)));
    env.glyphRect = {x:env.W/2-width/2,y:centerY-lines.length*step/2,w:width,h:lines.length*step};
  }else if(top){
    // 先用足顶部横向空间，再在限高内选择尽可能大的字号。
    const chars = content.slice(0, 28);
    const maxWidth = env.W * .78;
    const maxHeight = band?.height ?? env.H * .16;
    function layout(size: number){
      const cell = Math.max(size, ...chars.map(ch => measure(ch, size))) * (band?.spacing ?? 1.15);
      const columns = Math.max(1, Math.floor(maxWidth / cell));
      return {cell, columns, count:Math.ceil(chars.length / columns)};
    }
    let low = 1, high = Math.min(env.W * .092, 74);
    for(let attempt = 0; attempt < 14; attempt++){
      const size = (low + high) / 2;
      if(layout(size).count * size * 1.31 <= maxHeight) low = size;
      else high = size;
    }
    const size = low, {cell, columns} = layout(size);
    const rows: string[][] = [];
    for(let i = 0; i < chars.length; i += columns) rows.push(chars.slice(i, i + columns));
    const centerY = band?.center ?? env.H * .14, lineHeight = size * 1.31;
    rows.forEach((row, index) => {
      const startX = env.W / 2 - row.length * cell / 2;
      row.forEach((ch, column) => paint(ch, startX + (column + .5) * cell, centerY + (index - (rows.length - 1) / 2) * lineHeight, size));
    });
    const width = Math.max(...rows.map(row => row.length)) * cell;
    env.glyphRect = {x:env.W/2-width/2,y:centerY-rows.length*lineHeight/2,w:width,h:rows.length*lineHeight};
  }else{
    const maxColumns=env.W<700?6:10,rows=[];for(let i=0;i<Math.min(28,content.length);i+=maxColumns)rows.push(content.slice(i,i+maxColumns));
    const maxLen=Math.max(...rows.map((r: string[])=>r.length));
    const fs=top
      ? Math.min(env.W*.092, 74, (env.W*.74)/Math.max(1,maxLen), env.H*.16/(rows.length*1.31))
      : clamp(Math.min(env.W*.092,94, (env.W*.74)/Math.max(1,maxLen)),30,95);
    const step=fs*1.15;
    const baseY= top ? env.H*.14 : env.W<740&&/[荷莲池塘雨]/.test(phrase)?env.H*.625:(env.H<720?env.H*.77:env.H*.76);
    rows.forEach((row: string[],k: number)=>{const width=row.length*step;const x0=env.W/2-width/2;row.forEach((ch: string,i: number)=>paint(ch,x0+(i+.5)*step,baseY+(k-(rows.length-1)/2)*step*1.14,fs))});
    env.glyphRect={x:env.W/2-maxLen*step*.55,y:baseY-rows.length*step*.65,w:maxLen*step*1.1,h:rows.length*step*1.3};
  }
}

return { createGlyph, setFonts, loadFonts };
}
