import type { InkRuntime } from "../types";
// 实例依赖由 env 注入。
import { clamp, glyphOpacity, smooth, motifOpacity } from "../math";
export function createFallback(env: InkRuntime) {
class InkFallback{
 declare ctx: CanvasRenderingContext2D;
 declare wash: HTMLCanvasElement;
 declare wctx: CanvasRenderingContext2D;
 declare particles: any[];
 declare last: number;
 declare frameNo: number;
 declare seed: number;
 declare sprite: HTMLCanvasElement;
 declare scale: number;
 constructor(){env.inkCanvas.style.display='none';env.fallbackCanvas.style.display='block';this.ctx=env.fallbackCanvas.getContext('2d')!;this.wash=document.createElement('canvas');this.wctx=this.wash.getContext('2d')!;this.particles=[];this.last=0;this.frameNo=0;this.seed=Math.random()*1000;this.sprite=this.createSprite();this.resize();this.addCloud(.21,.64);this.addCloud(.78,.35,.85);}
 createSprite(){const p=document.createElement('canvas');p.width=p.height=144;const c=p.getContext('2d')!;let g=c.createRadialGradient(71,72,1,72,72,71);g.addColorStop(0,'rgba(18,29,27,.96)');g.addColorStop(.18,'rgba(19,32,29,.73)');g.addColorStop(.50,'rgba(24,34,29,.31)');g.addColorStop(.80,'rgba(24,34,29,.055)');g.addColorStop(1,'rgba(24,34,29,0)');c.fillStyle=g;c.fillRect(0,0,144,144);return p}
 resize(){env.fallbackCanvas.width=Math.round(env.W*env.dpr);env.fallbackCanvas.height=Math.round(env.H*env.dpr);this.ctx.setTransform(env.dpr,0,0,env.dpr,0,0);this.scale=.73*env.qualityScale;this.wash.width=Math.max(1,Math.round(env.W*this.scale));this.wash.height=Math.max(1,Math.round(env.H*this.scale));this.wctx.setTransform(this.scale,0,0,this.scale,0,0);this.particles=[]}
 clear(){this.particles=[];this.wctx.save();this.wctx.setTransform(1,0,0,1,0,0);this.wctx.clearRect(0,0,this.wash.width,this.wash.height);this.wctx.restore()}
 addCloud(x: number,y: number,intensity: number=1){const c=this.wctx,px=x*env.W,py=(1-y)*env.H;let r=75+Math.random()*42;
  c.save();c.globalAlpha=.18*intensity*env.state.density/.64;c.drawImage(this.sprite,px-r*.95,py-r*.93,r*2.2,r*2.0);
  c.globalAlpha=.10*intensity;c.drawImage(this.sprite,px-r*1.55,py-r*.3,r*1.5,r*.83);c.restore();
  const count=Math.floor(235*intensity);
  for(let i=0;i<count;i++){let a=Math.random()*Math.PI*2,pow=Math.pow(Math.random(),.68);let rad=4+pow*77;
   let twist=(i%2===0?1:-1)*(.03+Math.random()*.15);
   this.particles.push({x:px+Math.cos(a)*rad,y:py+Math.sin(a)*rad,ox:px,oy:py,vx:-Math.sin(a)*twist+(Math.random()-.5)*.23,vy:Math.cos(a)*twist+(Math.random()-.5)*.26,age:0,life:170+Math.random()*285,size:.45+Math.random()*1.85,op:(.018+Math.random()*.10)*intensity,phase:Math.random()*6.28})
  }
 }
 addEventInk(x: number,y: number){this.addCloud(x,y,.35)}
 disturbance(x: number,y: number,dx: number,dy: number){let px=x*env.W,py=(1-y)*env.H,r=85+Math.hypot(dx,dy)*.9;
  for(let p of this.particles){let d=Math.hypot(p.x-px,p.y-py);if(d<r){let f=1-d/r;p.vx+=clamp(dx*.055,-4,4)*f;p.vy+=clamp(dy*.055,-4,4)*f;p.age+=5*f}}
  const c=this.wctx;c.save();c.globalCompositeOperation='destination-out';let g=c.createRadialGradient(px,py,1,px,py,r);g.addColorStop(0,'rgba(0,0,0,.32)');g.addColorStop(.38,'rgba(0,0,0,.16)');g.addColorStop(1,'rgba(0,0,0,0)');c.fillStyle=g;c.fillRect(px-r,py-r,r*2,r*2);c.restore()
 }
 step(_dt: any,now: number){
  let c=this.ctx,w=this.wctx;this.frameNo++;
  if(this.frameNo%2===0){w.save();w.setTransform(1,0,0,1,0,0);w.globalCompositeOperation='destination-out';w.fillStyle='rgba(0,0,0,.032)';w.fillRect(0,0,this.wash.width,this.wash.height);w.restore()}
  // 每一个墨粒沿缓慢变化的卷曲速度场行进，留下极细的水痕。
  const t=now*.001;env.animateMotif(now);
  for(let i=0;i<this.particles.length;i++){
   let p=this.particles[i];let ox=p.x,oy=p.y;
   let angle=Math.sin(p.y*.013+Math.cos(p.x*.005+t*.13)*2.2+t*.10)+Math.cos(p.x*.010-p.y*.006-t*.12);
   let flow=env.state.flow*.042;
   p.vx=p.vx*.985+Math.cos(angle*1.65)*flow;
   p.vy=p.vy*.985+Math.sin(angle*1.65)*flow;
   p.x+=p.vx;p.y+=p.vy;p.age++;
   const fade=Math.pow(clamp(1-p.age/p.life,0,1),.92);
   if(fade<=.001)continue;
   w.save();w.strokeStyle=`rgba(22,33,30,${p.op*fade*.46})`;w.lineWidth=p.size;w.lineCap='round';w.beginPath();w.moveTo(ox,oy);w.lineTo(p.x,p.y);w.stroke();w.restore();
   if(i%19===0&&this.frameNo%4===0){w.save();w.globalAlpha=.022*fade;let radius=13+p.size*11;w.drawImage(this.sprite,p.x-radius,p.y-radius,radius*2,radius*2);w.restore()}
  }
  if(this.frameNo%15===0)this.particles=this.particles.filter((p: any)=>p.age<p.life&&p.x>-90&&p.y>-90&&p.x<env.W+90&&p.y<env.H+90);
  const overlay = !!env.pondScene?.lotusRain || env.state.motifKind === '竹' || env.state.motifKind === '梅' || env.state.motifKind === '马';
  c.save();c.fillStyle=env.state.dark?'#171c1d':'#f8f6f0';c.fillRect(0,0,env.W,env.H);c.globalAlpha=(env.state.dark?.75:.92)*(env.pondScene?.lotusFish || env.state.motifKind==='虾' ? .35 : env.state.motifKind === '山' ? .23 : overlay ? .5 : 1);c.filter=env.state.dark?'invert(1) blur(1.2px)':'blur(1.2px)';c.drawImage(this.wash,0,0,env.W,env.H);c.filter='none';c.restore();
  if(env.state.auto&&env.state.motifKind!=='舟'&&now-this.last>4300){this.addCloud(Math.random()>.5?.16+Math.random()*.17:.76+Math.random()*.13,.20+Math.random()*.56,.63);this.last=now}
  if(env.state.phrase||env.explicitMotif){let d=(now-env.state.createTime)/1000;env.state.progress=smooth(clamp(d/3.2,0,1));env.state.opacity=glyphOpacity(d, env.state.dark && !!env.pondScene?.lotusFish);if(d>2.8)env.setStatus('字在水中，墨在风里');
   if (!overlay) {
     c.save();c.globalAlpha=motifOpacity((now-env.state.motifCreateTime)/1000)*.90;c.filter=env.state.dark && env.state.motifKind!=='鱼' && env.state.motifKind!=='虾'?'grayscale(1) invert(1)':'none';c.drawImage(env.ctxMotif,0,0,env.W,env.H);c.restore();
   }
   c.save();c.globalAlpha=env.state.opacity*.84;c.filter=env.state.dark?'brightness(0) invert(.88)':'brightness(0)';
   c.beginPath();if(env.glyphDirection>0.5)c.rect(0,0,env.W,env.H*env.state.progress+.1);else c.rect(0,0,env.W*env.state.progress+.1,env.H);c.clip();c.drawImage(env.ctxGlyph,0,0,env.W,env.H);c.restore();
  }
 }
 dispose(){this.clear();this.wash.width=this.wash.height=this.sprite.width=this.sprite.height=0}
}

return new InkFallback();
}
