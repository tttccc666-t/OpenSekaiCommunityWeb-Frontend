<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, shallowRef } from 'vue';
import { tr, locale } from '../../i18n';
import AppIcon from '../../components/AppIcon.vue';
import UiButton from '../../components/UiButton.vue';
import { useAccount } from '../account/useAccount';
import { changeLink, linkError } from './contract';
import { gradeText, readScores, type ScoreBook, type Score } from './scores';
import { replayPath } from './replay/contract';

const emit = defineEmits<{ rating: [value: number | null] }>();
const account = useAccount();
const book = shallowRef<ScoreBook>();
const pending = ref(false);
const alert = ref('');
const mode = ref<'b30' | 'b50' | 'recent'>('b30');
const offset = ref(1);
const owner = new AbortController();
const pages = computed(() =>
  !book.value
    ? 1
    : mode.value === 'recent'
      ? book.value.pages
      : Math.max(1, Math.ceil(Math.min(mode.value === 'b30' ? 30 : 50, book.value.count) / 10)),
);
const page = computed(() => (mode.value === 'recent' ? (book.value?.page ?? 1) : offset.value));
const items = computed(() => {
  const s = book.value;
  if (!s) return [];
  return mode.value === 'recent'
    ? s.recent
    : s.best.slice((offset.value - 1) * 10, offset.value * 10);
});
const date = computed(
  () => new Intl.DateTimeFormat(locale.value, { dateStyle: 'medium', timeStyle: 'short' }),
);
const display = (n: number | null) => (n == null ? '—' : n.toFixed(2));
const tabs = computed(
  () =>
    [
      { key: 'b30', label: 'B30' },
      { key: 'b50', label: 'B50' },
      { key: 'recent', label: tr('最近提交') },
    ] as const,
);
async function run(task: () => Promise<void>) {
  if (pending.value) return;
  pending.value = true;
  alert.value = '';
  try {
    await task();
  } catch (err) {
    if (owner.signal.aborted) return;
    alert.value = linkError(err);
    book.value = undefined;
    emit('rating', null);
  } finally {
    pending.value = false;
  }
}
function refresh(target = 1) {
  const id = account.session.value?.user?.id;
  if (!id) return;
  return run(async () => {
    const data = await readScores(id, target, owner.signal);
    if (owner.signal.aborted || account.session.value?.user?.id !== id) return;
    book.value = data;
    offset.value = 1;
    emit('rating', data.rating);
  });
}
function visibility() {
  const csrf = account.session.value?.csrf;
  const previous = book.value;
  if (!csrf || !previous) return;
  void run(async () => {
    const visible = !previous.visible;
    const response = await changeLink('visibility', csrf, { visible }, owner.signal);
    if (response.visible !== visible) throw Error();
    if (!owner.signal.aborted) book.value = { ...previous, visible };
  });
}
function remove(score: Score, action: 'withdraw' | 'clear-replay' | 'unshare') {
  const csrf = account.session.value?.csrf;
  const previous = book.value;
  if (!csrf || !previous || pending.value) return;
  const prompt =
    action === 'withdraw'
      ? tr('撤回本局上榜授权？其他已授权成绩仍可参与排名。')
      : action === 'unshare'
        ? tr('关闭分享后，原链接和评论中的回放入口都会失效。')
        : tr('永久删除本局回放和触摸轨迹？成绩、Rating 和榜单授权不会改变。');
  if (!window.confirm(prompt)) return;
  void run(async () => {
    const result = await changeLink(action, csrf, { id: score.id }, owner.signal);
    if (result.id !== score.id) throw Error();
    if (owner.signal.aborted || account.session.value?.user?.id !== previous.viewerId) return;
    const update = (row: Score) =>
      row.id !== score.id
        ? row
        : {
            ...row,
            ...(action === 'withdraw'
              ? { ranked: false }
              : { shareKey: null, hasReplay: action !== 'clear-replay' }),
          };
    book.value = {
      ...previous,
      recent: previous.recent.map(update),
      best: previous.best.map(update),
    };
  });
}
function move(n: number) {
  if (mode.value === 'recent') void refresh(n);
  else offset.value = n;
}
onMounted(() => void refresh());
onBeforeUnmount(() => owner.abort());
</script>

<template>
  <section class="score-book" aria-labelledby="scores-title" :aria-busy="pending">
    <div class="score-head">
      <h3 id="scores-title">{{ tr('我的成绩') }}</h3>
      <UiButton type="button" class="btn btn-outline btn-sm" :disabled="pending" @click="refresh()"
        ><AppIcon name="refresh" :size="17" />{{ tr('刷新') }}</UiButton
      >
    </div>
    <p v-if="alert" role="alert" class="text-error">{{ alert }}</p>
    <p v-if="!book && pending" role="status">{{ tr('正在加载…') }}</p>
    <template v-if="book">
      <details class="rules score-guide" :open="!book.total">
        <summary>{{ tr('如何提交成绩？') }}<AppIcon name="arrow" :size="17" /></summary>
        <ol>
          <li>
            {{
              tr('在 Sonolus 中登录社区服务器，从服务器重新打开谱面游玩。旧收藏可能没有提交入口。')
            }}
          </li>
          <li>
            {{
              tr(
                '结算时点右侧胶片图标，或上滑到「回放」。点「＋ 创建」，在回放信息页点「下一步」。',
              )
            }}
          </li>
          <li>
            {{
              tr(
                '如有询问，确认提交到社区服务器。在「提交到 OpenSekai」页点「提交」并确认，回到这里刷新。',
              )
            }}
          </li>
          <li>
            {{
              tr(
                '默认私存最近 50 局回放，包含触摸轨迹，可在提交时取消保存。上榜需另行勾选，不会公开回放。',
              )
            }}
          </li>
        </ol>
      </details>
      <dl class="score-metrics">
        <div>
          <dt>Rating</dt>
          <dd>{{ display(book.rating) }}</dd>
        </div>
        <div>
          <dt>B30</dt>
          <dd>{{ display(book.b30) }}</dd>
        </div>
        <div>
          <dt>B50</dt>
          <dd>{{ display(book.b50) }}</dd>
        </div>
        <div>
          <dt>{{ tr('计入谱面') }}</dt>
          <dd>{{ book.count }}</dd>
        </div>
      </dl>
      <div class="score-options">
        <button
          type="button"
          role="switch"
          class="score-privacy"
          :aria-checked="book.visible"
          :disabled="pending"
          @click="visibility"
        >
          <span class="switch-track" aria-hidden="true"></span
          >{{ tr('在谱师主页和评论中展示 Rating') }}
        </button>
        <details class="rules">
          <summary>{{ tr('计分规则') }}<AppIcon name="arrow" :size="17" /></summary>
          <div>
            <p>
              {{
                tr(
                  '明细仅自己可见。Rating 等于 B30，每张谱面只取当前版本最高分，未满 30 或 50 张时按已有张数取平均。',
                )
              }}
            </p>
            <p>
              {{
                tr(
                  '达成率 = (Perfect + 0.7 × Great + 0.3 × Good) ÷ 总判定数。单曲分 = (定数 + 2) × 达成率的四次方，31+ 按 31.5 计。',
                )
              }}
            </p>
            <p>
              {{
                tr(
                  'Rating、B30/B50 和排行榜仅限上架区当前版本的原速通关成绩。未上架和抽象区只记个人成绩。',
                )
              }}
            </p>
          </div>
        </details>
      </div>
      <div class="score-tabs" role="group" :aria-label="tr('我的成绩')">
        <button
          v-for="tab in tabs"
          :key="tab.key"
          type="button"
          :aria-pressed="mode === tab.key"
          @click="
            mode = tab.key;
            offset = 1;
          "
        >
          {{ tab.label }}
        </button>
      </div>
      <div :key="mode + ':' + page" class="score-list">
        <div v-if="!items.length" class="score-empty">
          <b>{{ book.total ? tr('还没有计入 Rating 的谱面') : tr('还没有提交过成绩') }}</b>
        </div>
        <details v-for="(score, i) in items" :key="score.id" class="score-row">
          <summary>
            <span class="score-rank">{{ String((page - 1) * 10 + i + 1).padStart(2, '0') }}</span>
            <span class="score-title"
              ><strong>{{ score.title || '#' + score.chartId }}</strong>
              <small
                >{{
                  score.available
                    ? score.difficulty.toUpperCase() + ' ' + score.level
                    : tr('旧版本或已撤回')
                }}<template v-if="score.zone === 'beginner'"> · {{ tr('未上架') }}</template>
                <template v-else-if="score.zone === 'abstract'"> · {{ tr('抽象区') }}</template>
                <template v-if="!score.standard"> · {{ tr('练习') }}</template>
                <strong v-if="score.available && score.hasReplay" class="replay-badge">
                  · {{ tr('可复盘') }}</strong
                >
              </small>
            </span>
            <b :class="['grade', score.grade]">{{ gradeText[score.grade] }}</b>
            <span class="score-percent"
              >{{
                score.perfect < score.total && score.achievement >= 99.995
                  ? '>99.99'
                  : score.achievement.toFixed(2)
              }}%</span
            >
            <strong class="score-points">{{ display(score.points) }}</strong>
            <AppIcon name="arrow" :size="15" />
          </summary>
          <div class="breakdown">
            <div>
              <RouterLink v-if="score.available" :to="'/chart?id=' + score.chartId"
                >{{ score.title }} #{{ score.chartId }}</RouterLink
              >
              <span>{{ date.format(score.submittedAt * 1000) }}</span>
            </div>
            <div>
              <b>Perfect {{ score.perfect }}</b
              ><b>Great {{ score.great }}</b
              ><b>Good {{ score.good }}</b
              ><b>Miss {{ score.miss }}</b>
            </div>
            <div>
              <span>Combo {{ score.combo }} / {{ score.total }}</span>
              <span>Arcade {{ score.arcadeScore.toLocaleString(locale) }}</span
              ><span>Accuracy {{ score.accuracyScore.toLocaleString(locale) }}</span>
            </div>
            <div v-if="score.hasReplay || score.ranked" class="play-options">
              <RouterLink
                v-if="score.available && score.hasReplay"
                class="replay-cta"
                :to="replayPath('own-' + score.id)"
                ><AppIcon name="play" :size="16" />{{ tr('回放与复盘') }}</RouterLink
              >
              <span v-if="score.hasReplay && !score.available">{{ tr('该版本暂不可回放') }}</span>
              <UiButton
                v-if="score.shareKey"
                class="btn btn-sm btn-outline"
                type="button"
                :disabled="pending"
                @click="remove(score, 'unshare')"
                >{{ tr('关闭分享') }}</UiButton
              >
              <UiButton
                v-if="score.ranked"
                class="btn btn-sm btn-outline"
                type="button"
                :disabled="pending"
                @click="remove(score, 'withdraw')"
                >{{ tr('撤回上榜') }}</UiButton
              >
              <UiButton
                v-if="score.hasReplay"
                class="btn btn-sm btn-ghost"
                type="button"
                :disabled="pending"
                @click="remove(score, 'clear-replay')"
                >{{ tr('删除回放') }}</UiButton
              >
            </div>
          </div>
        </details>
      </div>
      <div v-if="pages > 1" class="score-pages">
        <UiButton
          class="btn btn-sm btn-outline"
          type="button"
          :disabled="page <= 1 || pending"
          @click="move(page - 1)"
          >{{ tr('上一页') }}</UiButton
        >
        <span aria-live="polite">{{ page }} / {{ pages }}</span>
        <UiButton
          class="btn btn-sm btn-outline"
          type="button"
          :disabled="page >= pages || pending"
          @click="move(page + 1)"
          >{{ tr('下一页') }}</UiButton
        >
      </div>
    </template>
  </section>
</template>
<style scoped>
.score-book {
  --score-line: color-mix(in srgb, var(--color-base-content) 16%, transparent);
  border-top: 1px solid var(--score-line);
  padding-top: 1.3rem;
  font-variant-numeric: tabular-nums;
  min-width: 0;
  container: score / inline-size;
}
.score-head,
.score-options,
.score-pages,
.score-tabs,
.score-privacy,
.rules summary,
.breakdown > div {
  display: flex;
  align-items: center;
  gap: 0.65rem;
}
.score-head,
.score-options {
  justify-content: space-between;
  flex-wrap: wrap;
}
.score-head h3 {
  font-size: 1.35rem;
  font-weight: 760;
}
.score-metrics {
  display: grid;
  grid-template-columns: 1.35fr 1fr 1fr 1fr;
  gap: 1rem;
  align-items: center;
  margin: 1.1rem 0 0.65rem;
}
.score-metrics div:first-child {
  position: relative;
}
.score-metrics div:first-child:after {
  content: '';
  position: absolute;
  right: 10%;
  inset-block: 18%;
  width: 1px;
  background: var(--score-line);
}
.score-metrics dt,
.score-title small,
.score-percent,
.breakdown,
.rules {
  font-size: 0.88rem;
  color: color-mix(in srgb, currentColor 76%, transparent);
}
.score-metrics dt {
  font-weight: 640;
}
.score-metrics dd {
  font-size: clamp(1.22rem, 3.6cqi, 1.85rem);
  font-weight: 770;
  line-height: 1.25;
}
.score-metrics div:first-child dd {
  font-size: clamp(1.65rem, 5.2cqi, 2.65rem);
  color: var(--color-primary);
}
.score-privacy,
.score-tabs button,
.rules summary {
  font-weight: 620;
  min-height: 44px;
  cursor: pointer;
  line-height: 1.45;
}
.score-privacy {
  font-size: 0.92rem;
  text-align: left;
}
.switch-track {
  display: block;
  flex: none;
  width: 2.55rem;
  padding: 0.18rem;
  border-radius: 2rem;
  background: color-mix(in srgb, var(--color-base-content) 34%, transparent);
}
.switch-track:after {
  content: '';
  display: block;
  width: 1.08rem;
  height: 1.08rem;
  border-radius: 50%;
  background: white;
  box-shadow: 0 1px 4px #0003;
  transition: transform 0.18s ease;
}
.score-privacy[aria-checked='true'] .switch-track {
  background: var(--color-primary);
}
.score-privacy[aria-checked='true'] .switch-track:after {
  transform: translateX(1.11rem);
}
.score-row summary::-webkit-details-marker,
.rules summary::-webkit-details-marker {
  display: none;
}
.rules[open] {
  flex-basis: 100%;
}
.rules[open] summary :deep(svg),
.score-row[open] summary :deep(svg) {
  transform: rotate(90deg);
}
.rules p {
  line-height: 1.7;
  padding: 0.14rem 0;
}
.score-guide summary {
  color: var(--color-primary);
  width: fit-content;
}
.score-guide ol {
  list-style: decimal;
  padding-inline-start: 1.55rem;
  line-height: 1.65;
}
.score-guide li + li {
  margin-top: 0.4rem;
}
.score-guide li::marker {
  color: var(--color-primary);
  font-weight: 700;
}
.score-tabs {
  gap: 1.6rem;
  border-block: 1px solid var(--score-line);
  margin-top: 0.8rem;
}
.score-tabs button {
  padding: 0.75rem 0.22rem;
  border-bottom: 3px solid transparent;
  opacity: 0.76;
}
.score-tabs button[aria-pressed='true'] {
  opacity: 1;
  color: var(--color-primary);
  border-color: currentColor;
}
.score-row {
  border-bottom: 1px solid var(--score-line);
}
.score-row summary {
  cursor: pointer;
  display: grid;
  align-items: center;
  grid-template-columns: 2rem minmax(0, 1fr) 4.5rem 5.6rem 4.5rem auto;
  padding: 0.85rem 0.2rem;
  gap: 0.8rem;
}
.score-row summary:hover,
.score-row[open] summary {
  background: color-mix(in srgb, var(--color-primary) 5%, transparent);
}
.score-row summary :deep(svg) {
  opacity: 0.64;
}
.score-rank,
.breakdown a {
  color: var(--color-primary);
  font-weight: 700;
}
.score-title {
  display: grid;
  min-width: 0;
}
.score-title strong {
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.score-title small {
  font-size: 0.8rem;
}
.replay-badge {
  color: var(--color-primary);
}
.breakdown > .play-options {
  gap: 0.45rem;
  margin-top: 0.75rem;
  color: var(--color-base-content);
}
.breakdown .replay-cta {
  display: inline-flex;
  align-items: center;
  gap: 0.35rem;
  border-radius: 99px;
  padding: 0 1rem;
  min-height: 40px;
  color: var(--color-primary-content);
  background: var(--color-primary);
}
.grade,
.score-points,
.score-percent {
  text-align: right;
}
.grade {
  font-size: 0.84rem;
}
.grade.allPerfect {
  color: color-mix(in srgb, var(--color-warning) 70%, var(--color-base-content));
}
.grade.fullCombo {
  color: color-mix(in srgb, var(--color-success) 70%, var(--color-base-content));
}
.grade.fail {
  opacity: 0.66;
}
.score-percent {
  border-left: 1px solid var(--score-line);
}
.score-points {
  font-size: 1.2rem;
}
.breakdown {
  padding: 0 0.2rem 0.85rem 3rem;
  overflow-wrap: anywhere;
}
.breakdown > div {
  flex-wrap: wrap;
  gap: 0.25rem 1.2rem;
  margin-top: 0.45rem;
}
.score-pages {
  justify-content: center;
  gap: 1rem;
  margin-top: 1rem;
}
.score-empty {
  padding: 1.5rem 0 0.25rem;
  line-height: 1.7;
}
@container score (max-width: 580px) {
  .score-metrics {
    grid-template-columns: 1.1fr 1fr;
    row-gap: 0.75rem;
  }
  .score-metrics div:first-child:after {
    display: none;
  }
  .score-options {
    gap: 0;
  }
  .score-tabs {
    gap: 1rem;
  }
  .score-row summary {
    grid-template-columns: 1.45rem minmax(0, 1fr) auto auto auto;
    grid-template-rows: auto auto;
    gap: 0 0.42rem;
  }
  .score-row summary :deep(svg) {
    grid-column: 5;
    grid-row: 1 / 3;
  }
  .score-title,
  .score-rank,
  .score-points {
    grid-row: 1/3;
  }
  .score-points {
    grid-column: 4;
    font-size: 1.05rem;
  }
  .score-percent,
  .grade {
    grid-column: 3;
    font-size: 0.75rem;
    border: 0;
  }
  .breakdown {
    padding-left: 1.9rem;
  }
}
@media (prefers-reduced-motion: reduce) {
  .switch-track:after {
    transition: none;
  }
}
</style>
