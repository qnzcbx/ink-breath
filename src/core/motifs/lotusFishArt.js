import { cubic, mix, randomFor, TAU } from './plumModel.js';
import { surface, contour, line, dot, stem, mist } from './lotusRainArt.js';

const themes = [
  {
    paper: '#faf7f1',
    ink: '#242e2d',
    leaf: '#73785e',
    vein: '#3a4135',
    light: '#fffdf5',
    water: '#767166',
    blush: '#d77a90',
    tip: '#83213b',
    silk: '#fff8f2',
  },
  {
    paper: '#171e20',
    ink: '#b5c9c2',
    leaf: '#78958a',
    vein: '#dae5d7',
    light: '#e2e5d9',
    water: '#98bcb9',
    blush: '#c77491',
    tip: '#9d3f63',
    silk: '#ead2c8',
  },
];
const cache = new Map();

// 面、背共享同一道折线，从左端低垂的叶尖，经叶心到右侧翻出的薄边。
const lip = [
  [933, 830],
  [966, 817],
  [993, 800],
  [1017, 769],
  [1055, 752],
  [1090, 752],
  [1139, 773],
  [1172, 775],
  [1197, 760],
  [1226, 723],
  [1260, 697],
  [1297, 694],
  [1332, 705],
  [1359, 703],
  [1386, 682],
  [1402, 633],
  [1425, 611],
  [1450, 610],
  [1481, 629],
];
const upper = [
  [1456, 605],
  [1418, 574],
  [1375, 582],
  [1345, 592],
  [1305, 593],
  [1272, 588],
  [1242, 599],
  [1202, 631],
  [1167, 638],
  [1126, 630],
  [1092, 643],
  [1067, 665],
  [1032, 677],
  [1004, 704],
  [992, 743],
  [967, 770],
  [954, 781],
  [948, 813],
];
const lower = [
  [1455, 630],
  [1420, 652],
  [1384, 687],
  [1357, 709],
  [1326, 735],
  [1295, 768],
  [1245, 794],
  [1196, 805],
  [1141, 801],
  [1095, 800],
  [1044, 803],
  [1001, 821],
  [969, 822],
];
const hub = [1244, 793];

function fill(c, path, color, alpha) {
  c.fillStyle = color;
  c.globalAlpha = alpha;
  c.fill(path);
}

function wash(c, p, x, y, rx, ry, alpha, color = p.ink, angle = 0) {
  c.save();
  c.translate(x, y);
  c.rotate(angle);
  c.scale(rx, ry);
  const g = c.createRadialGradient(0, 0, 0, 0, 0, 1);
  g.addColorStop(0, color);
  g.addColorStop(0.61, color + '70');
  g.addColorStop(1, color + '00');
  dot(c, 0, 0, 1, 1, g, alpha);
  c.restore();
}

// 从叶脐向波状叶缘分水，每扇单独铺染。叶背的筋脉朝下收束。
function veins(c, p, r, center, ends, strength) {
  for (const [i, end] of ends.entries()) {
    const mid = mix(center, end, 0.6);
    mid[0] += r() * 34 - 17;
    mid[1] += r() * 24 - 13;
    const curve = (t) => cubic(center, mix(center, mid, 0.42), mid, end, t);
    const pts = Array.from({ length: 39 }, (_, j) => curve(j / 38));
    const len = Math.hypot(center[0] - end[0], center[1] - end[1]);
    wash(
      c,
      p,
      ...mid,
      len * 0.6,
      len * 0.125,
      r() * 0.19 * strength,
      i % 3 ? p.ink : p.light,
      Math.atan2(end[1] - center[1], end[0] - center[0]),
    );
    line(c, pts, 1.04, p.vein, 0.18 * strength);
    line(c, pts.slice(0, 12), 1.5, p.vein, 0.18 * strength);
    line(
      c,
      pts.map(([x, y]) => [x + 1.4, y + 0.9]),
      0.78,
      p.light,
      0.21 * strength,
    );
    for (let j = 12; j < 33; j += 5) {
      const side = ends[(i + (j % 2 ? 1 : -1) + ends.length) % ends.length];
      const fork = mix(pts[j + 4], side, 0.21);
      line(c, [pts[j], mix(fork, pts[j + 2], 0.4), fork], 0.58, p.vein, 0.17 * strength);
    }
  }
}

function leaf(c, p, r, rim, center, ends, alpha, back = false) {
  const path = contour(rim);
  const xs = rim.map((a) => a[0]),
    ys = rim.map((a) => a[1]);
  const left = Math.min(...xs),
    top = Math.min(...ys),
    w = Math.max(...xs) - left,
    h = Math.max(...ys) - top;
  c.save();
  c.clip(path);
  fill(c, path, p.paper, alpha);
  const base = c.createLinearGradient(left, top, left + w * 0.16, top + h);
  base.addColorStop(0, p.ink + '57');
  base.addColorStop(0.39, p.ink + '37');
  base.addColorStop(1, p.leaf + '18');
  fill(c, path, base, alpha);
  if (back) {
    wash(c, p, 1070, 768, 120, 56, 0.42);
    wash(c, p, 1265, 727, 82, 150, 0.41, p.leaf, 0.85);
    wash(c, p, 1230, 738, 35, 130, 0.32, p.ink, 0.65);
    wash(c, p, 1342, 713, 60, 65, 0.51, p.light);
    wash(c, p, 1419, 634, 43, 85, 0.42, p.leaf, 0.59);
  } else {
    wash(c, p, left + 0.42 * w, top + 0.52 * h, 0.47 * w, 0.43 * h, 0.53 * alpha);
    wash(c, p, left + 0.58 * w, top + 0.36 * h, 0.17 * w, 0.61 * h, 0.21 * alpha, p.ink, 0.45);
    wash(c, p, left + 0.88 * w, top + 0.23 * h, 0.24 * w, 0.35 * h, 0.64 * alpha, p.light);
    wash(c, p, left + 0.23 * w, top + 0.72 * h, 0.14 * w, 0.34 * h, 0.44 * alpha, p.light, 0.6);
  }
  for (let i = 0; i < 380; i++) {
    const x = left + w * r(),
      y = top + h * r(),
      a = Math.atan2(y - center[1], x - center[0]);
    dot(c, x, y, 8 + r() * 65, 1 + r() * 12, i % 3 ? p.ink : p.light, r() * 0.035 * alpha, a);
    line(
      c,
      [
        [x, y],
        [x + Math.cos(a) * 53, y + Math.sin(a) * 53],
      ],
      r() + 0.4,
      p.light,
      r() * 0.09 * alpha,
    );
  }
  veins(c, p, r, center, ends, alpha);
  c.restore();
  c.globalAlpha = 0.2 * alpha;
  c.strokeStyle = p.vein;
  c.lineWidth = 0.8;
  c.stroke(path);
}

// 在一次性底稿上留细小纸纤维，游动和叶片偏转不重新采样。
function grain(c, r) {
  const { width: w, height: h } = c.canvas,
    image = c.getImageData(0, 0, w, h);
  const data = image.data;
  for (let i = 0; i < data.length; i += 4) {
    if (!data[i + 3]) continue;
    const tint = 12 * (r() - 0.5);
    for (let j = 0; j < 3; j++) data[i + j] += tint;
  }
  c.putImageData(image, 0, 0);
}

function curled(c, p, r) {
  leaf(
    c,
    p,
    r,
    [...lip, ...upper],
    [1231, 748],
    upper.filter((_, i) => i % 2 === 0),
    0.96,
  );
  leaf(c, p, r, [...lip, ...lower], hub, lip.slice(2, -2), 0.96, true);
  // 以纸白勾出卷口，厚薄随折面起伏。
  for (let i = 1; i < lip.length; i++) {
    const a = lip[i - 1],
      b = lip[i],
      prev = lip[i - 2] || a,
      next = lip[i + 1] || b;
    const pts = Array.from({ length: 18 }, (_, k) =>
      cubic(
        a,
        a.map((v, j) => v + (b[j] - prev[j]) * 0.14),
        b.map((v, j) => v - (next[j] - a[j]) * 0.14),
        b,
        k / 17,
      ),
    );
    line(c, pts, 1.1 + 1.65 * Math.sin(i * 0.47) ** 2, p.light, 0.77);
  }
  wash(c, p, 1117, 739, 12, 3, 0.55);
  dot(c, 1116, 736, 6.3, 3.9, p.light, 0.78, -0.18);
  dot(c, 1116, 735, 5.4, 2.4, p.ink, 0.38, -0.18);
  dot(c, 1114, 734, 1.88, 1.2, '#ffffff', 0.98);
  dot(c, 1129, 736, 1.7, 1, p.light, 0.99);
  grain(c, r);
}

function pad(c, p, r, x, y, rx, ry, tilt) {
  c.save();
  c.translate(x, y);
  c.rotate(tilt);
  const rim = Array.from({ length: 36 }, (_, i) => {
    const a = (i / 36) * TAU,
      k = 0.94 + r() * 0.069;
    return [rx * Math.cos(a) * k, ry * Math.sin(a) * k];
  });
  const path = contour(rim);
  fill(c, path, p.paper, 0.83);
  fill(c, path, p.leaf, 0.18);
  c.clip(path);
  wash(c, p, -rx * 0.24, ry * 0.37, rx, ry, 0.39);
  veins(
    c,
    p,
    r,
    [0, ry * 0.22],
    rim.filter((_, i) => i % 3 === 0),
    0.59,
  );
  dot(c, 0, ry * 0.2, 2.3, 1.6, p.light, 0.96);
  c.restore();
}

function bud(c, p, r, x, y, s) {
  c.save();
  c.translate(x, y);
  c.scale(s, s);
  // 内瓣浓、外瓣轻，朱色集中在瓣尖。
  for (const [tx, ty, l, b, shade] of [
    [-10, -111, -38, 25, 1],
    [0, -103, -10, 42, 0.8],
    [-14, -109, -42, 3, 0.91],
    [-16, -93, -50, -3, 0.62],
    [10, -84, 1, 46, 0.56],
    [-8, -80, -31, 32, 0.37],
  ]) {
    const edge = (q, t) => cubic([0, 0], [q, -15], [q * 0.84 + tx * 0.31, ty * 0.69], [tx, ty], t);
    const rim = Array.from({ length: 48 }, (_, j) =>
      j <= 24 ? edge(l, j / 24) : edge(b, (48 - j) / 24),
    );
    const path = contour(rim);
    const g = c.createLinearGradient(tx, ty, 0, 0);
    g.addColorStop(0, p.tip);
    g.addColorStop(0.23, p.blush);
    g.addColorStop(0.87, p.silk);
    fill(c, path, p.silk, 0.82);
    fill(c, path, g, shade);
    c.strokeStyle = p.tip;
    c.lineWidth = 0.76;
    c.globalAlpha = 0.34;
    c.stroke(path);
    for (let j = 0; j < 18; j++) {
      const q = l + (b - l) * r(),
        start = r() * 0.51;
      const dots = Array.from({ length: 23 }, (_, k) => edge(q, start + ((1 - start) * k) / 22));
      line(c, dots, 0.4 + r() * 0.66, j % 3 ? p.tip : p.light, 0.035 + r() * 0.096);
    }
  }
  for (const sign of [-1, 1])
    fill(
      c,
      contour([
        [0, 6],
        [sign * 10, -5],
        [sign * 4, -3],
        [0, -6],
      ]),
      p.ink,
      0.68,
    );
  c.restore();
}

function background(c, p, r) {
  for (const [x, y, len, depth] of [
    [480, 727, 367, 0.095],
    [800, 578, 377, 0.075],
    [1056, 839, 684, 0.124],
    [1378, 882, 481, 0.16],
    [1479, 732, 412, 0.09],
  ]) {
    mist(
      c,
      p,
      r,
      [
        [x - len, y - 13],
        [x - 40, y + 24],
        [x + 67, y - 17],
        [x + len * 0.5, y + 9],
      ],
      39,
      depth,
    );
  }
  const distant = [
    [1342, 735],
    [1450, 689],
    [1521, 655],
    [1566, 625],
    [1624, 644],
    [1690, 675],
    [1758, 756],
    [1567, 728],
  ];
  leaf(c, p, r, distant, [1581, 746], distant.slice(1, 6), 0.13);
  wash(c, p, 1591, 731, 216, 46, 0.8, p.paper);
  for (const [x, y, reach] of [
    [1276, 869, 86],
    [1366, 837, 58],
    [1472, 865, 67],
    [1152, 821, 68],
  ]) {
    for (let i = 0; i < 45; i++) {
      const v = r() * reach;
      dot(
        c,
        x + r() * 13 - 6 + Math.sin(v * 0.24) * 4,
        y + v,
        2 + r() * 11,
        r() * 2.7,
        p.ink,
        (1 - v / reach) * r() * 0.17,
      );
    }
    for (let j = 1; j <= 4; j++) {
      c.beginPath();
      c.ellipse(x, y, 13 * j, 2.6 * j, 0, j * 0.91, j * 0.91 + 4.4);
      c.lineWidth = r() * 1.72 + 0.49;
      c.strokeStyle = p.water;
      c.globalAlpha = 0.12;
      c.stroke();
    }
  }
  stem(
    c,
    p,
    r,
    [
      [1186, 563],
      [1155, 608],
      [1189, 692],
      [1165, 849],
    ],
    2,
    0.73,
  );
  pad(c, p, r, 1186, 556, 60, 27, 0.04);
  stem(
    c,
    p,
    r,
    [
      [1244, 789],
      [1260, 813],
      [1280, 871],
      [1284, 899],
    ],
    7,
    1,
  );
  stem(
    c,
    p,
    r,
    [
      [1493, 584],
      [1515, 684],
      [1470, 857],
      [1464, 935],
    ],
    3.6,
    0.95,
  );
  bud(c, p, r, 1493, 586, 1);
  stem(
    c,
    p,
    r,
    [
      [1369, 796],
      [1365, 821],
      [1365, 862],
      [1368, 870],
    ],
    1.9,
    0.9,
  );
  bud(c, p, r, 1369, 796, 0.42);
  pad(c, p, r, 1445, 821, 69, 18, 0.11);
  pad(c, p, r, 1383, 847, 66, 15, -0.05);
}

function foreground(c, p, r) {
  const edge = [
    [485, 961],
    [573, 912],
    [660, 868],
    [713, 870],
    [775, 832],
    [822, 824],
    [875, 838],
    [913, 832],
    [943, 845],
    [1029, 835],
    [1084, 868],
    [1186, 892],
    [1304, 962],
    [888, 1041],
  ];
  leaf(c, p, r, edge, [817, 974], edge.slice(1, -2), 0.56);
  wash(c, p, 1060, 913, 218, 49, 0.46, p.paper);
  wash(c, p, 660, 933, 175, 97, 0.48, p.paper);
  grain(c, r);
  // 留出手机底栏时让近叶在水气里消失，避免露出缓存画布的直边。
  const fade = c.createLinearGradient(0, 879, 0, 954);
  fade.addColorStop(0, '#000');
  fade.addColorStop(1, 'transparent');
  c.globalCompositeOperation = 'destination-in';
  c.globalAlpha = 1;
  c.fillStyle = fade;
  c.fillRect(440, 811, 890, 146);
}

export function lotusFishArt(dark) {
  if (cache.has(dark)) return cache.get(dark);
  const layer = (paint, left, top, w, h, scale) => {
    const c = surface(w, h, scale);
    c.translate(-left, -top);
    c.lineJoin = c.lineCap = 'round';
    paint(c, themes[+dark], randomFor('pond:' + left));
    return { canvas: c.canvas, left, top, w, h };
  };
  const art = {
    back: layer(background, 0, 455, 1760, 490, 1.25),
    leaf: layer(curled, 912, 555, 590, 297, 1.65),
    front: layer(foreground, 440, 811, 890, 146, 1.25),
  };
  cache.set(dark, art);
  return art;
}
