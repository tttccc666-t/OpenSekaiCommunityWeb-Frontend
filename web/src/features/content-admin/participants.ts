import { tr } from '../../i18n';
import { eventInstant } from '../community/eventPolicy';

interface Participant {
  userId: number;
  username: string;
  registeredAt: string | null;
  firstSubmittedAt: string | null;
  submissionCount: number;
}
export interface ParticipantPage {
  actorId: number;
  eventId: number;
  items: Participant[];
  page: number;
  pages: number;
  total: number;
  perPage: number;
}
const positive = (n: number) => Number.isSafeInteger(n) && n > 0;
const time = (s: string | null) => typeof s === 'string' && Number.isFinite(eventInstant(s));

export function parseParticipants(raw: unknown, actor: number, event: number): ParticipantPage {
  const p = raw as ParticipantPage;
  const invalid = () => new Error(tr('内容管理响应格式异常，请刷新后重试。'));
  if (
    !p ||
    p.actorId !== actor ||
    p.eventId !== event ||
    !positive(p.page) ||
    !positive(p.pages) ||
    p.page > p.pages ||
    !positive(p.perPage) ||
    p.perPage > 30 ||
    !Number.isSafeInteger(p.total) ||
    p.total < 0 ||
    p.pages !== Math.max(1, Math.ceil(p.total / p.perPage)) ||
    !Array.isArray(p.items) ||
    p.items.length !== Math.min(p.perPage, p.total - (p.page - 1) * p.perPage)
  )
    throw invalid();
  const seen = new Set<number>();
  for (const row of p.items) {
    if (
      !row ||
      !positive(row.userId) ||
      seen.has(row.userId) ||
      typeof row.username !== 'string' ||
      (row.registeredAt !== null && !time(row.registeredAt)) ||
      (row.firstSubmittedAt !== null && !time(row.firstSubmittedAt)) ||
      (!row.registeredAt && !row.firstSubmittedAt) ||
      !Number.isSafeInteger(row.submissionCount) ||
      row.submissionCount < 0 ||
      !!row.firstSubmittedAt !== row.submissionCount > 0
    )
      throw invalid();
    seen.add(row.userId);
  }
  return p;
}
