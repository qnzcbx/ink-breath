export const crop: { width: number; height: number; top: number };
export type Blossom = {
  x: number;
  y: number;
  radius: number;
  origin: [number, number];
  paths: Path2D[];
  readonly wash: HTMLCanvasElement;
};
export function paintPlum(dark: boolean, signal: AbortSignal):
  Promise<{ canvas: HTMLCanvasElement; flowers: Blossom[] } | undefined>;
