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
    hide: '#f8eee1',
    white: '#fffdf5',
    mist: '#d4c1ad',
    warm: '#a28e7b',
    middle: '#686059',
    deep: '#3d3733',
    ink: '#171817',
    pupil: '#0d0c0b',
    iris: '#79563c',
    sky: '#827364',
  },
  {
    paper: '#182120',
    hide: '#b7b9a9',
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
    point(i, v, rough = 0, k = 0) {
      const q = this.axis[i],
        w = q[2];
      const grain =
        (noise(i * 0.19, k, this.seed | 0) - 0.5) * 0.98 +
        (noise(i * 0.73, 3 + k, this.seed | 0) - 0.5) * 0.46;
      return add(q, mul(this.rails[i], w * (v + rough * grain)));
    }
    ribbon(left, right, rough, from = 0, to = this.axis.length - 1) {
      const pts = [];
      for (let j = from; j <= to; j++) pts.push(this.point(j, left, rough, 1 + left * 11));
      for (let j = to; j >= from; j--) pts.push(this.point(j, right, rough, 2 + right * 7));
      return polygon(pts);
    }
    draw(color, alpha, dry) {
      const n = this.axis.length;
      if (!dry) {
        fill(this.ribbon(-0.5, 0.5, 0.075), color, alpha);
        return;
      }
      // 湿边叠染，墨骨偏在一侧。中间露纸、两端分毫。
      for (let k = 0; k < 4; k++) {
        const half = [0.93, 0.64, 0.46, 0.32][k],
          bias = (k - 1) * 0.05;
        fill(
          this.ribbon(-half + bias, half + bias, 0.24 + 0.19 * dry),
          color,
          alpha * [0.094, 0.22, 0.32, 0.28][k],
        );
      }
      const count = Math.min(38, Math.ceil(7 + dry * 12 + n * 0.12));
      for (let k = 0; k < count; k++) {
        const u = range(-0.66, 0.66),
          start = Math.floor(rand() * n * 0.69);
        const end = Math.min(n - 1, start + Math.ceil(n * range(0.08, 0.68)));
        const pts = [];
        for (let i = start; i <= end; i++) pts.push(this.point(i, u, 0.044, k));
        line(pts, range(0.27, 1.38), k % 6 === 1 ? p.white : color, alpha * range(0.09, 0.47) * dry);
        if (k % 3 === 0) {
          const q = pts[0];
          blot(...q, range(0.38, 1.85), color, alpha * range(0.2, 0.74));
        }
      }
    }
  }

  function mark(m) {
    if (m.path) fill(m.path, p[m.color], m.alpha);
    else new InkBrush(m.nodes).draw(p[m.color], m.alpha, m.dry);
  }
  function surface(item) {
    rand = randomFor('surface' + item.id);
    fill(item.path, p[item.base], item.base === 'hide' ? 0.95 : 1);
    c.save();
    c.clip(item.path);
    for (const m of item.muscles) mark(m);
    const main = item.rim.length > 170;
    const xy = item.rim.map((q) => q[0]),
      yy = item.rim.map((q) => q[1]),
      l = Math.min(...xy),
      r = Math.max(...xy),
      t = Math.min(...yy),
      b = Math.max(...yy);
    for (let i = 0; i < (main ? 458 : 85); i++) {
      const x = range(l, r),
        y = range(t, b);
      const tone = i % 3 ? p.deep : p.white,
        angle = range(-1.6, 1.6);
      if (i % 3 === 0) haze(x, y, range(8, 34), range(3, 21), angle, tone, range(0.019, 0.092));
      else dot(x, y, range(0.8, 7), range(0.6, 3), tone, range(0.01, 0.079), angle);
      for (let j = 0; j < 5; j++)
        blot(x + range(-6, 6), y + range(-6, 6), 0.18 + rand() ** 3 * 1.34, tone, range(0.021, 0.22));
    }
    // 笔触沿边缘断开，肩背受光处不勾黑线。
    for (let i = 0; i < item.rim.length - 4; ) {
      const l = 5 + Math.floor(19 * rand()),
        v = frame(item.rim, i);
      const shade = clamp(0.37 + 0.36 * (v[0] + v[1]));
      line(item.rim.slice(i, i + l), range(0.42, 2.9), p.ink, range(0.11, 0.5) * shade);
      i += l + Math.floor(7 * rand());
    }
    c.restore();
    if (item.rimLight && dark) {
      fill(item.path, p.mist, item.rimLight);
      line(item.rim.slice(0, Math.floor(item.rim.length * 0.61)), 1.7, p.white, 0.68);
    }
    for (const m of item.details) mark(m);
  }
  function hair(item, locks) {
    const night = dark;
    for (const [index, { nodes, opacity }] of item.locks.entries()) {
      // 将少量飘在轮廓外的细束留给风层，避免底稿重影。
      if (
        (item.part === 'neck' && [4, 13, 15, 16, 17].includes(index)) ||
        (item.part === 'back' && [5, 6].includes(index))
      ) {
        const points = curve(nodes, false, 5);
        const rails = points.map((_, i) => frame(points, i));
        locks.push({
          points: points.map((q, i) => [...q, ...rails[i]]),
          opacity,
          tail: item.part === 'back',
        });
        continue;
      }
      rand = randomFor(item.part + 'hair' + index);
      const brush = new InkBrush(nodes),
        pts = brush.axis,
        n = pts.length;

      const ink = night ? (index % 3 ? p.white : p.mist) : index % 4 ? p.ink : p.deep;
      const wash = c.createLinearGradient(...pts[0].slice(0, 2), ...pts[n - 1].slice(0, 2));
      wash.addColorStop(0, ink);
      wash.addColorStop(0.52, ink + 'ec');
      wash.addColorStop(0.84, ink + '7a');
      wash.addColorStop(1, ink + '00');
      brush.draw(wash, opacity * (night ? 0.71 : 1), 1.22);
      for (let h = 0; h < 57; h++) {
        const side = range(-0.61, 0.61),
          bias = range(-0.19, 0.19),
          gap = h % 6 === 0;
        const k = h % 5 === 0 ? 0 : Math.floor(n * rand() * 0.84);
        const end = Math.min(n - 1, k + Math.ceil(n * range(0.08, 0.57)));
        const w = range(0.24, 2.25),
          off = range(0, PI * 2);
        const left = [],
          right = [];
        for (let i = k; i <= end; i++) {
          const u = (i - k) / (end - k),
            t = i / n;
          const jitter = (noise(i * 0.18, h, index) - 0.5) * 1.7;
          const b = add(
            brush.point(i, side + bias * Math.sin(6 * t + off), 0.03, h),
            mul(brush.rails[i], jitter + Math.sin(14 * t + off) * 4 + side * t * t * 19),
          );
          const nib = w * (1 - t * t) * Math.sin(PI * u) ** 0.65 * (0.5 + noise(i * 0.33, h, index));
          left.push(add(b, mul(brush.rails[i], nib)));
          right.push(add(b, mul(brush.rails[i], -nib * 0.53)));
        }
        fill(
          polygon(left.concat(right.reverse())),
          gap ? p.paper : ink,
          opacity * range(0.12, gap ? 0.58 : 0.83),
        );
      }
      // 断笔随切线挑出，不在一个点汇拢。
      for (let i = 0; i < 24; i++) {
        const v = range(-0.63, 0.63),
          start = Math.floor(range(0.35, 0.92) * n);
        const len = Math.min(n - start, Math.ceil(range(0.07, 0.27) * n));
        const q = [];
        for (let j = start; j < start + len; j++) {
          const a = add(brush.point(j, v, 0.09, i), mul(brush.rails[j], Math.sin(0.064 * j + i) * 5));
          q.push(a);
        }
        c.setLineDash([range(2, 12), range(1, 9), range(2, 5), range(1, 6)]);
        line(q, range(0.39, 2.45), i % 3 === 1 ? p.paper : ink, range(0.28, 0.94) * opacity);
        c.setLineDash([]);
      }
      if (n > 53)
        for (let j = 0; j < 37; j++) {
          const side = range(-0.68, 0.68),
            a = Math.floor(range(0.14, 0.97) * n),
            len = range(1.2, 16);
          const [x, y] = brush.point(a, side, 0.24, j % 3),
            normal = brush.rails[a];
          const angle = Math.atan2(-normal[0], normal[1]) + 0.12;
          dot(x, y, len, range(0.26, 2.1), j % 4 === 2 ? ink : p.paper, range(0.22, 0.93), angle);
        }
      // 挑锋后稀疏的失墨和散点
      for (let i = 0; i < Math.ceil(n * 0.72); i++) {
        const j = Math.floor(range(0, n - 1)),
          side = range(-0.86, 0.86);
        const [x, y] = brush.point(j, side, 0.6, 7);
        const [dx, dy] = brush.rails[j];
        dot(
          x,
          y,
          range(0.38, 3.1),
          range(0.16, 1),
          i % 3 ? ink : p.paper,
          opacity * range(0.16, 0.82),
          Math.atan2(-dx, dy),
        );
      }
    }
  }

  function touches() {
    rand = randomFor('horse.whiskers');
    for (let i = 0; i < 25; i++) {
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
      for (let j = 0; j < 55; j++)
        blot(
          x + range(-w, w),
          y + range(-h, h),
          0.2 + rand() ** 4 * 2,
          j % 4 ? p.deep : p.white,
          range(0.09, 0.66),
        );
    }
  }

  // 低地沿横向断开，给蹄下扬起的尘留出大片纸色。
  function plain(w, h, stack, x, y, s) {
    rand = randomFor('steppe');
    const night = dark;
    const base = stack ? h * 0.878 : Math.min(h * 0.84, y + s * 759);
    const horizon = stack ? w * 0.56 : w * 0.46;
    const size = stack ? Math.min(w / 705, h / 950) : Math.min(w / 1659, h / 900);
    c.save();
    c.translate(0, base);
    c.scale(size, size);
    const span = w / size;
    for (let ridge = 0; ridge < 3; ridge++) {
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
      fill(path, g, 0.235 - ridge * 0.041);
      for (let j = 0; j < 234; j++) {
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
      line(pts, 0.86, p.sky, 0.19);
      for (let j = 0; j < 230; j++) {
        const a = range(horizon / size, span + 40);
        dot(a, off + range(-19, 8), range(5, 97), range(0.2, 2), p.sky, range(0.01, 0.081));
      }
    }
    for (let j = 0; j < 670; j++) {
      const a = range(0, span),
        b = range(0, 138);
      dot(
        a,
        b,
        range(1, 100),
        range(0.27, 2.7),
        j % 3 ? p.sky : p.warm,
        range(0.009, 0.083),
        range(-0.05, 0.08),
      );
    }
    for (let i = 0; i < 22; i++) {
      const a = range(0, span),
        b = range(22, 145);
      haze(a, b, range(45, 236), range(3, 18), 0.025, p.sky, 0.13);
      for (let j = 0; j < 21; j++) {
        dot(
          a + range(-156, 156),
          b + range(-8, 8),
          range(2, 45),
          range(0.3, 3),
          p.sky,
          range(0.02, 0.15),
          range(-0.06, 0.12),
        );
      }
    }
    c.restore();
  }
  function dust() {
    rand = randomFor('hooves');
    const night = dark;
    for (const [x, y, width, height] of [
      [-6, 729, 120, 69],
      [145, 701, 103, 50],
      [218, 712, 125, 43],
      [311, 738, 203, 49],
      [438, 769, 99, 43],
      [41, 666, 128, 25],
    ]) {
      // 尘雾让远蹄退后，轮廓和骨架模式移去全部烟尘。

      haze(x, y, width * 1.2, height * 1.6, -0.54, p.paper, 0.72);
      for (let j = 0; j < 15; j++) {
        const X = x + range(-width, width) * 0.79,
          Y = y + range(-height, height) * 0.78;
        haze(
          X,
          Y,
          range(16, 93),
          range(4, 27),
          range(-0.91, -0.32),
          j % 4 ? p.sky : p.paper,
          range(0.033, 0.19),
        );
        for (let k = 0; k < 23; k++) {
          const u = range(-46, 46);
          dot(
            X + u,
            Y - 0.59 * u + range(-18, 18),
            range(1, 22),
            range(0.5, 4.4),
            k % 4 ? p.sky : p.paper,
            range(0.028, 0.163),
            range(-0.98, -0.47),
          );
        }
        for (let k = 0; k < 17; k++) {
          const u = range(-59, 53);
          blot(X + u, Y - u * 0.64 + range(-13, 14), 0.23 + rand() ** 4 * 4.1, p.sky, range(0.05, 0.43));
        }
      }
    }
    for (const [x, y] of [
      [280, 642],
      [470, 706],
      [24, 557],
      [167, 771],
      [354, 679],
      [505, 675],
    ]) {
      for (let i = 0; i < 34; i++) {
        const t = range(-1, 1);
        blot(
          x + 72 * t,
          y - t * 48 + range(-16, 15),
          range(0.38, 1.25) + rand() ** 6 * (x < 300 ? 4 : 2),
          night ? p.white : p.deep,
          range(0.14, 0.85),
        );
      }
    }
  }
  function grass(x, y, s, a, tall) {
    c.save();
    c.translate(x, y);
    c.scale(s, s);
    const ink = dark ? p.white : p.deep,
      gray = dark ? p.mist : p.middle;
    haze(35, 0, 190, 22, 0.053, gray, 0.49 * a);
    for (let k = 0; k < 67; k++) {
      const x = range(-81, 119),
        y = range(-9, 11);
      dot(x, y, range(3, 33), range(0.6, 3.3), gray, range(0.08, 0.31) * a, range(-0.3, 0.14));
      const len = range(23, 147),
        h = range(12, 106),
        v = range(0.07, 0.62);
      const pts = [
        [x, y, range(1.3, 5.3)],
        [x + len * (v + 0.09), y - h * 0.57, range(0.68, 5.1)],
        [x + len * 0.72, y - h * 0.83, range(0.33, 2.7)],
        [x + len, y - h * range(0.46, 1.18), 0],
      ];
      if (k % 7 === 0 && s > 0.45) grasses.push({ matrix: c.getTransform(), pts, alpha: 0.55 * a });
      else new InkBrush(pts).draw(k % 3 ? ink : gray, range(0.24, 0.96) * a, k % 6 === 0 ? 0.44 : 0);
    }
    if (tall)
      for (let k = 0; k < 4; k++) {
        const root = k === 0 ? 108 : range(-15, 108),
          length = range(185, 304),
          rise = k === 0 ? 231 : range(95, 193);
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
        line(stem, range(0.52, 1.26), ink, 0.9 * a);
        for (let i = Math.round(stem.length * 0.73); i < stem.length - 3; i += 2) {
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
            [...mid, range(0.9, 4)],
            [...end, 0],
          ]).draw(ink, range(0.43, 0.96) * a, 0);
        }
      }
    c.restore();
  }
  function rock(x, y, s) {
    c.save();
    c.translate(x, y);
    c.scale(s, s);
    const path = polygon(
      curve(
        [
          [-101, 0],
          [-86, -21],
          [-59, -32],
          [-32, -50],
          [5, -62],
          [18, -56],
          [47, -54],
          [69, -41],
          [91, -12],
          [94, -1],
          [37, 2],
          [-25, -2],
        ],
        true,
      ),
    );
    fill(path, p.sky, 0.64);
    c.save();
    c.clip(path);
    for (let i = 0; i < 140; i++) {
      const v = range(-92, 95),
        h = range(-58, 1);
      dot(
        v,
        h,
        range(3, 36),
        range(1, 7),
        i % 5 === 1 ? p.mist : p.deep,
        range(0.04, 0.5),
        v > 6 ? 0.61 : -0.69,
      );
    }
    new InkBrush([
      [-97, -5, 6],
      [-62, -40, 24],
      [5, -61, 18],
      [67, -44, 8],
      [93, -4, 17],
    ]).draw(p.ink, 0.95, 1);
    new InkBrush([
      [-61, -3, 0],
      [-12, -35, 31],
      [42, -28, 25],
      [69, -14, 2],
    ]).draw(p.mist, 0.61, 1);
    c.restore();
    line(
      [
        [-88, -24],
        [-49, -38],
        [-29, -52],
        [3, -61],
        [35, -54],
        [64, -47],
        [90, -19],
      ],
      2.8,
      dark ? p.mist : p.deep,
      0.7,
    );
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
    for (let j = 0; j < 410; j++) {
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
      haze(X + 37, Y + 10, 250 * z, 41 * z, 0.12, p.sky, 0.41);
      for (let k = 0; k < 194; k++) {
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
      const r = (x > d * 666 && y < d * 215 ? 0.58 : 1) * d;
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
  c.strokeStyle = dark ? p.white : p.ink;
  for (const [index, { points, opacity, tail }] of art.locks.entries()) {
    const phase = index * 0.69;
    const amount = wind(t, phase) * (tail ? 12 : 8);
    for (let j = 0; j < 11; j++) {
      c.globalAlpha = opacity * (dark ? 0.28 : 0.39) * (j % 3 === 0 ? 0.54 : 1);
      c.lineWidth = j % 3 === 0 ? 2.3 : 0.6 + (j % 4) * 0.22;
      c.beginPath();
      const start = tail ? Math.floor(points.length * 0.25) : 0;
      const count = points.length - start;
      for (let i = start; i < points.length - Math.floor((j % 5) * count * 0.037); i++) {
        const u = (i - start) / count;
        const [px, py, width, nx, ny] = points[i];
        const drift = u * u * (amount + 1.6 * Math.sin(phase + j + u * 3 + t));
        const offset = width * ((j - 5) * 0.091 + 0.1 * Math.sin(j + i * 0.11)) + u * u * (j - 5) * 0.83;
        const x = px + offset * nx - drift * 0.28,
          y = py + offset * ny + drift;
        if ((i + j * 3) % 17 === 0 && j % 3 !== 1) c.moveTo(x, y);
        else c.lineTo(x, y);
      }
      c.stroke();
    }
  }
  // 蹄下墨屑有各自的寿命，首尾透明。
  c.fillStyle = dark ? p.white : p.middle;
  for (let i = 0; i < 27; i++) {
    const f = (t * (0.16 + 0.09 * hash(i, 1, 2)) + hash(i, 2, 8)) % 1;
    const a = 50 + hash(i, 4, 3) * 370 - f * 93;
    const b = 754 - hash(i, 3, 2) * 60 - f * 62;
    c.globalAlpha = Math.sin(Math.PI * f) * 0.35;
    c.beginPath();
    c.ellipse(a, b, 0.9 + hash(i, 1, 6) * 3.2, 1.15, -0.52, 0, TAU);
    c.fill();
  }
  c.strokeStyle = dark ? p.white : p.deep;
  for (const [i, { matrix, pts, alpha }] of grasses.entries()) {
    const move = wind(t, i * 0.36) * 10;
    const [root, a, b, tip] = pts;
    c.setTransform(matrix);
    c.globalAlpha = alpha;
    c.lineWidth = root[2] * 0.65;
    c.beginPath();
    c.moveTo(root[0], root[1]);
    c.bezierCurveTo(a[0], a[1], b[0] + move * 0.6, b[1], tip[0] + move, tip[1] + move * 0.55);
    c.stroke();
  }
  c.restore();
}
