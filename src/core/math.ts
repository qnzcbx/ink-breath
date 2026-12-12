export const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const smooth = (t: number) => t * t * (3 - 2 * t);
// 背景只在入场时渐显，之后保持原有墨色。题字与流体单独计时。
export function motifOpacity(age: number): number {
  return clamp(age / .82, 0, 1);
}
