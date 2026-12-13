import { clamp, lerp, motifOpacity, smooth } from '../math';
import { stacked } from '../sceneLayout';
import type { InkRuntime } from '../types';
import { inkHitMap } from './inkHit';
import { crop, paintPlum, type Blossom } from './plumArt.js';

type Art = { canvas: HTMLCanvasElement; flowers: Blossom[]; hit: ReturnType<typeof inkHitMap> };
type Job = { controller: AbortController; users: number; ready: Promise<Art | undefined> };

// 同色实例共享首次绘制。完成后每个主题只留一张底稿，不保留分枝画布或宿主。
const cache = new Map<boolean, Art>();
const pending = new Map<boolean, Job>();
function acquire(dark: boolean): Job {
  const current = pending.get(dark);
  if (current) {
    current.users++;
    return current;
  }
  const controller = new AbortController();
  const ready = paintPlum(dark, controller.signal)
    .then((paper) => {
      if (!paper || controller.signal.aborted) return;
      const art = { ...paper, hit: inkHitMap(paper.canvas, crop.width, crop.height) };
      cache.set(dark, art);
      return art;
    })
    .finally(() => {
      if (pending.get(dark)?.controller === controller) pending.delete(dark);
    });
  const job = { controller, users: 1, ready };
  pending.set(dark, job);
  return job;
}

function layout(w: number, h: number) {
  const mobile = w <= 700;
  const portrait = stacked(w, h) || w / h < 1.04;
  // 中宽屏增加横枝占比，逐渐过渡到桌面的原取景。短屏给居中的输入区留空。
  const tablet = clamp((1280 - w) / 256, 0, 1);
  let scale;
  if (mobile) {
    scale = Math.min(w / 1020, (h * 0.38) / crop.height);
  } else if (portrait) {
    // 小屏内容区居中于 41%，下半部约 95px，枝梢在其下入画。
    const available = clamp(h * 0.59 - 95, h * 0.38, h * 0.46);
    scale = Math.min(w / lerp(1250, 1020, tablet), lerp(h * 0.38, available, tablet) / crop.height);
  } else {
    const boost = 1 + 0.15 * tablet * clamp((w - 740) / 200, 0, 1);
    scale = Math.min((w * boost) / 1825, h / 862);
  }
  const bottom = h - (mobile ? Math.min(30, h * 0.04) : 0) - crop.height * scale;
  // 保持 V1 的左下入画和横枝比例。横屏上让上梢从输入区域上方掠过。
  const top = portrait ? bottom : Math.min(bottom, h * 0.39 - (346 - crop.top) * scale);
  return { x: 0, y: top, w: crop.width * scale, h: crop.height * scale };
}

const spread = 1100, hold = 5500, fade = 4000;
type Tint = {
  canvas: HTMLCanvasElement;
  start: number;
  touched: number;
  progress: number;
  strength: number;
  from: number;
};

// 仅洇开时更新这一朵的小画布。停留与褪色期间复用完整色版。
function reveal(canvas: HTMLCanvasElement, { wash, origin }: Blossom, progress: number) {
  const c = canvas.getContext('2d')!;
  const r = canvas.width / 2;
  c.clearRect(0, 0, r * 2, r * 2);
  c.drawImage(wash, 0, 0);
  if (progress === 1) return;
  // 从浅到浓，宽湿边先润开，再让整瓣的底色显出来。
  const x = r * (1 + origin[0]), y = r * (1 + origin[1]);
  const reach = r * (1 + Math.hypot(...origin));
  const edge = c.createRadialGradient(x, y, 0, x, y, reach * (0.62 + progress));
  edge.addColorStop(0, '#000');
  edge.addColorStop(0.6 * progress, '#000');
  edge.addColorStop(0.5 + 0.3 * progress, '#0008');
  edge.addColorStop(1, '#0000');
  c.save();
  c.globalCompositeOperation = 'destination-in';
  c.globalAlpha = smooth(Math.min(1, progress * 1.5));
  c.fillStyle = edge;
  c.fillRect(0, 0, r * 2, r * 2);
  c.restore();
}

export class PlumScene {
  private readonly canvas = document.createElement('canvas');
  private readonly tints = new Map<Blossom, Tint>();
  private art?: Art;
  private job?: Job;
  private dark?: boolean;
  private opacity = -1;

  constructor(
    private env: InkRuntime,
    root: HTMLElement,
  ) {
    this.canvas.className = 'ink-plum';
    this.canvas.setAttribute('aria-hidden', 'true');
    Object.assign(this.canvas.style, { position: 'absolute', left: '0', pointerEvents: 'none' });
    root.append(this.canvas);
  }

  configure(now: number) {
    const { W, H, state } = this.env;
    const rect = (this.env.motifRect = layout(W, H));
    Object.assign(this.canvas.style, { top: rect.y + 'px', width: rect.w + 'px', height: rect.h + 'px' });
    this.frame(now);
    if (this.dark === state.dark) {
      if (this.art) this.draw(this.art);
      return;
    }
    this.release();
    this.dark = state.dark;
    const stored = cache.get(this.dark);
    if (stored) return this.draw(stored);
    this.canvas.dataset.ready = 'false';
    this.canvas.hidden = true;
    const job = (this.job = acquire(this.dark));
    job.ready.then((art) => {
      if (this.job === job && art) this.draw(art);
    });
  }

  private draw(art: Art) {
    const rect = this.env.motifRect!;
    this.art = art;
    this.canvas.width = Math.max(1, Math.round(rect.w * this.env.dpr));
    this.canvas.height = Math.max(1, Math.round(rect.h * this.env.dpr));
    const ctx = this.canvas.getContext('2d')!;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(art.canvas, 0, 0, this.canvas.width, this.canvas.height);
    for (const [flower, tint] of this.tints) this.position(flower, tint.canvas);
    this.canvas.hidden = false;
    this.canvas.dataset.ready = 'true';
  }

  private position({ x, y, radius }: Blossom, canvas: HTMLCanvasElement) {
    const rect = this.env.motifRect!;
    const scale = rect.w / crop.width;
    canvas.style.left = rect.x + (x - radius) * scale + 'px';
    canvas.style.top = rect.y + (y - crop.top - radius) * scale + 'px';
    canvas.style.width = canvas.style.height = 2 * radius * scale + 'px';
  }

  private touch(flower: Blossom, now: number) {
    const active = this.tints.get(flower);
    if (active) {
      // 褪色中再次轻触时，从当前浓度回升。连续移动只延长停留时间。
      if (active.strength === 1 || now > active.touched + hold) {
        active.from = active.strength;
        active.touched = now;
      }
      return;
    }
    const canvas = document.createElement('canvas');
    canvas.className = 'ink-plum-tint';
    canvas.setAttribute('aria-hidden', 'true');
    canvas.width = canvas.height = flower.wash.width;
    canvas.style.opacity = String(this.opacity);
    Object.assign(canvas.style, { position: 'absolute', pointerEvents: 'none' });
    this.position(flower, canvas);
    this.canvas.after(canvas);
    this.tints.set(flower, { canvas, start: now, touched: now, progress: 0, strength: 1, from: 1 });
  }

  frame(now: number) {
    const opacity = motifOpacity((now - this.env.state.motifCreateTime) / 1000);
    if (opacity !== this.opacity) this.canvas.style.opacity = String(opacity);
    for (const [flower, tint] of this.tints) {
      const elapsed = now - tint.start;
      const fading = now - Math.max(tint.start + spread, tint.touched) - hold;
      if (fading >= fade) {
        tint.canvas.remove();
        this.tints.delete(flower);
        continue;
      }
      const progress = Math.min(1, elapsed / spread);
      if (progress > tint.progress) {
        reveal(tint.canvas, flower, progress);
        tint.progress = progress;
      }
      const strength = fading > 0
        ? 1 - smooth(fading / fade)
        : lerp(tint.from, 1, smooth(Math.min(1, (now - tint.touched) / spread)));
      if (opacity !== this.opacity || strength !== tint.strength) {
        tint.canvas.style.opacity = String(opacity * strength);
        tint.strength = strength;
      }
    }
    this.opacity = opacity;
  }

  hit(x: number, y: number, now: number) {
    const rect = this.env.motifRect;
    if (!rect || !this.art) return false;
    const scale = crop.width / rect.w;
    const u = (x - rect.x) * scale, v = (y - rect.y) * scale + crop.top;
    for (const flower of this.art.flowers) {
      if (Math.abs(u - flower.x) > flower.radius || Math.abs(v - flower.y) > flower.radius) continue;
      const ctx = this.canvas.getContext('2d')!;
      if (flower.paths.some(path => ctx.isPointInPath(path, u, v))) {
        this.touch(flower, now);
        return true;
      }
    }
    return this.art.hit(u, v - crop.top, 10 * scale);
  }

  private release() {
    for (const { canvas } of this.tints.values()) canvas.remove();
    this.tints.clear();
    if (this.job && --this.job.users === 0 && pending.get(this.dark!) === this.job) {
      pending.delete(this.dark!);
      this.job.controller.abort();
    }
    this.job = undefined;
    this.art = undefined;
  }

  destroy() {
    this.release();
    this.canvas.remove();
    this.canvas.width = this.canvas.height = 0;
  }
}
