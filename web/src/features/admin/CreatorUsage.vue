<script setup lang="ts">
import { computed, ref } from 'vue';
import AppIcon from '../../components/AppIcon.vue';
import { tr } from '../../i18n';
import type { ToolKey } from '../../lib/toolUsage';
import { vGlassPanel } from '../glass/glassPanel';
import type { Usage } from './usage';

const props = defineProps<{ data: Usage }>();
const selected = ref<ToolKey>();
const labels = computed(() => ({
  editor: tr('在线制谱'),
  analysis: tr('谱面分析'),
  timing: tr('自动踩音'),
  'live-timing': tr('实录曲校准'),
  'room-create': tr('创建房间'),
  'room-join': tr('加入协作'),
  export: tr('导出谱面'),
}));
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
  props.data.tools.map((t) => ({
    ...t,
    peak: Math.max(1, ...(t.daily?.map((d) => d.uses) ?? [])),
    share: props.data.summary.uses ? (t.uses / props.data.summary.uses) * 100 : 0,
  })),
);
const guests = computed(
  () => props.data.summary.anonymous ?? rows.value.reduce((n, t) => n + t.anonymous, 0),
);
const number = (n: number | undefined) => (n == null ? '—' : n.toLocaleString());
</script>
<template>
  <section class="creator-tools usage-section" v-glass-panel aria-labelledby="creator-title">
    <h3 id="creator-title">{{ tr('创作工具') }}</h3>
    <dl class="metrics">
      <div>
        <dt>{{ tr('工具使用次数') }}</dt>
        <dd>{{ number(data.summary.uses) }}</dd>
      </div>
      <div>
        <dt>{{ tr('登录人数') }}</dt>
        <dd>{{ number(data.summary.users) }}</dd>
      </div>
      <div>
        <dt>{{ tr('游客次数') }}</dt>
        <dd>{{ number(guests) }}</dd>
      </div>
      <div>
        <dt>{{ tr('重复使用人数') }}</dt>
        <dd>{{ number(data.summary.repeatUsers) }}</dd>
      </div>
    </dl>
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
          ><AppIcon :name="icons[row.tool]" :size="19" />{{ labels[row.tool] }}</span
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
          >{{ row.share.toFixed(1) }}%
          <i aria-hidden="true"><i :style="{ width: row.share + '%' }" /></i>
        </span>
        <span class="spark" aria-hidden="true">
          <i
            v-for="(day, i) in row.daily"
            :key="i"
            :title="data.daily[i]?.day + ' · ' + day.uses"
            :style="{ height: day.uses ? Math.max(7, (day.uses / row.peak) * 100) + '%' : '1px' }"
            :class="{ empty: !day.uses }"
          />
          <span v-if="!row.daily">—</span>
        </span>
        <AppIcon class="arrow" name="arrow" :size="15" />
      </button>
      <div v-if="selected === row.tool && row.daily" class="detail" :id="'detail-' + row.tool">
        <dl>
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
          :aria-label="labels[row.tool] + ' · ' + tr('每日趋势')"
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
      <details>
        <summary>{{ tr('统计口径') }}</summary>
        <p>
          {{
            tr(
              '次数含游客；登录人数按账号去重。在线制谱按文档首次修改计，协作不重复统计重连。仅计浏览器成功上报的操作。',
            )
          }}
        </p>
        <p>
          {{
            tr('重复使用指期内操作至少两次；跨日和多工具分别统计至少两天、至少两种工具的登录账号。')
          }}
        </p>
      </details>
    </div>
  </section>
</template>
<style scoped>
.creator-tools {
  min-width: 0;
}
h3 {
  font-size: clamp(1.18rem, 2.1cqi, 1.5rem);
  font-weight: 720;
}
.metrics {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 14px 0;
  margin: 20px 0;
}
.metrics > div {
  padding-inline: clamp(12px, 3cqi, 40px);
  border-inline-start: 1px solid var(--rule);
}
.metrics > div:first-child {
  padding-left: 0;
  border: none;
}
dt,
.tool-head,
.tool-extras {
  color: var(--subtle);
  font-size: 0.88rem;
}
dd {
  font-weight: 730;
  line-height: 1.3;
}
.metrics dd {
  font-size: clamp(1.7rem, 3.4cqi, 2.4rem);
  margin-top: 4px;
  letter-spacing: -0.025em;
}
.tool-row {
  display: grid;
  grid-template-columns: 1.55fr 0.64fr 0.89fr 0.94fr 1.86fr 1.14fr 16px;
  gap: 1.4cqi;
  align-items: center;
  padding: 12px 8px;
  text-align: center;
}
.tool-item,
.tool-head {
  border-block-start: 1px solid var(--rule);
}
.tool-item:has(.detail) {
  background: color-mix(in srgb, var(--color-primary) 4%, transparent);
}
.tool-head {
  font-weight: 600;
}
.tool-head span:first-child,
.tool-head span:nth-child(5),
.tool-label {
  text-align: start;
}
.tool-main {
  width: 100%;
  background: none;
  min-height: 52px;
  font-size: 0.94rem;
  transition: background-color var(--motion-fast);
}
.tool-main:not(:disabled) {
  cursor: pointer;
}
.tool-main:not(:disabled):hover,
.tool-main:focus-visible {
  background-color: color-mix(in srgb, var(--color-primary) 7%, transparent);
}
.tool-label,
.share,
.spark,
.tool-extras,
.detail dl,
.detail dl div {
  display: flex;
  align-items: center;
  gap: 10px;
}
.tool-label {
  font-weight: 610;
}
.tool-label svg {
  flex: none;
  color: var(--subtle);
}
.share > i,
.share > i > i {
  display: block;
  height: 9px;
  border-radius: 3px;
}
.share > i {
  flex: 1;
  background: var(--rule);
}
.share > i > i,
.spark i {
  background: var(--color-primary);
}
.spark {
  height: 24px;
  gap: clamp(1px, 0.18cqi, 3px);
  justify-content: space-around;
  align-items: end;
}
.spark i {
  flex: 1 1 0;
  max-width: 10px;
  border-radius: 1px;
  opacity: 0.82;
}
.spark i.empty {
  opacity: 0.25;
}
.arrow {
  color: var(--subtle);
  transition: transform var(--motion-fast);
}
.tool-main[aria-expanded='true'] .arrow {
  transform: rotate(90deg);
  color: var(--color-primary);
}
.metric-name {
  position: absolute;
  clip-path: inset(50%);
  width: 1px;
  height: 1px;
  overflow: hidden;
}
.detail {
  padding: 8px 16px 18px;
}
.detail dl,
.tool-extras {
  flex-wrap: wrap;
  gap: 6px 24px;
}
.detail dl {
  margin-bottom: 14px;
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
  border-top: 1px solid var(--rule);
  padding-top: 14px;
  font-size: 0.82rem;
}
.tool-extras b {
  color: var(--color-base-content);
  margin-left: 6px;
}
details {
  margin-inline-start: auto;
}
details[open] {
  flex-basis: 100%;
}
summary {
  cursor: pointer;
}
details p {
  margin-top: 6px;
  line-height: 1.6;
}
@container usage (max-width:790px) {
  .tool-row {
    font-size: 0.84rem;
    padding-inline: 3px;
  }
  .share {
    gap: 5px;
  }
  .tool-label {
    gap: 6px;
  }
}
@container usage (max-width:660px) {
  .metrics {
    grid-template-columns: 1fr 1fr;
  }
  .metrics > div:nth-child(3) {
    border: none;
    padding-inline-start: 0;
  }
  .tool-head {
    display: none;
  }
  .tool-main {
    grid-template-columns: 1fr 1fr 1fr 17px;
    gap: 8px;
    padding-block: 14px;
    text-align: left;
  }
  .tool-label {
    grid-column: 1/3;
    grid-row: 1;
    font-size: 0.94rem;
  }
  .tool-main > span:nth-child(n + 2):nth-child(-n + 4) {
    grid-row: 2;
    display: grid;
    gap: 2px;
  }
  .tool-main > span:nth-child(4) {
    grid-column: 3/5;
  }
  .metric-name {
    position: static;
    clip-path: none;
    width: auto;
    height: auto;
    font-size: 0.72rem;
    color: var(--subtle);
  }
  .share {
    grid-column: 1/-1;
    grid-row: 3;
    font-size: 0.8rem;
    gap: 8px;
  }
  .share > i,
  .share > i > i {
    height: 5px;
  }
  .spark {
    grid-row: 1;
    grid-column: 3;
    height: 20px;
    gap: 1px;
  }
  .arrow {
    grid-column: 4;
    grid-row: 1;
  }
  .detail {
    padding-inline: 6px;
  }
  .detail dl {
    gap: 4px 12px;
  }
  dt,
  .tool-extras {
    font-size: 0.79rem;
  }
  details {
    margin-inline-start: 0;
  }
}
</style>
