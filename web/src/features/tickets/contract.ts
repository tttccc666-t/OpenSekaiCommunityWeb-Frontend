import { tr } from '../../i18n';
export const ticketCategories = ['系统bug', '功能意见', '黄v申请', '友链申请'] as const;
export const ticketPriorities = {
  get low() {
    return tr('低');
  },
  get normal() {
    return tr('普通');
  },
  get high() {
    return tr('高');
  },
  get urgent() {
    return tr('紧急');
  },
} as const;
export const ticketStatuses = {
  get pending() {
    return tr('未处理');
  },
  get rejected() {
    return tr('已驳回');
  },
  get processing() {
    return tr('处理中');
  },
  get completed() {
    return tr('已完成');
  },
} as const;
export type TicketPriority = keyof typeof ticketPriorities;
export type TicketStatus = keyof typeof ticketStatuses;
export interface TicketItem {
  id: number;
  title: string;
  category: (typeof ticketCategories)[number];
  priority: TicketPriority;
  status: TicketStatus;
  note: string;
  mailStatus: 'pending' | 'sent' | 'failed';
  createdAt: string;
  updatedAt: string;
  user: { id: number; username: string };
  version: number;
  canReview: boolean;
  hasSupplement?: boolean;
}
export interface TicketDetail extends TicketItem {
  body: string;
  updates: {
    id: number;
    status: TicketStatus;
    note: string;
    createdAt: string;
    actorName: string;
    supplement?: boolean;
  }[];
}
export interface TicketPage {
  viewerId: number;
  isAdmin: boolean;
  scope: 'mine' | 'all';
  total: number;
  page: number;
  pages: number;
  items: TicketItem[];
  ticket: TicketDetail | null;
}
export interface TicketAck {
  viewerId: number;
  action: 'create' | 'supplement' | 'update' | 'retry-mail';
  ticketId: number;
  replayed: boolean;
  mailStatus: 'pending' | 'sent' | 'failed';
}
const object = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);
const integer = (value: unknown, minimum = 0): value is number =>
  Number.isSafeInteger(value) && Number(value) >= minimum;
const text = (value: unknown, maximum: number): value is string =>
  typeof value === 'string' &&
  value.length <= maximum &&
  !/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(value);
function invalid(): never {
  throw new Error(tr('工单数据格式异常，请重新加载。'));
}
function validItem(item: unknown): item is TicketItem {
  return (
    object(item) &&
    integer(item.id, 1) &&
    text(item.title, 400) &&
    ticketCategories.includes(item.category as (typeof ticketCategories)[number]) &&
    typeof item.priority === 'string' &&
    Object.hasOwn(ticketPriorities, item.priority) &&
    typeof item.status === 'string' &&
    Object.hasOwn(ticketStatuses, item.status) &&
    text(item.note, 8000) &&
    ['pending', 'sent', 'failed'].includes(String(item.mailStatus)) &&
    text(item.createdAt, 50) &&
    text(item.updatedAt, 50) &&
    object(item.user) &&
    integer(item.user.id, 1) &&
    text(item.user.username, 128) &&
    integer(item.version) &&
    (item.hasSupplement === undefined || typeof item.hasSupplement === 'boolean') &&
    typeof item.canReview === 'boolean'
  );
}
export function parseTickets(
  value: unknown,
  viewerId: number,
  expectedId: number,
  scope: 'mine' | 'all',
): TicketPage {
  if (
    !object(value) ||
    value.viewerId !== viewerId ||
    typeof value.isAdmin !== 'boolean' ||
    value.scope !== scope ||
    (scope === 'all' && !value.isAdmin) ||
    !integer(value.total) ||
    !integer(value.page, 1) ||
    !integer(value.pages, 1) ||
    value.page > value.pages ||
    !Array.isArray(value.items) ||
    value.items.length > 12 ||
    !value.items.every(validItem)
  )
    invalid();
  if (new Set(value.items.map((item) => (item as TicketItem).id)).size !== value.items.length)
    invalid();
  if (expectedId === 0) {
    if (value.ticket !== null) invalid();
  } else {
    const item = value.ticket;
    if (
      !validItem(item) ||
      item.id !== expectedId ||
      !object(item) ||
      !text(item.body, 20000) ||
      !Array.isArray(item.updates) ||
      item.updates.length > 100
    )
      invalid();
    for (const update of item.updates)
      if (
        !object(update) ||
        !integer(update.id, 1) ||
        typeof update.status !== 'string' ||
        !Object.hasOwn(ticketStatuses, update.status) ||
        !text(update.note, 8000) ||
        !text(update.createdAt, 50) ||
        (update.supplement !== undefined && typeof update.supplement !== 'boolean') ||
        !text(update.actorName, 128)
      )
        invalid();
  }
  return value as unknown as TicketPage;
}
export function parseTicketAck(
  value: unknown,
  viewerId: number,
  action: TicketAck['action'],
): TicketAck {
  if (
    !object(value) ||
    value.viewerId !== viewerId ||
    value.action !== action ||
    !integer(value.ticketId, 1) ||
    typeof value.replayed !== 'boolean' ||
    !['pending', 'sent', 'failed'].includes(String(value.mailStatus))
  )
    invalid();
  return value as unknown as TicketAck;
}
