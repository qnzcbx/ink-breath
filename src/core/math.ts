export const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const smooth = (t: number) => t * t * (3 - 2 * t);
// 暗色莲池题字下方有山影，静置后保留更多笔墨。指针擦散仍直接作用于字形蒙版。
export function glyphOpacity(age: number, nightPond: boolean): number {
  if (age <= 28) return clamp(age / .82, 0, 1);
  return lerp(1, nightPond ? .76 : .38, clamp((age - 28) / 22, 0, 1));
}

// 背景只在入场时渐显，之后保持原有墨色。题字与流体单独计时。
export function motifOpacity(age: number): number {
  return clamp(age / .82, 0, 1);
}
