import { ControlledVerse, type Contact } from 'ink-verse/adapter';
import type { Motif } from 'ink-verse';
import type { BambooOptions, InkEngineOptions, Theme } from '../types';

const ids: Record<string, Motif> = {
  山: 'mountain',
  竹: 'bamboo',
  梅: 'plum',
  马: 'horse',
  舟: 'boat',
  虾: 'shrimp',
  鱼: 'fish',
  鱼荷: 'lotus-fish',
  荷雨: 'lotus-rain',
  荷: 'lotus',
  雨: 'rain',
};

// One host clock. Only the mask and painted swimmers enter the fluid compositor.
export class VerseBridge {
  private host = document.createElement('div');
  private comparison = document.createElement('div');
  private engine: ControlledVerse;
  private motion = matchMedia('(prefers-reduced-motion: reduce)');
  private generation = 0;
  private pending = false;
  private born = 0;
  private last = -Infinity;
  private interval: number;
  private bamboo: BambooOptions;
  private dark: boolean;
  private width = 0;
  private height = 0;
  private revision = 0;
  id: Motif = 'none';
  ready: Promise<void>;
  source?: HTMLCanvasElement;
  get version() {
    return this.revision;
  }
  get layers() {
    return this.engine.layers;
  }
  get lotusFish() {
    return this.id === 'lotus-fish';
  }
  get lotusArt() {
    return this.id === 'lotus' || this.id === 'lotus-rain';
  }
  get lotus() {
    return this.lotusArt || this.lotusFish;
  }
  get rain() {
    return this.id === 'rain' || this.id === 'lotus-rain';
  }
  get standalone() {
    return this.id === 'bamboo' && (this.bamboo.view ?? 'home') !== 'home';
  }
  get reduced() {
    return this.motion.matches;
  }
  private options() {
    return this.bamboo.view === 'compare' && !this.bamboo.reference
      ? { ...this.bamboo, view: 'study' as const }
      : this.bamboo;
  }
  constructor(root: HTMLElement, options: InkEngineOptions) {
    this.bamboo = { ...options.bamboo };
    this.dark = options.theme === 'dark';
    this.interval = ['medium', 'low'].includes(options.quality ?? 'auto') ? 55 : 40;
    Object.assign(this.host.style, { position: 'absolute', inset: '0', pointerEvents: 'none', zIndex: '1' });
    root.append(this.host);
    this.engine = new ControlledVerse({
      container: this.host,
      motif: 'none',
      theme: options.theme ?? 'light',
      background: 'transparent',
      interactive: options.interactive ?? true,
      quality: options.quality ?? 'auto',
      bamboo: this.options(),
    });
    this.ready = this.engine.ready;
  }
  select(text: string, now: number) {
    const id = (this.id = ids[text] ?? 'none');
    const generation = ++this.generation;
    this.born = now;
    this.pending = true;
    this.source = undefined;
    this.comparison.remove();
    this.host.style.visibility = 'hidden';
    this.ready = this.engine
      .setMotif(id)
      .then(() => {
        if (generation !== this.generation) return;
        this.pending = false;
        this.bind();
        // Stage already painted fish at t=0. Reuse that image until the next animation step.
        if (id === 'fish' && !this.reduced) this.last = this.born;
        this.host.style.visibility = '';
      })
      .catch((error) => {
        if (generation !== this.generation || error.name === 'AbortError') return;
        this.pending = false;
        this.id = 'none';
        this.engine.setMotif('none');
        this.host.dispatchEvent(new CustomEvent('ink-scene-error', { bubbles: true, detail: { id, error } }));
      });
  }
  private bind() {
    this.last = -Infinity;
    this.comparison.remove();
    if (this.pending) return;
    const { mask, base, rgba } = this.layers;
    this.source = mask ?? (this.id === 'rain' ? undefined : rgba);
    // Never hide the whole stage: mist, tints and the curled leaf live beside these canvases.
    if (mask && base) base.style.visibility = 'hidden';
    if (this.source) this.source.style.visibility = 'hidden';
    this.revision++;
    if (this.id === 'bamboo' && base && this.bamboo.view === 'compare' && this.bamboo.reference)
      this.compare(base, this.bamboo.reference);
  }
  private compare(base: HTMLCanvasElement, reference: string) {
    // Legacy reference crop in the 1672px source image. Align to Verse's actual model box.
    const [x, y, w, h] = ['left', 'top', 'width', 'height'].map((k) =>
      parseFloat(base.style.getPropertyValue(k)),
    );
    const stacked = this.width / this.height < 0.9;
    const left = stacked ? x : x - this.width / 2;
    const top = stacked
      ? Math.min(this.height * 0.2, this.width <= 700 ? 112 : Math.max(88, this.height * 0.132))
      : y;
    const refY = stacked
      ? y -
        (this.height - top - Math.min(this.height * 0.12, this.width <= 700 ? 44 : this.height * 0.09)) / 2
      : y;
    const img = new Image();
    img.alt = '';
    img.src = reference;
    img.style.cssText =
      'position:absolute;left:0;max-width:none;width:' +
      (1672 * w) / 760 +
      'px;top:' +
      (-95 * w) / 760 +
      'px';
    const box = document.createElement('div');
    Object.assign(box.style, {
      position: 'absolute',
      overflow: 'hidden',
      left: left + 'px',
      top: refY + 'px',
      width: w + 'px',
      height: h + 'px',
    });
    box.append(img);
    this.comparison.replaceChildren(box);
    this.comparison.style.cssText = 'position:absolute;inset:0;z-index:3';
    const caption = (text: string, x: number, y: number) => {
      const label = document.createElement('span');
      label.textContent = text;
      Object.assign(label.style, {
        position: 'absolute',
        width: w + 'px',
        left: x + 'px',
        top: y + h + 5 + 'px',
        textAlign: 'center',
        color: this.dark ? '#afb6aa' : '#666b60',
        fontSize: this.width <= 700 ? '11px' : '14px',
        letterSpacing: '.2em',
      });
      this.comparison.append(label);
    };
    caption('参考原图', left, refY);
    caption('模型 · ' + { ink: '笔墨', axis: '骨架', shape: '轮廓' }[this.bamboo.mode ?? 'ink'], x, y);
    this.host.append(this.comparison);
  }
  configure(options: BambooOptions) {
    this.bamboo = { ...this.bamboo, ...options };
    this.engine.configure({ bamboo: this.options() });
    this.bind();
  }
  theme(theme: Theme) {
    this.dark = theme === 'dark';
    this.engine.setTheme(theme);
    this.bind();
  }
  resize(w: number, h: number, dpr: number) {
    this.width = w;
    this.height = h;
    this.engine.resize(w, h, dpr);
    this.bind();
  }
  frame(now: number) {
    if (this.pending || this.id === 'none' || now - this.last < this.interval) return;
    this.engine.frame(Math.max(0, now - this.born), this.reduced);
    if (this.source && this.id !== 'mountain' && (!this.reduced || this.last === -Infinity)) this.revision++;
    this.last = now;
  }
  pointer(phase: Contact['phase'], x = 0, y = 0, dx = 0, dy = 0) {
    return !this.pending && this.id !== 'none' && this.engine.pointer({ phase, x, y, dx, dy });
  }
  destroy() {
    this.generation++;
    this.source = undefined;
    this.engine.destroy();
    this.host.remove();
  }
}
