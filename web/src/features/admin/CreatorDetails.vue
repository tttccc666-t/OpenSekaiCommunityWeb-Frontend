<script setup lang="ts">
import { computed, ref } from 'vue';
import AppIcon from '../../components/AppIcon.vue';
import { tr } from '../../i18n';
import { vGlassPanel } from '../glass/glassPanel';
import { type CreatorInsights, type Checkpoint } from './creatorInsights';
import { toolKeys } from '../../lib/toolUsage';
import { toolLabel, number } from './usageLabels';
import UsageHours from './UsageHours.vue';

const props = defineProps<{ details: CreatorInsights; first: string; end: string }>();
const showAll = ref(false);
const pairs = computed(() => props.details.pairs.slice(0, showAll.value ? undefined : 6));
const totals = computed(() => {
  const [hold, ramp, pattern, arrange, formats, release] = props.details.groups;
  return [
    [tr('工具箱操作'), hold.uses + ramp.uses + pattern.uses + arrange.uses],
    [tr('导出谱面'), formats.uses],
    [tr('编辑器发布'), release.items[0].uses],
    [tr('编辑器重传'), release.items[1].uses],
  ] as const;
});
const checkpoints = computed(() => [tr('次日回访'), tr('第 7 天回访'), tr('第 14 天回访')]);
const percent = (p: Checkpoint) =>
  p.eligible ? ((100 * p.returned) / p.eligible).toFixed(1) + '%' : '—';
const ratio = (p: Checkpoint) => number(p.returned) + ' / ' + number(p.eligible);
</script>
<template>
  <section class="creator-deep" aria-labelledby="detail-title">
    <div class="detail-card creator-detail" v-glass-panel>
      <header class="heading">
        <h3 id="detail-title">{{ tr('创作明细') }}</h3>
        <small
          >{{ tr('北京时间') }} · {{ first
          }}<template v-if="first !== end"> — {{ end }}</template></small
        >
      </header>
      <dl class="summary">
        <div v-for="[label, total] of totals" :key="label">
          <dt>{{ label }}</dt>
          <dd>{{ details.hours || total ? number(total) : '—' }}</dd>
        </div>
      </dl>
      <div class="duo">
        <UsageHours :first="first" :hours="details.hours" />
        <section class="pairs">
          <h4>{{ tr('工具搭配') }}</h4>
          <table v-if="pairs.length">
            <thead>
              <tr>
                <th>{{ tr('工具组合') }}</th>
                <th>{{ tr('登录人数') }}</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="pair in pairs" :key="pair.first + pair.second">
                <td>{{ toolLabel(pair.first) }} <span>+</span> {{ toolLabel(pair.second) }}</td>
                <td>{{ number(pair.users) }}</td>
              </tr>
            </tbody>
          </table>
          <p v-else>{{ tr('还没有同时使用两种工具的账号') }}</p>
          <button
            v-if="details.pairs.length > 6"
            type="button"
            :aria-expanded="showAll"
            @click="showAll = !showAll"
          >
            {{ showAll ? tr('收起') : tr('查看全部') + ' (' + details.pairs.length + ')'
            }}<AppIcon :size="14" name="arrow" />
          </button>
        </section>
      </div>
      <section class="actions">
        <h4>{{ tr('工具箱') }} / {{ tr('导出与发布') }}</h4>
        <div class="action-row head" aria-hidden="true">
          <span>{{ tr('功能') }}</span
          ><span>{{ tr('次数') }}</span
          ><span>{{ tr('登录人数') }}</span
          ><span>{{ tr('游客次数') }}</span>
        </div>
        <details v-for="g in details.groups" :key="g.group">
          <summary class="action-row">
            <b>{{ toolLabel(g.group) }}</b>
            <span
              ><span class="sr-only">{{ tr('次数') }}</span
              >{{ number(g.uses) }}</span
            >
            <span
              ><span class="sr-only">{{ tr('登录人数') }}</span
              >{{ number(g.users) }}</span
            >
            <span
              ><span class="sr-only">{{ tr('游客次数') }}</span
              >{{ number(g.anonymous) }}</span
            >
            <AppIcon :size="15" name="arrow" />
          </summary>
          <div class="child action-row" v-for="a in g.items" :key="a.tool">
            <span>{{ toolLabel(a.tool) }}</span>
            <span
              ><span class="sr-only">{{ tr('次数') }}</span
              >{{ number(a.uses) }}</span
            >
            <span
              ><span class="sr-only">{{ tr('登录人数') }}</span
              >{{ number(a.users) }}</span
            >
            <span
              ><span class="sr-only">{{ tr('游客次数') }}</span
              >{{ number(a.anonymous) }}</span
            >
          </div>
        </details>
      </section>
      <p class="note">{{ tr('工具搭配按期内使用过两种工具的账号计，不代表使用顺序。') }}</p>
      <p>{{ tr('工具箱只计已应用的操作，发布和重传只计编辑器确认成功的任务。') }}</p>
      <p v-if="details.hours && details.hours.from >= first">
        {{
          tr(
            '分时与明细从 {0} 起统计',
            details.hours.from + ' ' + String(details.hours.firstHour).padStart(2, '0') + ':00',
          )
        }}
      </p>
    </div>
    <div class="detail-card retention" v-glass-panel>
      <header class="heading">
        <h3>{{ tr('创作者回访') }}</h3>
        <small>{{ tr('近 30 天') }} · {{ details.retention.from }} — {{ end }}</small>
      </header>
      <dl class="summary">
        <div v-for="(point, index) in details.retention.rows[0].checks" :key="index">
          <dt>{{ checkpoints[index] }}</dt>
          <dd>
            {{ percent(point) }} <small v-if="point.eligible">{{ ratio(point) }}</small>
          </dd>
        </div>
      </dl>
      <table>
        <thead>
          <tr>
            <th>{{ tr('功能') }}</th>
            <th v-for="checkpoint in checkpoints" :key="checkpoint">{{ checkpoint }}</th>
          </tr>
        </thead>
        <tbody>
          <template v-for="(row, i) in details.retention.rows" :key="row.metric">
            <tr v-if="row.metric !== 'all'" :class="{ divide: i === toolKeys.length + 1 }">
              <th scope="row">{{ toolLabel(row.metric) }}</th>
              <td v-for="(point, j) in row.checks" :key="j">
                {{ percent(point) }} <small v-if="point.eligible">{{ ratio(point) }}</small>
              </td>
            </tr>
          </template>
        </tbody>
      </table>
      <p class="note">
        {{ tr('按近 30 天内首次使用当天分组。回访人数 / 已满观察期的登录人数，未满记为 —。') }}
      </p>
      <p>{{ tr('总览统计再次使用任一工具，分项只统计回到同一工具。') }}</p>
    </div>
  </section>
</template>
<style scoped>
.creator-deep {
  display: grid;
  gap: 16px;
  min-width: 0;
}
.detail-card {
  background: var(--color-base-100);
  border-radius: var(--radius-panel);
  padding: 24px;
  min-width: 0;
  overflow-wrap: anywhere;
  box-shadow: var(--surface-shadow);
}
.heading {
  display: flex;
  align-items: baseline;
  flex-wrap: wrap;
  gap: 4px 16px;
  justify-content: space-between;
}
h3 {
  font-size: 1.375rem;
  line-height: 1.35;
  font-weight: 600;
}
h4 {
  font-weight: 600;
  font-size: 1.0625rem;
}
.heading small,
dt,
p,
dd small,
td small {
  color: var(--text-muted);
  font-weight: 400;
  font-size: 0.8125rem;
}
.summary,
.duo {
  display: grid;
  gap: 16px;
}
.summary {
  grid-template-columns: repeat(4, minmax(0, 1fr));
  margin: 16px 0 24px;
}
.retention .summary {
  grid-template-columns: repeat(3, minmax(0, 1fr));
}
.summary dd {
  font-weight: 600;
  font-size: 1.75rem;
  line-height: 1.35;
  letter-spacing: -0.02em;
}
.duo {
  grid-template-columns: minmax(0, 1.25fr) minmax(0, 1fr);
  gap: 32px;
  margin-bottom: 24px;
}
dd small,
td small {
  margin-left: 8px;
  white-space: nowrap;
  letter-spacing: normal;
}
td small {
  display: inline-block;
  min-width: 5.5rem;
  font-size: 0.75rem;
}
table {
  width: 100%;
  border-collapse: collapse;
  text-align: right;
}
.pairs table,
.action-row.head,
.note,
.pairs p {
  margin-top: 8px;
}
.pairs button {
  display: flex;
  align-items: center;
  gap: 4px;
  font-size: 0.8125rem;
  color: var(--color-primary);
  min-height: 32px;
}
.pairs button[aria-expanded='true'] svg {
  transform: rotate(-90deg);
}
th,
td {
  padding: 8px;
  font-weight: 500;
}
table tr > :first-child {
  text-align: left;
}
.divide th,
.divide td {
  border-top: 2px solid var(--field-line);
}
tr {
  border-bottom: 1px solid var(--rule);
}
th,
.head {
  color: var(--text-muted);
  font-size: 0.8125rem;
}
thead,
.head,
.child {
  background: color-mix(in srgb, var(--color-base-content) 3%, transparent);
}
tbody th {
  color: inherit;
  font-size: inherit;
}
.pairs td {
  padding-block: 4px;
}
.pairs td span {
  color: var(--text-muted);
  padding-inline: 4px;
}
.action-row {
  display: grid;
  grid-template-columns: minmax(0, 2fr) repeat(3, minmax(0, 1fr)) 16px;
  gap: 8px;
  text-align: right;
  align-items: center;
  padding: 8px;
}
.action-row > :first-child {
  text-align: left;
}
summary {
  list-style: none;
  min-height: 44px;
}
summary b {
  font-weight: 500;
}
summary::-webkit-details-marker {
  display: none;
}
summary svg {
  color: var(--text-muted);
  transition: transform 0.15s;
}
details {
  border-bottom: 1px solid var(--rule);
}
details[open] summary,
summary:hover {
  color: var(--color-primary);
}
details[open] summary svg {
  transform: rotate(90deg);
}
.child {
  font-size: 0.8125rem;
}
.child > :first-child {
  padding-left: 16px;
}
.note {
  margin-top: 16px;
}
@container usage (width>=920px) {
  .summary > div + div {
    border-inline-start: 1px solid var(--rule);
    padding-inline-start: 24px;
  }
}
@container usage (width<920px) {
  .duo {
    grid-template-columns: minmax(0, 1fr);
    gap: 24px;
  }
  .retention table {
    table-layout: fixed;
  }
  .retention :is(td, dd) small {
    display: block;
    font-size: 0.75rem;
    min-width: 0;
    margin: 0;
    white-space: normal;
  }
}
@container usage (width<660px) {
  .detail-card {
    padding: 16px;
  }
  h3 {
    font-size: 1.125rem;
  }
  .summary {
    grid-template-columns: repeat(2, minmax(0, 1fr));
    margin: 16px 0;
  }
  .summary dd {
    font-size: 1.375rem;
  }
  .retention .summary {
    gap: 8px;
  }
  .action-row {
    grid-template-columns: minmax(0, 1.45fr) minmax(0, 0.68fr) repeat(2, minmax(0, 1fr)) 14px;
    gap: 4px;
    padding: 8px 4px;
    font-size: 0.8125rem;
  }
  .child > :first-child {
    padding-left: 4px;
  }
  th,
  td {
    padding: 8px 4px;
    font-size: 0.8125rem;
  }
  .retention th,
  .head,
  .retention dt {
    font-size: 0.75rem;
  }
  .retention .summary dd {
    font-size: 1.25rem;
  }
  .retention :is(td, dd) small {
    font-size: 0.6875rem;
  }
}
</style>
