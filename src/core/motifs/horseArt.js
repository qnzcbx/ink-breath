import {
  PI,
  TAU,
  add,
  sub,
  mul,
  clamp,
  smooth,
  unit,
  normal,
  polar,
  noise,
  hash,
  randomFor,
} from './plumModel.js';
import { createHorseModel, curve, polygon } from './horseModel.js';
export const crop = { left: 191, top: 14, width: 900, height: 800 };
const palettes = [
  {
    paper: '#fbf5ec',
    hide: '#f9f6ee',
    white: '#fffdf5',
    mist: '#c9bfb1',
    warm: '#a28e7b',
    middle: '#625b55',
    deep: '#373330',
    ink: '#141516',
    pupil: '#0d0c0b',
    iris: '#79563c',
    sky: '#827364',
  },
  {
    paper: '#182120',
    hide: '#b1b9ac',
    white: '#efe3c9',
    mist: '#7b918b',
    warm: '#968679',
    middle: '#485955',
    deep: '#273636',
    ink: '#101c20',
    pupil: '#0a1113',
    iris: '#ae825a',
    sky: '#a3b5ad',
  },
];

const lerp = (a, b, t) => a + (b - a) * t;
function brushes(c, dark, grasses) {
  const p = palettes[+dark];
  let rand;
  function range(a, b) {
    return lerp(a, b, rand());
  }
  function fill(path, color, opacity = 1) {
    c.fillStyle = color;
    c.globalAlpha = clamp(opacity);
    c.fill(path);
  }
  function dot(x, y, rx, ry, color, a, angle = 0) {
    c.beginPath();
    c.ellipse(x, y, rx, ry, angle, 0, TAU);
    c.fillStyle = color;
    c.globalAlpha = clamp(a);
    c.fill();
  }
  function line(pts, width, color, a) {
    if (pts.length < 2) return;
    c.beginPath();
    c.moveTo(...pts[0]);
    for (let i = 1; i < pts.length; i++) c.lineTo(...pts[i]);
    c.strokeStyle = color;
    c.lineWidth = width;
    c.globalAlpha = clamp(a);
    c.stroke();
  }
  function frame(pts, i) {
    return normal(unit(sub(pts[Math.min(pts.length - 1, i + 1)], pts[Math.max(0, i - 1)])));
  }
  function blot(x, y, size, color, a) {
    const n = 8,
      pts = [];
    for (let i = 0; i < n; i++) pts.push(add([x, y], polar((i * TAU) / n, range(0.48, 1.3) * size)));
    fill(polygon(pts), color, a);
  }
  function haze(x, y, w, h, angle, color, alpha) {
    c.save();
    c.translate(x, y);
    c.rotate(angle);
    c.scale(w, h);
    const g = c.createRadialGradient(0, 0, 0, 0, 0, 1);
    g.addColorStop(0, color);
    g.addColorStop(0.48, color + '95');
    g.addColorStop(1, color + '00');
    dot(0, 0, 1, 1, g, alpha);
    c.restore();
  }
  class InkBrush {
    // 以每个截面的法线展开笔腹，厚薄的变化与侧锋的偏移分开计算。
    constructor(path) {
      this.axis = curve(path, false, 2.6);
      this.rails = this.axis.map((_, i) => frame(this.axis, i));
      this.seed = rand() * 2209;
    }

    // 同一笔内，边缘沿笔路起伏。副锋在局部离开纸面，再合拢到笔腹。
    band(left, right, rough, from = 0, to = 1, lift = 0) {
      const pts = [],
        back = [],
        n = this.axis.length - 1;
      const a = Math.floor(from * n),
        b = Math.ceil(to * n);
      for (let i = a; i <= b; i++) {
        const q = this.axis[i],
          u = (i - a) / (b - a);
        const grain = (k) => noise(i * 0.16, k, (this.seed + left * 70) | 0) - 0.5;
        const center = (left + right) * 0.5 + rough * grain(1) * 0.13;
        const radius = (right - left) * 0.5 * (1 - lift + lift * Math.sin(PI * u) ** 0.6);
        const edge = (k) => rough * (grain(k) + 0.37 * (noise(i * 0.65, k, this.seed | 0) - 0.5));
        const w = Math.max(0, q[2]);
        pts.push(add(q, mul(this.rails[i], w * (center - radius * (1 + edge(3))))));
        back.push(add(q, mul(this.rails[i], w * (center + radius * (1 + edge(7))))));
      }
      return polygon(pts.concat(back.reverse()));
    }

    // 饱水笔腹沿中轴留下一簇相吃的墨团，轮廓随含水量散开。
    pool(color, alpha) {
      for (let j = 0; j < this.axis.length; j += 2) {
        const [x, y, w] = this.axis[j];
        if (w < 4) continue;
        const r = w * range(0.32, 0.66);
        const v = mul(this.rails[j], range(-0.36, 0.36) * w);
        blot(x + v[0], y + v[1], r, color, alpha * range(0.06, 0.21));
        if (j % 4 === 0) haze(x + v[0], y + v[1], r * 1.65, r * 1.5, 0, color, alpha * 0.29);
      }
    }
    draw(color, alpha, dry = 0) {
      if (!dry) {
        fill(this.band(-0.5, 0.5, 0.15), color, alpha);
        return;
      }
      // 湿笔一侧积墨，另一侧洇开。侧锋只在部分行程接触纸面。
      const side = rand() < 0.5 ? -1 : 1;
      this.pool(color, alpha);
      fill(this.band(-0.49, 0.49, 0.63 * dry), color, alpha * 0.49);
      const bias = 0.3 * side;
      fill(this.band(bias - 0.24, bias + 0.24, 0.82, 0.08, range(0.57, 0.94), 1), color, alpha * 0.47);
      if (dry > 0.65 && this.axis.length > 12) this.split(color, alpha * 0.69, side);
    }
    split(color, alpha, side) {
      for (let i = 0; i < 4; i++) {
        const offset = side * range(0.43, 0.74),
          width = range(0.011, 0.072);
        const start = range(0.15, 0.7);
        fill(
          this.band(
            offset - width,
            offset + width,
            1.32,
            start,
            Math.min(1, start + range(0.14, 0.58)),
            1,
          ),
          color,
          alpha * range(0.36, 1),
        );
      }
    }
    // 鬃尾两组笔毫分开落墨，随提锋提前收束，空隙露出下层墨或纸。
    // 散锋从笔道中段挑出，浅色间隙与深色散毫都服从行笔方向。
    rake(color, alpha, main) {
      const n = this.axis.length;
      for (let j = 0; j < (main ? 21 : 11); j++) {
        const gap = j % 3 === 0;
        const offset = range(-0.64, 0.64),
          drift = range(-1, 1);
        const start = range(0.12, 0.83),
          end = Math.min(1, start + range(0.07, 0.42));
        const thickness = range(0.43, gap ? 2.35 : 1.8);
        const left = [],
          right = [];
        for (let i = Math.floor(n * start); i < n * end; i++) {
          const v = clamp((i / n - start) / (end - start));
          const q = this.axis[i],
            rail = this.rails[i];
          const distance = offset * q[2] + drift * (v * v * 11 + 3 * Math.sin(i * 0.13));
          const nib = thickness * Math.sin(PI * v) ** 0.6 * range(0.31, 1.5);
          left.push(add(q, mul(rail, distance + nib)));
          right.push(add(q, mul(rail, distance - nib)));
          if (rand() < 0.18)
            blot(
              ...add(q, mul(rail, distance + range(-5, 5))),
              range(0.4, 2.2),
              gap ? p.paper : color,
              alpha * 0.7,
            );
        }
        if (left.length > 1)
          fill(polygon(left.concat(right.reverse())), gap ? p.paper : color, alpha * range(0.38, 0.93));
      }
    }
    sweep(color, alpha, main) {
      const end = main ? range(0.7, 0.9) : range(0.59, 0.86);
      this.pool(color, alpha * 0.42);
      const gap = range(-0.25, 0.25);
      fill(this.band(-0.51, gap - 0.09, 0.76, 0, end, 0.22), color, alpha * 0.83);
      fill(this.band(gap + 0.08, 0.53, 0.88, 0.025, Math.min(1, end + 0.07), 0.58), color, alpha * 0.77);
      fill(this.band(-0.35, 0.43, 0.45, 0, range(0.35, 0.63), 0.55), color, alpha * 0.8);
      for (const side of [-1, 1]) this.split(color, alpha, side);
      for (let j = 0; j < (main ? 7 : 3); j++) {
        const from = range(0.45, 0.78),
          at = range(-0.48, 0.48);
        const width = range(0.014, 0.085);
        fill(this.band(at - width, at + width, 1.28, from, range(0.83, 1), 1), color, alpha * 0.78);
      }
      this.rake(color, alpha, main);
    }
  }
  // 每个数组按模型的肌肉笔路顺序给出用墨量。零值只留底色，几何和绑定不变。
  const washes = {
    barrel: [0.46, 0.15, 0, 0.35, 0, 0.94, 1, 0, 0, 0.44, 0.85, 1], // 肋腹留白，墨压下缘
    neck: [0.44, 0.92, 0, 0.16, 0, 0, 0.71, 0.23, 0, 1, 0.16, 0.57, 0, 0.8], // 颈脊、喉下
    pectoral: [0, 0.27, 0, 0.22, 0, 0, 0.52, 1, 0.36, 0, 0, 0, 0.67, 0.34, 0, 1, 0.7],
    hind: [0.76, 0.41, 0, 0.26, 0.58, 1, 0, 0, 0.51, 0.84],
    fore: [0.46, 0, 0.28, 0, 0.86, 0.81, 0, 0.43, 0, 1, 0.27, 0.7, 0],
    head: [
      0.89, 0.49, 0, 0, 0.25, 0.37, 1, 0.36, 0.94, 0, 0.45, 0, 0.69, 0, 0, 0, 0.43, 0.93, 0.36, 1, 0.66,
      0.47, 0.83,
    ],
    tendon: [0.58, 0.19, 0.85, 0, 1],
  };
  function mark(m, strength = 1, spread = 1) {
    if (!strength) return;
    if (m.path) fill(m.path, p[m.color], m.alpha * strength);
    else {
      const nodes = spread === 1 ? m.nodes : m.nodes.map(([x, y, w]) => [x, y, w * spread]);
      new InkBrush(nodes).draw(p[m.color], m.alpha * strength, m.dry);
    }
  }
  function surface(item) {
    rand = randomFor('surface' + item.id);
    const tendon = item.id.endsWith('Tendon');
    const weights = tendon ? washes.tendon : washes[item.id];
    const face = item.part === 'head';
    const base = item.base === 'hide';
    fill(item.path, p[item.base], base ? (dark ? 0.94 : 0.98) : 1);
    c.save();
    c.clip(item.path);
    for (const [i, m] of item.muscles.entries()) {
      const amount = weights?.[i] ?? 1;
      mark(m, amount, weights && !face && amount ? (tendon ? 1.1 : 1.35) : 1);
    }
    // 破墨只落在已有墨面的边缘，肩背、腹部留出整块纸白。
    if (weights && !face) {
      const heavy = item.muscles.filter((m, i) => weights[i] > 0.7);
      for (const m of heavy) {
        const q = m.nodes[Math.floor(m.nodes.length * 0.5)];
        for (let i = 0; i < 8; i++) {
          const r = Math.min(24, q[2] * 0.62);
          blot(
            q[0] + range(-1, 1) * r,
            q[1] + range(-1, 1) * r,
            r * range(0.26, 0.9),
            i % 4 ? p.ink : p.mist,
            range(0.065, 0.29),
          );
        }
      }
    }
    c.restore();
    // 顺着原轮廓在背光处落短笔，肩颈亮边直接与纸面相接。
    for (let i = 0; i < item.rim.length - 5; ) {
      const v = frame(item.rim, i);
      const n = Math.min(item.rim.length - 1 - i, Math.floor(range(7, face ? 18 : 38)));
      const strength = clamp(0.32 + 0.56 * (v[0] + v[1]));
      if (strength > 0.22) {
        const arc = item.rim.slice(i, i + n + 1).filter((_, j) => j % 3 === 0);
        const pen = range(1.4, face ? 3.6 : 6.5);
        new InkBrush(arc.map(([x, y], j) => [x, y, pen * Math.sin((PI * j) / (arc.length - 1))])).draw(
          p.ink,
          strength * range(0.47, 0.92),
          0.45,
        );
      }
      i += n + Math.floor(range(4, 22));
    }
    if (item.rimLight && dark) {
      fill(item.path, p.mist, item.rimLight);
      line(item.rim.slice(0, Math.floor(item.rim.length * 0.61)), 1.7, p.white, 0.68);
    }
    for (const [i, m] of item.details.entries()) {
      if (tendon && i > 0 && i % 7 !== 0) continue;
      if (item.id === 'head' && [1, 10, 13, 18, 24].includes(i)) continue;
      mark(m, face || !weights ? 1 : 0.7);
    }
  }
  function hair(item, locks) {
    for (const [index, { nodes, opacity }] of item.locks.entries()) {
      // 将少量飘在轮廓外的细束留给风层，避免底稿重影。
      if (
        (item.part === 'neck' && [4, 13, 15, 16, 17].includes(index)) ||
        (item.part === 'back' && [5, 6].includes(index))
      ) {
        const points = curve(nodes, false, 1.9);
        locks.push({
          // 干湿与散锋固定在毛束坐标上，风动时不逐帧重采样。
          points: points.map((q, i) => [
            ...q,
            ...frame(points, i),
            noise(i * 0.17, index, 17),
            noise(i * 0.24, index, 43),
          ]),
          opacity,
          tail: item.part === 'back',
        });
        continue;
      }
      rand = randomFor(item.part + 'hair' + index);

      const forelock = item.part === 'head';
      const main = forelock || (item.part === 'neck' ? [0, 2, 6, 7, 9, 10] : [1, 2, 3]).includes(index);
      const ink = dark ? (main ? p.white : p.mist) : main ? p.ink : p.middle;
      const brush = new InkBrush(nodes);
      if (forelock) brush.draw(ink, opacity, 0.75);
      else brush.sweep(ink, opacity * (main ? 1 : 0.76) * (dark ? 0.74 : 1), main);
    }
  }
  function touches() {
    rand = randomFor('horse.whiskers');
    for (let i = 0; i < 5; i++) {
      const x = range(595, 630),
        y = 189 - Math.max(0, 605 - x) * 0.5;
      line(
        [
          [x, y],
          [x + range(-6, 6), y + range(1, 10)],
        ],
        range(0.25, 0.78),
        p.deep,
        range(0.22, 0.67),
      );
    }
    for (const [x, y, w, h] of [
      [526, 121, 25, 14],
      [568, 148, 28, 10],
      [451, 228, 26, 73],
      [367, 330, 73, 46],
      [302, 428, 43, 47],
      [416, 375, 31, 44],
      [172, 465, 35, 54],
      [393, 437, 27, 32],
      [429, 580, 14, 14],
      [578, 165, 13, 7],
    ]) {
      for (let j = 0; j < 18; j++)
        blot(
          x + range(-w, w),
          y + range(-h, h),
          0.2 + rand() ** 4 * 3.1,
          j % 4 ? p.deep : p.white,
          range(0.09, 0.66),
        );
    }
  }

  // 低地沿横向断开，给蹄下扬起的尘留出大片纸色。
  function plain(w, h, stack, x, y, s) {
    rand = randomFor('steppe');

    const base = stack ? h * 0.878 : Math.min(h * 0.84, y + s * 759);
    const horizon = stack ? w * 0.56 : w * 0.46;
    const size = stack ? Math.min(w / 705, h / 950) : Math.min(w / 1659, h / 900);
    c.save();
    c.translate(0, base);
    c.scale(size, size);
    const span = w / size;
    for (let ridge = 0; ridge < 2; ridge++) {
      const pts = [],
        off = ridge * 23;
      for (let u = horizon / size; u <= span + 15; u += 2) {
        const t = u / span,
          m = smooth((u - horizon / size) / 200);
        const y =
          off -
          6 -
          m *
            0.78 *
            (7 +
              noise(u * 0.008, 1, ridge + 6) * 17 +
              noise(u * 0.052, 1, 9 + ridge) * 7 +
              noise(u * 0.24, 3, 78) * 3 +
              21 * Math.sin(t * 17 + ridge * 0.88) ** 6 +
              44 * smooth((t - 0.57) / 0.38)) *
            (1 - ridge * 0.19);
        pts.push([u, y]);
      }
      const path = polygon([...pts, [span + 15, off + 10], [horizon / size, off + 3]]);
      c.save();
      c.clip(path);
      const g = c.createLinearGradient(0, off - 68, 0, off);
      g.addColorStop(0, p.sky);
      g.addColorStop(0.78, p.sky + '3d');
      g.addColorStop(1, p.sky + '00');
      fill(path, g, (dark ? 0.13 : 0.18) - ridge * 0.04);
      for (let j = 0; j < 64; j++) {
        const [a, b] = pts[Math.floor(rand() * pts.length)];
        dot(
          a,
          b + range(0, 36),
          range(3, 33),
          range(0.27, 3),
          j % 4 ? p.sky : p.paper,
          range(0.012, 0.123),
          range(-0.32, 0.18),
        );
      }
      c.restore();
    }
    // 平沙以断续的几组淡擦相接，远岸到近滩之间留出整段纸色。
    for (const [u, y0, reach, n] of [
      [0.13, 54, 260, 11],
      [0.46, 36, 195, 7],
      [0.64, 90, 155, 8],
      [0.87, 15, 330, 13],
      [0.99, 120, 190, 5],
    ]) {
      for (let j = 0; j < n; j++) {
        const x = u * span + range(-reach, reach),
          y = y0 + range(-16, 16);
        const len = range(35, reach),
          thick = j % 4 ? range(0.6, 4) : range(5, 18);
        new InkBrush([
          [x - len * 0.64, y, 0],
          [x, y + range(-3, 3), thick],
          [x + len * 0.63, y + 4, 0],
        ]).draw(p.sky, range(0.09, 0.32) * (dark ? 0.7 : 1), 1.2);
      }
    }
    c.restore();
  }
  function dust() {
    rand = randomFor('hooves');
    for (const [x, y, len, rise, w] of [
      [-40, 760, 190, 135, 77],
      [34, 736, 196, 142, 53],
      [85, 774, 207, 103, 79],
      [139, 789, 175, 131, 48],
      [227, 778, 239, 99, 62],
      [329, 792, 130, 66, 34],
    ]) {
      haze(x, y, len, w * 1.5, -0.56, p.paper, 0.65);
      const brush = new InkBrush([
        [x - len * 0.41, y + 20, 0],
        [x, y, w],
        [x + len * 0.57, y - rise * 0.62, w * 0.7],
        [x + len, y - rise, 0],
      ]);
      brush.pool(p.sky, dark ? 0.16 : 0.28);
      brush.rake(p.sky, 0.26, true);
      for (let j = 0; j < 27; j++) {
        const u = range(0, 1);
        const X = x + u * len,
          Y = y - u * rise + range(-w * 0.42, w * 0.44);
        blot(X, Y, range(2, 14), j % 4 ? p.sky : p.paper, range(0.05, 0.16));
        haze(X, Y, range(14, 52), range(6, 17), -0.57, p.sky, 0.11);
      }
      for (let i = 0; i < 18; i++) {
        const t = range(0.15, 1.12);
        blot(
          x + len * t,
          y - rise * t + range(-42, 24),
          0.5 + rand() ** 4 * 4.7,
          dark ? p.mist : p.deep,
          range(0.15, 0.62),
        );
      }
    }
  }
  function grass(x, y, s, a, tall) {
    const fieldRand = rand;
    rand = randomFor('grass' + s);
    c.save();
    c.translate(x, y);
    c.scale(s, s);
    const ink = dark ? p.white : p.deep,
      gray = dark ? p.mist : p.middle;
    haze(35, 0, 190, 22, 0.053, gray, 0.24 * a);
    for (let k = 0; k < (s > 0.5 ? 34 : 15); k++) {
      const x = range(-81, 119),
        y = range(-9, 11);

      const tallBlade = k % 4 === 0;
      const len = tallBlade ? range(72, 169) : range(21, 108),
        h = tallBlade ? range(58, 116) : range(12, 70);
      const v = range(0.08, 0.39);
      const pts = [
        [x, y, range(0.6, 4)],
        [x + len * v, y - h * 0.6, tallBlade ? range(2, 7.1) : range(1, 4.8)],
        [x + len * 0.72, y - h * 0.87, range(0.4, 3.3)],
        [x + len, y - h * range(0.54, 1.28), 0],
      ];
      if (k % 8 === 0 && s > 0.45)
        grasses.push({ matrix: c.getTransform(), pts, alpha: range(0.42, 0.89) * a * (tall ? 1 : 0.52) });
      else new InkBrush(pts).draw(k % 3 ? ink : gray, range(0.36, 0.99) * a, tallBlade ? 0.83 : 0);
    }
    if (tall)
      for (let k = 0; k < 3; k++) {
        const root = k === 0 ? 108 : range(-15, 108),
          length = range(k === 0 ? 258 : 180, 304),
          // 主穗从前蹄右边挑出，靠左的副穗压低，避免与蹄尖相切。
          rise = k === 0 ? 231 : range(82, s > 0.95 ? 129 : 174);
        const stem = curve(
          [
            [root, 1],
            [root + length * 0.28, -rise * 0.48],
            [root + length * 0.7, -rise * 0.92],
            [root + length, -rise],
          ],
          false,
          2,
        );

        const stalk = stem
          .filter((_, i) => i % 10 === 0)
          .map(([x, y], i) => [x, y, 1.9 - (1.4 * i * 10) / stem.length]);
        new InkBrush(stalk).draw(ink, 0.8 * a, 0);
        for (let i = Math.round(stem.length * 0.73); i < stem.length - 3; i += 3) {
          const q = stem[i],
            t = i / stem.length;
          const v = unit(sub(stem[i + 2], q)),
            n = normal(v),
            l = (1.1 - t) * range(36, 84),
            side = rand() < 0.5 ? 1 : -1;
          const mid = add(q, add(mul(v, 0.54 * l), mul(n, l * side * 0.19)));
          const end = add(q, add(mul(v, l), mul(n, side * l * range(0.28, 0.6))));
          new InkBrush([
            [...q, 0.2],
            [...mid, range(0.9, 5.3)],
            [...end, 0],
          ]).draw(ink, range(0.43, 0.96) * a, 0);
        }
      }
    // 草根聚墨，短叶穿插，避免长叶逐根悬在地面上。
    for (let j = 0; j < 24; j++) {
      const u = range(-87, 126);
      blot(u, range(-5, 8), range(1, 6), j % 4 ? gray : ink, a * range(0.15, 0.46));
      if (j % 3 === 0) {
        const h = range(15, 52);
        new InkBrush([
          [u, 3, 5],
          [u + h * 0.45, -h * 0.72, range(3, 7)],
          [u + h * 1.21, -h, 0],
        ]).draw(ink, a * range(0.45, 0.9), 1.1);
      }
    }
    c.restore();
    rand = fieldRand;
  }

  function rock(x, y, s) {
    c.save();
    c.translate(x, y);
    c.scale(s, s);
    // 侧卧的石块以几笔相咬，外沿靠皴点成形，不围封闭的边。
    const ink = dark ? p.mist : p.ink;
    for (const [x0, y0, x1, y1, x2, y2, w, a] of [
      [-98, 1, -29, -24, 94, -3, 54, 0.41],
      [-89, -6, -33, -41, 39, -48, 29, 0.95],
      [-89, -10, -42, -7, 17, 1, 24, 0.83],
      [-45, -28, 12, -33, 73, -12, 31, 0.49],
      [13, -55, 52, -42, 93, 0, 19, 0.96],
      [-12, -19, 38, -9, 71, -3, 12, 0.72],
    ]) {
      new InkBrush([
        [x0, y0, 1],
        [x1, y1, w],
        [x2, y2, 2],
      ]).draw(ink, a, 1.52);
    }
    for (let i = 0; i < 75; i++) {
      const u = range(-1, 1),
        v = (1 - u * u) * range(-53, 1);
      blot(u * 89, v, range(1, 7), i % 4 ? ink : p.paper, range(0.16, 0.5));
    }
    c.restore();
  }
  function field(w, h, stack, x, y, s) {
    rand = randomFor('sedge');
    const scale = stack ? Math.min(w / 820, s) : Math.min(w / 1659, h / 888);
    const horizon = stack ? h * 0.878 : Math.min(h * 0.84, y + s * 759);
    c.save();
    c.translate(0, horizon);
    c.scale(scale, scale);
    const width = w / scale,
      floor = (h - horizon) / scale;
    for (const [u, v, z] of [
      [0.89, 45, 0.39],
      [0.97, 43, 0.17],
      [stack ? 0.83 : 0.7, 73, 0.45],
      [stack ? 0.8 : 0.651, 68, 0.16],
      [0.43, 42, 0.6],
      [0.53, 127, 0.26],
    ])
      grass(u * width, v, z, 0.53, z > 0.55);
    for (let j = 0; j < 90; j++) {
      const u = range(0, width),
        v = range(16, 151);
      dot(u, v, range(0.5, 4), range(0.3, 1.8), p.sky, range(0.12, 0.38));
    }
    for (const [u, v, z] of [
      [0.09, 0.54, 1],
      [0.313, 0.735, 0.67],
      [0.365, 0.72, 0.14],
      [0.386, 0.77, 0.12],
      [0.81, 0.14, 0.095],
    ]) {
      const X = u * width,
        Y = Math.min(v * floor, v * 180);
      haze(X + 37, Y + 10, 250 * z, 41 * z, 0.12, p.sky, 0.22);
      for (let k = 0; k < 42; k++) {
        const a = range(-135, 237) * z,
          b = range(-8, 23) * z;
        dot(
          X + a,
          Y + b + 0.075 * a,
          range(3, 39) * z,
          range(0.29, 4) * z,
          p.sky,
          range(0.02, 0.32),
          range(-0.06, 0.24),
        );
        blot(X + a, Y + b + 0.14 * a, range(0.2, 3.6) * z, p.deep, range(0.18, 0.73));
      }
      rock(X, Y, z);
    }
    grass(width * 0.013, Math.min(94, floor * 0.5), 0.68, 0.93, !stack);
    grass(width * 0.22, Math.min(125, floor * 0.71), stack ? 0.74 : 1, 0.94, !stack);
    c.restore();
  }

  return { surface, hair, touches, plain, field, dust };
}
// 墨沿纸纹破开，眼和口鼻处控制洇边。
function relief(ctx, d) {
  const { width: w, height: h } = ctx.canvas;
  const wash = ctx.getImageData(0, 0, w, h),
    ink = wash.data,
    src = ink.slice();
  const tile = 256,
    grid = new Float32Array(tile * tile);
  for (let i = 0; i < grid.length; i++) grid[i] = noise((i % tile) * 0.093, (i >> 8) * 0.092, 85) - 0.5;
  for (let y = 6; y < h - 6; y++)
    for (let x = 6; x < w - 6; x++) {
      const i = (y * w + x) * 4;
      if (!src[i + 3]) continue;
      const fine = hash(x, y, 120) - 0.5;
      const flow = grid[((y & 255) << 8) + (x & 255)];
      const dry = grid[(((x * 4) & 255) << 8) + ((y * 4) & 255)];
      const r = (x > d * 666 && y < d * 215 ? 0.82 : 2.05) * d;
      const u = Math.round(r * (flow * 1.8 + dry * 0.96 + fine * 0.46)),
        v = Math.round(r * (dry * 1.53 + fine * 0.88));
      const j = i + 4 * (u + w * v);
      const lift = (flow + fine * 0.72) * 13 + dry * 12;
      for (let k = 0; k < 3; k++) ink[i + k] = src[i + k] * 0.34 + src[j + k] * 0.66 + lift;
      ink[i + 3] = src[i + 3] * 0.33 + src[j + 3] * 0.67;
    }
  ctx.putImageData(wash, 0, 0);
}

export async function paintHorse(dark, signal) {
  const canvas = document.createElement('canvas'),
    d = 2;
  canvas.width = crop.width * d;
  canvas.height = crop.height * d;
  const c = canvas.getContext('2d', { willReadFrequently: true });
  c.scale(d, d);
  c.translate(crop.left, crop.top);
  c.lineJoin = c.lineCap = 'round';
  const brush = brushes(c, dark),
    locks = [];
  for (const item of createHorseModel()) {
    if (signal.aborted) return;
    if (item.locks) brush.hair(item, locks);
    else brush.surface(item);
    await new Promise((resolve) => setTimeout(resolve, 0));
  }
  if (signal.aborted) return;
  brush.touches();
  relief(c, d);
  return { canvas, locks };
}
export function paintLandscape(c, dark, w, h, { stack, x, y, s }, art) {
  const grasses = [],
    brush = brushes(c, dark, grasses);
  c.lineJoin = c.lineCap = 'round';
  brush.plain(w, h, stack, x, y, s);
  if (stack) brush.field(w, h, stack, x, y, s);
  c.save();
  c.translate(x, y);
  c.scale(s, s);
  c.globalAlpha = 1;
  c.imageSmoothingQuality = 'high';
  c.drawImage(art.canvas, -crop.left, -crop.top, crop.width, crop.height);
  brush.dust();
  c.restore();
  if (!stack) brush.field(w, h, stack, x, y, s);
  return grasses;
}

// 风只牵动渐细的笔锋。沿每束的原始样条分毫，越靠近根部位移越小。
function wind(t, phase) {
  return 0.67 * Math.sin(t * 1.54 + phase) + 0.33 * Math.sin(t * 2.23 + phase * 1.7);
}
export function paintWind(c, dark, { x, y, s }, art, grasses, t) {
  const p = palettes[+dark];
  c.save();
  c.lineCap = 'round';
  c.translate(x, y);
  c.scale(s, s);
  c.fillStyle = dark ? p.white : p.ink;
  for (const [index, { points, opacity, tail }] of art.locks.entries()) {
    const phase = index * 0.69;
    const amount = wind(t, phase) * (tail ? 12 : 8);

    // 留在风层的细束仍沿相同法线分锋，根部固定。
    for (const side of [-1, 1]) {
      c.globalAlpha = opacity * (side < 0 ? 0.56 : 0.36) * (dark ? 0.82 : 1);
      c.beginPath();
      const start = tail ? Math.floor(points.length * 0.25) : 0;
      const end = points.length - 1 - Math.floor(points.length * (side < 0 ? 0.1 : 0.19));
      for (const edge of [-1, 1]) {
        for (let k = start; k <= end; k++) {
          const i = edge === -1 ? k : end - (k - start);
          const u = (i - start) / (end - start);
          const [px, py, width, nx, ny, dry, split] = points[i];
          const drift = u * u * (amount + 1.7 * Math.sin(phase + side + u * 3 + t));
          const wet = side > 0 ? dry : split;
          const pressure = (0.25 + wet) * (1 - smooth((u - 0.59) / 0.41) * (1 - wet));
          const d =
            side * (width * 0.19 + u * u * 2.3 + (split - 0.5) * 1.65) +
            edge * (width * 0.23 + 0.49) * Math.sin(PI * u) ** 0.5 * pressure;
          c.lineTo(px + d * nx - drift * 0.28, py + d * ny + drift);
        }
      }
      c.fill();
    }
  }
  // 蹄下墨屑有各自的寿命，首尾透明。
  c.fillStyle = dark ? p.white : p.middle;
  for (let i = 0; i < 14; i++) {
    const f = (t * (0.16 + 0.09 * hash(i, 1, 2)) + hash(i, 2, 8)) % 1;
    const a = 50 + hash(i, 4, 3) * 370 - f * 93;
    const b = 754 - hash(i, 3, 2) * 60 - f * 62;
    c.globalAlpha = Math.sin(Math.PI * f) * 0.35;
    c.beginPath();
    c.ellipse(a, b, 0.9 + hash(i, 1, 6) * 3.2, 1.15, -0.52, 0, TAU);
    c.fill();
  }
  c.fillStyle = dark ? p.white : p.deep;
  for (const [i, { matrix, pts, alpha }] of grasses.entries()) {
    const move = wind(t, i * 0.36) * 10;
    const [root, a, b, tip] = pts;
    c.setTransform(matrix);
    c.globalAlpha = alpha;
    c.beginPath();
    c.moveTo(root[0], root[1]);
    c.bezierCurveTo(a[0], a[1], b[0] + move * 0.6, b[1], tip[0] + move, tip[1] + move * 0.55);
    c.bezierCurveTo(b[0] + move * 0.6, b[1] - b[2], a[0], a[1] - a[2], root[0] - root[2], root[1]);
    c.fill();
  }
  c.restore();
}
