import { ref } from 'vue';
import type { CatalogFilter } from './types';
import type { ChartDetailData } from '../charts/types';
import { festivalAt } from '../../lib/festival';
import { postJson, readJson } from '../../lib/http';

export const lostBusy = ref(false);
export const lostTitle = 'loadtest-000-c3dfe83e75c8';

export function lostDraw(filter: CatalogFilter, now = Date.now(), roll = Math.random()) {
  if (
    filter.q ||
    filter.trait ||
    filter.exclude_trait ||
    filter.level_plus ||
    filter.difficulty_mode === 'estimate' ||
    (filter.difficulty_mode === 'type' && filter.difficulty !== 'hard') ||
    (filter.difficulty_mode === 'level' &&
      (filter.level_min > 9 ||
        filter.level_max < 9 ||
        (filter.level_type && filter.level_type !== 'hard')))
  )
    return false;
  return roll < (festivalAt(now).day.endsWith('-04-01') ? 0.067 : 0.0067);
}

export function isLostChart(data: ChartDetailData | null) {
  return (
    !!data &&
    data.chart.id === 67 &&
    data.chart.author.id === 33 &&
    data.chart.title === lostTitle &&
    data.detail.revision === 1 &&
    data.chart.audioDurationSec === 8 &&
    data.detail.audioUrl === '/web-api/chart-media.php?id=67&kind=audio'
  );
}

type Badge = { viewerId: number; unlockedAt: number | null };
const badgeKey = 'ojsk.achievement.lost67';
export function visitorBadge(): boolean {
  try {
    return localStorage.getItem(badgeKey) === '1';
  } catch {
    return false;
  }
}

export async function readBadge(viewer: number, signal: AbortSignal) {
  const badge = await readJson<Badge>('/web-api/social.php?view=lost-67', signal);
  return (
    badge?.viewerId === viewer &&
    Number.isSafeInteger(badge.unlockedAt) &&
    (badge.unlockedAt ?? 0) > 0
  );
}

export async function earnBadge(viewer?: number, csrf?: string) {
  if (!viewer) {
    try {
      localStorage.setItem(badgeKey, '1');
      return 'local';
    } catch {
      return 'session';
    }
  }
  if (!csrf) return 'session';
  try {
    const badge = await postJson<Badge>(
      '/web-api/social.php',
      { action: 'lost-67', csrf },
      'social',
    );
    return badge?.viewerId === viewer && (badge.unlockedAt ?? 0) > 0 ? 'account' : 'session';
  } catch {
    return 'session';
  }
}
