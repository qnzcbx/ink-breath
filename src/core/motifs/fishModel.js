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
export function fishModel(seed, pattern) {
  const random = randomFor('carp' + seed);
  const width = (t) => radius(t) * (1 + 0.018 * Math.sin(13 * t + seed));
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
  if (black) {
    for (let i = 0; i < 6; i++)
      band('ink', 0.146, 0.011 + i * 0.004, 0.99 - i * 0.026, 0.32, 0.68 - i * 0.065, 0.36);
    band('ink', 0.32, 0.035, 0.84, 0.39, 0.38, 0.43);
    band('ink', 0.23, 0.012, 0.48, 0.17, 0.53, 0.22);
    band('ink', 0.18, 0.024, 0.4, 0.32, 0.29, 0.16);
    band('ink', 0.32, 0.46, 0.93, 0.43, 0.31, 0.26);
    band('paper', 0.61, 0.16, 0.65, 0.84, 0.095, 0.15);
    band('paper', 0.38, 0.36, 0.93, -0.73, 0.14, 0.19);
  } else {
    band('ink', 0.24, 0.31, 0.92, 0.34, 0.43, 0.45);
    band('ink', 0.2, 0.45, 0.74, 0.05, 0.44, 0.32);
    band('red', 0.62, pattern === 'cap' ? 0.12 : 0.014, 0.43, 0.26, 0.68, 0.48);
    band('red', 0.57, pattern === 'cap' ? 0.16 : 0.055, 0.38, 0.32, 0.5, 0.45);
    if (pattern === 'koi') {
      band('red', 0.6, 0.4, 0.7, 0.52, 0.48, 0.49);
      band('red', 0.59, 0.56, 0.77, 0.13, 0.54, 0.27);
      band('red', 0.46, 0.79, 0.88, 0.47, 0.46, 0.24);
    }
    band('paper', 0.63, 0.35, 0.6, -0.44, 0.34, 0.37);
  }
  // 在积墨边缘生成大小不一、彼此相叠的斑簇。只生成一次。
  const flecks = new Map();
  for (let i = 0; i < 74; i++) {
    const t = 0.04 + random() * 0.89;
    const v = random() * 1.4 - 0.53;
    const color = random() < 0.29 ? 'paper' : black ? 'ink' : t < 0.44 && v > -0.2 ? 'red' : 'wash';
    const r = 0.65 + random() ** 2 * 5.5;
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
      const level = Math.round((0.06 + random() * 0.38) * (j === 0 ? 1 : 0.7) * 14);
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
  const { angle, bend, beat, effort } = pose;
  let x = 0,
    y = 0;
  const nodes = [];
  for (let i = 0; i <= samples; i++) {
    const t = i / samples;
    const a = angle + bend * smooth(t) + (0.025 + 0.3 * t * t) * Math.sin(beat - 4.7 * t) * effort;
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
