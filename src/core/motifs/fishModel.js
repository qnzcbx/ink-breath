import { clamp, noise, randomFor, smooth } from './plumModel.js';

// 吻端、眼窝、鳃盖、肩、腹、尾柄。以弧长比例定位，截面半宽为画稿单位。
const sections = [
  [0, 3],
  [0.012, 11],
  [0.04, 18],
  [0.09, 25],
  [0.17, 32],
  [0.26, 38],
  [0.38, 40],
  [0.51, 37],
  [0.64, 30],
  [0.76, 22],
  [0.89, 14],
  [0.96, 10],
  [1, 9],
];
function radius(t) {
  const i = sections.findIndex(([u]) => u >= t);
  if (i <= 0) return sections[0][1];
  const [x, a] = sections[i - 1],
    [y, b] = sections[i],
    u = (t - x) / (y - x);
  const [lx, l] = sections[Math.max(i - 2, 0)],
    [rx, r] = sections[Math.min(i + 1, sections.length - 1)];
  const m = ((b - l) / (y - lx)) * (y - x),
    n = ((r - a) / (rx - x)) * (y - x);
  return a + (b - a) * smooth(u) + u * (1 - u) * ((1 - u) * m - u * n);
}

// 每个轮廓点储存的是弧长与离轴距离。墨斑、飞白、背线使用同一套局部坐标。
export const samples = 96;
export function fishModel(seed, pattern, lead = false) {
  const random = randomFor('carp' + seed);
  const width = (t) =>
    radius(t) *
    (1 + 0.018 * Math.sin(13 * t + seed)) *
    (lead
      ? 1 + 0.15 * Math.exp(-((t / 0.145) ** 2)) - 0.078 * smooth(t * 3)
      : pattern === 'ink'
        ? 1
        : 1 + 0.114 * Math.sin(t * Math.PI));
  const marks = [];
  function band(color, alpha, start, end, center, span, rough) {
    const pts = [],
      back = [];
    const count = Math.ceil((end - start) * 170) + 6,
      key = marks.length + seed;
    for (let j = 0; j <= count; j++) {
      const u = j / count,
        t = start + (end - start) * u,
        w = width(t);
      const wobble = (noise(t * 13, 1, key) - 0.5) * 0.24;
      const feather = Math.pow(Math.sin(u * Math.PI), 0.36);
      const mid = center + wobble + 0.06 * Math.sin(t * 22 + seed);
      for (const side of [-1, 1]) {
        const irregular = (noise(t * 45, side, key) - 0.5) * 0.67 + (random() - 0.5) * 0.43;
        const v = mid + side * feather * (span + irregular * rough);
        (side === 1 ? pts : back).push([t, v * w]);
      }
    }
    marks.push({ color, alpha, pts: pts.concat(back.reverse()) });
  }
  // 分水，墨从背脊偏向一侧。各层边缘刻意错开。
  for (let i = 0; i < 16; i++) band('wash', 0.045, 0.001, 0.999, 0.25, 0.32 + (15 - i) * 0.078, 0.24);
  const black = pattern === 'ink';
  if (lead) {
    // 浓墨按在额、肩和后背三处，腰间留出断口。尾柄由浓转白。
    for (let i = 0; i < 5; i++) {
      band('ink', 0.16, 0.003, 0.93 - i * 0.036, 0.3, 0.81 - i * 0.102, 0.38);
      band('ink', 0.17, 0.001, 0.33 + i * 0.011, 0.13, 0.92 - i * 0.105, 0.25);
    }
    band('ink', 0.38, 0.024, 0.37, 0.16, 0.57, 0.21);
    band('ink', 0.34, 0.42, 0.87, 0.39, 0.61, 0.55);
    band('ink', 0.31, 0.46, 0.77, 0.57, 0.38, 0.46);
    band('paper', 0.59, 0.105, 0.5, 0.86, 0.136, 0.25);
    band('paper', 0.31, 0.325, 0.48, 0.36, 0.4, 0.62);
    band('paper', 0.34, 0.72, 0.997, 0.66, 0.5, 0.29);
  } else if (black) {
    // 莲下的鱼以淡墨叠染。肩部最实，鳃后断一小笔，后背留浅浅的水光。
    const shoulder = 0.29 + random() * 0.09;
    for (let i = 0; i < 5; i++) {
      band('ink', 0.15, 0.004, 0.96 - i * 0.025, 0.32, 0.79 - i * 0.12, 0.34);
      band('ink', 0.16, 0.008 + i * 0.006, shoulder + i * 0.024, 0.14, 0.76 - i * 0.093, 0.23);
    }
    band('ink', 0.28, shoulder + 0.07, 0.89, 0.5, 0.35, 0.47);
    band('paper', 0.16, shoulder - 0.07, shoulder + 0.13, 0.45, 0.22, 0.29);
    band('paper', 0.12, shoulder - 0.035, shoulder + 0.055, 0.5, 0.12, 0.21);
    band('paper', 0.51, 0.2, 0.83, -0.69, 0.19, 0.15);
    band('paper', 0.36, 0.59, 0.97, 0.81, 0.21, 0.26);
  } else {
    band('ink', 0.25, 0.31, 0.92, 0.34, 0.43, 0.45);
    band('ink', 0.18, 0.45, 0.74, 0.05, 0.44, 0.32);
    band('ink', 0.15, 0.04, 0.74, -0.62, 0.25, 0.24);
    // 朱砂只落在额顶和肩背，露出吻端、两段白背和尾柄。
    const cap = pattern === 'cap';
    band('red', 0.58, cap ? 0.16 : 0.049, cap ? 0.415 : 0.31, 0.3, 0.57, 0.45);
    band('red', 0.64, cap ? 0.19 : 0.09, cap ? 0.34 : 0.235, 0.41, 0.4, 0.39);
    if (pattern === 'koi') {
      band('red', 0.64, 0.38, 0.55, 0.56, 0.41, 0.52);
      band('red', 0.51, 0.45, 0.64, 0.27, 0.31, 0.44);
      band('red', 0.46, 0.71, 0.78, 0.51, 0.31, 0.33);
    }
    band('paper', 0.63, 0.35, 0.6, -0.44, 0.34, 0.37);
  }
  // 在积墨边缘生成大小不一、彼此相叠的斑簇。只生成一次。
  const flecks = new Map();
  for (let i = 0; i < (lead ? 108 : 74); i++) {
    const t = lead ? 0.15 + random() * 0.72 : 0.04 + random() * 0.89;
    const v = lead ? 0.12 + 0.2 * Math.cos(13 * t) - random() * 0.64 : random() * 1.4 - 0.53;
    const red =
      v > -0.16 && (pattern === 'cap' ? t > 0.14 && t < 0.42 : t < 0.3 || (t > 0.37 && t < 0.64));
    const color = random() < (lead ? 0.09 : 0.29) ? 'paper' : black ? 'ink' : red ? 'red' : 'wash';
    const r = lead ? 1.1 + random() ** 2 * 5.2 : 0.65 + random() ** 2 * 5.5;
    for (let j = 0; j < 5; j++) {
      const mid = t + (random() - 0.5) * r * 0.005,
        side = width(t) * v + (random() - 0.5) * r * 2;
      const size = r * (0.21 + random() * 0.74),
        pts = [];
      for (let k = 0; k < 9; k++) {
        const a = (k * Math.PI * 2) / 9,
          rad = size * (0.6 + random() * 0.67);
        pts.push([mid + (rad * Math.cos(a)) / 350, side + rad * Math.sin(a)]);
      }
      const level = Math.round((0.06 + random() * (lead ? 0.54 : 0.38)) * (j === 0 ? 1 : 0.7) * 14);
      const key = color + level;
      if (!flecks.has(key)) flecks.set(key, { color, alpha: level / 14, paths: [] });
      flecks.get(key).paths.push(pts);
    }
  }
  const outline = [],
    radii = [];
  for (let i = 0; i <= samples; i++) radii.push(width(i / samples));
  for (const side of [1, -1])
    for (let i = 0; i <= samples; i++) {
      const j = side > 0 ? i : samples - i;
      outline.push([j / samples, side * radii[j] + random() * 0.96 - 0.48]);
    }
  // 小笔触按同色浓淡合并，避免每帧为每一粒沉墨单独提交路径。
  const grains = Array.from({ length: 8 }, (_, i) => ({
    color: i < 4 ? 'ink' : 'paper',
    alpha: 0.11 + (i % 4) * 0.09,
    points: [],
  }));
  for (let i = 0; i < 460; i++) {
    const t = 0.035 + random() * 0.94;
    const v = i % 4 ? random() * 1.6 - 0.72 : (i % 8 === 0 ? 1 : -1) * (0.94 + random() * 0.12);
    grains[i % 8].points.push([t, width(t) * v, 0.48 + random() ** 2 * 1.69]);
  }
  const rays = Array.from({ length: 23 }, () => ({
    u: random(),
    alpha: 0.06 + random() ** 2 * 0.26,
    tip: 0.48 + 0.52 * random(),
    width: 0.49 + random() * 1.61,
  }));
  return { outline, radii, marks, rays, grains, flecks: [...flecks.values()] };
}

// 沿切线逐段积分，保持转弯时的体长。摆波由头向尾传递，尾柄带动尾叶。
export function spine(model, pose) {
  const { angle, bend, beat, effort, lift = 0, tailImpulse = 0 } = pose;
  let x = 0,
    y = 0;
  const nodes = [];
  for (let i = 0; i <= samples; i++) {
    const t = i / samples;
    // 浮首只弯前段。触碰的短波从尾柄起，叠加在原来的游姿上。
    const a =
      angle +
      bend * smooth(t) +
      (0.025 + 0.3 * t * t) * Math.sin(beat - 4.7 * t) * effort -
      lift * 0.105 * (1 - smooth(t / 0.39)) +
      tailImpulse * 0.108 * smooth((t - 0.71) / 0.27);
    const dx = Math.cos(a),
      dy = Math.sin(a);
    nodes.push({ x, y, dx, dy });
    x += (dx * 400) / samples;
    y += (dy * 400) / samples;
  }
  function at(t, offset = 0) {
    const u = clamp(t) * samples,
      i = Math.min(samples - 1, Math.floor(u)),
      v = u - i;
    const a = nodes[i],
      b = nodes[i + 1];
    return [
      a.x + (b.x - a.x) * v - offset * (a.dy + (b.dy - a.dy) * v),
      a.y + (b.y - a.y) * v + offset * (a.dx + (b.dx - a.dx) * v),
    ];
  }
  function frame(t, side = 0) {
    const i = Math.round(clamp(t) * samples);
    const { dx, dy } = nodes[i];
    const [px, py] = at(t, model.radii[i] * side);
    return (along, across) => [px + along * dx - across * dy, py + along * dy + across * dx];
  }
  // 大量笔触直接提交到当前路径，避免为每一个投影点分配数组。
  function trace(c, points, stride = 1) {
    for (let j = 0; j < points.length; j += stride) {
      const point = points[j],
        u = clamp(point[0]) * samples,
        off = point[1];
      const i = Math.min(samples - 1, Math.floor(u)),
        v = u - i;
      const a = nodes[i],
        b = nodes[i + 1];
      const x = a.x + (b.x - a.x) * v - off * (a.dy + (b.dy - a.dy) * v);
      const y = a.y + (b.y - a.y) * v + off * (a.dx + (b.dx - a.dx) * v);
      if (j === 0) c.moveTo(x, y);
      else c.lineTo(x, y);
    }
    c.closePath();
  }
  return { at, frame, trace };
}
