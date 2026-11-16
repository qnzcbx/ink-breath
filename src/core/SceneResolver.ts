import type { Motif } from './types';
// 显式意象只改变场景选择，书法仍使用用户原文。
export function resolveScene(text: string, motif: Motif): string {
  if (motif === 'auto') return text;
  return { none: '', mountain: '山', bamboo: '竹', fish: '鱼', lotus: '荷', rain: '雨', 'lotus-fish': '鱼荷' }[motif];
}
