import { motifOpacity } from '../math';
import { stacked } from '../sceneLayout';
import type { InkRuntime } from '../types';
import { inkHitMap } from './inkHit';
import { crop, paintPlum } from './plumArt.js';

type Art = { canvas: HTMLCanvasElement; hit: ReturnType<typeof inkHitMap> };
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
    .then((canvas) => {
      if (!canvas || controller.signal.aborted) return;
      const art = { canvas, hit: inkHitMap(canvas, crop.width, crop.height) };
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
  const scale = portrait
    ? Math.min(w / (mobile ? 1020 : 1250), (h * 0.38) / crop.height)
    : Math.min(w / 1825, h / 862);
  const bottom = h - (mobile ? Math.min(30, h * 0.04) : 0) - crop.height * scale;
  // 保持 V1 的左下入画和横枝比例。横屏上让上梢从输入区域上方掠过。
  const top = portrait ? bottom : Math.min(bottom, h * 0.39 - (346 - crop.top) * scale);
  return { x: 0, y: top, w: crop.width * scale, h: crop.height * scale };
}

export class PlumScene {
  private readonly canvas = document.createElement('canvas');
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
    this.canvas.hidden = false;
    this.canvas.dataset.ready = 'true';
  }

  // 仅同步引擎的显隐时间，帧循环中不重绘墨稿。
  frame(now: number) {
    const opacity = motifOpacity((now - this.env.state.motifCreateTime) / 1000);
    if (opacity === this.opacity) return;
    this.canvas.style.opacity = String(opacity);
    this.opacity = opacity;
  }

  hit(x: number, y: number) {
    const rect = this.env.motifRect;
    if (!rect || !this.art) return false;
    const scale = crop.width / rect.w;
    return this.art.hit((x - rect.x) * scale, (y - rect.y) * scale, 10 * scale);
  }

  private release() {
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
