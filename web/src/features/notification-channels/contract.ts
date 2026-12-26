import { tr } from '../../i18n';
export const notificationTypes = ['comments', 'likes', 'reviews', 'system'] as const;
export type NotificationType = (typeof notificationTypes)[number];
export const notificationTypeLabels: Record<NotificationType, string> = {
  get comments() {
    return tr('评论与回复');
  },
  get likes() {
    return tr('谱面点赞');
  },
  get reviews() {
    return tr('评审与举报结果');
  },
  get system() {
    return tr('管理员与其他消息');
  },
};
export interface ChannelState {
  viewerId: number;
  version: string;
  rssEnabled: boolean;
  emailEnabled: boolean;
  email: string | null;
  emailAvailable: boolean;
  types: NotificationType[];
  delivery: { pending: number; failed: number; uncertain: number };
  updatedAt: string | null;
}
export type ChannelAction =
  | 'rss-create'
  | 'rss-disable'
  | 'email-enable'
  | 'email-update'
  | 'email-disable';
const bad = (): never => {
  throw new Error(tr('通知渠道响应格式异常，请重新检查状态。'));
};
const object = (value: unknown): Record<string, unknown> =>
  value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : bad();
const count = (value: unknown): number =>
  Number.isSafeInteger(value) && Number(value) >= 0 ? Number(value) : bad();
export function parseChannelState(value: unknown, viewerId: number): ChannelState {
  const row = object(value),
    delivery = object(row.delivery);
  if (
    row.viewerId !== viewerId ||
    typeof row.version !== 'string' ||
    !/^[a-f0-9]{64}$/.test(row.version) ||
    typeof row.rssEnabled !== 'boolean' ||
    typeof row.emailEnabled !== 'boolean' ||
    typeof row.emailAvailable !== 'boolean' ||
    !(
      row.email === null ||
      (typeof row.email === 'string' &&
        row.email.length <= 254 &&
        /^[^\s@]+@[^\s@]+$/.test(row.email))
    ) ||
    row.emailAvailable !== (row.email !== null) ||
    (row.emailEnabled && !row.emailAvailable) ||
    !Array.isArray(row.types) ||
    row.types.length < 1 ||
    row.types.length > 4 ||
    new Set(row.types).size !== row.types.length ||
    !row.types.every((type) => notificationTypes.includes(type)) ||
    !(row.updatedAt === null || (typeof row.updatedAt === 'string' && row.updatedAt.length <= 40))
  )
    bad();
  return {
    viewerId,
    version: row.version as string,
    rssEnabled: row.rssEnabled as boolean,
    emailEnabled: row.emailEnabled as boolean,
    email: row.email as string | null,
    emailAvailable: row.emailAvailable as boolean,
    types: [...(row.types as NotificationType[])],
    delivery: {
      pending: count(delivery.pending),
      failed: count(delivery.failed),
      uncertain: count(delivery.uncertain),
    },
    updatedAt: row.updatedAt as string | null,
  };
}
export function parseChannelAck(value: unknown, viewerId: number, action: ChannelAction) {
  const row = object(value);
  if (
    row.action !== action ||
    typeof row.replayed !== 'boolean' ||
    !(
      row.feedPath === null ||
      (typeof row.feedPath === 'string' &&
        /^\/web-api\/inbox-feed\.php\?key=[A-Za-z0-9_-]{43}$/.test(row.feedPath))
    ) ||
    (row.feedPath !== null && (action !== 'rss-create' || row.replayed))
  )
    bad();
  return {
    state: parseChannelState(row.state, viewerId),
    replayed: row.replayed as boolean,
    feedPath: row.feedPath as string | null,
  };
}
export function parseChannelChallenge(value: unknown, viewerId: number) {
  const row = object(value);
  if (
    row.viewerId !== viewerId ||
    typeof row.challengeId !== 'string' ||
    !/^[a-f0-9]{64}$/.test(row.challengeId) ||
    row.expiresIn !== 600 ||
    row.retryAfter !== 60
  )
    bad();
  return { challengeId: row.challengeId as string, expiresIn: 600, retryAfter: 60 };
}
