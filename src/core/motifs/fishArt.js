import { rippleInk } from './waterInk';
import { fishModel, spine, samples } from './fishModel.js';
import { cubic, noise, randomFor } from './plumModel.js';

const themes = [
  {
    ink: '#1b211e',
    wash: '#635d50',
    reed: '#505b43',
    paper: '#fffdf6',
    belly: '#fbf7ee',
    red: '#c44e2c',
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
  { ...themes[0], ink: '#302e2a', wash: '#776852', belly: '#f5eee1' },
  { ...themes[1], ink: '#a7aaa8', wash: '#747d80', belly: '#41494d', paper: '#23282b', reed: '#929894' },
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

// 同一笔的两侧使用不同的含墨量。笔腹沿叶轴提按，转折处压窄后翻到淡面。
function blade(c, p, r, seed, points, width, density, fold) {
  const path = [];
  for (let j = 0; j <= 144; j++) {
    const t = j / 144,
      [x, y] = cubic(...points, t);
    const [nx, ny] = cubic(...points, t + 0.002);
    const h = Math.hypot(nx - x, ny - y);
    const lift = Math.sin(Math.PI * t) ** 0.73 * (1.21 - 0.52 * t);
    const roll = 1 - 0.85 * Math.exp(-(((t - fold) / 0.062) ** 2));
    const size = width * lift * roll * (0.79 + 0.39 * noise(t * 8, seed, 4));
    path.push({ x, y, dx: ((y - ny) * size) / h, dy: ((nx - x) * size) / h });
  }
  function nib(i, u, dry) {
    const { x, y, dx, dy } = path[i];
    const offset = u + (r() - 0.5) * dry;
    return [x + dx * offset + (r() - 0.5) * 0.85, y + dy * offset + (r() - 0.5) * 0.85];
  }
  function pass(start, end, a, b, color, alpha, dry) {
    c.beginPath();
    c.moveTo(...nib(start, a, dry));
    for (let i = start + 1; i <= end; i++) c.lineTo(...nib(i, a, dry));
    for (let i = end; i >= start; i--) c.lineTo(...nib(i, b, dry));
    c.fillStyle = color;
    c.globalAlpha = alpha * density;
    c.fill();
  }
  const k = Math.round(144 * fold);
  pass(0, 144, -1, 1, p.reed, 0.44, 0.13);
  pass(4, k, -0.84, 0.66, p.ink, 0.25, 0.26);
  pass(k, 144, -0.94, 0.1, p.paper, 0.72, 0.21);
  pass(k, 144, 0.52, 0.98, p.ink, 0.46, 0.12);
  // 成束的短锋与细丝沿真实叶缘推进，不勾整圈轮廓。
  for (let i = 0; i < 47; i++) {
    const a = Math.floor(r() * 132),
      end = Math.min(144, a + 5 + Math.floor(r() * 53));
    const u = r() * 1.84 - 0.96;
    pass(
      a,
      end,
      u,
      u + r() * 0.26,
      i % 4 === 0 ? p.paper : u < -0.5 ? p.ink : p.reed,
      0.11 + r() * 0.29,
      0.12,
    );
  }
  for (let i = 0; i < 7; i++) {
    const start = Math.floor(r() * 120),
      end = Math.min(144, start + 8 + Math.floor(30 * r()));
    const side = i % 2 === 0 ? -0.96 : 0.94;
    pass(start, end, side, side * 0.81, p.ink, 0.67, 0.18);
  }
}

// 潮湿的岸脚由几团淡墨向外洇开。纸纹只在生成主题缓存时计算。
function bankWash(c, p, r, x, y, w, h, alpha) {
  const g = c.createRadialGradient(x, y, 0, x, y, w);
  g.addColorStop(0, p.ink);
  g.addColorStop(0.5, p.reed + '82');
  g.addColorStop(1, p.reed + '00');
  c.save();
  c.translate(x, y);
  c.scale(1, h / w);
  c.translate(-x, -y);
  spot(c, [x, y], w, w, g, alpha);
  c.restore();
  for (let i = 0; i < 46; i++) {
    const a = r() * Math.PI * 2,
      d = r() * 0.7;
    const u = x + Math.cos(a) * d * w,
      v = y + Math.sin(a) * d * h;
    const size = 0.1 + r() * 0.36;
    spot(
      c,
      [u, v],
      w * size,
      h * size * (0.42 + r() * 0.58),
      i % 6 ? p.ink : p.paper,
      alpha * r() * 0.22,
      -0.14,
    );
  }
}

export function bankArt(dark) {
  if (banks.has(dark)) return banks.get(dark);
  const paper = document.createElement('canvas');
  paper.width = 720;
  paper.height = 960;
  const c = paper.getContext('2d'),
    p = themes[+dark],
    r = randomFor('reed');
  c.scale(1.5, 1.5);
  // 根部略错开，几支淡叶在后，低处两枚折叶压向水面。
  const reeds = [
    [[17, 493], [42, 281], [76, 202], [212, 68], 5, 0.31, 0.74],
    [[3, 511], [75, 257], [156, 240], [250, 219], 8, 0.29, 0.76],
    [[-7, 466], [5, 381], [-7, 278], [65, 204], 6, 0.48, 0.68],
    [[38, 516], [36, 387], [112, 303], [191, 302], 6, 0.33, 0.64],
    [[-14, 511], [49, 72], [252, 98], [361, 258], 11, 0.73, 0.62],
    [[11, 504], [81, 234], [154, 129], [230, 122], 4, 0.29, 0.71],
    [[94, 526], [109, 396], [140, 334], [198, 283], 8, 0.48, 0.71],
    [[122, 511], [158, 460], [161, 418], [240, 365], 6, 0.43, 0.54],
    [[-19, 487], [96, 367], [139, 403], [190, 522], 12, 0.68, 0.55],
    [[-6, 521], [25, 464], [67, 461], [123, 467], 5, 0.35, 0.64],
  ];
  reeds.forEach(([a, b, d, e, w, ink, fold], i) => blade(c, p, r, i, [a, b, d, e], w, ink, fold));
  // 水线切断草根。倒影只保留断笔，沿岸由浓渐淡。
  const fade = c.createLinearGradient(0, 427, 0, 527);
  fade.addColorStop(0, '#000');
  fade.addColorStop(1, 'transparent');
  c.globalCompositeOperation = 'destination-in';
  c.globalAlpha = 1;
  c.fillStyle = fade;
  c.fillRect(0, 0, 480, 640);
  c.globalCompositeOperation = 'source-over';
  for (const [x, y, w, h, alpha] of [
    [51, 106, 145, 26, 0.063],
    [112, 73, 86, 12, 0.054],
    [12, 212, 92, 48, 0.07],
    [53, 493, 146, 62, 0.16],
    [35, 470, 70, 40, 0.23],
    [118, 503, 75, 37, 0.22],
    [193, 529, 83, 32, 0.17],
    [244, 570, 138, 28, 0.12],
    [101, 550, 109, 41, 0.085],
  ])
    bankWash(c, p, r, x, y, w, h, alpha);
  for (let i = 0; i < 135; i++) {
    const x = r() * 338,
      y = 480 + 0.33 * x + (r() - 0.5) * 73;
    spot(
      c,
      [x, y],
      3 + 31 * r(),
      r() * 2.4,
      i % 3 ? p.wash : p.paper,
      r() * (i % 3 ? 0.055 : 0.42),
      -0.07 * r(),
    );
  }
  for (let i = 0; i < 190; i++) {
    const x = r() * 240,
      y = 462 + x * 0.28 + (r() - 0.5) * 68;
    spot(c, [x, y], r() * 2.3, r() * 1.7, i % 3 ? p.ink : p.paper, r() * 0.2, -0.56);
  }
  // 水汽吞没叶脚。靠近水线的破边比叶尖更散，墨色的深浅仍沿原笔触分布。
  const src = c.getImageData(0, 0, paper.width, paper.height),
    out = c.createImageData(paper.width, paper.height);
  const w = paper.width;
  for (let i = 0; i < src.data.length; i += 4) {
    const x = (i / 4) % w,
      y = Math.floor(i / 4 / w);
    if (x > 662 || y < 51) continue;
    const wet = Math.min(1, Math.max(0, (y - 618) / 145));
    const grain = r() - 0.5,
      bloom = noise(x * 0.075, y * 0.088, 17) - 0.5;
    const shift = (bloom * 2.4 + grain) * (1 + wet * 4);
    const dx = Math.max(0, Math.round(x + shift));
    const dy = Math.round(y - shift * 0.73);
    const j = (dy * w + dx) * 4;
    if (!src.data[j + 3]) continue;
    for (let k = 0; k < 3; k++) out.data[i + k] = src.data[j + k];
    out.data[i + 3] = src.data[j + 3] * (1 + grain * 0.32 + bloom * 0.46);
  }
  c.putImageData(out, 0, 0);
  for (const [x, y, size] of [
    [65, 520, 22],
    [102, 545, 13],
    [160, 580, 23],
    [205, 596, 10],
    [229, 598, 5],
    [259, 608, 16],
  ])
    duckweed(c, p, r, x, y, size, 0.56);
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
function fin(c, p, rays, base, side, length, spread, flex, opacity, style = 'pond', tail = false) {
  const lead = style === 'ink',
    shoal = style !== 'pond';
  const point = (x, y) => base(x * length, side * y * spread + flex * x * x);
  const end = (u) =>
    tail
      ? point(0.32 + 0.68 * u, 0.04 + 0.47 * u - 0.18 * Math.sin(u * 3.1))
      : point(
          0.46 + 0.54 * u + 0.009 * Math.sin(u * 79),
          0.055 + 0.61 * u - 0.13 * Math.sin(u * 3.1) + 0.016 * Math.sin(u * 56),
        );
  function ray(u) {
    if (shoal && tail) {
      // 上叶先铺开再回锋，下叶较短，顺着尾柄自然下垂。
      const upper = side === 1;
      return [
        point(0, (u - 0.5) * 0.14),
        point(0.14 + 0.12 * u, 0.04 + 0.1 * u),
        point(0.22 + 0.48 * u, (upper ? 1.67 : 1.12) * u - 0.16),
        point(
          (upper ? 0.32 : 0.44) + u * (upper ? 0.7 : 0.56) + 0.02 * Math.sin(22 * u),
          0.08 + 0.23 * u + 0.06 * Math.sin(9 * u),
        ),
      ];
    }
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
  const membrane = new Path2D();
  membrane.moveTo(...outer[0]);
  membrane.bezierCurveTo(...outer[1], ...outer[2], ...outer[3]);
  for (let i = 23; i >= 0; i--) {
    const u = i / 24;
    membrane.lineTo(...(shoal && tail ? ray(u)[3] : end(u)));
  }
  membrane.bezierCurveTo(...inner[2], ...inner[1], ...inner[0]);
  membrane.closePath();
  const grad = c.createLinearGradient(...outer[0], ...outer[3]);
  grad.addColorStop(0, p.ink + 'd9');
  grad.addColorStop(0.26, p.wash + '85');
  grad.addColorStop(0.66, p.wash + (lead ? '46' : '54'));
  grad.addColorStop(1, p.ink + (tail && !lead ? '00' : '19'));
  c.fillStyle = grad;
  c.globalAlpha = opacity * 0.67;
  c.fill(membrane);
  for (let i = 0; i < rays.length; i++) {
    const { u, alpha, tip, width } = rays[i];
    const [a, b, d, e] = ray(u);
    if (shoal) {
      // 沿鳍条留出几处飞白和断续的积墨，避开均匀的轮廓线。
      c.beginPath();
      c.moveTo(...a);
      c.bezierCurveTo(...b, ...d, ...e);
      c.setLineDash([6 + 22 * tip, 5 + 18 * u, 2 + 3 * u, 8 + 18 * tip]);
      c.lineDashOffset = -u * length;
      c.strokeStyle = i % 3 === 0 ? p.paper : p.ink;
      c.lineWidth = width * (i % 3 === 0 ? 2.1 : 1.15);
      c.globalAlpha = opacity * alpha * (i % 3 === 0 ? 2 : 0.81);
      c.stroke();
      c.setLineDash([]);
      c.lineDashOffset = 0;
    } else if (tail) {
      c.beginPath();
      c.moveTo(...a);
      c.bezierCurveTo(
        ...b,
        ...d,
        ...point(0.43 + 0.62 * u + 0.17 * (tip - 0.5), 0.52 * u + 0.17 * (tip - 0.5)),
      );
      c.strokeStyle = p.ink;
      c.globalAlpha = opacity * alpha * 0.61;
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
  c.globalAlpha = opacity * (shoal ? (tail ? 0.28 : 0.15) : tail ? 0.085 : 0.14);
  c.lineWidth = tail ? 1.36 : 0.76;
  c.strokeStyle = p.ink;
  c.stroke();
  c.setLineDash([]);
  return membrane;
}

// 俯视只见一片背鳍。根部沿中轴延伸，鳍条向尾部斜收，弯身时仍贴住鱼背。
function dorsal(c, p, body, beat, alpha, lead) {
  const base = [],
    edge = [];
  for (let i = 0; i <= 24; i++) {
    const u = i / 24,
      t = lead ? 0.4 + 0.265 * u : 0.32 + 0.32 * u;
    const lift = Math.sin(Math.PI * u) ** 0.72;
    base.push(body.at(t));
    const height = lead ? 45 : 14;
    edge.push(
      body.at(
        t + (lead ? 0.205 : 0.075) * lift,
        lift * (height + 3 * Math.sin(beat - 2.5 * u) + Math.sin(31 * u)),
      ),
    );
  }
  c.beginPath();
  c.moveTo(...base[0]);
  for (const q of edge) c.lineTo(...q);
  for (let i = base.length - 1; i >= 0; i--) c.lineTo(...base[i]);
  // 薄膜只在根部蓄色，外缘融进纸色，背脊的积墨可以透过来。
  const film = c.createLinearGradient(...base[12], ...edge[12]);
  film.addColorStop(0, p.wash + '36');
  film.addColorStop(0.65, p.wash + '1b');
  film.addColorStop(1, p.wash + '09');
  c.fillStyle = film;
  c.globalAlpha = alpha;
  c.fill();
  for (let i = 2; i < 23; i += 3)
    stroke(c, [base[i], edge[i]], i % 2 ? p.wash : p.paper, 0.84, alpha * 0.13);
}

function face(c, p, body, alpha, lead) {
  const root = body.frame(0);
  c.beginPath();
  c.moveTo(...root(3, -8));
  c.quadraticCurveTo(...root(-4, 0), ...root(3, 8));
  c.lineWidth = 1.5;
  c.strokeStyle = p.ink;
  c.globalAlpha = alpha * 0.72;
  c.stroke();
  for (const side of [-1, 1]) {
    const far = lead && side > 0;
    const eye = body.frame(0.099, side * (far ? 0.97 : 0.87));
    const a = eye(0, 0),
      b = eye(2, 0),
      angle = Math.atan2(b[1] - a[1], b[0] - a[0]);
    // 远眼只露出窄弧。两眼瞳孔都用深色，不能跟着笔墨在暗色主题下反白。
    const sx = far ? 0.86 : 1,
      sy = far ? 0.63 : 1;
    spot(c, a, 6.4 * sx, 4.6 * sy, p.ink, alpha * 0.71, angle);
    spot(c, a, 5.6 * sx, 3.9 * sy, '#eae1ca', alpha * (far ? 0.65 : 0.95), angle);
    spot(c, eye(-0.3, 0.12), 4.6 * sx, 3.3 * sy, p.eye, alpha * (lead || side < 0 ? 1 : 0.65), angle);
    spot(c, eye(-1.9, 0.8 * sy), 1.3 * sy, 0.98 * sy, '#fffef6', alpha * (far ? 0.72 : 0.95));
    if (far) continue;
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
    c.globalAlpha = alpha * (lead ? 0.23 : 0.57);
    c.stroke();
    spot(c, root(15, side * 8), 1.6, 1.1, p.ink, alpha * 0.73, angle);
  }
}

// 浅色共用同一份水光。两种夜景各按自己的色板缓存，避免切景时串色。
const pools = new Map();
function pool(p) {
  if (pools.has(p)) return pools.get(p);
  const quiet = p !== themes[0];
  const paper = document.createElement('canvas');
  paper.width = 864;
  paper.height = 346;
  const c = paper.getContext('2d'),
    r = randomFor('sand');
  c.translate(432, 173);
  const glint = p === themes[0] ? '#ffffff' : p.reed;
  c.save();
  c.scale(1, 0.35);
  const wash = c.createRadialGradient(0, 0, 0, 0, 0, 414);
  wash.addColorStop(0, p.wash + '1e');
  wash.addColorStop(0.61, p.wash + '0e');
  wash.addColorStop(1, p.wash + '00');
  spot(c, [0, 0], 420, 420, wash, 1);
  c.restore();
  for (let i = 0; i < 146; i++) {
    const x = (r() - 0.5) * 554,
      y = (r() - 0.5) * 182;
    const a = r() * 0.036;
    spot(c, [x, y], r() * 108, 1 + r() * 9, i % 4 ? p.wash : glint, a, r() * 0.13 - 0.09);
  }
  for (let i = 0; i < (quiet ? 56 : 96); i++) {
    const a = r() * 6.28,
      span = 0.09 + r() * 0.87,
      radius = 119 + r() * 264;
    const arc = [];
    for (let j = 0; j <= 42; j++) {
      const t = a + (span * j) / 42;
      const offset = 2.4 * Math.sin(24 * t + i) + 1.7 * r();
      arc.push([radius * Math.cos(t) + offset, 0.32 * radius * Math.sin(t) + offset * 0.74]);
    }
    const light = i % 4 !== 0;
    const color = light ? glint : p.wash;
    stroke(
      c,
      arc,
      quiet ? rippleInk(c, color, arc[0], arc.at(-1)) : color,
      0.53 + r() * 1.45,
      (0.13 + 0.58 * r()) * (light ? 0.71 : 0.1) * (quiet ? 0.62 : 1),
    );
  }
  pools.set(p, paper);
  return paper;
}

function shallows(c, p, body, pose) {
  const [x, y] = body.at(0.49);
  const dark = p === themes[1];
  c.save();
  c.translate(x, y + 24);
  c.rotate(-0.095);
  c.globalAlpha = pose.alpha * (dark ? 0.56 : 0.85);
  c.drawImage(pool(p), -432, -173);
  // 胸鳍下的浅波向外展开，随前一次划水的余势消退。
  const layers = dark ? 2 : 3;
  for (let i = 0; i < layers; i++) {
    const t = (pose.beat * 0.14 + i / layers) % 1;
    const radius = 84 + 282 * t;
    const start = 0.18 + i * 0.36, end = 2.69 + i * 0.29;
    c.beginPath();
    c.ellipse(0, 0, radius, 0.34 * radius, 0, start, end);
    c.globalAlpha = pose.alpha * Math.sin(t * Math.PI) * (dark ? 0.066 : 0.11);
    c.lineWidth = 1.8 - t;
    c.strokeStyle = dark
      ? rippleInk(c, p.wash, [radius * Math.cos(start), 0], [radius * Math.cos(end), 0])
      : p.wash;
    c.stroke();
    c.translate(0, -2.5);
    c.globalAlpha *= 3.8;
    if (!dark) c.strokeStyle = '#fff';
    c.stroke();
    c.translate(0, 2.5);
  }
  c.restore();
}

function wake(c, p, pose) {
  const { beat, angle, alpha, pond } = pose;
  const nightPond = p === pondThemes[1];
  const quiet = nightPond || p === themes[1];
  for (let j = 0; j < 6; j++) {
    if (quiet && j % 3 === 2) continue;
    const phase = (beat * 0.13 + j * 0.172) % 1;
    const radius = 32 + phase * 108;
    const start = j % 2 === 0 ? 0.22 : 3.36;
    const x = Math.cos(angle) * radius * (pond ? 0.22 : 0.66);
    const y = Math.sin(angle) * radius * (pond ? 0.22 : 0.66);
    const rx = radius * (pond ? 2.06 : 1.65), ry = radius * 0.38;
    const end = start + 1.89;
    c.beginPath();
    c.ellipse(x, y, rx, ry, pond ? -0.034 : -0.14, start, end);
    const color = j % 3 ? p.wash : p.paper;
    c.strokeStyle = nightPond
      ? rippleInk(c, color, [x + rx * Math.cos(start), y], [x + rx * Math.cos(end), y])
      : color;
    c.lineWidth = 1.15 + j * 0.17;
    c.globalAlpha = alpha * Math.sin(phase * Math.PI) * (j % 3 ? (pond ? 0.29 : 0.165) : 0.78);
    if (quiet) c.globalAlpha *= 0.6;
    c.stroke();
    // 莲下的浅波在吻端断开，较宽的淡墨与窄亮边沿同一道弧扩散。
    if (pond && !nightPond && j % 3) {
      c.save();
      c.globalAlpha *= 0.36;
      c.lineWidth *= 3.7;
      c.stroke();
      c.restore();
    }
  }
}

export function paintBubble(c, dark, x, y, r, alpha) {
  const p = themes[+dark];
  c.save();
  spot(c, [x, y], r, r * 0.95, p.paper, alpha * 0.5);
  c.beginPath();
  c.arc(x, y, r, -2.95, -0.38);
  c.strokeStyle = p.ink;
  c.lineWidth = 1.38;
  c.globalAlpha = alpha * 0.48;
  c.stroke();
  spot(c, [x - r * 0.18, y + r * 0.5], r * 0.51, r * 0.18, p.wash, alpha * 0.41);
  spot(c, [x - r * 0.33, y - r * 0.42], r * 0.23, r * 0.18, p.paper, alpha * 0.96);
  c.restore();
}

export function paintFish(c, pose, dark) {
  const {
    seed,
    pattern,
    beat,
    effort,
    alpha,
    pond,
    tailImpulse = 0,
    paddle: strokeWeight = 1,
    lift = 0,
  } = pose;
  const lead = !pond && pattern === 'ink';
  const key = seed + '/' + pattern + '/' + lead;
  if (!models.has(key)) models.set(key, fishModel(seed, pattern, lead));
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
  if (!pond) shallows(c, p, body, pose);
  else {
    const [x, y] = at(0.43);
    c.globalAlpha = alpha * (dark ? 0.3 : 0.38);
    c.drawImage(pool(dark ? p : themes[0]), x - 410, y - 101, 820, 264);
  }
  wake(c, p, pose);
  const contours = [];
  // 尾鳍基部埋入尾柄最后一个截面以内。两叶的长短、推水相位不同。
  const sway = Math.sin(beat - 5.45) * effort;
  const style = pond ? 'pond' : pattern;
  for (const side of [1, -1]) {
    const length = (side === 1 ? 224 : 179) * (pose.tailScale ?? (lead ? 0.77 : 0.91));
    contours.push(
      fin(
        c,
        p,
        rays,
        frame(0.952, side * 0.35),
        side,
        length,
        pond ? 85 : lead ? 53 : 60,
        ((tailImpulse * 21 + sway * (lead ? 24 : pond ? 33 : 39) - (pond ? 17 : lead ? 21 : 27)) *
          length) /
          220,
        alpha * (pond ? 0.71 : 0.64),
        style,
        true,
      ),
    );
  }
  // 胸鳍、腹鳍各一对。腹面正中的臀鳍在这个视角被身体遮住。
  for (const side of [1, -1]) {
    const paddle = Math.sin(beat - 1.14 + side * 0.54) * strokeWeight + lift * 0.5;
    fin(
      c,
      p,
      rays,
      frame(0.252, side * 0.71),
      side,
      87 + paddle * 10,
      84 - paddle * 14,
      side * 6,
      alpha * (pond ? 0.69 : 0.51),
      style,
    );
    fin(c, p, rays, frame(0.564, side * 0.74), side, 82, 34 + side * sway * 6, side * 9, alpha * 0.36);
  }
  // 轮廓包住所有鳍根。留白透出水色，不能以 destination-out 擦掉相交的鱼。
  const skin = new Path2D();
  body.trace(skin, outline);
  contours.push(skin);
  if (pond) {
    const taper = c.createLinearGradient(...at(0.85), ...at(1));
    taper.addColorStop(0, p.belly);
    taper.addColorStop(1, p.belly + '00');
    c.fillStyle = taper;
  } else c.fillStyle = p.belly;
  c.globalAlpha = alpha * (pond ? 0.81 : lead ? 0.65 : 0.91);
  c.fill(skin);
  c.lineWidth = 1.06;
  c.strokeStyle = p.wash;
  c.globalAlpha = alpha * (pond ? 0.12 : 0.21);
  c.stroke(skin);
  c.save();
  c.clip(skin);
  if (pond) {
    // 头部积墨，向尾柄退晕。渐变两端都随中轴更新。
    const depth = c.createLinearGradient(...at(0), ...at(0.94));
    depth.addColorStop(0, p.ink + (dark ? '92' : 'ab'));
    depth.addColorStop(0.32, p.ink + (dark ? '41' : '55'));
    depth.addColorStop(1, p.ink + '03');
    c.fillStyle = depth;
    c.globalAlpha = alpha;
    c.fill(skin);
  }
  if (lead) {
    const depth = c.createLinearGradient(...at(0.38, 32), ...at(0.38, -37));
    depth.addColorStop(0, p.ink + '53');
    depth.addColorStop(0.52, p.ink + '20');
    depth.addColorStop(1, p.paper + '18');
    c.fillStyle = depth;
    c.globalAlpha = alpha;
    c.fill(skin);
  }
  for (const mark of marks) {
    c.beginPath();
    body.trace(c, mark.pts, small && mark.color !== 'red' ? 3 : 1);
    c.fillStyle = p[mark.color];
    c.globalAlpha =
      alpha *
      mark.alpha *
      (pond ? (mark.color === 'wash' ? 0.3 : 0.84) : mark.color === 'wash' ? (lead ? 0.64 : 0.42) : 1);
    c.fill();
  }
  for (const layer of model.flecks) {
    c.beginPath();
    for (let j = 0; j < layer.paths.length; j += small ? 2 : 1)
      body.trace(c, layer.paths[j], small ? 2 : 1);
    c.fillStyle = p[layer.color];
    c.globalAlpha = alpha * layer.alpha * (pond ? 0.47 : lead ? 0.94 : 0.68);
    c.fill();
  }
  if (lead || pond) {
    // 淡水色沿鱼腹托起一线留白，压低腹侧硬边。
    const belly = c.createLinearGradient(...at(0.4, 3), ...at(0.4, -39));
    belly.addColorStop(0, p.paper + '00');
    belly.addColorStop(1, p.paper + (pond ? 'b4' : '6b'));
    c.fillStyle = belly;
    c.globalAlpha = alpha;
    c.fillRect(-500, -500, 1000, 1000);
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
  dorsal(c, p, body, beat, alpha, lead);
  const glint = [];
  for (let j = 0; j < 42; j++) {
    const t = 0.29 + j * 0.013;
    glint.push(at(t, model.radii[Math.round(t * samples)] * 0.58 + Math.sin(j * 0.64) * 1.4));
  }
  stroke(c, glint, p.paper, 1.7, alpha * (pond ? 0.14 : 0.24));
  face(c, p, body, alpha * (pond ? 0.96 : 1), lead);
  c.restore();
  return contours;
}
