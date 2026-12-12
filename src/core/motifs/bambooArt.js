import { add, at, clamp, lerp, smooth, strokes } from './bambooModel.js';

function pressure(s, t) {
  switch (s.kind) {
    case 'leaf': {
      const k = s.peak;
      // 入纸急，提锋缓；按笔位置和偏锋量分别控制叶腹与背面。
      return t < k
        ? 0.045 + 0.955 * Math.pow(Math.sin(((t / k) * Math.PI) / 2), 0.64 + s.peak * 0.58)
        : Math.pow(Math.cos((((t - k) / (1 - k)) * Math.PI) / 2), 1.13 + s.dry * 0.68);
    }
    case 'shaft':
      return lerp(1, s.tip, t) * (0.87 + 0.17 * Math.pow(Math.abs(2 * t - 1), 3));
    case 'branch':
      return lerp(1, s.tip, t) * (0.9 + 0.45 * Math.exp(-t * 18) + 0.14 * Math.sin(t * 9));
    case 'joint':
      return 0.15 + 0.9 * Math.pow(Math.sin(Math.PI * t), 0.55);
  }
}
function hash(x, y, z) {
  let n = (Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(z, 1446648777)) | 0;
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
}
function noise(x, y, z) {
  const i = Math.floor(x),
    j = Math.floor(y),
    u = smooth(x - i),
    v = smooth(y - j);
  return lerp(
    lerp(hash(i, j, z), hash(i + 1, j, z), u),
    lerp(hash(i, j + 1, z), hash(i + 1, j + 1, z), u),
    v,
  );
}
function seedOf(id) {
  let n = 5381;
  for (const ch of id) n = Math.imul(n, 33) ^ ch.charCodeAt(0);
  return n;
}
const palettes = [
  {
    ink: [24, 26, 25],
    wash: [84, 76, 65],
    axis: ['#324843', '#883524', '#607f70', '#c17c4e'],
    gain: 1,
  },
  {
    ink: [230, 231, 212],
    wash: [155, 180, 179],
    axis: ['#a4d5c7', '#ffad80', '#c5ccad', '#ffcd8c'],
    gain: 0.87,
  },
];
// 每个截面按中轴切线取法向。用同一组截面计算轮廓及沿毛笔运动的纤维。
function section(s, t) {
  const p = at(s, t);
  const dx = lerp(s.c[0] - s.a[0], s.b[0] - s.c[0], t),
    dy = lerp(s.c[1] - s.a[1], s.b[1] - s.c[1], t);
  const len = Math.hypot(dx, dy) || 1;
  const radius = s.width * 0.5 * pressure(s, t);
  const bias = s.kind === 'leaf' ? s.side * Math.sin(t * Math.PI * 1.6) : 0;
  return { p, n: [-dy / len, dx / len], radius, bias };
}
function edge({ p, n, radius, bias }, u) {
  const d = radius * (u + bias);
  return [p[0] + d * n[0], p[1] + d * n[1]];
}
function skeleton(ctx, s, pal, scale) {
  const tone = { shaft: 0, branch: 1, leaf: 2, joint: 3 }[s.kind];
  ctx.strokeStyle = pal.axis[tone];
  ctx.fillStyle = pal.axis[1];
  ctx.lineWidth = Math.max(0.85 / scale, s.kind === 'shaft' ? 2.4 : s.kind === 'branch' ? 1.35 : 0.7);
  ctx.globalAlpha = s.depth < 2 ? 0.52 : 0.93;
  ctx.beginPath();
  ctx.moveTo(...s.a);
  ctx.quadraticCurveTo(...s.c, ...s.b);
  ctx.stroke();
  if (s.kind === 'branch' || s.kind === 'shaft' || s.kind === 'leaf') {
    const r = (s.kind === 'shaft' ? 3.8 : s.kind === 'branch' ? 2.35 : 1.15) / Math.sqrt(scale);
    ctx.beginPath();
    ctx.arc(...s.a, r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}
function bounds(s) {
  if (s.kind !== 'shaft') return [0, 1];
  const length = Math.hypot(s.b[0] - s.a[0], s.b[1] - s.a[1]);
  return [(s.width * 0.15 + 1.4) / length, 1 - (s.width * s.tip * 0.05 + 1.5) / length];
}
function contour(ctx, s, pal, scale) {
  const [start, end] = bounds(s);
  const parts = Array.from({ length: 49 }, (_, i) => section(s, lerp(start, end, i / 48)));
  ctx.beginPath();
  for (const u of [-1, 1]) {
    for (const cut of parts) ctx.lineTo(...edge(cut, u));
    parts.reverse();
  }
  ctx.closePath();
  ctx.strokeStyle = pal.axis[0];
  ctx.fillStyle = pal.axis[2];
  ctx.globalAlpha = s.depth < 2 ? 0.095 : 0.17;
  ctx.fill();
  ctx.globalAlpha = s.depth < 2 ? 0.46 : 0.91;
  ctx.lineWidth = 0.84 / scale;
  ctx.stroke();
  ctx.globalAlpha = 1;
}

// 在每一笔自己的透明画布上铺色和抽丝，避免飞白擦掉背后的竹叶。
class InkBrush {
  constructor() {
    this.tile = document.createElement('canvas');
    this.ctx = this.tile.getContext('2d', { willReadFrequently: true });
  }
  paint(dst, s, pal, scale, moving) {
    const seed = seedOf(s.id),
      rand = (i) => hash(i, 71, seed);
    const shaft = s.kind === 'shaft',
      leaf = s.kind === 'leaf',
      joint = s.kind === 'joint';
    const [lo, hi] = bounds(s);
    const length =
      Math.hypot(s.a[0] - s.c[0], s.a[1] - s.c[1]) + Math.hypot(s.b[0] - s.c[0], s.b[1] - s.c[1]);
    const samples = Math.max(12, Math.ceil(length * 1.25));
    const sections = [];
    const dry = shaft ? 0.75 : leaf ? s.dry : 0.25;
    const bleed = shaft ? 0.45 : leaf ? 0.36 : 0.23;
    let x0 = Infinity,
      y0 = Infinity,
      x1 = -Infinity,
      y1 = -Infinity;
    for (let i = 0; i <= samples; i++) {
      const t = lerp(lo, hi, i / samples),
        cut = section(s, t);
      const rough =
        (noise(i * 0.26, 3, seed) - 0.5) * 0.085 +
        (rand(i + 900) - 0.5) * 0.062 +
        (noise(i * 0.063, 5, seed) - 0.5) * (shaft ? 0.055 : 0.22);
      cut.radius *= 1 + rough + (joint ? 0.23 * (rand(i) - 0.5) : 0);
      if (leaf) {
        // 收笔时笔锋有时先侧转再放开，叶背会在转折处短暂变窄。
        const fold = Math.exp(-(((t - 0.46 - 0.22 * rand(56)) / 0.11) ** 2));
        cut.radius *= 1 - 0.34 * fold * rand(54);
        cut.bias += fold * s.side * 1.6;
      }
      cut.bias += (noise(i * 0.24, 4, seed) - 0.5) * 0.065;
      if (!shaft) {
        const kink = (noise(t * 5, 12, seed) - 0.5) * Math.min(3.6, length * 0.055) * Math.sin(t * Math.PI);
        cut.p = add(cut.p, [kink * cut.n[0], kink * cut.n[1]]);
      }
      cut.p[0] += (noise(i * 0.3, 6, seed) - 0.5) * bleed;
      cut.p[1] += (noise(i * 0.35, 8, seed) - 0.5) * bleed;
      sections.push(cut);
      const [x, y] = cut.p,
        r = cut.radius * 1.6 + 3;
      x0 = Math.min(x0, x - r);
      x1 = Math.max(x1, x + r);
      y0 = Math.min(y0, y - r);
      y1 = Math.max(y1, y + r);
    }
    const k = Math.max(1.6, scale),
      width = Math.ceil((x1 - x0) * k),
      height = Math.ceil((y1 - y0) * k);
    const c = this.ctx,
      tile = this.tile;
    if (tile.width < width) tile.width = Math.ceil(width / 128) * 128;
    if (tile.height < height) tile.height = Math.ceil(height / 128) * 128;
    c.resetTransform();
    c.clearRect(0, 0, tile.width, tile.height);
    c.setTransform(k, 0, 0, k, -x0 * k, -y0 * k);
    const color = (a, wash = 0) => {
      const rgb = pal.ink.map((v, i) => Math.round(lerp(v, pal.wash[i], wash)));
      return 'rgba(' + rgb.join(',') + ',' + clamp(a) + ')';
    };
    function band(u, v) {
      c.beginPath();
      for (let i = 0; i <= samples; i++) c.lineTo(...edge(sections[i], u));
      for (let i = samples; i >= 0; i--) c.lineTo(...edge(sections[i], v));
      c.closePath();
    }
    // 湿润边缘及笔腹。竿身两端积墨，叶腹先浓后枯。
    band(-1, 1);
    c.lineWidth = bleed * 2.8;
    c.strokeStyle = color(0.09, 0.5);
    c.stroke();
    const grad = c.createLinearGradient(...s.a, ...s.b);
    const stop = (t, a) => grad.addColorStop(t, color(a, 0.34 * (1 - a)));
    if (shaft) {
      stop(0, 0.94 * s.wet);
      stop(0.12, 0.83 * s.wet);
      stop(0.32, 0.57);
      stop(0.52, 0.36);
      stop(0.69, 0.4);
      stop(0.88, 0.8 * s.endWet);
      stop(1, 0.98 * s.endWet);
    } else if (leaf) {
      stop(0, 0.94);
      stop(0.16, 0.92);
      stop(0.36, 0.86);
      stop(0.54, 0.71 - dry * 0.18);
      stop(0.72, 0.7 - dry * 0.66);
      stop(0.84, 0.66 - dry * 0.68);
      stop(1, 0.89);
    } else {
      stop(0, 0.96);
      stop(0.28, 0.82);
      stop(0.63, joint ? 0.94 : 0.32);
      stop(1, joint ? 0.92 : 0.71);
    }
    c.fillStyle = grad;
    c.fill();
    // 侧锋承墨不均。每一束毫沿中轴行进，自然并拢或分叉。
    if (shaft || leaf) {
      band(-1, -0.38 + rand(22) * 0.42);
      c.fillStyle = color(shaft ? 0.14 : 0.13);
      c.fill();
    }
    const count = Math.ceil(s.width * (shaft ? 1.5 : 1.35)) + 3;
    for (let j = 0; j < count; j++) {
      const r = (i) => hash(j, i, seed);
      const u = r(1) * 2.13 - 1.065,
        lift = r(2) < (shaft ? 0.57 : dry * 0.86);
      const from = shaft ? 0.16 + r(3) * 0.52 : Math.pow(r(3), 1.28) * 0.96;
      const to = Math.min(1, from + 0.034 + r(4) * (shaft ? 0.35 : 0.32));
      c.beginPath();
      for (let i = Math.floor(samples * from); i <= Math.ceil(samples * to); i++) {
        const v = u + 0.06 * (noise(i * 0.05, j, seed) - 0.5) + (0.045 * (r(5) - 0.5) * i) / samples;
        const p = edge(sections[i], v);
        if (lift && leaf && i > samples * 0.55) {
          const split = (i / samples - 0.55) * s.width * 0.12 * (r(6) - 0.5);
          p[0] += sections[i].n[0] * split;
          p[1] += sections[i].n[1] * split;
        }
        c.lineTo(...p);
      }
      c.globalCompositeOperation = lift ? 'destination-out' : 'source-over';
      c.lineWidth = (leaf ? 0.23 : shaft ? 0.32 : 0.16) + r(7) ** 3 * (shaft ? 1.45 : 0.85);
      c.strokeStyle = color(lift ? 0.12 + 0.47 * r(8) : 0.07 + 0.23 * r(8));
      c.stroke();
    }
    c.globalCompositeOperation = 'source-over';
    // 断续的毫痕与落墨点集中在运笔轨迹内，浓叶的收锋保留细丝。
    const flecks = length * s.width * (shaft ? 0.2 : 0.14);
    for (let j = 0; j < flecks; j++) {
      const t = hash(j, 43, seed),
        u = hash(j, 44, seed) * 2.15 - 1.075;
      const i = Math.floor(t * samples),
        p = edge(sections[i], u);
      const q = edge(sections[Math.min(samples, i + 1 + Math.floor(hash(j, 41, seed) * 3))], u);
      const lift = hash(j, 37, seed) < 0.46;
      c.globalCompositeOperation = lift ? 'destination-out' : 'source-over';
      c.strokeStyle = color(0.07 + hash(j, 39, seed) * 0.37);
      c.lineWidth = 0.22 + hash(j, 40, seed) * 0.74;
      c.beginPath();
      c.moveTo(...p);
      c.lineTo(...q);
      c.stroke();
    }
    c.globalCompositeOperation = 'source-over';
    // 渗墨在同一束毫内相关。顺笔投影给出行程，局部横向距离控制断丝。
    if (length > 7) {
      const data = c.getImageData(0, 0, width, height),
        rgba = data.data;
      const dx = s.b[0] - s.a[0],
        dy = s.b[1] - s.a[1],
        len = Math.hypot(dx, dy) || 1;
      const ux = dx / len,
        uy = dy / len;
      for (let i = 3; i < rgba.length; i += 4) {
        if (!rgba[i]) continue;
        const px = ((i >> 2) % width) / k + x0 - s.a[0],
          py = Math.floor((i >> 2) / width) / k + y0 - s.a[1];
        const travel = px * ux + py * uy,
          t = clamp(travel / len);
        const spine = at(s, t),
          across = (px + s.a[0] - spine[0]) * uy - (py + s.a[1] - spine[1]) * ux;
        const wet = noise(travel * 0.09, across * 0.16, seed + 43);
        const fibre = noise(travel * 0.082, across * 1.2, seed + 88);
        const speck = noise(travel * 0.79, across * 0.62, seed + 5);
        const finish = leaf ? smooth((t - 0.35) * 2) : shaft ? 0.6 * Math.sin(t * Math.PI) : 0.52;
        const broken = smooth((fibre * 0.54 + wet * 0.27 + speck * 0.19 - 0.39) * 5);
        const pigment = (0.66 + 0.53 * wet + 0.13 * speck) * (1 - (1 - broken) * finish * (0.46 + dry * 0.7));
        rgba[i] *= pigment;
      }
      c.putImageData(data, 0, 0);
    }
    const opacity = clamp(s.ink * pal.gain);
    if (moving) {
      const image = document.createElement('canvas');
      image.width = width;
      image.height = height;
      image.getContext('2d').drawImage(tile, 0, 0);
      return { image, x: x0, y: y0, w: width / k, h: height / k, opacity, root: s.a, tip: s.b, seed: hash(3, 1, seed) };
    }
    dst.globalAlpha = opacity;
    dst.drawImage(tile, 0, 0, width, height, x0, y0, width / k, height / k);
    dst.globalAlpha = 1;
  }
}

// 只挑外缘的长叶。每叶以自身的落笔点为轴，固定枝与其余叶共用一张底稿。
const looseLeaves = new Set([
  'crest-0',
  'distance-0',
  'crown-0',
  'cross-0',
  'shadowTop-2',
  'great-1',
  'flag-0',
  'fall-0',
  'lower-0',
  'plume-1',
  'haze-0',
]);

export const crop = { width: 760, height: 785, top: 95 };
const cache = new Map();

export async function bambooArt(mode, dark, k, signal) {
  // 首页沿用 V3 笔刷的最低采样率。近观分档，避免拖动窗口时反复生成笔触。
  const key = [mode, dark, k].join('/');
  if (cache.has(key)) return cache.get(key);

  const base = document.createElement('canvas');
  base.width = crop.width * k;
  base.height = crop.height * k;
  const ctx = base.getContext('2d');
  ctx.setTransform(k, 0, 0, k, 0, -crop.top * k);
  const pal = palettes[+dark];
  const leaves = [];
  const brush = new InkBrush();
  // 首次落墨分批让出主线程。切换画法或销毁后，丢弃未完成的底稿。
  let deadline = performance.now() + 7;
  for (const s of strokes) {
    if (performance.now() >= deadline) {
      if (globalThis.scheduler?.yield) await globalThis.scheduler.yield();
      else await new Promise((resolve) => setTimeout(resolve, 0));
      if (signal.aborted) return;
      deadline = performance.now() + 7;
    }
    if (mode === 'axis') skeleton(ctx, s, pal, 1);
    else if (mode === 'shape') contour(ctx, s, pal, 1);
    else {
      const leaf = brush.paint(ctx, s, pal, k, looseLeaves.has(s.id));
      if (leaf) leaves.push(leaf);
    }
  }
  if (mode === 'ink') {
    ctx.globalCompositeOperation = 'destination-out';
    const mist = ctx.createLinearGradient(0, 762, 0, 872);
    mist.addColorStop(0, '#0000');
    mist.addColorStop(0.65, '#0005');
    mist.addColorStop(1, '#000');
    ctx.fillStyle = mist;
    ctx.fillRect(-60, 762, 875, 150);
  }
  const art = { base, leaves };
  if (cache.size >= 2) cache.delete(cache.keys().next().value);
  cache.set(key, art);
  return art;
}
