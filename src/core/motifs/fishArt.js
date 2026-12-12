import { fishModel, spine, samples } from './fishModel.js';
import { cubic, randomFor } from './plumModel.js';

const themes = [
  {
    ink: '#1b211e',
    wash: '#635d50',
    reed: '#505b43',
    paper: '#fffdf6',
    belly: '#eee5d9',
    red: '#bf492a',
    eye: '#141712',
  },
  {
    ink: '#d3dfd4',
    wash: '#89a6a2',
    reed: '#9bb39a',
    paper: '#263233',
    belly: '#405354',
    red: '#e9815e',
    eye: '#131b1d',
  },
];
// 莲下的鱼用淡墨分水，保留眼部与鳃后的少量重墨。
const pondThemes = [
  { ...themes[0], ink: '#414646', wash: '#7a7b79', belly: '#dedfdd' },
  { ...themes[1], ink: '#abc0b8', wash: '#7d9996', belly: '#526566' },
];
const models = new Map();
const banks = new Map();
const floating = new Map();

// 浮萍以两三枚椭圆小叶为一簇。侧锋按入水面，边口只在一侧积墨。
function duckweed(c, p, random, x, y, r, alpha) {
  const tilt = (random() - 0.5) * 0.53;
  for (let j = 0; j < 8; j++) {
    spot(
      c,
      [x + r * (random() - 0.5) * 2.8, y + r * (random() * 0.47 + 0.15)],
      r * (random() + 0.55),
      random() * 2.5,
      p.wash,
      alpha * random() * 0.19,
      -0.04,
    );
  }
  c.save();
  c.translate(x, y);
  c.rotate(tilt);
  c.scale(1, 0.32 + random() * 0.18);
  const count = 2 + Math.floor(random() * 3),
    start = random() * Math.PI * 2;
  for (let k = 0; k < count; k++) {
    const a = start + (2 * Math.PI * k) / count + random() * 0.32;
    const size = r * (0.63 + random() * 0.65);
    c.save();
    c.rotate(a);
    c.translate(size * 0.68, 0);
    const pts = [];
    for (let j = 0; j < 44; j++) {
      const t = (j / 44) * 2 * Math.PI,
        d = size * (0.93 + random() * 0.08 + 0.046 * Math.sin(t * 5));
      pts.push([Math.cos(t) * d, Math.sin(t) * d * 0.69]);
    }
    const color = c.createLinearGradient(-size, 0, size, -size * 0.26);
    color.addColorStop(0, p.wash + '6d');
    color.addColorStop(0.67, p.reed + 'c1');
    color.addColorStop(1, p.ink);
    c.beginPath();
    c.moveTo(...pts[0]);
    for (const q of pts) c.lineTo(...q);
    c.closePath();
    c.fillStyle = color;
    c.globalAlpha = alpha * (0.61 + random() * 0.39);
    c.fill();
    stroke(c, pts.slice(0, 10), p.ink, 1.45, alpha * 0.65);
    stroke(
      c,
      [
        [-size * 0.62, 0],
        [0, -0.3],
        [size * 0.82, 0],
      ],
      p.paper,
      0.91,
      alpha * 0.74,
    );
    for (let j = 0; j < 9; j++)
      spot(
        c,
        [(random() - 0.5) * size, (random() - 0.5) * size * 0.8],
        size * random() * 0.32,
        size * 0.22,
        p.ink,
        random() * 0.1,
      );
    c.restore();
  }
  c.restore();
}

export function duckweedArt(dark) {
  if (floating.has(dark)) return floating.get(dark);
  const paper = document.createElement('canvas');
  paper.width = 780;
  paper.height = 420;
  const c = paper.getContext('2d'),
    p = themes[+dark],
    random = randomFor('floating');
  c.scale(1.5, 1.5);
  for (let j = 0; j < 86; j++) {
    const x = 72 + random() * 354,
      y = 252 - x * 0.32 + 54 * (random() - 0.5);
    spot(c, [x, y], random() * 78, random() * 3.5, p.wash, random() * 0.056, -0.06);
  }
  for (const [x, y, r, a] of [
    [89, 220, 17, 0.47],
    [116, 225, 6, 0.55],
    [182, 197, 33, 0.67],
    [194, 168, 7, 0.47],
    [233, 207, 13, 0.59],
    [271, 181, 6, 0.42],
    [342, 157, 31, 0.65],
    [387, 137, 11, 0.49],
    [411, 83, 36, 0.75],
    [462, 78, 16, 0.51],
    [474, 39, 7, 0.44],
    [322, 94, 14, 0.41],
    [300, 97, 5, 0.4],
    [57, 204, 6, 0.42],
  ]) {
    duckweed(c, p, random, x, y, r, a);
  }
  floating.set(dark, paper);
  return paper;
}

// 岸边几笔芦草只画一次。纸面留空，以水平方向的破笔带出水面。
export function bankArt(dark) {
  if (banks.has(dark)) return banks.get(dark);
  const paper = document.createElement('canvas');
  paper.width = 720;
  paper.height = 960;
  const c = paper.getContext('2d'),
    p = themes[+dark],
    random = randomFor('reed');
  c.scale(1.5, 1.5);
  for (const [x, y, w, h] of [
    [73, 495, 116, 69],
    [71, 545, 193, 22],
    [235, 571, 163, 28],
    [62, 84, 165, 33],
  ]) {
    for (let i = 0; i < 64; i++) {
      const a = x + (random() - 0.5) * w * 1.8,
        b = y + (random() - 0.5) * h * 1.7;
      spot(
        c,
        [a, b],
        w * 0.58 * random(),
        h * random() * 0.29,
        p.wash,
        random() * 0.05,
        -0.14 * random(),
      );
    }
  }
  for (const [tip, b1, b2, size, opacity] of [
    [[211, 119], [27, 308], [144, 155], 11, 0.23],
    [[351, 273], [107, 128], [237, 125], 13, 0.33],
    [[213, 250], [42, 399], [185, 315], 9, 0.23],
    [[92, 255], [14, 313], [40, 313], 7, 0.22],
    [[309, 486], [80, 390], [158, 320], 15, 0.31],
    [[224, 348], [136, 492], [151, 380], 8, 0.27],
    [[141, 573], [50, 419], [86, 546], 9, 0.3],
  ]) {
    const start = [-24, 495 + random() * 52];
    // 顺叶轴的法向收放笔腹，笔尖随弧线自然收束。
    const edge = [],
      back = [];
    for (let j = 0; j < 90; j++) {
      const t = j / 90,
        [x, y] = cubic(start, b1, b2, tip, t),
        next = cubic(start, b1, b2, tip, t + 0.01);
      const dx = next[0] - x,
        dy = next[1] - y;
      const s =
        (size * Math.sin(t * Math.PI) ** 0.78 * (0.76 + 0.22 * Math.sin(15 * t))) / Math.hypot(dx, dy);
      edge.push([x - dy * s + random(), y + dx * s + random()]);
      back.push([x + dy * s + random(), y - dx * s + random()]);
    }
    c.beginPath();
    c.moveTo(...start);
    for (const q of [...edge, tip, ...back.reverse()]) c.lineTo(...q);
    c.fillStyle = p.reed;
    c.globalAlpha = opacity * 0.77;
    c.fill();
    for (let i = 0; i < 19; i++) {
      const u = random() * 2 - 1,
        pts = [];
      for (let j = 0; j <= 74; j++) {
        const t = j / 74;
        const [x, y] = cubic(start, b1, b2, tip, t);
        const v = size * Math.sin(t * 3.14) * u * (1 + 0.22 * Math.sin(14 * t));
        pts.push([x + v * 0.83 + random() * 1.4, y + v * 0.69 + random() * 1.2]);
      }
      stroke(
        c,
        pts.slice(0, 61 + Math.floor(random() * 15)),
        i % 3 === 0 ? p.wash : p.ink,
        0.48 + random() * 1.85,
        opacity * (0.1 + random() * 0.24),
      );
    }
  }
  for (const [x, y, r] of [
    [81, 511, 22],
    [115, 533, 13],
    [176, 564, 23],
    [248, 579, 10],
    [270, 578, 5],
    [300, 593, 16],
  ])
    duckweed(c, p, random, x, y, r, 0.56);
  banks.set(dark, paper);
  return paper;
}

function stroke(c, points, color, width, alpha) {
  c.beginPath();
  c.moveTo(...points[0]);
  for (let i = 1; i < points.length; i++) c.lineTo(...points[i]);
  c.strokeStyle = color;
  c.lineWidth = width;
  c.globalAlpha = alpha;
  c.stroke();
}
function spot(c, center, rx, ry, color, alpha, angle = 0) {
  c.beginPath();
  c.ellipse(...center, rx, ry, angle, 0, 2 * Math.PI);
  c.fillStyle = color;
  c.globalAlpha = alpha;
  c.fill();
}

// 鳍条从共用的鳍基向自由缘散开。两侧弧线之间插值，鳍膜、丝纹与边锋一起形变。
function fin(c, p, rays, base, side, length, spread, flex, opacity, tail = false, silk = false) {
  const point = (x, y) => base(x * length, side * y * spread + flex * x * x);
  const end = (u) =>
    silk
      ? point(0.33 + 0.67 * u, 0.03 + 0.57 * u - 0.08 * Math.sin(u * 3.1))
      : point(
          0.46 + 0.54 * u + 0.016 * Math.sin(u * 79),
          0.055 + 0.61 * u - 0.18 * Math.sin(u * 3.1) + 0.036 * Math.sin(u * 56),
        );
  function ray(u) {
    const s = tail ? 1 : 0.84;
    return [
      point(0, (u - 0.5) * 0.13),
      point(0.16, 0.01 + 0.15 * u),
      point(0.28 + u * 0.39, (-0.16 + u * 1.34) * s),
      end(u),
    ];
  }
  const outer = ray(1),
    inner = ray(0);
  c.beginPath();
  c.moveTo(...outer[0]);
  c.bezierCurveTo(...outer[1], ...outer[2], ...outer[3]);
  for (let i = 23; i >= 0; i--) {
    const u = i / 24;
    c.lineTo(...end(u));
  }
  c.bezierCurveTo(...inner[2], ...inner[1], ...inner[0]);
  c.closePath();
  const grad = c.createLinearGradient(...outer[0], ...outer[3]);
  grad.addColorStop(0, p.ink + 'd9');
  grad.addColorStop(0.26, p.wash + '85');
  grad.addColorStop(0.66, p.wash + '54');
  grad.addColorStop(1, p.ink + (silk ? '00' : '23'));
  c.fillStyle = grad;
  c.globalAlpha = opacity * 0.67;
  c.fill();
  for (let i = 0; i < rays.length; i++) {
    const { u, alpha, tip, width } = rays[i];
    const [a, b, d, e] = ray(u);
    if (silk) {
      c.beginPath();
      c.moveTo(...a);
      c.bezierCurveTo(
        ...b,
        ...d,
        ...point(0.48 + 0.63 * u + 0.18 * (tip - 0.5), 0.69 * u + 0.15 * (tip - 0.5)),
      );
      c.strokeStyle = p.ink;
      c.globalAlpha = opacity * alpha * 0.86;
      c.lineWidth = width;
      c.stroke();
    }
    // 在贝塞尔曲线上收锋，避免每根鳍条都顶到外缘。
    const mix = (x, y) => [x[0] + (y[0] - x[0]) * tip, x[1] + (y[1] - x[1]) * tip];
    const m = mix(a, b),
      n = mix(b, d),
      q = mix(d, e),
      k = mix(m, n);
    c.beginPath();
    c.moveTo(...a);
    c.bezierCurveTo(...m, ...k, ...mix(k, mix(n, q)));
    c.strokeStyle = i % 4 === 0 ? p.paper : grad;
    c.lineWidth = width * (tail ? 1.25 : 0.85);
    c.globalAlpha = alpha * opacity;
    c.stroke();
  }
  c.beginPath();
  c.moveTo(...outer[0]);
  c.bezierCurveTo(...outer[1], ...outer[2], ...outer[3]);
  c.globalAlpha = 0.76 * opacity;
  c.strokeStyle = grad;
  c.lineWidth = tail ? 3 : 1.7;
  c.stroke();
  // 提锋余丝从鳍缘散出，浓淡交错，尾梢在水中折回。
  c.setLineDash([14, 3, 4, 1.5, 19, 7]);
  c.globalAlpha = opacity * (silk ? 0.085 : 0.28);
  c.lineWidth = tail ? 1.36 : 0.76;
  c.strokeStyle = p.ink;
  c.stroke();
  c.setLineDash([]);
}

function face(c, p, body, alpha) {
  const root = body.frame(0);
  c.beginPath();
  c.moveTo(...root(3, -8));
  c.quadraticCurveTo(...root(-4, 0), ...root(3, 8));
  c.lineWidth = 1.5;
  c.strokeStyle = p.ink;
  c.globalAlpha = alpha * 0.72;
  c.stroke();
  for (const side of [-1, 1]) {
    const eye = body.frame(0.099, side * 0.87);
    const a = eye(0, 0),
      b = eye(2, 0),
      angle = Math.atan2(b[1] - a[1], b[0] - a[0]);
    const near = side === -1 ? 1 : 0.65;
    spot(c, a, 6.4, 4.6, p.ink, alpha * 0.71, angle);
    spot(c, a, 5.6, 3.9, '#eae1ca', alpha * 0.95, angle);
    spot(c, eye(-0.3, 0.12), 4.6, 3.3, p.eye, alpha * near, angle);
    spot(c, eye(-1.9, 0.8), 1.3, 0.98, '#fffef6', alpha * 0.95);
    const cheek = body.frame(0.15, side * 0.84);
    c.beginPath();
    c.moveTo(...cheek(-6, -side * 9));
    c.bezierCurveTo(...cheek(20, -side * 15), ...cheek(38, -side * 9), ...cheek(37, side * 7));
    c.lineWidth = 1.35;
    c.globalAlpha = alpha * 0.54;
    c.strokeStyle = p.ink;
    c.stroke();
    c.beginPath();
    c.moveTo(...root(4, side * 9));
    c.quadraticCurveTo(...root(-7, side * 16), ...root(12, side * 22));
    c.lineWidth = 1.06;
    c.globalAlpha = alpha * 0.57;
    c.stroke();
    spot(c, root(15, side * 8), 1.6, 1.1, p.ink, alpha * 0.73, angle);
  }
}

function wake(c, p, pose) {
  const { beat, angle, alpha, pond } = pose;
  for (let j = 0; j < 6; j++) {
    const phase = (beat * 0.13 + j * 0.172) % 1;
    const radius = 32 + phase * 108;
    const start = j % 2 === 0 ? 0.22 : 3.36;
    c.beginPath();
    c.ellipse(
      Math.cos(angle) * radius * (pond ? 0.22 : 0.66),
      Math.sin(angle) * radius * (pond ? 0.22 : 0.66),
      radius * (pond ? 2.06 : 1.65),
      radius * 0.38,
      pond ? -0.034 : -0.14,
      start,
      start + 1.89,
    );
    c.strokeStyle = j % 3 ? p.wash : p.paper;
    c.lineWidth = 1.15 + j * 0.17;
    c.globalAlpha = alpha * Math.sin(phase * Math.PI) * (j % 3 ? (pond ? 0.29 : 0.105) : 0.78);
    c.stroke();
  }
  if (pond) return;
  for (const [x, y, r] of [
    [-37, -38, 5],
    [5, -68, 3],
    [-46, -56, 2.1],
  ]) {
    const v = y + Math.sin(beat * 0.52 + x) * 4;
    spot(c, [x, v], r, r * 0.91, p.paper, alpha * 0.59);
    c.beginPath();
    c.arc(x, v, r, -2.9, -0.53);
    c.strokeStyle = p.ink;
    c.lineWidth = 1.28;
    c.globalAlpha = alpha * 0.38;
    c.stroke();
    spot(c, [x - 1, v + 2], r * 0.5, r * 0.2, p.wash, alpha * 0.34);
  }
}

export function paintFish(c, pose, dark) {
  const { seed, pattern, beat, effort, alpha, pond } = pose;
  const key = seed + '/' + pattern;
  if (!models.has(key)) models.set(key, fishModel(seed, pattern));
  const model = models.get(key),
    { outline, marks } = model,
    p = (pond ? pondThemes : themes)[+dark];
  const small = c.getTransform().a < 0.56;
  const rays = small ? model.rays.slice(0, 11) : model.rays;
  const body = spine(model, pose),
    { at, frame } = body;
  c.save();
  c.lineCap = 'round';
  c.lineJoin = 'round';
  wake(c, p, pose);
  // 尾鳍基部埋入尾柄最后一个截面以内。两叶的长短、推水相位不同。
  const sway = Math.sin(beat - 5.45) * effort;
  for (const side of [1, -1]) {
    const length = (side === 1 ? 224 : 179) * (pond ? 1.21 : 1);
    fin(
      c,
      p,
      rays,
      frame(0.952, side * 0.35),
      side,
      length,
      pond ? 105 : side === 1 ? 72 : 67,
      ((sway * 39 - (pond ? 17 : 42)) * length) / 220,
      alpha * (pond ? 0.64 : 0.89),
      true,
      pond,
    );
    const paddle = Math.sin(beat - 1.14 + side * 0.54);
    fin(
      c,
      p,
      rays,
      frame(0.252, side * 0.71),
      side,
      87 + paddle * 10,
      84 - paddle * 14,
      side * 6,
      alpha * 0.84,
    );
    fin(c, p, rays, frame(0.564, side * 0.74), side, 85, 34 + side * sway * 6, side * 9, alpha * 0.53);
  }
  fin(c, p, rays, frame(0.76, -0.74), -1, 88, 26, 4 * sway, alpha * 0.37);
  // 轮廓包住所有鳍根。留白透出水色，不能以 destination-out 擦掉相交的鱼。
  c.beginPath();
  body.trace(c, outline);
  c.fillStyle = p.belly;
  c.globalAlpha = alpha * 0.81;
  c.fill();
  c.lineWidth = 1.06;
  c.strokeStyle = p.wash;
  c.globalAlpha = alpha * (pond ? 0.12 : 0.37);
  c.stroke();
  c.save();
  c.clip();
  if (pond) {
    // 头部积墨，向尾柄退晕。渐变两端都随中轴更新。
    const depth = c.createLinearGradient(...at(0), ...at(0.94));
    depth.addColorStop(0, p.ink + 'c4');
    depth.addColorStop(0.32, p.ink + '68');
    depth.addColorStop(1, p.ink + '03');
    c.fillStyle = depth;
    c.globalAlpha = alpha;
    c.fill();
  }
  for (const mark of marks) {
    c.beginPath();
    body.trace(c, mark.pts, small ? 3 : 1);
    c.fillStyle = p[mark.color];
    c.globalAlpha = alpha * mark.alpha * (pond ? 0.54 : 1);
    c.fill();
  }
  for (const layer of model.flecks) {
    c.beginPath();
    for (let j = 0; j < layer.paths.length; j += small ? 2 : 1)
      body.trace(c, layer.paths[j], small ? 2 : 1);
    c.fillStyle = p[layer.color];
    c.globalAlpha = alpha * layer.alpha * (pond ? 0.18 : 1);
    c.fill();
  }
  c.restore();
  if (!small && !pond)
    for (const layer of model.grains) {
      c.beginPath();
      for (const [t, v, r] of layer.points) {
        const [x, y] = at(t, v);
        c.moveTo(x - r, y);
        c.lineTo(x + 0.37 * r, y - r);
        c.lineTo(x + r, y + r);
        c.closePath();
      }
      c.fillStyle = p[layer.color];
      c.globalAlpha = alpha * layer.alpha;
      c.fill();
    }
  const joint = frame(0.965);
  const join = c.createLinearGradient(...joint(-29, 0), ...joint(57, 0));
  join.addColorStop(0, p.ink + '00');
  join.addColorStop(0.5, p.ink + '95');
  join.addColorStop(1, p.ink + '00');
  c.beginPath();
  c.moveTo(...joint(-29, -8));
  c.quadraticCurveTo(...joint(23, -6), ...joint(57, -15));
  c.lineTo(...joint(57, 12));
  c.quadraticCurveTo(...joint(25, 8), ...joint(-29, 9));
  c.fillStyle = join;
  c.globalAlpha = alpha * (pond ? 0.45 : 1);
  c.fill();
  for (const side of [-1, 1]) {
    c.beginPath();
    c.moveTo(...joint(-32, side * 9));
    c.quadraticCurveTo(...joint(2, side * 7), ...joint(46, side * 10));
    c.lineWidth = 3;
    c.strokeStyle = p.ink;
    c.globalAlpha = alpha * (pond ? 0.13 : 0.34);
    c.stroke();
  }
  // 背鳍沿真实背线起笔，墨脊在鳍基收束。
  fin(c, p, rays, frame(0.419, 0.55), 1, 118, 35, Math.sin(beat - 2) * 5, alpha * 0.53);
  for (let i = 0; i < 3; i++) {
    const pts = [];
    for (let j = 0; j < 42; j++) {
      const t = 0.29 + j * 0.013 + i * 0.026;
      pts.push(
        at(t, model.radii[Math.round(t * samples)] * (0.58 + i * 0.06) + Math.sin(j * 0.64 + i) * 1.4),
      );
    }
    stroke(
      c,
      pts,
      i === 0 ? p.paper : p.ink,
      i === 0 ? 1.7 : 1,
      alpha * (pond ? 0.14 : i === 0 ? 0.62 : 0.37),
    );
  }
  face(c, p, body, alpha * (pond ? 0.77 : 1));
  c.restore();
}
