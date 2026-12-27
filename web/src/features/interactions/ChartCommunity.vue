<script setup lang="ts">
import PlayerRating from '../../components/PlayerRating.vue';
import { tr, locale } from '../../i18n';
import ScoreBoard from '../sonolus/ScoreBoard.vue';
import { gradeText } from '../sonolus/scores';
import { sharedPath, type MyEntry } from '../sonolus/replay/contract';
import UiSelect from '../../components/UiSelect.vue';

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

const props = defineProps<{ chartId: number; hasBoard?: boolean }>();
const mine = ref<MyEntry[]>([]);
const selection = ref(''),
  includeLink = ref(false);
const selectedScore = computed(() => mine.value.find((x) => 's' + x.id === selection.value));
const scoreOptions = computed(() => {
  const date = new Intl.DateTimeFormat(locale.value, {
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  });
  return Object.fromEntries([
    ['', tr('不附成绩')],
    ...mine.value.map((row) => [
      's' + row.id,
      row.arcadeScore.toLocaleString(locale.value) +
        ' · ' +
        gradeText[row.grade] +
        (row.standard ? '' : ' · ' + tr('练习')) +
        ' · ' +
        date.format(row.playedAt),
    ]),
  ]);
});
watch(
  () => props.hasBoard,
  () => {
    mine.value = [];
    selection.value = '';
  },
);
watch(
  [selection, () => selectedScore.value?.shareKey],
  () => {
    includeLink.value = false;
  },
  { flush: 'sync' },
);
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
  selection.value = '';
  body.value = '';
  rating.value = null;
  reply.value = null;
  requestId.value = createCommentRequestId();
  localError.value = '';
}
watch(
  [body, rating, () => reply.value?.id, selection, includeLink],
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
      ...(selectedScore.value
        ? {
            scoreId: selectedScore.value.id,
            replayKey: includeLink.value ? selectedScore.value.shareKey : null,
          }
        : {}),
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
  <div class="chart-community">
    <ScoreBoard
      v-if="hasBoard"
      :viewer="user?.id ?? null"
      :chart-id="chartId"
      @entries="mine = $event"
    />
    <section id="comments" aria-labelledby="community-title">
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
              data.stats.ratingAverage === null
                ? tr('暂无评分')
                : data.stats.ratingAverage.toFixed(1)
            }}</b
            ><span>{{ tr('{0} 人评价', data.stats.ratingCount) }}</span>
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
          ><small :class="{ 'comment-too-long': count > 1000 }">{{ count }} / 1000</small>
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
        <label class="sr-only" :for="`comment-body-${chartId}`">{{
          reply ? tr('回复内容') : tr('评论内容')
        }}</label>
        <textarea
          :id="`comment-body-${chartId}`"
          ref="textarea"
          v-model="body"
          class="textarea"
          maxlength="2000"
          rows="3"
          :disabled="blocked"
          required
          :placeholder="reply ? tr('继续这段对话…') : tr('说说你对这张谱面的想法…')"
        />
        <div v-if="mine.length" class="attach-score">
          <span>{{ tr('附上我的成绩') }}</span>
          <UiSelect
            v-model="selection"
            :disabled="blocked"
            :options="scoreOptions"
            :label="tr('附上我的成绩')"
          />
          <template v-if="selectedScore">
            <small>{{ tr('成绩随评论公开，不影响上榜。') }}</small>
            <label v-if="selectedScore.shareKey"
              ><GlisseControl
                v-if="glass"
                v-model="includeLink"
                kind="switch"
                :label="tr('附上已分享的回放（含触摸轨迹）')"
                :disabled="blocked"
              /><input
                v-else
                type="checkbox"
                class="checkbox checkbox-sm"
                v-model="includeLink"
                :disabled="blocked"
              />{{ tr('附上已分享的回放（含触摸轨迹）') }}</label
            >
          </template>
        </div>
        <div class="composer-footer">
          <fieldset v-if="!reply" class="comment-rating" :disabled="!canWrite">
            <legend class="sr-only">{{ tr('随评论评分') }} · {{ tr('可选') }}</legend>
            <div class="rating-choices">
              <b>{{ tr('评分') }}</b>
              <UiButton
                v-for="star in 5"
                :key="star"
                type="button"
                size="sm"
                :disabled="!canWrite"
                :variant="rating !== null && star <= rating ? 'filled' : 'glass'"
                :aria-label="tr('{0} 星', star)"
                :aria-pressed="rating === star"
                :class="{ 'star-selected': rating !== null && star <= rating }"
                @click="rating = star"
              >
                <AppIcon name="star" :size="21" />
              </UiButton>
              <UiButton
                type="button"
                size="sm"
                class="rating-clear"
                :disabled="!canWrite || rating === null"
                @click="rating = null"
              >
                {{ tr('不评分') }}
              </UiButton>
            </div>
            <p v-if="data?.viewer.rating">
              {{ tr('你此前评分 {0} 星；随新评论评分会更新你的评价。', data.viewer.rating) }}
            </p>
          </fieldset>
          <UiButton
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
        <div v-else class="comment-list" :aria-busy="interactions.pending.value">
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
                <div class="comment-author">
                  <RouterLink
                    v-if="item.author.artistUrl"
                    class="comment-person"
                    :to="{ path: '/artist', query: { id: item.author.id } }"
                    ><PublicAvatar
                      :url="item.author.avatarUrl ?? ''"
                      :name="item.author.username"
                      :verification="item.author.verificationType"
                      :size="40"
                    /><b>{{ item.author.username }}</b></RouterLink
                  ><span v-else class="comment-person"
                    ><PublicAvatar
                      :url="item.author.avatarUrl ?? ''"
                      :name="item.author.username"
                      :verification="item.author.verificationType"
                      :size="40"
                    /><b>{{ item.author.username }}</b></span
                  ><PlayerRating :rating="item.author.playerRating" />
                </div>
                <time :datetime="item.createdAt.replace(' ', 'T')" :title="item.createdAt">{{
                  item.createdAt.slice(0, 16)
                }}</time>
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
                <AppIcon v-for="star in item.rating" :key="star" name="star" :size="14" />
              </p>
              <p class="comment-body">{{ item.body }}</p>
              <div v-if="item.score" class="play-card">
                <span
                  ><AppIcon name="sonolus" :size="18" /><b>{{ gradeText[item.score.grade] }}</b
                  >{{ item.score.standard ? '' : tr('练习') }}</span
                >
                <strong
                  >{{ item.score.arcadeScore.toLocaleString(locale) }} <small>Arcade</small></strong
                >
                <span>Accuracy {{ item.score.accuracyScore.toLocaleString(locale) }}</span>
                <span>Combo {{ item.score.combo }} / {{ item.score.total }}</span>
                <RouterLink v-if="item.score.shareKey" :to="sharedPath(item.score.shareKey)"
                  ><AppIcon name="play" :size="15" />{{ tr('观看回放') }}</RouterLink
                >
              </div>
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
        <UiButton type="button" class="btn btn-ghost" @click="closeDialog">{{
          tr('取消')
        }}</UiButton>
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
  </div>
</template>
<style scoped>
#comments {
  scroll-margin-top: 85px;
}
.attach-score,
.attach-score label,
.play-card,
.play-card span,
.play-card a {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 0.5rem;
}
.attach-score {
  margin: 0.5rem 0 1rem;
  font-size: 0.85rem;
}
.attach-score :is(select, .ui-select),
.attach-score :deep(.ui-select) {
  max-width: 100%;
  width: min(100%, 20rem);
  font-size: 0.84rem;
}
.attach-score label {
  cursor: pointer;
}
.play-card {
  width: fit-content;
  max-width: 100%;
  margin: 0.25rem 0 0.7rem;
  border: 1px solid color-mix(in srgb, var(--color-primary) 20%, transparent);
  background: color-mix(in srgb, var(--color-primary) 7%, transparent);
  border-radius: 12px;
  padding: 0.65rem 0.85rem;
  gap: 0.2rem 0.85rem;
  font-size: 0.82rem;
  font-variant-numeric: tabular-nums;
}
.play-card span:first-child,
.play-card a {
  font-weight: 700;
  color: var(--color-primary);
}
.play-card a {
  min-height: 32px;
}
.play-card strong {
  font-size: 1.02rem;
}
.play-card small {
  font-weight: 500;
  font-size: 0.78rem;
}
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
.community-score > svg,
.community-score b {
  color: color-mix(in srgb, var(--color-warning) 78%, var(--color-base-content));
  fill: currentColor;
  font-size: 1.1rem;
}
.community-score span {
  font-size: 0.82rem;
  color: color-mix(in srgb, var(--color-base-content) 61%, transparent);
}
.community-guest,
.comment-composer {
  padding: 24px;
  border: 1px solid var(--color-base-300);
  border-radius: 15px;
  background: var(--color-base-100);
  margin-bottom: 0.4rem;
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
  gap: 0.7rem;
  font-weight: 700;
}
.composer-person > span {
  overflow-wrap: anywhere;
  min-width: 0;
}
.composer-person small {
  margin-inline-start: auto;
  font: inherit;
  font-size: 0.8rem;
  font-weight: 500;
  opacity: 0.72;
  flex: none;
  font-variant-numeric: tabular-nums;
}
.comment-rating {
  min-inline-size: 0;
  padding: 0;
  border: none;
}
.rating-choices {
  display: flex;
  align-items: center;
  gap: 2px;
  flex-wrap: wrap;
}
.rating-choices b {
  font-size: 0.88rem;
  margin-right: 0.35rem;
}
.rating-choices button {
  display: grid;
  place-items: center;
  width: 34px;
  height: 40px;
  cursor: pointer;
  border-radius: 8px;
  transition:
    color 0.16s,
    background 0.16s;
}
.rating-choices .star-selected {
  color: var(--color-warning);
}
.star-selected :deep(svg),
.comment-published-rating :deep(svg) {
  fill: currentColor;
}
.rating-choices button:hover:not(:disabled) {
  background: color-mix(in srgb, var(--color-primary) 12%, transparent);
}
.rating-choices .rating-clear {
  width: auto;
  padding: 0 9px;
  font-size: 0.82rem;
  color: var(--color-primary);
}
.rating-clear:disabled {
  color: inherit;
  opacity: 0.66;
  cursor: default;
}
.comment-rating p {
  font-size: 0.75rem;
  opacity: 0.76;
  margin-top: 4px;
  line-height: 1.55;
}
.community-dialog .textarea,
.community-dialog .select {
  width: 100%;
  background: var(--color-base-200);
  border-color: var(--color-base-300);
  color: var(--color-base-content);
  font-size: 1rem;
  line-height: 1.6;
}
.comment-composer > .textarea {
  display: block;
  width: 100%;
  resize: vertical;
  border: 0;
  box-shadow: none;
  background: transparent;
  min-height: 5em;
  max-height: 400px;
  margin: 0.6rem 0;
  padding: 0.4em 0.2em;
  line-height: 1.6;
  font-size: 1rem;
}
.comment-composer > .textarea:focus {
  outline: 2px solid color-mix(in srgb, var(--color-primary) 55%, transparent);
  outline-offset: 2px;
}
.composer-footer {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 0.6rem 1rem;
  flex-wrap: wrap;
  padding-top: 0.8rem;
  border-top: 1px solid var(--color-base-300);
}
.composer-footer > :last-child {
  margin-inline-start: auto;
}
.composer-person small.comment-too-long,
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
.comment-list[aria-busy='true'] {
  opacity: 0.64;
}
.comment-list {
  --comment-inset: 3.25rem;
  --quiet: color-mix(in srgb, var(--color-base-content) 72%, transparent);
}
.comment-item {
  padding: 1.15rem 0.25rem 1rem;
  border-bottom: 1px solid color-mix(in srgb, var(--color-base-content) 16%, transparent);
  animation: comment-arrive 0.2s ease-out both;
}
.comment-item:last-child {
  border: 0;
}
.comment-item > header,
.comment-author,
.comment-person,
.comment-item > footer,
.comment-item > footer button,
.comment-quote,
.comment-published-rating {
  display: flex;
  align-items: center;
  gap: 0.65rem;
}
.comment-item > header {
  justify-content: space-between;
  gap: 0.4rem 0.85rem;
  flex-wrap: wrap;
}
.comment-author,
.comment-person {
  min-width: 0;
}
.comment-author {
  flex: 1 1 auto;
  max-width: 100%;
  column-gap: 0.75rem;
}
.comment-person {
  gap: 0.75rem;
}
.comment-person b {
  font-size: 1rem;
  overflow-wrap: anywhere;
}
.comment-person :deep(.public-avatar) {
  flex-shrink: 0;
}
a.comment-person:hover {
  color: var(--color-primary);
}
.comment-item time {
  font-size: 0.8rem;
  color: var(--quiet);
  font-variant-numeric: tabular-nums;
}
.comment-item:not(.comment-deleted) > :is(p, footer) {
  margin-inline-start: var(--comment-inset);
}
.comment-body {
  white-space: pre-wrap;
  overflow-wrap: anywhere;
  font-size: 0.96rem;
  line-height: 1.8;
  margin-block: 0.38rem 0.25rem;
}
.comment-item > footer {
  flex-wrap: wrap;
  gap: 0.25rem 1.2rem;
  font-size: 0.83rem;
  color: var(--quiet);
}
.comment-item > footer:empty {
  display: none;
}
.comment-item > footer button {
  cursor: pointer;
  gap: 6px;
  min-height: 34px;
}
.comment-item > footer button:hover:not(:disabled) {
  color: var(--color-primary);
}
.comment-item > footer button:disabled {
  opacity: 0.55;
}
.comment-quote {
  align-items: start;
  gap: 6px;
  border-inline-start: 3px solid var(--color-primary);
  padding: 0.12rem 0.7rem;
  margin-block: 0.35rem 0.6rem;
  font-size: 0.875rem;
  line-height: 1.6;
  color: var(--quiet);
  overflow-wrap: anywhere;
}
.comment-quote svg {
  flex: none;
  margin-top: 4px;
}
.comment-published-rating {
  gap: 0.18rem;
  margin-block: 0.05rem 0.35rem;
  color: var(--color-warning);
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
@container chart-community (max-width: 590px) {
  .community-heading h2 {
    font-size: 1.18rem;
  }
  .community-feedback {
    width: 100%;
    justify-content: space-between;
    gap: 0.4rem;
    flex-wrap: wrap;
  }
  .community-reactions .btn {
    min-width: 48px;
    padding-inline: 0.55rem;
  }
  .community-score {
    gap: 0.35rem;
    flex-wrap: wrap;
  }
  .community-score span {
    font-size: 0.78rem;
  }
  .comment-composer,
  .community-guest {
    padding: 1rem;
  }
  .community-guest {
    flex-wrap: wrap;
  }
  .community-guest > .btn {
    margin-left: auto;
    max-width: 100%;
  }
  .rating-choices button {
    min-height: 42px;
    width: clamp(32px, 9cqi, 40px);
  }
  .rating-choices b {
    display: none;
  }
  .rating-choices .rating-clear {
    font-size: 0.76rem;
    padding-inline: 0.3rem;
  }
  .comment-item {
    padding: 0.9rem 0;
  }
  .comment-item > header {
    align-items: start;
    flex-direction: column;
    gap: 0;
  }
  .comment-item time {
    margin-inline-start: var(--comment-inset);
    font-size: 0.75rem;
  }
  .comment-item > footer button {
    min-height: 42px;
  }
  .comment-published-rating {
    margin-top: 0.35rem;
  }
  .comment-body {
    font-size: 0.94rem;
  }
  .community-dialog-content {
    padding: 22px;
  }
}
@container chart-community (max-width: 340px) {
  .comment-item:not(.comment-deleted) > :is(.comment-body, .comment-quote, footer) {
    margin-inline-start: 0;
  }
  .comment-item > header {
    margin-bottom: 0.55rem;
  }
  .composer-footer > :last-child {
    width: 100%;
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
