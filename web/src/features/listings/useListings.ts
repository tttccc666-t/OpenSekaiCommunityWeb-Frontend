import { computed, readonly, shallowRef, watch, type Ref } from 'vue';
import { postJson, readJson } from '../../lib/http';
import {
  isReviewAnnotation,
  maxAnnotations,
  type ReviewAnnotation,
} from '../charts/reviewAnnotation';
import { useSocialOwner } from '../social/useSocial';
export interface ListingItem {
  id: number;
  title: string;
  difficulty: string;
  playLevel: number;
  zone: string;
  scoreTitle?: string;
  pending?: boolean;
  chartId?: number;
  statement?: string;
  status?: string;
  reviewNote?: string;
  annotationCount?: number;
  reviewedAt?: string | null;
  createdAt?: string;
}
export interface ListingReview extends ListingItem {
  annotations: ReviewAnnotation[];
  imageUrl: string | null;
  revision: number | null;
}
export interface ListingPage {
  viewerId: number;
  view: 'charts' | 'requests';
  items: ListingItem[];
  total: number;
  page: number;
  pages: number;
  perPage: number;
}
const object = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);
const int = (value: unknown, min = 0): value is number =>
  typeof value === 'number' && Number.isSafeInteger(value) && value >= min;
export function parseListings(
  value: unknown,
  view: 'charts' | 'requests',
  user: number,
): ListingPage {
  if (
    !object(value) ||
    value.viewerId !== user ||
    value.view !== view ||
    !int(value.total) ||
    !int(value.page, 1) ||
    !int(value.pages, 1) ||
    value.page > value.pages ||
    !int(value.perPage, 1) ||
    value.perPage > 30 ||
    !Array.isArray(value.items) ||
    value.items.length > value.perPage
  )
    throw new Error('上架申请数据格式异常，请重新加载。');
  for (const item of value.items) {
    if (
      !object(item) ||
      !int(item.id, 1) ||
      typeof item.title !== 'string' ||
      typeof item.difficulty !== 'string' ||
      !int(item.playLevel) ||
      typeof item.zone !== 'string' ||
      (view === 'charts' &&
        (typeof item.pending !== 'boolean' || typeof item.scoreTitle !== 'string')) ||
      (view === 'requests' &&
        (!int(item.chartId, 1) ||
          typeof item.statement !== 'string' ||
          typeof item.status !== 'string' ||
          typeof item.reviewNote !== 'string' ||
          (item.annotationCount !== undefined &&
            (!int(item.annotationCount) || item.annotationCount > maxAnnotations)) ||
          typeof item.createdAt !== 'string' ||
          (item.reviewedAt !== null && typeof item.reviewedAt !== 'string')))
    )
      throw new Error('上架申请数据格式异常，请重新加载。');
  }
  return value as unknown as ListingPage;
}
export function parseListingReview(value: unknown, user: number, id: number): ListingReview {
  const page = parseListings(value, 'requests', user);
  const item: unknown = page.items[0];
  if (
    page.items.length !== 1 ||
    page.total !== 1 ||
    !object(item) ||
    item.id !== id ||
    !Array.isArray(item.annotations) ||
    item.annotations.length > maxAnnotations ||
    !item.annotations.every(isReviewAnnotation) ||
    (item.annotationCount !== undefined && item.annotationCount !== item.annotations.length) ||
    (item.imageUrl !== null && item.imageUrl !== `/web-api/listings.php?view=image&id=${id}`) ||
    (item.revision !== null && !int(item.revision))
  )
    throw new Error('审核结果数据格式异常，请重新加载。');
  return item as unknown as ListingReview;
}

/** A notification can refer to a much older request, independent of the currently visible page. */
export function useListingReview(requestId: Readonly<Ref<number | null>>) {
  const owner = useSocialOwner();
  const result = shallowRef<ListingReview | null>(null);
  async function load() {
    const id = requestId.value;
    if (!id || !owner.userId()) return;
    const identity = owner.identityKey();
    const next = await owner.run(false, async (signal, user) =>
      parseListingReview(
        await readJson<unknown>(`/web-api/listings.php?view=review&id=${id}`, signal),
        user!,
        id,
      ),
    );
    if (next && id === requestId.value && identity === owner.identityKey()) result.value = next;
  }
  watch(
    [owner.identityKey, requestId],
    () => {
      owner.reset();
      result.value = null;
      void load();
    },
    { immediate: true, flush: 'sync' },
  );
  return {
    review: computed(() => result.value),
    reviewPending: readonly(owner.pending),
    reviewError: readonly(owner.error),
    retryReview: load,
  };
}
export function useListings(view: 'charts' | 'requests') {
  const owner = useSocialOwner(),
    result = shallowRef<ListingPage | null>(null);
  watch(
    owner.identityKey,
    () => {
      owner.reset();
      result.value = null;
    },
    { flush: 'sync' },
  );
  async function load(page = 1, q = '') {
    if (!owner.userId() || !Number.isSafeInteger(page) || page < 1) return null;
    const next = await owner.run(false, async (signal, user) =>
      parseListings(
        await readJson<unknown>(
          `/web-api/listings.php?view=${view}&page=${page}&per_page=10&q=${encodeURIComponent(q)}`,
          signal,
        ),
        view,
        user!,
      ),
    );
    if (next) result.value = next;
    return next;
  }
  async function submit(chartId: number, statement: string, requestId: string) {
    const user = owner.userId(),
      csrf = owner.account.session.value?.csrf;
    if (!user || !csrf) return null;
    const ack = await owner.run(true, async (signal) => {
      const value = await postJson<unknown>(
        '/web-api/listings.php',
        { action: 'submit', chartId, statement, requestId, csrf },
        'listings',
        signal,
      );
      if (
        !object(value) ||
        value.viewerId !== user ||
        !int(value.requestId, 1) ||
        typeof value.replayed !== 'boolean'
      )
        throw new Error('上架申请数据格式异常，请重新加载。');
      return { requestId: value.requestId, replayed: value.replayed };
    });
    if (ack)
      owner.notice.value = ack.replayed
        ? '该谱面已有上架申请，请在记录中查看审核进度。'
        : '上架申请已提交，审核结果会通过站内消息通知。';
    return ack;
  }
  return {
    result: readonly(result),
    pending: readonly(owner.pending),
    busy: readonly(owner.busy),
    error: readonly(owner.error),
    notice: readonly(owner.notice),
    load,
    submit,
  };
}
