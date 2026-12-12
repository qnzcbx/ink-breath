// 只在底稿就绪时缩采样一次。指针移动时查附近的墨迹，留白仍可落墨。
export function inkHitMap(canvas: HTMLCanvasElement, width: number, height: number) {
  const map = document.createElement('canvas');
  const w = map.width = Math.max(1, Math.ceil(width / 6));
  const h = map.height = Math.max(1, Math.ceil(height / 6));
  const ctx = map.getContext('2d')!;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(canvas, 0, 0, w, h);
  const { data } = ctx.getImageData(0, 0, w, h);
  return (x: number, y: number, radius: number) => {
    const left = Math.max(0, Math.floor((x - radius) * w / width));
    const right = Math.min(w, Math.ceil((x + radius) * w / width));
    const top = Math.max(0, Math.floor((y - radius) * h / height));
    const bottom = Math.min(h, Math.ceil((y + radius) * h / height));
    for (let j = top; j < bottom; j++) {
      for (let i = left; i < right; i++) {
        if (data[(j * w + i) * 4 + 3] >= 6) return true;
      }
    }
    return false;
  };
}
