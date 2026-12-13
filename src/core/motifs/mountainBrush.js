const PI = Math.PI,
  clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v)),
  lerp = (a, b, t) => a + (b - a) * t,
  smooth = (t) => {
    t = clamp(t);
    return t * t * (3 - 2 * t);
  };
function rng(seed) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function hash(x, y, s = 0) {
  let n = (Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(s, 1446648777)) | 0;
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
}
function noise(x, y, s = 0) {
  let i = Math.floor(x),
    j = Math.floor(y),
    u = smooth(x - i),
    v = smooth(y - j);
  return lerp(
    lerp(hash(i, j, s), hash(i + 1, j, s), u),
    lerp(hash(i, j + 1, s), hash(i + 1, j + 1, s), u),
    v,
  );
}
function fb(x, y, s = 0) {
  return (
    noise(x, y, s) * 0.57 +
    noise(x * 2.07, y * 2.07, s + 4) * 0.27 +
    noise(x * 4.23, y * 4.23, s + 9) * 0.11 +
    noise(x * 8.3, y * 8.3, s + 19) * 0.05
  );
}
const AW = 1120,
  AH = 944;
function make(w = AW, h = AH) {
  const a = document.createElement('canvas');
  a.width = w;
  a.height = h;
  return a;
}
function ink(a) {
  return `rgba(30,35,31,${clamp(a)})`;
}
// Catmull-Rom ribs with irregular small fractures, each control point models a rock shoulder.
function curve(arr, t) {
  const v = clamp(t) * (arr.length - 1),
    i = Math.min(arr.length - 2, Math.floor(v)),
    u = v - i;
  const a = arr[Math.max(0, i - 1)],
    b = arr[i],
    c = arr[i + 1],
    d = arr[Math.min(arr.length - 1, i + 2)];
  return [0, 1].map(
    (k) =>
      0.5 *
      (2 * b[k] +
        (-a[k] + c[k]) * u +
        (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * u * u +
        (-a[k] + 3 * b[k] - 3 * c[k] + d[k]) * u * u * u),
  );
}
function rib(arr, t, seed) {
  const p = curve(arr, t),
    n = fb(t * 13, seed * 0.37, seed) - 0.5;
  return [p[0] + n * 7 * Math.sin(t * PI), p[1] + (noise(t * 23, seed, 4) - 0.5) * 3 * Math.sin(t * PI)];
}
function path(c, pts, close = false) {
  c.beginPath();
  c.moveTo(...pts[0]);
  for (let i = 1; i < pts.length; i++) c.lineTo(...pts[i]);
  if (close) c.closePath();
}
function outline(ribs, seed) {
  const pts = [];
  for (let j = 0; j < ribs.length - 1; j++) {
    let a = ribs[j][0],
      b = ribs[j + 1][0];
    let num = Math.max(3, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 3));
    for (let i = 0; i < num; i++) {
      let t = i / num;
      let d = (fb(t * 7, j * 2, seed) - 0.5) * 17 * Math.sin(t * PI);
      pts.push([lerp(a[0], b[0], t), lerp(a[1], b[1], t) + d]);
    }
  }
  pts.push(ribs.at(-1)[0]);
  for (let i = 1; i <= 80; i++) pts.push(rib(ribs.at(-1), i / 80, seed + 1));
  for (let j = ribs.length - 2; j >= 0; j--) pts.push(ribs[j].at(-1));
  for (let i = 79; i > 0; i--) pts.push(rib(ribs[0], i / 80, seed));
  return pts;
}
function dab(c, x, y, rx, ry, a, rot = 0) {
  if (a <= 0) return;
  c.save();
  c.translate(x, y);
  c.rotate(rot);
  c.scale(rx, ry);
  const g = c.createRadialGradient(0, 0, 0, 0, 0, 1);
  g.addColorStop(0, ink(a));
  g.addColorStop(0.48, ink(a * 0.56));
  g.addColorStop(1, ink(0));
  c.fillStyle = g;
  c.fillRect(-1, -1, 2, 2);
  c.restore();
}
// A dry / wet brush mark with variable width, splayed bristles, and partially missing ink.
function stroke(c, pts, w, a, r, dry = 0.45) {
  if (pts.length < 2 || w < 0.08 || a <= 0) return;
  let side = [];
  for (let i = 0; i < pts.length; i++) {
    let p = pts[i],
      q = pts[Math.max(0, i - 1)],
      v = pts[Math.min(pts.length - 1, i + 1)],
      dx = v[0] - q[0],
      dy = v[1] - q[1],
      len = Math.hypot(dx, dy) || 1,
      t = i / (pts.length - 1),
      power = (0.16 + 0.84 * Math.sin(PI * Math.pow(t, 0.68))) * (0.7 + r() * 0.6);
    side.push([
      p[0] - (dy / len) * w * power * 0.5,
      p[1] + (dx / len) * w * power * 0.5,
      p[0] + (dy / len) * w * power * 0.5,
      p[1] - (dx / len) * w * power * 0.5,
    ]);
  }
  c.beginPath();
  c.moveTo(side[0][0], side[0][1]);
  for (let i = 1; i < side.length; i++) c.lineTo(side[i][0], side[i][1]);
  for (let i = side.length - 1; i >= 0; i--) c.lineTo(side[i][2], side[i][3]);
  c.closePath();
  c.fillStyle = ink(a * (1 - dry * 0.35));
  c.fill();
  if (w > 1.3 && dry > 0.15) {
    for (let j = 0; j < Math.min(4, Math.ceil(w)); j++) {
      let offset = (r() - 0.5) * w,
        first = Math.floor(r() * pts.length * 0.35),
        end = Math.max(first + 1, Math.floor(pts.length * (0.6 + r() * 0.4)));
      c.beginPath();
      for (let i = first; i < end; i++) {
        let p = pts[i];
        if (i === first) c.moveTo(p[0] + offset, p[1]);
        else c.lineTo(p[0] + offset, p[1] + (r() - 0.5) * 0.55);
      }
      c.lineWidth = 0.3 + r() * 0.65;
      c.strokeStyle = ink(a * (0.16 + r() * 0.42));
      c.stroke();
    }
  }
}
// Individual shoulders are painted as broken, sloped lips with a widening shaded underside.
// Control points describe the rock, while random marks remain constrained to its surface.
function rockLedge(c, spec, r, strength) {
  const [lip, depth, weight, lean] = spec;
  let fine = [];
  for (let i = 0; i < lip.length - 1; i++) {
    let a = lip[i],
      b = lip[i + 1];
    for (let k = 0; k < 8; k++) {
      let t = k / 8;
      fine.push([lerp(a[0], b[0], t) + (r() - 0.5) * 1.8, lerp(a[1], b[1], t) + (r() - 0.5) * 2.4]);
    }
  }
  fine.push(lip.at(-1));
  let n = fine.length;
  // Broken side-brush strokes feather out toward the foot; no filled polygon seam.
  for (let k = 0; k < 30; k++) {
    let u = r(),
      p = fine[Math.min(n - 1, Math.floor(u * n))],
      h = depth * (0.28 + r() * 0.65) * Math.pow(Math.sin(PI * u), 0.45),
      x = p[0] + (r() - 0.5) * 4,
      y = p[1] + r() * 8;
    let pts = [
      [x, y],
      [x + lean * 0.24 + (r() - 0.5) * 3, y + h * 0.19],
      [x + lean * 0.55 + (r() - 0.5) * 6, y + h * 0.57],
      [x + lean * 0.8 + (r() - 0.5) * 4, y + h],
    ];
    stroke(c, pts, 1.5 + r() * 6, strength * weight * (0.028 + r() * 0.14), r, 0.65);
    if (k % 4 === 0)
      dab(
        c,
        x + lean * 0.2,
        y + h * 0.25,
        5 + r() * 9,
        12 + r() * 15,
        strength * weight * 0.065,
        -lean * 0.014,
      );
  }
  for (let i = 0; i < n - 3; i += 3) {
    if (r() > 0.7) continue;
    let t = i / n;
    stroke(
      c,
      fine.slice(i, i + 3 + Math.floor(r() * 5)),
      0.9 + r() * 3.7,
      strength * weight * (0.14 + r() * 0.3) * Math.sin(PI * t),
      r,
      0.6,
    );
  }
  for (let k = 0; k < 16; k++) {
    let j = Math.floor(r() * (n - 3)),
      p = fine[j],
      q = fine[j + 2],
      dy = 2 + r() * 7;
    stroke(
      c,
      [
        [p[0] - 2, p[1] - dy],
        [p[0], p[1] - dy * 0.4],
        [q[0], q[1] - 1],
      ],
      0.7 + r() * 1.8,
      strength * weight * (0.05 + r() * 0.21),
      r,
      0.72,
    );
  }
}
function eraseMist(c, x, y, rx, ry, a) {
  c.save();
  c.globalCompositeOperation = 'destination-out';
  c.translate(x, y);
  c.scale(rx, ry);
  let g = c.createRadialGradient(0, 0, 0, 0, 0, 1);
  g.addColorStop(0, `rgba(0,0,0,${a})`);
  g.addColorStop(0.42, `rgba(0,0,0,${a * 0.76})`);
  g.addColorStop(1, 'rgba(0,0,0,0)');
  c.fillStyle = g;
  c.fillRect(-1, -1, 2, 2);
  c.restore();
}

// 各组控制点依次给出山脊、转折、入雾处的坐标。最后一项是这条脊右侧的墨量。
// 左坡斜下，背光面集中在山头。峭壁从亮面折向石缝，给纸白留出完整的面。
const peaks = {
  high: {
    seed: 53,
    weight: 0.69,
    ribs: [
      [-20, 318, -50, 383, -76, 431, 0.42],
      [43, 275, -5, 339, -67, 419, 0.77],
      [89, 239, 51, 292, -17, 425, 0.98],
      [118, 221, 88, 278, 39, 410, 0.67],
      [147, 216, 129, 249, 109, 392, 0.15],
      [167, 230, 179, 282, 186, 397, 0.72],
      [177, 258, 195, 288, 218, 404, 0.79],
      [201, 271, 212, 326, 247, 394, 0],
    ],
    ledges: [
      [
        [
          [30, 300],
          [75, 277],
          [92, 253],
          [119, 248],
        ],
        48,
        0.88,
        -35,
      ],
      [
        [
          [133, 217],
          [158, 228],
          [170, 249],
        ],
        62,
        0.64,
        11,
      ],
    ],
  },
  crest: {
    seed: 117,
    weight: 0.96,
    ribs: [
      [-16, 399, -45, 510, -65, 600, 0.55],
      [43, 377, 4, 445, -18, 560, 0.86],
      [89, 340, 68, 389, -13, 563, 0.98],
      [122, 351, 93, 400, 15, 573, 0.78],
      [146, 366, 117, 427, 50, 564, 0.24],
      [165, 365, 163, 432, 118, 577, 0.085],
      [178, 378, 189, 439, 189, 589, 0.68],
      [199, 390, 209, 430, 250, 567, 0.89],
      [214, 424, 233, 453, 282, 555, 0],
    ],
    ledges: [
      [
        [
          [0, 429],
          [30, 410],
          [44, 387],
          [82, 364],
          [118, 359],
        ],
        68,
        0.92,
        -46,
      ],
      [
        [
          [52, 464],
          [91, 433],
          [113, 402],
          [134, 397],
        ],
        95,
        0.72,
        -48,
      ],
      [
        [
          [149, 363],
          [166, 370],
          [181, 383],
        ],
        87,
        0.65,
        7,
      ],
    ],
  },
  wall: {
    seed: 233,
    weight: 0.98,
    ribs: [
      [54, 553, 17, 622, -34, 708, 0.41],
      [104, 510, 77, 560, 17, 703, 0.72],
      [148, 472, 108, 555, 48, 681, 0.97],
      [188, 466, 177, 503, 124, 716, 0.58],
      [211, 439, 250, 475, 238, 708, 0.81],
      [255, 445, 266, 501, 287, 739, 0.085],
      [288, 456, 292, 486, 318, 720, 0.78],
      [301, 479, 316, 555, 339, 727, 0.49],
      [313, 541, 341, 576, 370, 730, 0.88],
      [346, 571, 358, 620, 393, 723, 0],
    ],
    ledges: [
      [
        [
          [117, 530],
          [141, 498],
          [185, 487],
          [224, 466],
          [259, 465],
        ],
        67,
        0.92,
        -38,
      ],
      [
        [
          [139, 557],
          [186, 522],
          [202, 510],
          [223, 515],
        ],
        78,
        0.75,
        -37,
      ],
      [
        [
          [251, 449],
          [278, 453],
          [295, 464],
        ],
        85,
        0.79,
        13,
      ],
      [
        [
          [277, 558],
          [290, 584],
          [299, 612],
        ],
        73,
        0.47,
        22,
      ],
    ],
  },
  spur: {
    seed: 317,
    weight: 0.85,
    ribs: [
      [-45, 680, -27, 710, -55, 831, 0.67],
      [46, 632, 15, 681, -44, 802, 0.68],
      [90, 604, 58, 659, -5, 820, 0.54],
      [114, 626, 111, 684, 79, 835, 0.26],
      [138, 652, 150, 677, 184, 826, 0.8],
      [174, 667, 190, 701, 217, 811, 0.22],
      [192, 686, 215, 730, 259, 808, 0],
    ],
    ledges: [
      [
        [
          [0, 678],
          [51, 641],
          [92, 638],
          [139, 659],
        ],
        78,
        0.89,
        -12,
      ],
    ],
  },
  near: {
    seed: 584,
    weight: 1,
    ribs: [
      [87, 841, 54, 907, -22, 1000, 0.23],
      [181, 790, 123, 846, 53, 972, 0.51],
      [254, 755, 251, 801, 108, 979, 0.56],
      [316, 749, 301, 774, 213, 982, 0.87],
      [352, 738, 354, 797, 286, 982, 0.16],
      [381, 756, 390, 833, 418, 993, 0.94],
      [395, 796, 412, 862, 462, 984, 0.67],
      [416, 834, 441, 877, 495, 981, 0.41],
      [472, 849, 484, 897, 547, 986, 0.71],
      [516, 904, 545, 933, 643, 997, 0.49],
      [627, 948, 676, 965, 742, 987, 0],
    ],
    ledges: [
      [
        [
          [154, 818],
          [234, 786],
          [272, 788],
          [311, 769],
          [351, 755],
        ],
        87,
        0.91,
        -68,
      ],
      [
        [
          [206, 856],
          [285, 811],
          [320, 798],
          [345, 806],
        ],
        54,
        0.78,
        -45,
      ],
      [
        [
          [334, 742],
          [370, 746],
          [390, 773],
        ],
        100,
        1,
        14,
      ],
      [
        [
          [394, 845],
          [417, 834],
          [463, 852],
          [482, 876],
        ],
        73,
        0.86,
        33,
      ],
    ],
  },
};

// 先沿岩脊预取样。皴笔在相邻两条脊之间行走，不必为每根侧毫重新计算曲线。
function face(g, a, b, shade, r) {
  const at = (u, i) => [lerp(a[i][0], b[i][0], u), lerp(a[i][1], b[i][1], u)];
  const section = (u, from, count, slant) => {
    const pts = [];
    for (let j = 0; j <= count; j++) {
      const [x, y] = at(clamp(u + (slant * j) / count), from + j);
      pts.push([x + (r() - 0.5) * 2.5, y + (r() - 0.5) * 2]);
    }
    return pts;
  };
  // 侧锋积墨，坡顶重，往下越来越干。亮壁只在转折处落墨。
  const w = Math.max(14, Math.abs(a[16][0] - b[16][0]));
  for (let k = 0; k < 20; k++) {
    const t = Math.floor(r() ** 2 * 29),
      u = r();
    const pos = at(u, t),
      q = at(u, t + 5);
    const angle = Math.atan2(q[1] - pos[1], q[0] - pos[0]);
    dab(g, ...pos, 21 + 27 * r(), w * (0.28 + 0.42 * r()), shade * (0.105 + 0.21 * r()), angle);
    stroke(
      g,
      section(u, t, 5 + Math.floor(r() * 16), (r() - 0.5) * 0.36),
      w * (0.21 + r() * 0.62),
      shade * (0.08 + 0.22 * r()),
      r,
      0.36,
    );
  }
  for (let k = 0; k < 37; k++) {
    const t = Math.floor(r() * 36),
      u = r() ** 2;
    const run = 2 + Math.floor(r() ** 2 * 14);
    const pts = section(u, t, run, (r() - 0.48) * 0.17);
    const width = 0.55 + r() ** 2 * 4.3;
    stroke(g, pts, width, (0.13 + 0.55 * r()) * (0.12 + shade), r, 0.82);
    // 让细短苔点依附石纹成簇聚散。
    if (k % 3 === 0)
      for (let j = 0; j < 6; j++) {
        const [x, y] = pts[Math.floor(r() * pts.length)];
        g.beginPath();
        g.ellipse(
          x + (r() - 0.5) * 13,
          y + (r() - 0.5) * 7,
          0.5 + r() * 1.9,
          0.4 + r() * 2.6,
          r() * PI,
          0,
          2 * PI,
        );
        g.fillStyle = ink((0.14 + shade) * (0.16 + r() * 0.5));
        g.fill();
      }
  }
  // 斜皴横穿岩面，分开长直的石纹。
  for (let k = 0; k < 12; k++) {
    const i = 2 + Math.floor(r() * 33),
      u = r() * 0.59;
    stroke(
      g,
      [at(u, i + 3), at(u + 0.15, i + 1), at(u + 0.29, i + 1), at(u + 0.39, i)],
      1 + r() * 6,
      shade * (0.08 + r() * 0.38),
      r,
      0.47,
    );
  }
  for (let k = 0; k < 5; k++) {
    stroke(
      g,
      section(0.02 + r() * 0.08, Math.floor(r() * 21), 7 + Math.floor(r() * 20), 0.04),
      1 + r() * 3.4,
      0.21 + shade * 0.35,
      r,
      0.78,
    );
  }
}

function mountain(c, g, { seed, weight, ribs, ledges }, x = 0, y = 0, scale = 1, opacity = 1) {
  const r = rng(seed);
  const spine = ribs.map(([x, y, mx, my, ex, ey]) => [
    [x, y],
    [mx, my],
    [ex, ey],
  ]);
  const contour = outline(spine, seed);
  const top = Math.min(...spine.map((p) => p[0][1])),
    base = Math.max(...spine.map((p) => p[2][1]));
  const left = Math.floor(Math.min(...contour.map((p) => p[0])) - 4);
  const right = Math.ceil(Math.max(...contour.map((p) => p[0])) + 4);
  const width = right - left,
    height = base - top + 15;
  // 只在当前峰的包围盒内叠染，避免为小山反复合成整幅画。
  if (width > g.canvas.width) g.canvas.width = width;
  if (height > g.canvas.height) g.canvas.height = height;
  g.clearRect(0, 0, width, height);
  g.save();
  g.translate(-left, 10 - top);
  // 先落笔，最后一次性按崖面裁剪，避免每一根细毫都参与复杂路径求交。
  g.fillStyle = ink(0.084);
  g.fillRect(left, top - 10, width, height);
  const rails = spine.map((points, j) =>
    Array.from({ length: 51 }, (_, i) => rib(points, i / 50, seed + j)),
  );
  for (let j = 0; j < rails.length - 1; j++) face(g, rails[j], rails[j + 1], ribs[j][6], r);
  for (const ledge of ledges) rockLedge(g, ledge, r, 1);
  // 脊线上有几处断崖，先点苔，再用重墨劈出短而斜的石隙。
  for (let j = 1; j < rails.length - 1; j++) {
    const row = rails[j];
    const [sx, sy] = row[0];
    const fissure = ribs[j][6] > 0.4;
    for (let k = 0; k < 24; k++) {
      const t = Math.floor(r() ** 2 * (fissure ? 30 : 9));
      const [px, py] = row[t];
      const span = 3 + r() * 10,
        dx = (r() - 0.61) * span * 2,
        dy = (r() - 0.58) * span;
      const a = 0.28 + r() * 0.68;
      if (k % 4 === 0) {
        const [x1, y1] = row[t + 1],
          [x2, y2] = row[t + 3 + Math.floor(r() * 5)];
        stroke(
          g,
          [
            [px + dx, py + dy],
            [x1 + dx, y1 + dy],
            [x2 + dx * 0.58, y2],
          ],
          2 + r() * 6,
          a * 0.87,
          r,
          0.48,
        );
      } else {
        g.beginPath();
        g.ellipse(px + dx, py + dy, 0.8 + r() * 2.2, 0.42 + r() * 1.63, r() - 0.5, 0, PI * 2);
        g.fillStyle = ink(a);
        g.fill();
      }
    }
    if (fissure) dab(g, sx, sy + 11, 15, 28, 0.43, -0.2);
  }
  // 断续勾出崖顶，迎光一边随纸纹消失。
  for (let i = 0; i < contour.length - 5; i += 4 + Math.floor(r() * 8)) {
    if (contour[i][1] > base - 56) continue;
    stroke(g, contour.slice(i, i + 4 + Math.floor(r() * 11)), 1.1 + 3 * r(), 0.25 + 0.56 * r(), r, 0.57);
  }
  const mist = g.createLinearGradient(0, top, 0, base);
  mist.addColorStop(0, '#000');
  mist.addColorStop(0.24, '#000e');
  mist.addColorStop(0.54, '#000a');
  mist.addColorStop(0.86, '#0001');
  mist.addColorStop(1, '#0000');
  g.save();
  g.globalCompositeOperation = 'destination-in';
  g.fillStyle = mist;
  path(g, contour, true);
  g.fill();
  g.restore();

  if (x > 0) {
    const vanish = g.createLinearGradient(left, 0, left + width * 0.46, 0);
    vanish.addColorStop(0, '#0000');
    vanish.addColorStop(0.5, '#0005');
    vanish.addColorStop(1, '#000');
    g.globalCompositeOperation = 'destination-in';
    g.fillStyle = vanish;
    g.fillRect(left, top - 10, width, height);
  }
  g.restore();
  c.save();
  c.translate(x, y);
  c.scale(scale, scale);
  // 让近峰遮住背后的山纹但在雾里交叠，不把纸白画死。
  if (x === 0) {
    c.save();
    c.globalCompositeOperation = 'destination-out';
    path(c, contour, true);
    c.fillStyle = mist;
    c.fill();
    c.restore();
  }
  c.globalAlpha = weight * opacity;
  c.drawImage(g.canvas, 0, 0, width, height, left, top - 10, width, height);
  c.restore();
}

// 淡墨远岸只有天际线与坡顶擦痕，山脚渐隐。
function distance(c, points, depth, tone, seed) {
  const r = rng(seed);
  const edge = [];
  for (let i = 0; i <= 240; i++) {
    const [x, y] = curve(points, i / 240);
    edge.push([x, y + (fb(i * 0.18, 0, seed) - 0.5) * 17]);
  }
  c.save();
  path(
    c,
    [
      ...edge,
      ...edge
        .slice()
        .reverse()
        .map(([x, y]) => [x, y + depth]),
    ],
    true,
  );
  c.clip();
  for (let i = 0; i < edge.length; i += 3) {
    const [x, y] = edge[i];
    const haze = tone * smooth(i / 54) * smooth((edge.length - i) / 64);
    dab(c, x, y + 8, depth * 0.56, depth * (0.46 + r() * 0.34), haze * 0.24);
    for (let k = 0; k < 3; k++) {
      const dx = r() * 43 - 17;
      dab(c, x + dx, y + r() * 23, 7 + r() * 21, 4 + r() * 16, haze * 0.35, (r() - 0.5) * 1.1);
    }
  }
  c.restore();
}

// 松干以数段折笔提起，横枝末端攒针，疏处可见枝骨。
function pine(c, x, y, size, lean, seed, tone = 1) {
  const r = rng(seed);
  c.save();
  c.translate(x, y);
  c.scale(size, size);
  c.globalAlpha = tone;
  const trunk = [
    [0, 4],
    [8, -5],
    [12, -17],
    [30, -23],
    [33, -31],
    [23, -41],
    [26, -51],
    [18, -62],
  ];
  const sway = ([u, v]) => [u - lean * v, v];
  const limb = (nodes, w) => {
    const line = nodes.map(sway);
    for (let j = 1; j < line.length; j++) {
      const [a, b] = line[j - 1],
        [x, y] = line[j];
      const width = w * (1 - (0.72 * j) / line.length);
      c.lineCap = 'round';
      c.beginPath();
      c.moveTo(a, b);
      c.quadraticCurveTo((a + x) * 0.5 + r() * 4 - 2, (b + y) * 0.5 + r() * 5 - 2, x, y);
      c.strokeStyle = ink(0.93);
      c.lineWidth = width;
      c.stroke();
      if (width > 4) {
        c.lineWidth = width * 0.38;
        c.globalCompositeOperation = 'destination-out';
        c.strokeStyle = ink(0.62);
        c.stroke();
        c.globalCompositeOperation = 'source-over';
      }
    }
  };
  limb(trunk, 10);
  for (const side of [-1, 1]) {
    limb(
      [
        [8, -6],
        [side * 12, 1],
        [side * 23, 5],
        [side * 31, 9],
      ],
      4,
    );
    limb(
      [
        [4, -3],
        [side * 9, 5],
        [side * 13, 14],
      ],
      3,
    );
  }
  for (const [u, v, span] of [
    [31, -28, 69],
    [24, -42, -63],
    [22, -55, 42],
    [19, -61, -25],
    [22, -57, 18],
    [32, -30, 27],
  ]) {
    const rise = 6 + r() * 7;
    const end = v - rise + Math.abs(span) * 0.17;
    limb(
      [
        [u, v],
        [u + span * 0.27, v - rise * 0.5],
        [u + span * 0.51, v - rise],
        [u + span * 0.78, end + 2],
        [u + span, end - 4],
      ],
      4,
    );
    for (let i = 0; i < 5; i++) {
      const px = u + span * (0.35 + i * 0.16),
        py = lerp(v - rise, end, i * 0.25);
      const tip = py - 5 - r() * 8;
      limb(
        [
          [px, py + 1],
          [px + 2, py - 4],
          [px - 3, tip],
        ],
        2,
      );
      const [cx, cy] = sway([px - 3, tip]);
      const width = 7 + r() * 9;
      dab(c, cx, cy, width * 1.4, 7, 0.46);
      for (let j = 0; j < 20; j++) {
        if (j % 10 === 0) c.beginPath();
        const a = PI * r(),
          z = 0.35 + 0.72 * r();
        const nx = width * Math.cos(a) * z,
          ny = -width * 0.53 * Math.sin(a) * z;
        c.moveTo(cx + nx * 0.35, cy + 2);
        c.lineTo(cx + nx, cy + ny + 2);
        if (j % 10 === 9) {
          c.lineWidth = 0.73 + r() * 1.28;
          c.strokeStyle = ink(0.48 + 0.5 * r());
          c.stroke();
        }
      }
    }
  }
  c.restore();
}

// 在最终合成的墨层上处理一次纸纹，避免给每座山单独读回整张画布。
function paper(c) {
  const pixels = c.getImageData(0, 0, AW, AH),
    d = pixels.data,
    src = d.slice();
  const fibers = new Float32Array(256 * 256);
  for (let i = 0; i < fibers.length; i++)
    fibers[i] = noise((i & 255) * 0.089, (i >> 8) * 0.096, 171) - 0.5;
  for (let y = 148; y < AH - 2; y++) {
    for (let x = 0; x < AW - 2; x++) {
      const i = 4 * (y * AW + x) + 3;
      if (!src[i]) continue;
      const fiber = hash(x, y, 83) - 0.5,
        wet = fibers[((y & 255) << 8) + (x & 255)];
      const a = Math.round(wet * 2.6 + fiber * 1.7),
        b = Math.round(fibers[(((y * 3) & 255) << 8) + ((x * 4) & 255)] * 2.9);
      const j = i + 4 * (Math.max(-x, a) + b * AW);
      const pigment = src[i] * 0.68 + src[j] * 0.32;
      d[i] = pigment * (1.05 + fiber * 0.45 + wet * 0.53);
    }
  }
  c.putImageData(pixels, 0, 0);
}

export function paintMountain() {
  const layer = make(),
    c = layer.getContext('2d', { willReadFrequently: true });
  const g = make(1, 1).getContext('2d', { willReadFrequently: true });
  const trees = (rows) =>
    rows.forEach(([x, y, size, lean, opacity], i) => pine(c, x, y, size, lean, 113 + i, opacity));
  // 远景在中轴以前收住，避免题字和输入框后面出现深色块。
  distance(
    c,
    [
      [-22, 195],
      [32, 172],
      [82, 192],
      [143, 239],
      [224, 348],
      [294, 324],
      [402, 385],
      [479, 400],
    ],
    85,
    0.065,
    51,
  );
  distance(
    c,
    [
      [187, 546],
      [277, 505],
      [356, 527],
      [441, 556],
      [489, 584],
      [562, 599],
      [612, 626],
      [706, 606],
      [846, 653],
    ],
    70,
    0.062,
    37,
  );
  distance(
    c,
    [
      [454, 772],
      [553, 720],
      [651, 738],
      [789, 711],
      [851, 737],
      [930, 744],
      [1028, 771],
      [1103, 811],
    ],
    76,
    0.065,
    21,
  );
  distance(
    c,
    [
      [291, 859],
      [406, 846],
      [533, 795],
      [672, 867],
      [739, 870],
      [914, 919],
    ],
    83,
    0.105,
    67,
  );
  // 中景两道山脊的山脚以纸白相接。
  mountain(c, g, peaks.crest, 407, 419, 0.53, 0.38);
  mountain(c, g, peaks.spur, 623, 285, 0.62, 0.47);
  mountain(c, g, peaks.high, 482, 682, 0.52, 0.48);
  trees([
    [469, 625, 0.25, -0.51, 0.38],
    [675, 670, 0.25, -0.65, 0.46],
    [701, 671, 0.15, -0.7, 0.34],
    [539, 805, 0.23, -0.44, 0.5],
    [602, 831, 0.22, -0.46, 0.41],
  ]);
  eraseMist(c, 655, 780, 303, 64, 0.63);
  // 高峰藏在主峰之后。主峰明暗两面之间的松树只在崖肩露出。
  mountain(c, g, peaks.high);
  trees([
    [105, 235, 0.28, -0.64, 0.72],
    [129, 225, 0.25, -0.37, 0.72],
    [75, 257, 0.31, -0.48, 0.69],
    [188, 272, 0.22, -0.21, 0.61],
    [30, 290, 0.25, -0.34, 0.54],
  ]);
  eraseMist(c, 149, 355, 296, 45, 0.65);
  eraseMist(c, 376, 379, 220, 45, 0.55);
  mountain(c, g, peaks.crest);
  trees([
    [74, 359, 0.51, -0.13, 0.94],
    [124, 353, 0.35, -0.43, 0.85],
    [40, 383, 0.23, -0.56, 0.77],
    [148, 367, 0.22, 0.08, 0.84],
  ]);
  eraseMist(c, 168, 525, 278, 67, 0.38);
  mountain(c, g, peaks.wall);
  trees([
    [227, 448, 0.62, -0.1, 0.98],
    [174, 476, 0.24, -0.33, 0.83],
    [281, 461, 0.16, 0.05, 0.79],
    [323, 560, 0.28, -0.18, 0.73],
  ]);
  eraseMist(c, 229, 679, 314, 70, 0.76);
  eraseMist(c, 410, 695, 300, 45, 0.57);
  mountain(c, g, peaks.spur);
  trees([
    [83, 613, 0.42, -0.48, 0.89],
    [133, 655, 0.31, -0.29, 0.77],
    [177, 682, 0.39, 0.05, 0.82],
    [29, 647, 0.23, -0.4, 0.65],
  ]);
  eraseMist(c, 85, 785, 275, 81, 0.91);
  mountain(c, g, peaks.near);
  trees([
    [338, 748, 1.04, -0.05, 1],
    [267, 762, 0.42, -0.46, 0.92],
    [213, 785, 0.3, -0.62, 0.78],
    [412, 843, 0.31, -0.56, 0.87],
    [538, 925, 0.37, -0.31, 0.64],
  ]);
  eraseMist(c, 122, 866, 256, 77, 0.85);
  eraseMist(c, 194, 936, 226, 94, 0.88);
  eraseMist(c, 487, 942, 225, 51, 0.38);
  eraseMist(c, 692, 811, 340, 41, 0.56);
  eraseMist(c, 1030, 823, 269, 269, 0.97);
  // 山腰的白雾用不规则的负形连接，间隙留一点极淡的水汽。
  const cloud = rng(905);
  for (const [x, y, w] of [
    [320, 355, 185],
    [168, 569, 182],
    [323, 699, 320],
    [624, 757, 234],
    [128, 823, 190],
    [624, 887, 260],
  ]) {
    for (let k = 0; k < 28; k++) {
      const u = cloud() - 0.5,
        v = cloud() - 0.5;
      const px = x + u * w,
        py = y + v * 47 + u * 18;
      eraseMist(c, px, py, 32 + cloud() * 71, 11 + cloud() * 17, 0.2 * cloud());
      dab(c, px, py + 13, 31 + cloud() * 42, 9 + cloud() * 16, 0.025 * cloud(), -0.1 + v * 0.36);
    }
  }
  paper(c);
  for (const [x, y, w] of [
    [569, 577, 9],
    [604, 585, 5],
  ]) {
    c.beginPath();
    c.moveTo(x - w, y - 2);
    c.quadraticCurveTo(x - w * 0.38, y - 3, x, y);
    c.quadraticCurveTo(x + w * 0.43, y - 4, x + w, y - 3);
    c.lineWidth = 1.25;
    c.strokeStyle = ink(0.7);
    c.stroke();
  }
  return layer;
}
