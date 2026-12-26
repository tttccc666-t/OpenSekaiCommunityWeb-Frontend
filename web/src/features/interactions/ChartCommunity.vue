<script setup lang="ts">
import { tr } from '../../i18n';

import { vGlassPanel } from '../glass/glassPanel';
import UiButton from '../../components/UiButton.vue';
import UiLink from '../../components/UiLink.vue';
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { surfaceStyle } from '../../lib/preferences';
import GlisseControl from '../glass/GlisseControl.vue';
import GlisseSurface from '../glass/GlisseSurface.vue';
import AppIcon from '../../components/AppIcon.vue';
import PublicAvatar from '../../components/PublicAvatar.vue';
import ArtistPagination from '../artists/ArtistPagination.vue';
import { useAccount } from '../account/useAccount';
import { createCommentRequestId, type CommentItem } from './contract';
import InteractionIcon from './InteractionIcon.vue';
import { useInteractions } from './useInteractions';

const props = defineProps<{ chartId: number }>();
const account = useAccount(),
  interactions = useInteractions();
const data = interactions.result;
const body = ref(''),
  rating = ref<number | null>(null),
  reply = ref<CommentItem | null>(null),
  localError = ref('');
const requestId = ref(createCommentRequestId());
const textarea = ref<HTMLTextAreaElement>();
const dialog = ref<HTMLDialogElement | InstanceType<typeof GlisseSurface>>();
const dialogKind = ref<'delete' | 'report' | null>(null),
  selected = ref<CommentItem | null>(null);
const reportReason = ref('不友善或攻击性内容'),
  reportDetail = ref(''),
  dialogError = ref('');
const glass = computed(() => surfaceStyle.value === 'glass');
const glassDialog = computed(() => glass.value && dialogKind.value === 'report');
const reportReasons = [
  '不友善或攻击性内容',
  '广告或垃圾信息',
  '违法违规或不适宜内容',
  '泄露隐私',
  '其他原因',
];
function nativeDialog() {
  return dialog.value instanceof HTMLDialogElement ? dialog.value : undefined;
}
watch([reportReason, reportDetail], () => {
  dialogError.value = '';
});
const user = computed(() => account.session.value?.user ?? null);
const blocked = computed(
  () =>
    interactions.busy.value ||
    interactions.pending.value ||
    account.busy.value ||
    interactions.reauthNeeded.value,
);
const canWrite = computed(() =>
  Boolean(user.value && data.value?.viewer.userId === user.value.id && !blocked.value),
);
const loginUrl = computed(() => ({
  path: '/login',
  query: { return: `/chart?id=${props.chartId}#comments` },
}));
const count = computed(() => Array.from(body.value).length);
let disposed = false;
function newDraft() {
  body.value = '';
  rating.value = null;
  reply.value = null;
  requestId.value = createCommentRequestId();
  localError.value = '';
}
watch(
  [body, rating, () => reply.value?.id],
  () => {
    requestId.value = createCommentRequestId();
    localError.value = '';
  },
  { flush: 'sync' },
);
watch(
  () => props.chartId,
  () => {
    interactions.reset();
    newDraft();
    closeDialog();
    void interactions.load(props.chartId);
  },
);
watch(
  () => account.session.value?.user?.id ?? null,
  () => {
    interactions.reset();
    newDraft();
    closeDialog();
    void interactions.load(props.chartId);
  },
);
onMounted(async () => {
  await account.refresh();
  if (!disposed) await interactions.load(props.chartId);
});
onBeforeUnmount(() => {
  disposed = true;
  closeDialog();
});
async function recheck() {
  await account.refresh();
  if (!disposed) await interactions.load(props.chartId, data.value?.page ?? 1);
}
async function react(value: -1 | 1) {
  if (!canWrite.value) return;
  const reaction = data.value?.viewer.reaction === value ? 0 : value;
  await interactions.mutate('reaction', { reaction });
}
async function submit() {
  if (!canWrite.value) return;
  if (!body.value.trim() || count.value > 1000) {
    localError.value = tr('请填写 1–1000 个字符的评论。');
    return;
  }
  // Server clamps this reviewed maximum to the real last page, including
  // tombstones and concurrent comments; do not guess from a stale count.
  const page = 1000000;
  const ack = await interactions.mutate(
    'comment',
    {
      body: body.value.trim(),
      rating: reply.value ? null : rating.value,
      parentId: reply.value?.id ?? null,
      requestId: requestId.value,
    },
    page,
  );
  if (ack && !disposed) newDraft();
}
async function startReply(item: CommentItem) {
  if (!canWrite.value || item.status !== 'visible') return;
  reply.value = item;
  rating.value = null;
  await nextTick();
  textarea.value?.focus();
  textarea.value?.scrollIntoView?.({
    behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
    block: 'center',
  });
}
function openDialog(kind: 'delete' | 'report', item: CommentItem) {
  if (!canWrite.value) return;
  dialogKind.value = kind;
  selected.value = item;
  reportReason.value = '不友善或攻击性内容';
  reportDetail.value = '';
  dialogError.value = '';
  if (!glass.value) nativeDialog()?.showModal();
}
function closeDialog() {
  nativeDialog()?.close();
  dialogKind.value = null;
  selected.value = null;
  dialogError.value = '';
}
async function confirmDialog() {
  const item = selected.value,
    kind = dialogKind.value;
  if (!item || !kind || !canWrite.value) return;
  const reason =
    reportReason.value === '其他原因'
      ? reportDetail.value.trim()
      : `${reportReason.value}${reportDetail.value.trim() ? `：${reportDetail.value.trim()}` : ''}`;
  if (kind === 'report' && (!reason || Array.from(reason).length > 300)) {
    dialogError.value = tr('请填写 1–300 字的举报理由（含原因名称）。');
    return;
  }
  closeDialog();
  const ack = await interactions.mutate(kind === 'delete' ? 'delete-comment' : 'report-comment', {
    commentId: item.id,
    ...(kind === 'report' ? { reason } : {}),
  });
  if (ack && kind === 'delete' && reply.value?.id === item.id) reply.value = null;
}
</script>
<template>
  <section id="comments" class="chart-community" aria-labelledby="community-title">
    <header class="community-heading">
      <h2 id="community-title">
        {{ tr('社区评论') }}
        <span v-if="data" class="community-count">{{ data.stats.commentsCount }}</span>
      </h2>
      <div v-if="data" class="community-feedback" :aria-label="tr('谱面反馈')">
        <div class="community-reactions">
          <UiButton
            type="button"
            class="btn btn-outline"
            :class="{ 'reaction-active': data.viewer.reaction === 1 }"
            :variant="data.viewer.reaction === 1 ? 'filled' : 'glass'"
            :disabled="!canWrite"
            :aria-pressed="data.viewer.reaction === 1"
            :aria-label="tr('点赞谱面')"
            @click="react(1)"
          >
            <InteractionIcon name="like" :size="18" /><span>{{ data.stats.likes }}</span>
          </UiButton>
          <UiButton
            type="button"
            class="btn btn-outline"
            :class="{ 'reaction-active': data.viewer.reaction === -1 }"
            :variant="data.viewer.reaction === -1 ? 'filled' : 'glass'"
            :disabled="!canWrite"
            :aria-pressed="data.viewer.reaction === -1"
            :aria-label="tr('点踩谱面')"
            @click="react(-1)"
          >
            <InteractionIcon name="dislike" :size="18" /><span>{{ data.stats.dislikes }}</span>
          </UiButton>
        </div>
        <div class="community-score">
          <AppIcon name="star" :size="20" /><b>{{
            data.stats.ratingAverage === null ? tr('暂无评分') : data.stats.ratingAverage.toFixed(1)
          }}</b
          ><span>{{ data.stats.ratingCount }} {{ tr('人评价 · 满分 5 星') }}</span>
        </div>
      </div>
    </header>
    <p v-if="interactions.error.value || localError" class="community-error" role="alert">
      {{ localError || interactions.error.value }}
    </p>
    <p v-if="interactions.notice.value" class="community-notice" role="status">
      <AppIcon name="check" :size="17" />{{ interactions.notice.value }}
    </p>
    <UiButton
      v-if="interactions.reauthNeeded.value"
      type="button"
      class="btn btn-outline"
      :disabled="account.pending.value || account.busy.value"
      @click="recheck"
    >
      {{ tr('重新检查登录状态') }}
    </UiButton>
    <div v-if="!user && !account.pending.value" v-glass-panel class="community-guest">
      <AppIcon name="users" :size="23" />
      <div>
        <b>{{ tr('加入这场交流') }}</b>
        <p>{{ tr('登录后可评论、评分、点赞或举报；访客也能浏览全部公开评论。') }}</p>
      </div>
      <UiLink class="btn btn-primary" :to="loginUrl"
        ><AppIcon name="login" :size="17" />{{ tr('登录参与') }}</UiLink
      >
    </div>
    <form
      v-else-if="user"
      v-glass-panel
      class="comment-composer"
      :aria-busy="interactions.busy.value"
      @submit.prevent="submit"
    >
      <div class="composer-person">
        <PublicAvatar :url="user.avatarUrl ?? ''" :name="user.username" :size="34" /><span>{{
          user.username
        }}</span
        ><small>{{ tr('友善交流，让好谱被听见。') }}</small>
      </div>
      <div v-if="reply" class="composer-reply">
        <InteractionIcon name="reply" :size="16" /><span
          >{{ tr('回复') }} {{ reply.author?.username ?? tr('这条评论') }}</span
        ><UiButton
          type="button"
          :disabled="blocked"
          :aria-label="tr('取消回复')"
          @click="reply = null"
        >
          <AppIcon name="close" :size="16" />
        </UiButton>
      </div>
      <fieldset v-if="!reply" class="comment-rating" :disabled="!canWrite">
        <legend>
          {{ tr('随评论评分') }} <small>{{ tr('可选') }}</small>
        </legend>
        <div class="rating-choices">
          <UiButton
            v-for="star in 5"
            :key="star"
            type="button"
            :aria-label="tr('{0} 星', star)"
            :aria-pressed="rating === star"
            :variant="rating !== null && star <= rating ? 'filled' : 'glass'"
            :disabled="!canWrite"
            :class="{ 'star-selected': rating !== null && star <= rating }"
            @click="rating = star"
          >
            <AppIcon name="star" :size="23" /></UiButton
          ><UiButton
            type="button"
            class="rating-clear"
            :disabled="rating === null"
            @click="rating = null"
          >
            {{ tr('不评分') }}
          </UiButton>
        </div>
        <p>
          {{
            data?.viewer.rating
              ? tr('你此前评分 {0} 星；随新评论评分会更新你的评价。', data.viewer.rating)
              : tr('评分须与评论一同发布；不选星级也可单独评论。')
          }}
        </p>
      </fieldset>
      <label class="sr-only" :for="`comment-body-${chartId}`">{{
        reply ? tr('回复内容') : tr('评论内容')
      }}</label>
      <textarea
        :id="`comment-body-${chartId}`"
        ref="textarea"
        v-model="body"
        class="textarea"
        maxlength="2000"
        rows="4"
        :disabled="blocked"
        required
        :placeholder="reply ? tr('继续这段对话…') : tr('说说你对这张谱面的想法…')"
      />
      <div class="composer-footer">
        <span :class="{ 'comment-too-long': count > 1000 }">{{ count }} / 1000</span
        ><UiButton
          class="btn btn-primary"
          type="submit"
          :loading="interactions.busy.value"
          :disabled="!canWrite || !body.trim() || count > 1000"
        >
          <span
            v-if="interactions.busy.value && !glass"
            class="loading loading-spinner loading-xs"
          /><InteractionIcon v-else name="send" :size="17" />{{
            reply ? tr('发送回复') : tr('发布评论')
          }}
        </UiButton>
      </div>
    </form>
    <div v-if="interactions.pending.value && !data" class="community-loading" role="status">
      <span class="loading loading-spinner loading-sm" />{{ tr('正在加载评论…') }}
    </div>
    <div v-else-if="!data" class="community-empty">
      <InteractionIcon name="comment" :size="30" />
      <p>{{ tr('评论暂时未能加载，其他谱面功能不受影响。') }}</p>
      <UiButton type="button" class="btn btn-outline" @click="interactions.load(chartId)">{{
        tr('重新加载评论')
      }}</UiButton>
    </div>
    <template v-else>
      <div v-if="!data.items.length" class="community-empty">
        <InteractionIcon name="comment" :size="32" /><b>{{ tr('还没有公开评论') }}</b>
        <p>{{ tr('留下第一段游玩心得吧。') }}</p>
      </div>
      <div v-else v-glass-panel class="comment-list" :aria-busy="interactions.pending.value">
        <article
          v-for="item in data.items"
          :id="`comment-${item.id}`"
          :key="item.id"
          class="comment-item"
          :class="{ 'comment-deleted': item.status === 'deleted' }"
        >
          <template v-if="item.status === 'deleted'"
            ><InteractionIcon name="delete" :size="18" />
            <p>{{ tr('此评论已由作者删除。相关回复仍保留。') }}</p></template
          >
          <template v-else-if="item.author">
            <header>
              <RouterLink
                v-if="item.author.artistUrl"
                class="comment-person"
                :to="{ path: '/artist', query: { id: item.author.id } }"
                ><PublicAvatar
                  :url="item.author.avatarUrl ?? ''"
                  :name="item.author.username"
                  :verification="item.author.verificationType"
                  :size="34"
                /><b>{{ item.author.username }}</b></RouterLink
              ><span v-else class="comment-person"
                ><PublicAvatar
                  :url="item.author.avatarUrl ?? ''"
                  :name="item.author.username"
                  :verification="item.author.verificationType"
                  :size="34"
                /><b>{{ item.author.username }}</b></span
              ><time :datetime="item.createdAt.replace(' ', 'T')">{{ item.createdAt }}</time>
            </header>
            <p v-if="item.replyTo" class="comment-quote">
              <InteractionIcon name="reply" :size="14" /><span
                v-if="item.replyTo.status === 'deleted'"
                >{{ tr('回复的评论已删除') }}</span
              ><span v-else
                >{{ tr('回复') }} {{ item.replyTo.username || tr('社区成员')
                }}<span v-if="item.replyTo.bodyPreview"
                  >：{{ item.replyTo.bodyPreview }}</span
                ></span
              >
            </p>
            <p
              v-if="item.rating !== null"
              class="comment-published-rating"
              :aria-label="tr('评分 {0} 星', item.rating)"
            >
              <AppIcon v-for="star in item.rating" :key="star" name="star" :size="14" /><small
                >{{ item.rating }} / 5</small
              >
            </p>
            <p class="comment-body">{{ item.body }}</p>
            <footer>
              <UiButton v-if="user" type="button" :disabled="!canWrite" @click="startReply(item)">
                <InteractionIcon name="reply" :size="15" />{{ tr('回复') }}</UiButton
              ><UiButton
                v-if="item.canDelete"
                type="button"
                destructive
                :disabled="!canWrite"
                @click="openDialog('delete', item)"
              >
                <InteractionIcon name="delete" :size="15" />{{ tr('删除') }}</UiButton
              ><UiButton
                v-if="item.canReport"
                type="button"
                :disabled="!canWrite || item.reported"
                @click="openDialog('report', item)"
              >
                <InteractionIcon name="report" :size="15" />{{
                  item.reported ? tr('已举报') : tr('举报')
                }}</UiButton
              ><span v-else-if="item.reported">{{ tr('已举报，等待审核') }}</span>
            </footer>
          </template>
        </article>
      </div>
      <ArtistPagination
        :page="data.page"
        :pages="data.pages"
        :pending="blocked"
        :label="tr('评论分页')"
        @navigate="interactions.load(chartId, $event)"
      />
      <UiButton
        type="button"
        v-if="interactions.error.value"
        class="btn btn-ghost comment-refresh"
        :disabled="blocked"
        @click="interactions.load(chartId, data.page)"
      >
        <AppIcon name="shuffle" :size="16" />{{ tr('刷新评论状态') }}
      </UiButton>
    </template>
    <GlisseSurface
      v-if="glass && dialogKind === 'delete'"
      kind="dialog"
      :open="true"
      :title="tr('删除这条评论？')"
      :description="
        tr(
          '删除后无法恢复原文与该条评分。已有回复将继续保留，以便其他人理解对话。{0}',
          selected ? '\n\n' + selected.body : '',
        )
      "
      @update:open="
        (open: boolean) => {
          if (!open) closeDialog();
        }
      "
    >
      <UiButton type="button" class="btn btn-ghost" @click="closeDialog">{{ tr('取消') }}</UiButton>
      <UiButton
        type="button"
        class="btn btn-outline"
        destructive
        :disabled="!canWrite"
        @click="confirmDialog"
        >{{ tr('确认删除') }}</UiButton
      >
    </GlisseSurface>
    <component
      v-else
      :is="glassDialog ? GlisseSurface : 'dialog'"
      ref="dialog"
      :class="glassDialog ? 'community-glass-dialog' : 'community-dialog'"
      v-bind="
        glassDialog ? { kind: 'modal', open: true, title: tr('举报评论'), closeButton: true } : {}
      "
      :aria-labelledby="glassDialog ? undefined : 'comment-dialog-title'"
      @update:open="
        (open: boolean) => {
          if (!open) closeDialog();
        }
      "
      @cancel="closeDialog"
      @close="
        dialogKind = null;
        selected = null;
      "
    >
      <div class="community-dialog-content">
        <div class="dialog-symbol">
          <InteractionIcon :name="dialogKind === 'delete' ? 'delete' : 'report'" :size="26" />
        </div>
        <h2 v-if="!glassDialog" id="comment-dialog-title">
          {{ dialogKind === 'delete' ? tr('删除这条评论？') : tr('举报评论') }}
        </h2>
        <p>
          {{
            dialogKind === 'delete'
              ? tr('删除后无法恢复原文与该条评分。已有回复将继续保留，以便其他人理解对话。')
              : tr('请说明问题。管理员审核后会决定是否移除，不会仅因收到举报自动隐藏评论。')
          }}
        </p>
        <blockquote v-if="selected">{{ selected.body }}</blockquote>
        <template v-if="dialogKind === 'report'"
          ><label for="comment-report-reason">{{ tr('举报原因') }}</label
          ><GlisseControl
            v-if="glass"
            id="comment-report-reason"
            v-model="reportReason"
            kind="select"
            :label="tr('举报原因')"
            :items="reportReasons.map((value) => ({ value, label: tr(value) }))"
          /><select v-else id="comment-report-reason" v-model="reportReason" class="select">
            <option v-for="value in reportReasons" :key="value" :value="value">
              {{ tr(value) }}
            </option></select
          ><label for="comment-report-detail"
            >{{ tr('补充说明')
            }}{{ reportReason === '其他原因' ? tr('（必填）') : tr('（可选）') }}</label
          ><textarea
            id="comment-report-detail"
            v-model="reportDetail"
            class="textarea"
            rows="3"
            maxlength="300"
            :placeholder="tr('提供具体情况，方便管理员判断…')"
          />
        </template>
        <p v-if="dialogError" class="community-error" role="alert">{{ dialogError }}</p>
        <div class="dialog-actions">
          <UiButton class="btn btn-ghost" type="button" @click="closeDialog">{{
            tr('取消')
          }}</UiButton
          ><UiButton
            class="btn"
            :class="dialogKind === 'delete' ? 'btn-outline' : 'btn-primary'"
            :destructive="dialogKind === 'delete'"
            type="button"
            :disabled="
              !canWrite ||
              (dialogKind === 'report' && reportReason === '其他原因' && !reportDetail.trim())
            "
            @click="confirmDialog"
          >
            {{ dialogKind === 'delete' ? tr('确认删除') : tr('提交举报') }}
          </UiButton>
        </div>
      </div>
    </component>
  </section>
</template>
<style scoped>
.community-glass-dialog .community-dialog-content {
  padding: 0;
  min-width: 0;
}
.community-glass-dialog .community-dialog-content > label {
  display: block;
  font-size: 0.8125rem;
  font-weight: 600;
  margin: 16px 0 8px;
}
.community-glass-dialog .textarea {
  width: 100%;
  min-width: 0;
}
.community-glass-dialog blockquote {
  max-height: 120px;
  overflow: auto;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
  font-size: 0.8125rem;
  line-height: 1.8;
  margin-block: 16px;
}
.chart-community {
  container: chart-community / inline-size;
  min-width: 0;
  scroll-margin-top: 85px;
}
.community-heading,
.community-feedback,
.community-heading h2 {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 10px 16px;
}
.community-heading {
  justify-content: space-between;
  margin: 0 0 14px;
}
.community-heading h2 {
  font-size: 1.3rem;
  margin: 0;
  gap: 10px;
}
.community-count {
  font-size: 1rem;
  font-weight: 500;
  color: var(--record-muted, var(--color-base-content));
}
.community-score {
  order: -1;
}
.community-reactions {
  display: flex;
  gap: 8px;
}
.community-reactions .btn {
  min-width: 64px;
  min-height: 42px;
}
.reaction-active {
  background: var(--color-secondary);
  border-color: var(--color-primary);
  color: var(--color-primary);
}
.community-score {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 0.875rem;
}
.community-score > svg {
  color: var(--color-primary);
}
.community-score span {
  font-size: 0.6875rem;
  color: color-mix(in srgb, var(--color-base-content) 61%, transparent);
}
.community-guest,
.comment-composer {
  padding: 24px;
  border: 1px solid var(--color-base-300);
  border-radius: 15px;
  background: var(--color-base-100);
  margin-bottom: 24px;
}
.community-guest {
  display: flex;
  align-items: center;
  gap: 16px;
}
.community-guest > svg {
  color: var(--color-primary);
  flex-shrink: 0;
}
.community-guest > div {
  flex: 1;
  min-width: 0;
  overflow-wrap: anywhere;
}
.community-guest > .btn {
  max-width: 48%;
  height: auto;
  min-height: 40px;
  padding-block: 8px;
  white-space: normal;
  overflow-wrap: anywhere;
  line-height: 1.4;
}
.community-guest b {
  font-size: 0.875rem;
}
.community-guest p {
  margin: 5px 0 0;
  font-size: 0.75rem;
  line-height: 1.8;
  color: color-mix(in srgb, var(--color-base-content) 65%, transparent);
}
.composer-person {
  display: flex;
  align-items: center;
  gap: 10px;
  font-size: 0.8125rem;
  margin-bottom: 18px;
}
.composer-person small {
  font-size: 0.6875rem;
  margin-left: auto;
  color: color-mix(in srgb, var(--color-base-content) 57%, transparent);
}
.comment-rating {
  border: 0;
  padding: 0;
  margin: 0 0 15px;
}
.comment-rating legend {
  font-size: 0.75rem;
  font-weight: 600;
}
.comment-rating legend small {
  font-weight: 400;
  opacity: 0.6;
  margin-left: 5px;
}
.rating-choices {
  display: flex;
  flex-wrap: wrap;
  gap: 3px;
  align-items: center;
  margin-top: 7px;
}
.rating-choices button {
  display: grid;
  place-items: center;
  width: 36px;
  height: 36px;
  flex-shrink: 0;
  border-radius: 8px;
  color: color-mix(in srgb, var(--color-base-content) 40%, transparent);
  transition:
    color 0.15s,
    background 0.15s;
}
.rating-choices button.star-selected {
  color: var(--color-primary);
}
.star-selected :deep(svg) {
  fill: color-mix(in srgb, var(--color-primary) 20%, transparent);
}
.rating-choices button:hover:not(:disabled) {
  background: var(--color-secondary);
  color: var(--color-primary);
}
.rating-choices .rating-clear {
  width: auto;
  padding: 0 10px;
  color: var(--color-primary);
  font-size: 0.6875rem;
}
.rating-clear:disabled {
  opacity: 0.4;
}
.comment-rating p {
  font-size: 0.6875rem;
  color: color-mix(in srgb, var(--color-base-content) 60%, transparent);
  margin: 5px 0;
  line-height: 1.7;
}
.comment-composer > .textarea,
.community-dialog .textarea,
.community-dialog .select {
  width: 100%;
  background: var(--color-base-200);
  border-color: var(--color-base-300);
  color: var(--color-base-content);
  font-size: 0.8125rem;
  line-height: 1.8;
}
.comment-composer > .textarea {
  resize: vertical;
  min-height: 110px;
  max-height: 400px;
}
.composer-footer {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 12px;
  margin-top: 12px;
}
.composer-footer > span {
  font-size: 0.6875rem;
  color: color-mix(in srgb, var(--color-base-content) 55%, transparent);
}
.composer-footer > span.comment-too-long,
.community-error {
  color: var(--color-error);
}
.community-error {
  padding: 12px 15px;
  background: color-mix(in srgb, var(--color-error) 8%, var(--color-base-100));
  border: 1px solid color-mix(in srgb, var(--color-error) 25%, transparent);
  border-radius: 10px;
  font-size: 0.75rem;
  line-height: 1.8;
  overflow-wrap: anywhere;
}
.community-notice {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 12px 15px;
  border-radius: 10px;
  background: color-mix(in srgb, var(--color-success) 8%, var(--color-base-100));
  color: var(--color-success);
  font-size: 0.75rem;
  line-height: 1.8;
}
.composer-reply {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 14px;
  padding: 10px 12px;
  border-radius: 9px;
  color: var(--color-primary);
  background: var(--color-secondary);
  font-size: 0.75rem;
}
.composer-reply span {
  flex: 1;
  overflow-wrap: anywhere;
}
.composer-reply button {
  display: grid;
  place-items: center;
  width: 28px;
  height: 28px;
}
.comment-list {
  border: 1px solid var(--color-base-300);
  border-radius: 15px;
  background: var(--color-base-100);
  overflow: hidden;
}
.comment-list[aria-busy='true'] {
  opacity: 0.6;
}
.comment-item {
  padding: 22px 24px;
  border-bottom: 1px solid var(--color-base-300);
  animation: comment-arrive 0.2s ease-out both;
}
.comment-item:last-child {
  border-bottom: 0;
}
.comment-item > header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}
.comment-person {
  display: inline-flex;
  align-items: center;
  gap: 10px;
  min-width: 0;
  font-size: 0.8125rem;
}
.comment-person b {
  overflow-wrap: anywhere;
}
a.comment-person:hover {
  color: var(--color-primary);
}
.comment-item time {
  flex-shrink: 0;
  color: color-mix(in srgb, var(--color-base-content) 50%, transparent);
  font-size: 0.625rem;
}
.comment-body {
  white-space: pre-wrap;
  overflow-wrap: anywhere;
  font-size: 0.8125rem;
  line-height: 1.9;
  margin: 14px 0 16px;
}
.comment-item > footer {
  display: flex;
  align-items: center;
  gap: 17px;
  font-size: 0.6875rem;
  color: color-mix(in srgb, var(--color-base-content) 57%, transparent);
}
.comment-item > footer button {
  display: flex;
  align-items: center;
  gap: 5px;
  min-height: 32px;
}
.comment-item > footer button:hover:not(:disabled) {
  color: var(--color-primary);
}
.comment-item > footer button:disabled {
  opacity: 0.5;
}
.comment-quote {
  display: flex;
  align-items: start;
  gap: 6px;
  border-left: 2px solid var(--color-base-300);
  padding: 6px 10px;
  margin: 12px 0 0;
  font-size: 0.6875rem;
  color: color-mix(in srgb, var(--color-base-content) 55%, transparent);
  line-height: 1.8;
  overflow-wrap: anywhere;
}
.comment-quote svg {
  flex-shrink: 0;
  margin-top: 3px;
}
.comment-published-rating {
  display: flex;
  align-items: center;
  gap: 2px;
  margin: 12px 0 0;
  color: var(--color-primary);
}
.comment-published-rating small {
  font-size: 0.625rem;
  margin-left: 5px;
}
.comment-deleted {
  display: flex;
  align-items: center;
  gap: 10px;
  color: color-mix(in srgb, var(--color-base-content) 50%, transparent);
  font-size: 0.6875rem;
}
.community-empty,
.community-loading {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 12px;
  padding: 32px 16px;
  color: color-mix(in srgb, var(--color-base-content) 57%, transparent);
  font-size: 0.75rem;
}
.community-empty {
  flex-direction: column;
  border: 1px dashed var(--color-base-300);
  border-radius: 15px;
}
.community-empty p {
  margin: 0;
}
.community-empty > svg {
  color: var(--color-primary);
  opacity: 0.7;
}
.comment-refresh {
  display: flex;
  margin: 14px auto 0;
}
.community-dialog {
  /* Tailwind's reset clears the UA dialog margin; keep native :modal centering. */
  margin: auto;
  color: var(--color-base-content);
  background: var(--color-base-100);
  border: 1px solid var(--color-base-300);
  border-radius: 22px;
  padding: 0;
  width: min(480px, calc(100vw - 32px));
  max-height: min(90dvh, 760px);
  box-shadow: 0 24px 80px #0004;
}
.community-dialog::backdrop {
  background: #0b081b80;
  backdrop-filter: blur(5px);
}
.community-dialog-content {
  padding: 28px;
}
.dialog-symbol {
  width: 50px;
  height: 50px;
  display: grid;
  place-items: center;
  color: var(--color-primary);
  background: var(--color-secondary);
  border-radius: 15px;
  margin-bottom: 16px;
}
.community-dialog h2 {
  font-size: 1.4375rem;
  margin: 0 0 10px;
}
.community-dialog p {
  font-size: 0.75rem;
  color: color-mix(in srgb, var(--color-base-content) 65%, transparent);
  line-height: 1.9;
}
.community-dialog blockquote {
  max-height: 120px;
  overflow: auto;
  border-left: 2px solid var(--color-primary);
  padding: 10px 13px;
  margin: 16px 0;
  background: var(--color-base-200);
  border-radius: 0 9px 9px 0;
  font-size: 0.75rem;
  line-height: 1.8;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}
.community-dialog label {
  display: block;
  font-size: 0.75rem;
  font-weight: 600;
  margin: 15px 0 7px;
}
.dialog-actions {
  display: flex;
  justify-content: flex-end;
  gap: 10px;
  margin-top: 22px;
}
.tablet-layout .composer-person {
  flex-wrap: wrap;
  overflow-wrap: anywhere;
}
.tablet-layout .comment-composer > .textarea {
  font-size: 1rem;
  min-width: 0;
}
.tablet-layout .rating-choices button:not(.rating-clear),
.tablet-layout .composer-reply button {
  width: 44px;
  height: 44px;
}
.tablet-layout .rating-clear,
.tablet-layout .comment-person,
.tablet-layout .comment-item > footer button {
  min-height: 44px;
}
.tablet-layout .comment-person,
.tablet-layout .comment-body {
  font-size: 0.9375rem;
}
.tablet-layout .comment-body {
  margin-block: 8px;
}
.tablet-layout .comment-item time,
.tablet-layout .comment-item > footer {
  font-size: 0.75rem;
}
.tablet-layout .comment-item > footer {
  flex-wrap: wrap;
}
/* Replies omit the rating field and keep the full text column. */
@container chart-community (min-width: 760px) {
  .comment-composer:has(.comment-rating) {
    display: grid;
    grid-template-columns: minmax(324px, 36%) minmax(0, 1fr);
    column-gap: 24px;
  }
  .composer-person,
  .composer-footer {
    grid-column: 1 / -1;
  }
  .comment-rating {
    min-width: 0;
    margin-bottom: 0;
  }
}
@keyframes comment-arrive {
  from {
    opacity: 0;
    transform: translateY(3px);
  }
  to {
    opacity: 1;
    transform: translateY(0);
  }
}
@media (max-width: 650px) {
  .community-heading h2 {
    font-size: 1.125rem;
  }
  .community-feedback {
    width: 100%;
    justify-content: space-between;
  }
  .community-score {
    flex-wrap: wrap;
    gap: 6px;
  }
  .community-score span {
    font-size: 0.75rem;
  }
  .comment-composer,
  .community-guest {
    padding: 17px;
  }
  .community-guest {
    flex-wrap: wrap;
  }
  .community-guest > .btn {
    margin-left: 38px;
    max-width: calc(100% - 38px);
  }
  .composer-person small {
    display: none;
  }
  .comment-item {
    padding: 18px 17px;
  }
  .comment-item > header {
    align-items: start;
    flex-direction: column;
    gap: 8px;
  }
  .comment-item time {
    margin-left: 44px;
  }
  .community-dialog-content {
    padding: 22px;
  }
}
@media (prefers-reduced-motion: reduce) {
  .comment-item {
    animation: none;
  }
  .rating-choices button {
    transition: none;
  }
}
</style>
