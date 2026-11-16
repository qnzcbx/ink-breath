import type { InkRuntime } from "../types";
// 从 ink-breath-v4.4.html 忠实提取；实例依赖由 env 注入。
import { clamp, lerp, smooth } from "../math";
export function createCalligraphy(env: InkRuntime) {
function glyphFont(size: number){return `${Math.round(size)}px "Zhi Mang Xing","STXingkai","KaiTi","Kaiti SC","AR PL KaitiM GB",cursive`}
function createGlyph(phrase: string){
  const c=env.glyphCtx;c.clearRect(0,0,env.W,env.H);env.glyphRect=null;env.dirtyGlyph=true;
  const content=[...phrase].filter((s: string)=>s.trim());if(!content.length)return;
  const hasLatin = /[a-z]/i.test(phrase);
  const isVertical=env.state.vertical&&env.W>850&&!hasLatin;env.glyphDirection=isVertical?1:0;
  const top = env.state.textLayout === 'top';
  c.textBaseline='middle';c.textAlign='center';c.fillStyle='white';
  if(isVertical){
    const maxRows=env.H<720?5:7;
    const groups=[];for(let i=0;i<Math.min(24,content.length);i+=maxRows)groups.push(content.slice(i,i+maxRows));
    const fs=top
      ? Math.min(74, env.H * .34 / (Math.min(maxRows,content.length) * 1.2))
      : clamp(Math.min(98,env.H/(Math.min(maxRows,content.length)+2.0)*.95),48,98);
    const step=fs*1.20;
    const centerY = top ? env.H * .22 : env.H*(/[荷莲池塘雨]/.test(phrase)?.42:.58);
    const firstX= env.W>1370?env.W*.79:env.W*.855,cols=groups.length;
    const left=firstX-(cols-1)*step*1.17;
    groups.forEach((group: string[],k: number)=>{let x=firstX-k*step*1.17;let height=group.length*step;let start=centerY-height*.5;
      c.font=glyphFont(fs);
      group.forEach((ch: string,i: number)=>{
        let y=start+(i+.5)*step;
        c.save();c.translate(x,y);c.rotate((Math.sin(i*3.7+k)*.014));c.fillText(ch,0,0);c.restore();
      });
    });
    env.glyphRect={x:left-fs*.7,y:centerY-Math.min(maxRows,content.length)*step*.5-fs*.4,w:(cols-1)*step*1.17+fs*1.5,h:Math.min(maxRows,content.length)*step+fs*.8};
  }else if(hasLatin){
    // 保留英文单词和字距，不把 Stories 拆成字母竖排或按字符截行。
    const text = [...phrase.trim()].slice(0, 28).join('');
    const tokens = text.match(/[a-z0-9]+(?:['’-][a-z0-9]+)*|[^a-z0-9]/gi) ?? [];
    const maxWidth = env.W * .78;
    const maxHeight = top ? env.H * .16 : env.H * .28;
    let size = Math.min(env.W * .092, 74);
    let lines: string[] = [];
    for(let attempt = 0; attempt < 5; attempt++){
      c.font = glyphFont(size);
      const longest = Math.max(1, ...tokens.map(token => c.measureText(token).width));
      if(longest > maxWidth){ size *= maxWidth / longest; c.font = glyphFont(size); }
      lines = [];
      let line = '';
      for(const token of tokens){
        if(line && c.measureText(line + token).width > maxWidth){
          lines.push(line.trim()); line = token.trimStart();
        }else line += token;
      }
      if(line.trim()) lines.push(line.trim());
      if(lines.length * size * 1.3 <= maxHeight) break;
      size *= maxHeight / (lines.length * size * 1.3);
    }
    c.font = glyphFont(size);
    const centerY = env.H * (top ? .14 : .76);
    const step = size * 1.3;
    lines.forEach((line, index) => c.fillText(line, env.W / 2, centerY + (index - (lines.length - 1) / 2) * step));
    const width = Math.max(...lines.map(line => c.measureText(line).width));
    env.glyphRect = {x:env.W/2-width/2,y:centerY-lines.length*step/2,w:width,h:lines.length*step};
  }else if(top){
    // 先用足顶部横向空间，再在限高内选择尽可能大的字号。
    const chars = content.slice(0, 28);
    const maxWidth = env.W * .78;
    const maxHeight = env.H * .16;
    function layout(size: number){
      c.font = glyphFont(size);
      const cell = Math.max(size, ...chars.map(ch => c.measureText(ch).width)) * 1.15;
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
    const centerY = env.H * .14, lineHeight = size * 1.31;
    rows.forEach((row, index) => {
      const startX = env.W / 2 - row.length * cell / 2;
      row.forEach((ch, column) => c.fillText(ch, startX + (column + .5) * cell, centerY + (index - (rows.length - 1) / 2) * lineHeight));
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
    c.font=glyphFont(fs);
    rows.forEach((row: string[],k: number)=>{const width=row.length*step;const x0=env.W/2-width/2;row.forEach((ch: string,i: number)=>c.fillText(ch,x0+(i+.5)*step,baseY+(k-(rows.length-1)/2)*step*1.14))});
    env.glyphRect={x:env.W/2-maxLen*step*.55,y:baseY-rows.length*step*.65,w:maxLen*step*1.1,h:rows.length*step*1.3};
  }
}

return { createGlyph };
}
