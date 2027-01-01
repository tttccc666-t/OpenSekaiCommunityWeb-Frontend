<script setup lang="ts">
import { computed, ref } from 'vue';
import AppIcon from '../../components/AppIcon.vue';
import { tr } from '../../i18n';
import type { ToolKey } from '../../lib/toolUsage';
import { vGlassPanel } from '../glass/glassPanel';
import type { Usage } from './usage';
import { toolLabel, number, change } from './usageLabels';
import { seriesPaths } from './series';
import UsageTrend from './UsageTrend.vue';

const props = defineProps<{ data: Usage }>();
const selected = ref<ToolKey>();
const metrics = computed(() => {
  const { summary, creator, tools } = props.data;
  const previous = creator?.previous;
  const items = [
    [tr('工具使用次数'), summary.uses, previous?.uses],
    [tr('登录人数'), summary.users, previous?.users],
    [
      tr('游客次数'),
      summary.anonymous ?? tools.reduce((n, t) => n + t.anonymous, 0),
      previous?.anonymous,
    ],
    [tr('重复使用人数'), summary.repeatUsers, previous?.repeatUsers],
  ] as const;
  return items.map(([label, total, prior]) => ({
    label,
    total: number(total),
    prior,
    delta: change(total, prior),
  }));
});
const icons: Record<ToolKey, string> = {
  editor: 'edit',
  analysis: 'performance',
  timing: 'metronome',
  'live-timing': 'waveform',
  'room-create': 'plus',
  'room-join': 'users',
  export: 'download',
};
const rows = computed(() =>
  props.data.tools.map((t) => {
    const values = t.daily?.map((d) => d.uses) ?? [];
    const peak = Math.max(1, ...values);
    const path = values.length > 1 ? seriesPaths(values, peak, 144, 20)[0]?.line : undefined;
    return {
      ...t,
      path,
      share: props.data.summary.uses ? (t.uses / props.data.summary.uses) * 100 : 0,
    };
  }),
);
</script>
<template>
  <section class="creator-tools usage-section" v-glass-panel aria-labelledby="creator-title">
    <div class="overview">
      <header>
        <h3 id="creator-title">{{ tr('创作工具') }}</h3>
        <details>
          <summary>{{ tr('统计口径') }} <AppIcon name="arrow" :size="15" /></summary>
          <div>
            <p>
              {{
                tr(
                  '次数含游客；登录人数按账号去重。在线制谱按文档首次修改计，协作不重复统计重连。仅计浏览器成功上报的操作。',
                )
              }}
            </p>
            <p>
              {{
                tr(
                  '重复使用指期内操作至少两次；跨日和多工具分别统计至少两天、至少两种工具的登录账号。',
                )
              }}
            </p>
            <p v-if="data.creator?.previous">
              {{ tr('上期') }} · {{ data.creator.previous.daily[0].day }} —
              {{ data.creator.previous.daily.at(-1)?.day }} · {{ tr('今天尚未结束') }}
            </p>
            <p v-else>{{ tr('历史不足，暂无对比') }}</p>
          </div>
        </details>
      </header>
      <dl class="metrics">
        <div v-for="(m, i) in metrics" :key="i">
          <dt>{{ m.label }}</dt>
          <dd>{{ m.total }}</dd>
          <small
            v-if="data.creator"
            :title="m.prior == null ? tr('历史不足，暂无对比') : tr('上期') + ' ' + number(m.prior)"
            >{{ m.delta }}</small
          >
        </div>
      </dl>
    </div>
    <UsageTrend :data="data" />
    <div class="breakdown">
      <div class="tool-row tool-head" aria-hidden="true">
        <span>{{ tr('功能') }}</span
        ><span>{{ tr('次数') }}</span
        ><span>{{ tr('登录人数') }}</span> <span>{{ tr('游客次数') }}</span
        ><span>{{ tr('使用占比') }}</span
        ><span>{{ tr('每日趋势') }}</span>
      </div>
      <div v-for="row in rows" :key="row.tool" class="tool-item">
        <button
          type="button"
          class="tool-row tool-main"
          :aria-expanded="selected === row.tool"
          :disabled="!row.daily"
          :aria-controls="selected === row.tool ? 'detail-' + row.tool : undefined"
          @click="selected = selected === row.tool ? undefined : row.tool"
        >
          <span class="tool-label"
            ><AppIcon :name="icons[row.tool]" :size="19" />{{ toolLabel(row.tool) }}</span
          >
          <span
            ><span class="metric-name">{{ tr('次数') }}</span
            >{{ number(row.uses) }}</span
          >
          <span
            ><span class="metric-name">{{ tr('登录人数') }}</span
            >{{ number(row.users) }}</span
          >
          <span
            ><span class="metric-name">{{ tr('游客次数') }}</span
            >{{ number(row.anonymous) }}</span
          >
          <span class="share"
            ><span class="metric-name">{{ tr('使用占比') }}</span
            ><i aria-hidden="true"><i :style="{ width: row.share + '%' }" /></i>
            {{ row.share.toFixed(1) }}%
          </span>
          <span class="spark" aria-hidden="true">
            <svg v-if="row.path" viewBox="0 -2 144 24" preserveAspectRatio="none">
              <path
                :d="row.path"
                stroke="currentColor"
                stroke-width="1.5"
                vector-effect="non-scaling-stroke"
                fill="none"
              />
            </svg>
            <span v-else>—</span>
          </span>
          <AppIcon class="arrow" name="arrow" :size="15" />
        </button>
        <div v-if="selected === row.tool && row.daily" class="detail" :id="'detail-' + row.tool">
          <dl>
            <div class="mobile-share">
              <dt>{{ tr('使用占比') }}</dt>
              <dd>{{ row.share.toFixed(1) }}%</dd>
            </div>
            <div>
              <dt>{{ tr('重复使用人数') }}</dt>
              <dd>{{ number(row.repeatUsers) }}</dd>
            </div>
            <div v-if="data.daily.length > 1">
              <dt>{{ tr('跨日使用人数') }}</dt>
              <dd>{{ number(row.returningUsers) }}</dd>
            </div>
            <div>
              <dt>{{ tr('登录人均次数') }}</dt>
              <dd>{{ row.users ? ((row.uses - row.anonymous) / row.users).toFixed(1) : '—' }}</dd>
            </div>
          </dl>
          <div
            class="day-list"
            role="region"
            :aria-label="toolLabel(row.tool) + ' · ' + tr('每日趋势')"
            tabindex="0"
          >
            <table>
              <thead>
                <tr>
                  <th scope="col">{{ tr('北京时间') }}</th>
                  <th v-for="d in data.daily" scope="col" :key="d.day">
                    <time :datetime="d.day">{{ d.day.slice(5) }}</time>
                  </th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <th scope="row">{{ tr('次数') }}</th>
                  <td v-for="(d, i) in row.daily" :key="i">{{ number(d.uses) }}</td>
                </tr>
                <tr>
                  <th scope="row">{{ tr('登录人数') }}</th>
                  <td v-for="(d, i) in row.daily" :key="i">{{ number(d.users) }}</td>
                </tr>
                <tr>
                  <th scope="row">{{ tr('游客次数') }}</th>
                  <td v-for="(d, i) in row.daily" :key="i">{{ number(d.anonymous) }}</td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      </div>
      <div v-if="data.summary.multiToolUsers !== undefined" class="tool-extras">
        <span v-if="data.daily.length > 1"
          >{{ tr('跨日使用人数') }} <b>{{ number(data.summary.returningUsers) }}</b></span
        >
        <span
          >{{ tr('多工具使用人数') }} <b>{{ number(data.summary.multiToolUsers) }}</b></span
        >
      </div>
    </div>
  </section>
</template>
<style scoped>
.creator-tools {
  min-width: 0;
}
header,
summary,
.tool-label,
.share,
.detail dl,
.detail dl > div,
.tool-extras {
  display: flex;
  align-items: center;
  gap: 8px;
}
header {
  justify-content: space-between;
  position: relative;
  gap: 16px;
}
h3 {
  font-size: 1.375rem;
  line-height: 1.35;
  font-weight: 600;
}
details,
dt,
.tool-head,
.tool-extras,
small,
.arrow {
  color: var(--subtle);
  font-size: 0.8125rem;
}
summary {
  list-style: none;
  min-height: 32px;
  cursor: pointer;
}
summary::-webkit-details-marker {
  display: none;
}
summary:hover {
  color: var(--color-base-content);
}
summary svg {
  transform: rotate(90deg);
}
details[open] svg {
  transform: rotate(-90deg);
}
details > div {
  position: absolute;
  z-index: 3;
  right: 0;
  top: 100%;
  border-radius: 12px;
  width: min(100%, 26rem);
  background: var(--surface-raised);
  box-shadow: 0 6px 24px #0002;
  padding: 16px;
  color: var(--color-base-content);
}
details p + p {
  margin-top: 8px;
}
.metrics {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 16px;
  padding-block: 16px;
}
.metrics dd {
  font-size: clamp(1.875rem, 3.1cqi, 2.375rem);
  font-weight: 600;
  line-height: 1.25;
  letter-spacing: -0.025em;
}
dd,
.tool-extras b {
  font-weight: 600;
  color: var(--color-base-content);
}
.tool-row {
  display: grid;
  align-items: center;
  gap: 16px;
  width: 100%;
  grid-template-columns:
    minmax(0, 1.25fr) repeat(3, minmax(0, 0.65fr)) minmax(0, 1.6fr) minmax(0, 1.25fr)
    16px;
  text-align: right;
}
.tool-item,
.tool-head,
.tool-extras {
  border-top: 1px solid var(--rule);
}
.tool-head {
  padding: 8px 0;
}
.tool-head span:first-child,
.tool-head span:nth-child(5),
.tool-label {
  text-align: left;
}
.tool-label {
  gap: 12px;
  min-width: 0;
  overflow-wrap: anywhere;
}
.tool-label svg {
  color: var(--subtle);
}
.tool-main {
  min-height: 42px;
  font-weight: 500;
  padding-block: 8px;
}
.tool-main:not(:disabled):is(:hover, :focus-visible),
.tool-item:has(.detail) {
  color: var(--color-primary);
}
.share {
  display: grid;
  grid-template-columns: 1fr 4.5em;
  gap: 8px;
}
.share > i,
.share > i > i {
  display: block;
  height: 8px;
  border-radius: 4px;
}
.share > i {
  background: var(--surface-border);
}
.share > i > i {
  background: var(--color-primary);
}
.share,
.tool-head span:nth-child(5) {
  margin-left: 16px;
}
.spark {
  color: var(--color-primary);
  display: flex;
  justify-content: flex-end;
}
.spark svg {
  width: min(100%, 144px);
  height: 24px;
}
.arrow {
  transition: transform 0.15s ease;
}
.tool-main[aria-expanded='true'] .arrow {
  transform: rotate(90deg);
}
.mobile-share {
  display: none;
}
.metric-name {
  position: absolute;
  clip-path: inset(50%);
  width: 1px;
  height: 1px;
  overflow: hidden;
}
.detail {
  padding: 8px 0 16px;
}
.detail {
  color: var(--color-base-content);
}
.detail dl,
.tool-extras {
  flex-wrap: wrap;
  gap: 8px 24px;
}
.detail dl {
  margin-bottom: 16px;
}
.detail dl > .mobile-share {
  display: none;
}
.day-list {
  overflow: auto;
  overscroll-behavior-x: contain;
  scrollbar-width: thin;
}
table {
  width: 100%;
  white-space: nowrap;
  text-align: right;
  font-size: 0.82rem;
  border-collapse: collapse;
}
th,
td {
  padding: 5px 10px;
}
th {
  color: var(--subtle);
  font-weight: 550;
}
tr :first-child {
  position: sticky;
  left: 0;
  text-align: left;
  background: var(--color-base-100);
}
tbody tr {
  border-top: 1px solid var(--rule);
}
.tool-extras {
  padding-top: 16px;
}
@container usage (width>=860px) {
  .metrics dt,
  .tool-head {
    font-size: 0.875rem;
  }
  .tool-main {
    font-size: 0.9375rem;
    font-weight: 400;
  }
}
@container usage (width<860px) {
  .tool-row {
    grid-template-columns: minmax(0, 1.3fr) repeat(3, minmax(0, 0.8fr)) minmax(0, 1fr) 16px;
  }
  .tool-row .share,
  .tool-head span:nth-child(5) {
    display: none;
  }
  .detail dl > .mobile-share {
    display: flex;
  }
}
@container usage (width<660px) {
  html[data-surface='standard'] .creator-tools {
    background: none;
    border: none;
    box-shadow: none;
    padding: 0;
  }
  html[data-surface='standard'] .overview,
  html[data-surface='standard'] .breakdown {
    padding: 16px;
    border-radius: var(--radius-panel);
    background: var(--color-base-100);
  }
  .creator-tools {
    display: grid;
    gap: 8px;
    grid-template-columns: minmax(0, 1fr);
  }
  .metrics {
    grid-template-columns: repeat(2, minmax(0, 1fr));
    padding-block: 8px 0;
    gap: 8px 16px;
  }
  .metrics dd {
    font-size: 1.5rem;
    line-height: 1.15;
  }
  .metrics :is(dt, small) {
    font-size: 0.75rem;
    line-height: 1.35;
  }
  .overview summary {
    min-height: 24px;
  }
  .overview header {
    border-bottom: 1px solid var(--rule);
    padding-bottom: 8px;
  }
  h3 {
    font-size: 1.0625rem;
  }
  .tool-row {
    grid-template-columns: minmax(0, 1.5fr) minmax(0, 0.65fr) repeat(2, minmax(0, 0.95fr)) 12px;
    gap: 4px;
    font-size: 0.8125rem;
  }
  .tool-head {
    padding-top: 0;
    border: 0;
    font-size: 0.75rem;
  }
  .tool-head span:nth-child(6),
  .spark {
    display: none;
  }
  .tool-main {
    min-height: 48px;
  }
  .tool-label {
    gap: 8px;
  }
  .tool-label svg {
    width: 16px;
    height: 16px;
  }
  .detail dl {
    gap: 4px 16px;
  }
  .detail dl > div {
    gap: 4px;
  }
  .tool-extras {
    padding-top: 8px;
    gap: 4px 16px;
  }
}
@container usage (width<355px) {
  .tool-label svg {
    display: none;
  }
  .tool-row {
    gap: 2px;
    font-size: 0.75rem;
  }
}
</style>
