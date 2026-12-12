# 复用 Stage A 的确定性时钟和 GPU 资源跟踪，不创建额外测试框架。
INIT="""(() => {
 let now=0,id=0,seed=1234567;const raf=new Map();
 performance.now=()=>now;
 Math.random=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296};
 window.requestAnimationFrame=fn=>{raf.set(++id,fn);return id};
 window.cancelAnimationFrame=id=>raf.delete(id);
 window.__tick=(steps=1,ms=340)=>{for(let i=0;i<steps;i++){now+=ms;const list=[...raf.values()];raf.clear();for(const fn of list)fn(now)}return raf.size};
 window.__raf=()=>raf.size;
 const proto=WebGL2RenderingContext.prototype;
 const live=new Map();window.__gpu=()=>[...live.values()].reduce((a,s)=>a+s.size,0);
 for(const kind of ['Texture','Framebuffer','Buffer','Program','Shader','VertexArray']){
   const set=new Set();live.set(kind,set);const create=proto['create'+kind],del=proto['delete'+kind];
   proto['create'+kind]=function(...args){const o=create.apply(this,args);if(o)set.add(o);return o};
   proto['delete'+kind]=function(o){set.delete(o);return del.call(this,o)};
 }
})();"""
def tick(page,n):
    # 分批提交，避免软件 GPU 被同步命令淹没。
    for i in range(0,n,10): page.evaluate('(n)=>__tick(n)',min(10,n-i))

