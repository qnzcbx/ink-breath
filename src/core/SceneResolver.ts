import type { Motif } from './types';
// 显式意象只改变场景选择，书法仍使用用户原文。
export function resolveScene(text: string, motif: Motif): string {
  if (motif === 'auto') {
    if (/[舟船]/.test(text)) return '舟';
    if (/[马馬骏駿]/.test(text)) return '马';
    // 单独取虾景，避免「虾戏池塘」再叠上一层荷叶。鱼虾同句保持已有鱼景。
    if (/[虾蝦]/.test(text) && !/[鱼鲤]/.test(text)) return '虾';
    // 梅林也归入梅景。保留其他明确意象的优先级，单独的雪不触发梅枝。
    if (text.includes('梅') && !/[鱼鲤山峰岭岳竹荷莲池塘雨烟霖潇]/.test(text)) return '梅';
    // 只把命中的场景交给各绘制层，原文仍交给题字。鱼荷、荷雨各自是独立场景。
    const lotus = /[荷莲池塘]/.test(text);
    if (/[鱼鲤]/.test(text)) return lotus ? '鱼荷' : '鱼';
    if (/[山峰岭岳]/.test(text)) return '山';
    if (/[竹林]/.test(text)) return '竹';
    const rain = /雨|霖|潇潇/.test(text);
    if (lotus) return rain ? '荷雨' : '荷';
    return rain ? '雨' : '';
  }
  return { none: '', mountain: '山', bamboo: '竹', plum: '梅', horse: '马', boat: '舟', fish: '鱼', shrimp: '虾', lotus: '荷', rain: '雨', 'lotus-fish': '鱼荷', 'lotus-rain': '荷雨' }[motif];
}
