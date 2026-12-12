// 按宿主可用尺寸取景，含平板竖持与手机横持。具体景物保留各自的比例和锚点。
export function stacked(w: number, h: number) {
  return w <= 850 || h <= 500 || (w <= 1024 && h > w);
}

// 题字上方留品牌与开关，下方留招呼语。显式 top 仍可用于没有首页 UI 的宿主。
export function titleBand(w: number, h: number) {
  const short = h <= 500;
  const center = h * (short ? 0.175 : w < 640 ? 0.17 : h < 680 ? 0.175 : 0.14);
  const safeTop = short ? Math.min(46, h * 0.135) : Math.min(70, h * 0.135);
  const height = Math.min(h * 0.16, 2 * (center - safeTop), 2 * (h * 0.24 - center));
  return { center, height, spacing: w <= 360 ? 1.09 : 1.15 };
}
