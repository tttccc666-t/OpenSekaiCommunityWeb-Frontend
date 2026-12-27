import { validPlayerRating } from '../sonolus/scores';
import { isAttachment, type Attachment } from '../sonolus/replay/contract';
import { tr } from '../../i18n';
export interface InteractionStats {
  likes: number;
  dislikes: number;
  commentsCount: number;
  ratingAverage: number | null;
  ratingCount: number;
}
export interface InteractionViewer {
  userId: number | null;
  reaction: -1 | 0 | 1;
  rating: number | null;
}
export interface CommentAuthor {
  id: number;
  username: string;
  avatarUrl: string | null;
  verificationType: '' | 'yellow' | 'blue';
  playerRating?: number;
  artistUrl: string | null;
}
export interface CommentItem {
  id: number;
  parentId: number | null;
  body: string;
  status: 'visible' | 'deleted';
  createdAt: string;
  rating: number | null;
  author: CommentAuthor | null;
  score?: Attachment;
  canDelete: boolean;
  canReport: boolean;
  reported: boolean;
  replyTo: {
    id: number;
    username: string | null;
    bodyPreview: string | null;
    status: 'visible' | 'deleted';
  } | null;
}
export interface InteractionPage {
  chartId: number;
  items: CommentItem[];
  total: number;
  page: number;
  pages: number;
  perPage: number;
  stats: InteractionStats;
  viewer: InteractionViewer;
}
export type InteractionAction = 'reaction' | 'comment' | 'delete-comment' | 'report-comment';
export interface InteractionAck {
  chartId: number;
  action: InteractionAction;
  commentId: number | null;
  replayed: boolean;
  stats: InteractionStats;
  viewer: InteractionViewer;
}
const object = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);
const exact = (value: Record<string, unknown>, names: string[]) =>
  Object.keys(value).length === names.length && names.every((name) => name in value);
const count = (value: unknown): value is number =>
  typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;
const id = (value: unknown): value is number => count(value) && value > 0;
const text = (value: unknown, maximum: number, multiline = false): value is string =>
  typeof value === 'string' &&
  Array.from(value).length <= maximum &&
  !(multiline ? /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/ : /[\u0000-\u001f\u007f]/).test(
    value,
  );
const rating = (value: unknown): value is number | null =>
  value === null || (id(value) && value <= 5);
const nullableId = (value: unknown): value is number | null => value === null || id(value);
function invalid(): never {
  throw new Error(tr('互动数据格式异常，请重新加载评论。'));
}
function media(value: unknown): value is string | null {
  if (value === null) return true;
  if (!text(value, 4096) || !value || /[\\\s]/.test(value)) return false;
  if (value.startsWith('/') && !value.startsWith('//')) return true;
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && !url.username && !url.password && !url.hash;
  } catch {
    return false;
  }
}
function stats(value: unknown): InteractionStats {
  if (
    !object(value) ||
    !exact(value, ['likes', 'dislikes', 'commentsCount', 'ratingAverage', 'ratingCount']) ||
    !['likes', 'dislikes', 'commentsCount', 'ratingCount'].every((name) => count(value[name])) ||
    !(
      value.ratingAverage === null ||
      (typeof value.ratingAverage === 'number' &&
        Number.isFinite(value.ratingAverage) &&
        value.ratingAverage >= 1 &&
        value.ratingAverage <= 5)
    ) ||
    (value.ratingCount === 0 && value.ratingAverage !== null) ||
    (Number(value.ratingCount) > 0 && value.ratingAverage === null)
  )
    invalid();
  return Object.freeze({ ...value }) as unknown as InteractionStats;
}
function viewer(value: unknown): InteractionViewer {
  if (
    !object(value) ||
    !exact(value, ['userId', 'reaction', 'rating']) ||
    !nullableId(value.userId) ||
    ![-1, 0, 1].includes(Number(value.reaction)) ||
    typeof value.reaction !== 'number' ||
    !rating(value.rating) ||
    (value.userId === null && (value.reaction !== 0 || value.rating !== null))
  )
    invalid();
  return Object.freeze({ ...value }) as unknown as InteractionViewer;
}
function comment(value: unknown): CommentItem {
  if (
    !object(value) ||
    !exact(value, [
      'id',
      'parentId',
      'body',
      'status',
      'createdAt',
      'rating',
      'author',
      'canDelete',
      'canReport',
      'reported',
      'replyTo',
      ...('score' in value ? ['score'] : []),
    ]) ||
    ('score' in value && (value.status !== 'visible' || !isAttachment(value.score))) ||
    !id(value.id) ||
    !nullableId(value.parentId) ||
    value.parentId === value.id ||
    !text(value.body, 1000, true) ||
    !['visible', 'deleted'].includes(String(value.status)) ||
    !text(value.createdAt, 40) ||
    !/^\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}:\d{2}(?:Z|[+-]\d{2}:?\d{2})?$/.test(value.createdAt) ||
    !rating(value.rating) ||
    (value.parentId !== null && value.rating !== null) ||
    !['canDelete', 'canReport', 'reported'].every((name) => typeof value[name] === 'boolean')
  )
    invalid();
  if (value.author !== null) {
    const author = value.author;
    if (
      !object(author) ||
      !exact(author, [
        'id',
        'username',
        'avatarUrl',
        'verificationType',
        'artistUrl',
        ...('playerRating' in author ? ['playerRating'] : []),
      ]) ||
      ('playerRating' in author && !validPlayerRating(author.playerRating)) ||
      !id(author.id) ||
      !text(author.username, 128) ||
      !author.username.trim() ||
      !media(author.avatarUrl) ||
      !['', 'yellow', 'blue'].includes(String(author.verificationType)) ||
      !(author.artistUrl === null || author.artistUrl === `/next/artist?id=${author.id}`)
    )
      invalid();
  }
  if (
    (value.status === 'visible' && (value.author === null || !value.body.trim())) ||
    (value.status === 'deleted' &&
      (value.author !== null ||
        value.body !== '' ||
        value.rating !== null ||
        value.canDelete ||
        value.canReport))
  )
    invalid();
  if (value.replyTo !== null) {
    const parent = value.replyTo;
    if (
      !object(parent) ||
      !exact(parent, ['id', 'username', 'bodyPreview', 'status']) ||
      !id(parent.id) ||
      parent.id !== value.parentId ||
      !['visible', 'deleted'].includes(String(parent.status)) ||
      !(parent.username === null || text(parent.username, 128)) ||
      !(parent.bodyPreview === null || text(parent.bodyPreview, 160, true)) ||
      (parent.status === 'deleted' && (parent.username !== null || parent.bodyPreview !== null))
    )
      invalid();
  }
  return Object.freeze({ ...value }) as unknown as CommentItem;
}
export function parseInteractionPage(value: unknown, chartId: number): InteractionPage {
  if (
    !object(value) ||
    !exact(value, ['chartId', 'items', 'total', 'page', 'pages', 'perPage', 'stats', 'viewer']) ||
    value.chartId !== chartId ||
    !id(value.chartId) ||
    !Array.isArray(value.items) ||
    !count(value.total) ||
    !id(value.page) ||
    !id(value.pages) ||
    !id(value.perPage) ||
    value.perPage > 30 ||
    value.page > value.pages ||
    value.pages !== Math.max(1, Math.ceil(value.total / value.perPage)) ||
    value.items.length > value.perPage
  )
    invalid();
  const items = value.items.map(comment);
  if (new Set(items.map((item) => item.id)).size !== items.length) invalid();
  return Object.freeze({
    ...value,
    items: Object.freeze(items),
    stats: stats(value.stats),
    viewer: viewer(value.viewer),
  }) as unknown as InteractionPage;
}
export function parseInteractionAck(
  value: unknown,
  chartId: number,
  action: InteractionAction,
  userId: number,
): InteractionAck {
  if (
    !object(value) ||
    !exact(value, ['chartId', 'action', 'commentId', 'replayed', 'stats', 'viewer']) ||
    value.chartId !== chartId ||
    value.action !== action ||
    !nullableId(value.commentId) ||
    typeof value.replayed !== 'boolean'
  )
    invalid();
  const nextViewer = viewer(value.viewer);
  if (
    nextViewer.userId !== userId ||
    (action === 'reaction' ? value.commentId !== null : !id(value.commentId))
  )
    invalid();
  return Object.freeze({
    ...value,
    stats: stats(value.stats),
    viewer: nextViewer,
  }) as unknown as InteractionAck;
}
export function createCommentRequestId(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
}
