import { tr } from '../../i18n';
import { postJson, readJson, RequestError } from '../../lib/http';

// The browser only supplies presentation. Eligibility and public visibility are server decisions.
export const medals = {
  debut: ['初次投稿', '公开发布 1 张谱面', 'music', 'blue'],
  duet: ['合拍搭档', '参与 1 张公开共创谱面', 'users', 'violet'],
  spotlight: ['初登上架区', '1 张作品进入上架区', 'star', 'amber'],
  collection: ['小小曲库', '公开发布 10 张谱面', 'music', 'teal'],
  palette: ['三色和弦', '公开作品涵盖 3 种难度', 'layers', 'coral'],
  encore: ['百次安可', '公开作品累计被下载 100 次', 'download', 'violet'],
  stage: ['登台亮相', '1 张公开作品通过活动审核', 'flag', 'amber'],
  echo: ['留下回响', '评论 3 张他人的公开谱面', 'comment', 'blue'],
  listener: ['用心聆听', '赞过 10 张他人的公开谱面', 'heart', 'coral'],
  audience: ['前排听众', '获得 5 位关注者', 'users', 'teal'],
  clear: ['首曲通关', '在 Sonolus 提交 1 次有效的上架谱面通关成绩', 'sonolus', 'blue'],
  'full-combo': ['一气呵成', '在 Sonolus 提交 1 次有效的上架谱面全连成绩', 'trophy', 'amber'],
  spectrum: ['全彩和弦', '公开作品涵盖全部 6 种难度', 'sparkles', 'violet'],
  'lost-67': ['你不应该看见它', '找到了 #67', 'eye', 'coral'],
} as const;

export type Medal = keyof typeof medals;
export interface Achievement {
  code: Medal;
  goal: number;
  progress: number;
  unlocked: boolean;
}
export interface Shelf {
  viewerId: number;
  showcase: Medal[];
  items: Achievement[];
  needsSync: boolean;
}

const social = '/web-api/social.php';
export const slotCount = 3;
function isMedal(value: unknown): value is Medal {
  return typeof value === 'string' && Object.hasOwn(medals, value);
}
export function isShowcase(value: unknown): value is Medal[] {
  return (
    Array.isArray(value) &&
    value.length <= slotCount &&
    new Set(value).size === value.length &&
    value.every(isMedal)
  );
}
export function parseShelf(data: Shelf, viewer: number) {
  if (
    data?.viewerId !== viewer ||
    typeof data.needsSync !== 'boolean' ||
    !isShowcase(data.showcase) ||
    !Array.isArray(data.items) ||
    !data.items.every(
      (item) =>
        isMedal(item?.code) &&
        Number.isSafeInteger(item.goal) &&
        item.goal > 0 &&
        Number.isSafeInteger(item.progress) &&
        item.progress >= 0 &&
        item.progress <= item.goal &&
        item.unlocked === (item.progress === item.goal),
    ) ||
    new Set(data.items.map((item) => item.code)).size !== data.items.length ||
    data.showcase.some((code) => !data.items.some((item) => item.code === code && item.unlocked))
  ) {
    throw new RequestError(tr('响应数据不完整，请重试。'), 0);
  }
  // Never show a hidden placeholder, even for a mismatched cached payload.
  return {
    ...data,
    items: data.items.filter(
      (item) => item.unlocked || !['lost-67', 'spectrum'].includes(item.code),
    ),
  };
}

export async function loadShelf(viewer: number, csrf: string, signal: AbortSignal) {
  const shelf = parseShelf(await readJson<Shelf>(social + '?view=achievements', signal), viewer);
  if (!shelf.needsSync || signal.aborted) return shelf;
  return parseShelf(
    await postJson<Shelf>(social, { action: 'achievement-sync', csrf }, 'social', signal),
    viewer,
  );
}
export async function saveShelf(viewer: number, csrf: string, codes: Medal[], signal: AbortSignal) {
  return parseShelf(
    await postJson<Shelf>(
      social,
      { action: 'achievement-showcase', csrf, codes },
      'social',
      signal,
    ),
    viewer,
  );
}
