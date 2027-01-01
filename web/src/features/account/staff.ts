import { tr } from '../../i18n';
import type { AccountUser } from './contract';

export const modules = [
  'users',
  'charts',
  'listings',
  'reports',
  'tickets',
  'events',
  'announcements',
  'translations',
  'usage',
  'domains',
  'unban',
] as const;
export type StaffModule = (typeof modules)[number];
export const banModes = ['deny', 'approval', 'direct'] as const;
export type BanMode = (typeof banModes)[number];
export interface StaffAccess {
  modules: readonly StaffModule[];
  banMode: BanMode;
  revision: number;
}

export function validAccess(input: unknown): input is StaffAccess {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return false;
  const v = input as StaffAccess;
  return (
    Object.keys(v).length === 3 &&
    Number.isSafeInteger(v.revision) &&
    v.revision >= 0 &&
    banModes.includes(v.banMode) &&
    Array.isArray(v.modules) &&
    v.modules.length <= modules.length &&
    new Set(v.modules).size === v.modules.length &&
    v.modules.every((m) => modules.includes(m))
  );
}
type Actor = Pick<AccountUser, 'isOwner' | 'isAdmin' | 'staff'> | null | undefined;
export function allowed(user: Actor, feature: StaffModule) {
  if (user?.isOwner) return true;
  if (!user?.isAdmin) return false;
  // Previous servers did not include a permissions map. Never default to direct ban, unban or domain controls.
  return user.staff?.modules.includes(feature) ?? !['unban', 'domains'].includes(feature);
}
export function banPolicy(user: Actor): BanMode {
  if (user?.isOwner) return 'direct';
  return allowed(user, 'users') ? (user?.staff?.banMode ?? 'approval') : 'deny';
}
export const banModesText = () => ({
  deny: tr('禁止封禁'),
  approval: tr('需站长审批'),
  direct: tr('直接封禁'),
});
export const moduleText = () => ({
  users: tr('用户管理'),
  charts: tr('谱面管理'),
  listings: tr('上架审核'),
  reports: tr('举报处理'),
  tickets: tr('工单处理'),
  events: tr('活动与评审'),
  announcements: tr('公告、友链与赞助'),
  translations: tr('翻译审核'),
  usage: tr('使用统计'),
  domains: tr('邮箱域管理'),
  unban: tr('解除封禁'),
});
export function banDate(epoch: number) {
  return (
    new Date(epoch * 1000).toLocaleString('zh-CN', {
      timeZone: 'Asia/Shanghai',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }) + ' (UTC+8)'
  );
}

export function durationLabel(minutes: number) {
  if (!minutes) return tr('永久');
  if (minutes % 1440 === 0) return minutes / 1440 + ' ' + tr('天');
  if (minutes % 60 === 0) return minutes / 60 + ' ' + tr('小时');
  return minutes + ' ' + tr('分钟');
}
