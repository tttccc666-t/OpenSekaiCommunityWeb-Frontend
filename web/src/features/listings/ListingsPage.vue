<script setup lang="ts">
import { vGlassPanel } from '../glass/glassPanel';
import UiButton from '../../components/UiButton.vue';
import UiLink from '../../components/UiLink.vue';

import { computed, ref, watch } from 'vue';
import { useRoute } from 'vue-router';
import AppIcon from '../../components/AppIcon.vue';
import ArtistPagination from '../artists/ArtistPagination.vue';
import { useAccount } from '../account/useAccount';
import ConfirmationImage from '../charts/ConfirmationImage.vue';
import { useListingReview, useListings, type ListingItem } from './useListings';
const route = useRoute();
const reviewId = computed(() => {
  // The outgoing view can still be mounted during the shell's page transition.
  if (route.path !== '/listings') return null;
  const id = route.query.id;
  if (id === undefined) return null;
  return typeof id === 'string' && /^[1-9][0-9]{0,11}$/.test(id) ? Number(id) : 0;
});
const account = useAccount(),
  charts = useListings('charts'),
  requests = useListings('requests');
const { review, reviewPending, reviewError, retryReview } = useListingReview(reviewId);
const records = computed(() => {
  if (reviewId.value === null) return requests.result.value?.items;
  return review.value ? [review.value] : [];
});
const search = ref(''),
  selected = ref<ListingItem | null>(null),
  statement = ref(''),
  requestKey = ref(''),
  localError = ref(''),
  submissionNotice = ref('');
const locked = computed(() => charts.pending.value || charts.busy.value || requests.pending.value);
function key() {
  return Array.from(crypto.getRandomValues(new Uint8Array(16)), (n) =>
    n.toString(16).padStart(2, '0'),
  ).join('');
}
function choose(item: ListingItem) {
  if (locked.value || item.pending) return;
  selected.value = item;
  requestKey.value = key();
  localError.value = '';
}
async function submit() {
  if (!selected.value || locked.value) return;
  localError.value = '';
  if (!statement.value.trim() || Array.from(statement.value).length > 2000) {
    localError.value = '请填写 1–2000 字的上架申请说明。';
    return;
  }
  const ack = await charts.submit(selected.value.id, statement.value.trim(), requestKey.value);
  if (ack) {
    submissionNotice.value = ack.replayed
      ? '该谱面已有上架申请，可在记录中查看。'
      : '上架申请已提交，审核结果会通过站内消息通知。';
    selected.value = null;
    statement.value = '';
    requestKey.value = '';
    await requests.load();
    await charts.load(1, search.value.trim());
  }
}
function status(value?: string) {
  return value === 'approved'
    ? '已通过'
    : value === 'rejected'
      ? '未通过'
      : value === 'pending'
        ? '等待审核'
        : value === 'cancelled'
          ? '已取消'
          : value || '已处理';
}
watch(
  () => [selected.value?.id, statement.value],
  () => {
    if (selected.value) requestKey.value = key();
  },
);
const identity = () =>
  `${account.session.value?.user?.id ?? ''}:${account.session.value?.csrf ?? ''}`;
watch(identity, () => {
  search.value = '';
  selected.value = null;
  statement.value = '';
  requestKey.value = '';
  submissionNotice.value = '';
  localError.value = '';
});
watch(
  [identity, reviewId],
  () => {
    if (route.path === '/listings' && account.session.value?.user && reviewId.value === null) {
      void charts.load(charts.result.value?.page, search.value.trim());
      void requests.load(requests.result.value?.page);
    }
  },
  { immediate: true },
);
if (!account.session.value && !account.pending.value) void account.refresh();
</script>
<template>
  <section class="listing-page" aria-labelledby="listing-heading">
    <header class="listing-heading">
      <div>
        <h1 id="listing-heading">
          <AppIcon name="shield" :size="26" />{{
            reviewId === null ? '谱面上架申请' : '上架审核结果'
          }}
        </h1>
        <p v-if="reviewId === null">分享创作思路，让作品获得更多看见。</p>
      </div>
      <UiLink class="btn btn-ghost" to="/inbox"><AppIcon name="bell" :size="17" />审核消息</UiLink>
    </header>
    <div v-if="account.pending.value" class="listing-empty" role="status">正在确认登录状态…</div>
    <div v-else-if="!account.session.value?.user" v-glass-panel class="listing-empty">
      <AppIcon name="lock" :size="35" />
      <h2>{{ reviewId === null ? '登录后提交上架申请' : '登录后查看审核结果' }}</h2>
      <p v-if="reviewId === null">未上架谱面已经公开展示，申请通过后会进入上架区。</p>
      <UiLink
        variant="filled"
        class="btn btn-primary"
        :to="{
          path: '/login',
          query: { return: reviewId ? `/listings?id=${reviewId}` : '/listings' },
        }"
        >登录社区</UiLink
      >
    </div>
    <div v-else :class="{ 'listing-layout': reviewId === null }">
      <section
        v-if="reviewId === null"
        v-glass-panel
        class="listing-panel"
        aria-labelledby="listing-form-title"
      >
        <h2 id="listing-form-title">选择你上传的谱面</h2>
        <p class="listing-muted">
          未上架和抽象区谱面可申请。每首谱面只能保留一份待处理申请，不消耗上传次数。
        </p>
        <form class="listing-search" @submit.prevent="charts.load(1, search.trim())">
          <input
            v-model="search"
            class="input"
            maxlength="100"
            placeholder="搜索曲名或谱面标题…"
            aria-label="搜索自己的谱面"
          /><UiButton class="btn btn-outline" :disabled="locked">
            <AppIcon name="search" :size="17" />搜索
          </UiButton>
        </form>
        <p v-if="charts.error.value" role="alert" class="inline-error">{{ charts.error.value }}</p>
        <p v-if="submissionNotice" role="status" class="listing-feedback">{{ submissionNotice }}</p>
        <div v-if="charts.pending.value" class="listing-muted" role="status">正在查找谱面…</div>
        <p v-else-if="charts.result.value?.items.length === 0" class="listing-muted">
          没有找到可申请的谱面。已上架或尚未发布的谱面不会列出。
        </p>
        <div class="listing-choices">
          <UiButton
            v-for="item in charts.result.value?.items"
            :key="item.id"
            type="button"
            class="listing-choice"
            :class="{ selected: selected?.id === item.id }"
            :disabled="locked || item.pending"
            :aria-pressed="selected?.id === item.id"
            @click="choose(item)"
          >
            <div>
              <strong>{{ item.title }}</strong
              ><small
                >{{ item.difficulty.toUpperCase() }} · {{ item.playLevel }} ·
                {{ item.zone === 'abstract' ? '抽象区' : '未上架' }}</small
              >
            </div>
            <span v-if="item.pending" class="listing-pending">审核中</span
            ><AppIcon v-else :name="selected?.id === item.id ? 'check' : 'plus'" :size="18" />
          </UiButton>
        </div>
        <ArtistPagination
          v-if="charts.result.value"
          :page="charts.result.value.page"
          :pages="charts.result.value.pages"
          :pending="locked"
          label="可申请谱面分页"
          @navigate="charts.load($event, search.trim())"
        />
        <form v-if="selected" class="listing-form" @submit.prevent="submit">
          <label for="listing-statement">申请说明 · {{ selected.title }}</label
          ><textarea
            id="listing-statement"
            v-model="statement"
            class="textarea"
            rows="5"
            maxlength="2000"
            placeholder="介绍谱面的制作思路、特色，以及希望上架的理由…"
            :disabled="charts.busy.value"
            required
          /><small>{{ Array.from(statement).length }} / 2000</small>
          <p v-if="localError" class="inline-error" role="alert">{{ localError }}</p>
          <UiButton variant="filled" class="btn btn-primary" :disabled="locked">
            <span v-if="charts.busy.value" class="loading loading-spinner loading-xs" /><AppIcon
              v-else
              name="upload"
              :size="17"
            />提交上架申请
          </UiButton>
        </form>
      </section>
      <section
        v-glass-panel
        class="listing-panel listing-history"
        aria-labelledby="listing-history-title"
      >
        <div class="listing-history-title">
          <h2 id="listing-history-title">{{ reviewId === null ? '申请记录' : '申请详情' }}</h2>
          <UiLink v-if="reviewId !== null" to="/listings" class="btn btn-ghost">
            <AppIcon name="chevron-left" :size="16" />返回全部申请
          </UiLink>
          <UiButton v-else class="btn btn-ghost" :disabled="locked" @click="requests.load()"
            >刷新</UiButton
          >
        </div>
        <p v-if="reviewId === 0" class="inline-error" role="alert">上架申请链接无效。</p>
        <div v-else-if="reviewError" class="inline-error" role="alert">
          {{ reviewError }}
          <UiButton class="btn btn-ghost" @click="retryReview">重新加载</UiButton>
        </div>
        <p v-else-if="reviewPending" role="status" class="listing-muted">正在加载审核结果…</p>
        <p v-else-if="reviewId === null && requests.error.value" class="inline-error" role="alert">
          {{ requests.error.value }}
        </p>
        <p
          v-else-if="reviewId === null && requests.pending.value"
          class="listing-muted"
          role="status"
        >
          正在加载审核记录…
        </p>
        <p v-else-if="reviewId === null && records?.length === 0" class="listing-muted">
          暂无上架申请。提交后可在这里随时查看进度。
        </p>
        <ol class="listing-records">
          <li v-for="item in records" :key="item.id">
            <div class="listing-record-heading">
              <RouterLink :to="{ path: '/chart', query: { id: item.chartId } }">{{
                item.title
              }}</RouterLink
              ><span :class="['listing-status', item.status]">{{ status(item.status) }}</span>
            </div>
            <p>{{ item.statement }}</p>
            <blockquote v-if="item.reviewNote">
              <strong>审核备注</strong>{{ item.reviewNote }}
            </blockquote>
            <div v-if="review?.annotations.length" class="listing-annotations">
              <h3>谱面批注 · {{ review.annotations.length }} 处</h3>
              <ConfirmationImage
                v-if="review.imageUrl"
                :key="review.id"
                :src="review.imageUrl"
                :title="review.title"
                :annotations="review.annotations"
                auto-open
              />
              <p v-else>审核时的确认图暂不可用，仍可查看以下批注。</p>
              <ol>
                <li v-for="(entry, index) in review.annotations" :key="index">{{ entry.text }}</li>
              </ol>
            </div>
            <div class="listing-meta">
              <time>{{ item.createdAt?.slice(0, 16) }} 提交</time>
              <time v-if="review?.reviewedAt">{{ review.reviewedAt.slice(0, 16) }} 审核</time>
              <UiLink
                v-if="reviewId === null && (item.annotationCount || item.reviewedAt)"
                :to="{ path: '/listings', query: { id: item.id } }"
                class="btn btn-outline"
              >
                <AppIcon :name="item.annotationCount ? 'expand' : 'shield'" :size="16" />
                {{ item.annotationCount ? `查看 ${item.annotationCount} 处批注` : '查看审核结果' }}
              </UiLink>
            </div>
          </li>
        </ol>
        <ArtistPagination
          v-if="reviewId === null && requests.result.value"
          :page="requests.result.value.page"
          :pages="requests.result.value.pages"
          :pending="locked"
          label="上架申请记录分页"
          @navigate="requests.load($event)"
        />
      </section>
    </div>
  </section>
</template>
<style scoped>
.listing-page {
  max-width: 1120px;
  margin: 28px auto 64px;
  min-width: 0;
}
.listing-heading {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 16px;
  margin-bottom: 28px;
}
.listing-heading h1 {
  display: flex;
  gap: 12px;
  align-items: center;
  font-size: 1.75rem;
}
.listing-heading p,
.listing-muted {
  font-size: 0.75rem;
  color: color-mix(in srgb, var(--color-base-content) 62%, transparent);
  line-height: 1.9;
  margin-top: 8px;
}
.listing-layout {
  display: grid;
  grid-template-columns: minmax(0, 1.15fr) minmax(0, 1fr);
  gap: 20px;
  align-items: start;
}
.listing-panel {
  padding: 24px;
  border: 1px solid var(--color-base-300);
  background: var(--color-base-100);
  border-radius: 18px;
  min-width: 0;
}
.listing-panel h2 {
  font-size: 1.0625rem;
}
.listing-search {
  display: flex;
  gap: 10px;
  margin: 20px 0 14px;
}
.listing-search .input {
  min-width: 0;
  flex: 1;
}
.listing-choices {
  display: grid;
  gap: 8px;
}
.listing-choice {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  text-align: left;
  min-width: 0;
  padding: 14px;
  border: 1px solid var(--color-base-300);
  border-radius: 11px;
  background: var(--color-base-100);
  color: inherit;
  cursor: pointer;
  transition:
    background 0.2s,
    border-color 0.2s;
}
.listing-choice > div {
  min-width: 0;
}
.listing-choice strong {
  display: block;
  font-size: 0.8125rem;
  overflow-wrap: anywhere;
  line-height: 1.65;
}
.listing-choice small {
  display: block;
  font-size: 0.625rem;
  opacity: 0.6;
  margin-top: 4px;
}
.listing-choice.selected {
  background: var(--color-secondary);
  border-color: var(--color-primary);
}
.listing-choice:disabled {
  opacity: 0.6;
  cursor: default;
}
.listing-choice > svg {
  flex-shrink: 0;
  color: var(--color-primary);
}
.listing-pending {
  font-size: 0.625rem;
  white-space: nowrap;
}
.listing-form {
  display: grid;
  gap: 10px;
  border-top: 1px solid var(--color-base-300);
  padding-top: 22px;
  margin-top: 22px;
}
.listing-form label {
  font-size: 0.75rem;
  font-weight: 650;
  overflow-wrap: anywhere;
}
.listing-form textarea {
  width: 100%;
  min-height: 130px;
}
.listing-form small {
  font-size: 0.625rem;
  opacity: 0.6;
  text-align: right;
}
.listing-form .btn {
  justify-self: end;
}
.listing-history-title {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}
.listing-records {
  display: grid;
  gap: 16px;
  list-style: none;
  margin-top: 16px;
  padding: 0;
}
.listing-records > li + li {
  border-top: 1px solid var(--color-base-300);
  padding-top: 18px;
}
.listing-record-heading {
  display: flex;
  align-items: start;
  justify-content: space-between;
  gap: 10px;
}
.listing-record-heading a {
  font-size: 0.8125rem;
  font-weight: 650;
  overflow-wrap: anywhere;
}
.listing-status {
  flex-shrink: 0;
  font-size: 0.625rem;
  border-radius: 6px;
  padding: 3px 7px;
  background: var(--color-base-200);
  color: var(--color-primary);
}
.listing-status.approved {
  background: #19885b15;
  color: #219468;
}
.listing-status.rejected {
  background: #bc3c3c15;
  color: #c35e5e;
}
.listing-records p {
  font-size: 0.75rem;
  line-height: 1.9;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
  opacity: 0.7;
  margin-top: 8px;
}
.listing-records blockquote {
  font-size: 0.75rem;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
  line-height: 1.8;
  background: var(--color-base-200);
  padding: 12px;
  border-radius: 9px;
  margin-top: 10px;
}
.listing-records blockquote strong {
  display: block;
  font-size: 0.625rem;
  color: var(--color-primary);
  margin-bottom: 4px;
}
.listing-annotations {
  margin-top: 20px;
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 12px;
  font-size: 0.875rem;
}
.listing-annotations h3 {
  font-weight: 650;
}
.listing-annotations ol {
  padding-inline-start: 1.65rem;
  list-style: decimal;
  line-height: 1.8;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}
.listing-annotations li::marker {
  color: var(--color-primary);
  font-weight: 650;
}
.listing-meta {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: center;
  margin-top: 12px;
  gap: 8px;
}
.listing-meta time {
  display: block;
  font-size: 0.625rem;
  opacity: 0.5;
}
.listing-empty {
  display: grid;
  justify-items: center;
  gap: 16px;
  padding: 65px 20px;
  border: 1px dashed var(--color-base-300);
  border-radius: 20px;
  text-align: center;
}
.listing-empty h2 {
  font-size: 1.125rem;
}
.listing-empty p {
  font-size: 0.8125rem;
  opacity: 0.65;
}
.listing-feedback {
  background: var(--color-secondary);
  color: var(--color-primary);
  padding: 12px;
  border-radius: 10px;
  font-size: 0.75rem;
  line-height: 1.8;
  margin: 14px 0;
}
@media (max-width: 900px) {
  .listing-layout {
    grid-template-columns: 1fr;
  }
}
@media (max-width: 600px) {
  .listing-page {
    margin-top: 12px;
  }
  .listing-heading {
    align-items: start;
  }
  .listing-heading h1 {
    font-size: 1.375rem;
  }
  .listing-heading > .btn {
    font-size: 0.625rem;
    padding-inline: 7px;
  }
  .listing-panel {
    padding: 18px;
  }
  .listing-search .btn {
    font-size: 0.6875rem;
    padding-inline: 10px;
  }
}
@media (prefers-reduced-motion: reduce) {
  .listing-choice {
    transition: none;
  }
}
</style>
