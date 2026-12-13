import type { Motif } from './types';
// 显式意象只改变场景选择，书法仍使用用户原文。
export function resolveScene(text: string, motif: Motif): string {
  if (motif === 'auto') {
    if (/[马馬骏駿]/.test(text)) return '马';
    // 单独取虾景，避免「虾戏池塘」再叠上一层荷叶。鱼虾同句保持已有鱼景。
    if (/[虾蝦]/.test(text) && !/[鱼鲤]/.test(text)) return '虾';
    // 梅林也归入梅景。保留其他明确意象的优先级，单独的雪不触发梅枝。
    if (text.includes('梅') && !/[鱼鲤山峰岭岳竹荷莲池塘雨烟霖潇]/.test(text)) return '梅';
    return text;
  }
  return { none: '', mountain: '山', bamboo: '竹', plum: '梅', horse: '马', fish: '鱼', shrimp: '虾', lotus: '荷', rain: '雨', 'lotus-fish': '鱼荷', 'lotus-rain': '荷雨' }[motif];
}
