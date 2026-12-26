<script setup lang="ts">
import { tr } from '../../i18n';

import { computed, nextTick, onMounted, ref, shallowRef, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import AppIcon from '../../components/AppIcon.vue';
import UiLink from '../../components/UiLink.vue';
import UiButton from '../../components/UiButton.vue';
import { readJson, RequestError } from '../../lib/http';
import { useAccount } from '../account/useAccount';
import { vGlassPanel } from '../glass/glassPanel';
import ScoreDiff from './ScoreDiff.vue';
import {
  beat,
  byline,
  groupIcons,
  historyRequest,
  parseHistory,
  sections,
  type ChartHistory,
  type Section,
} from './history';

const account = useAccount(),
  route = useRoute(),
  router = useRouter();
const viewer = computed(() => account.session.value?.user?.id ?? null);
const request = computed(() => historyRequest(route.query));
const history = shallowRef<ChartHistory>();
const pending = ref(false),
  error = ref(''),
  copied = ref(''),
  retry = ref(0);
const panel = ref<HTMLElement>(),
  rail = ref<HTMLElement>();
const selected = computed(() =>
  history.value?.entries.find((e) => e.revision === history.value?.selected),
);
const changes = computed(() => history.value?.changes);
const picture = ref<InstanceType<typeof ScoreDiff>>();
const back = computed(() =>
  history.value
    ? (history.value.status === 'draft' ? '/my-chart' : '/chart') + '?id=' + history.value.chartId
    : '/my-charts',
);
const groups = computed(() =>
  Object.entries(groupIcons).flatMap(([key, icon]) => {
    const rows = changes.value?.items.filter((item) => item.section === key);
    return rows?.length ? [{ key, icon, rows, title: sections[key as Section] }] : [];
  }),
);
function target(revision: number, section: Section = 'all', page = 1) {
  return {
    path: '/chart-history',
    query: {
      id: history.value?.chartId,
      revision,
      section: section === 'all' ? undefined : section,
      changes: page > 1 ? page : undefined,
    },
  };
}
async function copy() {
  const h = history.value;
  if (!h?.selected) return;
  const link = new URL(router.resolve(target(h.selected)).href, window.location.href).href;
  try {
    await navigator.clipboard.writeText(link);
    if (history.value === h) copied.value = '已复制版本链接';
  } catch {
    if (history.value === h) copied.value = link;
  }
}
watch(
  [viewer, () => account.session.value?.csrf, request, retry],
  async ([id, csrf, query], [oldId, oldCsrf, oldQuery], cleanup) => {
    const controller = new AbortController();
    cleanup(() => controller.abort());
    error.value = copied.value = '';
    pending.value = false;
    if (!query || oldId !== id || oldCsrf !== csrf || oldQuery?.id !== query.id)
      history.value = undefined;
    if (!query) return;
    pending.value = true;
    try {
      const packet = await readJson<unknown>(query.url, controller.signal);
      if (controller.signal.aborted) return;
      history.value = parseHistory(packet, query, id);
      await nextTick();
      if (controller.signal.aborted) return;
      const active = rail.value?.querySelector<HTMLElement>('[aria-current="step"]');
      if (active && rail.value?.clientWidth && rail.value.scrollWidth > rail.value.clientWidth)
        rail.value.scrollLeft =
          active.offsetLeft - (rail.value.clientWidth - active.clientWidth) / 2;
      if (oldQuery?.id === query.id && panel.value && panel.value.getBoundingClientRect().top < 0)
        panel.value.scrollIntoView({ block: 'start' });
    } catch (e) {
      if (controller.signal.aborted) return;
      history.value = undefined;
      error.value =
        e instanceof RequestError ? e.message : tr('暂时无法读取版本记录，请稍后重试。');
    } finally {
      if (!controller.signal.aborted) pending.value = false;
    }
  },
  { immediate: true, flush: 'sync' },
);
onMounted(() => void account.refresh());
</script>

<template>
  <div class="history-view">
    <RouterLink :to="back" class="back-link"
      ><AppIcon name="right" class="rotate-arrow" />{{ tr('返回谱面') }}</RouterLink
    >
    <header class="history-heading">
      <div>
        <h1>{{ tr('版本记录') }}</h1>
        <p v-if="history">{{ history.title }} · #{{ history.chartId }}</p>
      </div>
      <div v-if="history?.canEdit" class="history-actions">
        <UiLink class="btn btn-outline" :to="'/tools?editor=1&chart=' + history.chartId">
          <AppIcon name="edit" />{{ tr('在线编辑') }}
        </UiLink>
        <UiLink class="btn btn-primary" :to="'/replace-chart?id=' + history.chartId">
          <AppIcon name="upload" />{{ tr('重传谱面') }}
        </UiLink>
      </div>
    </header>
    <p v-if="!request" role="alert">{{ tr('谱面编号或版本参数无效。') }}</p>
    <p v-else-if="(pending && !history) || (!viewer && account.pending.value)" role="status">
      {{ tr('正在读取版本记录…') }}
    </p>
    <section v-else-if="error" role="alert" class="history-empty">
      <p>{{ error }}</p>
      <UiButton class="btn btn-outline" @click="retry++">{{ tr('重试') }}</UiButton>
      <UiLink
        v-if="!viewer"
        class="btn btn-primary"
        :to="{ path: '/login', query: { return: route.fullPath } }"
        >{{ tr('登录社区') }}</UiLink
      >
      <RouterLink v-if="request.revision" :to="'/chart-history?id=' + request.id">{{
        tr('查看最新版本')
      }}</RouterLink>
    </section>
    <div v-else-if="history && !history.total" class="history-empty">
      <AppIcon name="history" :size="28" />
      <p>{{ tr('暂无公开改动。谱面在公开期间重传后，差异会显示在这里。') }}</p>
    </div>
    <div v-else-if="history && selected && changes" class="history-content" :aria-busy="pending">
      <nav :aria-label="tr('选择版本')" class="history-rail">
        <ol ref="rail">
          <li v-for="item of history.entries" :key="item.revision">
            <RouterLink
              :to="target(item.revision)"
              :aria-current="item.revision === history.selected ? 'step' : undefined"
            >
              <strong
                >{{ tr('第') }} {{ item.revision }} {{ tr('版') }}
                <small v-if="item.revision === history.current">{{ tr('当前') }}</small
                ><small v-if="item.private" class="private-tag">{{ tr('私有') }}</small></strong
              >
              <span>{{ byline(item) }}</span>
              <time>{{ item.at.slice(0, 16) }}</time>
            </RouterLink>
          </li>
        </ol>
        <div v-if="history.pages > 1" class="history-pager">
          <RouterLink
            v-if="history.page > 1"
            :to="{ query: { id: history.chartId, page: history.page - 1 } }"
            >{{ tr('较新版本') }}</RouterLink
          >
          <span>{{ history.page }} / {{ history.pages }}</span>
          <RouterLink
            v-if="history.page < history.pages"
            :to="{ query: { id: history.chartId, page: history.page + 1 } }"
            >{{ tr('更早版本') }}</RouterLink
          >
        </div>
      </nav>
      <section ref="panel" v-glass-panel class="history-detail" :aria-label="tr('版本差异')">
        <div class="history-caption">
          <div>
            <h2>
              <template v-if="selected.role !== 'baseline'"
                >{{ tr('第') }} {{ selected.revision - 1 }} {{ tr('版') }}
                <AppIcon name="right" :size="22" />
              </template>
              {{ tr('第') }} {{ selected.revision }} {{ tr('版') }}
            </h2>
            <p v-if="selected.role !== 'baseline'">{{ selected.message || tr('更新谱面文件') }}</p>
            <span>{{ byline(selected) }}</span>
          </div>
          <UiButton
            class="btn btn-square btn-outline"
            :title="tr('复制版本链接')"
            :aria-label="tr('复制版本链接')"
            @click="copy"
          >
            <AppIcon :name="copied === '已复制版本链接' ? 'check' : 'link'" />
          </UiButton>
        </div>
        <p v-if="copied" class="history-copy" role="status">{{ tr(copied) }}</p>
        <p v-if="selected.private || history.status === 'draft'" class="history-private">
          {{ tr('仅有编辑权限的成员能查看此记录，复制链接不会开放权限。') }}
        </p>
        <div v-if="selected.role === 'baseline'" class="history-empty">
          <AppIcon name="history" :size="28" />
          <p>
            {{
              selected.revision === 1
                ? tr('这是首次发布的版本，没有更早的版本可对比。')
                : tr('从这一版开始保留变更记录，更早的版本没有可核实的差异。')
            }}
          </p>
        </div>
        <template v-else>
          <div class="history-filters">
            <nav :aria-label="tr('差异类型')">
              <RouterLink
                v-for="(label, key) in sections"
                :key="key"
                :to="target(selected.revision, key)"
                :aria-current="changes.section === key ? 'page' : undefined"
              >
                {{ label }}
              </RouterLink>
            </nav>
            <div class="history-counts" aria-live="polite">
              <strong class="added" :aria-label="tr('新增') + ' ' + changes.added + ' ' + tr('行')"
                >+{{ changes.added }}</strong
              >
              <strong
                class="removed"
                :aria-label="tr('移除') + ' ' + changes.removed + ' ' + tr('行')"
                >−{{ changes.removed }}</strong
              >
            </div>
          </div>
          <p v-if="pending" role="status">{{ tr('正在读取差异…') }}</p>
          <p
            v-for="warning in changes.warnings"
            :key="warning"
            class="history-warning"
            role="status"
          >
            {{ warning }}
          </p>
          <ScoreDiff
            v-if="changes.preview"
            ref="picture"
            :key="selected.revision"
            :snapshot="changes.preview"
            :section="changes.section"
            :revision="selected.revision"
            :initial="changes.page > 1 ? (changes.items[0]?.tick ?? undefined) : undefined"
          />
          <div v-if="!groups.length" class="history-empty">
            <AppIcon :name="changes.warnings.length ? 'info' : 'check'" :size="26" />
            <p>
              {{
                changes.warnings.length
                  ? tr('此处没有可展示的差异。')
                  : changes.section === 'all'
                    ? tr('重传成功，未发现音符、时间轴、谱面信息或资源变化。')
                    : tr('这一版没有更改') + sections[changes.section] + '。'
              }}
            </p>
          </div>
          <section v-for="group in groups" :key="group.key" class="diff-group">
            <h3><AppIcon :name="group.icon" :size="17" />{{ group.title }}</h3>
            <component
              v-for="(row, index) in group.rows"
              :key="index"
              :is="changes.preview && row.tick !== null ? 'button' : 'div'"
              :type="changes.preview && row.tick !== null ? 'button' : undefined"
              :title="changes.preview && row.tick !== null ? tr('在谱面预览中定位') : undefined"
              @click="row.tick !== null && picture?.locate(row.tick)"
              class="diff-line"
              :class="[
                row.sign === 1 ? 'added' : 'removed',
                {
                  'long-diff': row.tick !== null && (row.value.length > 12 || row.label.length > 4),
                },
              ]"
            >
              <b aria-hidden="true">{{ row.sign === 1 ? '+' : '−' }}</b>
              <span class="sr-only">{{ row.sign === 1 ? tr('新增') : tr('移除') }}</span>
              <span
                >{{ row.tick === null ? row.label : beat(row.tick)
                }}<span v-if="changes.preview && row.tick !== null" class="sr-only">{{
                  tr('在谱面预览中定位')
                }}</span></span
              >
              <span v-if="row.tick !== null">{{ row.label }}</span>
              <span class="diff-value" :class="{ 'span-value': row.tick === null }">{{
                row.value
              }}</span>
            </component>
          </section>
          <nav v-if="changes.pages > 1" class="history-pager" :aria-label="tr('差异翻页')">
            <RouterLink
              v-if="changes.page > 1"
              :to="target(selected.revision, changes.section, changes.page - 1)"
              >{{ tr('上一页') }}</RouterLink
            >
            <span>{{ changes.page }} / {{ changes.pages }}</span>
            <RouterLink
              v-if="changes.page < changes.pages"
              :to="target(selected.revision, changes.section, changes.page + 1)"
              >{{ tr('下一页') }}</RouterLink
            >
          </nav>
        </template>
      </section>
    </div>
  </div>
</template>
<style scoped>
.history-view {
  max-width: 1100px;
  margin: 0 auto;
  overflow-wrap: anywhere;
  font-variant-numeric: tabular-nums;
}
.back-link,
.history-actions,
.history-caption h2,
.history-rail strong,
.diff-group h3,
.history-heading,
.history-caption,
.history-filters,
.history-counts,
.history-filters nav,
.history-pager {
  display: flex;
  align-items: center;
  gap: 10px;
}
.back-link,
.history-pager a,
.history-empty a:not(.btn) {
  color: var(--color-primary);
  font-weight: 650;
}
.back-link {
  width: fit-content;
  min-height: 40px;
  gap: 6px;
}
.history-heading,
.history-caption,
.history-filters {
  justify-content: space-between;
}
.history-heading {
  margin: 6px 0 22px;
  flex-wrap: wrap;
  gap: 16px;
}
.history-heading h1 {
  font-size: clamp(1.625rem, 3vw, 2.15rem);
  font-weight: 780;
  line-height: 1.4;
}
.history-heading p,
.history-rail a span,
.history-rail time,
.history-caption div > span {
  color: color-mix(in srgb, var(--color-base-content) 72%, transparent);
}
.history-heading p {
  margin-top: 3px;
}
.history-actions {
  flex-wrap: wrap;
  gap: 12px;
}
.history-actions .btn-outline,
.history-caption .btn-outline {
  color: var(--color-primary);
  border-color: currentColor;
}
.history-caption .btn-outline {
  border-color: var(--color-base-300);
}
.history-actions .btn-outline:hover,
.history-caption .btn-outline:hover {
  background: color-mix(in srgb, var(--color-primary) 10%, var(--color-base-100));
}
.history-content {
  display: grid;
  grid-template-columns: minmax(195px, 22.5%) minmax(0, 1fr);
  gap: 20px;
  align-items: start;
}
.history-rail {
  min-width: 0;
}
.history-rail ol {
  position: relative;
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 12px 0;
}
.history-rail li {
  position: relative;
  padding-left: 21px;
}
.history-rail li::before {
  content: '';
  position: absolute;
  inset: 18px auto auto 2px;
  width: 12px;
  height: 12px;
  border-radius: 50%;
  border: 2px solid var(--color-primary);
}
.history-rail li:not(:last-child)::after {
  content: '';
  position: absolute;
  inset: 35px auto -23px 7px;
  width: 2px;
  background: color-mix(in srgb, var(--color-base-content) 18%, transparent);
}
.history-rail li a {
  display: grid;
  min-height: 88px;
  padding: 10px 14px;
  border-radius: 12px;
  gap: 2px;
  font-size: 0.9375rem;
  transition: background 0.16s;
}
.history-rail a:hover {
  background: color-mix(in srgb, var(--color-primary) 6%, transparent);
}
.history-rail a[aria-current='step'] {
  background: color-mix(in srgb, var(--color-primary) 13%, var(--color-base-100));
}
.history-rail strong {
  font-size: 1.125rem;
  flex-wrap: wrap;
  gap: 6px;
}
.history-rail small {
  color: var(--color-primary-content);
  background: var(--color-primary);
  border-radius: 5px;
  padding: 1px 7px;
  font-size: 0.75rem;
}
.history-rail time {
  font-size: 0.875rem;
}
.history-rail .private-tag {
  background: var(--color-base-300);
  color: var(--color-base-content);
}
.history-private {
  margin: 10px 4px;
  color: color-mix(in srgb, var(--color-base-content) 75%, transparent);
  font-size: 0.875rem;
}
.history-detail {
  min-width: 0;
  padding: 20px;
  border: 1px solid var(--color-base-300);
  background: var(--color-base-100);
  border-radius: 18px;
  scroll-margin-top: 90px;
}
.history-caption {
  align-items: flex-start;
  gap: 10px;
  padding: 0 4px;
}
.history-caption h2 {
  font-size: 1.35rem;
  font-weight: 720;
  line-height: 1.3;
  flex-wrap: wrap;
  gap: 6px;
}
.history-caption p {
  margin: 6px 0 3px;
  font-size: 1.0625rem;
  white-space: pre-wrap;
}
.history-caption div > span,
.history-copy,
.history-warning {
  font-size: 0.9375rem;
}
.history-copy,
.history-warning {
  margin: 10px 0;
  color: var(--color-primary);
}
.history-copy {
  user-select: all;
}
.history-empty {
  display: grid;
  justify-items: center;
  gap: 12px;
  padding: 32px 8px;
  line-height: 1.7;
  text-align: center;
}
.history-pager {
  margin: 16px auto 0;
  justify-content: center;
  gap: 14px;
  font-size: 0.875rem;
  flex-wrap: wrap;
}
.history-pager a {
  padding: 10px 0;
}
.history-filters {
  margin: 10px 0 18px;
  border-bottom: 1px solid var(--color-base-300);
  flex-wrap: wrap;
}
.history-filters nav {
  gap: clamp(8px, 1.6vw, 26px);
}
.history-filters nav a {
  height: 44px;
  display: grid;
  place-items: center;
  position: relative;
  padding: 0 4px;
  font-weight: 620;
  white-space: nowrap;
}
.history-filters a[aria-current='page'] {
  color: var(--color-primary);
}
.history-filters a[aria-current='page']::after {
  content: '';
  position: absolute;
  inset: auto 0 -1px;
  height: 3px;
  background: currentColor;
  border-radius: 3px;
}
.history-counts {
  gap: 20px;
  font-size: 1.06rem;
  padding-inline: 5px;
}
.history-counts strong {
  font-weight: 700;
}
.diff-group {
  display: grid;
  gap: 4px;
  margin-top: 12px;
}
.diff-group h3 {
  font-size: 1rem;
  font-weight: 680;
  background: color-mix(in srgb, var(--color-base-300) 76%, transparent);
  padding: 5px 12px;
  border-radius: 7px;
}
.added {
  color: color-mix(in srgb, var(--color-success) 75%, var(--color-base-content));
}
.removed {
  color: color-mix(in srgb, var(--color-error) 84%, var(--color-base-content));
}
[data-theme='ojsk-light'] .added {
  color: #065b40;
}
[data-theme='ojsk-light'] .removed {
  color: #a11e30;
}
.diff-line {
  display: grid;
  align-items: baseline;
  grid-template-columns: 1.5rem minmax(5rem, 23%) minmax(5rem, 17%) minmax(0, 1fr);
  gap: 8px;
  font-size: 0.9375rem;
  font-weight: 560;
  padding: 5px 11px;
  line-height: 1.5;
  border-radius: 6px;
}
.diff-line b {
  text-align: center;
}
button.diff-line {
  cursor: pointer;
  text-align: left;
}
button.diff-line:hover,
button.diff-line:focus-visible {
  box-shadow: inset 0 0 0 1px currentColor;
}
button.diff-line > span:nth-of-type(2) {
  text-decoration: underline dotted;
  text-underline-offset: 4px;
}
.diff-line.added {
  background: color-mix(in srgb, #45ec94 14%, var(--color-base-100));
}
.diff-line.removed {
  background: color-mix(in srgb, #fb6377 14%, var(--color-base-100));
}
.diff-value {
  white-space: pre-wrap;
}
.span-value {
  grid-column: 3/-1;
}
@media (min-width: 921px) {
  .history-view {
    font-size: 1rem;
  }
  .history-heading h1 {
    font-size: 2.375rem;
  }
  .history-heading p,
  .history-caption p {
    font-size: 1.125rem;
  }
  .history-actions .btn,
  .history-filters nav a,
  .history-rail li a,
  .history-caption div > span,
  .diff-line {
    font-size: 1rem;
  }
  .history-caption h2 {
    font-size: 1.5625rem;
  }
  .history-rail strong {
    font-size: 1.25rem;
  }
  .history-rail time {
    font-size: 0.9375rem;
  }
  .diff-line {
    grid-template-columns: 1.5rem minmax(5rem, 17%) minmax(5rem, 13%) minmax(0, 1fr);
    padding: 6px 13px;
  }
  .history-filters nav a {
    padding: 0 9px;
  }
}
@media (max-width: 920px) {
  .history-content {
    grid-template-columns: minmax(0, 1fr);
    gap: 14px;
  }
  .history-rail ol {
    overflow-x: auto;
    flex-direction: row;
    gap: 8px;
    scroll-snap-type: x proximity;
    padding: 0 0 6px;
  }
  .history-rail li {
    padding: 0;
    flex: 0 0 168px;
    scroll-snap-align: start;
  }
  .history-rail li a {
    padding: 10px;
    background: color-mix(in srgb, var(--color-base-100) 70%, transparent);
    font-size: 0.875rem;
    min-height: 84px;
  }
  .history-rail strong {
    font-size: 1rem;
  }
  .history-rail li a span {
    white-space: nowrap;
    text-overflow: ellipsis;
    overflow: hidden;
    min-width: 0;
  }
  .history-rail li::before,
  .history-rail li::after {
    display: none;
  }
  .history-rail .history-pager {
    margin: 0;
  }
}
@media (max-width: 590px) {
  .history-heading {
    margin: 6px 0 16px;
  }
  .history-actions {
    gap: 8px;
  }
  .history-actions > .btn {
    min-height: 44px;
  }
  .history-detail {
    padding: 14px 10px;
    border-radius: 16px;
  }
  .history-caption h2 {
    font-size: 1.125rem;
  }
  .history-caption p {
    font-size: 1rem;
  }
  .history-caption div > span {
    font-size: 0.8125rem;
  }
  .history-counts {
    order: -1;
    justify-content: flex-end;
    width: 100%;
    font-size: 0.9375rem;
    gap: 12px;
  }
  .history-filters {
    gap: 0;
    margin: 0 0 10px;
  }
  .history-filters nav {
    width: 100%;
    font-size: 0.875rem;
    justify-content: space-between;
    gap: 8px;
    overflow-x: auto;
  }
  .history-filters nav a {
    padding: 0 2px;
  }
  .diff-group h3 {
    font-size: 0.9375rem;
  }
  .diff-line {
    grid-template-columns: 1rem minmax(4.25rem, 29%) minmax(3.125rem, 20%) minmax(0, 1fr);
    font-size: 0.875rem;
    padding: 7px 6px;
    gap: 3px 6px;
  }
  .long-diff {
    grid-template-columns: 1rem minmax(4.25rem, auto) minmax(0, 1fr);
  }
  .long-diff .diff-value {
    grid-column: 2/-1;
    font-weight: 450;
  }
  .history-rail li {
    flex-basis: clamp(140px, calc(50% - 4px), 184px);
  }
  .history-rail li a time {
    font-size: clamp(0.75rem, 3.5vw, 0.875rem);
  }
  .history-rail li a {
    padding: 9px 8px;
  }
  .history-rail strong {
    font-size: 0.9375rem;
  }
  .history-rail small {
    padding-inline: 5px;
  }
}
</style>
