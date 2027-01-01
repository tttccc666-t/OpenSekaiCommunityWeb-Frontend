<script setup lang="ts">
import { computed, nextTick, ref, shallowRef, onMounted, onBeforeUnmount } from 'vue';
import { tr } from '../../i18n';
import AppIcon from '../../components/AppIcon.vue';
import UiButton from '../../components/UiButton.vue';
import { vGlassPanel } from '../glass/glassPanel';
import { readJson, RequestError } from '../../lib/http';
import CreatorDetails from './CreatorDetails.vue';
import CreatorUsage from './CreatorUsage.vue';
import { parseUsage } from './usage';
import { zoneLabels } from '../catalog/types';

const days = ref(7);
const trend = ref<HTMLElement>();
const data = shallowRef<ReturnType<typeof parseUsage>>();
const pending = ref(false);
const error = ref('');
const ranges = computed(() => [
  { n: 1, label: tr('今天') },
  { n: 7, label: tr('近 7 天') },
  { n: 30, label: tr('近 30 天') },
]);
const series = ref<'plays' | 'uses'>('plays');
const seriesLabel = computed(() =>
  series.value === 'plays' ? tr('每日提交') : tr('工具使用次数'),
);
const max = computed(() => Math.max(1, ...(data.value?.daily.map((d) => d[series.value]) ?? [])));
const pct = (n: number, total = data.value?.summary.plays) =>
  total ? ((n * 100) / total).toFixed(1) + '%' : '—';
let task: AbortController | undefined;
async function load(range: number) {
  task?.abort();
  const req = new AbortController();
  task = req;
  pending.value = true;
  if (range !== days.value) data.value = undefined;
  days.value = range;
  error.value = '';
  try {
    const value = await readJson('/web-api/social.php?view=usage&days=' + range, req.signal);
    if (req.signal.aborted) return;
    const firstView = !data.value;
    data.value = parseUsage(value, range);
    await nextTick();
    if (firstView && !req.signal.aborted && trend.value)
      trend.value.scrollLeft = trend.value.scrollWidth;
  } catch (e) {
    if (req.signal.aborted) return;
    data.value = undefined;
    error.value = e instanceof RequestError ? e.message : tr('无法读取统计，请重试。');
  } finally {
    if (!req.signal.aborted) pending.value = false;
  }
}
onMounted(() => void load(days.value));
onBeforeUnmount(() => task?.abort());
</script>
<template>
  <section class="usage" :aria-busy="pending" aria-labelledby="usage-title">
    <div class="usage-head period-head">
      <div>
        <h2 id="usage-title">{{ tr('使用统计') }}</h2>
        <p>
          {{ tr('北京时间') }} · {{ data?.daily[0]?.day
          }}<template v-if="data && days > 1"> — {{ data.daily.at(-1)?.day }}</template>
        </p>
      </div>
      <div class="usage-controls">
        <div class="ranges">
          <button
            v-for="r in ranges"
            :key="r.n"
            type="button"
            :aria-pressed="days === r.n"
            @click="load(r.n)"
          >
            {{ r.label }}
          </button>
        </div>
        <UiButton
          type="button"
          class="btn btn-outline btn-sm"
          :disabled="pending"
          @click="load(days)"
          ><AppIcon name="refresh" :size="16" />{{ tr('刷新') }}</UiButton
        >
      </div>
    </div>
    <p v-if="error" role="alert">{{ error }}</p>
    <p v-if="pending && !data" role="status">{{ tr('正在加载…') }}</p>
    <template v-if="data">
      <CreatorUsage :data="data" />
      <CreatorDetails
        v-if="data.creator"
        :details="data.creator"
        :first="data.daily[0].day"
        :end="data.daily[data.daily.length - 1].day"
      />
      <div v-glass-panel class="usage-section">
        <h3>{{ tr('Sonolus 成绩') }}</h3>
        <dl class="metrics">
          <div>
            <dt>{{ tr('提交玩家') }}</dt>
            <dd>{{ data.summary.players }}</dd>
          </div>
          <div>
            <dt>{{ tr('有效成绩') }}</dt>
            <dd>{{ data.summary.plays }}</dd>
          </div>
          <div>
            <dt>{{ tr('FC 率') }}</dt>
            <dd>{{ pct(data.summary.fc) }}</dd>
          </div>
          <div>
            <dt>{{ tr('AP 率') }}</dt>
            <dd>{{ pct(data.summary.ap) }}</dd>
          </div>
        </dl>
        <dl class="submetrics">
          <div>
            <dt>{{ tr('通关率') }}</dt>
            <dd>{{ pct(data.summary.clears) }}</dd>
          </div>
          <div>
            <dt>{{ tr('涉及谱面') }}</dt>
            <dd>{{ data.summary.charts }}</dd>
          </div>
          <div>
            <dt>{{ tr('上架区原速通关') }}</dt>
            <dd>{{ data.summary.standardClears }}</dd>
          </div>
          <div>
            <dt>{{ tr('有效绑定') }}</dt>
            <dd>
              {{ data.summary.linked
              }}<small> · {{ tr('期内绑定') }} {{ data.summary.linkedInRange }}</small>
            </dd>
          </div>
        </dl>
        <p>
          {{
            tr(
              '按提交日期统计，重复提交只计一次。不含访问、下载和未提交的游玩；含练习与未通关成绩，FC 包含 AP。',
            )
          }}
        </p>
      </div>
      <div v-glass-panel class="usage-section">
        <div class="usage-head">
          <h3>{{ seriesLabel }}</h3>
          <div class="ranges">
            <button type="button" :aria-pressed="series === 'plays'" @click="series = 'plays'">
              Sonolus
            </button>
            <button type="button" :aria-pressed="series === 'uses'" @click="series = 'uses'">
              {{ tr('创作工具') }}
            </button>
          </div>
        </div>
        <div
          ref="trend"
          class="trend"
          :class="{ 'tool-trend': series === 'uses' }"
          tabindex="0"
          role="region"
          :aria-label="seriesLabel"
        >
          <ul>
            <li v-for="d in data.daily" :key="d.day">
              <div class="column">
                <div :style="{ height: (d[series] * 100) / max + '%' }">
                  <b>{{ d[series] }}</b>
                </div>
              </div>
              <time :datetime="d.day">{{ d.day.slice(5) }}</time>
              <small>{{ tr('{0} 人', series === 'plays' ? d.players : d.users) }}</small>
            </li>
          </ul>
        </div>
      </div>
      <div v-glass-panel class="usage-section">
        <h3>{{ tr('Sonolus 分区') }}</h3>
        <div class="areas">
          <section v-for="area in data.zones" :key="area.zone" :class="area.zone">
            <h4>
              {{ zoneLabels[area.zone] }}
              <span
                >{{ tr('可游玩') }} <b>{{ area.ready }}</b></span
              >
            </h4>
            <dl class="area-numbers">
              <div>
                <dt>{{ tr('提交') }}</dt>
                <dd>{{ area.plays }}</dd>
              </div>
              <div>
                <dt>{{ tr('玩家') }}</dt>
                <dd>{{ area.players }}</dd>
              </div>
              <div>
                <dt>{{ tr('通关率') }}</dt>
                <dd>{{ pct(area.clears, area.plays) }}</dd>
              </div>
            </dl>
            <dl class="pipeline">
              <div>
                <dt>{{ tr('待同步') }}</dt>
                <dd>{{ area.pending }}</dd>
              </div>
              <div :class="{ failed: area.failed > 0 }">
                <dt>{{ tr('失败') }}</dt>
                <dd>{{ area.failed }}</dd>
              </div>
              <div>
                <dt>{{ tr('已关闭') }}</dt>
                <dd>{{ area.off }}</dd>
              </div>
            </dl>
          </section>
        </div>
        <p>{{ tr('同步状态为当前快照，成绩按提交时的分区统计。不含私有试玩。') }}</p>
      </div>
      <div v-glass-panel class="usage-section">
        <h3>{{ tr('社区动态') }}</h3>
        <dl class="submetrics">
          <div>
            <dt>{{ tr('新增用户') }}</dt>
            <dd>{{ data.community.signups }}</dd>
          </div>
          <div>
            <dt>{{ tr('公开投稿') }}</dt>
            <dd>{{ data.community.uploads }}</dd>
          </div>
          <div>
            <dt>{{ tr('投稿人数') }}</dt>
            <dd>{{ data.community.creators }}</dd>
          </div>
          <div>
            <dt>{{ tr('公开评论') }}</dt>
            <dd>{{ data.community.comments }}</dd>
          </div>
        </dl>
      </div>
      <div v-glass-panel class="usage-section popular-tools">
        <h3>{{ tr('热门谱面') }}</h3>
        <table>
          <thead>
            <tr>
              <th>{{ tr('谱面') }}</th>
              <th>{{ tr('提交') }}</th>
              <th>{{ tr('玩家') }}</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="p in data.popular" :key="p.chartId">
              <td>
                <RouterLink :to="'/chart?id=' + p.chartId">{{
                  p.title || '#' + p.chartId
                }}</RouterLink>
              </td>
              <td>{{ p.plays }}</td>
              <td>{{ p.players }}</td>
            </tr>
            <tr v-if="!data.popular.length">
              <td colspan="3">{{ tr('暂无公开谱面的提交记录') }}</td>
            </tr>
          </tbody>
        </table>
      </div>
    </template>
  </section>
</template>
<style scoped>
.usage {
  --rule: var(--surface-border);
  --subtle: var(--text-muted);
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 16px;
  font-variant-numeric: tabular-nums;
  min-width: 0;
  container: usage / inline-size;
}
.usage > * {
  grid-column: 1/-1;
}
.usage-head,
.usage-controls,
.ranges {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}
.usage-head {
  justify-content: space-between;
}
.usage h2 {
  font-size: clamp(1.4rem, 2.45cqi, 1.8rem);
  font-weight: 750;
}
.usage p {
  font-size: 0.84rem;
  line-height: 1.65;
  margin-top: 4px;
  color: var(--subtle);
}
.usage p[role='alert'] {
  color: var(--color-error);
}
.ranges {
  gap: 0;
  border-radius: 10px;
  background: var(--surface-raised);
  padding: 3px;
}
.ranges button {
  min-height: 34px;
  cursor: pointer;
  padding: 4px 16px;
  font-size: 0.88rem;
  border-radius: 8px;
}
.ranges button[aria-pressed='true'] {
  background: var(--color-primary);
  color: var(--color-primary-content);
  font-weight: 650;
}
.usage-section {
  background: var(--color-base-100);
  box-shadow: var(--surface-shadow);
  border-radius: var(--radius-panel);
  padding: 24px;
  min-width: 0;
  overflow-wrap: anywhere;
}
.usage h3 {
  font-size: 1.1rem;
  font-weight: 700;
  margin-bottom: 0.45rem;
}
.metrics {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  margin: 1rem 0;
}
.metrics > div {
  padding-inline: 10%;
  border-left: 1px solid var(--rule);
}
.metrics > div:first-child {
  border: 0;
  padding-left: 0;
}
.metrics dt,
.usage th {
  color: var(--subtle);
  font-size: 0.84rem;
}
.metrics dd {
  font-size: clamp(1.35rem, 3.2cqi, 2.15rem);
  line-height: 1.45;
  font-weight: 740;
}
.submetrics,
.areas,
.area-numbers,
.pipeline {
  display: grid;
  gap: 0.8rem;
  grid-template-columns: repeat(3, minmax(0, 1fr));
}
.submetrics {
  grid-template-columns: repeat(4, minmax(0, 1fr));
  padding: 0.8rem 1rem;
  background: color-mix(in srgb, var(--color-base-content) 4%, transparent);
  border-radius: 0.8rem;
  margin-block: 0.7rem;
}
.submetrics dt,
.submetrics small,
.area-numbers dt,
.areas h4 span,
.pipeline {
  font-size: 0.82rem;
  color: var(--subtle);
  font-weight: 450;
}
.submetrics dd,
.area-numbers dd,
.areas h4 b {
  font-size: 1.16rem;
  font-weight: 700;
}
.areas section {
  padding: 16px;
  border-radius: 12px;
  background: color-mix(in srgb, var(--color-base-content) 4%, transparent);
  overflow-wrap: anywhere;
}
.areas h4 {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.5rem;
  font-weight: 700;
}
.areas h4 span {
  margin-left: auto;
}
.areas h4 b,
.pipeline dd {
  color: var(--color-base-content);
}
.area-numbers {
  margin-block: 0.75rem;
}
.pipeline {
  border-top: 1px solid var(--rule);
  padding-top: 0.65rem;
}
.pipeline > div {
  display: flex;
  align-items: baseline;
  gap: 0.35em;
  flex-wrap: wrap;
}
.pipeline .failed dd {
  color: var(--color-error);
  font-weight: 700;
}
.trend {
  overflow-x: auto;
  padding: 0.3rem 0;
  overscroll-behavior-inline: contain;
}
.trend ul {
  display: flex;
  list-style: none;
  margin: 0;
  padding: 0;
  min-width: min-content;
  justify-content: space-around;
  position: relative;
}
.trend ul:before {
  content: '';
  position: absolute;
  inset: 2.25rem 0 auto;
  height: 8rem;
  background: repeating-linear-gradient(to bottom, var(--rule) 0 1px, transparent 1px 2rem);
  border-bottom: 1px solid var(--rule);
}
.trend li {
  flex: 1;
  min-width: clamp(2.25rem, 13cqi, 3.6rem);
  overflow-wrap: anywhere;
  text-align: center;
  font-size: clamp(0.69rem, 4cqi, 0.78rem);
  position: relative;
}
.column {
  display: flex;
  height: 8rem;
  margin: 2.25rem 0 0.45rem;
  align-items: flex-end;
  justify-content: center;
}
.column > div {
  background: var(--color-primary);
  position: relative;
  width: 40%;
  max-width: 24px;
  border-radius: 4px 4px 0 0;
}
.column b {
  position: absolute;
  bottom: calc(100% + 0.3rem);
  left: 50%;
  transform: translateX(-50%);
  white-space: nowrap;
}
.trend small {
  display: block;
  color: var(--subtle);
  font-size: 0.73rem;
}
@container usage (min-width:1000px) {
  .usage > .usage-section:has(.metrics):not(.creator-tools),
  .usage > .usage-section:has(.trend) {
    grid-column: span 1;
  }
  .usage-section:not(.creator-tools) .metrics dd {
    font-size: 1.55rem;
  }
  .usage-section:not(.creator-tools) .metrics > div {
    padding-inline: 8%;
  }
  .usage-section:not(.creator-tools) .metrics > div:first-child {
    padding-inline-start: 0;
  }
  .usage-section:has(.trend) li {
    min-width: 3rem;
  }
}
.usage table {
  width: 100%;
  font-size: 0.88rem;
  border-collapse: collapse;
}
.usage th,
.usage td {
  text-align: right;
  padding: 0.65rem 0.32rem;
  overflow-wrap: anywhere;
}
.usage th:first-child,
.usage td:first-child {
  text-align: left;
  padding-left: 0;
}
.usage td:not(:first-child) {
  white-space: nowrap;
}
.usage tr:not(:last-child),
.usage thead {
  border-bottom: 1px solid var(--rule);
}
.usage tbody a:hover {
  text-decoration: underline;
  color: var(--color-primary);
}
@container usage (max-width:760px) {
  .areas {
    grid-template-columns: minmax(0, 1fr);
  }
}
@container usage (max-width:510px) {
  .submetrics {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
  .metrics {
    grid-template-columns: 1fr 1fr;
    row-gap: 0.9rem;
  }
  .metrics > div:nth-child(3) {
    border: none;
    padding-left: 0;
  }
  .ranges button {
    padding-inline: 0.55rem;
  }
  .period-head > div:first-child {
    display: flex;
    align-items: baseline;
    flex-wrap: wrap;
    gap: 4px 8px;
    justify-content: space-between;
    width: 100%;
  }
  .period-head > div:first-child p {
    font-size: 0.75rem;
    margin: 0;
  }
  .period-head h2 {
    font-size: 1.25rem;
  }
  .period-head .usage-controls {
    width: 100%;
    gap: 8px;
  }
  .usage-controls .ranges {
    flex: auto;
  }
  .usage-controls .ranges button {
    flex: 1;
    padding-inline: 6px;
    min-height: 38px;
  }
  .usage-section {
    padding: 16px;
  }
  .usage table,
  .usage th {
    font-size: 0.8rem;
  }
}
</style>
