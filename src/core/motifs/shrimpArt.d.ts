type ShrimpPose = {
  angle: number;
  arch: number;
  curl: number;
  reach: number;
  alpha: number;
  beat: number;
  flex: number;
};
export function paintShrimp(ctx: CanvasRenderingContext2D, dark: boolean, pose: ShrimpPose): void;
export function water(
  ctx: CanvasRenderingContext2D,
  dark: boolean,
  time: number,
  strength: number,
): void;
export function bank(ctx: CanvasRenderingContext2D, dark: boolean, far: boolean): void;
