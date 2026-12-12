import type { InkRuntime } from '../types';
import { stacked } from '../sceneLayout';
import { bank, paintShrimp, water } from './shrimpArt.js';

// 吻端相对宿主定位。头部方向、腹节拱度、尾端相对角和须长分别控制。
const poses = [
  { angle: -0.33, arch: 0.17, curl: 2.46, reach: 0.97, alpha: 0.73, phase: 2.3 },
  { angle: -0.63, arch: 0.72, curl: -0.53, reach: 0.88, alpha: 1, phase: 5.4 },
  { angle: 0.49, arch: 0.33, curl: -1.25, reach: 0.98, alpha: 0.83, phase: 1.3 },
  { angle: -0.41, arch: 0.96, curl: -0.22, reach: 1.14, alpha: 0.58, phase: 4.1 },
  { angle: -0.38, arch: 0.75, curl: -0.56, reach: 1, alpha: 0.97, phase: 0.1 },
];
type Placement = [pose: number, x: number, y: number, size: number];
const wide: Placement[] = [
  [0, 0.105, 0.25, 0.56],
  [2, 0.16, 0.718, 0.63],
  [3, 0.307, 0.683, 0.48],
  [1, 0.19, 0.413, 0.94],
  [4, 0.463, 0.78, 1],
];
const narrow: Placement[] = [
  [0, 0.38, 0.686, 0.41],
  [2, 0.37, 0.859, 0.38],
  [4, 0.806, 0.751, 0.49],
];
const low: Placement[] = [
  [1, 0.325, 0.742, 0.47],
  [2, 0.554, 0.823, 0.39],
  [4, 0.812, 0.759, 0.5],
];

export class ShrimpScene {
  private readonly reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
  private bodies: { x: number; y: number; radius: number; id: number }[] = [];
  private readonly touches = poses.map(() => -Infinity);
  private still = false;
  constructor(private env: InkRuntime) {}

  hit(x: number, y: number, now: number) {
    const body = this.bodies.find((b) => Math.hypot(x - b.x, y - b.y) < b.radius);
    if (!body) return false;
    if (!this.reduce.matches && now - this.touches[body.id] > 2000) this.touches[body.id] = now;
    return true;
  }

  animate(now: number) {
    if (!this.reduce.matches || !this.still) this.draw(now);
  }

  draw(now: number) {
    const { W, H, motifCtx: c, state } = this.env;
    const compact = stacked(W, H),
      portrait = compact && H > W;
    const layout = portrait ? narrow : compact ? low : wide;
    const scale = portrait
      ? Math.min(W / 390, H / 812)
      : compact
        ? Math.min(W / 860, H / 515)
        : Math.min(W / 1672, H / 925);
    this.still = this.reduce.matches;
    const time = this.still ? 0 : (now - state.motifCreateTime) * 0.001;
    c.clearRect(0, 0, W, H);
    for (const [x, y, weight] of [
      [0.25, 0.93, 0.94],
      [0.62, 0.858, 0.58],
      [0.473, 0.948, 0.42],
    ]) {
      c.save();
      c.translate(W * x, H * y);
      const span = scale * (compact ? 0.37 : 1);
      c.scale(span * (x > 0.5 ? -1 : 1), span);
      water(c, state.dark, time + 9 * x, weight);
      c.restore();
    }
    // 横屏左侧的尾扇朝岸边摆动，额外让出一段浅滩。
    const s = scale * (portrait ? 0.38 : compact ? 0.245 : 1);
    c.save();
    c.translate(0, H - 119 * s);
    c.scale(s, s);
    c.globalAlpha = 0.85;
    bank(c, state.dark, false);
    c.restore();
    if (!compact) {
      c.save();
      c.translate(0.51 * W, H - 45 * s);
      c.scale(s, s);
      c.globalAlpha = 0.58;
      bank(c, state.dark, true);
      c.restore();
    }
    this.bodies.length = 0;
    for (const [id, u, v, size] of layout) {
      const base = poses[id],
        z = scale * size;
      const beat = time * (0.83 + id * 0.067) + base.phase;
      const age = (now - this.touches[id]) * 0.001;
      const kick = !this.still && age < 2 ? Math.sin(age * Math.PI * 0.5) * Math.exp(-age * 1.45) : 0;
      const angle = base.angle + 0.032 * Math.sin(beat * 0.51);
      const drift = 15 * Math.sin(beat * 0.45) + 6 * Math.sin(beat * 0.92) - 65 * kick;
      const x = W * u + z * drift * Math.cos(angle),
        y = H * v + z * (drift * Math.sin(angle) + 6 * Math.sin(beat * 0.53));
      this.bodies.push({
        x: x - 100 * z * Math.cos(angle),
        y: y - 100 * z * Math.sin(angle),
        radius: Math.max(37, 134 * z),
        id,
      });
      c.save();
      c.translate(x, y);
      c.scale(z, z);
      paintShrimp(c, state.dark, { ...base, angle, beat, flex: kick * 0.53 });
      c.restore();
    }
    const top = H * (compact ? 0.54 : 0.1);
    this.env.motifRect = { x: 0, y: top, w: W, h: H - top };
    this.env.dirtyMotif = true;
  }
}
