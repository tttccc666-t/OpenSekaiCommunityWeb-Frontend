import { difficulties, MAX_CHART_LEVEL, type Difficulty } from '../catalog/types';

export const creditLabels = {
  title: '曲名',
  scoreTitle: '谱面标题',
  composer: '作曲',
  lyricist: '作词',
  arranger: '编曲',
  singer: '演唱',
} as const;
export type ListingFields = Record<keyof typeof creditLabels, string> & {
  difficulty: Difficulty;
  playLevel: number;
  isPlus: boolean;
};
export interface ListingProposal {
  before: ListingFields;
  after: ListingFields;
  revision: number;
  token: string;
  current: boolean;
  answeredAt: string | null;
}

export const isVersion = (x: unknown): x is string =>
  typeof x === 'string' && /^[a-f0-9]{64}$/.test(x);
export function isListingFields(value: unknown): value is ListingFields {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const row = value as Record<string, unknown>;
  return (
    Object.keys(creditLabels).every(
      (k) => typeof row[k] === 'string' && Array.from(row[k]).length <= 128,
    ) &&
    difficulties.some((d) => d === row.difficulty) &&
    typeof row.playLevel === 'number' &&
    Number.isSafeInteger(row.playLevel) &&
    row.playLevel >= 1 &&
    row.playLevel <= MAX_CHART_LEVEL &&
    typeof row.isPlus === 'boolean'
  );
}
export function isProposal(value: unknown): value is ListingProposal {
  if (!value || typeof value !== 'object') return false;
  const row = value as ListingProposal;
  return (
    isVersion(row.token) &&
    isListingFields(row.before) &&
    isListingFields(row.after) &&
    Number.isSafeInteger(row.revision) &&
    row.revision >= 1 &&
    typeof row.current === 'boolean' &&
    (row.answeredAt === null || typeof row.answeredAt === 'string') &&
    listingDelta(row.before, row.after).length > 0
  );
}

export function listingDelta(before: ListingFields, after: ListingFields) {
  const display = (fields: ListingFields) =>
    ({
      难度: fields.difficulty.toUpperCase(),
      定数: String(fields.playLevel) + (fields.isPlus ? '+' : ''),
      ...Object.fromEntries(
        (Object.keys(creditLabels) as (keyof typeof creditLabels)[]).map((k) => [
          creditLabels[k],
          fields[k],
        ]),
      ),
    }) as Record<string, string>;
  const lhs = display(before),
    rhs = display(after);
  return Object.keys(lhs)
    .filter((k) => lhs[k] !== rhs[k])
    .map((k) => ({ label: k, before: lhs[k], after: rhs[k] }));
}

export function changedFields(before: ListingFields, after: ListingFields): Partial<ListingFields> {
  return Object.fromEntries(
    (Object.keys(before) as (keyof ListingFields)[]).flatMap((k) => {
      const value = after[k];
      const normalized = typeof value === 'string' && value !== before[k] ? value.trim() : value;
      return normalized === before[k] ? [] : [[k, normalized]];
    }),
  );
}
