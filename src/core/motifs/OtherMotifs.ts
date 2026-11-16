import type { InkRuntime } from "../types";
// 从 ink-breath-v4.4.html 忠实提取；实例依赖由 env 注入。
import { clamp, lerp, smooth } from "../math";
export function createOtherMotifs(env: InkRuntime) {
function brush(ctx: CanvasRenderingContext2D,x1: number,y1: number,x2: number,y2: number,w: number,alpha: number=1){ctx.save();ctx.beginPath();ctx.moveTo(x1,y1);ctx.lineTo(x2,y2);ctx.lineWidth=w;ctx.lineCap='round';ctx.strokeStyle=`rgba(16,25,24,${alpha})`;ctx.stroke();ctx.restore()}
// 山水：以峭拔岩脊、积墨、斧劈皴、云气留白构成，而非平滑几何山片。
function drawMountain(c: CanvasRenderingContext2D){
  const scale=Math.min(env.W/1410,env.H/900,1.10), x=-46*scale, y=env.H-564*scale;
  c.save();c.translate(x,y);c.scale(scale,scale);
  let seed=612379;const rand=()=>{seed=(seed*1664525+1013904223)>>>0;return seed/4294967296};
  const ink=(a: any)=>`rgba(22,29,27,${a})`;
  function ridgeGeometry(pts: [number, number][],seedK: number=0){
    const ridge: [number,number][]=[];let rnd=seedK;
    for(let j=0;j<pts.length-1;j++){
      const [ax,ay]=pts[j],[bx,by]=pts[j+1],n=Math.max(2,Math.ceil((bx-ax)/3));
      for(let k=0;k<n;k++){
        const t=k/n,px=ax+(bx-ax)*t; rnd+=1;
        // 石峰边缘刻意保留断裂、细小棱角；拒绝圆滑的插值曲线。
        const grit=(Math.sin(px*.29+seedK)*2.5+Math.sin(px*.93+seedK*.3)*.9)*(Math.sin(Math.PI*t)*.70+.18);
        const facet=(Math.sin(px*.073+seedK)*5.5+Math.sin(px*.14+seedK*3)*2)*Math.sin(Math.PI*t);
        ridge.push([px,ay+(by-ay)*t+grit+facet]);
      }
    }
    ridge.push(pts[pts.length-1]);return ridge;
  }
  function makeMass(pts: [number, number][],{density=.34,fade=1,base=576,texture=1,seed=0}: { density?: number; fade?: number; base?: number; texture?: number; seed?: number; }={}){
    const ridge=ridgeGeometry(pts,seed);const topY=Math.min(...ridge.map((p: any)=>p[1]));
    c.save();c.beginPath();c.moveTo(ridge[0][0],ridge[0][1]);
    for(let i=1;i<ridge.length;i++)c.lineTo(ridge[i][0],ridge[i][1]);
    c.lineTo(ridge.at(-1)![0]+24,base);c.lineTo(ridge[0][0]-24,base);c.closePath();
    c.clip();
    // 湿墨浓于峰顶，越近水面越薄；渐层中插入多层积墨。
    let grad=c.createLinearGradient(0,topY,80,base);
    grad.addColorStop(0,ink(density*.79));grad.addColorStop(.20,ink(density*.47));
    grad.addColorStop(.48,ink(density*.24));grad.addColorStop(.80,ink(density*.10));grad.addColorStop(1,ink(0));
    c.fillStyle=grad;c.fillRect(-80,topY-5,1100,base-topY+20);
    // 深侧锋：阴面沿着峰顶坠落，留出朝光面的大片纸白。
    let darkPeaks=pts.filter((p: any,i: any)=>i>0&&i<pts.length-1&&p[1]<pts[i-1][1]&&p[1]<pts[i+1][1]);
    darkPeaks.forEach(([px,py]: [any, any],n: any)=>{
      if(py>400)return;
      let drop=70+rand()*175,side=22+rand()*50;
      c.beginPath();c.moveTo(px-2,py+3);
      c.bezierCurveTo(px+side*.3,py+drop*.20,px+side*.95,py+drop*.42,px+side*.72,py+drop*.78);
      c.bezierCurveTo(px+side*.22,py+drop*.61,px+side*.15,py+drop*.25,px-2,py+3);
      let cliff=c.createLinearGradient(px,py,px+side,py+drop*.35);
      cliff.addColorStop(0,ink(density*.89));cliff.addColorStop(.34,ink(density*.55));cliff.addColorStop(.83,ink(density*.13));cliff.addColorStop(1,ink(0));
      c.fillStyle=cliff;c.fill();
      // 焦墨落在棱线上，之后逐渐化作散锋。
      for(let j=0;j<13;j++){
        let at=rand(),fromX=px+side*at*.50,fromY=py+drop*at*.37;
        c.beginPath();c.moveTo(fromX,fromY);
        c.bezierCurveTo(fromX+rand()*10,fromY+17,fromX+rand()*22,fromY+30,fromX+rand()*25,fromY+37+rand()*45);
        c.lineWidth=1+rand()*4.5;c.strokeStyle=ink(density*(.15+rand()*.34));c.stroke();
      }
    });
    // 斧劈皴：由锋利山棱向下甩出的、断续且互不平行的干湿笔势。
    for(let i=0;i<Math.round(105*texture);i++){
      const ix=Math.floor(rand()*(ridge.length-1)),p=ridge[ix],floor=base-p[1];
      if(floor<15)continue;
      const dx=(rand()-.5)*26,depth=(11+Math.pow(rand(),1.8)*Math.min(floor*.85,160))*texture;
      const off=2+rand()*Math.min(190,floor*.68);
      if(off+depth>floor+32)continue;
      const px=p[0]+dx,py=p[1]+off,slant=-3-rand()*35;
      c.beginPath();c.moveTo(px,py);
      c.bezierCurveTo(px+slant*.35,py+depth*.32,px+slant*1.4,py+depth*.76,px+slant*1.8+(rand()-.5)*20,py+depth);
      c.lineCap=rand()>.43?'square':'round';
      c.lineWidth=.38+Math.pow(rand(),2)*3.5*texture;
      c.strokeStyle=ink((.028+rand()*.13)*fade);c.stroke();
      if(i%3===0){c.beginPath();c.moveTo(px+4,py+2);c.lineTo(px+11,py+depth*.55);
        c.lineWidth=.4+rand()*1.6;c.strokeStyle=ink(.09*fade);c.stroke()}
    }
    // 分层泼墨：不规则岩面轻重叠加，保留水墨的半透明空气感。
    for(let i=0;i<42*texture;i++){
      const px=rand()*850,py=topY+rand()*(base-topY);
      const g=c.createRadialGradient(px,py,0,px,py,18+rand()*74);
      g.addColorStop(0,ink(.012+rand()*.035));g.addColorStop(1,ink(0));c.fillStyle=g;
      c.save();c.translate(px,py);c.scale(.65+rand()*.7,.28+rand()*.55);
      c.beginPath();c.arc(0,0,35+rand()*70,0,Math.PI*2);c.fill();c.restore();
    }
    // 纸纤维般的颗粒，把整齐填充打散成轻微干笔感。
    for(let i=0;i<Math.round(2400*texture);i++){
      const px=rand()*940-30,py=topY+rand()*(base-topY);
      c.fillStyle=ink((.011+rand()*.065)*fade);let r=.25+rand()*1.4;
      c.fillRect(px,py,r,rand()*r*2.7+.2);
    }
    c.restore();
    // 山棱主笔：靠近顶峰浓重，顺着坡度被水汽化淡，破除「填色多边形」感。
    c.save();for(let i=0;i<ridge.length-2;i+=6){
      let a=ridge[i],b=ridge[Math.min(i+2,ridge.length-1)],strength=Math.max(0,1-(a[1]-topY)/(base-topY+100));
      c.beginPath();c.moveTo(...a);c.lineTo(...b);c.lineWidth=.35+strength*.8;
      c.strokeStyle=ink((.014+density*.17)*strength*fade);c.stroke();
    }c.restore();
  }
  // 远处的山影：以清浅、水气为先，不做实体封闭轮廓。
  makeMass([[-85,265],[12,226],[82,233],[160,142],[198,175],[248,122],[294,170],[360,126],[418,205],[490,178],[556,245],[610,230],[695,306],[760,294],[940,390]],{density:.16,base:546,texture:.52,seed:7});
  // 远峰间的回旋云气
  function mist(cx: number,cy: number,rx: number,ry: number,strength: number){c.save();c.globalCompositeOperation='destination-out';c.translate(cx,cy);c.scale(rx,ry);
    const g=c.createRadialGradient(0,0,.10,0,0,1);g.addColorStop(0,`rgba(0,0,0,${strength})`);g.addColorStop(.48,`rgba(0,0,0,${strength*.73})`);g.addColorStop(1,'rgba(0,0,0,0)');c.fillStyle=g;c.beginPath();c.arc(0,0,1,0,Math.PI*2);c.fill();c.restore()}
  mist(440,275,465,70,.67);
  // 中景：锐峰、断崖和层层岩肩（参考传统山水中的皴擦关系）。
  makeMass([[-60,410],[4,354],[56,270],[94,234],[123,155],[143,176],[163,108],[188,144],[217,190],[244,156],[274,96],[293,74],[319,123],[348,188],[379,205],[406,151],[430,130],[457,202],[505,226],[554,216],[589,291],[651,310],[721,348],[850,430]],{density:.79,base:567,texture:1.13,seed:13});
  // 局部峰峦的浓墨侧影：峭壁的阴阳向背。
  makeMass([[100,400],[126,350],[173,263],[213,276],[259,194],[280,226],[300,185],[345,270],[394,326],[470,395]],{density:.54,base:562,texture:.98,seed:21});
  // 石壁主要纵向劈皴：笔锋粗细变化、断续流泻。
  function crag(x: number,y: number,len: number,angle: number,alpha: number,width: number){c.save();c.translate(x,y);c.rotate(angle);
    for(let k=0;k<5;k++){const t=k/5;c.beginPath();c.moveTo(t*4,0);c.bezierCurveTo(-8+t*3,len*.27,-4-t*6,len*.67,-15-t*8,len*(.83+.12*t));
      c.lineWidth=width*(1-t*.75);c.lineCap='round';c.strokeStyle=ink(alpha*(1-t*.22));c.stroke()}
    c.restore()}
  [[165,141,134,-.14,.20,3.8],[288,94,154,-.19,.33,5.2],[305,149,117,.22,.18,3.0],[414,151,94,-.21,.21,3.8],[91,275,120,.2,.15,4],[247,215,105,.14,.20,3]].forEach((a: number[])=>crag(...a as [number,number,number,number,number,number]));
  // 岩壁阴影用饱墨的大笔触制造「骨法」，中段擦开、笔尾被雾吞没。
  function darkCliff(px: number,py: number,lean: number,len: number,width: number,opacity: number){
    c.save();c.translate(px,py);
    const g=c.createLinearGradient(0,0,lean*.85,len);
    g.addColorStop(0,ink(opacity));g.addColorStop(.30,ink(opacity*.73));
    g.addColorStop(.72,ink(opacity*.20));g.addColorStop(1,ink(0));
    c.beginPath();c.moveTo(-width*.34,3);
    c.bezierCurveTo(-width*.22+lean*.18,len*.16,lean*.35-width*.48,len*.56,lean-width*.2,len);
    c.bezierCurveTo(lean+width*.20,len*.87,lean*.69+width*.20,len*.33,width*.31,4);
    c.closePath();c.fillStyle=g;c.fill();
    for(let k=0;k<17;k++){
      let f=rand(),yy=f*len,xx=lean*f+(rand()-.5)*width*.65;
      c.beginPath();c.moveTo(xx,yy);c.lineTo(xx+rand()*8-3,yy+5+rand()*15);
      c.lineWidth=.30+rand()*1.9;c.strokeStyle=ink((.02+rand()*.13)*(1-f));c.stroke();
    }
    c.restore();
  }
  [[164,125,-16,179,35,.72],[289,93,33,192,43,.87],[275,168,-36,152,21,.40],
   [410,156,17,122,29,.57],[95,259,-18,127,25,.47],[505,233,24,140,17,.43]].forEach((p: number[])=>darkCliff(...p as [number,number,number,number,number,number]));
  mist(370,362,410,69,.87);mist(165,468,310,86,.60);
  // 近景岸石深墨，树根与山石相互穿插。留白不是白色填色，而是透明的纸。
  makeMass([[316,570],[395,516],[441,489],[481,464],[517,470],[562,429],[600,412],[625,422],[650,386],[681,397],[710,419],[748,433],[782,469],[834,476],[915,514]],{density:.75,base:610,texture:1.13,seed:31});
  // 岩石上的松：用断笔的针叶而非整块三角形树冠。
  function pine(px: number,py: number,height: number,lean: number,opacity: number){c.save();c.translate(px,py);c.rotate(lean);
    c.lineCap='round';c.strokeStyle=ink(.55*opacity);c.lineWidth=4.8;c.beginPath();c.moveTo(0,0);
    c.bezierCurveTo(-12,-height*.28,14,-height*.66,-2,-height);c.stroke();
    // 树身枯笔与节理
    for(let i=0;i<height*.32;i++){let h=rand()*height,xx=Math.sin(h*.052)*7-2;
      c.beginPath();c.moveTo(xx,-h);c.lineTo(xx+rand()*4-1,-h-3-rand()*6);
      c.strokeStyle=ink(rand()*.18*opacity);c.lineWidth=.4+rand()*1.2;c.stroke()}
    const n=7;for(let j=0;j<n;j++){
      let t=.18+j/(n+2)*.80,s=j%2?1:-1;
      let sy=-height*t,sx=-4*Math.sin(t*3.1)+4*t;
      let ext=(17+(1-t)*height*.34)*(j>n-3?.62:1);
      const endX=s*ext,endY=sy-6-(1-t)*9;
      c.beginPath();c.moveTo(sx,sy);c.quadraticCurveTo(sx+endX*.55,sy-17,endX,endY);
      c.strokeStyle=ink(.40*opacity);c.lineWidth=2.1*(1-t*.45);c.stroke();
      for(let k=0;k<35;k++){
        let f=k/35,xx=sx+(endX-sx)*f,yy=sy+(endY-sy)*f-9*Math.sin(Math.PI*f);
        const needle=(3+rand()*8)*(1-.45*f);
        c.beginPath();c.moveTo(xx,yy);c.lineTo(xx+s*(rand()*5-2),yy-needle);c.strokeStyle=ink((.12+rand()*.27)*opacity);
        c.lineWidth=.35+rand()*.95;c.stroke();
        if(k%2===0){c.beginPath();c.moveTo(xx,yy);c.lineTo(xx+s*(rand()*4),yy+needle*.8);
          c.strokeStyle=ink(.10*opacity);c.lineWidth=.5;c.stroke()}
      }
    }
    c.restore()}
  pine(656,406,112,.16,1);pine(735,452,92,-.23,.88);pine(593,446,59,.10,.50);
  // 几只极小的飞鸟，是让群山产生尺度和呼吸的点睛笔。
  for(let i=0;i<6;i++){
    const bx=368+i*22+(i%3)*10,by=332-Math.sin(i*.9)*20-i*4,sz=3.3+(i%2)*1.3;
    c.beginPath();c.moveTo(bx-sz,by-1);c.quadraticCurveTo(bx-sz*.35,by-sz*.95,bx,by);
    c.quadraticCurveTo(bx+sz*.5,by-sz*.85,bx+sz*1.25,by-1);
    c.lineWidth=.9;c.strokeStyle=ink(.27);c.stroke();
  }
  c.restore();env.motifRect={x:Math.max(0,x),y:Math.max(0,y),w:990*scale,h:585*scale};
}
function drawBamboo(c: CanvasRenderingContext2D){
  const x=env.W*.19,y=env.H*.79,sc=Math.min(env.H/870,1.22);
  c.save();c.translate(x,y);c.scale(sc,sc);
  let seed=8411;const rand=()=>{seed=(seed*16807)%2147483647;return seed/2147483647};
  const drawLeaf=(ox: number,oy: number,angle: number,len: number,w: number,alpha: number)=>{
    let dx=Math.cos(angle),dy=Math.sin(angle),nx=-dy,ny=dx;
    c.beginPath();c.moveTo(ox,oy);
    c.bezierCurveTo(ox+dx*len*.28+nx*w,oy+dy*len*.28+ny*w,ox+dx*len*.72+nx*w*.28,oy+dy*len*.72+ny*w*.28,ox+dx*len,oy+dy*len);
    c.bezierCurveTo(ox+dx*len*.64-nx*w*.28,oy+dy*len*.64-ny*w*.28,ox+dx*len*.18-nx*w*.20,oy+dy*len*.18-ny*w*.20,ox,oy);
    c.fillStyle=`rgba(19,35,29,${alpha})`;c.fill();
  };
  const stalks=[{x:0,h:330,w:7,lean:-33},{x:80,h:260,w:5.2,lean:15},{x:-62,h:210,w:4.5,lean:18}];
  stalks.forEach((stem: { x: number; h: number; w: number; lean: number; },index: number)=>{
    let point=(t: number)=>({x:stem.x+stem.lean*t*t+Math.sin(t*2.8+index)*7*t,y:-stem.h*t});
    c.beginPath();let p0=point(0);c.moveTo(p0.x,p0.y);for(let j=1;j<=26;j++){let p=point(j/26);c.lineTo(p.x,p.y)}
    c.strokeStyle=`rgba(18,35,28,${.40-index*.06})`;c.lineCap='round';c.lineWidth=stem.w;c.stroke();
    c.beginPath();c.moveTo(stem.x+stem.w*.18,3);let p1=point(.98);c.lineTo(p1.x+stem.w*.12,p1.y);c.strokeStyle='rgba(245,247,240,.12)';c.lineWidth=1;c.stroke();
    for(let j=1;j<7;j++){
      let t=j/7,p=point(t),side=j%2?1:-1;
      brush(c,p.x-stem.w*.64,p.y,p.x+stem.w*.67,p.y+.1,1.15,.28);
      if(j>5)continue;
      let bx=p.x+side*(20+rand()*25),by=p.y-12-rand()*20;
      brush(c,p.x,p.y,bx,by,.85,.36-index*.03);
      let leafCount=3+(j%2);for(let k=0;k<leafCount;k++){
        let f=.24+k*.21,px=lerp(p.x,bx,f),py=lerp(p.y,by,f);
        let dir=k%2===0?1:-1;
        let angle=side*(k%2===0?-.52:-2.5)+(rand()-.5)*.38;
        let len=24+rand()*31;
        drawLeaf(px,py,angle,len,5+rand()*5,.16+rand()*.21-index*.015);
      }
      drawLeaf(bx,by,side>0?-.66:-2.25,30+rand()*25,6,.22);
    }
  });c.restore();env.motifRect={x:x-128*sc,y:y-380*sc,w:300*sc,h:400*sc}
}

return { drawMountain, drawBamboo };
}
