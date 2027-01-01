<script setup lang="ts">
import { allowed } from '../account/staff';
import { tr } from '../../i18n';

import PendingDot from '../admin/PendingDot.vue';
import { vGlassPanel } from '../glass/glassPanel';
import UiButton from '../../components/UiButton.vue';
import UiLink from '../../components/UiLink.vue';
import UiSelect from '../../components/UiSelect.vue';

import { computed, reactive, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import AppIcon from '../../components/AppIcon.vue';
import PublicAvatar from '../../components/PublicAvatar.vue';
import ArtistPagination from '../artists/ArtistPagination.vue';
import ChartActions from '../charts/ChartActions.vue';
import ConfirmationImage from '../charts/ConfirmationImage.vue';
import { useAccount } from '../account/useAccount';
import EventChartSummary from './EventChartSummary.vue';
import {
  eventIdFromQuery,
  reviewStatusLabels,
  requestKey,
  scoreInput,
  type ReviewEntry,
  type ReviewFilter,
  type ReviewStatus,
} from './contract';
import { useEventActions } from './useEventActions';
interface Draft {
  status: ReviewStatus;
  score: string | number;
  comment: string;
  version: string;
  key: string;
  dirty: boolean;
  conflict: boolean;
  awaitingRefresh: boolean;
}
const account = useAccount(),
  route = useRoute(),
  router = useRouter(),
  review = useEventActions('review'),
  drafts = reactive<Record<string, Draft>>({}),
  search = ref(''),
  savedNotice = ref(''),
  localError = ref('');
const eventId = computed(() => eventIdFromQuery(route.query.id)),
  page = computed(() => {
    const n = Number(route.query.page ?? 1);
    return Number.isSafeInteger(n) && n > 0 ? n : 1;
  }),
  q = computed(() => (typeof route.query.q === 'string' ? route.query.q : '')),
  status = computed<ReviewFilter>(() =>
    ['pending', 'approved', 'rejected'].includes(String(route.query.status))
      ? (route.query.status as ReviewStatus)
      : 'all',
  ),
  user = computed(() => account.session.value?.user),
  isAdmin = computed(() => Boolean(user.value && allowed(user.value, 'events'))),
  locked = computed(() => review.pending.value || review.busy.value);
const entryKey = (entry: ReviewEntry) => `${entry.eventId}:${entry.chartId}`;
function clearDrafts() {
  for (const key of Object.keys(drafts)) delete drafts[key];
  savedNotice.value = '';
  localError.value = '';
}
function freshDraft(entry: ReviewEntry): Draft {
  return {
    status: entry.reviewStatus ?? 'pending',
    score: entry.reviewScore === null ? '' : String(entry.reviewScore),
    comment: entry.reviewComment,
    version: entry.version,
    key: requestKey(),
    dirty: false,
    conflict: false,
    awaitingRefresh: false,
  };
}
function syncDrafts(entries: readonly ReviewEntry[]) {
  for (const entry of entries) {
    const key = entryKey(entry),
      prior = drafts[key];
    if (!entry.canReview || !entry.chart.available) {
      delete drafts[key];
      continue;
    }
    if (!prior || !prior.dirty) drafts[key] = freshDraft(entry);
    else if (prior.version !== entry.version) prior.conflict = true;
  }
  const keys = Object.keys(drafts);
  if (keys.length > 100)
    for (const key of keys.filter((key) => !drafts[key]?.dirty).slice(0, keys.length - 100))
      delete drafts[key];
}
function changed(entry: ReviewEntry) {
  const draft = drafts[entryKey(entry)];
  if (!draft) return;
  draft.dirty = true;
  draft.key = requestKey();
  localError.value = '';
}
function restore(entry: ReviewEntry) {
  drafts[entryKey(entry)] = freshDraft(entry);
  localError.value = '';
}
function navigate(target = 1, nextStatus = status.value, query = q.value) {
  void router.push({
    path: '/admin-events',
    query: {
      ...(eventId.value > 0 ? { id: eventId.value } : {}),
      ...(target > 1 ? { page: target } : {}),
      ...(nextStatus !== 'all' ? { status: nextStatus } : {}),
      ...(query ? { q: query } : {}),
    },
  });
}
async function refresh() {
  return review.load(eventId.value, q.value, page.value, status.value);
}
async function save(entry: ReviewEntry) {
  const draft = drafts[entryKey(entry)],
    owner = user.value?.id;
  if (
    !draft ||
    !owner ||
    locked.value ||
    draft.conflict ||
    draft.awaitingRefresh ||
    !entry.canReview ||
    !entry.chart.available
  )
    return;
  localError.value = '';
  const score = scoreInput(draft.score);
  if (score === 'invalid' || Array.from(draft.comment).length > 1000) {
    localError.value = tr('评分须为 0–100 的数字或留空，评语最多 1000 个字符。');
    return;
  }
  const ack = await review.review(
    entry.eventId,
    entry.chartId,
    draft.status,
    score,
    draft.comment.trim(),
    draft.version,
    draft.key,
  );
  if (!ack || account.session.value?.user?.id !== owner) return;
  draft.dirty = false;
  draft.awaitingRefresh = true;
  savedNotice.value = tr('谱面 #{0} 的评审已保存，参赛者将收到站内消息。', entry.chartId);
  await refresh();
}
watch(
  () => review.data.value?.items,
  (entries) => {
    if (entries) syncDrafts(entries);
  },
  { flush: 'sync', immediate: true },
);
watch(() => [eventId.value, user.value?.id, account.session.value?.csrf], clearDrafts, {
  flush: 'sync',
});
watch(
  () => [
    eventId.value,
    page.value,
    q.value,
    status.value,
    user.value?.id,
    account.session.value?.csrf,
  ],
  () => {
    search.value = q.value;
    if (isAdmin.value) void refresh();
  },
  { immediate: true },
);
if (!account.session.value && !account.pending.value) void account.refresh();
</script>
<template>
  <section class="event-review-page" aria-labelledby="event-review-heading">
    <header class="event-review-heading">
      <div>
        <RouterLink to="/admin" class="event-review-back"
          ><AppIcon name="arrow" class="rotate-arrow" :size="14" />{{ tr('管理后台') }}</RouterLink
        >
        <h1 id="event-review-heading">{{ tr('活动谱面评审') }}</h1>
        <p>
          {{
            review.data.value?.event?.title || tr('管理全部活动的参赛谱面，保留每一份创作的反馈。')
          }}
        </p>
      </div>
      <UiLink
        v-if="eventId > 0"
        class="btn btn-outline"
        :to="{ path: '/event', query: { id: eventId } }"
        ><AppIcon name="external" :size="17" />{{ tr('活动页面') }}</UiLink
      >
    </header>
    <div v-if="account.pending.value && !user" class="event-review-empty" role="status">
      {{ tr('正在检查管理权限…') }}
    </div>
    <div v-else-if="!isAdmin" class="event-review-empty">
      <AppIcon name="lock" :size="34" />
      <h2>{{ tr('需要管理员权限') }}</h2>
      <p>{{ tr('报名与评审记录由当前站点管理员处理。') }}</p>
      <UiLink
        variant="filled"
        v-if="!user"
        class="btn btn-primary"
        :to="{
          path: '/login',
          query: { return: `/admin-events${eventId > 0 ? `?id=${eventId}` : ''}` },
        }"
        >{{ tr('登录管理员账户') }}</UiLink
      ><UiLink v-else class="btn btn-outline" to="/">{{ tr('返回谱面广场') }}</UiLink>
    </div>
    <template v-else>
      <form
        v-glass-panel
        class="event-review-filters"
        role="search"
        @submit.prevent="navigate(1, status, search.trim())"
      >
        <label class="event-review-search"
          ><span>{{ tr('搜索参赛作品') }}</span
          ><input
            v-model="search"
            class="input"
            maxlength="100"
            :placeholder="tr('曲名、谱师或谱面标题…')" /></label
        ><label
          ><span>{{ tr('评审状态') }}</span
          ><UiSelect
            :label="tr('评审状态')"
            :options="{ all: tr('全部状态'), ...reviewStatusLabels }"
            :model-value="status"
            :disabled="locked"
            @change="navigate(1, $event)" /></label
        ><UiButton variant="filled" class="btn btn-primary" :disabled="locked">
          <AppIcon name="search" :size="17" />{{ tr('搜索') }}</UiButton
        ><UiButton type="button" class="btn btn-outline" :disabled="locked" @click="refresh">
          <AppIcon name="refresh" :size="17" />{{ tr('刷新') }}
        </UiButton>
      </form>
      <p class="event-review-help">
        {{
          tr(
            '搜索、翻页与刷新会保留本活动未保存的评语草稿；换账号或活动时清空。谱面已不可用的记录仅供查阅，不能评审。',
          )
        }}
      </p>
      <p v-if="savedNotice" class="event-review-notice" role="status">
        <AppIcon name="check" :size="17" />{{ savedNotice }}
      </p>
      <p v-if="localError || review.error.value" class="event-review-error" role="alert">
        {{ localError || review.error.value
        }}<span v-if="review.error.value">{{
          tr('请求失败不代表没有保存。请保留草稿，先刷新确认或重试原提交，不会自动重复提交。')
        }}</span>
      </p>
      <div class="event-review-results-heading">
        <h2>{{ eventId === 0 ? tr('全部活动参赛记录') : tr('参赛作品') }}</h2>
        <span v-if="review.data.value">{{ review.data.value.total }} {{ tr('份作品') }}</span>
      </div>
      <div
        v-if="review.pending.value && !review.data.value"
        class="event-review-empty"
        role="status"
      >
        <span class="loading loading-spinner" />{{ tr('正在读取参赛记录…') }}
      </div>
      <div v-else-if="review.data.value?.items.length === 0" class="event-review-empty">
        <AppIcon name="check" :size="34" />
        <h2>{{ tr('暂无匹配的参赛记录') }}</h2>
        <p>{{ tr('可以更换关键词或评审状态后重试。') }}</p>
      </div>
      <div class="event-review-grid" :aria-busy="locked">
        <article
          v-for="entry in review.data.value?.items"
          :key="entryKey(entry)"
          v-glass-panel
          class="event-review-card"
        >
          <div v-if="eventId === 0" class="event-entry-event">
            <AppIcon name="trophy" :size="15" /><RouterLink
              :to="{ path: '/event', query: { id: entry.eventId } }"
              >{{ entry.event.title }}</RouterLink
            >
          </div>
          <EventChartSummary :chart="entry.chart" />
          <div class="event-entry-person">
            <PublicAvatar :name="entry.user.username" :size="24" /><span>{{
              entry.user.username
            }}</span
            ><time>{{ entry.submittedAt.slice(0, 16) }} {{ tr('报名') }}</time>
            <PendingDot v-if="entry.reviewStatus === 'pending' && entry.canReview" :count="1" />
          </div>
          <template v-if="entry.chart.available"
            ><div class="event-review-evidence">
              <div v-if="entry.chart.imageUrl" class="event-review-preview">
                <span>{{ tr('谱面确认图') }}</span
                ><ConfirmationImage
                  :src="entry.chart.imageUrl"
                  :title="entry.chart.title ?? tr('参赛谱面')"
                  compact
                />
              </div>
              <p v-else class="event-evidence-empty">
                <AppIcon name="info" :size="17" />{{
                  tr('确认图暂不可用，可下载或使用在线预览评审。')
                }}
              </p>
              <ChartActions :id="entry.chartId" /></div></template
          ><template v-if="entry.canReview && entry.chart.available && drafts[entryKey(entry)]"
            ><form class="event-entry-review-form" @submit.prevent="save(entry)">
              <fieldset :disabled="locked">
                <div class="event-entry-review-fields">
                  <label
                    >{{ tr('评审状态')
                    }}<UiSelect
                      v-model="drafts[entryKey(entry)]!.status"
                      :label="tr('评审状态')"
                      :options="reviewStatusLabels"
                      :disabled="locked"
                      @change="changed(entry)" /></label
                  ><label
                    >{{ tr('评分（可选）')
                    }}<input
                      v-model="drafts[entryKey(entry)]!.score"
                      class="input"
                      type="number"
                      min="0"
                      max="100"
                      step="any"
                      inputmode="decimal"
                      placeholder="0–100"
                      @input="changed(entry)"
                  /></label>
                </div>
                <label
                  >{{ tr('评审意见')
                  }}<textarea
                    v-model="drafts[entryKey(entry)]!.comment"
                    class="textarea"
                    rows="4"
                    maxlength="2000"
                    :placeholder="tr('记录谱面表现、改进方向或评审依据…')"
                    @input="changed(entry)"
                  />
                </label>
              </fieldset>
              <div class="event-review-draft-status">
                <span>{{ Array.from(drafts[entryKey(entry)]!.comment).length }} / 1000</span
                ><span v-if="drafts[entryKey(entry)]!.dirty">{{ tr('草稿未保存') }}</span>
              </div>
              <p
                v-if="drafts[entryKey(entry)]!.conflict"
                class="event-review-conflict"
                role="alert"
              >
                {{
                  tr(
                    '此记录已被其他管理员更新，原草稿保留在输入框中。请先复制备份，再选择载入最新记录。',
                  )
                }}<UiButton
                  type="button"
                  class="btn btn-ghost"
                  :disabled="locked"
                  @click="restore(entry)"
                >
                  {{ tr('放弃草稿，载入最新') }}
                </UiButton>
              </p>
              <p
                v-if="drafts[entryKey(entry)]!.awaitingRefresh"
                class="event-review-conflict"
                role="status"
              >
                {{ tr('评审已保存，正在确认最新版本。如列表刷新失败，请手动刷新后继续编辑。') }}
              </p>
              <footer>
                <UiButton
                  type="button"
                  class="btn btn-ghost"
                  :disabled="locked"
                  @click="restore(entry)"
                >
                  {{ tr('还原本条') }}</UiButton
                ><UiButton
                  variant="filled"
                  class="btn btn-primary"
                  :disabled="
                    locked ||
                    drafts[entryKey(entry)]!.conflict ||
                    drafts[entryKey(entry)]!.awaitingRefresh ||
                    Array.from(drafts[entryKey(entry)]!.comment).length > 1000
                  "
                >
                  <span
                    v-if="review.busy.value"
                    class="loading loading-spinner loading-xs"
                  /><AppIcon v-else name="check" :size="17" />{{ tr('保存评审') }}
                </UiButton>
              </footer>
            </form></template
          >
          <p v-else class="event-evidence-empty">
            {{ tr('此记录当前不可评审；不会显示私有谱面资源或执行下载。') }}
          </p>
        </article>
      </div>
      <ArtistPagination
        v-if="review.data.value"
        :page="review.data.value.page"
        :pages="review.data.value.pages"
        :pending="locked"
        :label="tr('活动评审分页')"
        @navigate="navigate($event)"
      />
    </template>
  </section>
</template>
<style scoped>
.event-review-page {
  max-width: 1180px;
  margin: 20px auto 64px;
  min-width: 0;
}
.event-review-heading {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  margin-bottom: 27px;
}
.event-review-back {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 0.6875rem;
  color: var(--color-primary);
  margin-bottom: 10px;
}
.event-review-heading h1 {
  font-size: 1.8125rem;
  line-height: 1.6;
}
.event-review-heading p {
  font-size: 0.75rem;
  line-height: 1.9;
  opacity: 0.6;
  margin-top: 6px;
  max-width: 660px;
}
.event-review-page .btn {
  min-height: 44px;
  height: auto;
  font-size: 0.75rem;
}
.event-review-filters {
  display: flex;
  align-items: end;
  gap: 10px;
  flex-wrap: wrap;
  padding: 18px;
  background: var(--color-base-100);
  border: 1px solid var(--color-base-300);
  border-radius: 14px;
}
.event-review-filters label {
  display: grid;
  gap: 8px;
  min-width: 0;
  font-size: 0.6875rem;
  font-weight: 600;
}
.event-review-filters .event-review-search {
  flex: 1;
  min-width: 220px;
}
.event-review-filters .input,
.event-review-filters .select {
  width: 100%;
  min-width: 0;
  min-height: 44px;
  font-size: 1rem;
}
.event-review-help {
  font-size: 0.6875rem;
  line-height: 1.9;
  opacity: 0.6;
  margin: 12px 3px 24px;
}
.event-review-results-heading {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin: 20px 0 15px;
}
.event-review-results-heading h2 {
  font-size: 1.0625rem;
}
.event-review-results-heading > span {
  font-size: 0.6875rem;
  opacity: 0.5;
}
.event-review-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 18px;
  align-items: start;
}
.event-review-card {
  min-width: 0;
  padding: 22px;
  border: 1px solid var(--color-base-300);
  border-radius: 17px;
  background: var(--color-base-100);
}
.event-entry-event {
  display: flex;
  align-items: start;
  gap: 7px;
  margin-bottom: 15px;
  font-size: 0.6875rem;
  color: var(--color-primary);
  line-height: 1.8;
}
.event-entry-person {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
  font-size: 0.6875rem;
  margin-top: 15px;
}
.event-entry-person time {
  font-size: 0.625rem;
  opacity: 0.5;
  margin-left: auto;
}
.event-entry-review-form {
  margin-top: 20px;
  border-top: 1px solid var(--color-base-300);
  padding-top: 18px;
}
.event-entry-review-form fieldset {
  border: 0;
  padding: 0;
  min-width: 0;
  display: grid;
  gap: 14px;
}
.event-entry-review-fields {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
  gap: 12px;
}
.event-entry-review-form label {
  display: grid;
  gap: 8px;
  font-size: 0.6875rem;
  font-weight: 600;
  min-width: 0;
}
.event-entry-review-form .select,
.event-entry-review-form .input,
.event-entry-review-form .textarea {
  font-size: 1rem;
  min-height: 44px;
  width: 100%;
  min-width: 0;
}
.event-entry-review-form .textarea {
  line-height: 1.8;
  min-height: 116px;
}
.event-review-draft-status {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  font-size: 0.625rem;
  opacity: 0.6;
  line-height: 1.8;
  margin-top: 8px;
}
.event-entry-review-form footer {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
  flex-wrap: wrap;
  margin-top: 16px;
}
.event-review-evidence {
  margin-top: 17px;
}
.event-review-preview > span {
  display: block;
  font-size: 0.6875rem;
  opacity: 0.6;
  margin-bottom: 9px;
}
.event-review-preview :deep(.confirmation-trigger.confirmation-compact) {
  width: 100%;
  height: 96px;
}
.event-review-preview :deep(.confirmation-trigger.confirmation-compact > img) {
  width: 100%;
  height: 100%;
  object-fit: contain;
}
.event-review-evidence :deep(.chart-primary-actions) {
  margin-top: 14px;
  padding-top: 14px;
}
.event-review-evidence :deep(.download-hint) {
  font-size: 0.625rem;
}
.event-evidence-empty {
  display: flex;
  gap: 8px;
  align-items: start;
  padding: 13px 15px;
  background: var(--color-base-200);
  border-radius: 10px;
  font-size: 0.6875rem;
  line-height: 1.9;
  opacity: 0.7;
  margin-top: 15px;
}
.event-evidence-empty > svg {
  flex-shrink: 0;
  margin-top: 2px;
}
.event-review-notice {
  display: flex;
  align-items: start;
  gap: 8px;
  background: var(--color-secondary);
  color: var(--color-primary);
  padding: 12px 15px;
  border-radius: 11px;
  font-size: 0.75rem;
  line-height: 1.9;
  margin: 15px 0;
}
.event-review-error {
  font-size: 0.75rem;
  line-height: 1.9;
  color: var(--color-error, #bd5966);
  overflow-wrap: anywhere;
  margin: 14px 0;
}
.event-review-error span {
  display: block;
  font-size: 0.6875rem;
  margin-top: 6px;
}
.event-review-conflict {
  font-size: 0.6875rem;
  line-height: 1.9;
  background: var(--color-base-200);
  border-radius: 10px;
  padding: 12px;
  margin-top: 12px;
}
.event-review-conflict .btn {
  font-size: 0.6875rem;
  padding-inline: 8px;
}
.event-review-empty {
  display: grid;
  justify-items: center;
  gap: 16px;
  padding: 64px 20px;
  text-align: center;
  border: 1px dashed var(--color-base-300);
  border-radius: 18px;
}
.event-review-empty h2 {
  font-size: 1.125rem;
}
.event-review-empty p {
  font-size: 0.8125rem;
  opacity: 0.6;
  line-height: 1.9;
}
@media (max-width: 950px) {
  .event-review-grid {
    grid-template-columns: 1fr;
  }
}
@media (max-width: 600px) {
  .event-review-page {
    margin-top: 12px;
  }
  .event-review-heading {
    align-items: start;
  }
  .event-review-heading h1 {
    font-size: 1.5rem;
  }
  .event-review-heading > .btn {
    font-size: 0.625rem;
    padding-inline: 8px;
  }
  .event-review-filters {
    padding: 15px;
    gap: 10px;
  }
  .event-review-search {
    flex-basis: 100%;
  }
  .event-review-filters > label:not(.event-review-search) {
    flex: 1;
  }
  .event-review-filters > .btn {
    padding-inline: 11px;
    font-size: 0.6875rem;
  }
  .event-review-card {
    padding: 17px;
    border-radius: 14px;
  }
  .event-entry-person time {
    flex-basis: 100%;
    margin-left: 32px;
  }
  .event-entry-review-form footer > .btn {
    font-size: 0.6875rem;
  }
}
</style>
