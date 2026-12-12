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
  let n =
    (Math.imul(x, 374761393) +
      Math.imul(y, 668265263) +
      Math.imul(s, 1446648777)) |
    0;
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
  AH = 800,
  settings = { detail: 1 };
function make(w = AW, h = AH) {
  const a = document.createElement("canvas");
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
  return [
    p[0] + n * 7 * Math.sin(t * PI),
    p[1] + (noise(t * 23, seed, 4) - 0.5) * 3 * Math.sin(t * PI),
  ];
}
function surface(a, b, u, t, s) {
  const p = rib(a, t, s),
    q = rib(b, t, s + 1);
  const bend = Math.sin(PI * u) * (fb(u * 5, t * 8, s) - 0.5) * 8;
  return [lerp(p[0], q[0], u) + bend, lerp(p[1], q[1], u) + bend * 0.45];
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
      power =
        (0.16 + 0.84 * Math.sin(PI * Math.pow(t, 0.68))) * (0.7 + r() * 0.6);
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
    for (let j = 0; j < Math.min(8, Math.ceil(w * 1.5)); j++) {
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
function trace(a, b, u, t, len, s, r, slant = 0) {
  const pts = [];
  let n = Math.max(4, Math.ceil(len * 75));
  for (let i = 0; i <= n; i++) {
    let k = i / n,
      tt = clamp(t + len * k),
      uu = clamp(
        u + slant * k + (fb(k * 5, t * 13, s) - 0.5) * 0.044 * Math.sin(PI * k),
      );
    let p = surface(a, b, uu, tt, s);
    pts.push([p[0] + (r() - 0.5) * 1.1, p[1] + (r() - 0.5) * 0.9]);
  }
  return pts;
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
      fine.push([
        lerp(a[0], b[0], t) + (r() - 0.5) * 1.8,
        lerp(a[1], b[1], t) + (r() - 0.5) * 2.4,
      ]);
    }
  }
  fine.push(lip.at(-1));
  let n = fine.length;
  // Broken side-brush strokes feather out toward the foot; no filled polygon seam.
  for (let k = 0; k < 68; k++) {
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
    stroke(
      c,
      pts,
      1.5 + r() * 6,
      strength * weight * (0.028 + r() * 0.14),
      r,
      0.65,
    );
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
function mountain(c, ribs, opt) {
  let {
      seed = 1,
      strength = 0.7,
      fade = 0.65,
      far = false,
      shade = [],
      ledges = [],
    } = opt,
    r = rng(seed);
  let m = make(),
    g = m.getContext("2d"),
    contour = outline(ribs, seed);
  g.save();
  path(g, contour, true);
  g.clip();
  let top = Math.min(...ribs.map((v) => v[0][1])),
    base = Math.max(...ribs.map((v) => v.at(-1)[1]));
  let grad = g.createLinearGradient(0, top, 0, base);
  grad.addColorStop(0, ink(strength * 0.17));
  grad.addColorStop(0.48, ink(strength * 0.16));
  grad.addColorStop(1, ink(strength * 0.08));
  g.fillStyle = grad;
  g.fillRect(0, 0, AW, AH);
  for (let j = 0; j < ribs.length - 1; j++) {
    let a = ribs[j],
      b = ribs[j + 1],
      val = shade[j] ?? 0.16 + r() * 0.35,
      s = seed + j * 13;
    let P = (u, t) => surface(a, b, u, t, s);
    // translucent uneven washes along each structural face; the paper itself provides the light.
    for (let k = 0; k < (far ? 65 : 155); k++) {
      let u = r(),
        t = r() * 0.98,
        p = P(u, t),
        q = P(clamp(u + 0.12), t),
        width = Math.max(10, Math.hypot(q[0] - p[0], q[1] - p[1]) * 3);
      let dark = val * (0.35 + fb(u * 4, t * 5, s) * 0.95);
      dab(
        g,
        p[0],
        p[1],
        width * (0.55 + r() * 0.8),
        15 + r() * 55,
        strength * dark * (0.025 + r() * 0.1),
        -0.25 + (r() - 0.5) * 0.3,
      );
    }
    // Layer broad brush sweeps; ridge-side accumulations are not flat polygons.
    for (let k = 0; k < (far ? 15 : 37); k++) {
      let u = r() * 0.9 + 0.04,
        t = r() * 0.78,
        len = 0.06 + r() * 0.28;
      let p = trace(a, b, u, t, len, s, r, (r() - 0.5) * 0.17);
      stroke(g, p, 3 + r() * 12, strength * val * (0.045 + r() * 0.15), r, 0.2);
    }
    if (settings.detail > 0) {
      let count = Math.floor((far ? 120 : 440) * settings.detail);
      for (let k = 0; k < count; k++) {
        let u = r(),
          t = r() * 0.95,
          field = fb(u * 6, t * 8, s),
          band = Math.pow(1 - Math.abs(u - 0.67) * 1.25, 2);
        if (r() > 0.48 + field * 0.4) continue;
        let v = val * 0.8 + 0.12;
        let len =
          (0.009 + r() * 0.041) * (far ? 0.8 : 1) * (field > 0.63 ? 1.8 : 1);
        let pts = trace(a, b, u, t, len, s, r, (r() - 0.5) * 0.09);
        let a0 = strength * (0.065 + r() * 0.29) * v * (0.65 + band * 0.7);
        stroke(g, pts, 0.5 + Math.pow(r(), 2) * (far ? 2 : 3.9), a0, r, 0.68);
      }
      // grouped short rain-dot cun; probability follows rock surface rather than uniform spray.
      for (let k = 0; k < (far ? 100 : 560) * settings.detail; k++) {
        let u = r(),
          t = r(),
          v = fb(u * 7, t * 12, s + 7);
        if (v < 0.43 || r() > 0.83) continue;
        let p = P(u, t),
          q = P(u, Math.min(1, t + 0.025)),
          dx = q[0] - p[0],
          dy = q[1] - p[1],
          l = Math.hypot(dx, dy) || 1;
        let len = 1.4 + r() * 5.8,
          ww = 0.55 + r() * 1.8;
        g.save();
        g.translate(p[0], p[1]);
        g.rotate(Math.atan2(dy, dx) - PI / 2);
        g.fillStyle = ink(strength * (0.035 + r() * 0.24) * (0.35 + val));
        g.beginPath();
        g.moveTo(-ww * 0.5, 0);
        g.quadraticCurveTo(-ww, len * 0.45, -ww * 0.15, len);
        g.quadraticCurveTo(ww * 0.6, len * 0.8, ww * 0.45, len * 0.15);
        g.closePath();
        g.fill();
        g.restore();
      }
    }
    // broken bone lines, mostly on the dark side of a ridge.
    if (!far && val > 0.45) {
      for (let k = 0; k < 10 * settings.detail; k++) {
        let t = k / 11 + r() * 0.035,
          pts = trace(
            a,
            b,
            0.09 + r() * 0.1,
            t,
            0.055 + r() * 0.09,
            s,
            r,
            0.035,
          );
        stroke(
          g,
          pts,
          2 + r() * 6.5,
          strength * val * (0.09 + r() * 0.29) * (1 - t * 0.45),
          r,
          0.7,
        );
      }
    }
    if (j > 0) {
      for (let k = 0; k < 12 * settings.detail; k++) {
        let t = k / 13 + r() * 0.04,
          len = 0.035 + r() * 0.13;
        let pts = trace(a, b, 0.012 + r() * 0.035, t, len, s, r, 0.008);
        stroke(
          g,
          pts,
          0.8 + r() * 3.6,
          strength * (0.12 + val * 0.32) * (0.8 - t * 0.45),
          r,
          0.6,
        );
      }
    }
    // Short across-face ledges interrupt vertical grooves.
    for (let k = 0; k < (far ? 9 : 24) * settings.detail; k++) {
      let u = r() * 0.75,
        t = r() * 0.8,
        l = 0.045 + r() * 0.18,
        pts = [];
      for (let z = 0; z < 8; z++) {
        let f = z / 7;
        pts.push(
          P(clamp(u + l * f), clamp(t + 0.028 * f + Math.sin(f * PI) * 0.012)),
        );
      }
      stroke(
        g,
        pts,
        0.7 + r() * 3,
        strength * val * (0.1 + r() * 0.25),
        r,
        0.55,
      );
    }
  }
  // Distinct ledges and eroded rock shoulders, integrated into the main rock mask.
  for (const spec of ledges) rockLedge(g, spec, r, strength);
  // Edge accents only in fragments, not a uniform outline.
  for (let i = 0; i < contour.length - 4; i += 2) {
    let p = contour[i];
    if (p[1] > base * 0.91 || r() > 0.48) continue;
    let a = strength * (0.12 + r() * 0.32);
    stroke(
      g,
      contour.slice(i, i + 3 + Math.floor(r() * 5)),
      0.6 + r() * 2.3,
      a,
      r,
      0.6,
    );
  }
  g.restore();
  // Paper-grain absorption and broken ink deposits, per-pixel, deterministic.
  const im = g.getImageData(0, 0, AW, AH),
    d = im.data;
  let inv = 1 / (base - top);
  for (
    let y = Math.max(0, Math.floor(top - 12));
    y < Math.min(AH, base + 5);
    y++
  ) {
    for (let x = 0; x < AW; x++) {
      let i = (y * AW + x) * 4;
      if (!d[i + 3]) continue;
      let t = (y - top) * inv;
      let wav = (fb(x * 0.009, y * 0.013, seed + 32) - 0.5) * 0.25;
      let f =
        1 - smooth((t - (0.64 + wav)) / Math.max(0.12, 0.36 - wav)) * fade;
      let grain =
        0.86 + hash(x, y, seed) * 0.15 + noise(x * 0.62, y * 0.23, seed) * 0.1;
      let pigment = 0.76 + fb(x * 0.11, y * 0.08, seed + 20) * 0.41;
      d[i + 3] *= clamp(f * grain * pigment, 0, 1.25);
    }
  }
  g.putImageData(im, 0, 0);
  if (!far) {
    // nearer masses conceal the far surface, but their feet dissolve into mist.
    c.save();
    c.globalCompositeOperation = "destination-out";
    path(c, contour, true);
    let mask = c.createLinearGradient(0, top, 0, base);
    mask.addColorStop(0, "rgba(0,0,0,.97)");
    mask.addColorStop(0.45, "rgba(0,0,0,.87)");
    mask.addColorStop(0.75, "rgba(0,0,0,.48)");
    mask.addColorStop(1, "rgba(0,0,0,0)");
    c.fillStyle = mask;
    c.fill();
    c.restore();
  }
  if (far) {
    c.save();
    c.filter = "blur(0.65px)";
    c.drawImage(m, 0, 0);
    c.restore();
  } else c.drawImage(m, 0, 0);
}
// Each mountain's ribs form a connected, asymmetric mass, not repeated triangle peaks.
const scene = [
  {
    r: [
      [
        [0, 322],
        [15, 395],
        [2, 497],
        [0, 660],
      ],
      [
        [48, 268],
        [70, 342],
        [51, 475],
        [18, 660],
      ],
      [
        [104, 285],
        [115, 358],
        [101, 480],
        [105, 665],
      ],
      [
        [155, 210],
        [161, 307],
        [142, 445],
        [164, 670],
      ],
      [
        [192, 190],
        [216, 286],
        [227, 439],
        [226, 666],
      ],
      [
        [237, 239],
        [270, 333],
        [286, 478],
        [318, 660],
      ],
      [
        [311, 280],
        [339, 365],
        [351, 490],
        [420, 660],
      ],
    ],
    o: {
      seed: 6,
      strength: 0.23,
      fade: 1,
      far: true,
      shade: [0.2, 0.45, 0.24, 0.56, 0.3, 0.2],
    },
  },
  {
    r: [
      [
        [390, 345],
        [360, 410],
        [358, 510],
        [340, 670],
      ],
      [
        [438, 282],
        [423, 368],
        [434, 485],
        [425, 670],
      ],
      [
        [500, 223],
        [491, 331],
        [501, 470],
        [503, 670],
      ],
      [
        [541, 235],
        [567, 330],
        [546, 470],
        [585, 675],
      ],
      [
        [595, 295],
        [614, 369],
        [624, 500],
        [670, 675],
      ],
      [
        [664, 322],
        [701, 402],
        [717, 505],
        [770, 675],
      ],
      [
        [730, 395],
        [755, 450],
        [808, 560],
        [870, 680],
      ],
    ],
    o: {
      seed: 15,
      strength: 0.26,
      fade: 1,
      far: true,
      shade: [0.35, 0.18, 0.55, 0.21, 0.38, 0.2],
    },
  },
  {
    r: [
      [
        [0, 428],
        [8, 473],
        [0, 555],
        [0, 727],
      ],
      [
        [34, 353],
        [30, 421],
        [45, 550],
        [19, 727],
      ],
      [
        [72, 295],
        [68, 373],
        [84, 490],
        [79, 727],
      ],
      [
        [113, 251],
        [120, 343],
        [100, 467],
        [138, 727],
      ],
      [
        [146, 275],
        [167, 354],
        [180, 482],
        [208, 727],
      ],
      [
        [202, 335],
        [212, 405],
        [250, 523],
        [290, 727],
      ],
      [
        [259, 383],
        [270, 461],
        [303, 550],
        [340, 727],
      ],
    ],
    o: {
      seed: 52,
      strength: 0.46,
      fade: 0.99,
      shade: [0.36, 0.2, 0.33, 0.66, 0.38, 0.2],
    },
  },
  // main cliff: broad shoulder, crown, deep cleft, stepped right buttress.
  {
    r: [
      [
        [92, 417],
        [70, 478],
        [49, 587],
        [35, 750],
      ],
      [
        [139, 324],
        [126, 407],
        [107, 528],
        [91, 750],
      ],
      [
        [174, 240],
        [153, 343],
        [161, 480],
        [148, 750],
      ],
      [
        [207, 185],
        [198, 268],
        [176, 430],
        [203, 750],
      ],
      [
        [241, 153],
        [230, 234],
        [219, 397],
        [238, 750],
      ],
      [
        [276, 161],
        [268, 211],
        [283, 363],
        [270, 750],
      ],
      [
        [309, 155],
        [309, 252],
        [283, 405],
        [320, 750],
      ],
      [
        [344, 200],
        [346, 274],
        [345, 390],
        [369, 750],
      ],
      [
        [365, 252],
        [362, 312],
        [367, 473],
        [401, 750],
      ],
      [
        [389, 241],
        [408, 315],
        [412, 475],
        [462, 750],
      ],
      [
        [435, 311],
        [433, 376],
        [487, 519],
        [526, 750],
      ],
      [
        [488, 379],
        [505, 435],
        [535, 563],
        [610, 750],
      ],
    ],
    o: {
      seed: 123,
      strength: 0.93,
      fade: 0.99,
      shade: [0.33, 0.46, 0.67, 0.2, 0.11, 0.62, 0.8, 0.34, 0.14, 0.5, 0.24],
      ledges: [
        [
          [
            [174, 254],
            [185, 241],
            [202, 238],
            [219, 248],
            [232, 246],
          ],
          55,
          0.65,
          -9,
        ],
        [
          [
            [215, 194],
            [233, 185],
            [245, 188],
            [253, 199],
            [276, 204],
          ],
          72,
          0.47,
          -5,
        ],
        [
          [
            [279, 220],
            [290, 208],
            [308, 209],
            [320, 218],
            [339, 232],
          ],
          78,
          0.8,
          8,
        ],
        [
          [
            [145, 342],
            [165, 315],
            [183, 317],
            [199, 304],
            [216, 313],
            [235, 309],
          ],
          90,
          0.94,
          -16,
        ],
        [
          [
            [202, 370],
            [215, 355],
            [233, 352],
            [247, 368],
            [264, 363],
          ],
          85,
          0.7,
          -10,
        ],
        [
          [
            [292, 302],
            [307, 288],
            [325, 288],
            [340, 305],
            [356, 312],
          ],
          100,
          0.9,
          9,
        ],
        [
          [
            [332, 384],
            [350, 367],
            [370, 373],
            [380, 388],
            [404, 392],
          ],
          77,
          0.77,
          12,
        ],
        [
          [
            [99, 447],
            [128, 414],
            [151, 409],
            [171, 417],
            [183, 411],
          ],
          78,
          0.8,
          -18,
        ],
        [
          [
            [229, 446],
            [250, 428],
            [268, 431],
            [280, 449],
            [300, 453],
          ],
          85,
          0.61,
          8,
        ],
        [
          [
            [380, 459],
            [399, 444],
            [415, 447],
            [428, 462],
            [451, 467],
          ],
          78,
          0.72,
          14,
        ],
      ],
    },
  },
  // shoulder at right, separated by river of cloud
  {
    r: [
      [
        [439, 459],
        [423, 508],
        [391, 591],
        [390, 760],
      ],
      [
        [464, 398],
        [461, 469],
        [456, 576],
        [464, 760],
      ],
      [
        [495, 342],
        [494, 430],
        [472, 546],
        [513, 760],
      ],
      [
        [529, 307],
        [526, 386],
        [532, 520],
        [560, 760],
      ],
      [
        [560, 323],
        [573, 406],
        [578, 542],
        [622, 760],
      ],
      [
        [598, 362],
        [612, 435],
        [640, 562],
        [696, 760],
      ],
      [
        [647, 411],
        [665, 479],
        [718, 591],
        [760, 760],
      ],
      [
        [714, 474],
        [729, 529],
        [796, 650],
        [849, 760],
      ],
    ],
    o: {
      seed: 271,
      strength: 0.55,
      fade: 1,
      shade: [0.38, 0.62, 0.18, 0.69, 0.29, 0.48, 0.2],
    },
  },
  // near rolling spur, interrupts the wall and gives a substantial rocky base.
  {
    r: [
      [
        [0, 580],
        [0, 635],
        [0, 714],
        [0, 799],
      ],
      [
        [40, 540],
        [42, 588],
        [20, 687],
        [26, 799],
      ],
      [
        [77, 493],
        [70, 560],
        [78, 685],
        [91, 799],
      ],
      [
        [112, 469],
        [119, 524],
        [103, 640],
        [140, 799],
      ],
      [
        [143, 481],
        [154, 550],
        [161, 668],
        [193, 799],
      ],
      [
        [184, 461],
        [181, 526],
        [211, 649],
        [246, 799],
      ],
      [
        [219, 492],
        [236, 550],
        [247, 677],
        [305, 799],
      ],
      [
        [281, 545],
        [301, 598],
        [329, 710],
        [393, 799],
      ],
      [
        [340, 593],
        [373, 651],
        [412, 730],
        [478, 799],
      ],
    ],
    o: {
      seed: 371,
      strength: 0.79,
      fade: 0.38,
      shade: [0.57, 0.22, 0.72, 0.28, 0.65, 0.39, 0.25, 0.17],
      ledges: [
        [
          [
            [35, 558],
            [58, 542],
            [79, 538],
            [92, 548],
            [114, 547],
          ],
          61,
          0.8,
          -9,
        ],
        [
          [
            [101, 503],
            [117, 489],
            [134, 493],
            [148, 509],
            [163, 506],
          ],
          61,
          0.9,
          -10,
        ],
        [
          [
            [153, 559],
            [172, 534],
            [190, 538],
            [207, 553],
            [226, 553],
          ],
          90,
          0.83,
          8,
        ],
        [
          [
            [61, 637],
            [82, 614],
            [102, 616],
            [119, 630],
            [136, 636],
          ],
          62,
          0.62,
          -9,
        ],
        [
          [
            [204, 614],
            [221, 597],
            [239, 597],
            [259, 613],
            [275, 622],
          ],
          72,
          0.72,
          12,
        ],
      ],
    },
  },
  {
    r: [
      [
        [400, 672],
        [376, 713],
        [360, 760],
        [355, 799],
      ],
      [
        [452, 632],
        [432, 688],
        [432, 747],
        [425, 799],
      ],
      [
        [496, 578],
        [478, 636],
        [486, 722],
        [494, 799],
      ],
      [
        [529, 555],
        [523, 620],
        [531, 721],
        [544, 799],
      ],
      [
        [564, 571],
        [579, 639],
        [591, 730],
        [626, 799],
      ],
      [
        [609, 609],
        [624, 671],
        [662, 745],
        [700, 799],
      ],
      [
        [672, 655],
        [715, 711],
        [744, 763],
        [808, 799],
      ],
    ],
    o: {
      seed: 811,
      strength: 0.72,
      fade: 0.87,
      shade: [0.36, 0.55, 0.19, 0.7, 0.26, 0.16],
      ledges: [
        [
          [
            [467, 633],
            [484, 608],
            [498, 604],
            [519, 617],
            [529, 617],
          ],
          70,
          0.84,
          -7,
        ],
        [
          [
            [534, 595],
            [553, 584],
            [571, 600],
            [589, 610],
          ],
          67,
          0.85,
          11,
        ],
        [
          [
            [548, 673],
            [566, 650],
            [588, 657],
            [612, 671],
          ],
          67,
          0.7,
          12,
        ],
      ],
    },
  },
];
function tree(c, x, y, h, lean, seed, alpha = 1) {
  let r = rng(seed);
  const p = (t) => [
    x + lean * t + Math.sin(t * 5 + seed) * h * 0.07 * t,
    y - h * t,
  ];
  let pts = Array.from({ length: 17 }, (_, i) => p(i / 16));
  stroke(c, pts, h * 0.082, 0.95 * alpha, r, 0.45);
  for (let j = 0; j < 8; j++) {
    let t = 0.25 + j * 0.089 + (r() - 0.5) * 0.08,
      base = p(t),
      side = (j + seed) % 3 === 0 ? 1 : -1,
      ext = h * (0.43 * (1 - t) + 0.09) * (0.65 + r() * 0.55),
      end = [base[0] + side * ext, base[1] - h * (0.06 + r() * 0.1)];
    let br = [
      base,
      [base[0] + side * ext * 0.36, base[1] - h * 0.06],
      [base[0] + side * ext * 0.73, end[1] + h * 0.018],
      end,
    ];
    stroke(c, br, h * 0.022 * (1 - t * 0.5), 0.65 * alpha, r, 0.48);
    for (let z = 0; z < 4; z++) {
      let f = 0.34 + z * 0.18,
        cx = lerp(base[0], end[0], f),
        cy = lerp(base[1], end[1], f) - h * 0.028;
      let rx = h * (0.1 + r() * 0.072) * (1 - t * 0.35);
      for (let k = 0; k < 32; k++) {
        let angle = r() * PI * 2,
          rad = Math.sqrt(r()),
          xx = cx + Math.cos(angle) * rad * rx,
          yy = cy + Math.sin(angle) * rad * rx * 0.43;
        let a = 0.28 + r() * 0.62;
        stroke(
          c,
          [
            [xx - 1, yy + 1],
            [xx, yy],
            [xx + (r() - 0.5) * h * 0.065, yy - h * (0.014 + r() * 0.027)],
          ],
          0.7 + r() * h * 0.013,
          a * alpha,
          r,
          0.6,
        );
      }
    }
  }
  let top = p(1);
  for (let k = 0; k < 22; k++) {
    let xx = top[0] + (r() - 0.5) * h * 0.15,
      yy = top[1] + r() * h * 0.1;
    stroke(
      c,
      [
        [xx, yy + 2],
        [xx + (r() - 0.5) * h * 0.04, yy - h * 0.027],
      ],
      0.8,
      0.48 * alpha,
      r,
      0.6,
    );
  }
}
function scrub(c, x, y, spread, seed, a) {
  let r = rng(seed);
  for (let j = 0; j < 28; j++) {
    let xx = x + (r() - 0.5) * spread,
      yy = y + (r() - 0.5) * spread * 0.24,
      h = 2 + r() * 6;
    stroke(
      c,
      [
        [xx, yy],
        [xx + (r() - 0.5) * 4, yy - h * 0.65],
        [xx + (r() - 0.5) * 4, yy - h],
      ],
      0.8 + r() * 2.4,
      a * (0.22 + r() * 0.65),
      r,
      0.7,
    );
  }
}
// Ink foliage clusters: a connected grove makes the crest readable as a landscape at small scale.
function grove(c, x, y, spread, h, seed, a) {
  let r = rng(seed);
  for (let j = 0; j < Math.max(4, spread * 0.85); j++) {
    let u = r(),
      xx = x + (u - 0.5) * spread,
      yy = y + (r() - 0.5) * h * 0.3 + Math.abs(u - 0.5) * h * 0.25,
      hh = h * (0.42 + r() * 0.58),
      ww = hh * (0.27 + r() * 0.2);
    stroke(
      c,
      [
        [xx, yy + 2],
        [xx + (r() - 0.5) * 2, yy - hh * 0.46],
        [xx + (r() - 0.5) * 2, yy - hh],
      ],
      0.45 + hh * 0.04,
      a * 0.6,
      r,
      0.7,
    );
    for (let k = 0; k < 5; k++) {
      let t = k / 5,
        px = xx + (r() - 0.5) * ww,
        py = yy - hh * (0.42 + t * 0.54);
      let rad = ww * (1 - t * 0.55);
      for (let l = 0; l < 5; l++) {
        let q = r() * PI * 2,
          rx = rad * Math.sqrt(r()),
          sx = px + Math.cos(q) * rx,
          sy = py + Math.sin(q) * rx * 0.5;
        stroke(
          c,
          [
            [sx - 1, sy + 0.5],
            [sx, sy],
            [sx + (r() - 0.5) * 2, sy - 1.2],
          ],
          0.75 + r() * 1.7,
          a * (0.2 + r() * 0.5),
          r,
          0.62,
        );
      }
    }
  }
}
function eraseMist(c, x, y, rx, ry, a) {
  c.save();
  c.globalCompositeOperation = "destination-out";
  c.translate(x, y);
  c.scale(rx, ry);
  let g = c.createRadialGradient(0, 0, 0, 0, 0, 1);
  g.addColorStop(0, `rgba(0,0,0,${a})`);
  g.addColorStop(0.42, `rgba(0,0,0,${a * 0.76})`);
  g.addColorStop(1, "rgba(0,0,0,0)");
  c.fillStyle = g;
  c.fillRect(-1, -1, 2, 2);
  c.restore();
}
export function paintMountain() {
  const layer = make(),
    c = layer.getContext("2d");
  c.clearRect(0, 0, AW, AH);
  scene.forEach((m, i) => {
    mountain(c, m.r, m.o);
    if (i === 1) {
      eraseMist(c, 360, 455, 470, 78, 0.52);
    }
    if (i === 3) {
      // rock crown vegetation in uneven clusters, and recess between main and shoulder
      [
        [209, 189, 28],
        [242, 155, 22],
        [274, 161, 22],
        [306, 155, 30],
        [341, 199, 22],
        [176, 242, 19],
        [363, 250, 27],
        [253, 162, 17],
        [319, 171, 17],
      ].forEach((p, j) => scrub(c, ...p, 800 + j, 0.52));
      [
        [232, 160, 18, 8],
        [254, 157, 18, 10],
        [281, 163, 18, 7],
        [306, 156, 22, 9],
        [327, 177, 17, 8],
        [350, 218, 12, 7],
      ].forEach((p, j) => grove(c, ...p, 927 + j, 0.58));
      eraseMist(c, 348, 513, 350, 78, 0.48);
      eraseMist(c, 552, 404, 105, 75, 0.25);
    }
    if (i === 4) {
      eraseMist(c, 459, 558, 450, 84, 0.68);
      eraseMist(c, 689, 478, 170, 58, 0.4);
    }
  });
  // near pines have weight, smaller distant crowns on the ledges give scale.
  [
    [102, 481, 44, -9, 31, 0.83],
    [137, 489, 30, 7, 32, 0.65],
    [179, 469, 62, -13, 34, 0.9],
    [212, 498, 46, 10, 35, 0.72],
    [64, 535, 35, -6, 38, 0.7],
    [247, 524, 22, -3, 39, 0.52],
    [517, 578, 59, -16, 41, 0.8],
    [548, 575, 45, 10, 42, 0.72],
    [491, 604, 32, 8, 44, 0.63],
    [579, 607, 23, -4, 43, 0.48],
  ].forEach((p) => tree(c, ...p));
  [
    [136, 326, 12, 4, 55, 0.45],
    [159, 285, 11, -2, 56, 0.4],
    [207, 186, 11, 1, 58, 0.5],
    [288, 171, 9, -2, 59, 0.5],
    [442, 326, 16, -3, 61, 0.45],
    [528, 309, 13, -3, 63, 0.4],
  ].forEach((p) => tree(c, ...p));
  [
    [75, 498, 24],
    [110, 471, 24],
    [138, 482, 20],
    [182, 461, 26],
    [212, 492, 20],
    [58, 526, 23],
    [516, 563, 22],
    [546, 567, 19],
    [563, 578, 25],
    [485, 593, 19],
  ].forEach((p, j) => scrub(c, ...p, 512 + j, 0.63));
  [
    [96, 486, 17, 13],
    [121, 473, 21, 15],
    [146, 488, 20, 13],
    [174, 465, 22, 16],
    [201, 481, 18, 12],
    [226, 504, 16, 11],
    [518, 564, 19, 15],
    [547, 567, 18, 12],
    [566, 578, 19, 13],
  ].forEach((p, j) => grove(c, ...p, 732 + j, 0.66));
  // creek is negative space cutting into the lower cliff, not an opaque white line.
  c.save();
  c.globalCompositeOperation = "destination-out";
  let r = rng(99);
  for (let i = 0; i < 22; i++) {
    let t = i / 21,
      x = 357 + 27 * t + 9 * Math.sin(t * 5),
      y = 284 + t * 213;
    let g = c.createRadialGradient(x, y, 0, x, y, 8 + t * 9);
    g.addColorStop(0, `rgba(0,0,0,${0.08 + r() * 0.06})`);
    g.addColorStop(1, "rgba(0,0,0,0)");
    c.fillStyle = g;
    c.fillRect(x - 25, y - 25, 50, 50);
  }
  c.restore();
  // distant birds, minimal scale cues.
  r = rng(812);
  for (let i = 0; i < 5; i++) {
    let x = 613 + i * 19,
      y = 357 - i * 8 + Math.sin(i * 2) * 9,
      w = 3 + r() * 2;
    c.beginPath();
    c.moveTo(x - w, y - 1);
    c.quadraticCurveTo(x - w * 0.45, y - w * 0.75, x, y);
    c.quadraticCurveTo(x + w * 0.5, y - w * 0.8, x + w * 1.2, y - 1);
    c.lineWidth = 0.9;
    c.strokeStyle = ink(0.42);
    c.stroke();
  }
  // keep right edge open and foot soft for use as background.
  c.save();
  c.globalCompositeOperation = "destination-in";
  let grad = c.createLinearGradient(0, 0, AW, 0);
  grad.addColorStop(0, "#000");
  grad.addColorStop(0.55, "#000");
  grad.addColorStop(0.84, "#0000");
  grad.addColorStop(1, "#0000");
  c.fillStyle = grad;
  c.fillRect(0, 0, AW, AH);
  c.restore();
  eraseMist(c, 225, 435, 280, 38, 0.25);
  eraseMist(c, 403, 522, 350, 49, 0.5);
  eraseMist(c, 620, 474, 230, 43, 0.47);
  return layer;
}
