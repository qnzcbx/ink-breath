import { cubic, noise, randomFor } from './plumModel.js';

const themes = [
  { ink: '#14100f', wash: '#655c52', paper: '#fffaf0', eye: '#090707' },
  { ink: '#d2d9cd', wash: '#849991', paper: '#19201f', eye: '#0d1515' },
];
const lengths = [30, 34, 33, 30, 26, 37];

function dot(c, color, alpha, x, y, w, h, angle = 0) {
  c.beginPath();
  c.ellipse(x, y, w, h, angle, 0, Math.PI * 2);
  c.fillStyle = color;
  c.globalAlpha = alpha;
  c.fill();
}

// 沿曲线提按。动态长须每帧都要取样，复用背侧轮廓坐标。
const back = [];
function stroke(c, color, alpha, size, points, steps = 22) {
  const [a, b, d, e] = points;
  let px = a[0],
    py = a[1];
  c.beginPath();
  c.moveTo(px, py);
  for (let i = 1; i <= steps; i++) {
    const t = i / steps,
      u = 1 - t;
    const x = u ** 3 * a[0] + 3 * u * u * t * b[0] + 3 * u * t * t * d[0] + t ** 3 * e[0];
    const y = u ** 3 * a[1] + 3 * u * u * t * b[1] + 3 * u * t * t * d[1] + t ** 3 * e[1];
    const dx = x - px,
      dy = y - py;
    const r =
      (typeof size === 'function' ? size(t) : size * Math.sin(Math.PI * t) ** 0.61) /
      (2 * Math.hypot(dx, dy) || 1);
    c.lineTo(x + dy * r, y - dx * r);
    back[2 * i] = x - dy * r;
    back[2 * i + 1] = y + dx * r;
    px = x;
    py = y;
  }
  for (let i = steps; i >= 1; i--) c.lineTo(back[2 * i], back[2 * i + 1]);
  c.closePath();
  c.fillStyle = color;
  c.globalAlpha = alpha;
  c.fill();
}

function bloom(c, color, alpha, x, y, w, h, angle = 0) {
  c.save();
  c.translate(x, y);
  c.rotate(angle);
  c.scale(w, h);
  const fade = c.createRadialGradient(0, 0, 0, 0, 0, 1);
  fade.addColorStop(0, color);
  fade.addColorStop(0.46, color + '8c');
  fade.addColorStop(1, color + '00');
  c.fillStyle = fade;
  c.globalAlpha = alpha;
  c.fillRect(-1, -1, 2, 2);
  c.restore();
}

// 每块甲壳只着墨一次。纸纤维的细碎变化跟随关节，不在动画帧间重新取样。
function part(width, height, x, y, key, paint) {
  const paper = document.createElement('canvas');
  paper.width = width * 2;
  paper.height = height * 2;
  const c = paper.getContext('2d'),
    r = randomFor('shrimp' + key);
  c.scale(2, 2);
  c.translate(x, y);
  paint(c, r);
  const w = paper.width,
    h = paper.height,
    src = c.getImageData(0, 0, w, h),
    out = c.createImageData(w, h);
  for (let row = 4; row < h - 4; row++)
    for (let col = 4; col < w - 4; col++) {
      const i = 4 * (row * w + col);
      const grain = r() - 0.5;
      if (
        !src.data[i + 3] &&
        !src.data[i - 5] &&
        !src.data[i + 11] &&
        !src.data[i - 8 * w + 3] &&
        !src.data[i + 8 * w + 3]
      )
        continue;
      const f = noise(col * 0.094, row * 0.094, 13 + key) - 0.5;
      const jitter = key === 2 ? 0.23 : 0.7;
      const j =
        i +
        4 * (Math.round((f * 4 + grain * 1.6) * jitter) + w * Math.round((f * 3 + grain * 2) * jitter));
      if (!src.data[j + 3]) continue;
      for (let k = 0; k < 3; k++) out.data[i + k] = src.data[j + k];
      out.data[i + 3] = src.data[j + 3] * (1 + 0.15 * grain + 0.28 * f);
    }
  c.putImageData(out, 0, 0);
  return (ctx) => ctx.drawImage(paper, -x, -y, width, height);
}

function head(c, p, r) {
  const { ink, wash, paper } = p;
  // 侧锋从虾脑按下，向前提出额剑。甲缘留一层薄亮的水色。
  for (let i = 0; i < 10; i++) {
    const offset = (r() - 0.5) * 5;
    stroke(c, wash, 0.097, 52 - i * 2.5, [
      [-111, 3],
      [-92, offset + 4],
      [-41, offset - 2],
      [18, -2],
    ]);
  }
  bloom(c, ink, 0.59, -56, -8, 57, 20, -0.02);
  bloom(c, ink, 0.84, -68, -10, 24, 19);
  bloom(c, paper, 0.51, -78, 9, 26, 16);
  for (let i = 0; i < 15; i++) {
    const d = r() * 13;
    stroke(c, ink, 0.062 + r() * 0.11, 3 + r() * 11, [
      [-108 + r() * 45, -8 + d],
      [-64, -23 + d],
      [-17, -10 + d * 0.5],
      [24 + r() * 22, -6],
    ]);
  }
  stroke(c, ink, 0.86, 4, [
    [-72, -17],
    [-34, -12],
    [23, -3],
    [44, -9],
  ]);
  stroke(c, ink, 0.8, 3, [
    [-37, 6],
    [-2, 6],
    [15, 2],
    [41, -6],
  ]);
  stroke(c, ink, 0.87, 2, [
    [-4, -5],
    [14, -6],
    [40, -5],
    [55, -13],
  ]);
  stroke(c, ink, 0.54, 2.8, [
    [-86, 23],
    [-62, 32],
    [-24, 11],
    [7, 5],
  ]);
  stroke(c, paper, 0.52, 4, [
    [-97, 12],
    [-70, 26],
    [-48, 19],
    [-27, 10],
  ]);
  stroke(c, ink, 0.75, 2.6, [
    [-82, -18],
    [-109, -20],
    [-115, 12],
    [-94, 19],
  ]);
  dot(c, ink, 0.86, -95, -15, 5, 2.5, -0.55);
  for (let j = 0; j < 36; j++) {
    const x = r() * 75 - 89;
    dot(c, j % 4 ? ink : paper, r() * 0.42, x, -10 + r() * 14, 0.6 + r() * 2, 0.6 + r(), -0.37);
  }
}

function shell(c, p, r, i) {
  const len = lengths[i],
    radius = [22, 25, 23, 20, 16, 12][i];
  const { ink, wash, paper } = p;
  c.save();
  c.scale(len / 32, radius / 23);
  // 一节一笔横扫，背侧蓄墨，腹面露纸。前后两笔之间保留不齐的透光缝。
  for (let j = 0; j < 11; j++) {
    const x = -14 + (r() - 0.5) * 10;
    stroke(c, wash, 0.058, 34 - j * 0.9, [
      [x - 1, -25],
      [x + 2, -19],
      [x - 7, 12],
      [x + 1, 25],
    ]);
  }
  bloom(c, ink, 0.27, -17, -12, 25, 19);
  bloom(c, paper, 0.46, -12, 10, 16, 20);
  for (let j = 0; j < 9; j++) {
    const x = -26 + r() * 21;
    stroke(c, j % 3 ? ink : paper, 0.03 + r() * 0.08, 1 + r() * 3, [
      [x, -21],
      [x + 2, -5],
      [x - 4, 6],
      [x + 1, 19],
    ]);
  }
  stroke(c, ink, 0.36, 2, [
    [-30, -18],
    [-27, -25],
    [-5, -21],
    [1, -15],
  ]);
  stroke(c, ink, 0.27, 2.3, [
    [-34, 2],
    [-33, 15],
    [-16, 24],
    [-9, 20],
  ]);
  stroke(c, paper, 0.59, 3.4, [
    [-2, -18],
    [2, -12],
    [-5, 4],
    [-1, 12],
  ]);
  const knot = -29 + r() * 5;
  dot(c, ink, 0.75, knot, -16, 4.4, 2.5, 0.68);
  bloom(c, ink, 0.67, knot, -14, 8, 13, -0.6);
  stroke(c, ink, 0.57, 3, [
    [knot - 4, -18],
    [knot, -16],
    [knot + 4, -11],
    [knot + 2, -5],
  ]);
  for (let j = 0; j < 9; j++)
    dot(c, ink, r() * 0.37, knot + r() * 8, -17 + r() * 9, r() * 1.7, r() * 1.4);
  c.restore();
  if (i < 5) {
    const x = -len * 0.63,
      y = radius * 0.78;
    dot(c, ink, 0.52, x, y, 3, 2.4);
    for (let k = 0; k < 2; k++)
      stroke(c, ink, 0.45, 4.8 - k, [
        [x, y],
        [x + 2, y + 6],
        [x + 9, y + 11],
        [x + 16 - k * 3, y + 15 - k * 5],
      ]);
  }
}

function fan(c, p, r) {
  for (const side of [-1, 1]) {
    for (let j = 0; j < 2; j++) {
      const length = 57 + r() * 15 - j * 10,
        spread = side * (11 + j * 15);
      const line = [
        [5, 0],
        [-17, spread * 0.33],
        [-42, spread * 0.78],
        [-length, spread],
      ];
      stroke(c, p.wash, 0.42, 17 - j * 5, line);
      bloom(c, p.ink, 0.58, -15, spread * 0.29, 25, 6, -spread * 0.016);
      for (let i = 0; i < 12; i++) {
        const d = (r() - 0.5) * 15;
        stroke(c, i % 5 ? p.ink : p.paper, r() * 0.36, 1 + r() * 2, [
          [0, 0],
          [-17, spread * 0.4 + d],
          [-46, spread * 0.6 + d],
          [-length - r() * 10, spread + d * 0.53],
        ]);
      }
    }
  }
  dot(c, p.ink, 0.81, 0, 0, 6, 3);
}

function legs(c, p, r) {
  // 长臂的关节浓，足尖一笔收细。远侧三足只露出部分。
  const paths = [
    [
      [-67, -12],
      [-41, -32],
      [-19, -29],
      [-4, -17],
    ],
    [
      [-34, 12],
      [-19, 27],
      [8, 29],
      [21, 38],
    ],
    [
      [-49, 16],
      [-62, 33],
      [-7, 53],
      [-34, 85],
      [-78, 98],
    ],
    [
      [-64, 19],
      [-84, 31],
      [-41, 54],
      [-80, 87],
      [-151, 107],
    ],
    [
      [-83, 15],
      [-101, 30],
      [-93, 49],
      [-125, 62],
      [-171, 72],
    ],
    [
      [-97, 14],
      [-119, 27],
      [-110, 40],
      [-131, 47],
      [-162, 49],
    ],
  ];
  for (const path of paths) {
    let [x, y] = path[0];
    for (let j = 1; j < path.length; j++) {
      const [bx, by] = path[j],
        u = bx + r() * 6 - 3,
        v = by + r() * 6 - 3;
      const last = j === path.length - 1;
      const width = last ? 1.55 : 6.6 - j * 1.03;
      const line = [
        [x, y],
        [x * 0.7 + u * 0.3, y * 0.7 + v * 0.3 + (last ? 4 : 1)],
        [x * 0.35 + u * 0.65 + (last ? 6 : 1), y * 0.35 + v * 0.65 + (last ? 5 : 0)],
        [u, v],
      ];
      stroke(c, p.ink, 0.4 + r() * 0.28, (t) => width * (1 - 0.9 * t), line);
      if (!last) dot(c, p.ink, 0.68, u, v, 3.6 - j * 0.4, 2.3, Math.atan2(v - y, u - x));
      x = u;
      y = v;
    }
  }
}

function feelers(c, p, t, reach, tilt, alpha) {
  // 两根长须分别回锋与舒展。次须较短，根部随额剑，末梢随水流。
  const wave = 13 * Math.sin(t * 0.86) + 7 * Math.sin(t * 1.3);
  c.save();
  c.rotate(tilt);
  c.scale(reach, 1);
  const lines = [
    [
      [7, 1],
      [127, -14],
      [138, -164 + wave],
      [-190, -103 + wave * 0.62],
    ],
    [
      [9, 3],
      [104, 19],
      [187, -101 - wave * 0.42],
      [329, -38 + wave],
    ],
    [
      [11, 2],
      [96, -18],
      [148, 33 + wave],
      [179, 127 + wave],
    ],
    [
      [13, -3],
      [72, -13],
      [133, -38],
      [146, -99 + wave],
    ],
  ];
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const a = alpha * [0.94, 0.82, 0.48, 0.52][i];
    stroke(
      c,
      p.ink,
      a,
      (u) =>
        (0.72 + 2.17 * Math.exp(-u * 7) + 0.87 * Math.exp(-(((u - 0.23) * 24) ** 2))) * (1 - u ** 4),
      line,
      62,
    );
    if (i < 2) {
      const [x, y] = cubic(...line, 0.23),
        [u, v] = cubic(...line, 0.25);
      dot(c, p.ink, a, x, y, 2.7, 1.3, Math.atan2(v - y, u - x));
    }
  }
  c.restore();
}

const brushes = new Map();
function brushesFor(dark) {
  if (!brushes.has(dark)) {
    const p = themes[+dark];
    brushes.set(dark, {
      head: part(186, 84, 122, 42, 1, (c, r) => head(c, p, r)),
      legs: part(212, 166, 180, 48, 2, (c, r) => legs(c, p, r)),
      shell: lengths.map((_, i) => part(82, 84, 56, 34, i + 3, (c, r) => shell(c, p, r, i))),
      fan: part(110, 76, 96, 38, 9, (c, r) => fan(c, p, r)),
    });
  }
  return brushes.get(dark);
}

export function paintShrimp(c, dark, pose) {
  const { angle, arch, curl, beat, alpha, reach, flex } = pose;
  const p = themes[+dark],
    art = brushesFor(dark);
  c.save();
  c.rotate(angle);
  c.globalAlpha = alpha;
  c.save();
  c.rotate(0.029 * Math.sin(beat * 1.25) + 0.057 * Math.sin(curl * 4));
  c.scale(1, 1 + 0.11 * Math.cos(arch * 6));
  art.legs(c);
  c.restore();
  // 从头胸甲向后逐节积分。弧顶靠近第二节，摆动相位沿尾部落后。
  c.save();
  c.translate(-103, 2);
  let previous = angle;
  for (let i = 0; i < lengths.length; i++) {
    const u = i / 5;
    const direction =
      angle +
      arch * (1 - u) +
      curl * u +
      0.27 * Math.sin(u * Math.PI) +
      u * (0.075 * Math.sin(beat - i * 0.39) + flex);
    c.rotate(direction - previous);
    art.shell[i](c);
    c.translate(-lengths[i], 0);
    previous = direction;
  }
  c.rotate(0.105 * Math.sin(beat - 2.48) + flex * 0.5);
  art.fan(c);
  c.restore();
  art.head(c);
  feelers(c, p, beat, reach, -angle * 0.59, alpha);
  for (const side of [-1, 1]) {
    const x = side < 0 ? 1 : -5,
      y = side * 11;
    stroke(c, p.ink, alpha, 3.5, [
      [x - 12, 0],
      [x - 7, y * 0.6],
      [x - 2, y],
      [x, y],
    ]);
    if (dark) dot(c, p.ink, alpha, x, y, 6.8, 6.4);
    dot(c, p.eye, Math.min(1, alpha * 1.18), x, y, 5.6, 5.3);
    dot(c, '#fffdf1', 0.88 * alpha, x + 1.5, y - 1.9, 1.25, 1.1);
  }
  c.restore();
}

// 石顶有棱，侧面留白。水线下不勾底边，只用散开的墨痕压住石脚。
function rock(c, p, r, x, y, w, h, alpha) {
  c.save();
  c.translate(x, y);
  c.scale(w / 100, h / 60);
  bloom(c, p.wash, alpha * 0.49, 0, 4, 158, 39);
  const phase = r() * 6,
    slope = r() * 0.5 - 0.25;
  const ridge = [];
  for (let i = 0; i <= 54; i++) {
    const u = i / 54;
    const v = Math.sin(Math.PI * u) ** 0.71;
    const edge =
      0.97 +
      slope * (u - 0.5) +
      0.11 * Math.sin(11 * u + phase) +
      0.05 * Math.cos(23 * u + phase) +
      r() * 0.09;
    ridge.push([u * 200 - 100, -56 * v * edge + 3 * r()]);
  }
  c.beginPath();
  for (const a of ridge) c.lineTo(...a);
  c.lineTo(100, 31);
  c.lineTo(-100, 31);
  c.closePath();
  c.clip();
  const depth = c.createLinearGradient(0, -60, 0, 24);
  depth.addColorStop(0, p.ink + 'c9');
  depth.addColorStop(0.39, p.wash + '70');
  depth.addColorStop(0.76, p.wash + '26');
  depth.addColorStop(1, p.wash + '00');
  c.fillStyle = depth;
  c.globalAlpha = alpha;
  c.fillRect(-100, -70, 200, 105);
  bloom(c, p.paper, alpha * 0.58, -21, -18, 102, 49, -0.3);
  bloom(c, p.ink, alpha * 0.51, 60, -32, 62, 33, 0.63);
  for (let j = 0; j < 120; j++) {
    const [a, b] = ridge[Math.floor(r() * 54)];
    const d = r() ** 2 * 48;
    dot(
      c,
      j % 4 ? p.ink : p.paper,
      alpha * r() * 0.33 * (1 - d / 50),
      a,
      b + d,
      2 + r() * 17,
      1 + r() * 9,
      a * 0.011,
    );
  }
  c.restore();
  for (let j = 0; j < 65; j++) {
    const [a, b] = ridge[Math.floor(r() * 54)];
    const d = r() ** 2;
    dot(
      c,
      j % 4 ? p.wash : p.ink,
      alpha * r() * 0.33,
      x + (a * w) / 100,
      y + ((b + 25 * d) * h) / 60,
      w * (0.016 + r() * 0.1),
      h * (0.035 + r() * 0.16),
      a * 0.01,
    );
  }
  for (let j = 0; j < 43; j++) {
    const u = (r() - 0.5) * w * 2;
    dot(
      c,
      j % 3 ? p.wash : p.paper,
      alpha * r() * 0.16,
      x + u,
      y + r() * h * 0.38,
      w * r() * 0.52,
      r() * 2.6,
    );
  }
}

function reeds(c, p, r, x, y, size, lean) {
  c.save();
  c.translate(x, y);
  c.scale(size, size);
  c.transform(1, 0, lean, 1, 0, 0);
  // 叶尖在水面上回折，折面浓，背光的一边用干笔扫出飞白。
  const blades = [
    [-48, -156, -76, -124, 8],
    [-26, -95, -67, -93, 7],
    [-14, -139, 17, -195, 11],
    [39, -144, 74, -163, 8],
    [57, -131, 124, -142, 9],
    [68, -68, 137, -59, 10],
    [63, -97, 172, -136, 5],
    [-10, -119, -5, -154, 5],
    [12, -73, 70, -105, 6],
    [55, -60, 98, -38, 5],
  ];
  for (const [a, b, tipX, tipY, width] of blades) {
    const u = tipX + r() * 47 - 24,
      v = tipY + r() * 61 - 27;
    const x0 = (r() - 0.5) * 24;
    const points = [
      [x0, 8],
      [a * 0.17, -36 - r() * 44],
      [a + r() * 26 - 13, b],
      [u, v],
    ];
    const opacity = 0.32 + r() * 0.53;
    stroke(
      c,
      p.ink,
      opacity * 0.73,
      (t) => 0.7 + width * (0.04 + Math.sin(Math.PI * t ** 2) ** 2.8),
      points,
      62,
    );
    const peak = cubic(...points, 0.68);
    stroke(c, p.ink, opacity * 0.67, width * 0.42, [
      peak,
      [a * 0.76 + u * 0.24, b],
      [u * 0.7 + a * 0.3, v],
      [u + 4, v - 4],
    ]);
    stroke(c, p.paper, 0.23, 1.4, points, 42);
    stroke(c, p.ink, opacity * 0.7, 1.9, [[x0, 8], [x0, -41], cubic(...points, 0.41), peak]);
  }
  bloom(c, p.ink, 0.74, 0, -5, 66, 44);
  bloom(c, p.wash, 0.36, 4, 15, 88, 49);
  for (let i = 0; i < 54; i++) {
    dot(c, p.ink, r() * 0.32, (r() - 0.5) * 60, r() * 22 - 20, 1 + r() * 9, 1 + r() * 6);
  }
  c.restore();
}

export function bank(c, dark, far) {
  const p = themes[+dark],
    art = brushesFor(dark);
  if (far) {
    art.islet ??= part(330, 164, 82, 118, 12, (ctx, r) => {
      rock(ctx, p, r, 131, -21, 48, 18, 0.74);
      rock(ctx, p, r, -30, 15, 31, 12, 0.47);
      reeds(ctx, p, r, 27, 26, 0.53, -0.26);
    });
    art.islet(c);
  } else {
    art.shore ??= part(488, 340, 75, 210, 11, (ctx, r) => {
      rock(ctx, p, r, 93, 2, 100, 61, 0.85);
      reeds(ctx, p, r, 39, 2, 0.85, 0.24);
      rock(ctx, p, r, 217, 51, 92, 53, 0.83);
      reeds(ctx, p, r, 271, 63, 0.74, -0.23);
      rock(ctx, p, r, 295, 73, 39, 15, 0.42);
    });
    art.shore(c);
  }
}

// 湿笔蘸水，横向折返几次。细碎水痕与笔腹一起缓存，避免逐帧生成噪点。
function wash(c, p, r) {
  bloom(c, p.wash, 0.075, -14, 7, 254, 38);
  for (let i = 0; i < 10; i++) {
    const d = 55 + r() * 168,
      side = i % 2 ? 1 : -1;
    const y = r() * 36 - 17,
      h = side * (13 + r() * 25);
    const points = [
      [-d * 0.95, y],
      [d * 1.24, y - h * 0.08],
      [d * 1.1, y + h],
      [-d * 0.5, y + h],
    ];
    const width = 2 + r() * 10;
    stroke(
      c,
      p.wash,
      0.08 + r() * 0.15,
      (t) => width * Math.sin(Math.PI * t) ** 2 * (0.8 + 0.25 * Math.sin(t * 21)),
      points,
      68,
    );
    for (let j = 0; j < 16; j++) {
      const [x, v] = cubic(...points, r());
      dot(c, j % 4 ? p.wash : p.paper, 0.12 * r(), x, v + r() * 5, 3 + r() * 31, 1.5 * r());
    }
  }
}

// 水面由轻浅的断弧组成，起落错开，不给每只虾套同心圆。
export function water(c, dark, time, strength) {
  const p = themes[+dark];
  c.save();
  const art = brushesFor(dark);
  art.wash ??= part(530, 116, 265, 58, 10, (ctx, r) => wash(ctx, p, r));
  c.globalAlpha = strength;
  art.wash(c);
  c.scale(1, 0.14);
  for (let i = 0; i < 4; i++) {
    const u = (time * 0.087 + i * 0.173) % 1,
      radius = 74 + u * 190;
    const start = i % 2 ? 0.22 : 3.5,
      span = 1.8 + 0.52 * Math.cos(i * 23);
    c.beginPath();
    c.ellipse(0, 0, radius, radius * 0.83, 0, start, start + span);
    c.lineWidth = 3 + (i % 3) * 3;
    c.strokeStyle = p.wash;
    c.globalAlpha = strength * Math.sin(u * Math.PI) * 0.19;
    c.stroke();
  }
  c.restore();
}
