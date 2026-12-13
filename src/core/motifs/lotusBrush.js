import { cubic, noise, TAU } from './plumModel.js';

export function surface(w, h, scale) {
  const canvas = document.createElement('canvas');
  canvas.width = Math.ceil(w * scale);
  canvas.height = Math.ceil(h * scale);
  const ctx = canvas.getContext('2d');
  ctx.scale(scale, scale);
  return ctx;
}
export function dot(c, x, y, rx, ry, color, opacity, angle = 0) {
  c.beginPath();
  c.ellipse(x, y, rx, ry, angle, 0, TAU);
  c.fillStyle = color;
  c.globalAlpha = opacity;
  c.fill();
}
export function line(c, points, w, color, opacity) {
  c.beginPath();
  c.moveTo(...points[0]);
  for (let i = 1; i < points.length; i++) c.lineTo(...points[i]);
  c.strokeStyle = color;
  c.lineWidth = w;
  c.globalAlpha = opacity;
  c.stroke();
}
// 短弧拼合叶缘，转折处略收锋。
export function contour(points) {
  const path = new Path2D(),
    n = points.length;
  path.moveTo(...points[0]);
  for (let i = 0; i < n; i++) {
    const a = points[(i + n - 1) % n],
      b = points[i],
      d = points[(i + 1) % n],
      e = points[(i + 2) % n];
    path.bezierCurveTo(
      b[0] + (d[0] - a[0]) * 0.14,
      b[1] + (d[1] - a[1]) * 0.14,
      d[0] - (e[0] - b[0]) * 0.14,
      d[1] - (e[1] - b[1]) * 0.14,
      ...d,
    );
  }
  path.closePath();
  return path;
}
export function stem(c, p, random, points, width, opacity) {
  const path = Array.from({ length: 97 }, (_, i) => cubic(...points, i / 96));
  for (let i = 0; i < 96; i++) {
    const t = i / 96,
      [x, y] = path[i];
    const shade = opacity * (1 - t * t * 0.97);
    const size = width * (1 - 0.4 * t) + random();
    line(c, [path[i], path[i + 1]], size, p.ink, shade * 0.38);
    line(
      c,
      [
        [x - size * 0.23, y],
        [path[i + 1][0] - size * 0.21, path[i + 1][1]],
      ],
      size * 0.46,
      p.leaf,
      shade * 0.49,
    );
    line(
      c,
      [
        [x - size * 0.19, y],
        [path[i + 1][0] - size * 0.19, path[i + 1][1]],
      ],
      size * 0.13,
      p.silk,
      shade * random() * 0.18,
    );
    if (random() < 0.6)
      dot(c, x + size * (random() - 0.5) * 1.45, y, random() * 1.8, random() * 2, p.vein, shade);
  }
}
export function mist(c, p, random, points, width, opacity) {
  const spine = Array.from({ length: 100 }, (_, i) => cubic(...points, i / 99));
  for (let i = 0; i < 66; i++) {
    const offset = (random() - 0.5) * width,
      start = Math.floor(random() * 42),
      len = 32 + Math.floor(random() * 27);
    const path = spine
      .slice(start, start + len)
      .map(([x, y], j) => [
        x + random() * 6,
        y + offset * (0.42 + noise(x * 0.012, y * 0.012, i % 5)) + random() * 3 + 4 * Math.sin(j * 0.3),
      ]);
    line(c, path, 1 + random() * width * 0.29, p.water, opacity * (0.025 + random() * 0.095));
    if (i % 4 === 0) {
      const upper = path.map(([x, y], j) => [
        x,
        y - Math.sin((j / len) * Math.PI) * width * (0.14 + random() * 0.08),
      ]);
      c.fillStyle = p.water;
      c.globalAlpha = opacity * 0.17;
      c.fill(contour([...upper, ...path.reverse()]));
    }
  }
}
