import type { BambooOptions, InkRuntime } from '../types';
import { clamp, motifOpacity } from '../math';
import { stacked as stackedHome } from '../sceneLayout';
import { bambooArt, crop, type BambooLeaf } from './bambooArt.js';
import { inkHitMap } from './inkHit';

type View = NonNullable<BambooOptions['view']>;
const breeze = { interval: 12000, step: 1000 / 18, angle: 0.017, reach: 2.1 };
type Impulse = { leaf: BambooLeaf; start: number; duration: number; strength: number };

// 不同风次改变起点、持续时间和方向。间隔内严格归零，停止重绘。
function wind(time: number) {
  const index = Math.floor(time / breeze.interval);
  const start = 1800 + 1700 * Math.sin(index * 2.17);
  const duration = 3600 + 720 * Math.cos(index * 1.39);
  return { index, duration, elapsed: (time % breeze.interval) - start };
}

function angle(leaf: BambooLeaf, gust: ReturnType<typeof wind>, scale: number) {
  const [x, y] = leaf.root;
  const phase = leaf.seed * 6.28 + gust.index * 2.41;
  const delay = x * 1.45 + leaf.seed * 470 + y * 0.3;
  const t = (gust.elapsed - delay) / (gust.duration * (0.85 + leaf.seed * 0.25));
  if (t <= 0 || t >= 1) return 0;
  const envelope = Math.sin(Math.PI * t) ** 2;
  const limit = Math.min(breeze.angle, breeze.reach / (scale * Math.hypot(leaf.w, leaf.h)));
  const strength = 0.62 + 0.36 * Math.sin(phase);
  return limit * strength * envelope * Math.sin(t * 5.3 + phase * 0.27 + gust.index * 1.63);
}

// 沿用 V3 的画稿取景。近观只给容器内可见区域分配像素。
function layout(w: number, h: number, view: View) {
  const mobile = w <= 700;
  if (view === 'home') {
    if (stackedHome(w,h)) {
      const scale = Math.min(w / (mobile ? 894 : 1190), (h * .38) / crop.height);
      return { x: 0, y: h - Math.min(29, h * .045) - 892 * scale, scale };
    }
    const scale = Math.min(w / 1672, h / 941);
    return { x: 0, y: h - 941 * scale, scale };
  }
  const top = Math.min(h * 0.2, mobile ? 112 : Math.max(88, h * 0.132));
  const area = h - top - Math.min(h * 0.12, mobile ? 44 : h * 0.09);
  if (view === 'close') {
    const scale = Math.min(w / (mobile ? 422 : 680), area / (mobile ? 500 : 333));
    return { x: (w - 475 * scale) / 2, y: top + area * 0.5 - 266 * scale, scale };
  }
  const dual = view === 'compare',
    stacked = dual && w / h < 0.9;
  const span = dual && !stacked ? w * 0.47 : w * 0.93;
  const available = stacked ? area * 0.5 : area;
  const gap = dual ? Math.min(31, available * 0.15) : 0;
  const scale = Math.min(span / crop.width, (available - gap) / crop.height);
  const x = (dual && !stacked ? w * 0.75 : w * 0.5) - (crop.width * scale) / 2;
  const y = top + (available - crop.height * scale - gap) / 2;
  return {
    x,
    y: y + (stacked ? available : 0) - crop.top * scale,
    scale,
    reference: dual ? { x: stacked ? x : x - w * 0.5, y } : undefined,
  };
}

export class BambooScene {
  private readonly layer = document.createElement('div');
  private readonly canvas = document.createElement('canvas');
  private readonly comparison = document.createElement('div');
  private readonly ctx = this.canvas.getContext('2d')!;
  private readonly reduced = matchMedia('(prefers-reduced-motion: reduce)');
  private art?: Awaited<ReturnType<typeof bambooArt>>;
  private artKey = '';
  private painting?: AbortController;
  private now = 0;
  private onInk?: ReturnType<typeof inkHitMap>;
  private impulses: Impulse[] = [];
  private lastHit = -Infinity;
  private view: View = 'home';
  private moving = true;
  private scale = 1;
  private last = -Infinity;
  private swaying = false;
  private opacity = -1;
  private offsetX = 0;
  private offsetY = 0;

  constructor(
    private env: InkRuntime,
    root: HTMLElement,
  ) {
    this.layer.className = 'ink-bamboo';
    this.layer.setAttribute('aria-hidden', 'true');
    Object.assign(this.layer.style, {
      position: 'absolute',
      inset: '0',
      overflow: 'hidden',
      pointerEvents: 'none',
    });
    this.canvas.style.position = 'absolute';
    this.layer.append(this.canvas);
    root.append(this.layer);
  }

  get standalone() {
    return this.view !== 'home';
  }

  configure(options: BambooOptions, now: number) {
    const { W, H, dpr, state } = this.env;
    const { mode = 'ink', breeze = true, reference } = options;
    this.impulses.length = 0;
    this.lastHit = -Infinity;
    this.view = options.view === 'compare' && !reference ? 'study' : (options.view ?? 'home');
    this.moving = breeze && mode === 'ink';
    const frame = layout(W, H, this.view);
    const { x, y, scale } = frame;
    this.scale = scale;
    const density = scale * dpr > 2 ? 3 : 1.6;
    const key = [mode, state.dark, density].join('/');
    if (key !== this.artKey) {
      this.artKey = key;
      this.painting?.abort();
      this.painting = new AbortController();
      const { signal } = this.painting;
      this.layer.dataset.ready = 'false';
      bambooArt(mode, state.dark, density, signal).then((art) => {
        if (!art || signal.aborted) return;
        this.art = art;
        this.frame(this.now, true);
        this.layer.dataset.ready = 'true';
      });
    }
    const left = Math.max(0, x),
      top = Math.max(0, y + crop.top * scale);
    const w = Math.min(W, x + crop.width * scale) - left;
    const h = Math.min(H, y + (crop.top + crop.height) * scale) - top;
    this.env.motifRect = { x: left, y: top, w, h };
    const px = (v: number) => v + 'px';
    Object.assign(this.canvas.style, { left: px(left), top: px(top), width: px(w), height: px(h) });
    const width = Math.max(1, Math.round(w * dpr)),
      height = Math.max(1, Math.round(h * dpr));
    this.offsetX = x - left;
    this.offsetY = y - top;
    if (this.canvas.width !== width || this.canvas.height !== height) {
      this.canvas.width = width;
      this.canvas.height = height;
    }
    this.layer.style.zIndex = this.standalone ? '2' : '0';
    this.layer.dataset.view = this.view;
    this.layer.dataset.mode = mode;
    this.layer.style.background = this.view === 'home' ? '' : state.dark ? '#1d2524' : '#f7f4ed';
    this.comparison.replaceChildren();
    this.comparison.remove();
    if (frame.reference && reference) {
      const box = document.createElement('div');
      const img = document.createElement('img');
      Object.assign(box.style, {
        position: 'absolute',
        overflow: 'hidden',
        left: px(frame.reference.x),
        top: px(frame.reference.y),
        width: px(w),
        height: px(h),
      });
      Object.assign(img.style, {
        position: 'absolute',
        left: '0',
        top: px(-crop.top * scale),
        width: px(1672 * scale),
        maxWidth: 'none',
      });
      img.alt = '';
      img.src = reference;
      box.append(img);
      this.comparison.append(box);
      this.layer.append(this.comparison);
      const caption = (text: string, x: number, y: number) => {
        const label = document.createElement('span');
        label.textContent = text;
        Object.assign(label.style, {
          position: 'absolute', width: px(w), textAlign: 'center', left: px(x), top: px(y+h+5),
          color: state.dark ? '#afb6aa' : '#666b60', fontSize: W <= 700 ? '11px' : '14px', letterSpacing: '.2em',
        });
        this.comparison.append(label);
      };
      caption('参考原图', frame.reference.x, frame.reference.y);
      caption('模型 · '+({ ink: '笔墨', axis: '骨架', shape: '轮廓' })[mode], left, top);
    }
    this.frame(now, true);
  }

  frame(now: number, force = false) {
    this.now = now;
    if (!this.art) return;
    const age = now - this.env.state.motifCreateTime;
    const opacity = this.view === 'home' ? motifOpacity(age / 1000) : 1;
    if (this.opacity !== opacity) {
      this.canvas.style.opacity = String(opacity);
      this.opacity = opacity;
    }
    if (!force && now - this.last < breeze.step) return;
    const gust = wind(age);
    if (this.reduced.matches) this.impulses.length = 0;
    if (this.impulses.length) this.impulses = this.impulses.filter(i => now < i.start + i.duration);
    const ambient = this.moving && !this.reduced.matches && gust.elapsed > 0 && gust.elapsed < gust.duration * 1.1 + 1850;
    const active = ambient || this.impulses.length > 0;
    if (!force && !active && !this.swaying) return;
    this.last = now;
    this.swaying = active;
    const { ctx, canvas, scale, art } = this;
    const d = this.env.dpr;
    ctx.save();
    ctx.resetTransform();
    if (!force) {
      // 仅还原有活动叶片的局部底稿。留出叶尖摆动及抗锯齿边缘。
      const pad = 5 * d;
      ctx.beginPath();
      // 对齐物理像素，反复重绘时裁剪边缘不会累积半透明墨色。
      for (const leaf of art.leaves) {
        const left = (leaf.x * scale + this.offsetX) * d;
        const top = (leaf.y * scale + this.offsetY) * d;
        ctx.rect(
          Math.floor(left - pad),
          Math.floor(top - pad),
          Math.ceil(leaf.w * scale * d + 2 * pad + 1),
          Math.ceil(leaf.h * scale * d + 2 * pad + 1),
        );
      }
      ctx.clip();
    }
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.setTransform(scale * d, 0, 0, scale * d, this.offsetX * d, this.offsetY * d);
    ctx.drawImage(art.base, 0, crop.top, crop.width, crop.height);
    for (const leaf of art.leaves) {
      const [x, y] = leaf.root;
      ctx.save();
      ctx.translate(x, y);
      let rotation = ambient ? angle(leaf, gust, scale) : 0;
      if (this.impulses.length) {
        let push = 0;
        for (const impulse of this.impulses) {
          if (impulse.leaf !== leaf || now <= impulse.start) continue;
          const t = (now - impulse.start) / impulse.duration;
          push += impulse.strength * Math.sin(t * 8) * (1 - t) ** 2;
        }
        const length = Math.hypot(leaf.tip[0] - x, leaf.tip[1] - y) * scale;
        const limit = Math.min(.055, 4 / length);
        rotation = clamp(rotation + push * limit, -limit, limit);
      }
      if (rotation) ctx.rotate(rotation);
      ctx.globalAlpha = leaf.opacity;
      ctx.drawImage(leaf.image, leaf.x - x, leaf.y - y, leaf.w, leaf.h);
      ctx.restore();
    }
    ctx.restore();
    if (force) this.onInk = inkHitMap(canvas, canvas.width / d, canvas.height / d);
  }

  hit(x: number, y: number, dx: number, dy: number, now: number) {
    const rect = this.env.motifRect;
    if (!rect || !this.art || this.layer.dataset.ready !== 'true') return false;
    x -= rect.x;
    y -= rect.y;
    if (!this.onInk?.(x, y, 12)) return false;
    if (this.reduced.matches || now - this.lastHit < 240) return true;
    this.lastHit = now;
    x = (x - this.offsetX) / this.scale;
    y = (y - this.offsetY) / this.scale;
    // 触竿也只带动相邻叶片。以叶根为轴，取划动在叶片法线上的分量。
    const speed = Math.hypot(dx, dy);
    for (const leaf of this.art.leaves) {
      const [rx, ry] = leaf.root;
      const vx = leaf.tip[0] - rx, vy = leaf.tip[1] - ry;
      const distance = Math.hypot(x - rx - vx * .45, y - ry - vy * .45);
      if (distance > 265) continue;
      const cross = speed ? (vx * dy - vy * dx) / (Math.hypot(vx, vy) * speed) : -1;
      const strength = (cross > 0 ? 1 : -1) * (.8 + .6 * Math.abs(cross)) * (1 - (distance / 265) ** 2);
      this.impulses.push({ leaf, strength, start: now + distance * .45, duration: 1200 + leaf.seed * 380 });
    }
    return true;
  }

  destroy() {
    this.painting?.abort();
    this.layer.remove();
    this.canvas.width = this.canvas.height = 0;
    this.impulses.length = 0;
  }
}
