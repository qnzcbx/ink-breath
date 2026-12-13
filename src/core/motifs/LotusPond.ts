import type { InkRuntime } from "../types";
// 实例依赖由 env 注入。
import { clamp, lerp, smooth } from "../math";
import { pondLayout, type LotusFishArt } from "./PondComposition";
import { rippleInk } from "./waterInk";
import { leafPivot, lotusFishArt } from "./lotusFishArt.js";
import { LotusRainScene } from "./LotusRain";



export function createPond(env: InkRuntime) {
class InkPond {
  lotusRain?: LotusRainScene;
  lotusFish?: LotusFishArt;
  settled = false;
 declare canvas: any;
 declare g: any;
 declare active: boolean;
 declare hasLotus: boolean;
 declare hasRain: boolean;
 declare hasFish: boolean;
 declare time: number;
 declare last: number;
 declare leaves: { x: number; y: number; s: number; rot: number; seed: number; phase: number; kick: number; vel: number; kind: number; }[];
 declare leafArt: HTMLCanvasElement[];
 declare flowerArt: HTMLCanvasElement;
 declare rings: any[];
 declare drops: any[];
 declare falling: any[];
 declare nextDrop: number;
 declare nextFall: number;
  constructor(){
    this.canvas=env.pondCanvas;this.g=this.canvas.getContext('2d',{alpha:true})!;
    this.active=false;this.hasLotus=false;this.hasRain=false;this.hasFish=false;this.time=0;this.last=0;
    this.leaves=[{x:.748,y:.862,s:.78,rot:-.03,seed:228,phase:.5,kick:0,vel:0,kind:1},{x:.744,y:.714,s:.31,rot:.24,seed:1363,phase:2.6,kick:0,vel:0,kind:2},{x:.646,y:.936,s:.33,rot:-.22,seed:803,phase:1.9,kick:0,vel:0,kind:1}];
    this.leafArt=[this.buildLeaf(228,1),this.buildLeaf(1363,2),this.buildLeaf(803,1)];
    this.flowerArt=this.buildFlower();
    this.rings=[];this.drops=[];this.falling=[];this.nextDrop=0;this.nextFall=0;
    this.resize();
  }
  random(seed: number){let z=seed>>>0;return()=>{z=(Math.imul(z,1664525)+1013904223)>>>0;return z/4294967296}}
  // 一个“湿墨斑”有外缘晕染、中层沉墨和破锋纹理，不等同于填充一个均匀灰色的椭圆。
  buildLeaf(seed: number,kind: number=0){
    // 画的是三种真实姿态，不是把一张扇面拉伸成三种比例。
    // 荷叶的叶柄是盾状着生：叶脐近中央、叶缘连续，无深 V 形豁口。
    const a=document.createElement('canvas');a.width=780;a.height=520;
    const c=a.getContext('2d')!,rnd=this.random(seed);
    const col=(alpha: number)=>`rgba(20,30,27,${Math.max(0,Math.min(1,alpha)).toFixed(3)})`;
    function curve(start: [number, number]){const p=new Path2D();p.moveTo(...start);return p}
    function ellipseWash(x: number,y: number,rx: number,ry: number,alpha: number,angle: number=0){
      c.save();c.translate(x,y);c.rotate(angle);c.scale(1,ry/rx);
      const g=c.createRadialGradient(0,0,1,0,0,rx);
      g.addColorStop(0,col(alpha));g.addColorStop(.38,col(alpha*.87));g.addColorStop(.78,col(alpha*.34));g.addColorStop(1,col(0));
      c.fillStyle=g;c.beginPath();c.arc(0,0,rx,0,Math.PI*2);c.fill();c.restore();
    }
    function ribbon(points: number[],width: number,alpha: number){
      let p=new Path2D(); const [x0,y0,cx1,cy1,cx2,cy2,x1,y1]=points;
      p.moveTo(x0,y0-width*.5);p.bezierCurveTo(cx1,cy1-width*.7,cx2,cy2-width*.35,x1,y1-width*.2);
      p.lineTo(x1,y1+width*.2);p.bezierCurveTo(cx2,cy2+width*.6,cx1,cy1+width*.7,x0,y0+width*.5);p.closePath();
      c.fillStyle=col(alpha);c.fill(p);
    }
    let outline = new Path2D(),hub;
    if(kind===0){
      // 正叶：湿墨圆展，顶缘轻微起伏，中心下陷，不沿中线切开。
      outline.moveTo(100,248);
      outline.bezierCurveTo(116,214,141,200,179,194);
      outline.bezierCurveTo(191,162,218,156,250,161);
      outline.bezierCurveTo(279,144,305,145,332,147);
      outline.bezierCurveTo(360,130,391,138,415,153);
      outline.bezierCurveTo(449,133,482,150,506,169);
      outline.bezierCurveTo(547,168,575,191,586,211);
      outline.bezierCurveTo(621,220,629,249,613,272);
      outline.bezierCurveTo(591,301,555,306,520,314);
      outline.bezierCurveTo(485,338,437,334,407,332);
      outline.bezierCurveTo(367,346,346,344,314,332);
      outline.bezierCurveTo(278,345,251,328,220,320);
      outline.bezierCurveTo(175,318,128,291,100,248);outline.closePath();
      hub={x:347,y:288};
    }else if(kind===1){
      // 侧叶：一笔波浪形的上缘、前垂的薄叶肉、翻卷的边口。
      outline.moveTo(111,276);
      outline.bezierCurveTo(142,263,156,232,190,213);
      outline.bezierCurveTo(222,198,241,215,264,210);
      outline.bezierCurveTo(292,185,331,170,358,181);
      outline.bezierCurveTo(390,165,425,189,448,194);
      outline.bezierCurveTo(484,184,515,201,538,218);
      outline.bezierCurveTo(580,219,610,235,634,251);
      outline.bezierCurveTo(640,281,612,307,582,318);
      outline.bezierCurveTo(547,326,524,302,489,306);
      outline.bezierCurveTo(456,315,418,307,385,301);
      outline.bezierCurveTo(350,292,308,303,277,317);
      outline.bezierCurveTo(219,329,158,310,111,276);outline.closePath();
      hub={x:373,y:271};
    }else{
      // 背叶/卷叶：一侧尚卷，叶背淡，叶缘破墨较重。
      outline.moveTo(246,371);
      outline.bezierCurveTo(214,330,204,278,221,239);
      outline.bezierCurveTo(231,207,255,190,278,183);
      outline.bezierCurveTo(286,149,314,126,340,135);
      outline.bezierCurveTo(359,145,382,166,399,190);
      outline.bezierCurveTo(428,200,443,236,444,271);
      outline.bezierCurveTo(446,306,416,336,387,344);
      outline.bezierCurveTo(372,364,351,389,326,405);
      outline.bezierCurveTo(302,394,270,388,246,371);outline.closePath();
      hub={x:332,y:326};
    }
    // 最外一层湿润纸边：很浅，不允许替代精确的真实叶形。
    c.save();c.filter='blur(4.5px)';c.fillStyle=col(.085);c.fill(outline);c.restore();
    c.save();c.clip(outline);
    const wash=c.createLinearGradient(kind===0?165:180,kind===2?120:145,580,400);
    if(kind===0){wash.addColorStop(0,col(.47));wash.addColorStop(.34,col(.31));wash.addColorStop(.63,col(.21));wash.addColorStop(1,col(.13));}
    else if(kind===1){wash.addColorStop(0,col(.34));wash.addColorStop(.43,col(.27));wash.addColorStop(1,col(.12));}
    else{wash.addColorStop(0,col(.30));wash.addColorStop(.52,col(.22));wash.addColorStop(1,col(.13));}
    c.fillStyle=wash;c.fill(outline);
    // 横向浓墨块之间自然相接；没有从叶心一根根伸出的黑色扇骨。
    if(kind===0){
      ellipseWash(199,222,122,83,.60,-.26);ellipseWash(290,189,137,80,.38,-.19);
      ellipseWash(411,209,130,78,.28,.20);ellipseWash(531,245,96,75,.23,.27);
      ellipseWash(259,281,121,73,.29,.13);ellipseWash(435,284,123,68,.17,-.20);
      ribbon([128,216,199,155,273,169,323,189],44,.21);
      ribbon([387,177,450,165,519,214,588,231],41,.145);
      // 浓墨不是均匀渐变：一侧断续的阔笔让深浅重新拥有节奏。
      c.beginPath();c.moveTo(139,222);
      c.bezierCurveTo(163,190,183,190,217,188);
      c.bezierCurveTo(244,169,281,167,298,188);
      c.bezierCurveTo(272,200,251,208,226,231);
      c.bezierCurveTo(201,246,167,239,139,222);
      c.fillStyle=col(.19);c.fill();
      ellipseWash(343,328,115,35,.08,.01);
    }else if(kind===1){
      ellipseWash(188,266,113,62,.42,-.25);ellipseWash(287,220,105,65,.32,.22);
      ellipseWash(395,227,126,64,.21,-.10);ellipseWash(537,253,110,53,.31,.17);
      ribbon([147,264,227,200,306,216,379,213],27,.11);
      ribbon([382,206,473,191,527,231,599,249],38,.105);
      // 侧翻荷叶常在上缘有一道浅色背面压口，不是一条完整白色描边。
      c.beginPath();c.moveTo(178,221);c.bezierCurveTo(236,198,275,212,340,190);
      c.bezierCurveTo(417,174,482,213,536,227);
      c.strokeStyle='rgba(246,245,238,.13)';c.lineWidth=8;c.lineCap='round';c.stroke();
      c.beginPath();c.moveTo(169,230);c.bezierCurveTo(236,210,286,218,326,196);
      c.strokeStyle=col(.16);c.lineWidth=1.3;c.stroke();
    }else{
      ellipseWash(294,237,81,113,.38,-.31);ellipseWash(373,237,68,91,.24,.34);
      ellipseWash(354,326,80,61,.12,-.22);
      ribbon([251,344,241,272,291,181,337,167],23,.09);
      c.beginPath();c.moveTo(286,172);c.bezierCurveTo(317,217,321,287,333,348);
      c.strokeStyle='rgba(246,244,236,.17)';c.lineWidth=15;c.stroke();
    }
    // 湿墨沿边缘沉积，出现局部笔毫、皴擦与深浅，而不是平整剪纸。
    for(let i=0;i<20;i++){
      const theta=rnd()*Math.PI*2;
      const x=(kind===2?334:360)+Math.cos(theta)*(kind===2?83:215)*(.6+rnd()*.36),
            y=(kind===2?275:252)+Math.sin(theta)*(kind===2?115:98)*(.65+rnd()*.36);
      ellipseWash(x,y,15+rnd()*26,10+rnd()*18,.025+rnd()*.078,theta);
    }
    // 叶脉只作为极轻的线索，顺着立体叶面而不是机械放射线。
    if(kind===0){
      const ends=[[189,205],[245,164],[341,146],[441,173],[544,219],[536,287],[433,315],[263,307]];
      ends.forEach(([x,y]: number[],i: number)=>{
        if(i===3||i===6)return;
        c.beginPath();c.moveTo(hub.x,hub.y);c.quadraticCurveTo((x+hub.x)*.5+(i%2?11:-9),(y+hub.y)*.5+8,x,y);
        c.strokeStyle=`rgba(242,241,233,${(.055+rnd()*.055).toFixed(3)})`;c.lineWidth=.7+rnd()*.65;c.stroke();
      });
    }else if(kind===1){
      for(let i=0;i<3;i++){c.beginPath();c.moveTo(373,268);c.quadraticCurveTo(295+i*74,226-i*9,217+i*158,209+i*10);c.strokeStyle=col(.065);c.lineWidth=.8;c.stroke()}
    }else{
      for(let i=0;i<3;i++){c.beginPath();c.moveTo(330,323);c.quadraticCurveTo(294+i*30,235,278+i*49,175+i*28);c.strokeStyle=col(.10);c.lineWidth=.9;c.stroke()}
    }
    // 枯笔飞白以短而不连续的纤维为主，保留水墨的松气。
    c.save();c.globalCompositeOperation='destination-out';
    for(let i=0;i<170;i++){
      let x=130+rnd()*490,y=160+rnd()*208;
      if(kind===2){x=230+rnd()*240;y=149+rnd()*247}
      const a=.015+rnd()*.11;
      c.strokeStyle=`rgba(0,0,0,${a})`;
      c.lineWidth=.35+rnd()*1.0;c.beginPath();c.moveTo(x,y);
      c.lineTo(x+2+rnd()*19,y-1+(rnd()-.5)*4);c.stroke();
    }
    c.restore();c.restore();
    // 叶心一点点墨脐，与叶柄的连接位置保持一致。
    c.beginPath();c.ellipse(hub.x,hub.y,7,3.8,-.1,0,Math.PI*2);c.fillStyle=col(.16);c.fill();
    return a;
  }
  buildFlower(){
    // 含苞水墨莲：一只纺锤形苞而非七片透明线条交叉的假花。
    // 层次：外瓣偏淡粉、蕊心暗朱、萼片浓墨；所有花瓣都收于同一个花托。
    const a=document.createElement('canvas');a.width=340;a.height=360;
    const c=a.getContext('2d')!,r=this.random(95711);
    c.save();c.translate(170,202);
    // 柔和外晕，和画纸自然融合。
    c.save();c.filter='blur(5px)';
    const aura=c.createRadialGradient(0,-80,4,0,-80,91);aura.addColorStop(0,'rgba(168,80,96,.045)');aura.addColorStop(1,'rgba(168,80,96,0)');
    c.fillStyle=aura;c.beginPath();c.ellipse(0,-74,87,110,0,0,Math.PI*2);c.fill();c.restore();
    // 后侧花瓣，两瓣相互包裹，基部厚，尖端细。
    function petal(path: Path2D, stops: [number, string][], strokeColor: string, lw: number=1){
      let grad=c.createLinearGradient(-5,-155,12,13);
      stops.forEach(([pos,color]: [any, any])=>grad.addColorStop(pos,color));
      c.fillStyle=grad;c.fill(path);
      if(strokeColor){c.lineWidth=lw;c.strokeStyle=strokeColor;c.stroke(path)}
    }
    let p=new Path2D();p.moveTo(-4,4);p.bezierCurveTo(-44,-18,-49,-73,-26,-117);p.bezierCurveTo(-13,-143,-6,-151,4,-157);p.bezierCurveTo(14,-122,35,-87,29,-48);p.bezierCurveTo(25,-24,17,-8,-4,4);p.closePath();
    petal(p,[[0,'rgba(145,68,91,.80)'],[.40,'rgba(203,109,137,.60)'],[1,'rgba(218,183,179,.29)']],'rgba(92,76,75,.16)',.8);
    // 内侧瓣窄、长，尖端自然汇聚。
    p=new Path2D();p.moveTo(-5,-1);p.bezierCurveTo(-30,-36,-35,-91,-14,-126);p.bezierCurveTo(-5,-145,1,-152,4,-156);p.bezierCurveTo(18,-130,24,-75,14,-34);p.bezierCurveTo(11,-22,1,-9,-5,-1);p.closePath();
    petal(p,[[0,'rgba(180,58,96,.84)'],[.53,'rgba(240,151,176,.66)'],[1,'rgba(232,176,180,.38)']],'rgba(131,61,76,.20)',.7);
    // 一笔细小的朱红花心，不依赖夸张艳色。
    c.beginPath();c.moveTo(2,-150);c.quadraticCurveTo(12,-112,9,-86);
    c.strokeStyle='rgba(158,60,87,.44)';c.lineWidth=1.3;c.stroke();
    // 一侧包裹花瓣与薄面，露一点未绽的花苞褶皱。
    p=new Path2D();p.moveTo(-4,0);p.bezierCurveTo(4,-32,26,-90,9,-130);p.bezierCurveTo(34,-118,45,-68,29,-26);p.bezierCurveTo(21,-10,9,1,-4,0);p.closePath();
    petal(p,[[0,'rgba(140,74,97,.55)'],[.60,'rgba(220,137,153,.40)'],[1,'rgba(238,194,190,.19)']],'rgba(80,67,65,.18)',.7);
    // 花萼三笔浓淡墨，从花托包住粉瓣，避免生硬三角符号。
    const sepals=[[-40,-52,-22,-3],[-20,-34,0,6],[38,-54,19,-3]];
    sepals.forEach(([sx,sy,ex,ey]: number[],i: number)=>{
      c.beginPath();c.moveTo(ex,ey);c.bezierCurveTo(sx*.83,-8,sx,sy,sx*.70,sy-2);
      c.bezierCurveTo(sx*.55,sy+22,ex*1.3,ey+10,ex,ey);c.closePath();
      const g=c.createLinearGradient(sx,sy,ex,ey);
      g.addColorStop(0,`rgba(30,42,38,${i===1?.40:.48})`);g.addColorStop(1,'rgba(20,32,28,.79)');
      c.fillStyle=g;c.fill();
    });
    c.beginPath();c.moveTo(-13,4);c.quadraticCurveTo(0,14,13,4);
    c.quadraticCurveTo(3,20,0,19);c.quadraticCurveTo(-7,15,-13,4);c.fillStyle='rgba(20,31,27,.60)';c.fill();
    // 少量由尖到根的淡瓣纹。
    for(let i=0;i<8;i++){
      let yy=-126+i*11,xx=-10+i*.6+(r()-.5)*2;
      c.beginPath();c.moveTo(xx,yy);c.lineTo(xx+1,yy+3+r()*8);
      c.strokeStyle=`rgba(125,69,84,${(.025+r()*.07).toFixed(3)})`;
      c.lineWidth=.5;c.stroke();
    }
    c.restore();return a;
  }
  resize(){this.settled=false;const D=Math.min(devicePixelRatio||1,1.5);this.canvas.width=Math.round(env.W*D);this.canvas.height=Math.round(env.H*D);this.g.setTransform(D,0,0,D,0,0);}
  configureTheme(){
    this.settled=false;
    this.lotusFish = this.hasLotus && this.hasFish && !this.hasRain ? lotusFishArt(env.state.dark) : undefined;
    this.canvas.style.filter=env.state.dark && !this.lotusRain && !this.lotusFish ? 'invert(.90) grayscale(1)' : '';
    this.lotusRain?.configure();
  }
  setPhrase(phrase: string){
    const hasLotus=/荷|莲|池|塘/.test(phrase),hasRain=/雨|烟雨|霖|潇潇/.test(phrase),hasFish=/鱼|鲤/.test(phrase);
    this.hasLotus=hasLotus;this.hasRain=hasRain;this.hasFish=hasFish;
    this.active=hasLotus||hasRain;
    if(hasLotus && hasRain && !hasFish && !/[山峰岭岳竹林]/.test(phrase)){
      this.lotusRain ??= new LotusRainScene(env);
    }else if(this.lotusRain){
      this.lotusRain.destroy();
      this.lotusRain=undefined;
      this.g.clearRect(0,0,env.W,env.H);
    }
    this.configureTheme();
    this.rings.length=0;this.drops.length=0;this.falling.length=0;
    this.nextDrop=0;this.nextFall=0;
    if(!this.active)this.g.clearRect(0,0,env.W,env.H);
  }
  hit(x: number,y: number,dx: number=0,dy: number=0){if(!this.active)return;
    if(this.lotusRain)return this.lotusRain.hit(x,y);
    if(this.lotusFish){
      this.settled=false;
      const view = pondLayout(env.W,env.H).lotus;
      const u=(x-view.x)/view.scale, v=(y-view.y)/view.scale;
      if(Math.hypot((u-1205)/244, (v-705+(u-1205)*.29)/95)<1)
        this.leaves[0].vel+=clamp(dx*.002+dy*.003,-.07,.07);
      if(v>535 && Math.hypot(dx,dy)>7 && this.rings.length<(env.state.dark ? 4 : 9))this.addRing(x,y,.23);
      return;
    }
    for(let leaf of this.leaves){let p=this.pos(leaf),dist=Math.hypot((x-p.x)/1.25,(y-p.y)/.65);
      if(dist<190*p.s){leaf.vel+=clamp(dx*.0035+dy*.0025,-.14,.14);if(Math.hypot(dx,dy)>7&&Math.random()<.20)this.addRing(x,y,.29)}}
    if(this.hasRain&&Math.hypot(dx,dy)>10&&Math.random()<.15)this.addRing(x,y,.20);
  }
  pos(leaf: InkPond['leaves'][number]) {
    return { x:env.W*leaf.x, y:env.H*leaf.y, s:leaf.s*this.scale() };
  }
  scale() {
    return clamp(Math.min(env.W / 1450, env.H / 900), .46, 1.13);
  }
  drawLotusFish(c: CanvasRenderingContext2D, art: LotusFishArt) {
    const view=pondLayout(env.W,env.H);
    const {x,y,scale}=view.lotus;
    const paint=({canvas,left,top,w,h}:typeof art.leaf)=>c.drawImage(canvas,left,top,w,h);
    c.save();
    c.translate(x,y);
    c.scale(scale,scale);
    paint(art.back);
    c.save();
    c.translate(...leafPivot);
    c.rotate(this.leaves[0].kick*.29);
    c.translate(-leafPivot[0],-leafPivot[1]);
    if(scale < .7) c.imageSmoothingQuality = 'high';
    paint(art.leaf);
    c.restore();
    paint(art.front);
    c.restore();
    const size=view.scale*(view.portrait ? .72 : .83);
    c.save();
    c.translate(0,env.H-art.corner.h*size);
    c.scale(size,size);
    paint(art.corner);
    c.restore();
  }
  addRing(x: number,y: number,alpha: number=.3){this.rings.push({x,y,age:0,life:1.6+Math.random()*.8,alpha});if(this.rings.length>55)this.rings.shift()}
  makeDrop(now: number){const l=this.leaves[(Math.random()*.2+Math.random()*.8)*this.leaves.length|0]||this.leaves[0];const p=this.pos(l);this.drops.push({leaf:l,t:0,speed:.19+Math.random()*.22,offset:(Math.random()-.5)*95,size:1.9+Math.random()*2.3,drop:false});this.nextDrop=now+780+Math.random()*1800;}
  rainFall(now: number){const x=(Math.random()<.57?.05+Math.random()*.32:.67+Math.random()*.30)*env.W;
    const y=(.35+Math.random()*.55)*env.H;
    this.falling.push({x,y,start:now,life:.23+Math.random()*.32,alpha:.16+Math.random()*.23});
    if(Math.random()<.78)this.addRing(x,y+10,.19+Math.random()*.15);
    this.nextFall=now+48+Math.random()*78;
  }
  leaf(c: CanvasRenderingContext2D,l: any,t: number,index: number){const p=this.pos(l),w=Math.sin(t*.45+l.phase)*.023,lift=l.kick;
    c.save();c.translate(p.x,p.y);c.rotate(l.rot+w+lift);c.scale(p.s,p.s);
    // 叶柄联于叶脐，避免从叶缘伸出一道不合理的“扇柄”。
    const cfg=[{anch:[8,-24],off:[-369,-278]},{anch:[-5,-36],off:[-329,-325]},{anch:[8,-24],off:[-369,-278]}][index]||{anch:[8,-24],off:[-369,-278]};
    const anch=cfg.anch;
    c.beginPath();c.moveTo(anch[0],anch[1]);
    c.bezierCurveTo(anch[0]-13,49,anch[0]+16,141,anch[0]+33,237);
    c.strokeStyle='rgba(24,35,29,.34)';c.lineCap='round';c.lineWidth=3.6;c.stroke();
    c.beginPath();c.moveTo(anch[0]+1,anch[1]);c.bezierCurveTo(anch[0]-10,48,anch[0]+19,146,anch[0]+36,235);
    c.strokeStyle='rgba(245,242,233,.13)';c.lineWidth=.95;c.stroke();
    const off=cfg.off;
    c.drawImage(this.leafArt[index],off[0],off[1]);
    c.restore();
  }
  flower(c: CanvasRenderingContext2D,t: number){
    // 主花苞保留，另添一朵低位次花，形成一高一低的荷组。
    const narrow = env.W < 740;
    const sc = this.scale() * .76;
    const x = env.W * (narrow ? .82 : .875), y = env.H * (narrow ? .76 : .775);
    const bud = {x:x-(narrow?86:118), y:y+(narrow?128:122)};
    const wind = Math.sin(t*.44+.7)*.025;
    c.save();c.translate(x,y);c.rotate(wind);c.scale(sc,sc);
    c.beginPath();c.moveTo(0,2);c.bezierCurveTo(-9,88,9,171,-12,307);
    c.strokeStyle='rgba(22,36,31,.45)';c.lineWidth=3.1;c.lineCap='round';c.stroke();
    c.beginPath();c.moveTo(2,6);c.bezierCurveTo(-8,82,10,180,-10,306);
    c.strokeStyle='rgba(241,240,232,.12)';c.lineWidth=.8;c.stroke();
    c.drawImage(this.flowerArt,-170,-202);
    c.restore();

    // 次花：略小，低位，半藏于叶后，借图四的上下呼应。
    c.save();
    c.translate(bud.x, bud.y);
    c.rotate(-.18+wind*.45);c.scale(sc*.58,sc*.58);
    c.beginPath();c.moveTo(-2,16);c.bezierCurveTo(-18,62,-6,106,-22,174);
    c.strokeStyle='rgba(22,36,31,.36)';c.lineWidth=2.8;c.lineCap='round';c.stroke();
    c.beginPath();c.moveTo(0,18);c.bezierCurveTo(-13,62,-1,112,-18,172);
    c.strokeStyle='rgba(241,240,232,.10)';c.lineWidth=.72;c.stroke();
    c.globalAlpha=.94;c.drawImage(this.flowerArt,-150,-172,300,318);
    c.restore();
  }
  ripple(c: CanvasRenderingContext2D,ring: any){let t=ring.age/ring.life,s=smooth(clamp(t,0,1)),radius=4+s*47;
    c.save();c.translate(ring.x,ring.y);c.scale(1,.32);
    if (this.lotusFish && env.state.dark) {
      // 夜水只留一道断波，不与鱼尾和荷梗的浅纹重复勾边。
      c.beginPath();
      c.arc(0, 0, radius, .24, Math.PI - .15);
      c.strokeStyle = rippleInk(c, '#919999', [-radius, 0], [radius, 0]);
      c.globalAlpha *= ring.alpha * (1 - t) * .7;
      c.lineWidth = 1.5;
      c.stroke();
      c.restore();
      return;
    }
    for(let j=0;j<2;j++){c.beginPath();const rr=radius*(1+j*.36);
      c.ellipse(0,0,rr,rr,-.08,.20+Math.sin(ring.x*.02)*.3,Math.PI*1.38);
      c.strokeStyle=`rgba(26,40,36,${ring.alpha*(1-t)*(.62-j*.24)})`;c.lineWidth=.75+j*.22;c.stroke();}
    c.restore();
  }
  frame(now: number){if(now-this.last<30)return;
    if(this.lotusRain)return this.lotusRain.frame(this.g,now);
    // 游鱼由下方的意象层单独驱动。荷景稳定后保留整层像素，触碰、换色或取景时再重画。
    if(this.lotusFish && this.settled && !this.rings.length)return;
    let dt=Math.min((now-this.last)/1000,.055);this.last=now;
    const c=this.g;c.clearRect(0,0,env.W,env.H);if(!this.active||!env.state.motif)return;
    const age=(env.state.phrase||env.explicitMotif)?(now-env.state.motifCreateTime)/1000:0;
    const reveal=smooth(clamp(age/2.6,0,1));if(reveal<.002)return;
    c.save();c.globalAlpha=reveal*(env.state.dark?.81:1.0);
    let t=now*.001;
    if(this.hasLotus){
      for(let i=0;i<this.leaves.length;i++){
        let l=this.leaves[i];l.vel-=l.kick*.034;l.vel*=.89;l.kick=clamp(l.kick+l.vel,-.13,.13);
      }
      if(this.lotusFish) {
        const leaf = this.leaves[0];
        this.settled = reveal === 1 && !this.rings.length && Math.abs(leaf.kick)+Math.abs(leaf.vel)<.0005;
        if(this.settled) leaf.kick=leaf.vel=0;
        this.drawLotusFish(c,this.lotusFish);
      }
      else {
        // 先小叶，再主花，再右侧卷叶，最后主叶，形成花与三叶的层次。
        this.leaf(c,this.leaves[2],t,2);
        this.flower(c,t);
        this.leaf(c,this.leaves[1],t,1);
        this.leaf(c,this.leaves[0],t,0);
      }
      if(this.hasRain&&now>this.nextDrop){this.makeDrop(now)}
      for(let i=this.drops.length-1;i>=0;i--){let d=this.drops[i],p=this.pos(d.leaf);d.t+=dt*d.speed;
        let x=p.x+(d.offset*.50+d.t*87)*p.s,y=p.y+(-23+43*d.t+3*Math.sin(d.t*8))*p.s;
        if(d.t>1){this.addRing(x+16,y+21,.25);d.leaf.vel+=.010;this.drops.splice(i,1);continue}
        c.beginPath();c.ellipse(x,y,d.size,d.size*.68,0,0,Math.PI*2);
        c.fillStyle='rgba(35,42,41,.31)';c.fill();c.beginPath();c.arc(x-.8,y-.8,.65,0,7);c.fillStyle='rgba(248,249,243,.85)';c.fill();
      }
    }
    if(this.hasRain){if(now>this.nextFall)this.rainFall(now);
      for(let i=this.falling.length-1;i>=0;i--){let d=this.falling[i],life=(now-d.start)/1000,pr=life/d.life;
        if(pr>=1){this.falling.splice(i,1);continue}
        c.beginPath();c.moveTo(d.x-pr*4,d.y-pr*14);c.lineTo(d.x+1-pr*4,d.y+6+pr*12);
        c.strokeStyle=`rgba(29,35,34,${d.alpha*(1-pr)*.72})`;c.lineWidth=.55;c.stroke();
      }
    }
    for(let i=this.rings.length-1;i>=0;i--){let q=this.rings[i];q.age+=dt;if(q.age>=q.life){this.rings.splice(i,1);continue}this.ripple(c,q)}
    c.restore();
  }
}

return new InkPond();
}
