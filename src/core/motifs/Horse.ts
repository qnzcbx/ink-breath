import { motifOpacity } from '../math';
import { stacked } from '../sceneLayout';
import type { InkRuntime } from '../types';
import { inkHitMap } from './inkHit';
import {
  crop,
  paintHorse,
  paintLandscape,
  paintWind,
  type HorseArt,
  type HorseLayout,
} from './horseArt.js';

type Art = HorseArt & { hit: ReturnType<typeof inkHitMap> };
// 只缓存两套配色的原画和命中图，草地及风层的坐标属于各个宿主。
const cache = new Map<boolean, Art>();

function layout(w: number, h: number): HorseLayout {
  const stack = stacked(w, h);
  if (stack) {
    const s = Math.min(w / 730, (h * (h <= 620 ? 0.36 : 0.415)) / 740);
    return { stack, s, x: w * 0.46 - 315 * s, y: h * (h <= 620 ? 0.775 : 0.748) - 390 * s };
  }
  const s = Math.min(w / 1659, h / 948);
  return { stack, s, x: Math.max(0, (w / 1659 - s) * 368), y: Math.max(h * 0.036, (h - s * 948) * 0.5) };
}

export class HorseScene {
  private readonly layer = document.createElement('div');
  private readonly base = document.createElement('canvas');
  private readonly wind = document.createElement('canvas');
  private readonly reduced = matchMedia('(prefers-reduced-motion: reduce)');
  private job?: AbortController;
  private art?: Art;
  private grasses: ReturnType<typeof paintLandscape> = [];
  private view!: HorseLayout;
  private dark?: boolean;
  private last = -Infinity;
  private opacity = -1;
  private now = 0;

  constructor(
    private env: InkRuntime,
    root: HTMLElement,
  ) {
    this.layer.className = 'ink-horse';
    this.layer.setAttribute('aria-hidden', 'true');
    Object.assign(this.layer.style, { position: 'absolute', inset: '0', pointerEvents: 'none' });
    for (const canvas of [this.base, this.wind]) {
      Object.assign(canvas.style, { position: 'absolute', inset: '0', width: '100%', height: '100%' });
      this.layer.append(canvas);
    }
    root.append(this.layer);
  }
  configure(now: number) {
    const {
      W,
      H,
      state: { dark },
    } = this.env;
    this.now = now;
    this.view = layout(W, H);
    const { x, y, s } = this.view;
    this.env.motifRect = {
      x: x - crop.left * s,
      y: y - crop.top * s,
      w: crop.width * s,
      h: crop.height * s,
    };
    if (this.dark === dark && this.job) return;
    this.job?.abort();
    this.job = undefined;
    this.dark = dark;
    this.art = undefined;
    const art = cache.get(dark);
    if (art) return this.draw(art);
    this.layer.dataset.ready = 'false';
    this.layer.hidden = true;
    const job = (this.job = new AbortController());
    paintHorse(dark, job.signal).then((result) => {
      if (!result || job.signal.aborted) return;
      this.job = undefined;
      const art = { ...result, hit: inkHitMap(result.canvas, crop.width, crop.height) };
      cache.set(dark, art);
      this.draw(art);
    });
  }
  private draw(art: Art) {
    const { W, H, dpr } = this.env;
    for (const canvas of [this.base, this.wind]) {
      canvas.width = Math.round(W * dpr);
      canvas.height = Math.round(H * dpr);
      canvas.getContext('2d')!.scale(dpr, dpr);
    }
    this.art = art;
    this.grasses = paintLandscape(this.base.getContext('2d')!, this.dark!, W, H, this.view, art);
    this.last = -Infinity;
    this.frame(this.now);
    this.layer.hidden = false;
    this.layer.dataset.ready = 'true';
  }
  frame(now: number) {
    this.now = now;
    if (!this.art) return;
    const age = (now - this.env.state.motifCreateTime) / 1000;
    const opacity = motifOpacity(age);
    if (this.opacity !== opacity) {
      this.layer.style.opacity = String(opacity);
      this.opacity = opacity;
    }
    // 使用引擎时钟，暂停、切后台不再调度额外的动画。
    const ms = this.reduced.matches ? 0 : now - this.env.state.motifCreateTime;
    if (ms >= this.last && ms - this.last < 1000 / 20) return;
    this.last = ms;
    const c = this.wind.getContext('2d')!;
    c.clearRect(0, 0, this.env.W + 1, this.env.H + 1);
    paintWind(c, this.dark!, this.view, this.art, this.grasses, ms / 1000);
  }
  hit(x: number, y: number) {
    const { x: left, y: top, s } = this.view;
    return this.art?.hit((x - left) / s + crop.left, (y - top) / s + crop.top, 10 / s) ?? false;
  }
  destroy() {
    this.job?.abort();
    this.layer.remove();
    for (const canvas of [this.base, this.wind]) canvas.width = canvas.height = 0;
  }
}
