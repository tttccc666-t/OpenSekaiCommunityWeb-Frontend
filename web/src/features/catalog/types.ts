import { tr } from '../../i18n';
import type { RatingSummary } from '../rating/contract';
export function levelLabel(item: { playLevel: number | null; isPlus?: boolean }) {
  return item.playLevel ? String(item.playLevel) + (item.isPlus ? '+' : '') : '—';
}

export function parseLevel(value: string) {
  const text = value.trim().replace(/＋$/, '+');
  const match = /^([1-9]\d{0,9})(\+|\.5)?$/.exec(text);
  if (!match || Number(match[1]) > MAX_CHART_LEVEL) return null;
  return { playLevel: Number(match[1]), isPlus: !!match[2] };
}
export const difficulties = ['easy', 'normal', 'hard', 'expert', 'master', 'append'] as const;
export const MAX_CHART_LEVEL = 2147483647;
export type Difficulty = (typeof difficulties)[number];
export type Zone = 'quality' | 'beginner' | 'abstract';
export const zoneLabels: Record<Zone, string> = {
  get quality() {
    return tr('上架');
  },
  get beginner() {
    return tr('未上架');
  },
  get abstract() {
    return tr('抽象区');
  },
};
export interface Chart {
  eventGroup?: { eventId: number; title: string; track: number; count: number };
  id: number;
  title: string;
  scoreTitle: string;
  translatedTitle: string;
  difficulty: Difficulty;
  playLevel: number;
  isPlus?: boolean;
  analysis?: RatingSummary;
  zone: Zone;
  createdAt: string;
  coverUrl: string;
  webUrl: string;
  likes: number;
  ratingAverage: number | null;
  ratingCount: number;
  author: { id: number; username: string; avatarUrl: string; verificationType: string };
  aiCredits?: import('./agentCredits').AgentCredit[];
  cocreators: { id: number; username: string; avatarUrl?: string; verificationType?: string }[];
  tags: string[];
  previewStartSec: number | null;
  previewClimaxSec: number | null;
  audioDurationSec: number | null;
}
export interface CatalogPage {
  merged_count?: number;
  items: Chart[];
  page: number;
  per_page: number;
  total: number;
  pages: number;
}
export interface CatalogFilter {
  q: string;
  sort: 'new' | 'hot' | 'level_asc' | 'level_desc' | 'rating';
  zone: Zone | 'all';
  difficulty_mode: 'none' | 'type' | 'level' | 'estimate';
  trait: string;
  exclude_trait: string;
  level_type: Difficulty | '';
  level_plus: boolean;
  difficulty: Difficulty;
  level_min: number;
  level_max: number;
}
export const defaultFilter: CatalogFilter = {
  q: '',
  sort: 'new',
  zone: 'all',
  difficulty_mode: 'none',
  trait: '',
  exclude_trait: '',
  level_type: '',
  level_plus: false,
  difficulty: 'expert',
  level_min: 1,
  level_max: 40,
};
