export const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const smooth = (t: number) => t * t * (3 - 2 * t);
// 意象独立计时，输入文字时不重复淡入；沿用原有透明度曲线。
export function motifOpacity(age: number): number {
  return age > 28 ? lerp(1, .38, clamp((age - 28) / 22, 0, 1)) : clamp(age / .82, 0, 1);
}
