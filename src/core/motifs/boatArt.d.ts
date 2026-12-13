export type BoatLayout = {
  w: number; h: number; d: number; x: number; y: number; s: number;
  density: number; stack: boolean; compact: number;
};
export function createBoatArt(base: HTMLCanvasElement, river: HTMLCanvasElement, dark: boolean): {
  resize(view: BoatLayout): void;
  paint(seconds: number, reduced: boolean): void;
  touch(x: number, y: number, seconds: number, reduced: boolean): boolean;
};
