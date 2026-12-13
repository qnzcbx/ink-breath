import { cubic, mix, randomFor, noise, TAU } from './plumModel.js';
import { surface, contour, line, dot, stem, mist } from './lotusRainArt.js';
import { rippleInk } from './waterInk';
import { landscape } from './pondLandscape.js';
export { drawPondWater } from './pondLandscape.js';

const themes = [
  {
    paper: '#faf7f1',
    ink: '#374536',
    leaf: '#777f60',
    rim: '#c48752',
    vein: '#3a4135',
    light: '#fffdf5',
    water: '#767166',
    glint: '#fffdf5',
    blush: '#d77a90',
    tip: '#83213b',
    silk: '#fff8f2',
  },
  {
    night: true,
    paper: '#191d1f',
    ink: '#929b99',
    leaf: '#626e6e',
    rim: '#a5aaa3',
    vein: '#a8afab',
    light: '#d2d4cd',
    water: '#828b8e',
    glint: '#697375',
    blush: '#bd8492',
    tip: '#955669',
    silk: '#d8c7c1',
  },
];
const cache = new Map();

// 以叶柄为支点对齐画稿。外沿、向上翻的叶面和下方露出的叶背分别收笔。
const hub = [1244, 793];
const lip = [
  [923, 801],
  [934, 781],
  [948, 767],
  [963, 769],
  [976, 782],
  [991, 810],
  [1012, 834],
  [1033, 842],
  [1050, 839],
  [1070, 813],
  [1088, 804],
  [1110, 807],
  [1137, 822],
  [1162, 825],
  [1181, 814],
  [1204, 769],
  [1220, 760],
  [1239, 753],
  [1253, 738],
  [1274, 695],
  [1301, 682],
  [1326, 684],
  [1355, 690],
  [1377, 685],
  [1398, 662],
  [1411, 621],
  [1426, 610],
  [1441, 609],
  [1466, 613],
];
const upper = [
  [1465, 599],
  [1454, 579],
  [1436, 560],
  [1433, 554],
  [1427, 555],
  [1402, 534],
  [1375, 524],
  [1330, 519],
  [1304, 525],
  [1280, 539],
  [1259, 553],
  [1226, 551],
  [1199, 556],
  [1164, 570],
  [1141, 578],
  [1109, 570],
  [1090, 574],
  [1085, 581],
  [1080, 576],
  [1060, 583],
  [1036, 602],
  [1017, 628],
  [1006, 651],
  [990, 668],
  [965, 675],
  [958, 674],
  [943, 687],
  [935, 710],
  [930, 746],
  [922, 751],
  [918, 775],
];
// 叶背的边线只在左尖、左下与右上露出，藏在波状外沿之后。
const lower = [
  [1421, 639],
  [1374, 677],
  [1332, 691],
  [1299, 737],
  [1262, 780],
  hub,
  [1210, 804],
  [1141, 804],
  [1100, 810],
  [1065, 824],
  [1046, 835],
  [988, 791],
  [972, 789],
  [944, 794],
];
const ribs = [
  [1430, 555],
  [1404, 534],
  [1372, 523],
  [1327, 519],
  [1280, 537],
  [1230, 551],
  [1199, 555],
  [1137, 578],
  [1090, 574],
  [1059, 583],
  [1026, 615],
  [990, 665],
  [956, 677],
  [933, 712],
  [927, 751],
  [948, 767],
  [989, 804],
  [1030, 842],
  [1088, 805],
  [1163, 826],
  [1203, 771],
  [1253, 738],
  [1376, 684],
  [1424, 611],
];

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
    if (ends === ribs) {
      mid[1] += 14 * Math.cos(i * 1.45);
      mid[0] += 22 * Math.sin(i * 1.72);
    }
    const curve = (t) => cubic(center, mix(center, mid, 0.42), mid, end, t);
    const pts = Array.from({ length: 39 }, (_, j) => {
      const [x, y] = curve(j / 38);
      const taper = Math.sin((j * Math.PI) / 38);
      return [
        x + taper * (noise(j * 0.29, i, 11) - 0.5) * 3,
        y + taper * (noise(j * 0.4, i, 3) - 0.5) * 2.4,
      ];
    });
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
    const weight = strength * (i % 3 === 1 ? 0.43 : 1) * (0.8 + 0.42 * r());
    if (p.night) {
      // 月光只照到部分隆起的主脉。细脉用单笔收在叶中，不再平行勾白。
      const main = ends === ribs && i % 3 !== 1;
      line(c, pts.slice(1, main ? 37 : 29), 0.98, p.vein, weight * (main ? 0.31 : 0.18));
      if (main || center === hub) {
        // 叶脐积墨，叶筋一侧受光，到叶缘分叉处逐渐散掉。
        line(c, pts.slice(0, 24).map(([x, y]) => [x - 1, y + 0.6]), 1.2, p.paper, weight * 0.17);
        line(c, pts.slice(0, 14), 1.3, p.light, weight * 0.16);
      }
      if (main) {
        for (const j of [14, 25]) {
          const side = ends[(i + (j % 2 ? 1 : -1) + ends.length) % ends.length];
          const fork = mix(pts[j + 4], side, 0.3);
          const branch = [pts[j], mix(fork, pts[j + 2], 0.4), fork, mix(fork, side, 0.15)];
          line(c, branch, 0.83, p.vein, weight * 0.17);
        }
      }
      continue;
    }
    line(c, pts, 0.86, p.vein, 0.17 * weight);
    line(c, pts.slice(0, 12), 1.5, p.vein, 0.2 * weight);
    line(
      c,
      pts.map(([x, y]) => [x + 1.4, y + 0.9]),
      0.78,
      p.light,
      0.37 * weight,
    );
    for (let j = 12; j < 33; j += 5) {
      const side = ends[(i + (j % 2 ? 1 : -1) + ends.length) % ends.length];
      const fork = mix(pts[j + 4], side, ends === ribs ? 0.37 : 0.21);
      const arm = [pts[j], mix(fork, pts[j + 2], 0.4), fork];
      if (ends === ribs) {
        const twig = mix(fork, side, 0.11);
        twig[1] += 8 * Math.sin(i + j);
        arm.push(twig);
        line(c, arm, 0.94, p.light, 0.12 * weight);
        if ((i + j) % 3 === 0) dot(c, ...twig, 1.35, 0.78, p.light, 0.31 * weight);
      }
      line(c, arm, 0.58, p.vein, 0.16 * weight);
      line(
        c,
        arm.map(([x, y]) => [x, y + 1]),
        0.84,
        p.light,
        0.29 * weight,
      );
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
  base.addColorStop(0, p.leaf + (back ? '23' : '75'));
  base.addColorStop(0.39, p.leaf + (back ? '11' : '4a'));
  base.addColorStop(1, p.leaf + (back ? '25' : '32'));
  fill(c, path, base, alpha);
  if (back) {
    wash(c, p, 1340, 734, 153, 119, p.night ? 0.36 : 0.75, p.light);
    wash(c, p, 1265, 727, 82, 150, 0.21, p.leaf, 0.85);
    wash(c, p, 1230, 738, 35, 130, 0.15, p.ink, 0.65);
    wash(c, p, ...hub, 66, 43, 0.22, p.leaf);
    wash(c, p, 1342, 713, 60, 65, p.night ? 0.24 : 0.51, p.light);
    wash(c, p, 1419, 634, 43, 85, 0.48, p.paper, 0.59);
  } else {
    wash(c, p, left + 0.42 * w, top + 0.52 * h, 0.47 * w, 0.43 * h, 0.53 * alpha);
    wash(c, p, left + 0.58 * w, top + 0.36 * h, 0.17 * w, 0.61 * h, 0.21 * alpha, p.ink, 0.45);
    wash(c, p, left + 0.88 * w, top + 0.23 * h, 0.24 * w, 0.35 * h, (p.night ? 0.44 : 0.64) * alpha, p.light);
    wash(c, p, left + 0.23 * w, top + 0.72 * h, 0.14 * w, 0.34 * h, (p.night ? 0.31 : 0.44) * alpha, p.light, 0.6);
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
  veins(c, p, r, center, ends, alpha * (back ? 0.82 : ends === ribs ? 1.45 : 1.22));
  c.restore();
  c.globalAlpha = (p.night ? 0.07 : 0.2) * alpha;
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

// 沿用卷叶控制点，在外缘细分起伏。正反两面共用卷口，避免在折线处露白缝。
function weathered(points, seed) {
  const arc = [];
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1],
      b = points[i],
      prev = points[i - 2] || a,
      next = points[i + 1] || b;
    const n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 3);
    for (let j = 0; j < n; j++) {
      const t = j / n,
        k = arc.length;
      const q = cubic(
        a,
        a.map((x, l) => x + 0.14 * (b[l] - prev[l])),
        b.map((x, l) => x - 0.14 * (next[l] - a[l])),
        b,
        t,
      );
      const wear = (noise(k * 0.15, 2, seed) - 0.5) * 4 + (noise(k * 0.79, 1, seed) - 0.5) * 2;
      const nick = (k + seed) % 61 === 0 ? 3.8 : 0;
      arc.push([q[0] + (wear + nick) * 0.63, q[1] + wear + nick]);
    }
  }
  return arc.slice(1);
}

function dew(c, p, x, y, size) {
  c.save();
  c.translate(x, y);
  c.rotate(-0.23);
  c.scale(size, size);
  wash(c, p, 1, 3, 11, 3, 0.64);
  const g = c.createRadialGradient(-2, -2, 0, 0, 0, 6);
  g.addColorStop(0, p.paper + '9e');
  g.addColorStop(0.55, p.ink + '59');
  g.addColorStop(0.87, p.light + 'b9');
  g.addColorStop(1, p.light);
  dot(c, 0, 0, 6.8, 4.5, g, p.night ? 0.57 : 0.93);
  dot(c, -2.4, -1.9, 1.88, 1.14, p.night ? p.light : '#fffef9', p.night ? 0.68 : 0.98);
  dot(c, 3, 2.1, 1.4, 0.7, p.light, p.night ? 0.33 : 0.88);
  c.restore();
}

// 卷叶受光沿左侧浅折到右上翻边断续铺开，中央凹面以湿墨压深。
// 使用独立的随机序列，只在生成暗色主叶缓存时画一次。
function moonlitFace(c, p) {
  wash(c, p, 1186, 697, 152, 89, 0.52, p.paper, 0.38);
  wash(c, p, 1093, 607, 68, 157, 0.34, p.paper, -0.71);
  wash(c, p, 1227, 543, 115, 85, 0.34, p.light, -0.23);
  wash(c, p, 1375, 625, 145, 37, 0.32, p.light, -0.67);
  wash(c, p, 1009, 740, 133, 28, 0.31, p.light, -0.13);
  const r = randomFor('moonlit-face');
  for (let i = 0; i < 680; i++) {
    const x = 916 + r() * 555, y = 515 + r() * 328;
    const slope = Math.atan2(y - 743, x - 1215);
    const tone = noise(x * 0.047, y * 0.056, 42);
    dot(c, x, y, 2 + r() ** 2 * 32, 0.5 + r() * 5, tone < 0.5 ? p.paper : p.light,
      Math.abs(tone - 0.5) * 0.21, slope + (r() - 0.5) * 0.6);
  }
}

function curled(c, p, r) {
  const top = weathered([lip.at(-1), ...upper, lip[0]], 23);
  const face = [...lip, ...top];
  // 先铺背面，筋脉收在叶柄；叶面盖住背面中段，避免折痕贯穿整片叶。
  leaf(
    c,
    p,
    r,
    [lip[0], [975, 718], [1120, 684], [1288, 623], [1402, 591], lip.at(-1), ...lower],
    hub,
    [
      [1022, 790],
      [1140, 785],
      [1181, 766],
      [1211, 747],
      [1235, 735],
      [1261, 694],
      [1298, 669],
      [1329, 672],
      [1354, 671],
    ],
    1,
    true,
  );
  leaf(c, p, r, face, [1215, 743], ribs, 1);
  c.save();
  c.clip(contour(face));
  wash(c, p, 1100, 641, 158, 83, 0.26, p.ink, 0.69);
  wash(c, p, 1168, 572, 87, 94, 0.56, p.paper, -0.26);
  wash(c, p, 1008, 799, 115, 54, 0.42, p.ink, -0.2);
  wash(c, p, 1254, 684, 120, 57, 0.18, p.ink, -0.68);
  if (p.night) moonlitFace(c, p);
  // 叶面低处有一道向右上挑起的亮折，过叶心后变窄，再在右端翻出。
  const ridge = [
    [927, 779],
    [986, 760],
    [1046, 751],
    [1110, 765],
    [1145, 771],
    [1186, 758],
    [1215, 739],
    [1261, 700],
    [1298, 680],
    [1364, 645],
    [1415, 612],
    [1455, 601],
    [1491, 631],
    [1444, 713],
    [1125, 897],
    [982, 854],
  ];
  c.save();
  const edge = contour(ridge);
  c.strokeStyle = p.light;
  c.lineWidth = 13;
  c.globalAlpha = 0.09;
  c.stroke(edge);
  c.clip(edge);
  const light = c.createLinearGradient(1020, 823, 1420, 630);
  for (const [t, a] of [
    [0, '00'],
    [0.2, '42'],
    [0.45, 'ce'],
    [0.74, '92'],
    [1, '27'],
  ])
    light.addColorStop(t, (p.night ? p.ink : p.paper) + a);
  fill(c, edge, light, p.night ? 0.75 : 1);
  if (p.night) {
    // 折面比叶腹浅，翻起的几处折角压入暗墨，让叶背从卷口下露出来。
    wash(c, p, 1149, 785, 108, 36, 0.27, p.light, -0.39);
    wash(c, p, 1091, 807, 48, 31, 0.45, p.paper, -0.33);
    wash(c, p, 1296, 690, 73, 19, 0.34, p.paper, -0.22);
    wash(c, p, 1392, 648, 82, 32, 0.24, p.light, -0.48);
  }
  wash(c, p, 1040, 759, 111, 14, p.night ? 0.23 : 0.53, p.light, -0.13);
  wash(c, p, 1355, 674, 88, 24, p.night ? 0.21 : 0.39, p.light, -0.36);
  for (const end of [
    [1044, 844],
    [1070, 813],
    [1130, 824],
    [1162, 825],
    [1190, 803],
    [1204, 768],
    [1239, 753],
    [1355, 690],
    [1380, 677],
    [1401, 654],
  ]) {
    const root = end[0] > 1300 ? [1280, 689] : [1215, 739];
    const mid = mix(root, end, 0.65);
    mid[1] -= 13;
    const pts = Array.from({ length: 25 }, (_, j) =>
      cubic(root, mid, [mid[0], end[1] - 24], end, j / 24),
    );
    if (p.night) {
      line(c, pts.slice(2, 24), 1, p.paper, 0.27);
      continue;
    }
    line(c, pts, 1, p.vein, 0.14);
    line(
      c,
      pts.map(([x, y]) => [x + 1.6, y]),
      1.15,
      p.light,
      0.44,
    );
  }
  c.restore();
  wash(c, p, 1052, 751, 135, 28, p.night ? 0.24 : 0.42, p.light, 0.01);
  wash(c, p, 1144, 771, 62, 15, p.night ? 0.26 : 0.49, p.light, -0.18);
  wash(c, p, 1380, 634, 86, 29, p.night ? 0.24 : 0.48, p.light, -0.38);
  c.restore();
  for (let k = 0; k < top.length; k += 5) {
    const [x, y] = top[k];
    const length = (p.night ? 1 : 4) + Math.floor(6 * r());
    const width = 0.5 + r() * 0.9, tone = 0.11 + r() * 0.54;
    line(c, top.slice(k, k + length), width, p.rim, p.night ? tone * 0.42 : tone);
    dot(c, x, y, 1 + r() * 1.9, r(), p.vein, r() * 0.22);
  }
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
    const roll = Math.sin(i * 0.47) ** 2;
    if (p.night) {
      const end = 6 + Math.floor(12 * r());
      if (roll > 0.16) line(c, pts.slice(1, end), 0.8 + roll, p.light, 0.13 + roll * 0.23);
    } else {
      line(c, pts, 1.1 + 1.65 * roll, p.light, 0.77);
      line(c, pts.slice(0, 17), 1.38, p.rim, 0.38 + r() * 0.37);
    }
  }
  for (const bead of [
    [1066, 737, 1.14],
    [1077, 735, 0.26],
    [1103, 747, 0.74],
    [1118, 757, 0.38],
    [1127, 763, 0.81],
    [1147, 726, 0.39],
  ])
    dew(c, p, ...bead);
  grain(c, r);
}

function pad(c, p, r, x, y, rx, ry, tilt, strength = 1) {
  c.save();
  c.translate(x, y);
  c.rotate(tilt);
  const rim = Array.from({ length: 36 }, (_, i) => {
    const a = (i / 36) * TAU,
      k = 0.94 + r() * 0.069;
    return [rx * Math.cos(a) * k, ry * Math.sin(a) * k];
  });
  const path = contour(rim);
  if (p.night) strength *= 0.78;
  fill(c, path, p.paper, 0.83 * strength);
  fill(c, path, p.leaf, 0.18 * strength);
  c.clip(path);
  wash(c, p, -rx * 0.24, ry * 0.37, rx, ry, 0.39 * strength, p.leaf);
  veins(
    c,
    p,
    r,
    [0, ry * 0.22],
    rim.filter((_, i) => i % 3 === 0),
    0.59 * strength,
  );
  dot(c, 0, ry * 0.2, 2.3, 1.6, p.light, p.night ? 0.42 : 0.96);
  c.restore();
}

function bud(c, p, r, x, y, s) {
  c.save();
  c.translate(x, y);
  c.scale(s, s);
  // 内瓣浓、外瓣轻，朱色集中在瓣尖。
  for (const [tx, ty, l, b, shade, open] of [
    [-7, -116, -38, 30, 1],
    [4, -107, -14, 43, 0.88],
    [-14, -102, -43, 6, 0.93],
    [12, -93, -2, 47, 0.58],
    [-15, -87, -45, 11, 0.65],
    [-3, -78, -27, 34, 0.5],
    [-56, -62, -57, -11, 0.52, true],
    [-22, -49, -34, 9, 0.37],
    [4, -47, -18, 23, 0.31],
  ]) {
    if (open && s < 0.6) continue;
    const edge = (q, t) => cubic([0, 0], [q, -15], [q * 0.84 + tx * 0.31, ty * 0.69], [tx, ty], t);
    const rim = Array.from({ length: 48 }, (_, j) =>
      j <= 24 ? edge(l, j / 24) : edge(b, (48 - j) / 24),
    );
    const path = contour(rim);
    const g = c.createLinearGradient(tx, ty, 0, 0);
    g.addColorStop(0, p.tip);
    g.addColorStop(0.18, p.blush);
    g.addColorStop(0.61, p.silk);
    g.addColorStop(1, p.leaf + '88');
    fill(c, path, p.silk, 0.82);
    fill(c, path, g, shade);
    c.strokeStyle = p.tip;
    c.lineWidth = 0.76;
    c.globalAlpha = 0.27;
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
  // 斜光落在近处的几道水脊上，中间照旧留出鱼的游线。
  for (const [x, y, length, depth] of [
    [374, 753, 310, 68],
    [627, 832, 405, 47],
    [1150, 859, 445, 63],
    [1410, 898, 215, 31],
  ]) {
    for (let i = 0; i < 135; i++) {
      const u = (r() - 0.5) * 2,
        a = x + u * length,
        b = y + (r() - 0.5) * depth * (1 - u * u);
      const size = 4 + r() ** 2 * 85;
      dot(
        c,
        a,
        b,
        size,
        r() * 1.9,
        i % 3 ? p.water : p.glint,
        r() * (p.night ? (i % 3 ? 0.028 : 0.088) : (i % 3 ? 0.065 : 0.36)),
        r() * 0.048 - 0.024,
      );
    }
  }
  for (const [x, y] of [
    [1286, 887],
    [1464, 850],
    [1165, 847],
    [1366, 859],
    [235, 817],
    [863, 809],
  ]) {
    for (let j = 0; j < 8; j++) {
      const start = r() * TAU,
        radius = 15 + j * (6 + r() * 8);
      const pts = Array.from({ length: 48 }, (_, i) => {
        const a = start + i * 0.067;
        return [
          x + radius * Math.cos(a),
          y + 0.158 * radius * Math.sin(a) + 0.7 * noise(i * 0.18, j, 3),
        ];
      });
      const width = 0.55 + r() * 1.8, tone = 0.052 + r() * 0.14;
      if (p.night) {
        // 固定消耗同一组随机数，后续浮叶和花瓣不因省略水纹而变形。
        if (j % 3 === 0) {
          const ink = rippleInk(c, p.water, pts[0], pts.at(-1));
          line(c, pts, Math.max(1.1, width), ink, 0.09 + tone * 0.57);
        }
        continue;
      }
      line(c, pts, width, p.water, tone);
      line(
        c,
        pts.slice(3, 36).map(([a, b]) => [a, b + 1.7]),
        1.6,
        p.glint,
        0.41,
      );
    }
  }
  // 辅叶一层在花梗之后，一层贴水，切开主卷叶下方的空白。
  pad(c, p, r, 1631, 679, 145, 57, -0.13, 0.47);
  pad(c, p, r, 1398, 793, 160, 55, 0.087, 0.87);
  pad(c, p, r, 235, 813, 58, 15, 0.02, 0.61);
  pad(c, p, r, 865, 805, 55, 14, -0.055, 0.55);
  pad(c, p, r, 955, 871, 61, 17, 0.04, 0.54);
  stem(
    c,
    p,
    r,
    [
      [1186, 531],
      [1155, 608],
      [1189, 692],
      [1165, 849],
    ],
    2,
    p.night ? 0.42 : 0.73,
  );
  pad(c, p, r, 1186, 526, 72, 22, 0.04);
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
      [1513, 547],
      [1532, 672],
      [1494, 775],
      [1466, 870],
    ],
    3.6,
    0.95,
  );
  bud(c, p, r, 1513, 550, 1.08);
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
  c.save();
  c.translate(-72, 51);
  leaf(c, p, r, edge, [817, 974], edge.slice(1, -2), 0.49);
  c.restore();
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

// 近景落在视口边缘，超宽屏仍能看到叶缘切入画面。只在底稿上柔化一次。
function corner(c, p, r) {
  const rim = [
    [-134, 163],
    [-89, 22],
    [-3, 31],
    [42, 73],
    [66, 115],
    [122, 101],
    [188, 117],
    [235, 159],
    [270, 164],
    [317, 211],
    [410, 216],
    [477, 271],
    [513, 336],
    [-107, 383],
  ];
  leaf(c, p, r, rim, [60, 317], rim.slice(1, -2), 0.56);
  const near = [
    [-108, 278],
    [-22, 122],
    [35, 95],
    [103, 105],
    [187, 142],
    [218, 185],
    [274, 173],
    [366, 246],
    [440, 310],
    [112, 395],
  ];
  leaf(c, p, r, near, [120, 308], near.slice(1, -2), 0.64);
  wash(c, p, 113, 239, 186, 126, 0.38, p.paper);
  grain(c, r);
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
    ...landscape(themes[+dark]),
    back: layer(background, 0, 400, 1800, 545, 1.25),
    corner: layer(corner, 0, 0, 520, 290, 0.42),
    leaf: layer(curled, 904, 480, 628, 378, 1.65),
    front: layer(foreground, 440, 811, 890, 146, 1.25),
  };
  cache.set(dark, art);
  return art;
}
