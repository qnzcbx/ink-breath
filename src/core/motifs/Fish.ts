import type { InkRuntime } from '../types';
import { clamp } from '../math';
import { stacked } from '../sceneLayout';
import { bankArt, duckweedArt, paintFish, type FishPose } from './fishArt.js';
import { pondLayout } from './PondComposition';

type Swimmer = Pick<FishPose, 'pattern' | 'seed' | 'alpha' | 'angle' | 'bend' | 'tailScale'> & {
  x: number;
  y: number;
  scale: number;
  phase: number;
  rate: number;
};

// 以吻端定位。大鱼向右上收头，朱砂鱼从左下穿入，最远一尾迎面游回。
const school: Swimmer[] = [
  {
    x: 1100,
    y: 624,
    scale: 0.4,
    angle: -0.9,
    bend: 1.73,
    seed: 13,
    phase: 4,
    rate: 1.32,
    alpha: 0.72,
    pattern: 'cap',
  },
  {
    x: 558,
    y: 800,
    scale: 0.52,
    angle: 3.21,
    bend: 0.15,
    seed: 59,
    phase: 2.1,
    rate: 1.06,
    alpha: 0.94,
    pattern: 'koi',
  },
  {
    x: 952,
    y: 509,
    scale: 1.12,
    angle: 2.09,
    bend: 1.56,
    seed: 91,
    phase: 0.3,
    rate: 0.88,
    alpha: 1,
    pattern: 'ink',
  },
];

function shoal(w: number, h: number) {
  // 手机以一浓一朱两尾错层取景，保留完整的尾摆空间。
  if (w <= 600 && h > w) {
    const scale = Math.min(w / 906, h / 1540);
    // 短屏里两条游线至少相隔 390 个画稿单位，给摆尾和指针避让都留出余量。
    const gap = Math.max(h * 0.2, 390 * scale);
    const x = w * 0.79 - 952 * scale,
      y = h * 0.81 - gap * 0.7 - 509 * scale;
    return {
      x,
      y,
      scale,
      fish: [{ ...school[1], scale: 0.61, x: (w * 0.53 - x) / scale, y: 509 + gap / scale }, school[2]],
    };
  }
  const compact = stacked(w, h);
  const scale = compact ? Math.min(w / 1260, h / 1330) : Math.min(w / 1690, h / 1030);
  const x = compact ? w * 0.5 - 755 * scale : w * 0.5 - 910 * scale;
  const y =
    h -
    (compact
      ? Math.min(h * 0.11, Math.max(25, (h - 1200 * scale) * 0.4))
      : Math.max(0, h - 925 * scale) * 0.36) -
    884 * scale;
  return { x, y, scale, fish: school };
}

// 以吻端为锚点。小鱼绕卷叶走一圈，沿途的弦方向决定头部朝向与身体的弯度。
function lotusSchool(env: InkRuntime, time: number) {
  const view = pondLayout(env.W, env.H);
  const { portrait, phone } = view;
  const fish: Swimmer[] = [];
  if (!phone)
    fish.push({
      ...school[2],
      x: portrait ? 1054 : 476,
      y: portrait ? 463 : 680,
      scale: portrait ? 0.73 : 0.71,
      tailScale: 1.12,
      rate: 0.84,
      angle: 3.79,
      bend: -1.19,
      alpha: 0.82,
    });
  // 手机保留斜向上游的中鱼，吻端避开试写行，尾部留给下方穿叶的小鱼。
  if (!portrait || phone)
    fish.push({
      ...school[1],
      pattern: 'ink',
      x: phone ? 970 : 781,
      y: phone ? clamp((env.H * 0.61 - view.y) / view.scale, 220, 330) : 541,
      scale: phone ? 0.71 : 0.51,
      tailScale: 1.19,
      rate: 1.02,
      angle: 1.82,
      bend: 0.55,
      alpha: 0.75,
    });
  // 叶下稍歇，出水时加快划动。相位始终向前，不改变绕叶路径。
  const phase = time * 0.22 - 1.16 + 0.15 * Math.sin(time * 0.44);
  const rx = portrait ? 182 : 155,
    ry = portrait ? 96 : 72;
  const heading = (q: number) => Math.atan2(-ry * Math.sin(q), -rx * Math.cos(q));
  const angle = heading(phase - 0.12);
  const turn = heading(phase - 1.04) - angle;
  fish.push({
    ...school[0],
    pattern: 'ink',
    x: (phone ? 905 : 951) + rx * Math.sin(phase),
    y: (phone ? 726 : 747) - ry * Math.cos(phase),
    scale: portrait ? 0.43 : 0.375,
    tailScale: 0.95,
    rate: 1.29,
    angle,
    bend: Math.atan2(Math.sin(turn), Math.cos(turn)),
    alpha: 0.69,
  });
  return { ...view, fish };
}

export function createFish(env: InkRuntime) {
  // 指针只设置目标偏移。以实际帧间隔追随，避免触点跨过中轴时突然翻向。
  const response = new Map<number, { x: number; y: number; strength: number }>();
  let last = 0;
  return function drawFish(c: CanvasRenderingContext2D, time = 0) {
    const { W, H, fishPointer, state } = env;
    const pond = !!env.pondScene?.hasLotus;
    const view = pond ? lotusSchool(env, time - state.motifCreateTime / 1000) : shoal(W, H);
    const phone = !pond && view.fish.length === 2;
    const { x, y, scale } = view;
    const dt = clamp(time - last, 0, 0.12);
    if (time - last > 0.7) response.clear();
    last = time;
    if (!pond) {
      const s = scale * (stacked(W, H) ? 0.68 : 1);
      if (!phone) c.drawImage(bankArt(state.dark), 0, y + 850 * scale - 640 * s, 480 * s, 640 * s);
      const d = phone ? W / 1170 : Math.min(W / 1760, H / 1260);
      c.drawImage(
        duckweedArt(state.dark),
        W - 520 * d,
        H - 280 * d - Math.min(H * 0.06, 45),
        520 * d,
        280 * d,
      );
    }
    c.save();
    c.translate(x, y);
    c.scale(scale, scale);
    for (const f of view.fish) {
      const sec = time + f.phase;
      const lead = !pond && f.pattern === 'ink';
      // 划水后短暂滑行。向前时鱼头微抬，转向时鱼身稍迟再跟上。
      const cycle = sec * f.rate;
      const glide = Math.sin(cycle * 0.26 + 0.23 * Math.sin(cycle * 0.53));
      const circlesLeaf = pond && f.seed === 13;
      const driftX = pond
        ? circlesLeaf
          ? 0
          : 30 * glide
        : glide * (phone ? 28 : f.pattern === 'cap' ? -53 : lead ? 48 : 34);
      const driftY = pond
        ? circlesLeaf
          ? 0
          : f.seed === 91
            ? 13 * glide + 6 * Math.sin(cycle * 0.46)
            : 16 * Math.cos(cycle * 0.27)
        : lead
          ? -22 * glide + 7 * Math.sin(cycle * 0.57)
          : Math.cos(cycle * 0.32) * 13;
      const px = f.x + driftX,
        py = f.y + driftY;
      const dx = x + px * scale - fishPointer.x,
        dy = y + py * scale - fishPointer.y;
      const distance = Math.hypot(dx, dy);
      const attention = clamp(1 - (time - fishPointer.t) / 2.6, 0, 1) * clamp(1 - distance / 220, 0, 1);
      const move = response.get(f.seed) ?? { x: 0, y: 0, strength: 0 };
      const follow = 1 - Math.exp(-6 * dt);
      move.x += ((attention * 35 * dx) / (distance || 1) - move.x) * follow;
      move.y += ((attention * 35 * dy) / (distance || 1) - move.y) * follow;
      move.strength += (attention - move.strength) * follow;
      response.set(f.seed, move);
      const effort =
        (0.8 + 0.21 * Math.cos(sec * 0.37) + 0.46 * move.strength) *
        (lead ? 0.64 : pond ? (circlesLeaf ? 0.86 : 0.72) : 1);
      const beat = cycle + 0.47 * Math.sin(sec * 0.37);
      const turn = Math.sin(sec * 0.41) * (pond ? 0.048 : lead ? 0.108 : 0.078);
      c.save();
      c.translate(px + move.x, py + move.y);
      c.scale(f.scale, f.scale);
      paintFish(
        c,
        {
          ...f,
          pond,
          effort,
          beat,
          angle: f.angle + turn + move.strength * 0.17,
          bend:
            f.bend +
            (pond ? 0.12 : 0.085) * Math.sin(sec * 0.35) -
            turn * 1.6 -
            (pond ? 0 : 0.16 * move.strength),
        },
        state.dark,
      );
      c.restore();
    }
    c.restore();
    const top = Math.max(0, pond ? y + 260 * scale : y + 315 * scale);
    env.motifRect = { x: Math.max(0, x), y: top, w: Math.min(W, 1500 * scale), h: H - top };
  };
}
