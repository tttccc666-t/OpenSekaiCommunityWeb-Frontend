import { allowed } from '../account/staff';
import { tr } from '../../i18n';
import { readonly, shallowRef, watch } from 'vue';
import { postJson, readJson } from '../../lib/http';
import { useSocialOwner } from '../social/useSocial';
export type TranslationView = 'contributions' | 'reports' | 'charts';
export interface TranslationItem {
  id: number;
  chartId: number;
  title: string;
  originalTitle: string;
  translatedTitle: string;
  version: string;
  suggestedTitle?: string;
  note?: string;
  username?: string;
  createdAt?: string;
  canApprove?: boolean;
  canEdit?: boolean;
  reports?: readonly {
    id: number;
    username: string;
    reason: string;
    details: string;
    createdAt: string;
  }[];
}
export interface TranslationPage {
  actorId: number;
  view: TranslationView;
  items: TranslationItem[];
  total: number;
  page: number;
  pages: number;
  perPage: number;
  counts: { contributions: number; reports: number };
}
const object = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);
const int = (value: unknown, min = 0): value is number =>
  typeof value === 'number' && Number.isSafeInteger(value) && value >= min;
const text = (value: unknown): value is string => typeof value === 'string';
function invalid(): never {
  throw new Error(tr('译名审核数据格式异常，请重新加载。'));
}
export function parseTranslationPage(
  value: unknown,
  view: TranslationView,
  actor: number,
): TranslationPage {
  if (
    !object(value) ||
    value.actorId !== actor ||
    value.view !== view ||
    !int(value.total) ||
    !int(value.page, 1) ||
    !int(value.pages, 1) ||
    value.page > value.pages ||
    !int(value.perPage, 1) ||
    value.perPage > 30 ||
    !object(value.counts) ||
    !int(value.counts.contributions) ||
    !int(value.counts.reports) ||
    !Array.isArray(value.items) ||
    value.items.length > value.perPage
  )
    invalid();
  for (const item of value.items) {
    if (
      !object(item) ||
      !int(item.id, 1) ||
      !int(item.chartId, 1) ||
      !text(item.title) ||
      !text(item.originalTitle) ||
      !text(item.translatedTitle) ||
      !text(item.version) ||
      !/^[a-f0-9]{64}$/.test(item.version)
    )
      invalid();
    if (view === 'contributions') {
      if (
        !text(item.suggestedTitle) ||
        !text(item.note) ||
        !text(item.username) ||
        !text(item.createdAt) ||
        typeof item.canApprove !== 'boolean'
      )
        invalid();
    } else {
      if (
        typeof item.canEdit !== 'boolean' ||
        !Array.isArray(item.reports) ||
        item.reports.length > 25
      )
        invalid();
      for (const report of item.reports)
        if (
          !object(report) ||
          !int(report.id, 1) ||
          !text(report.username) ||
          !text(report.reason) ||
          !text(report.details) ||
          !text(report.createdAt)
        )
          invalid();
    }
  }
  return value as unknown as TranslationPage;
}
export function useTranslationAdmin() {
  const owner = useSocialOwner(),
    result = shallowRef<TranslationPage | null>(null);
  watch(
    owner.identityKey,
    () => {
      owner.reset();
      result.value = null;
    },
    { flush: 'sync' },
  );
  async function load(view: TranslationView, q = '', page = 1) {
    const user = owner.account.session.value?.user;
    if (!user || !allowed(user, 'translations')) return null;
    const next = await owner.run(false, async (signal, id) =>
      parseTranslationPage(
        await readJson<unknown>(
          `/web-api/translation-admin.php?view=${view}&q=${encodeURIComponent(q)}&page=${page}&per_page=15`,
          signal,
        ),
        view,
        id!,
      ),
    );
    if (next) result.value = next;
    return next;
  }
  async function mutate(
    action: 'review-contribution' | 'review-report' | 'edit-title',
    fields: Record<string, unknown>,
    requestId: string,
    expectedChartId: number,
  ) {
    const user = owner.account.session.value?.user,
      csrf = owner.account.session.value?.csrf;
    if (!user || !csrf || !allowed(user, 'translations') || owner.pending.value) return null;
    const ack = await owner.run(true, async (signal) => {
      const value = await postJson<unknown>(
        '/web-api/translation-admin.php',
        { action, ...fields, requestId, csrf },
        'translation-admin',
        signal,
      );
      if (
        !object(value) ||
        value.actorId !== user.id ||
        value.action !== action ||
        value.chartId !== expectedChartId ||
        typeof value.replayed !== 'boolean'
      )
        invalid();
      return { chartId: expectedChartId, replayed: value.replayed };
    });
    if (ack) owner.notice.value = tr('译名审核结果已保存，相关用户将收到站内消息。');
    return ack;
  }
  return {
    result: readonly(result),
    pending: readonly(owner.pending),
    busy: readonly(owner.busy),
    error: readonly(owner.error),
    notice: readonly(owner.notice),
    load,
    mutate,
  };
}
