import type { InkRuntime } from '../types';
import { clamp } from '../math';
import { stacked } from '../sceneLayout';
import { bankArt, duckweedArt, paintFish, type FishPose } from './fishArt.js';
import { usesPortraitLotusFish } from './PondComposition';

type Swimmer = Pick<FishPose, 'pattern' | 'seed' | 'alpha' | 'angle' | 'bend'> & {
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
    angle: -0.92,
    bend: 1.52,
    seed: 13,
    phase: 4,
    rate: 1.32,
    alpha: 0.61,
    pattern: 'cap',
  },
  {
    x: 533,
    y: 778,
    scale: 0.52,
    angle: 3.29,
    bend: 0.25,
    seed: 59,
    phase: 2.1,
    rate: 1.06,
    alpha: 0.87,
    pattern: 'koi',
  },
  {
    x: 952,
    y: 509,
    scale: 1.12,
    angle: 2.04,
    bend: 1.45,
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
    const x = w * 0.79 - 952 * scale,
      y = h * 0.67 - 509 * scale;
    return {
      x,
      y,
      scale,
      fish: [
        { ...school[1], scale: 0.61, x: (w * 0.55 - x) / scale, y: (h * 0.858 - y) / scale },
        school[2],
      ],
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

// 组合意象沿用原来的鱼数、中心、转角与荷叶前后次序。短尾适配原画幅。
function lotusSchool(env: InkRuntime) {
  const { W, H } = env,
    portrait = usesPortraitLotusFish(env),
    small = W < 740;
  const scale = portrait
    ? Math.min(W / 1100, H / 1900)
    : small
      ? Math.min(W / 690, H / 980, 0.73)
      : Math.min(W / 1450, H / 920, 1.05);
  const x = W * (portrait ? 0.195 : 0.08),
    y = H * (portrait ? 0.861 : small ? 0.66 : 0.59);
  const locations = portrait
    ? [[0, 0, 1.25, 0.3, 0.34]]
    : small
      ? [
          [112, 210, 0.9, -0.56, -0.74],
          [246, 182, 0.78, 0.16, 0.28],
        ]
      : [
          [262, 188, 1.18, 1.7, -1.2],
          [760, 150, 0.92, 0.3, 0.36],
        ];
  const fish = locations.map(
    ([x, y, s, rot, bend], i): Swimmer => ({
      ...school[portrait ? 1 : 2 - i],
      x,
      y,
      scale: s * 0.64,
      angle: Math.PI / 2 + rot - bend / 2,
      bend,
      alpha: portrait ? 0.6 : small ? (i ? 0.62 : 0.74) : i ? 0.88 : 0.95,
      pattern: 'ink',
    }),
  );
  return { x, y, scale, fish };
}

export function createFish(env: InkRuntime) {
  // 指针只设置目标偏移。以实际帧间隔追随，避免触点跨过中轴时突然翻向。
  const response = new Map<number, { x: number; y: number; strength: number }>();
  let last = 0;
  return function drawFish(c: CanvasRenderingContext2D, time = 0) {
    const { W, H, fishPointer, state } = env;
    const pond = !!env.pondScene?.hasLotus;
    const view = pond ? lotusSchool(env) : shoal(W, H);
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
      const driftX = pond
        ? Math.sin(sec * 0.22) * 6
        : Math.sin(sec * 0.22 * f.rate) * (phone ? 25 : f.seed === 13 ? -66 : 49);
      const driftY = pond ? Math.cos(sec * 0.27) * 5 : Math.cos(sec * 0.27 * f.rate) * 17;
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
      const effort = 0.8 + 0.21 * Math.cos(sec * 0.37) + 0.46 * move.strength;
      const beat = sec * f.rate + 0.47 * Math.sin(sec * 0.37);
      const turn = Math.sin(sec * 0.41) * (pond ? 0.048 : 0.092);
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
          bend: f.bend + 0.16 * Math.sin(sec * 0.35) - turn * 1.6 - (pond ? 0 : 0.16 * move.strength),
        },
        state.dark,
      );
      c.restore();
    }
    c.restore();
    const top = Math.max(0, pond ? y - 235 * scale : y + 315 * scale);
    env.motifRect = { x: Math.max(0, x), y: top, w: Math.min(W, 1500 * scale), h: H - top };
  };
}
