export const crop: { left: number; top: number; width: number; height: number };
export type HorseLayout = { stack: boolean; x: number; y: number; s: number };
export type HorseArt = {
  canvas: HTMLCanvasElement;
  locks: { points: number[][]; opacity: number; tail: boolean }[];
};
type Grass = { matrix: DOMMatrix; pts: number[][]; alpha: number };
export function paintHorse(dark: boolean, signal: AbortSignal): Promise<HorseArt | undefined>;
export function paintLandscape(
  c: CanvasRenderingContext2D,
  dark: boolean,
  w: number,
  h: number,
  layout: HorseLayout,
  art: HorseArt,
): Grass[];
export function paintWind(
  c: CanvasRenderingContext2D,
  dark: boolean,
  layout: HorseLayout,
  art: HorseArt,
  grasses: Grass[],
  seconds: number,
): void;
