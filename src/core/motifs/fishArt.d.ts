export interface FishPose {
  seed: number;
  pattern: 'ink' | 'cap' | 'koi';
  angle: number;
  bend: number;
  beat: number;
  effort: number;
  alpha: number;
  pond: boolean;
  tailScale?: number;
}
export function paintFish(ctx: CanvasRenderingContext2D, pose: FishPose, dark: boolean): void;
export function bankArt(dark: boolean): HTMLCanvasElement;
export function duckweedArt(dark: boolean): HTMLCanvasElement;
