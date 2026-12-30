import { tr } from '../../i18n';
import { isSonolusLevel, type SonolusLevel } from '../sonolus/contract';
import { parseDownloadGrant, parsePreviewGrant } from '../charts/distribution';
export type WorkspaceView = 'mine' | 'invitations' | 'members' | 'users' | 'candidates';
export type MemberStatus = 'pending' | 'accepted' | 'declined' | 'left' | 'removed';
import { hasValidCredits, type AgentCredit } from '../catalog/agentCredits';
export type WorkspaceAction =
  | 'visibility'
  | 'invite'
  | 'remove'
  | 'respond'
  | 'leave'
  | 'ai-credit';
export const memberLabels: Record<MemberStatus, string> = {
  get pending() {
    return tr('待接受');
  },
  get accepted() {
    return tr('已接受');
  },
  get declined() {
    return tr('已拒绝');
  },
  get left() {
    return tr('已退出');
  },
  get removed() {
    return tr('已撤销');
  },
};
interface Seal {
  sealedUntil?: string;
  eventId?: number;
}
function validSeal(row: Record<string, unknown>) {
  if (row.sealedUntil === undefined && row.eventId === undefined) return true;
  return (
    row.status === 'draft' &&
    !row.canPublish &&
    integer(row.eventId, 1) &&
    text(row.sealedUntil, 40) &&
    /^\d{4}-\d\d-\d\d[ T]\d\d:\d\d(:\d\d)?$/.test(row.sealedUntil)
  );
}
export interface WorkspaceChart extends Seal {
  aiCredits?: readonly AgentCredit[];
  showAI?: boolean;
  id: number;
  title: string;
  scoreTitle: string;
  description: string;
  difficulty: string;
  playLevel: number;
  isPlus?: boolean;
  status: 'published' | 'draft';
  zone: string;
  revision: number;
  updatedAt: string | null;
  statusLocked: boolean;
  lockReason: string;
  canPublish: boolean;
  version: string;
  detailUrl: string;
  coverUrl: string | null;
}
export interface WorkspaceInvitation {
  chartId: number;
  status: MemberStatus;
  title: string | null;
  owner: { id: number | null; username: string | null };
  createdAt: string;
  updatedAt: string;
  detailUrl: string | null;
  canRespond: boolean;
  canLeave: boolean;
  version: string;
}
export interface WorkspaceMember {
  userId: number;
  username: string;
  status: MemberStatus;
  updatedAt: string;
  available: boolean;
}
export interface WorkspaceUser {
  id: number;
  username: string;
}
export type WorkspaceItem<V extends WorkspaceView> = V extends 'mine'
  ? WorkspaceChart
  : V extends 'invitations'
    ? WorkspaceInvitation
    : V extends 'members'
      ? WorkspaceMember
      : WorkspaceUser;
export interface WorkspacePage<V extends WorkspaceView = WorkspaceView> {
  view: V;
  viewerId: number;
  chartId: number;
  chart: WorkspaceChart | null;
  items: WorkspaceItem<V>[];
  total: number;
  page: number;
  pages: number;
  perPage: number;
}
export interface WorkspaceDetail extends Seal {
  sonolus?: SonolusLevel;
  sonolusLinkRequired?: boolean;
  viewerId: number;
  chartId: number;
  title: string;
  scoreTitle: string;
  originalTitle: string;
  translatedTitle: string;
  description: string;
  difficulty: string;
  playLevel: number;
  isPlus?: boolean;
  zone: string;
  status: 'published' | 'draft';
  owner: WorkspaceUser;
  cocreators: WorkspaceUser[];
  aiCredits?: readonly AgentCredit[];
  showAI?: boolean;
  credits: Record<'charter' | 'composer' | 'lyricist' | 'arranger' | 'singer', string>;
  createdAt: string;
  updatedAt: string | null;
  revision: number;
  canManage: boolean;
  coverUrl: string | null;
  audioUrl: string | null;
  audioMimeType: string | null;
  durationSec: number | null;
  fillerSec: number;
  imageUrl: string | null;
  videoUrl: string | null;
}
export function workspaceKey() {
  return Array.from(crypto.getRandomValues(new Uint8Array(16)), (n) =>
    n.toString(16).padStart(2, '0'),
  ).join('');
}
const object = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);
const integer = (v: unknown, min = 0): v is number =>
  typeof v === 'number' && Number.isSafeInteger(v) && v >= min;
const text = (v: unknown, max = 5000): v is string => typeof v === 'string' && v.length <= max;
const token = (v: unknown): v is string => typeof v === 'string' && /^[a-f0-9]{64}$/.test(v);
const memberStatus = (v: unknown): v is MemberStatus =>
  typeof v === 'string' && Object.hasOwn(memberLabels, v);
function invalid(): never {
  throw new Error(tr('作品管理数据格式异常，请重新加载。'));
}
function detailLink(v: unknown, id: number, nullable = false) {
  return (nullable && v === null) || v === `/next/my-chart?id=${id}`;
}
function media(v: unknown, id: number, kind: string) {
  return v === null || v === `/web-api/workspace-resource.php?chart_id=${id}&kind=${kind}`;
}
function chart(v: unknown): v is WorkspaceChart {
  return (
    object(v) &&
    integer(v.id, 1) &&
    text(v.title, 256) &&
    text(v.scoreTitle, 256) &&
    text(v.description, 4000) &&
    text(v.difficulty, 20) &&
    integer(v.playLevel) &&
    v.playLevel <= 2147483647 &&
    ['published', 'draft'].includes(String(v.status)) &&
    text(v.zone, 30) &&
    integer(v.revision, 1) &&
    (v.updatedAt === null || text(v.updatedAt, 100)) &&
    typeof v.statusLocked === 'boolean' &&
    text(v.lockReason, 400) &&
    typeof v.canPublish === 'boolean' &&
    validSeal(v) &&
    hasValidCredits(v) &&
    !(v.statusLocked && v.canPublish) &&
    token(v.version) &&
    detailLink(v.detailUrl, v.id) &&
    (v.coverUrl === null ||
      v.coverUrl === `/web-api/cover.php?id=${v.id}&v=${v.revision}` ||
      media(v.coverUrl, v.id, 'cover'))
  );
}
function user(v: unknown): v is WorkspaceUser {
  return object(v) && integer(v.id, 1) && text(v.username, 100);
}
function invitation(v: unknown): v is WorkspaceInvitation {
  return (
    object(v) &&
    integer(v.chartId, 1) &&
    memberStatus(v.status) &&
    (v.title === null || text(v.title, 256)) &&
    object(v.owner) &&
    (v.owner.id === null || integer(v.owner.id, 1)) &&
    (v.owner.username === null || text(v.owner.username, 100)) &&
    text(v.createdAt, 100) &&
    text(v.updatedAt, 100) &&
    detailLink(v.detailUrl, v.chartId, true) &&
    typeof v.canRespond === 'boolean' &&
    typeof v.canLeave === 'boolean' &&
    token(v.version) &&
    !(v.canRespond && (v.status !== 'pending' || v.owner.id === null)) &&
    !(v.canLeave && !['pending', 'accepted'].includes(v.status)) &&
    !((v.owner.id === null) !== (v.owner.username === null)) &&
    !(v.title === null && v.detailUrl !== null)
  );
}
function member(v: unknown): v is WorkspaceMember {
  return (
    object(v) &&
    integer(v.userId, 1) &&
    text(v.username, 100) &&
    memberStatus(v.status) &&
    text(v.updatedAt, 100) &&
    typeof v.available === 'boolean'
  );
}
export function parseWorkspace<V extends WorkspaceView>(
  value: unknown,
  view: V,
  viewerId: number,
  chartId = 0,
): WorkspacePage<V> {
  if (
    !object(value) ||
    value.view !== view ||
    value.viewerId !== viewerId ||
    value.chartId !== chartId ||
    !Array.isArray(value.items) ||
    value.items.length > 30 ||
    !integer(value.total) ||
    !integer(value.page, 1) ||
    !integer(value.pages, 1) ||
    value.page > value.pages ||
    !integer(value.perPage, 1) ||
    value.perPage > 30 ||
    !(value.chart === null || chart(value.chart))
  )
    invalid();
  if ((view === 'mine' || view === 'invitations' || view === 'candidates') && value.chart !== null)
    invalid();
  if (
    (view === 'members' || view === 'users') &&
    (!chart(value.chart) || value.chart.id !== chartId)
  )
    invalid();
  const validate =
    view === 'mine'
      ? chart
      : view === 'invitations'
        ? invitation
        : view === 'members'
          ? member
          : user;
  if (!value.items.every(validate)) invalid();
  const ids = value.items.map(
    (item) =>
      (item as unknown as Record<string, number>)[
        view === 'invitations' ? 'chartId' : view === 'members' ? 'userId' : 'id'
      ],
  );
  if (
    new Set(ids).size !== ids.length ||
    value.items.length > value.perPage ||
    value.total < value.items.length
  )
    invalid();
  return value as unknown as WorkspacePage<V>;
}
export function parseWorkspaceAck(
  value: unknown,
  action: WorkspaceAction,
  viewerId: number,
  chartId: number,
) {
  if (
    !object(value) ||
    value.action !== action ||
    value.viewerId !== viewerId ||
    value.chartId !== chartId ||
    typeof value.replayed !== 'boolean'
  )
    invalid();
  return { action, viewerId, chartId, replayed: value.replayed };
}
export function parseWorkspaceDetail(
  value: unknown,
  viewerId: number,
  chartId: number,
): WorkspaceDetail {
  if (
    !object(value) ||
    value.viewerId !== viewerId ||
    value.chartId !== chartId ||
    !validSeal(value) ||
    ![
      'title',
      'scoreTitle',
      'originalTitle',
      'translatedTitle',
      'description',
      'difficulty',
      'zone',
      'createdAt',
    ].every((k) => text(value[k])) ||
    !['published', 'draft'].includes(String(value.status)) ||
    !integer(value.playLevel) ||
    value.playLevel > 2147483647 ||
    !integer(value.revision, 1) ||
    !user(value.owner) ||
    !Array.isArray(value.cocreators) ||
    !hasValidCredits(value) ||
    value.cocreators.length > 10 ||
    !value.cocreators.every(user) ||
    !object(value.credits) ||
    !['charter', 'composer', 'lyricist', 'arranger', 'singer'].every((k) =>
      text((value.credits as Record<string, unknown>)[k]),
    ) ||
    !(value.updatedAt === null || text(value.updatedAt, 100)) ||
    typeof value.canManage !== 'boolean' ||
    (value.sonolus !== undefined &&
      (!value.canManage ||
        value.status !== 'draft' ||
        !isSonolusLevel(value.sonolus) ||
        value.sonolus.zone !== 'private')) ||
    (value.sonolusLinkRequired !== undefined &&
      (value.sonolusLinkRequired !== true ||
        !value.canManage ||
        value.status !== 'draft' ||
        !!value.sonolus)) ||
    (value.canManage && (value.owner as unknown as WorkspaceUser).id !== viewerId) ||
    !['cover', 'audio', 'image', 'video'].every((k) => media(value[`${k}Url`], chartId, k)) ||
    !(
      value.audioMimeType === null ||
      ['audio/mpeg', 'audio/ogg', 'audio/wav', 'audio/mp4'].includes(String(value.audioMimeType))
    ) ||
    !(
      value.durationSec === null ||
      (typeof value.durationSec === 'number' &&
        Number.isFinite(value.durationSec) &&
        value.durationSec > 0 &&
        value.durationSec <= 86400)
    ) ||
    typeof value.fillerSec !== 'number' ||
    !Number.isFinite(value.fillerSec) ||
    value.fillerSec < 0
  )
    invalid();
  return value as unknown as WorkspaceDetail;
}
export function parseWorkspaceGrant(value: unknown, chartId: number, preview: boolean) {
  const grant = preview ? parsePreviewGrant(value, chartId) : parseDownloadGrant(value, chartId);
  if (grant.expiresAt * 1000 <= Date.now()) invalid();
  return grant;
}
