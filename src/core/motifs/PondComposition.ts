import type { InkRuntime } from "../types";

export function usesPortraitLotusFish({ W, H, pondScene }: InkRuntime): boolean {
  return !!pondScene?.hasLotus && pondScene.hasFish && !pondScene.hasRain
    && W <= 600 && W / H <= .8;
}
