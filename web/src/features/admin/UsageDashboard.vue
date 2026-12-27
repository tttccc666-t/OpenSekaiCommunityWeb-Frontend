<script setup lang="ts">
import { computed, nextTick, ref, shallowRef, onMounted, onBeforeUnmount } from 'vue';
import { tr } from '../../i18n';
import AppIcon from '../../components/AppIcon.vue';
import UiButton from '../../components/UiButton.vue';
import { vGlassPanel } from '../glass/glassPanel';
import { readJson, RequestError } from '../../lib/http';
import { parseUsage } from './usage';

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
const tools = computed(() => ({
  editor: tr('在线制谱'),
  analysis: tr('谱面分析'),
  timing: tr('自动踩音'),
  'live-timing': tr('实录曲校准'),
  'room-create': tr('创建房间'),
  'room-join': tr('加入协作'),
  export: tr('导出谱面'),
}));
const max = computed(() => Math.max(1, ...(data.value?.daily.map((d) => d.plays) ?? [])));
const pct = (n: number) =>
  data.value?.summary.plays ? ((n * 100) / data.value.summary.plays).toFixed(1) + '%' : '—';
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
  <section class="usage" v-glass-panel :aria-busy="pending" aria-labelledby="usage-title">
    <div class="usage-head">
      <div>
        <h2 id="usage-title">{{ tr('使用统计') }}</h2>
        <p>{{ tr('北京时间 · 仅统计已提交的成绩') }}</p>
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
      <div class="usage-section">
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
        <p>
          {{
            tr(
              '按提交日期统计，重复提交只计一次。不含访问、下载和未提交的游玩；含练习与未通关成绩，FC 包含 AP。',
            )
          }}
        </p>
      </div>
      <div class="usage-section">
        <h3>{{ tr('每日提交') }}</h3>
        <div ref="trend" class="trend" tabindex="0" role="region" :aria-label="tr('每日提交')">
          <ul>
            <li v-for="d in data.daily" :key="d.day">
              <div class="column">
                <div :style="{ height: (d.plays * 100) / max + '%' }">
                  <b>{{ d.plays }}</b>
                </div>
              </div>
              <time :datetime="d.day">{{ d.day.slice(5) }}</time>
              <small>{{ tr('{0} 人', d.players) }}</small>
            </li>
          </ul>
        </div>
      </div>
      <div class="usage-section usage-columns">
        <div>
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
        <div>
          <h3>{{ tr('创作工具') }}</h3>
          <table>
            <thead>
              <tr>
                <th>{{ tr('功能') }}</th>
                <th>{{ tr('次数') }}</th>
                <th>{{ tr('游客次数') }}</th>
                <th>{{ tr('登录人数') }}</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="t in data.tools" :key="t.tool">
                <td>{{ tools[t.tool] }}</td>
                <td>{{ t.uses }}</td>
                <td>{{ t.anonymous }}</td>
                <td>{{ t.users }}</td>
              </tr>
            </tbody>
          </table>
          <p>
            {{
              tr(
                '次数含游客；登录人数按账号去重。在线制谱按文档首次修改计，协作不重复统计重连。仅计浏览器成功上报的操作。',
              )
            }}
          </p>
        </div>
      </div>
    </template>
  </section>
</template>
<style scoped>
.usage {
  --rule: color-mix(in srgb, var(--color-base-content) 15%, transparent);
  --subtle: color-mix(in srgb, var(--color-base-content) 74%, transparent);
  background: var(--color-base-100);
  border: 1px solid var(--rule);
  border-radius: 1rem;
  padding: clamp(1rem, 2.4vw, 1.75rem);
  font-variant-numeric: tabular-nums;
  min-width: 0;
  container: usage / inline-size;
}
.usage-head,
.usage-controls,
.ranges {
  display: flex;
  align-items: center;
  gap: 0.8rem;
  flex-wrap: wrap;
}
.usage-head {
  justify-content: space-between;
}
.usage h2 {
  font-size: 1.45rem;
  font-weight: 750;
}
.usage p {
  font-size: 0.84rem;
  line-height: 1.65;
  margin-top: 0.45rem;
  color: var(--subtle);
}
.usage p[role='alert'] {
  color: var(--color-error);
}
.ranges {
  gap: 0;
  border-radius: 0.65rem;
  box-shadow: inset 0 0 0 1px var(--rule);
}
.ranges button {
  min-height: 2.55rem;
  cursor: pointer;
  padding: 0.36rem 0.85rem;
  font-size: 0.88rem;
  border-radius: 0.6rem;
}
.ranges button[aria-pressed='true'] {
  background: var(--color-primary);
  color: var(--color-primary-content);
  font-weight: 650;
}
.usage-section {
  border-top: 1px solid var(--rule);
  padding-top: 1rem;
  margin-top: 1.1rem;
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
  background: linear-gradient(
    to bottom,
    color-mix(in srgb, var(--color-primary), white 12%),
    var(--color-primary)
  );
  position: relative;
  width: 55%;
  max-width: 4.5rem;
  border-radius: 0.22rem 0.22rem 0 0;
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
.usage-columns {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 2rem;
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
  .usage-columns {
    grid-template-columns: minmax(0, 1fr);
    gap: 1.5rem;
  }
}
@container usage (max-width:510px) {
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
  .usage-controls {
    gap: 0.45rem;
  }
  .usage table,
  .usage th {
    font-size: 0.8rem;
  }
}
</style>
