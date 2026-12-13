import type { LotusFishArt, pondLayout } from './PondComposition';
export const leafPivot: readonly [number, number];
export function lotusFishArt(dark: boolean): LotusFishArt;
export function drawPondWater(
  ctx: CanvasRenderingContext2D,
  art: LotusFishArt,
  view: ReturnType<typeof pondLayout>,
  w: number,
  h: number,
  time: number,
): void;
