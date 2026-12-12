import type { BambooOptions } from '../types';

export interface BambooLeaf {
  image: HTMLCanvasElement;
  x: number;
  y: number;
  w: number;
  h: number;
  opacity: number;
  root: [number, number];
  tip: [number, number];
  seed: number;
}
export const crop: { width: number; height: number; top: number };
export function bambooArt(
  mode: NonNullable<BambooOptions['mode']>,
  dark: boolean,
  density: number,
  signal: AbortSignal,
): Promise<
  | {
      base: HTMLCanvasElement;
      leaves: BambooLeaf[];
    }
  | undefined
>;
