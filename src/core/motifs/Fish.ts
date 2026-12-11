import type { InkRuntime } from "../types";
// 从 ink-breath-v4.4.html 忠实提取；实例依赖由 env 注入。
import { clamp, lerp, smooth } from "../math";
import { usesPortraitLotusFish } from "./PondComposition";
export function createFish(env: InkRuntime) {
function drawFish(c: CanvasRenderingContext2D,time: number=0){
  const pond = env.pondScene?.hasLotus;
  const portrait = usesPortraitLotusFish(env);
  const sw = portrait ? Math.min(env.W / 1100, env.H / 1900)
    : env.W < 740 ? Math.min(env.W / 690, env.H / 980, .73) : Math.min(env.W / 1450, env.H / 920, 1.05);
  const ox = env.W * (portrait ? .195 : .08);
  const oy = env.H * (portrait ? .861 : env.W < 740 ? .66 : .59);
  const ink=(a: any)=>`rgba(17,22,21,${clamp(a,0,1)})`;
  c.save();c.translate(ox,oy);c.scale(sw,sw);
  function RNG(seed: number){let z=seed>>>0;return()=>{z=(Math.imul(z,1664525)+1013904223)>>>0;return z/4294967296}}
  const fishes=env.W<740?[
    {x:112,y:210,scale:.90,rot:-.56,bend:-58,arc:34,phase:.2,alpha:.74,seed:91},
    {x:246,y:182,scale:.78,rot:.16,bend:18,arc:-18,phase:2.1,alpha:.62,seed:59},
    {x:330,y:250,scale:.72,rot:-.30,bend:-18,arc:16,phase:4.0,alpha:.62,seed:13}
  ]:[
    {x:262,y:188,scale:1.18,rot:1.70,bend:-84,arc:45,phase:.3,alpha:.95,seed:91},
    {x:760,y:150,scale:.92,rot:.30,bend:24,arc:-22,phase:2.1,alpha:.88,seed:59},
    {x:930,y:286,scale:.70,rot:-.10,bend:-12,arc:12,phase:4.0,alpha:.60,seed:13}
  ];
  function koi(cfg: any){
    const rand=RNG(cfg.seed),sec=time+cfg.phase;
    const wave=Math.sin(sec*.75),wave2=Math.sin(sec*.75-1.1);
    c.save();
    const driftX=Math.sin(sec*.22)*6, driftY=Math.cos(sec*.27)*5;
    const screenX=ox+(cfg.x+driftX)*sw,screenY=oy+(cfg.y+driftY)*sw;
    const dist=Math.hypot(screenX-env.fishPointer.x,screenY-env.fishPointer.y);
    const attention=clamp(1-(time-env.fishPointer.t)/2.6,0,1)*clamp(1-dist/220,0,1);
    const mx=(screenX-env.fishPointer.x)/(dist||1),my=(screenY-env.fishPointer.y)/(dist||1);
    c.translate(cfg.x+driftX+attention*35*mx,cfg.y+driftY+attention*35*my);
    c.rotate(cfg.rot+Math.sin(sec*.41)*.048+attention*.17);
    c.scale(cfg.scale,cfg.scale);c.globalAlpha=cfg.alpha;
    // 鱼身以吻端 t=0、尾柄 t=1 建模：头大，肩厚，腹宽，尾柄显著收束。
    const widths=[[0,8.0],[.07,16],[.17,27],[.29,35],[.39,32.5],[.51,26],[.64,19.2],[.77,12],[.89,6.2],[1,4.5]];
    function width(t: number){for(let i=0;i<widths.length-1;i++){let a=widths[i],b=widths[i+1];if(t<=b[0]){let u=clamp((t-a[0])/(b[0]-a[0]),0,1);u=u*u*(3-2*u);return lerp(a[1],b[1],u)}}return 4}
    function spine(t: number){let u=clamp(t,0,1);let bend=cfg.bend*Math.sin(Math.PI*u)*(.53+.47*u);
      let bendTail=cfg.arc*u*u+Math.sin(u*Math.PI*1.72+sec*.81)*Math.pow(u,1.58)*14;
      return{x:bend+bendTail,y:-131+264*u+1.6*Math.sin(6*u+cfg.phase)};}
    function pos(t: number,side: number=0){const p=spine(t),a=spine(Math.max(0,t-.006)),b=spine(Math.min(1,t+.006));const len=Math.hypot(b.x-a.x,b.y-a.y)||1;return{x:p.x+(b.y-a.y)/len*side,y:p.y-(b.x-a.x)/len*side}}
    function tangent(t: number){let a=spine(Math.max(0,t-.005)),b=spine(Math.min(1,t+.005));let l=Math.hypot(b.x-a.x,b.y-a.y)||1;return{x:(b.x-a.x)/l,y:(b.y-a.y)/l}}
    function vec(p: any,q: any,t: number){return{x:lerp(p.x,q.x,t),y:lerp(p.y,q.y,t)}}
    function pathBody(){let P=new Path2D();let n=68;let a=pos(0,width(0));P.moveTo(a.x,a.y);
      for(let i=1;i<=n;i++){let t=i/n,off=width(t)*(1+Math.sin(t*11+cfg.seed)*.014);let p=pos(t,off);P.lineTo(p.x,p.y)}
      for(let i=n;i>=0;i--){let t=i/n,off=-width(t)*(1-.045*Math.sin(t*Math.PI));let p=pos(t,off);P.lineTo(p.x,p.y)}P.closePath();return P}
    const body=pathBody();
    // 先画尾鳍，躯干在它上方压墨，自然遮住尾鳍的根部。
    function feather(root: any,outerA: any,outerB: any,tip: any,innerA: any,innerB: any,op: number,seed: number){
      const rt=rand(),path=new Path2D();path.moveTo(root.x,root.y);
      path.bezierCurveTo(outerA.x,outerA.y,outerB.x,outerB.y,tip.x,tip.y);
      path.bezierCurveTo(innerB.x,innerB.y,innerA.x,innerA.y,root.x,root.y);path.closePath();
      c.save();c.beginPath();c.clip(path);
      let p0=root,p1=tip,g=c.createLinearGradient(p0.x,p0.y,p1.x,p1.y);
      g.addColorStop(0,ink(op*.98));g.addColorStop(.26,ink(op*.80));g.addColorStop(.67,ink(op*.48));g.addColorStop(1,ink(op*.035));
      c.fillStyle=g;c.fill(path);
      // 鳍膜是侧锋扫出的一大片墨，而非直线“鳍刺”。
      for(let i=0;i<7;i++){let z=i/7;let q=vec(root,tip,.19+.76*z);
        c.beginPath();c.moveTo(lerp(root.x,outerA.x,.25),lerp(root.y,outerA.y,.25));
        c.quadraticCurveTo(q.x+(rand()-.5)*7,q.y+(rand()-.5)*7,lerp(tip.x,innerB.x,.35*z),lerp(tip.y,innerB.y,.35*z));
        c.strokeStyle=ink(.016+rand()*.043);c.lineWidth=.25+rand()*.55;c.stroke()}
      // 少量毛边沿鳍周散出，不用成排的长“胡须”。
      for(let k=0;k<125;k++){let t=.03+rand()*.92,p=vec(root,tip,t);let shift=(rand()-.5)*13*(.55+.6*Math.sin(Math.PI*t));
        c.fillStyle=ink((.006+rand()*.028)*(1-t));c.fillRect(p.x+shift,p.y+shift*.25,.5+rand()*.9,.5+rand()*1.5)}
      c.restore();
    }
    const tail=spine(1),tt=tangent(.98),normal={x:tt.y,y:-tt.x};
    const wag=Math.sin(sec*1.20)*8,flap=Math.cos(sec*1.2)*.12;
    function tailLobe(sign: number){let tp={x:tail.x+tt.x*55+normal.x*(sign*41+wag),y:tail.y+tt.y*55+normal.y*(sign*41+wag)};
      let oa={x:tail.x+tt.x*17+normal.x*(sign*8),y:tail.y+tt.y*17+normal.y*(sign*8)};
      let ob={x:tail.x+tt.x*49+normal.x*(sign*36),y:tail.y+tt.y*49+normal.y*(sign*36)};
      let ia={x:tail.x+tt.x*25+normal.x*(sign*7),y:tail.y+tt.y*25+normal.y*(sign*7)};
      let ib={x:tail.x+tt.x*48+normal.x*(sign*12),y:tail.y+tt.y*48+normal.y*(sign*12)};
      feather(tail,oa,ob,tp,ia,ib,.37,sign)}
    tailLobe(-1);tailLobe(1);
    // 潮湿的浅墨影子，不能代替结构，只负责墨晕的“呼吸”。
    c.save();c.filter='blur(2.5px)';c.fillStyle=ink(.12);c.fill(body);c.restore();
    c.save();c.clip(body);
    const pHead=spine(.09),pShoulder=spine(.27),pTail=spine(.93);
    const longitudinal=c.createLinearGradient(pHead.x,pHead.y,pTail.x,pTail.y);
    longitudinal.addColorStop(0,ink(.88));longitudinal.addColorStop(.20,ink(.76));longitudinal.addColorStop(.43,ink(.62));longitudinal.addColorStop(.73,ink(.37));longitudinal.addColorStop(1,ink(.16));
    c.fillStyle=longitudinal;c.fill(body);
    // 以曲线随体弯曲的“背墨”塑出圆润肩背，腹侧透白而不是金属色渐变。
    function ribbon(u0: number,u1: number,sideA: number,sideB: number,opacity: number){let P=new Path2D();let N=46;
      for(let i=0;i<=N;i++){let t=lerp(u0,u1,i/N),pp=pos(t,width(t)*sideA);i?P.lineTo(pp.x,pp.y):P.moveTo(pp.x,pp.y)}
      for(let i=N;i>=0;i--){let t=lerp(u0,u1,i/N),pp=pos(t,width(t)*sideB);P.lineTo(pp.x,pp.y)}P.closePath();c.fillStyle=ink(opacity);c.fill(P)}
    ribbon(.04,.84,-.22,.37,.11);
    ribbon(.14,.79,.28,.72,.085);
    // 不用等宽的灰色分层来暗示体积，改用沿鱼身断续积墨。
    for(let k=0;k<28;k++){
      let t=.065+rand()*.73, off=(rand()-.5)*width(t)*.75;
      let p=pos(t,off),tangentV=tangent(t),r=(8+rand()*18)*(1-.35*t);
      c.save();c.translate(p.x,p.y);c.rotate(Math.atan2(tangentV.y,tangentV.x)+Math.PI*.5);
      c.scale(.75+rand()*.55,1.05+rand()*.8);
      const pooled=c.createRadialGradient(0,0,1,0,0,r);
      pooled.addColorStop(0,ink(.09+rand()*.12));pooled.addColorStop(.47,ink(.06+rand()*.07));pooled.addColorStop(1,ink(0));
      c.fillStyle=pooled;c.beginPath();c.arc(0,0,r,0,Math.PI*2);c.fill();c.restore();
    }
    // 头胸交界的重墨和润染，以零散湿墨团而非平滑立体圆柱塑形。
    const head=spine(.14);let wet=c.createRadialGradient(head.x-2,head.y,3,head.x-2,head.y,61);
    wet.addColorStop(0,ink(.57));wet.addColorStop(.50,ink(.23));wet.addColorStop(1,ink(0));c.fillStyle=wet;c.fillRect(head.x-80,head.y-80,160,160);
    // 背纹只留极淡线索，有意不给整齐的网状鱼鳞。
    for(let i=0;i<9;i++){let t=.31+i*.043,root=pos(t,width(t)*(-.12+(i%3)*.17));
      let tr=tangent(t);c.beginPath();c.moveTo(root.x-8,root.y-2);
      c.quadraticCurveTo(root.x+tr.y*10,root.y-tr.x*10,root.x+8,root.y+8);
      c.lineWidth=.47;c.strokeStyle=ink(.045+rand()*.055);c.stroke();}
    // 纸纤维造成缺墨，点群以成簇的方式分布；避免整块高斯模糊。
    c.save();c.globalCompositeOperation='destination-out';
    for(let k=0;k<490;k++){let u=.03+rand()*.95,w=width(u),side=(rand()-.5)*2;
      let p=pos(u,w*side);let alpha=(.03+rand()*.24)*(.35+.65*u);
      c.fillStyle=`rgba(0,0,0,${alpha})`;const r=.33+rand()*1.35;
      c.fillRect(p.x,p.y,r,r*(.3+rand()*2.1));}
    c.restore();c.restore();
    // 外缘按脊线撒湿墨飞点，不从几何中心随机扩散。
    for(let i=0;i<560;i++){let t=rand(),side=rand()>.5?1:-1,w=width(t);
      let p=pos(t,side*(w+(rand()-.5)*6.4));c.fillStyle=ink((.015+rand()*.115)*(1-.48*t));
      let r=.23+rand()*1.12;c.fillRect(p.x,p.y,r,r*(.6+rand()*1.8));}
    // 下层胸鳍：从鳃后肩身长出，有宽面、毛边、尖端的收锋。
    function pectoral(sign: number){
      let t=.29,root=pos(t,sign*width(t)*.65),outer=pos(t+.058,sign*(width(t)+3));
      let hinge=pos(t+.13,sign*width(t+.13));let tip={x:root.x+sign*(43+wave2*3),y:root.y+38+wave*4};
      let upper={x:root.x+sign*40,y:root.y+11+wave*3};
      let lower={x:root.x+sign*29,y:root.y+49+wave*5};
      feather(root,outer,upper,tip,lower,hinge,.46+.04*sign,17+sign);
    }
    pectoral(-1);pectoral(1);
    // 腹鳍与臀鳍轻而短，不做独立的直线“骨架”。
    function pelvic(sign: number,t: number,extent: number,op: number){let root=pos(t,sign*width(t)*.7);let tip=pos(t+.16,sign*(width(t)+extent));
      feather(root,pos(t+.04,sign*(width(t)+extent*.33)),pos(t+.12,sign*(width(t)+extent*.95)),tip,
        pos(t+.125,sign*(width(t)+extent*.31)),pos(t+.055,sign*width(t)),op,23+sign)}
    pelvic(-1,.66,16,.23);pelvic(1,.69,14,.17);
    // 不画夸张三角形背鳍，只在背缘用一笔窄小的灰墨挑起。
    {let t=.48,root=pos(t,width(t)*.87),tip=pos(t+.13,width(t+.13)+12);
      feather(root,pos(t+.015,width(t)+6),pos(t+.08,width(t)+16),tip,
        pos(t+.105,width(t+.10)+2),pos(t+.05,width(t+.05)),.22,88)}
    // 鳃盖和鱼眼是识别鱼的少量精确笔触，书法画法需要“点睛”而非大眼珠。
    const eyeT=.12;
    for(let sign of [-1,1]){
      let eye=pos(eyeT,sign*width(eyeT)*.70);c.beginPath();c.arc(eye.x,eye.y,1.8,0,Math.PI*2);
      c.fillStyle=ink(sign===-1?.58:.75);c.fill();
      let g=pos(.205,sign*width(.205)*.88),h=pos(.28,sign*width(.28)*.87);
      c.beginPath();c.moveTo(g.x,g.y);c.quadraticCurveTo((g.x+h.x)*.5+sign*3,(g.y+h.y)*.5,h.x,h.y);
      c.strokeStyle=ink(.17);c.lineWidth=.9;c.stroke();
    }
    // 鲤须：生于嘴角，各是一笔有顿笔、渐细的弧线，非尾部的杂丝。
    const mouth=spine(.015);
    for(let sign of [-1,1]){
      let k=pos(.018,sign*7),f={x:k.x+sign*8,y:k.y-19};
      c.beginPath();c.moveTo(k.x,k.y);c.quadraticCurveTo(k.x+sign*7,k.y-8,f.x,f.y);
      c.strokeStyle=ink(.47);c.lineWidth=1.2;c.lineCap='round';c.stroke();
      c.beginPath();c.moveTo(k.x+sign*1,k.y-1);c.quadraticCurveTo(k.x+sign*12,k.y-12,f.x+sign*5,f.y-9);
      c.strokeStyle=ink(.22);c.lineWidth=.6;c.stroke();
    }
    c.restore();
  }
  if (portrait) {
    // 选用桌面中间鱼的姿态，以浅墨落在竖屏左下。
    const scale = 1.25;
    const fishSize = sw * scale;
    koi({ ...fishes[1], x: 0, y: 0, scale, rot: .30, bend: 24, arc: -22, alpha: .60 });
    const left = Math.max(0, ox - 213 * fishSize), top = Math.max(0, oy - 143 * fishSize);
    env.motifRect = {
      x: left, y: top, w: Math.min(env.W, ox + 139 * fishSize) - left,
      h: Math.min(env.H, oy + 210 * fishSize) - top,
    };
  } else {
    (pond ? fishes.slice(0, 2) : fishes).forEach(koi);
    env.motifRect={x:Math.max(0,ox-80*sw),y:Math.max(0,oy-270*sw),w:Math.min(env.W,1300*sw),h:620*sw};
  }
  c.restore();
}

return drawFish;
}
