import {
  resolvePlum,
  PI,
  TAU,
  add,
  sub,
  mul,
  mix,
  clamp,
  smooth,
  unit,
  normal,
  polar,
  deg,
  cubic,
  noise,
  hash,
  randomFor,
  edge,
} from './plumModel.js';

const palettes = [
  {
    ink: [27, 25, 24],
    wash: [101, 89, 78],
    petal: [251, 248, 240],
    pink: ['#df708a', '#f4a5b4', '#ffd5d7', '#fff7ee'],
    rouge: [190, 60, 92],
    gain: 1,
  },
  {
    ink: [225, 224, 205],
    wash: [125, 157, 155],
    petal: [53, 67, 66],
    pink: ['#ae476a', '#da798f', '#f5abb5', '#ffe3d6'],
    rouge: [166, 47, 87],
    gain: 0.89,
  },
];
function trace(c, pts, closed = false) {
  c.beginPath();
  c.moveTo(...pts[0]);
  for (let i = 1; i < pts.length; i++) c.lineTo(...pts[i]);
  if (closed) c.closePath();
}
function line(c, p, w, color) {
  trace(c, p);
  c.lineWidth = w;
  c.strokeStyle = color;
  c.stroke();
}
// 每条枝独占透明小画布。先铺湿墨，再以裂纹、侧锋和飞白切开笔腹，最后合成。
class InkBrush {
  constructor(pal) {
    this.pal = pal;
    this.k = density;
    this.tile = document.createElement('canvas');
    this.c = this.tile.getContext('2d', { willReadFrequently: true });
  }
  color(a, w = 0) {
    return 'rgba(' + mix(this.pal.ink, this.pal.wash, w).map(Math.round).join(',') + ',' + clamp(a) + ')';
  }
  wash(c, p, rx, ry, alpha, angle = 0, w = 0.48) {
    c.save();
    c.translate(...p);
    c.rotate(angle);
    c.scale(rx, ry);
    const g = c.createRadialGradient(0, 0, 0, 0, 0, 1);
    g.addColorStop(0, this.color(alpha, w));
    g.addColorStop(0.56, this.color(alpha * 0.44, w));
    g.addColorStop(1, this.color(0, w));
    c.fillStyle = g;
    c.fillRect(-1, -1, 2, 2);
    c.restore();
  }
  // 毛笔按压、行进、收锋，线身两边分别取样。
  stroke(c, pts, width, alpha, r, wash = 0) {
    if (pts.length < 2) return;
    const a = [],
      b = [];
    for (let i = 0; i < pts.length; i++) {
      const n = normal(unit(sub(pts[Math.min(i + 1, pts.length - 1)], pts[Math.max(0, i - 1)])));
      const t = i / (pts.length - 1);
      const pressure = 0.085 + 0.94 * Math.sin(PI * t ** 0.8);
      const d = width * 0.5 * pressure;
      a.push(add(pts[i], mul(n, d * (0.48 + r()))));
      b.push(add(pts[i], mul(n, -d * (0.57 + r()))));
    }
    trace(c, a.concat(b.reverse()), true);
    c.fillStyle = this.color(alpha, wash);
    c.fill();
  }
  dot(c, p, rx, ry, a, angle, r) {
    const v = polar(angle),
      n = normal(v),
      pts = [];
    for (let i = 0; i < 14; i++) {
      const t = (TAU * i) / 14;
      pts.push(
        add(
          p,
          add(
            mul(v, rx * Math.cos(t) * (0.74 + 0.53 * r())),
            mul(n, ry * Math.sin(t) * (0.71 + 0.61 * r())),
          ),
        ),
      );
    }
    trace(c, pts, true);
    c.fillStyle = this.color(a);
    c.fill();
  }
  *wood(dst, b) {
    const c = this.c,
      K = this.k,
      r = randomFor(b.id),
      S = b.sections,
      N = S.length;
    const old = b.wood === 'old',
      aged = b.wood === 'aged',
      dry = old ? 1 : aged ? 0.62 : 0.23;
    const xs = b.outline.map((p) => p[0]),
      ys = b.outline.map((p) => p[1]);
    const margin = old ? 41 : aged ? 25 : 13;
    const x = Math.floor(Math.min(...xs)) - margin,
      y = Math.floor(Math.min(...ys)) - margin;
    const width = (this.tile.width = Math.ceil((Math.max(...xs) - x + margin) * K));
    const height = (this.tile.height = Math.ceil((Math.max(...ys) - y + margin) * K));
    c.setTransform(K, 0, 0, K, -x * K, -y * K);
    const band = (start, end, u, v, sway) => {
      const a = [],
        b = [];
      for (let i = start; i < end; i++) {
        const bias = sway * (noise(i * 0.048, start, 57) - 0.5);
        a.push(edge(S[i], u + bias));
        b.push(edge(S[i], v + bias));
      }
      return a.concat(b.reverse());
    };
    trace(c, b.outline, true);
    c.lineWidth = old ? 3 : 1;
    c.strokeStyle = this.color(0.11, 0.45);
    c.stroke();
    c.fillStyle = this.color(0.92 - dry * 0.47, 0.46 * dry);
    c.fill();
    // 侧锋积墨按行程分段，笔锋转向时改变深浅。
    for (let i = 0; i < N; ) {
      const end = Math.min(N, i + Math.floor(15 + 65 * r())),
        v = r() * 0.94;
      trace(c, band(i, end, -1, -v, 0.19), true);
      c.fillStyle = this.color(0.09 + r() * 0.29);
      c.fill();
      trace(c, band(i, end, v * 0.76, 1, 0.17), true);
      c.fillStyle = this.color(0.11 + r() * 0.4);
      c.fill();
      i = end - 1;
      if (i === N - 1) break;
    }
    for (let j = 0; j < N * 0.12; j++) {
      const s = S[Math.floor(r() * N)],
        w = s.a + s.b;
      this.wash(
        c,
        edge(s, r() * 1.7 - 0.85),
        Math.min(w * 0.55, margin * 0.92),
        Math.min(w * (0.14 + 0.21 * r()), margin * 0.98),
        0.06 + 0.24 * r(),
        Math.atan2(s.tang[1], s.tang[0]),
        r() * 0.63,
      );
    }
    // 中轴弯折处的纵裂、小片剥落和长短毫痕。
    for (let j = 0; j < N * (old ? 0.62 : aged ? 0.33 : 0.095); j++) {
      if (j % 32 === 0) yield;
      const start = Math.floor(r() * (N - 1)),
        s = S[start],
        w = s.a + s.b;
      const v = r() * 2.22 - 1.11,
        lift = r() < 0.38 * dry + 0.08;
      const end = Math.min(N, start + Math.floor(4 + r() ** 2 * (old ? 119 : 54)));
      const pts = [],
        drift = (r() - 0.5) * 0.5;
      for (let i = start; i < end; i++) {
        const t = (i - start) / (end - start);
        pts.push(edge(S[i], v + drift * t + (noise(i * 0.12, j, 9) - 0.5) * 0.093 + (r() - 0.5) * 0.02));
      }
      c.globalCompositeOperation = lift ? 'destination-out' : 'source-over';
      const a = (r() ** 2 * 0.6 + 0.085) * (lift ? 1 : 0.78);
      this.stroke(c, pts, 0.18 + r() ** 4 * Math.min(w * 0.187, 6.3), a, r, r() * 0.66);
    }
    c.globalCompositeOperation = 'source-over';
    // 沿两侧顿笔，断续压出毛边。少量笔痕偏出截面。
    for (const side of [-1, 1]) {
      for (let i = 0; i < N - 2; ) {
        const s = S[i],
          w = s.a + s.b,
          m = Math.floor(5 + r() * 45);
        const v = side * (0.84 + 0.23 * r());
        const pts = S.slice(i, i + m).map((q, j) =>
          edge(q, v + (0.5 - r()) * 0.063 + Math.sin(j * 0.17) * 0.045),
        );
        this.stroke(c, pts, Math.min(4.8, w * 0.12 + 0.37) * (0.6 + 1.25 * r()), 0.47 + 0.51 * r(), r);
        i += Math.floor(m * (0.54 + r()));
      }
    }
    const count = old ? N * 3.6 : aged ? N * 0.69 : N * 0.078;
    for (let j = 0; j < count; j++) {
      if (j % 256 === 0) yield;
      const s = S[Math.floor(r() * N)],
        p = edge(s, r() * 2.32 - 1.16);
      c.globalCompositeOperation = r() < 0.47 ? 'destination-out' : 'source-over';
      line(c, [p, add(p, mul(s.tang, 0.17 + 2.7 * r()))], 0.14 + r() * 0.83, this.color(0.07 + r() * 0.52));
    }
    c.globalCompositeOperation = 'source-over';
    // 纤维吸水的低频湿斑和高频断墨，仅处理有墨像素。
    if (old || aged) {
      yield;
      const data = c.getImageData(0, 0, width, height),
        d = data.data;
      for (let i = 3; i < d.length; i += 4) {
        if ((i & 0x1ffff) === 3) yield;
        if (!d[i]) continue;
        const px = ((i >> 2) % width) / K,
          py = Math.floor((i >> 2) / width) / K;
        const wet = noise(px * 0.076, py * 0.064, b.seed);
        const broken = noise(px * 0.63, py * 0.6, b.seed + 7);
        const grain = hash(i, 51, b.seed);
        d[i] *=
          1 +
          dry *
            (0.39 * (wet - 0.64) +
              0.29 * (broken - 0.53) +
              0.21 * (grain - 0.5) -
              0.18 * smooth((0.25 - broken) * 5));
      }
      c.putImageData(data, 0, 0);
    }
    // 皴线跨过短小的截面凹凸，折处并锋，宽处散开。
    if (old || aged) {
      for (let j = 0; j < N * 0.156; j++) {
        if (j % 32 === 0) yield;
        const i = Math.floor(r() * (N - 7)),
          end = Math.min(N - 1, i + 10 + Math.floor(r() * 80));
        if (S[i].a + S[i].b < 5) continue;
        const v = (r() < 0.5 ? -1 : 1) * (0.15 + r() * 0.97);
        const a = edge(S[i], v),
          d = edge(S[end], v + (r() - 0.5) * 0.36);
        const mid = edge(S[(i + end) >> 1], v + (r() - 0.5) * 0.26);
        const ctrl = add(mid, sub(mid, mix(a, d, 0.5)));
        const w = S[i].a + S[i].b;
        const lift = r() < 0.41;
        c.globalCompositeOperation = lift ? 'destination-out' : 'source-over';
        const pts = Array.from({ length: 36 }, (_, l) => {
          const t = l / 35;
          const p = mix(mix(a, ctrl, t), mix(ctrl, d, t), t);
          return add(p, mul(S[i].n, (r() - 0.5) * 0.73));
        });
        this.stroke(c, pts, Math.min(w * 0.26, 0.35 + r() ** 3 * (lift ? 3.3 : 7.8)), 0.52 + 0.47 * r(), r);
        if (r() < 0.4)
          this.stroke(
            c,
            pts.map((p) => add(p, mul(S[i].n, 2.1))),
            0.53,
            0.82,
            r,
          );
      }
      c.globalCompositeOperation = 'source-over';
      if (b.parent) {
        // 接榫处的短墨由母枝承接，避免方形笔头压过树皮。
        c.globalCompositeOperation = 'destination-out';
        const stop = add(S[0].p, mul(S[0].tang, Math.min(S[0].a, 25)));
        const feather = c.createLinearGradient(...S[0].p, ...stop);
        feather.addColorStop(0, '#000');
        feather.addColorStop(1, '#0000');
        c.fillStyle = feather;
        c.fillRect(x, y, width / K, height / K);
        c.globalCompositeOperation = 'source-over';
      }
    }
    // 苔点围绕节疤成组聚集，嫩枝另留侧芽。
    for (let i = 5; i < N - 8; ) {
      const s = S[i],
        side = r() < 0.5 ? -1 : 1,
        w = s.a + s.b;
      const p = edge(s, side * 0.95),
        size = Math.min(5, w * 0.135 + 0.95) * (0.42 + 0.8 * r());
      this.moss(c, p, s, old ? size * 0.93 : size * 1.33, side, r);
      i += Math.floor((old ? 14 : 13) + r() * (old ? 57 : 55));
    }
    dst.save();
    dst.globalAlpha = clamp(b.ink * this.pal.gain);
    dst.drawImage(this.tile, x, y, width / K, height / K);
    dst.restore();
  }
  moss(c, p, s, size, side, r) {
    const a = Math.atan2(s.tang[1], s.tang[0]) + side * 0.72;
    const n = 2 + Math.floor(r() * 5);
    for (let j = 0; j < n; j++) {
      const q = add(p, add(mul(s.tang, (r() - 0.5) * size * 3.7), mul(s.n, r() * side * size)));
      const k = size * (0.32 + r() * 0.73);
      this.dot(c, q, k * 1.35, k * 0.64, 0.66 + r() * 0.35, a + r() - 0.5, r);
      if (j % 2 === 0) this.wash(c, q, k * 1.8, k * 1.2, 0.32, a);
    }
    if (r() < 0.5) {
      const len = 3 + r() * size * 3.7;
      this.stroke(
        c,
        [p, add(p, polar(a, len * 0.38)), add(p, polar(a + 0.25, len))],
        size * 0.5 + 0.5,
        0.96,
        r,
      );
      this.dot(c, add(p, polar(a + 0.19, len * 0.86)), size * 0.98, size * 0.51, 0.92, a + 0.25, r);
    }
  }
  scar(c, k) {
    const r = randomFor(k.id),
      v = polar(deg(k.angle)),
      n = normal(v);
    const pts = [];
    for (let i = 0; i <= 19; i++)
      pts.push(add(mix(k.p, k.end, i / 19), mul(n, (0.5 - r()) * k.size * 0.56)));
    this.stroke(c, pts, k.size * 1.13, 0.83, r);
    this.wash(c, k.p, k.size * 2.2, k.size * 1.66, 0.62);
    for (let j = 0; j < 3; j++) {
      const arc = [];
      for (let i = 0; i <= 26; i++) {
        const t = i * 0.117 + j * 1.83,
          rad = k.size * (0.36 + j * 0.27 + r() * 0.21);
        arc.push(add(k.p, add(mul(n, Math.sin(t) * rad), mul(v, Math.cos(t) * rad * 0.68))));
      }
      this.stroke(c, arc, 0.6 + r() * 2.5, 0.54 + r() * 0.45, r);
    }
    for (let j = 0; j < 10; j++) {
      const q = add(k.end, polar(r() * TAU, r() * k.size * 0.66));
      this.dot(c, q, k.size * 0.49, k.size * 0.3, 0.78, deg(k.angle) + r(), r);
    }
  }

  // 与荷花同样逐瓣铺色、勾丝。丝纹沿瓣根向两侧弧线分开，保留一线纸白。
  pinkPetal(c, f, l, pts) {
    const rand = randomFor(l.id + '-silk');
    const [root, body, tip, silk] = this.pal.pink;
    const base = f.stage ? f.calyx : f.center;
    const grad = c.createLinearGradient(...base, ...l.tip);
    grad.addColorStop(0, root);
    grad.addColorStop(0.26 + rand() * 0.28, body);
    grad.addColorStop(0.87, f.stage ? body : tip);
    grad.addColorStop(1, silk);
    c.globalCompositeOperation = 'source-over';
    c.globalAlpha = 1;
    c.fillStyle = grad;
    c.fill();
    if (!f.depth) {
      c.globalAlpha = 0.36;
      c.fillStyle = silk;
      c.fill();
    }
    c.clip();
    c.globalAlpha = f.depth ? 0.52 : 0.75;
    c.lineWidth = f.radius * 0.085;
    c.strokeStyle = silk;
    c.stroke();
    for (let i = 0; i < (f.stage ? 10 : 36); i++) {
      const p = pts[Math.floor((0.19 + rand() * 0.62) * pts.length)];
      const start = mix(base, p, rand() * 0.45);
      const end = mix(base, p, 0.58 + rand() * 0.42);
      c.globalAlpha = 0.035 + rand() * 0.11;
      line(c, [start, mix(mix(start, end, 0.5), l.tip, 0.055), end], 0.3 + rand() * 1.2,
        rand() < 0.72 ? silk : root);
    }
    trace(c, pts, true);
  }
  // 圈瓣分两笔，瓣尖的接笔有干湿差，瓣根用湿墨托出花心。
  lobe(c, f, l, index, tint) {
    const r = randomFor(l.id),
      rad = f.radius,
      tip = l.tip;
    const pts = l.path.map((p, i) => add(p, polar(TAU * r(), r() * rad * 0.014)));
    const veil = this.pal.petal.join(',');
    trace(c, pts, true);
    // 远花只淡化笔墨。纸色仍按瓣序盖住后瓣、花托与背枝。
    c.save();
    if (tint) this.pinkPetal(c, f, l, pts);
    else {
      if (!f.depth && !f.stage) c.globalAlpha = 1;
      c.fillStyle = 'rgba(' + veil + ',' + (f.stage && index > 0 ? 0.2 : 0.975) + ')';
      c.fill();
    }
    c.restore();
    c.save();
    c.clip();
    const heart = f.stage ? f.calyx : f.center;
    const z = f.stage && !tint ? 0.61 : 0.116;
    this.wash(c, heart, rad * 1.21, rad * 0.96, z + r() * 0.12, 0, 0.74);
    if (f.stage) {
      const shade = add(heart, mul(normal(f.dir), rad * (r() - 0.5)));
      this.wash(c, shade, rad * 1.26, rad * 0.74, 0.38, deg(f.angle), 0.52);
      for (let i = 0; i < 16; i++) {
        const root = add(heart, polar(r() * TAU, r() * 0.37 * rad));
        line(c, [root, mix(root, tip, r() * 0.65)], r() * 0.8, this.color(0.12, 0.56));
      }
    }
    for (let j = 0; j < 9; j++) {
      const a = pts[Math.floor(r() * (pts.length - 1))];
      this.wash(c, a, rad * (0.16 + 0.31 * r()), rad * (0.09 + 0.3 * r()), r() * 0.17, TAU * r(), 0.68);
    }
    c.restore();
    const w = (f.stage ? 1.32 : 1.02) * (0.81 + r() * 0.48);
    const mid = (pts.length - 1) / 2;
    const strength = l.ink * (f.stage && index > 0 ? 0.62 : 1);
    line(c, pts, 0.46, this.color(0.47 * strength, 0.36));
    for (const side of [pts.slice(0, mid + 1), pts.slice(mid).reverse()]) {
      const end = side.length - Math.floor(1 + 4 * r());
      this.stroke(c, side.slice(0, end), w * (0.72 + 0.68 * r()), strength * (0.53 + 0.47 * r()), r);
      const first = Math.floor(mid * (0.24 + 0.57 * r()));
      this.stroke(c, side.slice(first, end), w * (0.88 + r() * 1.06), strength, r);
      const q = side[first + Math.floor((end - first) * 0.64)];
      this.dot(c, q, r() * 0.75 + 0.46, 0.39 + r() * 0.44, strength * 0.79, TAU * r(), r);
      if (f.stage && r() > 0.32)
        this.dot(c, side[end - 1], rad * 0.18, rad * 0.069, 0.9, deg(f.angle) + 1.32, r);
    }
  }
  sepals(c, f, r) {
    const radius = f.radius,
      dir = f.dir,
      n = normal(dir);
    const p = f.face === 'back' ? f.center : f.calyx;
    const size = radius * (f.stage ? 0.35 : 0.22);
    for (const j of [-1, 1, 0]) {
      const q = add(p, add(mul(n, j * size * 0.65), mul(dir, size * 0.34)));
      const end = add(q, add(mul(dir, (0.18 + r()) * size), mul(n, j * size * 0.64)));
      this.stroke(c, [add(p, mul(dir, -size * 0.5)), p, q, end], size * 0.88, 0.94, r);
      this.dot(c, q, size * (0.31 + r() * 0.34), size * 0.34, 0.84, Math.atan2(dir[1], dir[0]), r);
    }
    this.dot(c, p, size * 0.77, size * 0.54, 0.92, 0.38, r);
  }
  bloom(c, f, tint = false) {
    const r = randomFor(f.id + '-heart'),
      rad = f.radius;
    c.save();
    if (!tint && !f.depth && f.stage) {
      // 远处花苞先薄敷纸色，避免背后枝线穿过花心。
      for (const l of f.lobes) {
        trace(c, l.path, true);
        c.fillStyle = 'rgba(' + this.pal.petal.join(',') + ',.65)';
        c.fill();
      }
    }
    c.globalAlpha *= f.stage ? f.ink : f.depth ? 1 : 0.5;
    this.stroke(c, f.stalk, Math.min(3.9, rad * 0.27), 0.94, r);
    if (!f.stage && f.face !== 'back') this.sepals(c, f, r);
    f.lobes.forEach((l, i) => this.lobe(c, f, l, i, tint));
    if (f.stage || f.face === 'back') this.sepals(c, f, r);
    if (!f.stage && f.face !== 'back') {
      const p = f.center,
        dir = f.dir,
        n = normal(dir);
      this.wash(c, p, rad * 0.46, rad * 0.43, tint ? 0.24 : 0.43, 0, tint ? 1 : 0.48);
      for (const s of f.stamens) {
        const tilt = deg(f.tilt);
        const x = s.length * Math.cos(s.angle) * Math.cos(tilt) + 0.23 * Math.sin(tilt);
        const y = s.length * Math.sin(s.angle);
        const tip = add(p, add(mul(dir, rad * x), mul(n, rad * y)));
        const start = add(mix(p, tip, 0.1), polar(r() * TAU, r() * rad * 0.12));
        const cb = add(mix(start, tip, 0.59), mul(n, rad * s.bend));
        const path = Array.from({ length: 11 }, (_, i) => cubic(start, start, cb, tip, i / 10));
        this.stroke(c, path, 0.26 + r() * 0.36, s.ink, r);
        this.dot(c, tip, s.anther, s.anther * 0.77, 0.97, s.angle, r);
      }
      for (let i = 0; i < 18; i++) {
        const q = add(p, polar(r() * TAU, r() * 0.118 * rad));
        this.dot(c, q, 0.48 + r() * 0.91, 0.54 + r() * 0.71, 0.48 + 0.47 * r(), r() * TAU, r);
      }
    }
    c.restore();
  }
  // 底部少量石影。用破碎山脊与重复淡染衬托枝根。
  ground(c) {
    const r = randomFor('stones');
    for (const [x, y, w, h, a] of [
      [0, 679, 122, 94, 0.2],
      [58, 735, 60, 46, 0.12],
      [134, 761, 77, 38, 0.083],
      [262, 775, 132, 53, 0.05],
      [387, 803, 86, 47, 0.118],
      [479, 831, 85, 45, 0.123],
      [594, 849, 93, 30, 0.05],
    ]) {
      this.wash(c, [x, y], w * 1.34, h * 1.32, a * 0.4, 0.27, 0.74);
      for (let j = 0; j < 26; j++) {
        const t = r() - 0.5;
        const px = x + w * t * 1.86,
          py = y + h * (t * 0.44 + (r() - 0.55) * 0.8);
        const rx = w * (0.08 + r() * 0.4),
          ry = h * (0.18 + r() * 0.53);
        this.wash(c, [px, py], rx * 1.3, ry, a * 0.14, r() * 0.75, 0.74);
        if (j % 3) continue;
        const ridge = [];
        for (let i = 0; i <= 36; i++) {
          const z = (TAU * i) / 36;
          const d = 0.64 + 0.42 * noise(i * 0.3, j, x) + r() * 0.21;
          ridge.push([px + Math.cos(z) * rx * d, py + (Math.sin(z) + Math.cos(z) * 0.58) * ry * d]);
        }
        trace(c, ridge, true);
        c.fillStyle = this.color(a * 0.27, 0.78);
        c.fill();
        this.stroke(c, ridge.slice(20, 32), r() * 3.8, r() * a * 1.6, r, 0.71);
      }
    }
  }
  *paint(c, m) {
    for (const depth of [0, 1]) {
      for (const b of m.stems)
        if (b.depth === depth) {
          yield* this.wood(c, b);
          yield;
        }
      if (depth) for (const k of m.knots) this.scar(c, k);
      for (const f of m.flowers)
        if (f.depth === depth) {
          this.bloom(c, f);
          yield;
        }
    }
    c.globalCompositeOperation = 'destination-out';
    const fade = c.createRadialGradient(-28, 800, 32, -28, 800, 189);
    fade.addColorStop(0, '#000');
    fade.addColorStop(0.51, '#000e');
    fade.addColorStop(1, '#0000');
    c.fillStyle = fade;
    c.fillRect(-220, 598, 390, 415);
    c.globalCompositeOperation = 'source-over';
    this.ground(c);
    // 首页可能把横枝托离容器底部，让末端的石影渐隐到纸面。
    const bottom = crop.top + crop.height;
    const mist = c.createLinearGradient(0, bottom - 40, 0, bottom);
    mist.addColorStop(0, '#0000');
    mist.addColorStop(1, '#000');
    c.globalCompositeOperation = 'destination-out';
    c.fillStyle = mist;
    c.fillRect(0, bottom - 40, crop.width, 41);
  }
}

// 沿用 V1 首页的笔刷采样率和观梅取景，只缓存可见墨稿。
export const crop = { width: 974, height: 774, top: 88 };
const density = 1.85;
let geometry;

// 同主题共享花瓣轮廓和按需生成的色版，不缓存宿主或动画进度。
function blossom(f, palette) {
  const [x, y] = f.center;
  // 半开苞的侧瓣向外卷，取实际瓣线的最大距离，色版和命中共用边界。
  let extent = 0;
  const base = f.stage ? f.calyx : f.center;
  const paths = f.lobes.map(({ path }) => {
    const shape = new Path2D();
    for (const [px, py] of path) {
      extent = Math.max(extent, Math.hypot(px - x, py - y));
      shape.lineTo(px, py);
    }
    shape.closePath();
    return shape;
  });
  const radius = Math.ceil(extent + 2);
  let wash;
  return {
    x, y, radius, paths,
    origin: [(base[0] - x) / radius, (base[1] - y) / radius],
    get wash() {
      if (wash) return wash;
      const brush = new InkBrush({ ...palette, wash: palette.rouge });
      wash = brush.tile;
      wash.width = wash.height = Math.ceil(radius * 2 * density);
      const k = wash.width / (2 * radius);
      brush.c.setTransform(k, 0, 0, k, (radius - x) * k, (radius - y) * k);
      // 仅花瓣铺底，圈线、花蕊与原稿同笔同位，不重复绘制花梗。
      brush.c.globalCompositeOperation = 'source-atop';
      brush.bloom(brush.c, f, true);
      return wash;
    },
  };
}

export async function paintPlum(dark, signal) {
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(crop.width * density);
  canvas.height = Math.round(crop.height * density);
  const ctx = canvas.getContext('2d');
  ctx.setTransform(density, 0, 0, density, 0, -crop.top * density);
  const brush = new InkBrush(palettes[+dark]);
  geometry ??= resolvePlum();
  // 细枝之间、老干皴擦和逐像素吸墨时均可让出主线程。只提交完整墨稿。
  let deadline = performance.now() + 7;
  for (const _ of brush.paint(ctx, geometry)) {
    if (performance.now() < deadline) continue;
    if (globalThis.scheduler?.yield) await globalThis.scheduler.yield();
    else await new Promise((resolve) => setTimeout(resolve, 0));
    if (signal.aborted) return;
    deadline = performance.now() + 7;
  }
  const flowers = geometry.flowers.map((f) => blossom(f, palettes[+dark]));
  return { canvas, flowers };
}
