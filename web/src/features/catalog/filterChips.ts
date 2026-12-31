import { tr } from '../../i18n';
import { MAX_CHART_LEVEL, zoneLabels, type CatalogFilter } from './types';

export type FilterKey =
  | 'q'
  | 'zone'
  | 'difficulty_mode'
  | 'sort'
  | 'trait'
  | 'exclude_trait'
  | 'level_type'
  | 'level_plus';
export const sortLabels: Record<CatalogFilter['sort'], string> = {
  get new() {
    return tr('最新发布');
  },
  get hot() {
    return tr('热度优先');
  },
  get rating() {
    return tr('评分优先');
  },
  get level_asc() {
    return tr('定数从低到高');
  },
  get level_desc() {
    return tr('定数从高到低');
  },
};

// Use exactly the same labels for the proposed search and the resulting URL.
export function filterChips(filter: CatalogFilter, preview = false) {
  const active: { key: FilterKey; label: string }[] = [];
  if (filter.q) active.push({ key: 'q', label: tr('搜索：{0}', filter.q) });
  if (filter.zone !== 'all') active.push({ key: 'zone', label: zoneLabels[filter.zone] });
  if (filter.difficulty_mode === 'type')
    active.push({ key: 'difficulty_mode', label: filter.difficulty.toUpperCase() });
  if (filter.difficulty_mode === 'level' || filter.difficulty_mode === 'estimate') {
    if (filter.level_type)
      active.push({ key: 'level_type', label: filter.level_type.toUpperCase() });
    active.push({
      key: 'difficulty_mode',
      label:
        filter.difficulty_mode === 'level' && filter.level_min === filter.level_max
          ? `${tr('定数')} ${filter.level_min}`
          : tr(
              filter.difficulty_mode === 'estimate' ? '估计难度 {0}–{1}' : '定数 {0}–{1}',
              filter.level_min,
              filter.level_max === MAX_CHART_LEVEL ? '∞' : filter.level_max,
            ),
    });
    if (filter.difficulty_mode === 'level' && filter.level_plus)
      active.push({ key: 'level_plus', label: tr('仅半级（+）') });
  }
  if (filter.trait) active.push({ key: 'trait', label: tr('配置：{0}', tr(filter.trait)) });
  if (filter.exclude_trait)
    active.push({ key: 'exclude_trait', label: tr('排除：{0}', tr(filter.exclude_trait)) });
  if (filter.sort !== 'new' || preview)
    active.push({ key: 'sort', label: sortLabels[filter.sort] });
  return active;
}
