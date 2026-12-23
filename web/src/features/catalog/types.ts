export const difficulties = ['easy', 'normal', 'hard', 'expert', 'master', 'append'] as const;
export const MAX_CHART_LEVEL = 2147483647;
export type Difficulty = (typeof difficulties)[number];
export type Zone = 'quality' | 'beginner' | 'abstract';
export const zoneLabels: Record<Zone, string> = {
  quality: '上架',
  beginner: '未上架',
  abstract: '抽象区',
};
export interface Chart {
  eventGroup?: { eventId: number; title: string; track: number; count: number };
  id: number;
  title: string;
  scoreTitle: string;
  translatedTitle: string;
  difficulty: Difficulty;
  playLevel: number;
  zone: Zone;
  createdAt: string;
  coverUrl: string;
  webUrl: string;
  likes: number;
  ratingAverage: number | null;
  ratingCount: number;
  author: { id: number; username: string; avatarUrl: string; verificationType: string };
  cocreators: { id: number; username: string }[];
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
  sort: 'new' | 'hot' | 'level_asc' | 'level_desc';
  zone: Zone | 'all';
  difficulty_mode: 'none' | 'type' | 'level';
  difficulty: Difficulty;
  level_min: number;
  level_max: number;
}
export const defaultFilter: CatalogFilter = {
  q: '',
  sort: 'new',
  zone: 'all',
  difficulty_mode: 'none',
  difficulty: 'expert',
  level_min: 1,
  level_max: 40,
};
