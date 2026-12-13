import type { InkRuntime } from '../types';
// 实例依赖由 env 注入。
import { clamp, smooth } from '../math';
import { pondLayout, type LotusFishArt } from './PondComposition';
import { rippleInk } from './waterInk';
import { leafPivot, lotusFishArt } from './lotusFishArt.js';
import { LotusRainScene } from './LotusRain';

export function createPond(env: InkRuntime) {
  class InkPond {
    lotusRain?: LotusRainScene;
    lotusFish?: LotusFishArt;

    readonly canvas = env.pondCanvas;
    readonly g = this.canvas.getContext('2d')!;
    settled = false;
    active = false;
    hasLotus = false;
    hasRain = false;
    hasFish = false;
    last = 0;
    nextFall = 0;
    curl = { kick: 0, vel: 0 };
    rings: { x: number; y: number; age: number; life: number; alpha: number }[] = [];
    falling: { x: number; y: number; start: number; life: number; alpha: number }[] = [];

    constructor() {
      this.resize();
    }
    destroy() {
      this.lotusRain?.destroy();
      this.lotusRain = undefined;
      this.lotusFish = undefined;
      this.rings.length = this.falling.length = 0;
    }
    resize() {
      this.settled = false;
      const D = Math.min(devicePixelRatio || 1, 1.5);
      this.canvas.width = Math.round(env.W * D);
      this.canvas.height = Math.round(env.H * D);
      this.g.setTransform(D, 0, 0, D, 0, 0);
    }
    configureTheme() {
      this.settled = false;
      this.lotusFish = this.hasLotus && this.hasFish ? lotusFishArt(env.state.dark) : undefined;
      this.canvas.style.filter =
        env.state.dark && this.hasRain && !this.hasLotus ? 'invert(.90) grayscale(1)' : '';
      this.lotusRain?.configure();
    }
    setPhrase(phrase: string) {
      const hasLotus = /荷|莲|池|塘/.test(phrase),
        hasRain = /雨|烟雨|霖|潇潇/.test(phrase),
        hasFish = /鱼|鲤/.test(phrase);
      this.hasLotus = hasLotus;
      this.hasRain = hasRain;
      this.hasFish = hasFish;
      this.active = hasLotus || hasRain;

      // 鱼荷同句沿用卷叶，雨作为附加水层。其余荷景共用一张底稿。
      if (hasLotus && !hasFish) {
        this.lotusRain ??= new LotusRainScene(env);
        this.lotusRain.setRain(hasRain);
      } else if (this.lotusRain) {
        this.lotusRain.destroy();
        this.lotusRain = undefined;
      }
      this.g.clearRect(0, 0, env.W, env.H);
      this.configureTheme();
      this.rings.length = this.falling.length = 0;
      this.curl.kick = this.curl.vel = 0;
      this.nextFall = 0;
    }
    hit(x: number, y: number, dx: number = 0, dy: number = 0) {
      if (!this.active) return;
      if (this.lotusRain) return this.lotusRain.hit(x, y);
      if (this.lotusFish) {
        this.settled = false;
        const view = pondLayout(env.W, env.H).lotus;
        const u = (x - view.x) / view.scale,
          v = (y - view.y) / view.scale;
        if (Math.hypot((u - 1205) / 244, (v - 705 + (u - 1205) * 0.29) / 95) < 1)
          this.curl.vel += clamp(dx * 0.002 + dy * 0.003, -0.07, 0.07);
        if (v > 535 && Math.hypot(dx, dy) > 7 && this.rings.length < (env.state.dark ? 4 : 9))
          this.addRing(x, y, 0.23);
        return;
      }
      if (this.hasRain && Math.hypot(dx, dy) > 10 && Math.random() < 0.15) this.addRing(x, y, 0.2);
    }
    drawLotusFish(c: CanvasRenderingContext2D, art: LotusFishArt) {
      const view = pondLayout(env.W, env.H);
      const { x, y, scale } = view.lotus;
      const paint = ({ canvas, left, top, w, h }: typeof art.leaf) =>
        c.drawImage(canvas, left, top, w, h);
      c.save();
      c.translate(x, y);
      c.scale(scale, scale);
      paint(art.back);
      c.save();
      c.translate(...leafPivot);
      c.rotate(this.curl.kick * 0.29);
      c.translate(-leafPivot[0], -leafPivot[1]);
      if (scale < 0.7) c.imageSmoothingQuality = 'high';
      paint(art.leaf);
      c.restore();
      paint(art.front);
      c.restore();
      const size = view.scale * (view.portrait ? 0.72 : 0.83);
      c.save();
      c.translate(0, env.H - art.corner.h * size);
      c.scale(size, size);
      paint(art.corner);
      c.restore();
    }
    addRing(x: number, y: number, alpha: number = 0.3) {
      this.rings.push({ x, y, age: 0, life: 1.6 + Math.random() * 0.8, alpha });
      if (this.rings.length > 55) this.rings.shift();
    }
    rainFall(now: number) {
      const x =
        (Math.random() < 0.57 ? 0.05 + Math.random() * 0.32 : 0.67 + Math.random() * 0.3) * env.W;
      const y = (0.35 + Math.random() * 0.55) * env.H;
      this.falling.push({
        x,
        y,
        start: now,
        life: 0.23 + Math.random() * 0.32,
        alpha: 0.16 + Math.random() * 0.23,
      });
      if (Math.random() < 0.78) this.addRing(x, y + 10, 0.19 + Math.random() * 0.15);
      this.nextFall = now + 48 + Math.random() * 78;
    }
    ripple(c: CanvasRenderingContext2D, ring: InkPond['rings'][number]) {
      let t = ring.age / ring.life,
        s = smooth(clamp(t, 0, 1)),
        radius = 4 + s * 47;
      c.save();
      c.translate(ring.x, ring.y);
      c.scale(1, 0.32);
      if (this.lotusFish && env.state.dark) {
        // 夜水只留一道断波，不与鱼尾和荷梗的浅纹重复勾边。
        c.beginPath();
        c.arc(0, 0, radius, 0.24, Math.PI - 0.15);
        c.strokeStyle = rippleInk(c, '#919999', [-radius, 0], [radius, 0]);
        c.globalAlpha *= ring.alpha * (1 - t) * 0.7;
        c.lineWidth = 1.5;
        c.stroke();
        c.restore();
        return;
      }
      for (let j = 0; j < 2; j++) {
        c.beginPath();
        const rr = radius * (1 + j * 0.36);
        c.ellipse(0, 0, rr, rr, -0.08, 0.2 + Math.sin(ring.x * 0.02) * 0.3, Math.PI * 1.38);
        c.strokeStyle = `rgba(26,40,36,${ring.alpha * (1 - t) * (0.62 - j * 0.24)})`;
        c.lineWidth = 0.75 + j * 0.22;
        c.stroke();
      }
      c.restore();
    }
    frame(now: number) {
      if (now - this.last < 30) return;
      if (this.lotusRain) return this.lotusRain.frame(this.g, now);
      // 游鱼由下方的意象层单独驱动。荷景稳定后保留整层像素，触碰、换色或取景时再重画。
      if (this.lotusFish && this.settled && !this.rings.length) return;
      let dt = Math.min((now - this.last) / 1000, 0.055);
      this.last = now;
      const c = this.g;
      c.clearRect(0, 0, env.W, env.H);
      if (!this.active || !env.state.motif) return;
      const age = env.state.phrase || env.explicitMotif ? (now - env.state.motifCreateTime) / 1000 : 0;
      const reveal = smooth(clamp(age / 2.6, 0, 1));
      if (reveal < 0.002) return;
      c.save();
      c.globalAlpha = reveal * (env.state.dark ? 0.81 : 1.0);

      if (this.lotusFish) {
        const leaf = this.curl;
        leaf.vel -= leaf.kick * 0.034;
        leaf.vel *= 0.89;
        leaf.kick = clamp(leaf.kick + leaf.vel, -0.13, 0.13);
        this.settled =
          !this.hasRain &&
          reveal === 1 &&
          !this.rings.length &&
          Math.abs(leaf.kick) + Math.abs(leaf.vel) < 0.0005;
        if (this.settled) leaf.kick = leaf.vel = 0;
        this.drawLotusFish(c, this.lotusFish);
      }
      if (this.hasRain) {
        if (now > this.nextFall) this.rainFall(now);
        for (let i = this.falling.length - 1; i >= 0; i--) {
          let d = this.falling[i],
            life = (now - d.start) / 1000,
            pr = life / d.life;
          if (pr >= 1) {
            this.falling.splice(i, 1);
            continue;
          }
          c.beginPath();
          c.moveTo(d.x - pr * 4, d.y - pr * 14);
          c.lineTo(d.x + 1 - pr * 4, d.y + 6 + pr * 12);
          c.strokeStyle = `rgba(29,35,34,${d.alpha * (1 - pr) * 0.72})`;
          c.lineWidth = 0.55;
          c.stroke();
        }
      }
      for (let i = this.rings.length - 1; i >= 0; i--) {
        let q = this.rings[i];
        q.age += dt;
        if (q.age >= q.life) {
          this.rings.splice(i, 1);
          continue;
        }
        this.ripple(c, q);
      }
      c.restore();
    }
  }

  return new InkPond();
}
