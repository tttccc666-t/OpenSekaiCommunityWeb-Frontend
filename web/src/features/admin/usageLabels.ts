import { computed } from 'vue';
import { tr } from '../../i18n';
import type { ToolKey, DetailKey, DetailGroup } from '../../lib/toolUsage';

type LabelKey = ToolKey | DetailGroup | DetailKey;
const labels = computed<Record<LabelKey, string>>(() => ({
  editor: tr('在线制谱'),
  analysis: tr('谱面分析'),
  timing: tr('自动踩音'),
  'live-timing': tr('实录曲校准'),
  'room-create': tr('创建房间'),
  'room-join': tr('加入协作'),
  export: tr('导出谱面'),

  hold: tr('长按工具'),
  ramp: tr('插值'),
  pattern: tr('批量排键'),
  arrange: tr('选区整理'),
  formats: tr('导出格式'),
  release: tr('发布新谱') + ' / ' + tr('重传谱面'),
  join: tr('连接所选长按'),
  split: tr('拆分长按'),
  speed: tr('流速插值'),
  volume: tr('音量插值'),
  repeat: tr('重复选区'),
  straight: tr('直列'),
  alternate: tr('左右交替'),
  stairs: tr('阶梯'),
  packStart: tr('等距排列 · 固定首组'),
  packEnd: tr('等距排列 · 固定末组'),
  scale: tr('时间缩放'),
  alignLeft: tr('左边缘对齐到轨道'),
  alignRight: tr('右边缘对齐到轨道'),
  quantize: tr('吸附到当前网格'),
  filter: tr('按类型筛选'),
  dedup: tr('去除完全重复的音符'),
  'export-pjsk.json': 'PJSK JSON',
  'export-sus': 'SUS',
  'export-mmws': 'MMWS',
  'export-json': 'Maker JSON',
  'export-zip': 'ZIP',
  'editor-publish': tr('发布新谱'),
  'editor-replace': tr('重传谱面'),
}));
export function toolLabel(key: LabelKey) {
  return labels.value[key];
}
export const number = (v: number | undefined) => (v == null ? '—' : v.toLocaleString());
export function change(total: number | undefined, prior: number | undefined) {
  if (total == null || prior == null) return tr('暂无对比');
  if (prior === 0) return total === 0 ? tr('较上期持平') : tr('上期为 0');
  const v = ((total - prior) * 100) / prior;
  if (v === 0) return tr('较上期持平');
  const delta = (v > 0 ? '+' : '−') + (Math.abs(v) < 0.05 ? '<0.1' : Math.abs(v).toFixed(1)) + '%';
  return tr('较上期 {0}', delta);
}
