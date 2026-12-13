// 沿弧的弦长收淡两端，避免水面上留下截断的亮线。颜色用六位十六进制。
export function rippleInk(
  c: CanvasRenderingContext2D, color: string, from: number[], to: number[],
) {
  const ink = c.createLinearGradient(from[0], from[1], to[0], to[1]);
  ink.addColorStop(0, color + '00');
  ink.addColorStop(.24, color);
  ink.addColorStop(.68, color);
  ink.addColorStop(1, color + '00');
  return ink;
}
