import { noise, randomFor, TAU } from './plumModel.js';
import { stacked } from '../sceneLayout';
import { surface, line, dot, contour } from './lotusRainArt.js';

// 山脊、山脚分别落在同一条水线上方。只画两岸的低对比度侧景，中间留给首页。
function ridge(c, p, r, x, y, w, h, seed, weight) {
  const crest = [];
  for (let i = -w; i <= w; i++) {
    const u = i / w,
      a = 1 - Math.abs(u);
    const rough = (noise(i * 0.034, 0, seed) - 0.5) * 0.34 + (noise(i * 0.16, 0, seed) - 0.5) * 0.085;
    const lift = a ** 1.5 * (1 + rough) + 0.12 * Math.sin(12 * u) * a;
    crest.push([x + i, y - h * lift + r() * 2]);
  }
  c.save();
  const path = contour([...crest, [x + w, y + 26], [x - w, y + 26]]);
  c.clip(path);
  const g = c.createLinearGradient(x, y - h, x - 6, y + 5);
  // 夜山将墨色留在山腹，山脊只露出淡淡的起伏。
  g.addColorStop(0, p.night ? p.vein + '99' : p.vein);
  g.addColorStop(0.58, p.leaf + (p.night ? '68' : '45'));
  g.addColorStop(1, p.leaf + '00');
  c.globalAlpha = weight;
  c.fillStyle = g;
  c.fill(path);
  for (let j = 0; j < 850; j++) {
    const [a, b] = crest[Math.floor(r() * crest.length)];
    const depth = r() ** 1.5;
    dot(
      c,
      a,
      b + depth * (y - b),
      3 + r() * 17,
      1 + r() * 9,
      j % 3 ? p.vein : p.paper,
      weight * (1 - depth) * (p.night ? 0.14 : 0.34) * r() * Math.max(0, Math.min(1, (y - b) / 37)),
      r() - 0.4,
    );
  }
  c.restore();
  for (let i = 0; i < crest.length; i += 2) {
    const [a, b] = crest[i];
    dot(c, a, b + 2, 2 + r() * 5, 1 + r() * 5, p.leaf, (weight * (p.night ? 0.17 : 0.38) * Math.max(0, y - b)) / h);
    if (i % 4 === 0)
      dot(
        c,
        a,
        b + r() * 36,
        3 + r() * 14,
        2 + r() * 10,
        p.leaf,
        (weight * r() * (p.night ? 0.21 : 0.37) * Math.max(0, y - b)) / h,
      );
  }
}

function grove(c, p, r) {
  const base = 365;
  const bark = p.night ? p.water : p.vein;
  // 点苔与碎墨连成低岸，树冠疏处露出细枝。
  for (let i = 0; i < 380; i++) {
    const x = r() * 335 + 142,
      height = Math.sin(((x - 142) / 335) * Math.PI);
    dot(c, x, base - r() * 23 * height, 4 + r() * 26, 1 + r() * 10, p.leaf, 0.055 * r(), r() - 0.5);
  }
  for (const [x, h, lean] of [
    [223, 36, -11],
    [256, 46, 4],
    [294, 68, -24],
    [322, 42, 12],
    [339, 52, 6],
    [365, 82, 13],
    [378, 60, -7],
    [415, 35, 9],
  ]) {
    const tip = x + lean;
    line(
      c,
      [
        [x, base],
        [x + lean * 0.21, base - h * 0.39],
        [tip, base - h],
      ],
      1.25,
      bark,
      p.night ? 0.19 : 0.28,
    );
    for (let i = 0; i < 11; i++) {
      const side = i % 2 ? 1 : -1,
        u = r() * 0.56 + 0.4;
      const bx = x + lean * u,
        by = base - u * h,
        ex = bx + side * (0.09 + r() * 0.33) * h,
        ey = by - r() * 11;
      line(
        c,
        [
          [bx, by + 7],
          [bx * 0.5 + ex * 0.5, ey + 3],
          [ex, ey],
        ],
        0.73,
        bark,
        p.night ? 0.11 : 0.16,
      );
      for (let j = 0; j < 23; j++) {
        const a = r() * TAU,
          d = r() * h * 0.24;
        dot(
          c,
          ex + Math.cos(a) * d,
          ey + Math.sin(a) * d * 0.42,
          1 + r() * 4,
          0.7 + r() * 2.2,
          j % 6 ? bark : p.paper,
          r() * (p.night ? 0.085 : 0.124),
          r() - 0.5,
        );
      }
    }
    for (let j = 0; j < 68; j++) {
      const d = r() * h * 0.76;
      dot(
        c,
        x + (lean * d) / h + Math.sin(0.45 * d) * 6 + r() * 21 - 10,
        base + 5 + d,
        2 + r() * 12,
        r() * 2.4,
        p.water,
        0.038 * r(),
      );
    }
  }
  for (let i = 0; i < 116; i++) {
    const x = 125 + r() * 359;
    dot(
      c,
      x,
      base + 2 + r() ** 2 * 45,
      6 + r() * 88,
      0.38 + r() * 1.6,
      i % 4 ? p.light : p.vein,
      r() * (p.night ? 0.043 : 0.14),
    );
  }
}

function shore(p, right) {
  const c = surface(621, 520, 1),
    r = randomFor('mountains' + right);
  if (right) {
    ridge(c, p, r, 132, 304, 344, 124, 53, 0.107);
    ridge(c, p, r, 275, 289, 241, 79, 57, 0.067);
    ridge(c, p, r, 8, 466, 203, 122, 56, 0.132);
  } else {
    ridge(c, p, r, -36, 193, 303, 147, 73, 0.076);
    ridge(c, p, r, 364, 206, 247, 124, 13, 0.174);
    ridge(c, p, r, 109, 284, 312, 118, 37, 0.161);
    ridge(c, p, r, 176, 294, 162, 60, 17, 0.105);
    ridge(c, p, r, 47, 501, 197, 83, 47, 0.105);
    for (let i = 0; i < 84; i++)
      dot(c, r() * 266, 339 + 10 * r(), r() * 149, r() * 5, p.water, r() * 0.016);
    grove(c, p, r);
  }
  // 水雾切开山脚，最远的墨色隐入纸面。
  const fade = c.createLinearGradient(0, 0, 621, 0);
  fade.addColorStop(0, '#000');
  fade.addColorStop(0.62, '#000');
  fade.addColorStop(1, 'transparent');
  c.globalCompositeOperation = 'destination-in';
  c.fillStyle = fade;
  c.globalAlpha = 1;
  c.fillRect(0, 0, 621, 520);
  return c.canvas;
}

// 只取叶影的宽窄与荷梗的落点，投在不同长度的横笔上，笔间水隙透出纸色。
function reflections(p) {
  const c = surface(760, 154, 1),
    r = randomFor('lotus-shadow');
  for (const [x, y, rx, ry, opacity] of [
    [345, 1, 290, 104, 0.09],
    [552, 19, 164, 71, 0.07],
    [436, 73, 9, 84, 0.35],
    [613, 57, 7, 99, 0.32],
    [182, 86, 74, 38, 0.07],
    [330, 109, 180, 41, 0.043],
  ]) {
    for (let i = 0; i < 285; i++) {
      const v = r(),
        u = (r() - 0.5) * 2;
      const a = x + rx * u * (1 - v * 0.41) + 5 * Math.sin(v * 12);
      const b = y + v * ry;
      // 细梗的倒影笔数集中，用深浅不一的水隙断开，末端比叶影更快隐去。
      const depth = p.night && rx < 12
        ? (1 - v) ** 2 * (0.045 + 0.32 * Math.sin(v * 16 + x) ** 2)
        : (1 - v) * (p.night ? 0.57 : 1);
      dot(
        c,
        a,
        b,
        1 + r() * (rx < 12 ? 9 : 42),
        0.4 + r() * 2.8,
        i % 5 ? p.leaf : p.light,
        opacity * depth * (0.36 + r() * 0.64),
        0.025 * Math.sin(i),
      );
    }
  }
  for (let j = 0; j < 96; j++)
    dot(c, 130 + r() * 510, 44 + r() * 102, r() * 66, r() * 2, p.glint, r() * (p.night ? 0.12 : 0.5));
  return c.canvas;
}

export function landscape(p) {
  return { west: shore(p, false), east: shore(p, true), reflection: reflections(p) };
}

export function drawPondWater(c, art, view, w, h, t) {
  const { west, east, reflection } = art;
  const { lotus, portrait } = view;
  const s = portrait ? Math.min(w / 1210, h / 2020) : Math.min(w / 1700, h / 864);
  const low = !portrait && stacked(w, h);
  // 竖屏先让出顶部题字和试写行，短横屏将树丛收至左边。
  const horizon = portrait ? Math.max(h * 0.63, h * 0.41 + 95 + s * 262) : h * (low ? 0.606 : 0.515);
  c.save();
  c.globalAlpha = portrait || low ? 0.62 : 0.83;
  c.translate(portrait ? -s * 145 : low ? -s * 238 : 0, horizon - 365 * s);
  c.scale(s, s);
  c.drawImage(west, 0, 0);
  c.restore();
  c.save();
  c.globalAlpha = portrait ? 0.54 : 0.66;
  c.translate(w, horizon - 365 * s);
  c.scale(-s, s);
  c.drawImage(east, 0, 0);
  c.restore();
  c.save();
  c.translate(lotus.x, lotus.y);
  c.scale(lotus.scale, lotus.scale);
  for (let y = 0; y < reflection.height; y += 4) {
    const offset = Math.sin(t * 0.79 + y * 0.23) * 4.7 + Math.sin(t * 0.47 - y * 0.38) * 2.9;
    const height = Math.min(4, reflection.height - y);
    c.drawImage(reflection, 0, y, reflection.width, height, 850 + offset, 792 + y, reflection.width, height);
  }
  c.restore();
}
