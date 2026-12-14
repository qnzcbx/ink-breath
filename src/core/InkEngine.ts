import type {
  EngineState,
  InkEngineOptions,
  InkFonts,
  InkRenderer,
  Motif,
  Theme,
  InkConfiguration,
  InkStats,
} from './types';
import { clamp } from './math';
import { resolveScene } from './SceneResolver';
import { stacked } from './sceneLayout';
import { createCalligraphy } from './calligraphy/Calligraphy';
import { VerseBridge } from './scenery/VerseBridge';
import { createFluid } from './renderers/WebGLFluid';
import { createFallback } from './renderers/CanvasFallback';

const makeCanvas = () => document.createElement('canvas');
const context2d = (c: HTMLCanvasElement) => {
  const ctx = c.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D unavailable');
  return ctx;
};
type Rect = { x: number; y: number; w: number; h: number } | null;
// 同一静态宿主可挂载多个实例；最后一个退出时才归还定位样式。
const positioning = new WeakMap<HTMLElement, { count: number; value: string; priority: string }>();
function positionHost(host: HTMLElement): () => void {
  let record = positioning.get(host);
  if (
    !record &&
    getComputedStyle(host).position === 'static' &&
    host !== document.body &&
    host !== document.documentElement
  ) {
    record = {
      count: 0,
      value: host.style.getPropertyValue('position'),
      priority: host.style.getPropertyPriority('position'),
    };
    positioning.set(host, record);
    host.style.position = 'relative';
  }
  if (!record) return () => {};
  record.count++;
  return () => {
    if (--record.count) return;
    if (host.style.position === 'relative') {
      if (record.value) host.style.setProperty('position', record.value, record.priority);
      else host.style.removeProperty('position');
    }
    positioning.delete(host);
  };
}

export class InkEngine {
  private readonly host: HTMLElement;
  private readonly root = document.createElement('div');
  private readonly abort = new AbortController();
  private readonly observer: ResizeObserver;
  private renderer!: InkRenderer;
  private backend: 'webgl' | 'canvas' = 'canvas';
  private motif: Motif = 'auto';
  private cleared = false;
  private scene: string | undefined;
  private disposed = false;
  private paused = false;
  private raf = 0;
  private last = 0;
  private time = 0;
  private pointer: { x: number; y: number; at: number } | null = null;
  private down: { x: number; y: number; at: number; onScenery: boolean } | null = null;
  private glyphRevision = 0;
  private calligraphy;
  private readonly verse: VerseBridge;
  private env;
  private readonly releasePosition: () => void;

  constructor(options: InkEngineOptions) {
    this.host = options.container;
    const state: EngineState = {
      dark: options.theme === 'dark',
      auto: options.autoInk ?? true,
      motif: true,
      vertical: true,
      density: 0.64,
      flow: 0.55,
      phrase: '',
      progress: 0,
      opacity: 0,
      createTime: 0,
      motifCreateTime: 0,
      textLayout: options.textLayout ?? 'original',
      motifKind: '',
      liveText: '墨色正在呼吸',
    };
    const ctxGlyph = makeCanvas(),
      inkCanvas = makeCanvas(),
      fallbackCanvas = makeCanvas();
    this.verse = new VerseBridge(this.root, options);
    this.env = {
      W: 0,
      H: 0,
      dpr: 1,
      state,
      ctxGlyph,
      glyphCtx: context2d(ctxGlyph),
      verse: this.verse,
      inkCanvas,
      fallbackCanvas,
      dirtyGlyph: true,
      glyphDirection: 1,
      glyphRect: null as Rect,
      explicitMotif: false,
      qualityScale: options.quality === 'low' ? 0.5 : options.quality === 'medium' ? 0.75 : 1,
      setStatus: (text: string) => {
        if (state.liveText === text) return;
        state.liveText = text;
        this.host.dispatchEvent(new CustomEvent('ink-status', { detail: text }));
      },
    };
    this.releasePosition = positionHost(this.host);
    // 静态宿主临时建立定位上下文，图层不挤占已有内容；body/html 样式不改动。
    Object.assign(this.root.style, {
      position: getComputedStyle(this.host).position === 'static' ? 'relative' : 'absolute',
      inset: '0',
      width: '100%',
      height: '100%',
      overflow: 'hidden',
      pointerEvents: 'none',
      isolation: 'isolate',
    });
    this.root.className = 'ink-breath-root';
    [inkCanvas, fallbackCanvas].forEach((canvas, i) => {
      canvas.className = 'ink-breath-layer';
      canvas.setAttribute('aria-hidden', 'true');
      Object.assign(canvas.style, {
        position: 'absolute',
        inset: '0',
        width: '100%',
        height: '100%',
        display: i === 1 ? 'none' : 'block',
        pointerEvents: 'none',
        zIndex: '0',
      });
      this.root.append(canvas);
    });
    this.host.prepend(this.root);
    this.calligraphy = createCalligraphy(this.env, options.fonts);
    this.resize();
    try {
      this.renderer = options.renderer === 'canvas' ? createFallback(this.env) : createFluid(this.env);
      this.backend = options.renderer === 'canvas' ? 'canvas' : 'webgl';
    } catch (error) {
      if (options.renderer === 'webgl') {
        this.verse.destroy();
        this.root.remove();
        this.releasePosition();
        throw error;
      }
      this.renderer = createFallback(this.env);
    }
    this.setTheme(options.theme ?? 'light');
    this.observer = new ResizeObserver(() => this.resize());
    this.observer.observe(this.host);
    this.bindEvents(options.interactive ?? true);
    this.resume();
  }

  setFonts(fonts?: InkFonts): void {
    if (this.disposed) return;
    this.calligraphy.setFonts(fonts);
    this.refreshTextFont();
  }
  private refreshTextFont(): void {
    const { phrase } = this.env.state;
    const revision = ++this.glyphRevision;
    this.calligraphy.createGlyph(phrase);
    if (!phrase || !document.fonts) return;
    void this.calligraphy.loadFonts(phrase).then((results) => {
      const loaded = results.some((result) => result.status === 'fulfilled' && result.value.length);
      // 字体就绪只重建当前字形纹理，保留显现时间、湖面和渲染器。
      if (loaded && !this.disposed && revision === this.glyphRevision && phrase === this.env.state.phrase) {
        this.calligraphy.createGlyph(phrase);
      }
    });
  }

  setText(text: string): void {
    if (this.disposed) return;
    this.cleared = false;
    this.env.explicitMotif = this.motif !== 'auto' && this.motif !== 'none';
    const s = this.env.state;
    s.phrase = [...text.trim()].slice(0, 28).join('');
    s.createTime = this.time;
    s.progress = s.opacity = 0;
    const sceneChanged = this.createMotif();
    this.refreshTextFont();
    this.env.setStatus(s.phrase ? '笔墨正在凝聚' : '墨色正在呼吸');
    if (s.phrase && this.scene !== '舟') {
      this.renderer.addEventInk(0.8, 0.5);
      if (sceneChanged && s.motifKind) this.renderer.addEventInk(0.25, 0.73);
    }
  }
  setMotif(motif: Motif): void {
    if (this.disposed) return;
    this.cleared = false;
    this.motif = motif;
    this.env.explicitMotif = motif !== 'auto' && motif !== 'none';
    this.env.state.createTime = this.time;
    if (this.createMotif()) this.calligraphy.createGlyph(this.env.state.phrase);
  }
  setTheme(theme: Theme): void {
    if (this.disposed) return;
    if (this.env.state.dark !== (theme === 'dark')) {
      this.env.state.dark = theme === 'dark';
      this.verse.theme(theme);
    }
  }
  // 可选画法控制，用于忠实保留原 Demo 的浓度、流动和书法开关。
  configure(settings: InkConfiguration): void {
    if (this.disposed) return;
    const { bamboo, ...general } = settings;
    Object.assign(this.env.state, general);
    if (bamboo) this.verse.configure(bamboo);
    this.env.state.density = clamp(this.env.state.density, 0.2, 1);
    this.env.state.flow = clamp(this.env.state.flow, 0, 1);
    const changed = settings.motif !== undefined && this.createMotif();
    if (changed || settings.vertical !== undefined || settings.textLayout !== undefined)
      this.calligraphy.createGlyph(this.env.state.phrase);
  }
  resize(): void {
    if (this.disposed) return;
    // clientWidth/Height 排除边框，使用宿主的局部 CSS 像素。
    const W = Math.max(1, this.host.clientWidth),
      H = Math.max(1, this.host.clientHeight);
    const dpr = Math.min(devicePixelRatio || 1, 1.55);
    if (W === this.env.W && H === this.env.H && dpr === this.env.dpr) return;
    Object.assign(this.env, { W, H, dpr });

    const { ctxGlyph, glyphCtx } = this.env;
    ctxGlyph.width = Math.round(W * dpr);
    ctxGlyph.height = Math.round(H * dpr);
    glyphCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.calligraphy.createGlyph(this.env.state.phrase);
    this.verse.resize(W, H, dpr);
    this.root.dataset.layout = stacked(W, H) || (this.scene === '舟' && W <= 1024) ? 'stacked' : 'wide';
    this.renderer?.resize();
  }
  /** x/y 为容器局部 0..1 坐标；原点在左上角。 */
  dropInk(x = 0.28, y = 0.4, intensity = 1): void {
    if (!this.disposed) this.renderer.addCloud(clamp(x, 0, 1), 1 - clamp(y, 0, 1), intensity);
  }
  clear(): void {
    if (this.disposed) return;
    this.renderer.clear();
    this.cleared = true;
    this.env.explicitMotif = false;
    this.env.state.phrase = '';
    this.env.state.progress = this.env.state.opacity = 0;
    this.calligraphy.createGlyph('');
    this.createMotif();
    this.env.setStatus('墨色正在呼吸');
  }
  pause(): void {
    this.paused = true;
    this.stop();
  }
  resume(): void {
    if (this.disposed) return;
    this.paused = false;
    if (!document.hidden && !this.raf) {
      this.last = performance.now();
      this.raf = requestAnimationFrame(this.frame);
    }
  }
  destroy(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.stop();
    this.abort.abort();
    this.observer.disconnect();
    this.verse.destroy();
    this.renderer.dispose();
    this.root.remove();
    this.releasePosition();
    for (const c of [this.env.ctxGlyph, this.env.inkCanvas, this.env.fallbackCanvas]) c.width = c.height = 0;
    this.pointer = this.down = null;
  }
  // 只读诊断快照，不暴露内部画布或可变状态。
  get stats(): InkStats {
    const s = this.env.state;
    return {
      renderer: this.backend,
      dimensions: [this.env.W, this.env.H],
      phrase: s.phrase,
      motif: s.motifKind,
      lotus: this.verse.lotus,
      rain: this.verse.rain,
      progress: s.progress,
      time: this.time,
      paused: this.paused,
      destroyed: this.disposed,
    };
  }
  private stop(): void {
    cancelAnimationFrame(this.raf);
    this.raf = 0;
    this.resetPointer();
  }
  private resetPointer(): void {
    this.pointer = this.down = null;
    this.verse.pointer('cancel');
  }
  private frame = (now: number): void => {
    this.raf = 0;
    if (this.disposed || this.paused || document.hidden) return;
    const elapsed = Math.max(0, now - this.last);
    this.last = now;
    this.time += elapsed;
    this.verse.frame(this.time);
    if (!this.verse.standalone) {
      this.renderer.step(Math.min(elapsed / 1000, 0.032), this.time);
    }
    this.raf = requestAnimationFrame(this.frame);
  };
  private createMotif(): boolean {
    const e = this.env,
      s = e.state;
    const text = s.motif && !this.cleared ? resolveScene(s.phrase, this.motif) : '';
    if (text === this.scene && (!text || this.verse.id !== 'none')) return false;
    this.resetPointer();
    this.scene = text;
    s.motifCreateTime = this.time;
    s.motifKind = text[0] ?? '';
    this.verse.select(text, this.time);
    if (text === '舟') this.renderer.clear();
    this.root.dataset.layout = stacked(e.W, e.H) || (text === '舟' && e.W <= 1024) ? 'stacked' : 'wide';
    this.root.toggleAttribute('data-lotus-fish', this.verse.lotusFish);
    this.root.toggleAttribute('data-shrimp', text === '虾');
    this.root.toggleAttribute('data-fish', text === '鱼');
    return true;
  }
  private eraseGlyph(x: number, y: number, radius: number): void {
    const e = this.env;
    if (!e.state.phrase) return;
    const c = e.glyphCtx,
      g = c.createRadialGradient(x, y, 2, x, y, radius);
    g.addColorStop(0, 'rgba(0,0,0,.75)');
    g.addColorStop(0.45, 'rgba(0,0,0,.42)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    c.save();
    c.globalCompositeOperation = 'destination-out';
    c.fillStyle = g;
    c.fillRect(x - radius, y - radius, radius * 2, radius * 2);
    c.restore();
    e.dirtyGlyph = true;
  }
  private bindEvents(interactive: boolean): void {
    const signal = this.abort.signal;
    document.addEventListener(
      'visibilitychange',
      () => {
        if (document.hidden) this.stop();
        else if (!this.paused) this.resume();
      },
      { signal },
    );
    const reset = () => this.resetPointer();
    window.addEventListener('blur', reset, { signal });
    // 屏幕 DPR 可变化，尺寸仍由宿主决定。
    window.addEventListener('resize', () => this.resize(), { signal });
    if (!interactive) return;
    const point = (event: PointerEvent) => {
      const r = this.host.getBoundingClientRect();
      return {
        x: ((event.clientX - r.left) * this.host.offsetWidth) / (r.width || 1) - this.host.clientLeft,
        y: ((event.clientY - r.top) * this.host.offsetHeight) / (r.height || 1) - this.host.clientTop,
        at: this.time,
      };
    };
    const blocked = (event: PointerEvent) =>
      this.disposed ||
      this.paused ||
      document.hidden ||
      (event.target instanceof Element &&
        !!event.target.closest('button,input,select,textarea,a,[data-ink-ignore],.settings,.searchbox'));
    this.host.addEventListener(
      'pointerdown',
      (event) => {
        if (blocked(event)) return;
        const p = point(event);
        this.pointer = p;
        const pond = this.verse.lotusFish || this.verse.rain;
        this.down = { ...p, onScenery: this.verse.pointer('down', p.x, p.y, pond ? 8 : 0, pond ? 9 : 0) };
      },
      { signal },
    );
    this.host.addEventListener(
      'pointerup',
      (event) => {
        const p = point(event);
        if (
          !blocked(event) &&
          !this.verse.standalone &&
          this.down &&
          !this.down.onScenery &&
          Math.hypot(p.x - this.down.x, p.y - this.down.y) < 7 &&
          p.at - this.down.at < 500
        ) {
          this.dropInk(p.x / this.env.W, p.y / this.env.H, 0.52);
        }
        this.verse.pointer('up', p.x, p.y);
        this.pointer = this.down = null;
      },
      { signal },
    );
    this.host.addEventListener(
      'pointermove',
      (event) => {
        if (blocked(event)) {
          this.pointer = null;
          this.verse.pointer('cancel');
          return;
        }
        const p = point(event),
          old = this.pointer;
        if (!old && (this.scene === '梅' || this.env.state.motifKind === '鱼'))
          this.verse.pointer('move', p.x, p.y);
        if (old) {
          const dx = p.x - old.x,
            dy = p.y - old.y,
            dist = Math.hypot(dx, dy);
          const onScenery = dist > 0 && this.verse.pointer('move', p.x, p.y, dx, dy);
          if (dist > 1.2 && !this.verse.standalone) {
            if (!onScenery)
              this.renderer.disturbance(p.x / this.env.W, 1 - p.y / this.env.H, dx, dy, !!this.down);

            if (dist > 4) {
              this.eraseGlyph(p.x, p.y, clamp(34 + dist * 0.8, 44, 92));
            }
          }
        }
        this.pointer = p;
      },
      { signal },
    );
    this.host.addEventListener(
      'pointerleave',
      () => {
        this.verse.pointer('leave');
        this.pointer = this.down = null;
      },
      { signal },
    );
    this.host.addEventListener('pointercancel', reset, { signal });
  }
}
