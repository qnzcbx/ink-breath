import { InkEngine } from '../../src/main';
// 宿主自行确定容器尺寸；核心不依赖 Demo 的 CSS 或 DOM ID。
export function mountInk(container: HTMLElement): () => void {
  const ink = new InkEngine({ container, renderer: 'auto', theme: 'light' });
  ink.setText('鱼戏莲叶');
  return () => ink.destroy();
}
