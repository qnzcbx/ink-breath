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
  tailImpulse: number;
  lift: number;
  paddle: number;
}
export function paintFish(ctx: CanvasRenderingContext2D, pose: FishPose, dark: boolean): Path2D[];
export function paintBubble(
  ctx: CanvasRenderingContext2D,
  dark: boolean,
  x: number,
  y: number,
  radius: number,
  alpha: number,
): void;
export function bankArt(dark: boolean): HTMLCanvasElement;
export function duckweedArt(dark: boolean): HTMLCanvasElement;
