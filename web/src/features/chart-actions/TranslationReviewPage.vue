<script setup lang="ts">
import { allowed } from '../account/staff';
import { tr } from '../../i18n';

import PendingDot from '../admin/PendingDot.vue';
import { vGlassPanel } from '../glass/glassPanel';
import UiButton from '../../components/UiButton.vue';
import UiLink from '../../components/UiLink.vue';
import { computed, onBeforeUnmount, ref, watch } from 'vue';
import { surfaceStyle } from '../../lib/preferences';
import GlisseControl from '../glass/GlisseControl.vue';
import GlisseSurface from '../glass/GlisseSurface.vue';
import { useRoute, useRouter } from 'vue-router';
import AppIcon from '../../components/AppIcon.vue';
import ArtistPagination from '../artists/ArtistPagination.vue';
import { useAccount } from '../account/useAccount';
import { chartToolRequestId } from './contract';
import {
  useTranslationAdmin,
  type TranslationItem,
  type TranslationView,
} from './useTranslationAdmin';
const account = useAccount(),
  review = useTranslationAdmin(),
  route = useRoute(),
  router = useRouter();
const view = computed<TranslationView>(() =>
    route.query.view === 'reports'
      ? 'reports'
      : route.query.view === 'charts'
        ? 'charts'
        : 'contributions',
  ),
  page = computed(() => {
    const n = Number(route.query.page ?? 1);
    return Number.isSafeInteger(n) && n > 0 ? n : 1;
  }),
  q = computed(() => (typeof route.query.q === 'string' ? route.query.q : '')),
  search = ref(q.value);
const user = computed(() => account.session.value?.user),
  isAdmin = computed(() => Boolean(user.value && allowed(user.value, 'translations'))),
  locked = computed(() => review.pending.value || review.busy.value),
  dialog = ref<HTMLDialogElement | InstanceType<typeof GlisseSurface>>(),
  selected = ref<TranslationItem | null>(null),
  decision = ref('approve'),
  finalTitle = ref(''),
  originalTitle = ref(''),
  note = ref(''),
  requestId = ref(chartToolRequestId()),
  localError = ref(''),
  savedNotice = ref('');
const tabs = [
  {
    id: 'contributions' as const,
    get label() {
      return tr('译名贡献');
    },
    icon: 'plus',
  },
  {
    id: 'reports' as const,
    get label() {
      return tr('译名举报');
    },
    icon: 'shield',
  },
  {
    id: 'charts' as const,
    get label() {
      return tr('曲名编辑');
    },
    icon: 'music',
  },
];
const glass = computed(() => surfaceStyle.value === 'glass');
const dialogTitle = computed(() =>
  view.value === 'charts'
    ? tr('修改曲名')
    : view.value === 'reports'
      ? tr('处理译名举报')
      : tr('审核译名贡献'),
);
function nativeDialog() {
  return dialog.value instanceof HTMLDialogElement ? dialog.value : undefined;
}
function navigate(nextView: TranslationView = view.value, target = 1, query = q.value) {
  void router.push({
    path: '/admin-translations',
    query: {
      ...(nextView !== 'contributions' ? { view: nextView } : {}),
      ...(target > 1 ? { page: target } : {}),
      ...(query ? { q: query } : {}),
    },
  });
}
function close() {
  if (review.busy.value) return;
  nativeDialog()?.close();
  selected.value = null;
  localError.value = '';
}
function forceClose() {
  nativeDialog()?.close();
  selected.value = null;
  finalTitle.value = '';
  originalTitle.value = '';
  note.value = '';
  localError.value = '';
}
function open(item: TranslationItem) {
  if (locked.value) return;
  selected.value = { ...item, reports: item.reports ? [...item.reports] : undefined };
  decision.value = view.value === 'reports' ? 'keep' : 'approve';
  finalTitle.value = item.suggestedTitle ?? item.translatedTitle;
  originalTitle.value = item.originalTitle;
  note.value = '';
  requestId.value = chartToolRequestId();
  localError.value = '';
  nativeDialog()?.showModal();
}
async function save() {
  const item = selected.value,
    ownUser = user.value?.id;
  if (!item || locked.value || !isAdmin.value || !ownUser) return;
  localError.value = '';
  let fields: Record<string, unknown>,
    action: 'review-contribution' | 'review-report' | 'edit-title';
  if (
    Array.from(finalTitle.value).length > 200 ||
    Array.from(originalTitle.value).length > 200 ||
    Array.from(note.value).length > 500
  ) {
    localError.value = tr('曲名最多 200 字，审核备注最多 500 字。');
    return;
  }
  if (view.value === 'contributions') {
    action = 'review-contribution';
    if (decision.value === 'approve' && !finalTitle.value.trim()) {
      localError.value = tr('请填写最终采用的中文译名。');
      return;
    }
    fields = {
      contributionId: item.id,
      decision: decision.value,
      translatedTitle: finalTitle.value.trim(),
      note: note.value.trim(),
      version: item.version,
    };
  } else if (view.value === 'reports') {
    action = 'review-report';
    if (decision.value === 'edit' && !finalTitle.value.trim()) {
      localError.value = tr('请填写修正后的译名。');
      return;
    }
    fields = {
      chartId: item.chartId,
      decision: decision.value,
      translatedTitle: finalTitle.value.trim(),
      version: item.version,
    };
  } else {
    action = 'edit-title';
    fields = {
      chartId: item.chartId,
      originalTitle: originalTitle.value.trim(),
      translatedTitle: finalTitle.value.trim(),
      version: item.version,
    };
  }
  const ack = await review.mutate(action, fields, requestId.value, item.chartId);
  if (!ack || account.session.value?.user?.id !== ownUser) return;
  nativeDialog()?.close();
  selected.value = null;
  savedNotice.value =
    action === 'edit-title'
      ? tr('原曲名与中文译名已保存。')
      : tr('审核结果已保存，相关用户将收到站内消息。');
  await review.load(view.value, q.value, page.value);
}
watch(
  [decision, finalTitle, originalTitle, note],
  () => {
    requestId.value = chartToolRequestId();
    localError.value = '';
  },
  { flush: 'sync' },
);
watch(
  () => [view.value, page.value, q.value, user.value?.id, account.session.value?.csrf],
  () => {
    forceClose();
    search.value = q.value;
    savedNotice.value = '';
    if (isAdmin.value) void review.load(view.value, q.value, page.value);
  },
  { immediate: true },
);
if (!account.session.value && !account.pending.value) void account.refresh();
onBeforeUnmount(forceClose);
</script>
<template>
  <section class="translation-review" aria-labelledby="translation-review-heading">
    <header class="translation-review-heading">
      <div>
        <RouterLink to="/admin" class="translation-back"
          ><AppIcon name="arrow" class="rotate-arrow" :size="14" />{{ tr('管理后台') }}</RouterLink
        >
        <h1 id="translation-review-heading">{{ tr('曲名与译名审核') }}</h1>
        <p>{{ tr('核对出处、保留原意，一起完善社区曲目信息。') }}</p>
      </div>
      <span class="translation-admin-label"
        ><AppIcon name="shield" :size="17" />{{ tr('管理员工作区') }}</span
      >
    </header>
    <div v-if="account.pending.value" class="translation-empty" role="status">
      {{ tr('正在检查管理权限…') }}
    </div>
    <div v-else-if="!isAdmin" class="translation-empty">
      <AppIcon name="lock" :size="34" />
      <h2>{{ tr('需要管理员权限') }}</h2>
      <p>{{ tr('译名贡献、举报和曲名修改仅向当前站点管理员开放。') }}</p>
      <UiLink
        v-if="!user"
        class="btn btn-primary"
        :to="{ path: '/login', query: { return: '/admin-translations' } }"
        >{{ tr('登录管理员账户') }}</UiLink
      ><UiLink v-else class="btn btn-outline" to="/">{{ tr('返回谱面广场') }}</UiLink>
    </div>
    <template v-else>
      <nav class="translation-tabs" :aria-label="tr('译名审核类型')">
        <GlisseControl
          v-if="glass"
          kind="segmented"
          :label="tr('译名审核类型')"
          :model-value="view"
          :items="
            tabs.map((tab) => ({
              value: tab.id,
              label:
                tab.label +
                (review.result.value && tab.id !== 'charts'
                  ? ` ${review.result.value.counts[tab.id]}`
                  : ''),
            }))
          "
          :disabled="locked"
          @update:model-value="navigate($event as TranslationView)"
        />
        <UiButton
          v-for="tab in glass ? [] : tabs"
          type="button"
          :key="tab.id"
          :class="{ active: view === tab.id }"
          :aria-pressed="view === tab.id"
          :disabled="locked"
          @click="navigate(tab.id)"
        >
          <AppIcon :name="tab.icon" :size="17" />{{ tab.label
          }}<span v-if="review.result.value && tab.id !== 'charts'">{{
            review.result.value.counts[tab.id]
          }}</span>
        </UiButton>
      </nav>
      <form class="translation-search" @submit.prevent="navigate(view, 1, search.trim())">
        <GlisseControl
          v-if="glass"
          v-model="search"
          class="translation-search-control"
          kind="search"
          :label="tr('搜索需要审核的谱面')"
          :max-length="100"
          :placeholder="tr('搜索曲名、译名或谱面编号…')"
        /><input
          v-else
          v-model="search"
          class="input"
          maxlength="100"
          :placeholder="tr('搜索曲名、译名或谱面编号…')"
          :aria-label="tr('搜索需要审核的谱面')"
        /><UiButton type="submit" class="btn btn-primary" :disabled="locked">
          <AppIcon name="search" :size="17" />{{ tr('搜索') }}</UiButton
        ><UiButton
          type="button"
          class="btn btn-outline"
          :disabled="locked"
          :aria-label="tr('刷新审核列表')"
          @click="review.load(view, q, page)"
        >
          <AppIcon name="refresh" :size="18" />
        </UiButton>
      </form>
      <p v-if="savedNotice" class="translation-feedback" role="status">
        <AppIcon name="check" :size="17" />{{ savedNotice }}
      </p>
      <p v-if="review.error.value && !selected" class="translation-error" role="alert">
        {{ review.error.value }}
      </p>
      <div
        v-if="review.pending.value && !review.result.value"
        class="translation-empty"
        role="status"
      >
        <span class="loading loading-spinner" />{{ tr('正在读取审核记录…') }}
      </div>
      <div v-else-if="review.result.value?.items.length === 0" class="translation-empty">
        <AppIcon name="check" :size="34" />
        <h2>
          {{
            q
              ? tr('没有找到匹配记录')
              : view === 'charts'
                ? tr('暂无公开谱面')
                : tr('待处理列表已清空')
          }}
        </h2>
        <p>{{ tr('可以更换关键词或稍后刷新。') }}</p>
      </div>
      <div class="translation-cards" :aria-busy="locked">
        <article v-glass-panel v-for="item in review.result.value?.items" :key="item.id">
          <header>
            <div>
              <span class="translation-chart-id"
                >{{ tr('谱面 #') }}{{ item.chartId
                }}<PendingDot v-if="view !== 'charts'" :count="1"
              /></span>
              <h2>{{ item.title }}</h2>
            </div>
            <UiLink
              class="btn btn-ghost btn-square"
              :to="{ path: '/chart', query: { id: item.chartId } }"
              :aria-label="tr('打开谱面详情')"
              ><AppIcon name="external" :size="18"
            /></UiLink>
          </header>
          <dl>
            <div v-if="item.originalTitle">
              <dt>{{ tr('原曲名') }}</dt>
              <dd>{{ item.originalTitle }}</dd>
            </div>
            <div>
              <dt>{{ tr('当前中文译名') }}</dt>
              <dd>{{ item.translatedTitle || tr('未填写') }}</dd>
            </div>
            <div v-if="view === 'contributions'" class="suggested">
              <dt>{{ tr('建议译名') }}</dt>
              <dd>{{ item.suggestedTitle }}</dd>
            </div>
          </dl>
          <template v-if="view === 'contributions'"
            ><p class="translation-note" v-if="item.note">{{ item.note }}</p>
            <p class="translation-meta">
              {{ tr('由') }} {{ item.username }} {{ tr('提交 ·') }}
              {{ item.createdAt?.slice(0, 16) }}
            </p></template
          >
          <details v-else-if="view === 'reports'" class="translation-reports">
            <summary>{{ item.reports?.length }} {{ tr('条待处理举报（展开查看）') }}</summary>
            <div v-for="report in item.reports" :key="report.id">
              <strong>{{ report.reason }}</strong>
              <p v-if="report.details">{{ report.details }}</p>
              <small>{{ report.username }} · {{ report.createdAt.slice(0, 16) }}</small>
            </div>
          </details>
          <footer>
            <p v-if="view === 'reports'" class="translation-meta">
              {{ tr('本次仅处理已显示的举报，最多 25 条。') }}
            </p>
            <UiButton type="button" class="btn btn-outline" :disabled="locked" @click="open(item)">
              <AppIcon name="shield" :size="17" />{{
                view === 'charts' ? tr('修改曲名') : tr('审核处理')
              }}
            </UiButton>
          </footer>
        </article>
      </div>
      <ArtistPagination
        v-if="review.result.value"
        :page="review.result.value.page"
        :pages="review.result.value.pages"
        :pending="locked"
        :label="tr('译名审核分页')"
        @navigate="navigate(view, $event)"
      />
    </template>
    <component
      :is="glass ? GlisseSurface : 'dialog'"
      ref="dialog"
      :class="glass ? 'translation-glass' : 'translation-dialog'"
      v-bind="
        glass
          ? {
              kind: 'modal',
              open: selected !== null,
              title: dialogTitle,
              closeButton: !review.busy.value,
              dismissible: !review.busy.value,
            }
          : {}
      "
      :aria-labelledby="glass ? undefined : 'translation-dialog-heading'"
      @update:open="
        (open: boolean) => {
          if (!open) close();
        }
      "
      @cancel="review.busy.value ? $event.preventDefault() : close()"
      @close="selected = null"
    >
      <form v-if="selected" class="translation-dialog-content" @submit.prevent="save">
        <header v-if="!glass">
          <span><AppIcon name="shield" :size="24" /></span
          ><UiButton
            type="button"
            class="btn btn-ghost btn-square"
            :disabled="review.busy.value"
            :aria-label="tr('关闭译名审核窗口')"
            @click="close"
          >
            <AppIcon name="close" />
          </UiButton>
        </header>
        <h2 v-if="!glass" id="translation-dialog-heading">
          {{
            view === 'charts'
              ? tr('修改曲名')
              : view === 'reports'
                ? tr('处理译名举报')
                : tr('审核译名贡献')
          }}
        </h2>
        <p class="translation-muted">{{ selected.title }}</p>
        <blockquote>
          {{ tr('当前译名：') }}{{ selected.translatedTitle || tr('未填写') }}
        </blockquote>
        <template v-if="view === 'contributions'"
          ><label for="translation-decision">{{ tr('审核结果') }}</label
          ><GlisseControl
            v-if="glass"
            id="translation-decision"
            v-model="decision"
            kind="select"
            :label="tr('审核结果')"
            :items="[
              {
                value: 'approve',
                label: tr('采纳译名（可修改后采纳）'),
                disabled: !selected.canApprove,
              },
              { value: 'reject', label: tr('不采纳') },
            ]"
            :disabled="review.busy.value"
          /><select
            v-else
            id="translation-decision"
            v-model="decision"
            class="select"
            :disabled="review.busy.value"
          >
            <option value="approve" :disabled="!selected.canApprove">
              {{ tr('采纳译名（可修改后采纳）') }}
            </option>
            <option value="reject">{{ tr('不采纳') }}</option>
          </select>
          <p v-if="!selected.canApprove" class="translation-muted">
            {{ tr('此谱面不再公开，仅可驳回申请。') }}
          </p></template
        ><template v-else-if="view === 'reports'"
          ><label for="translation-report-decision">{{ tr('处理方式') }}</label
          ><GlisseControl
            v-if="glass"
            id="translation-report-decision"
            v-model="decision"
            kind="select"
            :label="tr('处理方式')"
            :items="[
              { value: 'keep', label: tr('保留当前译名') },
              { value: 'remove', label: tr('移除当前译名'), disabled: !selected.canEdit },
              { value: 'edit', label: tr('修正译名并解决举报'), disabled: !selected.canEdit },
            ]"
            :disabled="review.busy.value"
          /><select
            v-else
            id="translation-report-decision"
            v-model="decision"
            class="select"
            :disabled="review.busy.value"
          >
            <option value="keep">{{ tr('保留当前译名') }}</option>
            <option value="remove" :disabled="!selected.canEdit">{{ tr('移除当前译名') }}</option>
            <option value="edit" :disabled="!selected.canEdit">
              {{ tr('修正译名并解决举报') }}
            </option>
          </select>
          <p class="translation-muted">
            {{ tr('将处理此页读取时确认的') }}
            {{ selected.reports?.length }} {{ tr('条举报。新举报或曲名有变化时需重新读取。') }}
          </p></template
        ><template v-else
          ><label for="translation-original">{{ tr('原曲名') }}</label
          ><GlisseControl
            v-if="glass"
            id="translation-original"
            v-model="originalTitle"
            kind="input"
            :label="tr('原曲名')"
            :max-length="200"
            :disabled="review.busy.value" /><input
            v-else
            id="translation-original"
            v-model="originalTitle"
            class="input"
            maxlength="200"
            :disabled="review.busy.value"
        /></template>
        <template
          v-if="
            view === 'charts' ||
            (view === 'contributions' && decision === 'approve') ||
            (view === 'reports' && decision === 'edit')
          "
          ><label for="translation-final">{{
            view === 'charts' ? tr('中文译名（留空可移除）') : tr('最终采用的中文译名')
          }}</label
          ><GlisseControl
            v-if="glass"
            id="translation-final"
            v-model="finalTitle"
            kind="input"
            :label="view === 'charts' ? tr('中文译名（留空可移除）') : tr('最终采用的中文译名')"
            :max-length="200"
            :required="view !== 'charts'"
            :disabled="review.busy.value" /><input
            v-else
            id="translation-final"
            v-model="finalTitle"
            class="input"
            maxlength="200"
            :required="view !== 'charts'"
            :disabled="review.busy.value" /></template
        ><template v-if="view === 'contributions'"
          ><label for="translation-review-note">{{ tr('审核备注（可选）') }}</label
          ><textarea
            id="translation-review-note"
            v-model="note"
            class="textarea"
            rows="3"
            maxlength="500"
            :disabled="review.busy.value"
          />
        </template>
        <p v-if="localError || review.error.value" class="translation-error" role="alert">
          {{ localError || review.error.value }}
        </p>
        <footer>
          <UiButton
            type="button"
            class="btn btn-ghost"
            :disabled="review.busy.value"
            @click="close"
          >
            {{ tr('取消') }}</UiButton
          ><UiButton
            type="submit"
            class="btn btn-primary"
            :loading="review.busy.value"
            :disabled="
              locked || (view === 'contributions' && decision === 'approve' && !selected.canApprove)
            "
          >
            <span
              v-if="review.busy.value && !glass"
              class="loading loading-spinner loading-xs"
            /><AppIcon v-else name="check" :size="17" />{{ tr('确认保存') }}
          </UiButton>
        </footer>
      </form>
    </component>
  </section>
</template>
<style scoped>
.translation-glass .translation-dialog-content {
  display: grid;
  gap: 12px;
  min-width: 0;
}
.translation-glass .translation-dialog-content > label {
  font-size: 0.8125rem;
  font-weight: 600;
}
.translation-glass .translation-dialog-content > footer {
  display: flex;
  justify-content: flex-end;
  flex-wrap: wrap;
  gap: 10px;
  margin-top: 12px;
}
.translation-glass .textarea {
  width: 100%;
  min-width: 0;
}
.translation-review {
  max-width: 1120px;
  margin: 20px auto 64px;
  min-width: 0;
}
.translation-review-heading {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 20px;
  margin-bottom: 26px;
}
.translation-back {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 0.6875rem;
  color: var(--color-primary);
  margin-bottom: 12px;
}
.translation-review h1 {
  font-size: 1.8125rem;
  line-height: 1.6;
}
.translation-review-heading p,
.translation-muted {
  font-size: 0.75rem;
  line-height: 1.9;
  color: color-mix(in srgb, var(--color-base-content) 60%, transparent);
  margin-top: 7px;
}
.translation-admin-label {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  font-size: 0.6875rem;
  white-space: nowrap;
  color: var(--color-primary);
  background: var(--color-secondary);
  padding: 9px 13px;
  border-radius: 10px;
}
.translation-tabs {
  display: flex;
  gap: 6px;
  border-bottom: 1px solid var(--color-base-300);
  overflow: auto;
  margin-bottom: 20px;
}
.translation-tabs button {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  background: none;
  color: inherit;
  border: 0;
  border-bottom: 2px solid transparent;
  min-height: 50px;
  padding: 10px 16px;
  font-size: 0.75rem;
  white-space: nowrap;
  cursor: pointer;
}
.translation-tabs button.active {
  border-color: var(--color-primary);
  color: var(--color-primary);
}
.translation-tabs span {
  font-size: 0.625rem;
  padding: 3px 6px;
  border-radius: 6px;
  background: var(--color-base-200);
}
.translation-search {
  display: flex;
  gap: 10px;
  margin: 20px 0;
}
.translation-search .input {
  flex: 1;
  min-width: 0;
}
.translation-search-control {
  flex: 1;
  min-width: 0;
}
.translation-cards {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 16px;
}
.translation-cards article {
  min-width: 0;
  border: 1px solid var(--color-base-300);
  border-radius: 17px;
  background: var(--color-base-100);
  padding: 22px;
}
.translation-cards article > header {
  display: flex;
  justify-content: space-between;
  align-items: start;
  gap: 12px;
}
.translation-chart-id {
  font-size: 0.625rem;
  opacity: 0.5;
}
.translation-cards h2 {
  font-size: 0.9375rem;
  line-height: 1.75;
  margin-top: 5px;
  overflow-wrap: anywhere;
}
.translation-cards dl {
  display: grid;
  gap: 10px;
  margin-top: 18px;
}
.translation-cards dl > div {
  display: grid;
  grid-template-columns: 90px minmax(0, 1fr);
  gap: 8px;
  font-size: 0.75rem;
  line-height: 1.8;
}
.translation-cards dt {
  opacity: 0.55;
}
.translation-cards dd {
  overflow-wrap: anywhere;
}
.translation-cards .suggested {
  color: var(--color-primary);
  padding: 10px 12px;
  border-radius: 9px;
  background: var(--color-secondary);
  margin-inline: -12px;
}
.translation-note {
  font-size: 0.75rem;
  line-height: 1.9;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
  margin-top: 16px;
}
.translation-meta {
  font-size: 0.625rem;
  line-height: 1.8;
  opacity: 0.55;
  margin-top: 14px;
}
.translation-cards article > footer {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: flex-end;
  gap: 8px;
  margin-top: 18px;
}
.translation-cards article > footer p {
  flex: 1;
  min-width: 140px;
  margin-top: 0;
}
.translation-cards .btn {
  font-size: 0.6875rem;
  min-height: 40px;
}
.translation-reports {
  margin-top: 16px;
  border-top: 1px solid var(--color-base-300);
  padding-top: 12px;
}
.translation-reports summary {
  cursor: pointer;
  font-size: 0.6875rem;
  color: var(--color-primary);
  padding: 5px 0;
}
.translation-reports > div {
  padding: 12px 0;
  border-bottom: 1px solid var(--color-base-300);
  font-size: 0.75rem;
  line-height: 1.8;
}
.translation-reports p {
  white-space: pre-wrap;
  overflow-wrap: anywhere;
  margin-top: 5px;
}
.translation-reports small {
  display: block;
  font-size: 0.625rem;
  opacity: 0.55;
  margin-top: 8px;
}
.translation-feedback {
  display: flex;
  align-items: center;
  gap: 8px;
  background: var(--color-secondary);
  color: var(--color-primary);
  font-size: 0.75rem;
  line-height: 1.8;
  padding: 12px 16px;
  border-radius: 12px;
  margin: 15px 0;
}
.translation-error {
  font-size: 0.75rem;
  line-height: 1.8;
  overflow-wrap: anywhere;
  color: var(--color-error, #c55965);
  margin: 12px 0;
}
.translation-empty {
  display: grid;
  justify-items: center;
  gap: 15px;
  padding: 65px 20px;
  border: 1px dashed var(--color-base-300);
  border-radius: 20px;
  text-align: center;
}
.translation-empty h2 {
  font-size: 1.125rem;
}
.translation-empty p {
  font-size: 0.8125rem;
  opacity: 0.6;
  line-height: 1.8;
}
.translation-dialog {
  margin: auto;
  color: var(--color-base-content);
  background: var(--color-base-100);
  border: 1px solid var(--color-base-300);
  border-radius: 22px;
  padding: 0;
  width: min(530px, calc(100vw - 32px));
  max-height: min(90dvh, 800px);
  overflow: auto;
  box-shadow: 0 24px 80px #0004;
}
.translation-dialog::backdrop {
  background: #0b081b80;
  backdrop-filter: blur(5px);
}
.translation-dialog form {
  padding: 28px;
}
.translation-dialog header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 16px;
}
.translation-dialog header > span {
  display: grid;
  place-items: center;
  width: 48px;
  aspect-ratio: 1;
  border-radius: 15px;
  background: var(--color-secondary);
  color: var(--color-primary);
}
.translation-dialog h2 {
  font-size: 1.375rem;
}
.translation-dialog blockquote {
  font-size: 0.75rem;
  line-height: 1.8;
  overflow-wrap: anywhere;
  padding: 12px 14px;
  border-radius: 10px;
  background: var(--color-base-200);
  margin-top: 16px;
}
.translation-dialog label {
  display: block;
  font-size: 0.75rem;
  font-weight: 600;
  margin: 18px 0 8px;
}
.translation-dialog .input,
.translation-dialog .textarea,
.translation-dialog .select {
  display: block;
  width: 100%;
  min-width: 0;
  font-size: 0.8125rem;
}
.translation-dialog footer {
  display: flex;
  justify-content: flex-end;
  gap: 10px;
  margin-top: 24px;
}
.translation-dialog footer .btn {
  font-size: 0.75rem;
}
@media (max-width: 850px) {
  .translation-cards {
    grid-template-columns: 1fr;
  }
}
@media (max-width: 600px) {
  .translation-review-heading {
    align-items: start;
  }
  .translation-review h1 {
    font-size: 1.5rem;
  }
  .translation-admin-label {
    display: none;
  }
  .translation-tabs button {
    padding-inline: 11px;
    font-size: 0.6875rem;
  }
  .translation-search {
    gap: 7px;
  }
  .translation-search .btn {
    padding-inline: 10px;
    font-size: 0.6875rem;
  }
  .translation-cards article {
    padding: 18px;
  }
  .translation-dialog form {
    padding: 23px 20px;
  }
  .translation-cards dl > div {
    grid-template-columns: 80px minmax(0, 1fr);
  }
}
</style>
