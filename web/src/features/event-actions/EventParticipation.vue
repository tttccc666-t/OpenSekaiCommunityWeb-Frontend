<script setup lang="ts">
import { allowed } from '../account/staff';
import { tr } from '../../i18n';

import { vGlassPanel } from '../glass/glassPanel';
import UiCheckbox from '../../components/UiCheckbox.vue';
import UiButton from '../../components/UiButton.vue';
import UiLink from '../../components/UiLink.vue';

import { computed, ref, watch } from 'vue';
import AppIcon from '../../components/AppIcon.vue';
import ArtistPagination from '../artists/ArtistPagination.vue';
import { useAccount } from '../account/useAccount';
import EventChartSummary from './EventChartSummary.vue';
import { requestKey, reviewStatusLabels, type ReviewStatus } from './contract';
import { useEventActions } from './useEventActions';
const props = defineProps<{ eventId: number; limited?: boolean }>();
const emit = defineEmits<{ joined: [] }>();
const account = useAccount(),
  choices = useEventActions('charts'),
  mine = useEventActions('mine'),
  search = ref(''),
  appliedSearch = ref(''),
  selected = ref<number | null>(null),
  key = ref(requestKey()),
  joinedIds = ref(new Set<number>());
const user = computed(() => account.session.value?.user),
  event = computed(() => choices.data.value?.event),
  locked = computed(() => choices.pending.value || choices.busy.value || account.busy.value),
  canSubmit = computed(() => Boolean(event.value?.canSubmit && user.value && !locked.value));
const sealConsent = ref(false);
const sealed = computed(() => !!event.value?.policy?.sealed);
watch([selected, () => event.value?.submissionVersion, () => user.value?.id], () => {
  sealConsent.value = false;
});
const phaseText = computed(() =>
  event.value?.concealed
    ? tr('题目公布后开放报名。')
    : event.value?.phase === 'upcoming'
      ? tr('活动尚未开始，报名将在开放后启用。')
      : event.value?.phase === 'ended'
        ? tr('报名已经结束，仍可查看自己的参赛记录。')
        : tr('当前活动暂不接受报名。'),
);
const login = computed(() => ({
  path: '/login',
  query: { return: `/event?id=${props.eventId}&view=join` },
}));
function choose(id: number) {
  if (!canSubmit.value) return;
  selected.value = id;
  key.value = requestKey();
}
function searchCharts() {
  appliedSearch.value = search.value.trim();
  void choices.load(props.eventId, appliedSearch.value);
}
async function submit() {
  const chartId = selected.value,
    owner = user.value?.id;
  if (chartId === null || !owner || !canSubmit.value || (sealed.value && !sealConsent.value))
    return;
  const ack = await choices.join(props.eventId, chartId, key.value);
  if (!ack || account.session.value?.user?.id !== owner) return;
  joinedIds.value = new Set([...joinedIds.value, chartId]);
  selected.value = null;
  key.value = requestKey();
  emit('joined');
  await Promise.all([
    choices.load(props.eventId, appliedSearch.value, choices.data.value?.page ?? 1),
    mine.load(props.eventId),
  ]);
}
watch(
  () => [props.eventId, account.session.value?.user?.id, account.session.value?.csrf],
  () => {
    selected.value = null;
    key.value = requestKey();
    joinedIds.value = new Set();
    search.value = '';
    appliedSearch.value = '';
    if (user.value && props.eventId > 0) {
      void choices.load(props.eventId);
      void mine.load(props.eventId);
    }
  },
  { immediate: true, flush: 'sync' },
);
if (!account.session.value && !account.pending.value) void account.refresh();
</script>
<template>
  <section v-glass-panel class="event-participation" aria-labelledby="event-participation-heading">
    <header class="event-participation-heading">
      <div>
        <h2 id="event-participation-heading">
          <AppIcon name="upload" :size="21" />{{ tr('参加活动') }}
        </h2>
        <p>
          {{
            limited
              ? tr('仅显示符合限定曲目的作品，按谱面包中 manifest.json 的 title 匹配。')
              : sealed
                ? tr('请直接上传新作，或选择从未公开的私有谱面。')
                : tr('从自己发布的谱面中，选择一份作品加入征集。')
          }}
        </p>
      </div>
      <UiLink
        v-if="allowed(user, 'events')"
        class="btn btn-outline"
        :to="{ path: '/admin-events', query: { id: eventId } }"
        ><AppIcon name="shield" :size="17" />{{ tr('评审管理') }}</UiLink
      >
    </header>
    <p v-if="account.pending.value && !user" class="event-participation-muted" role="status">
      {{ tr('正在检查登录状态…') }}
    </p>
    <div v-else-if="!user" class="event-sign-in">
      <AppIcon name="users" :size="24" />
      <p>{{ tr('登录后可报名并查看参赛进度。') }}</p>
      <UiLink variant="filled" class="btn btn-primary" :to="login"
        ><AppIcon name="login" :size="17" />{{ tr('登录报名') }}</UiLink
      >
    </div>
    <template v-else>
      <p v-if="choices.notice.value" class="event-participation-notice" role="status">
        <AppIcon name="check" :size="17" />{{ choices.notice.value }}
      </p>
      <p v-if="choices.error.value" class="event-participation-error" role="alert">
        {{ choices.error.value
        }}<UiButton
          class="btn btn-ghost"
          :disabled="locked"
          @click="choices.load(eventId, appliedSearch, choices.data.value?.page ?? 1)"
        >
          {{ tr('重新检查') }}
        </UiButton>
      </p>
      <p v-if="event && !event.canSubmit" class="event-phase-note">
        <AppIcon name="clock" :size="17" />{{ phaseText }}
      </p>
      <template v-if="event?.canSubmit">
        <UiLink
          v-if="event.submissionVersion"
          class="btn btn-primary"
          variant="filled"
          :to="{ path: '/upload', query: { event: eventId } }"
        >
          <AppIcon name="upload" :size="18" />{{ tr('上传新谱并报名') }}
        </UiLink>
        <form class="event-choice-search" role="search" @submit.prevent="searchCharts">
          <label class="sr-only" :for="`event-chart-search-${eventId}`">{{
            tr('搜索自己的谱面')
          }}</label
          ><input
            :id="`event-chart-search-${eventId}`"
            v-model="search"
            class="input"
            maxlength="100"
            :placeholder="tr('搜索自己上传的曲名或谱面标题…')"
          /><UiButton class="btn btn-outline" :disabled="locked">
            <AppIcon name="search" :size="18" />{{ tr('搜索') }}
          </UiButton>
        </form>
        <p class="event-participation-muted">
          {{
            sealed
              ? tr('只列出从未公开、未参加其他活动且未被锁定的私有谱面。请由上传者本人报名。')
              : tr('未上架、上架及抽象区的公开谱面均可报名；不能代替共同作者提交。')
          }}
          <span v-if="event.policy?.newOnly">{{ tr('仅限开放投稿后上传的新作。') }}</span>
          <span v-if="event.policy?.entryLimit">{{
            tr('每人限投 {0} 份', event.policy.entryLimit)
          }}</span>
        </p>
        <div
          v-if="choices.pending.value && !choices.data.value"
          class="event-participation-loading"
          role="status"
        >
          <span class="loading loading-spinner loading-sm" />{{ tr('正在查找可报名谱面…') }}
        </div>
        <p v-else-if="choices.data.value?.items.length === 0" class="event-participation-muted">
          {{
            sealed
              ? tr('尚无符合条件的私有谱面，请从上方上传新谱并报名。')
              : limited
                ? tr('没找到符合条件的公开谱面。请核对谱面包曲名，译名和谱面标题不参与匹配。')
                : tr('没有找到可报名的公开谱面，可更换关键词或先发布作品。')
          }}
        </p>
        <div
          class="event-choice-list"
          role="group"
          :aria-label="tr('选择参赛谱面')"
          :aria-busy="choices.pending.value"
        >
          <div
            v-for="item in choices.data.value?.items"
            :key="item.chart.id"
            class="event-choice"
            :class="{ selected: selected === item.chart.id }"
          >
            <EventChartSummary :chart="item.chart" /><UiButton
              type="button"
              class="btn"
              :class="selected === item.chart.id ? 'btn-primary' : 'btn-outline'"
              :aria-pressed="selected === item.chart.id"
              :aria-label="tr('选择 {0} 报名', item.chart.title ?? tr('谱面'))"
              :disabled="
                locked || item.registered || joinedIds.has(item.chart.id) || !item.chart.available
              "
              @click="choose(item.chart.id)"
            >
              <AppIcon
                :name="
                  item.registered || joinedIds.has(item.chart.id) || selected === item.chart.id
                    ? 'check'
                    : 'plus'
                "
                :size="17"
              />{{
                item.registered || joinedIds.has(item.chart.id)
                  ? tr('已报名')
                  : selected === item.chart.id
                    ? tr('已选择')
                    : tr('选择')
              }}
            </UiButton>
          </div>
        </div>
        <ArtistPagination
          v-if="choices.data.value"
          :page="choices.data.value.page"
          :pages="choices.data.value.pages"
          :pending="locked"
          :label="tr('可报名谱面分页')"
          @navigate="choices.load(eventId, appliedSearch, $event)"
        />
        <label v-if="sealed && selected !== null" class="seal-consent">
          <UiCheckbox v-model="sealConsent" :disabled="locked" :label="tr('同意截止自动公开')" />
          {{
            tr('我同意将谱面 #{0} 封存至 {1}（北京时间），截止时自动公开。', selected, event.endsAt)
          }}
        </label>
        <div class="event-join-footer">
          <span>{{
            selected === null
              ? tr('请选择一首谱面后确认报名。')
              : tr('已选择谱面 #{0}，报名不会消耗上传次数。', selected)
          }}</span
          ><UiButton
            variant="filled"
            class="btn btn-primary"
            :disabled="!canSubmit || selected === null || (sealed && !sealConsent)"
            @click="submit"
          >
            <span v-if="choices.busy.value" class="loading loading-spinner loading-xs" /><AppIcon
              v-else
              name="upload"
              :size="17"
            />{{ tr('确认报名') }}
          </UiButton>
        </div>
      </template>
      <div v-if="choices.pending.value && !event" class="event-participation-loading" role="status">
        <span class="loading loading-spinner loading-sm" />{{ tr('正在读取报名状态…') }}
      </div>
      <section class="event-my-entries" aria-labelledby="event-my-entries-heading">
        <div class="event-my-heading">
          <h3 id="event-my-entries-heading">{{ tr('我的参赛记录') }}</h3>
          <UiButton
            class="btn btn-ghost"
            :disabled="mine.pending.value || choices.busy.value"
            @click="mine.load(eventId)"
          >
            <AppIcon name="refresh" :size="16" />{{ tr('刷新') }}
          </UiButton>
        </div>
        <p v-if="mine.error.value" class="event-participation-error" role="alert">
          {{ mine.error.value }}
        </p>
        <p
          v-else-if="mine.pending.value && !mine.data.value"
          class="event-participation-muted"
          role="status"
        >
          {{ tr('正在读取参赛记录…') }}
        </p>
        <p v-else-if="mine.data.value?.items.length === 0" class="event-participation-muted">
          {{ tr('还没有报名作品。提交后会在这里显示。') }}
        </p>
        <ul class="event-my-list">
          <li v-for="entry in mine.data.value?.items" :key="`${entry.eventId}:${entry.chartId}`">
            <EventChartSummary :chart="entry.chart" />
            <div class="event-my-entry-meta">
              <span class="event-review-badge" :class="entry.reviewStatus ?? 'pending'">{{
                entry.reviewStatus
                  ? reviewStatusLabels[entry.reviewStatus as ReviewStatus]
                  : tr('评审尚未公开')
              }}</span
              ><strong v-if="entry.reviewScore !== null"
                >{{ entry.reviewScore }} {{ tr('分') }}</strong
              ><time>{{ entry.submittedAt.slice(0, 16) }} {{ tr('提交') }}</time>
            </div>
            <p v-if="entry.reviewComment" class="event-own-review">
              <b>{{ tr('评审备注') }}</b
              >{{ entry.reviewComment }}
            </p>
          </li>
        </ul>
        <ArtistPagination
          v-if="mine.data.value"
          :page="mine.data.value.page"
          :pages="mine.data.value.pages"
          :pending="mine.pending.value"
          :label="tr('我的参赛记录分页')"
          @navigate="mine.load(eventId, '', $event)"
        />
      </section>
    </template>
  </section>
</template>
<style scoped>
.seal-consent {
  display: flex;
  align-items: center;
  gap: 10px;
  font-weight: 600;
  margin-block: 12px;
  cursor: pointer;
  line-height: 1.6;
}
.seal-consent > input {
  width: 18px;
  height: 18px;
  flex: none;
  accent-color: var(--color-primary);
}

.event-participation {
  min-width: 0;
  background: var(--color-base-100);
  border: 1px solid var(--color-base-300);
  border-radius: 18px;
  padding: 24px;
  margin: 26px 0;
}
.event-participation-heading,
.event-my-heading {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 14px;
}
.event-participation-heading h2 {
  display: flex;
  align-items: center;
  gap: 10px;
  font-size: 1.25rem;
}
.event-participation-heading p {
  font-size: 0.75rem;
  line-height: 1.9;
  opacity: 0.6;
  margin-top: 8px;
}
.event-participation .btn {
  min-height: 44px;
  height: auto;
  font-size: 0.75rem;
}
.event-participation-muted {
  font-size: 0.75rem;
  line-height: 1.9;
  opacity: 0.6;
  margin: 12px 0;
}
.event-sign-in {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 15px;
  margin-top: 22px;
  padding: 20px;
  border-radius: 13px;
  background: var(--color-base-200);
}
.event-sign-in > svg {
  color: var(--color-primary);
  flex-shrink: 0;
}
.event-sign-in p {
  flex: 1;
  min-width: 200px;
  font-size: 0.75rem;
  line-height: 1.9;
}
.event-participation-notice {
  display: flex;
  align-items: start;
  gap: 8px;
  padding: 12px 14px;
  background: var(--color-secondary);
  color: var(--color-primary);
  border-radius: 10px;
  font-size: 0.75rem;
  line-height: 1.9;
  margin-top: 18px;
}
.event-participation-error {
  font-size: 0.75rem;
  line-height: 1.9;
  overflow-wrap: anywhere;
  color: var(--color-error, #bd5966);
  margin: 14px 0;
}
.event-phase-note {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 0.75rem;
  line-height: 1.9;
  padding: 14px 16px;
  background: var(--color-base-200);
  border-radius: 10px;
  margin-top: 18px;
}
.event-choice-search {
  display: flex;
  gap: 10px;
  margin-top: 20px;
}
.event-choice-search .input {
  flex: 1;
  min-width: 0;
  font-size: 1rem;
  min-height: 44px;
}
.event-choice-list {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;
  margin-top: 18px;
}
.event-choice {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 14px;
  border: 1px solid var(--color-base-300);
  border-radius: 12px;
  min-width: 0;
  transition:
    border-color 0.18s,
    background 0.18s;
}
.event-choice.selected {
  border-color: var(--color-primary);
  background: color-mix(in srgb, var(--color-primary) 3%, var(--color-base-100));
}
.event-choice > :first-child {
  min-width: 0;
  flex: 1;
}
.event-choice > .btn {
  flex-shrink: 0;
  padding-inline: 12px;
  font-size: 0.6875rem;
}
.event-join-footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 15px;
  border-top: 1px solid var(--color-base-300);
  padding-top: 18px;
  margin-top: 20px;
}
.event-join-footer > span {
  font-size: 0.6875rem;
  opacity: 0.6;
  line-height: 1.9;
}
.event-join-footer > .btn {
  flex-shrink: 0;
}
.event-participation-loading {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 22px 0;
  font-size: 0.75rem;
  opacity: 0.65;
}
.event-my-entries {
  border-top: 1px solid var(--color-base-300);
  padding-top: 21px;
  margin-top: 25px;
}
.event-my-heading h3 {
  font-size: 0.9375rem;
}
.event-my-list {
  list-style: none;
  padding: 0;
  display: grid;
  gap: 14px;
  margin-top: 14px;
}
.event-my-list li {
  padding: 16px;
  border: 1px solid var(--color-base-300);
  border-radius: 12px;
  min-width: 0;
}
.event-my-entry-meta {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px;
  margin-top: 13px;
  font-size: 0.6875rem;
}
.event-my-entry-meta time {
  opacity: 0.5;
  margin-left: auto;
}
.event-my-entry-meta strong {
  font-size: 0.75rem;
  color: var(--color-primary);
}
.event-review-badge {
  border-radius: 6px;
  padding: 3px 7px;
  background: var(--color-base-200);
  color: var(--color-primary);
  font-size: 0.625rem;
}
.event-review-badge.approved {
  background: #1b925c15;
  color: #369a70;
}
.event-review-badge.rejected {
  background: #c4535315;
  color: #c46b6b;
}
.event-own-review {
  display: grid;
  gap: 5px;
  font-size: 0.75rem;
  line-height: 1.9;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
  background: var(--color-base-200);
  border-radius: 9px;
  padding: 12px;
  margin-top: 12px;
}
.event-own-review b {
  font-size: 0.625rem;
  color: var(--color-primary);
}
@media (max-width: 950px) {
  .event-choice-list {
    grid-template-columns: 1fr;
  }
}
@media (max-width: 600px) {
  .event-participation {
    padding: 18px;
    border-radius: 15px;
  }
  .event-participation-heading {
    align-items: start;
  }
  .event-participation-heading h2 {
    font-size: 1.125rem;
  }
  .event-participation-heading > .btn {
    font-size: 0.625rem;
    padding-inline: 8px;
  }
  .event-participation-heading p {
    font-size: 0.6875rem;
  }
  .event-choice {
    padding: 12px;
    gap: 8px;
  }
  .event-choice > .btn {
    padding-inline: 9px;
    min-width: 66px;
  }
  .event-my-list li {
    padding: 13px;
  }
  .event-join-footer {
    align-items: start;
    flex-wrap: wrap;
  }
  .event-join-footer > .btn {
    margin-left: auto;
  }
  .event-sign-in {
    padding: 16px;
  }
  .event-sign-in .btn {
    width: 100%;
  }
  .event-my-entry-meta time {
    flex-basis: 100%;
    margin-left: 0;
  }
}
@media (prefers-reduced-motion: reduce) {
  .event-choice {
    transition: none;
  }
}
</style>
