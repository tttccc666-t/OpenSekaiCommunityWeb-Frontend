<script setup lang="ts">
import { ref, shallowRef, watch } from 'vue';
import { locale, tr } from '../../i18n';
import AppIcon from '../../components/AppIcon.vue';
import UiButton from '../../components/UiButton.vue';
import { vGlassPanel } from '../glass/glassPanel';
import { gradeText } from './scores';
import { readBoard, type Board, type MyEntry } from './replay/contract';
const props = defineProps<{ chartId: number; viewer: number | null }>();
const emit = defineEmits<{ entries: [value: MyEntry[]] }>();
const board = shallowRef<Board>();
const page = ref(1),
  more = ref(false),
  retry = ref(0);
const pending = ref(false),
  failed = ref(false);
watch(
  () => [props.chartId, props.viewer],
  () => {
    board.value = undefined;
    emit('entries', []);
    page.value = 1;
    more.value = false;
  },
  { flush: 'sync' },
);
watch(
  [() => props.chartId, () => props.viewer, page, retry],
  async ([id, viewer, n], _, cleanup) => {
    const controller = new AbortController();
    cleanup(() => controller.abort());
    pending.value = true;
    failed.value = false;
    try {
      const next = await readBoard(id, n, controller.signal);
      if (controller.signal.aborted) return;
      if (next.viewerId !== viewer) throw Error('Account changed');
      board.value = next;
      emit('entries', next.mine);
    } catch {
      if (!controller.signal.aborted) failed.value = true;
    } finally {
      if (!controller.signal.aborted) pending.value = false;
    }
  },
  { immediate: true },
);
</script>

<template>
  <section v-glass-panel class="score-board" aria-labelledby="ranking-title" :aria-busy="pending">
    <header>
      <h2 id="ranking-title"><AppIcon name="sonolus" :size="22" />{{ tr('单谱排行榜') }}</h2>
      <span v-if="board">{{ tr('{0} 人上榜', board.total) }}</span>
      <UiButton
        type="button"
        class="btn btn-ghost btn-sm"
        :disabled="pending"
        :aria-label="tr('刷新排行榜')"
        @click="retry++"
        ><AppIcon name="refresh" :size="16"
      /></UiButton>
    </header>
    <p>{{ tr('自愿上榜 · 当前版本原速通关，每人取最高 Arcade 分，同分比 Accuracy。') }}</p>
    <p v-if="failed" role="alert">{{ tr('暂时无法读取排行榜，请稍后刷新。') }}</p>
    <p v-else-if="!board" role="status">{{ tr('正在加载…') }}</p>
    <template v-else-if="board.items.length">
      <table>
        <thead>
          <tr>
            <th scope="col">#</th>
            <th scope="col">{{ tr('玩家') }}</th>
            <th scope="col">Arcade</th>
            <th scope="col">Accuracy</th>
            <th scope="col">Combo</th>
          </tr>
        </thead>
        <tbody>
          <tr
            v-for="row in board.items.slice(0, more ? 20 : 5)"
            :key="row.userId"
            :class="{ me: viewer === row.userId }"
          >
            <td>
              <b :data-rank="row.rank">{{ row.rank }}</b>
            </td>
            <th scope="row">
              <div>
                <strong :title="row.name">{{ row.name }}</strong
                ><small>{{ gradeText[row.grade] }}</small>
              </div>
            </th>
            <td>
              <strong>{{ row.arcadeScore.toLocaleString(locale) }}</strong>
            </td>
            <td>{{ row.accuracyScore.toLocaleString(locale) }}</td>
            <td>{{ row.combo }}</td>
          </tr>
        </tbody>
      </table>
      <footer v-if="board.total > 5">
        <UiButton
          v-if="more && board.pages > 1"
          class="btn btn-outline btn-sm"
          :disabled="pending || board.page <= 1"
          @click="page = board.page - 1"
          >{{ tr('上一页') }}</UiButton
        >
        <span v-if="more && board.pages > 1">{{ board.page }} / {{ board.pages }}</span>
        <UiButton
          v-if="more && board.pages > 1"
          class="btn btn-outline btn-sm"
          :disabled="pending || board.page >= board.pages"
          @click="page = board.page + 1"
          >{{ tr('下一页') }}</UiButton
        >
        <UiButton
          class="btn btn-ghost btn-sm"
          :disabled="pending"
          :aria-expanded="more"
          @click="
            more = !more;
            page = 1;
          "
          >{{ more ? tr('收起') : tr('展开排行榜') }}</UiButton
        >
      </footer>
    </template>
    <p v-else class="no-plays">{{ tr('还没有人上榜。在 Sonolus 提交成绩时勾选上榜即可参与。') }}</p>
  </section>
</template>
<style scoped>
.score-board {
  padding: var(--record-inset, 18px);
  border-radius: 18px;
  border: 1px solid var(--color-base-300);
  background: var(--color-base-100);
  margin-bottom: 1.65rem;
  container: board/inline-size;
  font-variant-numeric: tabular-nums;
  --muted: color-mix(in srgb, currentColor 74%, transparent);
}
header,
h2,
footer,
tbody th div {
  display: flex;
  align-items: center;
  gap: 0.6rem;
}
header,
footer {
  flex-wrap: wrap;
}
header span,
p,
thead {
  font-size: 0.85rem;
  color: var(--muted);
}
h2 {
  margin: 0 auto 0 0;
  font-size: 1.2rem;
}
h2 :deep(svg),
.me {
  color: var(--color-primary);
}
p {
  margin: 0.5rem 0 0;
  line-height: 1.65;
}
table {
  width: 100%;
  table-layout: fixed;
  border-collapse: collapse;
  font-size: 0.92rem;
  margin-top: 0.8rem;
}
td,
th {
  padding: 0.6rem 0.3rem;
  text-align: right;
  border-bottom: 1px solid color-mix(in srgb, currentColor 11%, transparent);
}
th:first-child,
td:first-child {
  width: 3.2rem;
  text-align: center;
}
th:nth-child(2) {
  width: 38%;
  text-align: left;
}
th:last-child {
  width: 16%;
}
td b {
  display: inline-grid;
  min-width: 1.7rem;
  height: 1.7rem;
  place-items: center;
  border-radius: 50%;
}
b[data-rank='1'] {
  background: #ffdf87;
  color: #624104;
}
b[data-rank='2'] {
  background: #d9e4f7;
  color: #2b4b77;
}
b[data-rank='3'] {
  background: #ffccb0;
  color: #843d17;
}
th strong {
  white-space: nowrap;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
}
small {
  color: var(--color-primary);
  font-size: 0.68rem;
}
footer {
  justify-content: center;
  margin-top: 0.8rem;
}
.no-plays {
  padding: 0.7rem 0 0.15rem;
}
@container board (max-width:520px) {
  td,
  th {
    padding: 0.45rem 0.1rem;
    font-size: 0.78rem;
  }
  td:last-child,
  th:last-child {
    display: none;
  }
  th:first-child,
  td:first-child {
    width: 12%;
  }
  th:nth-child(2) {
    width: 32%;
  }
  tbody th div {
    display: grid;
    gap: 0.1rem;
  }
  header {
    gap: 0.3rem;
  }
  h2 {
    font-size: 1rem;
  }
  header span {
    font-size: 0.72rem;
  }
}
</style>
