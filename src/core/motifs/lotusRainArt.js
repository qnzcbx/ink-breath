import { clamp, cubic, mix, noise, randomFor, TAU } from './plumModel.js';
import { leaves, openFlower, budPetals, drip, waterY } from './lotusRainModel.js';

export { drip, waterY };
export { surface, contour, line, dot, stem, mist };
export const bounds = { width: 1821, height: 864 };
const palettes = [
  {
    ink: '#161c18',
    leaf: '#615f48',
    vein: '#1b1b15',
    silk: '#fffaf2',
    pink: '#cf798d',
    red: '#671e33',
    gold: '#bd8843',
    seed: '#f1deb2',
    water: '#635f50',
  },
  {
    ink: '#94aca2',
    leaf: '#526e69',
    vein: '#d7e1cf',
    silk: '#cfbbb0',
    pink: '#af647b',
    red: '#73344a',
    gold: '#bf9555',
    seed: '#dabd8e',
    water: '#a2bfb9',
  },
];

function surface(w, h, scale) {
  const canvas = document.createElement('canvas');
  canvas.width = Math.ceil(w * scale);
  canvas.height = Math.ceil(h * scale);
  const ctx = canvas.getContext('2d');
  ctx.scale(scale, scale);
  return ctx;
}
function dot(c, x, y, rx, ry, color, opacity, angle = 0) {
  c.beginPath();
  c.ellipse(x, y, rx, ry, angle, 0, TAU);
  c.fillStyle = color;
  c.globalAlpha = opacity;
  c.fill();
}
function line(c, points, w, color, opacity) {
  c.beginPath();
  c.moveTo(...points[0]);
  for (let i = 1; i < points.length; i++) c.lineTo(...points[i]);
  c.strokeStyle = color;
  c.lineWidth = w;
  c.globalAlpha = opacity;
  c.stroke();
}
// 短弧拼合叶缘，转折处略收锋。
function contour(points) {
  const path = new Path2D(),
    n = points.length;
  path.moveTo(...points[0]);
  for (let i = 0; i < n; i++) {
    const a = points[(i + n - 1) % n],
      b = points[i],
      d = points[(i + 1) % n],
      e = points[(i + 2) % n];
    path.bezierCurveTo(
      b[0] + (d[0] - a[0]) * 0.14,
      b[1] + (d[1] - a[1]) * 0.14,
      d[0] - (e[0] - b[0]) * 0.14,
      d[1] - (e[1] - b[1]) * 0.14,
      ...d,
    );
  }
  path.closePath();
  return path;
}
// 在独立的小画布上做纸纹置换，保留笔边的积墨与断口。只在生成底稿时采样。
function* bleed(c, left, top, scale, dry, seed, depth, hub) {
  const { width: w, height: h } = c.canvas;
  const src = c.getImageData(0, 0, w, h).data,
    out = c.createImageData(w, h),
    dst = out.data;
  const [cx, cy, rx, ry] = dry;
  for (let j = 0, i = 0; j < h; j++)
    for (let k = 0; k < w; k++, i += 4) {
      if (k === 0 && j % 16 === 0) yield;
      const x = left + k / scale,
        y = top + j / scale;
      const fiber = noise(x * 0.93, y * 1.1, seed) - 0.5;
      const grain = noise(x * 0.24, y * 0.27, seed) - 0.5;
      const bloom = noise(x * 0.07, y * 0.09, seed) - 0.5;
      const shift = grain * 5 + fiber * 2.8;
      const u = Math.round(k + (shift + bloom * 8) * scale);
      const v = Math.round(j + (-shift + 7 * (noise(x * 0.1, y * 0.09, seed + 3) - 0.5)) * scale);
      if (u < 0 || u >= w || v < 0 || v >= h) continue;
      const p = (v * w + u) * 4,
        alpha = src[p + 3];
      if (!alpha) continue;
      // 侧锋掠过的一侧留纸，飞白顺着叶片翻卷的方向自然散开。
      const paper = 1 - ((x - cx) / rx) ** 2 - ((y - cy + (x - cx) * 0.52) / ry) ** 2;
      const gaps = clamp((paper * 0.55 + grain * 0.64 + bloom * 0.82 + fiber * 0.3 - 0.28) * 12);
      const tone =
        grain * 0.11 + bloom * 0.14 + fiber * 0.12 + (noise(x * 0.031, y * 0.034, seed) - 0.5) * 0.19;
      dst[i] = src[p];
      dst[i + 1] = src[p + 1];
      dst[i + 2] = src[p + 2];
      const slope = (x - hub[0]) * 0.005 + (y - hub[1]) * 0.012;
      const lift = clamp(0.82 + slope * 0.96 + tone * 1.6);
      dst[i + 3] = alpha * (1 - gaps) * depth * (1 + tone) * (1 - lift * 0.81);
    }
  c.putImageData(out, 0, 0);
}

function* leaf(ctx, key, p) {
  const { rim, hub, ink, dry } = leaves[key],
    random = randomFor(key);
  const xs = rim.map((pt) => pt[0]),
    ys = rim.map((pt) => pt[1]);
  const x = Math.min(...xs) - 12,
    y = Math.min(...ys) - 12,
    w = Math.max(...xs) - x + 12,
    h = Math.max(...ys) - y + 12;
  const scale = 1.5,
    c = surface(w, h, scale),
    path = contour(rim);
  c.translate(-x, -y);
  c.save();
  c.clip(path);
  const base = c.createLinearGradient(x + w * 0.4, y, x + w * 0.57, y + h);
  base.addColorStop(0, p.ink);
  base.addColorStop(0.54, p.leaf + 'b8');
  base.addColorStop(1, p.leaf + '13');
  c.fillStyle = base;
  c.fill(path);
  // 每道阔笔各自从叶缘向脐部提起，积墨轻重不同，叶背收成透明的薄色。
  for (const [index, end] of rim.entries()) {
    const dx = end[0] - hub[0],
      dy = end[1] - hub[1],
      len = Math.hypot(dx, dy);
    const strength = 0.13 + 0.41 * random();
    const width = (0.065 + random() * 0.12) * w;
    c.save();
    c.translate(...end);
    c.rotate(Math.atan2(-dy, -dx));
    const color = index % 4 === 2 ? p.leaf : p.ink;
    const wash = c.createLinearGradient(0, 0, len, 0);
    wash.addColorStop(0, color);
    wash.addColorStop(0.45, color + 'a4');
    wash.addColorStop(1, color + '00');
    for (let i = 0; i < 6; i++) {
      const reach = len * (0.67 + random() * 0.65);
      dot(
        c,
        reach * 0.36,
        (random() - 0.5) * width * 0.38,
        reach * 0.72,
        width * (0.28 + random() * 0.28),
        wash,
        strength * (dy < -8 ? 0.39 : 0.085),
        random() * 0.22 - 0.11,
      );
    }
    for (let i = 0; i < 32; i++) {
      const off = (random() - 0.5) * width,
        t = len * random();
      line(
        c,
        [
          [t * 0.2, off],
          [t, off * (1 - t / len)],
        ],
        random() * 2 + 0.24,
        random() < 0.7 ? color : p.silk,
        random() * 0.064,
      );
    }
    c.restore();
  }
  for (let i = 0; i < w * 1.7; i++) {
    const px = x + random() * w,
      py = y + random() * h;
    dot(
      c,
      px,
      py,
      random() * 17,
      random() * 8,
      random() < 0.8 ? p.ink : p.silk,
      random() * 0.05,
      Math.atan2(py - hub[1], px - hub[0]),
    );
  }
  c.restore();
  c.strokeStyle = p.ink;
  c.lineWidth = 2.1;
  c.globalAlpha = 0.48;
  c.stroke(path);
  c.setLineDash([15, 3, 2, 9, 7, 17]);
  c.lineWidth = 4;
  c.globalAlpha = 0.3;
  c.stroke(path);
  yield* bleed(c, x, y, scale, dry, key.length * 13, ink, hub);
  // 按叶缘姿态引脉，局部细分支在墨中若隐若现。
  c.save();
  c.clip(path);
  c.lineCap = 'round';
  for (const [i, end] of rim.entries()) {
    if (i % 3 === 1 || Math.hypot(end[0] - hub[0], end[1] - hub[1]) < 28) continue;
    const mid = mix(hub, end, 0.5);
    mid[0] += random() * 36 - 18;
    mid[1] -= random() * 34 - 8;
    const arc = (t) => cubic(hub, mix(hub, mid, 0.54), mid, end, t);
    const pts = Array.from({ length: 31 }, (_, j) => arc(j / 30).map((v) => v + random() * 1.65));
    c.setLineDash([]);
    line(c, pts.slice(0, 13), 1.3, p.vein, ink * 0.27);
    c.setLineDash([8, 1, 3, 2, 12, 1]);
    line(c, pts, random() * 0.65 + 0.37, p.vein, ink * (0.28 + 0.38 * random()));
    for (let j = 13; j < 28; j += 4) {
      const side = rim[(i + (j % 8 === 1 ? 1 : -1) + rim.length) % rim.length];
      const tip = mix(pts[j + 3], side, 0.24);
      line(c, [pts[j], tip, mix(tip, side, 0.16)], 0.55, p.vein, 0.33 * ink);
    }
  }
  c.restore();
  dot(c, ...hub, 5, 2.6, p.ink, 0.7 * ink, -0.27);
  for (let i = 0; i < 105; i++) {
    const [u, v] = rim[Math.floor(random() * rim.length)];
    dot(
      c,
      u + random() * 23 - 11,
      v + random() * 17 - 9,
      random() * 2.2,
      random() * 1.1,
      p.ink,
      random() * 0.65 * ink,
      -0.8,
    );
  }
  ctx.globalAlpha = 1;
  ctx.drawImage(c.canvas, x, y, w, h);
}

function stem(c, p, random, points, width, opacity) {
  const path = Array.from({ length: 97 }, (_, i) => cubic(...points, i / 96));
  for (let i = 0; i < 96; i++) {
    const t = i / 96,
      [x, y] = path[i];
    const shade = opacity * (1 - t * t * 0.97);
    const size = width * (1 - 0.4 * t) + random();
    line(c, [path[i], path[i + 1]], size, p.ink, shade * 0.38);
    line(
      c,
      [
        [x - size * 0.23, y],
        [path[i + 1][0] - size * 0.21, path[i + 1][1]],
      ],
      size * 0.46,
      p.leaf,
      shade * 0.49,
    );
    line(
      c,
      [
        [x - size * 0.19, y],
        [path[i + 1][0] - size * 0.19, path[i + 1][1]],
      ],
      size * 0.13,
      p.silk,
      shade * random() * 0.18,
    );
    if (random() < 0.6)
      dot(c, x + size * (random() - 0.5) * 1.45, y, random() * 1.8, random() * 2, p.vein, shade);
  }
}

function petal(c, p, random, [x, y, width, bend, blush]) {
  const length = Math.hypot(x, y);
  c.save();
  c.rotate(Math.atan2(y, x) + Math.PI / 2);
  const start = [0, 0],
    tip = [0, -length];
  const silk = (k, t) =>
    cubic(
      start,
      [bend + k * width * 0.9, -length * 0.035],
      [bend * 0.52 + k * width * 0.55, -length * 0.86],
      tip,
      t,
    );
  const edge = [];
  for (let i = 0; i <= 48; i++) edge.push(silk(-1, i / 48));
  for (let i = 47; i >= 1; i--) edge.push(silk(1, i / 48));
  const path = contour(
    edge.map(([x, y], i) => [x + random() * 1.7 + Math.sin(i * 0.43) * 1.2, y + random() * 1.45]),
  );
  const grad = c.createLinearGradient(0, -length, 0, 0);
  grad.addColorStop(0, p.red);
  grad.addColorStop(0.087, p.pink);
  grad.addColorStop(0.38, p.silk);
  grad.addColorStop(0.84, p.silk);
  grad.addColorStop(1, p.seed);
  c.globalAlpha = 0.98;
  c.fillStyle = p.silk;
  c.fill(path);
  c.globalAlpha = blush * 0.86;
  c.fillStyle = grad;
  c.fill(path);
  c.strokeStyle = p.red;
  c.globalAlpha = 0.24;
  c.lineWidth = 0.7;
  c.stroke(path);
  c.clip(path);
  for (let i = 0; i < 65; i++) {
    const k = random() * 2 - 1,
      light = random() < 0.68;
    const a = random() * 0.45,
      b = 0.6 + random() * 0.46;
    const pts = Array.from({ length: 18 }, (_, j) => silk(k, a + ((b - a) * j) / 17));
    line(c, pts, random() * 1.6 + 0.24, light ? p.silk : p.red, light ? random() * 0.49 : random() * 0.039);
  }
  line(c, edge.slice(45, 52), 2.6, p.red, 0.68 * blush);
  line(c, edge.slice(40, 61), 0.98, p.red, 0.65 * blush);
  c.restore();
}
function flower(c, p, random, x, y, size, angle, open = false) {
  c.save();
  c.translate(x, y);
  c.rotate(angle);
  c.scale(size, size);
  for (let i = -1; i <= 1; i++) {
    const path = contour([
      [0, -4],
      [i * 18, 4],
      [i * 23, 16],
      [i * 9, 11],
    ]);
    c.globalAlpha = 0.7;
    c.fillStyle = p.leaf;
    c.fill(path);
  }
  for (const spec of open ? openFlower.back : budPetals) petal(c, p, random, spec);
  if (open) {
    for (let i = 0; i < 96; i++) {
      const a = random() * 2.6 - 1.3,
        r = 40 + random() * 23;
      const u = Math.sin(a) * r,
        v = -31 - Math.cos(a) * r * 0.85 + random() * 12;
      line(
        c,
        [
          [0, -7],
          [u * 0.76, v * 0.65],
          [u, v],
        ],
        0.73,
        p.gold,
        0.75,
      );
      dot(c, u, v, 1 + random(), random() * 2.6, p.gold, 0.85, a);
    }
    c.save();
    c.translate(-6, -69);
    c.rotate(-0.24);
    const cup = contour([
      [-25, 0],
      [-16, 26],
      [0, 40],
      [19, 24],
      [25, 0],
    ]);
    c.globalAlpha = 1;
    c.fillStyle = p.seed;
    c.fill(cup);
    for (let i = -22; i <= 22; i++)
      line(
        c,
        [
          [i, 0],
          [i * 0.29, 32],
        ],
        1,
        p.gold,
        random() * 0.5,
      );
    dot(c, 0, 0, 26, 11, p.leaf, 0.98);
    dot(c, 0, -1, 24, 10, p.seed, 1);
    for (let i = 0; i < 12; i++) {
      const a = i * 2.4,
        r = Math.sqrt(i / 12);
      dot(c, r * 20 * Math.sin(a), r * 8 * Math.cos(a) - 1, 2.3, 1.55, '#6c562c', 0.83, -0.2);
    }
    c.restore();
    for (const spec of openFlower.front) petal(c, p, random, spec);
  }
  c.restore();
}

// 水边碎笔和远处水气。数道参差的淡墨共用走向，各自带有不同的笔腹。
function mist(c, p, random, points, width, opacity) {
  const spine = Array.from({ length: 100 }, (_, i) => cubic(...points, i / 99));
  for (let i = 0; i < 66; i++) {
    const offset = (random() - 0.5) * width,
      start = Math.floor(random() * 42),
      len = 32 + Math.floor(random() * 27);
    const path = spine
      .slice(start, start + len)
      .map(([x, y], j) => [
        x + random() * 6,
        y + offset * (0.42 + noise(x * 0.012, y * 0.012, i % 5)) + random() * 3 + 4 * Math.sin(j * 0.3),
      ]);
    line(c, path, 1 + random() * width * 0.29, p.water, opacity * (0.025 + random() * 0.095));
    if (i % 4 === 0) {
      const upper = path.map(([x, y], j) => [
        x,
        y - Math.sin((j / len) * Math.PI) * width * (0.14 + random() * 0.08),
      ]);
      c.fillStyle = p.water;
      c.globalAlpha = opacity * 0.17;
      c.fill(contour([...upper, ...path.reverse()]));
    }
  }
}
function water(c, p, random) {
  mist(
    c,
    p,
    random,
    [
      [-240, 491],
      [140, 202],
      [60, 636],
      [880, 539],
    ],
    92,
    0.083,
  );
  mist(
    c,
    p,
    random,
    [
      [91, 617],
      [405, 494],
      [389, 567],
      [801, 553],
    ],
    58,
    0.068,
  );
  mist(
    c,
    p,
    random,
    [
      [1106, 108],
      [1312, 119],
      [1297, 367],
      [1705, 228],
    ],
    40,
    0.095,
  );
  mist(
    c,
    p,
    random,
    [
      [1133, 216],
      [1581, 397],
      [1525, 63],
      [1943, 243],
    ],
    69,
    0.136,
  );
  mist(
    c,
    p,
    random,
    [
      [1303, 731],
      [1541, 580],
      [1523, 315],
      [1938, 425],
    ],
    40,
    0.24,
  );
  // 荷梗入水处以断续的竖痕接入浅滩，顶部保留白纸。
  for (const [x, y, size] of [
    [480, 788, 57],
    [1097, 712, 88],
    [1131, 766, 108],
    [1464, 792, 110],
    [1549, 749, 85],
    [1595, 544, 68],
  ]) {
    for (let i = 0; i < 230; i++) {
      const u = x + (random() - 0.5) * size * 1.8,
        v = y + (random() - 0.5) * size * 0.59;
      const len = random() ** 3 * size * 0.74;
      dot(c, u, v, random() * 18, random() * 10, p.water, 0.053 * random(), -random());
      line(
        c,
        [
          [u, v],
          [u - 2, v + len * 0.2],
          [u - 1, v + len * 0.5],
          [u - 4, v + len],
        ],
        random() ** 3 * 10 + 0.5,
        p.water,
        random() * 0.066,
      );
    }
  }
  for (const [x, y, w] of [
    [220, 714, 338],
    [697, 668, 176],
    [741, 753, 506],
    [1156, 791, 471],
    [1451, 767, 344],
    [646, 816, 237],
  ]) {
    for (let i = 0; i < 77; i++) {
      const u = x + (random() - 0.5) * w * 1.4,
        v = y + (random() - 0.5) * w * 0.13;
      dot(
        c,
        u,
        v,
        w * random() * 0.39,
        random() ** 3 * 6 + 0.22,
        p.water,
        random() * 0.078,
        (random() - 0.5) * 0.083,
      );
    }
  }
  for (let i = 0; i < 20; i++) {
    const r = 21 + i * 10.2;
    const angle = random() * TAU;
    c.beginPath();
    c.ellipse(
      drip[0] + random() * 4,
      waterY + random() * 2,
      r,
      r * 0.141,
      0,
      angle,
      angle + random() * 4.9 + 0.5,
    );
    c.strokeStyle = p.water;
    c.lineWidth = random() * 2.7 + 0.4;
    c.globalAlpha = 0.23 * (1 - i / 22);
    c.stroke();
  }
  for (const [x, y, w] of [
    [140, 702, 58],
    [267, 708, 38],
    [323, 684, 42],
    [464, 766, 79],
    [552, 760, 65],
    [672, 801, 63],
    [1044, 832, 86],
    [1062, 740, 55],
    [1144, 730, 49],
    [601, 728, 30],
  ]) {
    const density = y < 730 ? 0.24 : 0.63;
    const count = 5 + Math.floor(random() * 4),
      rotation = random() * TAU;
    for (let i = 0; i < count; i++) {
      const a = (i * TAU) / count + rotation;
      const points = [[x + random() * 6, y + random() * 3]];
      const size = w * (0.7 + random() * 0.44);
      for (let j = 0; j < 16; j++) {
        const t = a + (j * TAU) / (count * 15),
          r = size * (0.76 + 0.22 * Math.sin(j * 0.2) + random() * 0.065);
        points.push([x + r * Math.cos(t), y + r * Math.sin(t) * 0.192 + random() * 1.7]);
      }
      const path = contour(points);
      c.fillStyle = p.leaf;
      c.globalAlpha = random() * 0.16 + density * 0.49;
      c.fill(path);
      c.fillStyle = p.ink;
      c.globalAlpha = random() * density * 0.82;
      c.fill(path);
      line(c, points.slice(5, 13), 1, p.ink, density);
    }
    for (let i = 0; i < 29; i++)
      dot(
        c,
        x + (random() - 0.5) * w * 2.8,
        y + random() * w * 0.41,
        w * random() * 0.32,
        random() * 2,
        p.water,
        random() * 0.15,
      );
  }
}
function* compose(c, p) {
  c.lineCap = 'round';
  c.lineJoin = 'round';
  water(c, p, randomFor('pond'));
  const stalk = (coords, width, opacity) =>
    stem(c, p, randomFor('stem' + coords[0]), coords, width, opacity);
  yield;
  yield* leaf(c, 'shadow', p);
  yield* leaf(c, 'far', p);
  yield* leaf(c, 'side', p);
  stalk(
    [
      [1610, 391],
      [1580, 492],
      [1545, 502],
      [1591, 641],
    ],
    6,
    0.85,
  );
  stalk(
    [
      [1575, 622],
      [1578, 690],
      [1545, 761],
      [1543, 854],
    ],
    6,
    0.81,
  );
  flower(c, p, randomFor('high'), 1610, 392, 1, 0.02);
  stalk(
    [
      [1608, 710],
      [1586, 760],
      [1579, 776],
      [1570, 840],
    ],
    4,
    0.69,
  );
  flower(c, p, randomFor('low'), 1608, 714, 0.84, 0.26);
  yield;
  yield* leaf(c, 'back', p);
  stalk(
    [
      [1096, 662],
      [1109, 712],
      [1165, 735],
      [1180, 783],
    ],
    7,
    0.91,
  );
  yield* leaf(c, 'curl', p);
  // 卷边上湿润的一线将露珠引向最低点，边口落墨收住叶形。
  const [tx, ty] = drip;
  c.save();
  c.translate(tx, ty);
  c.beginPath();
  c.moveTo(-4, -16);
  c.quadraticCurveTo(-7, -6, 0, 1);
  c.quadraticCurveTo(4, -6, 28, -14);
  const edge = c.createLinearGradient(0, 0, 26, -12);
  edge.addColorStop(0, p.ink);
  edge.addColorStop(1, p.ink + '00');
  c.strokeStyle = edge;
  c.globalAlpha = 0.69;
  c.lineWidth = 1.2;
  c.stroke();
  c.beginPath();
  c.moveTo(-1, 0);
  c.bezierCurveTo(-3, -8, 13, -14, 30, -23);
  c.lineWidth = 1.15;
  const glint = c.createLinearGradient(0, 0, 27, -21);
  glint.addColorStop(0, '#fffdf5dc');
  glint.addColorStop(0.52, '#fffdf564');
  glint.addColorStop(1, '#fffdf500');
  c.strokeStyle = glint;
  c.setLineDash([10, 2, 5, 3, 9]);
  c.stroke();
  for (const [x, y, r] of [
    [3, -7, 1.95],
    [9, -11, 0.94],
    [24, -20, 1.25],
  ]) {
    dot(c, x, y, r * 1.25, r, p.ink, 0.69, -0.58);
    dot(c, x - 0.5, y - 0.6, r * 0.94, r * 0.73, '#fffdf5', 0.85, -0.58);
  }
  c.restore();
  stalk(
    [
      [1441, 641],
      [1428, 722],
      [1435, 765],
      [1403, 868],
    ],
    5,
    0.62,
  );
  yield* leaf(c, 'middle', p);
  stalk(
    [
      [1265, 562],
      [1291, 625],
      [1268, 660],
      [1308, 768],
    ],
    7,
    0.91,
  );
  flower(c, p, randomFor('bloom'), ...openFlower.center, 1, 0, true);
  yield;
  yield* leaf(c, 'front', p);
  // 超宽容器露出的画纸边缘自然收淡。
  const fade = c.createLinearGradient(0, 0, 125, 0);
  fade.addColorStop(0, 'transparent');
  fade.addColorStop(1, 'black');
  c.globalCompositeOperation = 'destination-in';
  c.fillStyle = fade;
  c.fillRect(0, 0, bounds.width, bounds.height);
}

export async function paintLotusRain(dark, signal) {
  const c = surface(bounds.width, bounds.height, 1.5);
  let deadline = performance.now() + 7;
  for (const _ of compose(c, palettes[+dark])) {
    if (performance.now() < deadline) continue;
    if (globalThis.scheduler?.yield) await globalThis.scheduler.yield();
    else await new Promise((resolve) => setTimeout(resolve, 0));
    if (signal.aborted) return;
    deadline = performance.now() + 7;
  }
  return c.canvas;
}
