import type { InkRuntime } from '../types';
import { clamp, smooth } from '../math';
import { stacked } from '../sceneLayout';
import { bankArt, duckweedArt, paintBubble, paintFish, type FishPose } from './fishArt.js';
import { pondLayout } from './PondComposition';
import { drawPondWater } from './lotusFishArt.js';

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
    // 短屏里两条游线至少相隔 390 个画稿单位，给摆尾都留出余量。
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
  // 短屏保持鱼身尺寸，收一点尾梢，并把穿叶游线压低，给两尾留出水道。
  const tight = phone ? clamp((2.08 - env.H / env.W) / 0.26, 0, 1) : 0;
  const fish: Swimmer[] = [];
  if (!phone)
    fish.push({
      ...school[2],
      x: portrait ? 1054 : 449,
      y: portrait ? 463 : 680,
      scale: portrait ? 0.73 : 0.71,
      tailScale: 1.12,
      rate: 0.84,
      angle: 3.79,
      bend: -1.19,
      alpha: 0.94,
    });
  // 手机保留斜向上游的中鱼，吻端避开试写行，尾部留给下方穿叶的小鱼。
  if (!portrait || phone)
    fish.push({
      ...school[1],
      pattern: 'ink',
      x: phone ? 970 : 781,
      y: phone ? clamp((env.H * 0.61 - view.y) / view.scale, 220, 313) : 541,
      scale: phone ? 0.71 : 0.51,
      tailScale: 1.19 - 0.15 * tight,
      rate: 1.02,
      angle: 1.82,
      bend: 0.55,
      alpha: 0.86,
    });
  // 叶下稍歇，出水时加快划动。相位始终向前，不改变绕叶路径。
  const phase = time * 0.22 - 1.16 + 0.15 * Math.sin(time * 0.44);
  const rx = portrait ? 182 : 155,
    ry = portrait ? 96 - 14 * tight : 72;
  const heading = (q: number) => Math.atan2(-ry * Math.sin(q), -rx * Math.cos(q));
  const angle = heading(phase - 0.12);
  const turn = heading(phase - 1.04) - angle;
  fish.push({
    ...school[0],
    pattern: 'ink',
    x: (phone ? 905 : 951) + rx * Math.sin(phase),
    y: (phone ? 726 + 34 * tight : 747) - ry * Math.cos(phase),
    scale: portrait ? 0.43 : 0.375,
    tailScale: 0.95,
    rate: 1.29,
    angle,
    bend: Math.atan2(Math.sin(turn), Math.cos(turn)),
    alpha: 0.79,
  });
  return { ...view, fish };
}

// 两个场景只共用轮廓命中和尾部短波。莲池继续按原游线绕叶。
function pondPose(f: Swimmer, time: number) {
  const sec = time + f.phase;
  const cycle = sec * f.rate;
  const glide = Math.sin(cycle * 0.26 + 0.23 * Math.sin(cycle * 0.53));
  const circlesLeaf = f.seed === 13;
  const turn = Math.sin(sec * 0.41) * 0.048;
  return {
    ...f,
    pond: true,
    x: f.x + (circlesLeaf ? 0 : 30 * glide),
    y:
      f.y +
      (circlesLeaf
        ? 0
        : f.seed === 91
          ? 13 * glide + 6 * Math.sin(cycle * 0.46)
          : 16 * Math.cos(cycle * 0.27)),
    effort: (0.8 + 0.21 * Math.cos(sec * 0.37)) * (circlesLeaf ? 0.86 : 0.72),
    beat: cycle + 0.47 * Math.sin(sec * 0.37),
    angle: f.angle + turn,
    bend: f.bend + 0.12 * Math.sin(sec * 0.35) - turn * 1.6,
    lift: 0,
    paddle: 1,
  };
}

const ease = (t: number) => smooth(clamp(t, 0, 1));

// 每次浮首间隔约 16～28 秒。直接由场景时间求最近一次，跳帧也无需补发。
function breathAt(age: number) {
  const start = (i: number) => 22 * i + 3.25 * Math.sin(i * 2.37);
  let index = Math.floor((age + 3.25) / 22);
  if (start(index) > age) index--;
  return { index, elapsed: index > 0 ? age - start(index) : Infinity };
}

function restingPose(f: Swimmer, age: number, phone: boolean, breath: number) {
  const lead = f.pattern === 'ink';
  const cycle = age * f.rate * 0.83 + f.phase;
  // 相位连续向前，划水之后同时放慢尾拍和漂移，再短暂停驻。
  const tide = cycle * 0.41 + 0.35 * Math.sin(cycle * 0.19 + f.phase);
  const beat = cycle - 1.64 * Math.sin(tide);
  const stroke = (1 - Math.cos(tide)) * 0.5;
  const glide = Math.sin(beat * 0.27 + 0.18 * Math.sin(beat * 0.56));
  const turn = Math.sin(beat * 0.43) * (lead ? 0.056 : 0.039);
  const lift = lead ? ease(breath / 1.55) * (1 - ease((breath - 1.87) / 2.17)) : 0;
  return {
    ...f,
    pond: false,
    lift,
    x: f.x + glide * (phone ? 14 : f.pattern === 'cap' ? -27 : lead ? 24 : 17) + lift * 7,
    y:
      f.y + (lead ? -11 * glide + 3.5 * Math.sin(beat * 0.57) : 6.5 * Math.cos(beat * 0.32)) - lift * 17,
    beat,
    effort: (0.11 + 0.49 * stroke) * (lead ? 0.62 : f.pattern === 'cap' ? 0.95 : 0.83),
    angle: f.angle + turn,
    bend: f.bend + 0.044 * Math.sin(beat * 0.35) - turn * 1.6,
    paddle: 0.045 + 0.66 * stroke ** 4,
  };
}

// 由出生时刻还原吻端坐标。随后在画稿坐标里独立上浮，不跟随鱼头。
function bubbles(
  c: CanvasRenderingContext2D,
  dark: boolean,
  f: Swimmer,
  phone: boolean,
  age: number,
  breath: ReturnType<typeof breathAt>,
) {
  const { index, elapsed } = breath;
  if (elapsed < 1.25 || elapsed > 5.6) return;
  const releases = [
    [1.25, 6.2, 3.35, 31],
    [1.7, 3.8, 2.75, 26],
    [2.08, 2.65, 2.37, 22],
  ];
  for (let i = 0; i < (index % 2 ? 3 : 2); i++) {
    const [birth, size, life, speed] = releases[i];
    const t = elapsed - birth;
    if (t < 0 || t >= life) continue;
    const mouth = restingPose(f, age - t, phone, birth);
    const x = mouth.x + 4 + Math.sin(t * 2.1 + i) * 3 + (i === 1 ? -3 : 4) * t;
    const y = mouth.y - 6 - t * speed;
    paintBubble(
      c,
      dark,
      x,
      y,
      size * (0.6 + 0.4 * ease(t / 0.45)),
      ease(t / 0.24) * ease((life - t) / 0.91),
    );
  }
}

type Silhouette = { seed: number; x: number; y: number; scale: number; paths: Path2D[] };

export function createFish(env: InkRuntime) {
  const outlines: Silhouette[] = [];
  const impulses = new Map<number, number>();
  const touching = new Set<number>();
  // 用独立、无缩放的上下文测试鱼身和两片尾鳍，坐标不受主画布 DPR 影响。
  const probe = document.createElement('canvas').getContext('2d')!;
  function hit(x: number, y: number, time: number, dx = 0, dy = 0) {
    let crossed = false;
    const steps = Math.min(80, Math.max(1, Math.ceil(Math.hypot(dx, dy) / 6)));
    for (const f of outlines) {
      const { scale, seed } = f;
      probe.lineWidth = 5 / scale;
      const inside = (t: number) => {
        const u = (x - dx * t - f.x) / scale,
          v = (y - dy * t - f.y) / scale;
        if (Math.abs(u) > 660 || Math.abs(v) > 660) return false;
        return f.paths.some(
          (path) => probe.isPointInPath(path, u, v) || probe.isPointInStroke(path, u, v),
        );
      };
      const contact = inside(0);
      let swept = contact;
      for (let j = 1; !swept && j < steps; j++) swept = inside(j / steps);
      if (swept && !touching.has(seed) && time - (impulses.get(seed) ?? -Infinity) > 1.85)
        impulses.set(seed, time);
      if (contact) touching.add(seed);
      else touching.delete(seed);
      crossed ||= swept;
    }
    return crossed;
  }
  function drawFish(c: CanvasRenderingContext2D, time = 0) {
    const { W, H, state } = env;
    const pond = !!env.pondScene?.hasLotus;
    const age = time - state.motifCreateTime / 1000;
    const pondView = pond ? lotusSchool(env, age) : undefined;
    const view = pondView ?? shoal(W, H);
    if (env.pondScene?.lotusFish && pondView)
      drawPondWater(c, env.pondScene.lotusFish, pondView, W, H, age);
    const phone = !pond && view.fish.length === 2;
    const { x, y, scale } = view;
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

    outlines.length = 0;
    const breath = breathAt(age);
    if (!pond) bubbles(c, state.dark, school[2], phone, age, breath);
    for (const f of view.fish) {
      const pose = pond ? pondPose(f, time) : restingPose(f, age, phone, breath.elapsed);
      const u = clamp((time - (impulses.get(f.seed) ?? -Infinity)) / 1.32, 0, 1);
      const tailImpulse = Math.sin(Math.PI * u) ** 2 * Math.sin(2 * Math.PI * u);
      c.save();
      c.translate(pose.x, pose.y);
      c.scale(f.scale, f.scale);
      const paths = paintFish(c, { ...pose, tailImpulse }, state.dark);
      outlines.push({
        paths,
        seed: f.seed,
        x: x + pose.x * scale,
        y: y + pose.y * scale,
        scale: scale * f.scale,
      });
      c.restore();
    }
    c.restore();
    const top = Math.max(0, pond ? y + 260 * scale : y + 315 * scale);
    env.motifRect = { x: Math.max(0, x), y: top, w: Math.min(W, 1500 * scale), h: H - top };
  }
  return Object.assign(drawFish, {
    hit,
    release() {
      touching.clear();
    },
    reset() {
      touching.clear();
      impulses.clear();
      outlines.length = 0;
    },
  });
}
