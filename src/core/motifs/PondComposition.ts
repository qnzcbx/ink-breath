import { stacked } from '../sceneLayout';

interface Layer {
  canvas: HTMLCanvasElement;
  left: number;
  top: number;
  w: number;
  h: number;
}
export type LotusFishArt = {
  back: Layer;
  leaf: Layer;
  front: Layer;
  corner: Layer;
  west: HTMLCanvasElement;
  east: HTMLCanvasElement;
  reflection: HTMLCanvasElement;
};

// 1672 × 941 画框。鱼、荷叶、触点共用画稿坐标，竖屏取卷叶及其左侧水面。
export function pondLayout(w: number, h: number) {
  const portrait = h > w * 1.12;
  const width = portrait ? 1040 : 1672;
  const scale = Math.min(w / width, h / (portrait ? 1550 : stacked(w, h) ? 1190 : 960));
  const x = (w - width * scale) / 2 - (portrait ? 565 * scale : 0);
  const y = h - 941 * scale - (portrait ? Math.min(48, h * 0.055) : 0);
  const phone = portrait && w <= 600;
  // 以花茎入水处为支点放大荷组。触点跟随荷组，鱼身大小仍按原画框计算。
  const extra = phone ? scale * 0.23 : 0;
  const lotus = { x: x - 1510 * extra, y: y - 915 * extra, scale: scale + extra };
  return { x, y, scale, portrait, phone, lotus };
}
