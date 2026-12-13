import type { InkRuntime } from '../types';
import { motifOpacity } from '../math';
import { createBoatArt } from './boatArt.js';

export class BoatScene {
  private layer = document.createElement('div');
  private base = document.createElement('canvas');
  private river = document.createElement('canvas');
  private reduced = matchMedia('(prefers-reduced-motion: reduce)');
  private art?: ReturnType<typeof createBoatArt>;
  private dark?: boolean;
  private last = -Infinity;

  constructor(private env: InkRuntime, root: HTMLElement) {
    this.layer.className = 'ink-boat';
    this.layer.setAttribute('aria-hidden', 'true');
    for (const el of [this.layer, this.base, this.river]) {
      Object.assign(el.style, { position: 'absolute', inset: '0', width: '100%', height: '100%', pointerEvents: 'none' });
    }
    this.layer.append(this.base, this.river);
    root.append(this.layer);
  }

  configure(now: number) {
    const { W: w, H: h, dpr: d, state: { dark } } = this.env;
    const stack = w <= 1024 || h <= 500;
    const u = Math.max(0, Math.min(1, (w - 500) / 210));
    const compact = stack ? 1 - u * u * (3 - 2 * u) : 0;
    const s = stack ? Math.min(w / 627, h / 688) : Math.min(w / 1672, h / 877);
    const x = w * (stack ? .571 : .617) - 178 * s;
    const y = h * (stack ? .791 - .027 * compact : .746);
    this.env.motifRect = { x: x - 26*s, y: y - 153*s, w: 428*s, h: 172*s };
    if (!this.art || this.dark !== dark) {
      this.art = createBoatArt(this.base, this.river, dark);
      this.dark = dark;
    }
    this.art.resize({ w, h, d, x, y, s, stack, compact, density: Math.max(1.6, s*d) });
    this.last = -Infinity;
    this.frame(now);
  }

  frame(now: number) {
    const age = now - this.env.state.motifCreateTime;
    const ms = this.reduced.matches ? 0 : age;
    if (ms >= this.last && ms - this.last < 40) return;
    this.last = ms;
    this.layer.style.opacity = String(this.reduced.matches ? 1 : motifOpacity(age / 1000));
    this.art?.paint(ms / 1000, this.reduced.matches);
  }

  touch(x: number, y: number, now: number) {
    return this.art?.touch(x, y, (now - this.env.state.motifCreateTime) / 1000, this.reduced.matches);
  }

  destroy() {
    this.layer.remove();
    this.art = undefined;
    for (const canvas of [this.base, this.river]) canvas.width = canvas.height = 0;
  }
}
