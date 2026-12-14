import type { InkRuntime } from "../types";
// 实例依赖由 env 注入。
import { clamp, glyphOpacity, smooth, motifOpacity } from "../math";
export function createFluid(env: InkRuntime): import("../types").InkRenderer {
class InkFluid{
 [key: string]: any;
 declare gl: any;
 declare programs: Record<string, {p: any;uniforms: Record<string, any>}>;
 declare last: number;
 declare milliseconds: number;
 declare nextBlob: number;
 declare width: number;
 declare height: number;
 declare resources: any[];
 declare vao: any;
 declare glyphTex: any;
 private uploaded=-1;
 declare motifTex: any;
 declare sw: number;
 declare sh: number;
 declare dw: number;
 declare dh: number;
 declare simTex: number[];
 declare dyeTex: number[];
 declare velocity: { read: { texture: any; fbo: any; w: number; h: any; }; write: { texture: any; fbo: any; w: number; h: any; }; swap(): void; };
 declare pressure: { read: { texture: any; fbo: any; w: number; h: any; }; write: { texture: any; fbo: any; w: number; h: any; }; swap(): void; };
 declare curl: { texture: any; fbo: any; w: number; h: any; };
 declare divergence: { texture: any; fbo: any; w: number; h: any; };
 declare dye: { read: { texture: any; fbo: any; w: number; h: any; }; write: { texture: any; fbo: any; w: number; h: any; }; swap(): void; };
 constructor(){this.gl=env.inkCanvas.getContext('webgl2',{alpha:false,antialias:false,depth:false,stencil:false,preserveDrawingBuffer:true,powerPreference:'high-performance'});if(!this.gl)throw Error('WebGL2 unavailable');let gl=this.gl;gl.getExtension('EXT_color_buffer_float');if(!gl.getExtension('EXT_color_buffer_float'))throw Error('Half float render target unavailable');this.programs={};this.last=performance.now();this.milliseconds=0;this.nextBlob=3400;this.width=0;this.height=0;this.resources=[];try{this.init();this.resize()}catch(error){this.dispose();throw error}}
 track(kind: any,value: any){this.resources.push([kind,value]);return value}
 release(kind: any,value: any){this.gl[kind](value);this.resources=this.resources.filter((item: any)=>item[1]!==value)}
 compile(fragment: any){let gl=this.gl;let vertex=`#version 300 es\nprecision highp float;in vec2 aPosition;out vec2 uv;void main(){uv=aPosition*.5+.5;gl_Position=vec4(aPosition,0.,1.);}`;const sh=(type: any,source: any)=>{let o=this.track("deleteShader",gl.createShader(type));gl.shaderSource(o,source);gl.compileShader(o);if(!gl.getShaderParameter(o,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(o));return o};let p=this.track("deleteProgram",gl.createProgram());gl.attachShader(p,sh(gl.VERTEX_SHADER,vertex));gl.attachShader(p,sh(gl.FRAGMENT_SHADER,fragment));gl.linkProgram(p);if(!gl.getProgramParameter(p,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(p));let uniforms: Record<string, any>={};for(let i=0;i<gl.getProgramParameter(p,gl.ACTIVE_UNIFORMS);i++){let name=gl.getActiveUniform(p,i).name;uniforms[name]=gl.getUniformLocation(p,name)}return{p,uniforms}}
 init(){let gl=this.gl;const common=`#version 300 es\nprecision highp float;in vec2 uv;out vec4 outColor;`;
  const S=(s: any)=>this.compile(common+s);
  this.programs.clear=S(`void main(){outColor=vec4(0.);}`);
  this.programs.advection=S(`uniform sampler2D uSource,uVelocity;uniform float uDt,uDissipation,uDiffusion;uniform vec2 uTexel;void main(){vec2 v=texture(uVelocity,uv).xy;vec2 pos=clamp(uv-uDt*v,vec2(.001),vec2(.999));vec4 d=texture(uSource,pos);vec4 blurred=(texture(uSource,pos+vec2(uTexel.x,0.))+texture(uSource,pos-vec2(uTexel.x,0.))+texture(uSource,pos+vec2(0.,uTexel.y))+texture(uSource,pos-vec2(0.,uTexel.y)))*.25;outColor=mix(d,blurred,uDiffusion)*uDissipation;}`);
  this.programs.splat=S(`uniform sampler2D uSource;uniform vec2 uPoint;uniform vec4 uValue;uniform float uRadius,uAspect,uErase;void main(){vec2 d=uv-uPoint;d.x*=uAspect;float spot=exp(-dot(d,d)/max(uRadius,.000001));vec4 base=texture(uSource,uv);outColor=uErase>0.5?base*max(.0,1.-spot*uValue.x):base+uValue*spot;}`);
  this.programs.curl=S(`uniform sampler2D uVelocity;uniform vec2 uTexel;void main(){float L=texture(uVelocity,uv-vec2(uTexel.x,0.)).y;float R=texture(uVelocity,uv+vec2(uTexel.x,0.)).y;float B=texture(uVelocity,uv-vec2(0.,uTexel.y)).x;float T=texture(uVelocity,uv+vec2(0.,uTexel.y)).x;outColor=vec4(R-L-T+B,0.,0.,1.);}`);
  this.programs.vorticity=S(`uniform sampler2D uVelocity,uCurl;uniform vec2 uTexel;uniform float uDt,uForce;void main(){float L=abs(texture(uCurl,uv-vec2(uTexel.x,0.)).x),R=abs(texture(uCurl,uv+vec2(uTexel.x,0.)).x),B=abs(texture(uCurl,uv-vec2(0.,uTexel.y)).x),T=abs(texture(uCurl,uv+vec2(0.,uTexel.y)).x);vec2 force=vec2(T-B,L-R);force/=length(force)+.0001;force*=texture(uCurl,uv).x*uForce;vec2 v=texture(uVelocity,uv).xy+force*uDt;outColor=vec4(clamp(v,vec2(-1.5),vec2(1.5)),0.,1.);}`);
  this.programs.divergence=S(`uniform sampler2D uVelocity;uniform vec2 uTexel;void main(){vec2 L=texture(uVelocity,uv-vec2(uTexel.x,0.)).xy,R=texture(uVelocity,uv+vec2(uTexel.x,0.)).xy,B=texture(uVelocity,uv-vec2(0.,uTexel.y)).xy,T=texture(uVelocity,uv+vec2(0.,uTexel.y)).xy;outColor=vec4((R.x-L.x+T.y-B.y)*.5,0.,0.,1.);}`);
  this.programs.pressure=S(`uniform sampler2D uPressure,uDivergence;uniform vec2 uTexel;void main(){float L=texture(uPressure,uv-vec2(uTexel.x,0.)).x,R=texture(uPressure,uv+vec2(uTexel.x,0.)).x,B=texture(uPressure,uv-vec2(0.,uTexel.y)).x,T=texture(uPressure,uv+vec2(0.,uTexel.y)).x;float d=texture(uDivergence,uv).x;outColor=vec4((L+R+B+T-d)*.25,0.,0.,1.);}`);
  this.programs.gradient=S(`uniform sampler2D uPressure,uVelocity;uniform vec2 uTexel;void main(){float L=texture(uPressure,uv-vec2(uTexel.x,0.)).x,R=texture(uPressure,uv+vec2(uTexel.x,0.)).x,B=texture(uPressure,uv-vec2(0.,uTexel.y)).x,T=texture(uPressure,uv+vec2(0.,uTexel.y)).x;vec2 v=texture(uVelocity,uv).xy-vec2(R-L,T-B)*.5;outColor=vec4(v,0.,1.);}`);
  this.programs.display=S(`
  uniform sampler2D uDye,uGlyph,uMotif;
  uniform vec2 uResolution;
  uniform float uTime,uDark,uReveal,uGlyphOpacity,uGlyphDirection,uMotifOpacity,uWash,uPainted;
  float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
  float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);}
  float fbm(vec2 p){return .5*noise(p)+.25*noise(p*2.03)+.125*noise(p*4.11)+.0625*noise(p*8.21);}
  void main(){
    vec2 p=uv;float tt=uTime;
    float n1=fbm(p*8.3+vec2(tt*.020,-tt*.012)),n2=fbm(p*14.5+vec2(33.,tt*.013));
    vec2 twist=(vec2(n1,n2)-.5)*.012;
    float d=max(0.,texture(uDye,clamp(p+twist,vec2(0.),vec2(1.))).r);
    float micro=noise(p*uResolution*.16+tt*.043),filament=fbm(p*51.+vec2(tt*.027,0.));
    float density=d*(.87+.16*filament+.12*micro);
    float inkAlpha=(1.-exp(-density*1.72))*.84;
    inkAlpha*=smoothstep(.005,.055,density);
    float paperNoise=hash(floor(p*uResolution*.9))-.5;
    float broad=fbm(p*4.8+vec2(3.7,2.1))-.5;
    vec3 paper=mix(vec3(.975,.969,.954),vec3(.087,.103,.106),uDark);
    paper+=paperNoise*(uDark>.5?.017:.018)+broad*(uDark>.5?.025:.018);
    vec2 edgeDist=min(p,1.-p);paper-=(1.-smoothstep(0.,.32,min(edgeDist.x,edgeDist.y)))*(uDark>.5?-.013:.012);
    vec3 inkColor=mix(vec3(.10,.135,.126),vec3(.67,.74,.715),uDark);
    inkColor+=vec3(.018,.01,-.005)*(micro-.5);
    vec3 color=mix(paper,inkColor,clamp(inkAlpha,0.,.88)*uWash);
    vec2 glyphDistort=(vec2(n1,n2)-.5)*.0018;
    float glyph=texture(uGlyph,clamp(p+glyphDistort,vec2(0.),vec2(1.))).a;
    float bleed=texture(uGlyph,clamp(p+glyphDistort+vec2(2.8,1.6)/uResolution,vec2(0.),vec2(1.))).a*.075;
    float scan=uGlyphDirection>.5?1.-p.y:p.x;
    float wave= (fbm(p*31.+tt*.025)-.5)*.13;
    float reveal=smoothstep(scan-.14+wave,scan+.10+wave,uReveal);
    float calligraphy=clamp(max(glyph*(.84+.20*micro),bleed)*reveal*uGlyphOpacity,0.,1.);
    vec3 calligInk=mix(vec3(.10,.135,.119),vec3(.82,.84,.795),uDark);
    color=mix(color,calligInk,calligraphy*(uDark>.5?.90:.93));
    // 鱼虾的浓淡与留白随关节变形，避免再以屏幕坐标扰动纹理。
    vec4 motif=texture(uMotif,clamp(p+twist*.38*(1.-uPainted),vec2(0.),vec2(1.)));
    // 题字重新显现时，山体仍保持独立的入场进度与浓度。
    float strength=mix(uDark>.5?.73:.68,1.,uPainted);
    color=mix(color,mix(inkColor,motif.rgb,uPainted),motif.a*uMotifOpacity*strength);
    outColor=vec4(color,1.);
  }`);
  gl.disable(gl.DEPTH_TEST);gl.disable(gl.CULL_FACE);gl.disable(gl.BLEND);
  this.vao=this.track("deleteVertexArray",gl.createVertexArray());gl.bindVertexArray(this.vao);let buf=this.track("deleteBuffer",gl.createBuffer());gl.bindBuffer(gl.ARRAY_BUFFER,buf);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,1,-1,-1,1,1,-1,1,1,-1,1]),gl.STATIC_DRAW);for(let p of Object.values(this.programs)){gl.useProgram(p.p);let loc=gl.getAttribLocation(p.p,'aPosition');gl.enableVertexAttribArray(loc);gl.vertexAttribPointer(loc,2,gl.FLOAT,false,0,0)}gl.bindVertexArray(null);
  this.glyphTex=this.makeImageTexture();this.motifTex=this.makeImageTexture();
 }
 makeImageTexture(){let gl=this.gl,t=this.track("deleteTexture",gl.createTexture());gl.bindTexture(gl.TEXTURE_2D,t);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,1,1,0,gl.RGBA,gl.UNSIGNED_BYTE,new Uint8Array([0,0,0,0]));return t}
 upload(tex: any,source: any){let gl=this.gl;gl.bindTexture(gl.TEXTURE_2D,tex);gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,true);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,source);gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,false)}
 makeFBO(w: number,h: any){let gl=this.gl,tex=this.track("deleteTexture",gl.createTexture());gl.bindTexture(gl.TEXTURE_2D,tex);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA16F,w,h,0,gl.RGBA,gl.HALF_FLOAT,null);let fbo=this.track("deleteFramebuffer",gl.createFramebuffer());gl.bindFramebuffer(gl.FRAMEBUFFER,fbo);gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,tex,0);if(gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE)throw Error('Floating point framebuffer incomplete');return{texture:tex,fbo,w,h}}
 makeDouble(w: number,h: any){let a=this.makeFBO(w,h),b=this.makeFBO(w,h);return{read:a,write:b,swap(){let t=this.read;this.read=this.write;this.write=t}}}
 destroy(obj: any){if(!obj)return;let gl=this.gl;for(let f of obj.read?[obj.read,obj.write]:[obj]){this.release("deleteTexture",f.texture);this.release("deleteFramebuffer",f.fbo)}}
 resize(){let gl=this.gl;let width=Math.max(1,Math.round(env.W*env.dpr)),height=Math.max(1,Math.round(env.H*env.dpr));env.inkCanvas.width=width;env.inkCanvas.height=height;this.width=width;this.height=height;let aspect=env.W/env.H;let sim=clamp(Math.floor(Math.min(env.W,env.H)*.16),94,172),dy=clamp(Math.floor(Math.min(env.W,env.H)*.75),330,768);if(env.W<700){sim=112;dy=450}sim=Math.max(32,Math.round(sim*env.qualityScale));dy=Math.max(100,Math.round(dy*env.qualityScale));let sw=Math.max(2,Math.round(sim*aspect)),sh=sim,dw=Math.round(dy*aspect),dh=dy;
   for(let key of ['velocity','dye','pressure','curl','divergence'])this.destroy(this[key]);
   this.sw=sw;this.sh=sh;this.dw=dw;this.dh=dh;this.simTex=[1/sw,1/sh];this.dyeTex=[1/dw,1/dh];
   this.velocity=this.makeDouble(sw,sh);this.pressure=this.makeDouble(sw,sh);this.curl=this.makeFBO(sw,sh);this.divergence=this.makeFBO(sw,sh);this.dye=this.makeDouble(dw,dh);
   this.clear();this.upload(this.glyphTex,env.ctxGlyph);env.dirtyGlyph=false;this.uploaded=-1;
   if(env.state.motifKind!=='舟'){this.addCloud(.18,.66,1.0);this.addCloud(.80,.29,.80);this.addCloud(.11,.26,.56);}this.last=performance.now();
 }
 clear(){let gl=this.gl;gl.clearColor(0,0,0,0);for(let key of ['velocity','dye','pressure','curl','divergence']){let o=this[key];if(!o)continue;for(let f of o.read?[o.read,o.write]:[o]){gl.bindFramebuffer(gl.FRAMEBUFFER,f.fbo);gl.viewport(0,0,f.w,f.h);gl.clear(gl.COLOR_BUFFER_BIT)}}gl.bindFramebuffer(gl.FRAMEBUFFER,null)}
 use(prog: any,target: any,uniforms: Record<string, any>={}){let gl=this.gl;gl.useProgram(prog.p);gl.bindFramebuffer(gl.FRAMEBUFFER,target?target.fbo:null);gl.viewport(0,0,target?target.w:env.inkCanvas.width,target?target.h:env.inkCanvas.height);for(let [key,val] of Object.entries(uniforms)){let loc=prog.uniforms[key];if(loc===undefined||loc===null)continue;if(val&&val.tex){gl.activeTexture(gl.TEXTURE0+val.unit);gl.bindTexture(gl.TEXTURE_2D,val.tex);gl.uniform1i(loc,val.unit)}else if(Array.isArray(val)){if(val.length===2)gl.uniform2f(loc,...val);else if(val.length===4)gl.uniform4f(loc,...val)}else gl.uniform1f(loc,val)}gl.bindVertexArray(this.vao);gl.drawArrays(gl.TRIANGLES,0,6);gl.bindVertexArray(null)}
 tex(t: any,unit: any){return{tex:t.texture??t,unit}}
 splat(target: any,x: number,y: number,value: any,radius: number,erase: boolean=false){let o=this[target];this.use(this.programs.splat,o.write,{uSource:this.tex(o.read,0),uPoint:[x,y],uValue:value,uRadius:radius,uAspect:env.W/env.H,uErase:+erase});o.swap()}
 addEventInk(x: number,y: number){this.splat('dye',x,y,[.45*env.state.density,0,0,0],.0040);this.splat('velocity',x,y,[.065,-.04,0,0],.006);}
 addCloud(x: number,y: number,intensity: number=1){let a=env.W/env.H,density=env.state.density;for(let i=0;i<5;i++){let angle=Math.random()*Math.PI*2,r=i===0?0:Math.random()*.065,x1=clamp(x+Math.cos(angle)*r/a,.015,.985),y1=clamp(y+Math.sin(angle)*r,.015,.985);
    let ink=(i===0?.92:.22+Math.random()*.35)*density*intensity;let size=i===0?.0072:.0017+Math.random()*.0032;
    this.splat('dye',x1,y1,[ink,0,0,0],size);
    this.splat('velocity',x1,y1,[(Math.random()-.5)*(.12+env.state.flow*.12),(.015+Math.random()*.1)*((i%2)?1:-1),0,0],size*2.5)
  }}
 disturbance(x: number,y: number,dx: number,dy: number,drag: any){let vx=clamp(dx/env.W*22,-1.7,1.7),vy=clamp(-dy/env.H*22,-1.7,1.7);let strength=clamp(Math.sqrt(dx*dx+dy*dy)/45,.04,.8);this.splat('velocity',x,y,[vx,vy,0,0],drag?.0037:.0021);this.splat('dye',x,y,[Math.min(.95,strength*.78),0,0,0],drag?.0037:.0020,true)}
 step(dt: number,time: number){if(env.dirtyGlyph){this.upload(this.glyphTex,env.ctxGlyph);env.dirtyGlyph=false}if(env.verse.source&&this.uploaded!==env.verse.version){this.upload(this.motifTex,env.verse.source);this.uploaded=env.verse.version}
  let P=this.programs;
  this.use(P.curl,this.curl,{uVelocity:this.tex(this.velocity.read,0),uTexel:this.simTex});
  this.use(P.vorticity,this.velocity.write,{uVelocity:this.tex(this.velocity.read,0),uCurl:this.tex(this.curl,1),uTexel:this.simTex,uDt:dt,uForce:clamp(env.state.flow*17,1.0,17)});this.velocity.swap();
  this.use(P.divergence,this.divergence,{uVelocity:this.tex(this.velocity.read,0),uTexel:this.simTex});
  for(let i=0;i<13;i++){this.use(P.pressure,this.pressure.write,{uPressure:this.tex(this.pressure.read,0),uDivergence:this.tex(this.divergence,1),uTexel:this.simTex});this.pressure.swap()}
  this.use(P.gradient,this.velocity.write,{uPressure:this.tex(this.pressure.read,0),uVelocity:this.tex(this.velocity.read,1),uTexel:this.simTex});this.velocity.swap();
  this.use(P.advection,this.velocity.write,{uSource:this.tex(this.velocity.read,0),uVelocity:this.tex(this.velocity.read,1),uDt:dt,uDissipation:Math.exp(-dt*.32),uDiffusion:0,uTexel:this.simTex});this.velocity.swap();
  this.use(P.advection,this.dye.write,{uSource:this.tex(this.dye.read,0),uVelocity:this.tex(this.velocity.read,1),uDt:dt,uDissipation:Math.exp(-dt*(.085+(.50-env.state.density)*.09)),uDiffusion:clamp(dt*.10,.001,.017),uTexel:this.dyeTex});this.dye.swap();
  let age=(time-env.state.createTime)/1000;
  if(env.state.phrase||env.explicitMotif){env.state.progress=clamp(age/3.2,0,1);env.state.progress=smooth(env.state.progress);env.state.opacity=glyphOpacity(age, env.state.dark && !!env.verse.lotusFish);if(age>2.8)env.setStatus('字在水中，墨在风里')}
  const overlay = !!env.verse.lotusArt || env.state.motifKind === '竹' || env.state.motifKind === '梅' || env.state.motifKind === '马';
  const painted = env.state.motifKind === '鱼' || env.state.motifKind === '虾';
  this.use(P.display,null,{uDye:this.tex(this.dye.read,0),uGlyph:this.tex(this.glyphTex,1),uMotif:this.tex(this.motifTex,2),uResolution:[env.W,env.H],uTime:time/1000,uDark:+env.state.dark,uReveal:env.state.progress,uGlyphOpacity:env.state.opacity,uGlyphDirection:env.glyphDirection,uPainted:+painted,uWash:env.state.motifKind === '山' ? (env.state.dark ? .14 : .18) : overlay ? .22 : env.verse.lotusFish ? .25 : painted && !env.verse.lotus ? .32 : 1,uMotifOpacity:env.verse.source ? (env.verse.reduced?1:motifOpacity((time-env.state.motifCreateTime)/1000))*.94 : 0});
  if(env.state.auto&&env.state.motifKind!=='舟'&&time>this.nextBlob){let onLeft=Math.random()>.5,x=onLeft?.07+Math.random()*.29:.69+Math.random()*.26,y=.18+Math.random()*.61;this.addCloud(x,y,.55+Math.random()*.35);this.nextBlob=time+3600+Math.random()*2700}
 }
 dispose(){let gl=this.gl;if(!gl)return;
 for(const item of this.resources){const [kind,value]=item;gl[kind](value)}
 this.resources.length=0;gl.getExtension('WEBGL_lose_context')?.loseContext();
 }
}

return new InkFluid();
}
