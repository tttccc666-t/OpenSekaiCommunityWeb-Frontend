<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref } from 'vue';
import AppIcon from '../../components/AppIcon.vue';
import UiButton from '../../components/UiButton.vue';
import { tr } from '../../i18n';
import { RequestError } from '../../lib/http';
import AchievementTicket from './AchievementTicket.vue';
import { medals, slotCount, loadShelf, saveShelf, type Medal, type Shelf } from './shelf';

const props = defineProps<{ viewer: number; csrf: string }>();
const owner = new AbortController();
const dialog = ref<HTMLDialogElement>();
const list = ref<HTMLUListElement>();
const shelf = ref<Shelf>();
const loading = ref(false);
const saving = ref(false);
const error = ref('');
const draft = ref<Medal[]>([]);
const filters = ['全部', '已解锁', '未解锁'] as const;
const filter = ref(0);
const earned = computed(() => shelf.value?.items.filter((a) => a.unlocked).length ?? 0);
const shown = computed(
  () =>
    shelf.value?.items.filter((a) => !filter.value || a.unlocked === (filter.value === 1)) ?? [],
);
const changed = computed(() => shelf.value && draft.value.join() !== shelf.value.showcase.join());

function problem(reason: unknown) {
  return reason instanceof RequestError ? reason.message : tr('请求未完成，请稍后再试。');
}
async function load() {
  if (loading.value) return;
  loading.value = true;
  error.value = '';
  try {
    const data = await loadShelf(props.viewer, props.csrf, owner.signal);
    if (owner.signal.aborted) return;
    shelf.value = data;
    draft.value = [...data.showcase];
  } catch (reason) {
    if (!owner.signal.aborted) error.value = problem(reason);
  } finally {
    loading.value = false;
  }
}
function open() {
  draft.value = [...(shelf.value?.showcase ?? [])];
  filter.value = 0;
  error.value = '';
  if (!shelf.value) void load();
  dialog.value?.showModal();
  if (list.value) list.value.scrollTop = 0;
}
function chooseFilter(i: number) {
  filter.value = i;
  if (list.value) list.value.scrollTop = 0;
}
function addSlot() {
  chooseFilter(1);
  nextTick(() =>
    list.value?.querySelector<HTMLButtonElement>('button[aria-pressed="false"]:enabled')?.focus(),
  );
}
function toggle(code: Medal) {
  if (saving.value) return;
  if (draft.value.includes(code)) draft.value = draft.value.filter((x) => x !== code);
  else if (draft.value.length < slotCount) draft.value.push(code);
  error.value = '';
}
async function save() {
  if (!changed.value || saving.value) return;
  saving.value = true;
  error.value = '';
  try {
    const data = await saveShelf(props.viewer, props.csrf, draft.value, owner.signal);
    if (owner.signal.aborted) return;
    shelf.value = data;
    dialog.value?.close();
  } catch (reason) {
    if (!owner.signal.aborted) error.value = problem(reason);
  } finally {
    saving.value = false;
  }
}
onMounted(load);
onBeforeUnmount(() => {
  owner.abort();
  dialog.value?.close();
});
</script>

<template>
  <button class="open-shelf" type="button" aria-haspopup="dialog" @click="open">
    <AppIcon name="trophy" :size="18" />{{ tr('我的成就') }}
    <span v-if="shelf">{{ earned }} / {{ shelf.items.length }}</span
    ><AppIcon name="right" :size="15" />
  </button>
  <Teleport to="body">
    <dialog
      ref="dialog"
      class="achievement-dialog"
      aria-labelledby="achievement-title"
      @cancel="saving && $event.preventDefault()"
    >
      <header>
        <h2 id="achievement-title"><AppIcon name="trophy" :size="28" />{{ tr('我的成就') }}</h2>
        <button
          type="button"
          :aria-label="tr('关闭')"
          class="close"
          :disabled="saving"
          @click="dialog?.close()"
        >
          <AppIcon name="close" :size="24" />
        </button>
      </header>
      <p v-if="loading" role="status" class="state">{{ tr('加载中…') }}</p>
      <template v-else-if="shelf">
        <div class="selection">
          <h3>
            {{ tr('谱师主页展示')
            }}<span aria-live="polite">{{ draft.length }} / {{ slotCount }}</span>
          </h3>
          <div class="slots">
            <button
              v-for="i in slotCount"
              :key="i"
              type="button"
              :aria-label="
                draft[i - 1]
                  ? tr('移除') + ' · ' + tr(medals[draft[i - 1]!][0])
                  : tr('选择成就') + ' ' + i
              "
              :disabled="saving"
              @click="draft[i - 1] ? toggle(draft[i - 1]!) : addSlot()"
            >
              <AchievementTicket :code="draft[i - 1]" />
            </button>
          </div>
        </div>
        <div class="filters" role="group" :aria-label="tr('筛选')">
          <button
            v-for="(label, i) in filters"
            :key="i"
            type="button"
            :aria-pressed="filter === i"
            @click="chooseFilter(i)"
          >
            {{ tr(label) }}
          </button>
        </div>
        <ul ref="list" class="achievements" :aria-label="tr('成就')" tabindex="0">
          <li v-for="item in shown" :key="item.code">
            <span class="medallion" :data-medal="item.unlocked ? medals[item.code][3] : 'locked'">
              <AppIcon :name="medals[item.code][2]" :size="26" />
              <AppIcon v-if="!item.unlocked" class="locked" name="lock" :size="18" />
            </span>
            <div class="detail">
              <strong>{{ tr(medals[item.code][0]) }}</strong>
              <RouterLink v-if="item.code === 'lost-67'" to="/?lost=67" @click="dialog?.close()"
                >{{ tr(medals[item.code][1]) }} <AppIcon name="right" :size="14"
              /></RouterLink>
              <span v-else>{{ tr(medals[item.code][1]) }}</span>
            </div>
            <button
              v-if="item.unlocked"
              type="button"
              class="award-toggle"
              :aria-pressed="draft.includes(item.code)"
              :aria-label="
                (draft.includes(item.code) ? tr('移除') : tr('展示')) +
                ' · ' +
                tr(medals[item.code][0])
              "
              :disabled="saving || (!draft.includes(item.code) && draft.length === slotCount)"
              @click="toggle(item.code)"
            >
              <AppIcon :name="draft.includes(item.code) ? 'check' : 'plus'" :size="21" />
              {{ draft.includes(item.code) ? tr('展示中') : tr('展示') }}
            </button>
            <div v-else class="progress-wrap">
              <progress
                :value="item.progress"
                :max="item.goal"
                :aria-label="tr(medals[item.code][0])"
              />
              <span>{{ item.progress }} / {{ item.goal }}</span>
            </div>
          </li>
          <li v-if="!shown.length" class="state">
            {{ filter === 1 ? tr('还没有解锁成就。') : tr('已全部解锁。') }}
          </li>
        </ul>
      </template>
      <p class="problem" v-if="error" role="alert">{{ error }}</p>
      <footer v-if="!loading">
        <UiButton
          type="button"
          class="btn btn-outline"
          :disabled="saving"
          @click="dialog?.close()"
          >{{ tr('取消') }}</UiButton
        >
        <UiButton
          v-if="shelf"
          type="button"
          class="btn btn-primary"
          :disabled="saving || !changed"
          @click="save"
          >{{ saving ? tr('保存中…') : tr('保存展示') }}</UiButton
        >
        <UiButton v-else type="button" class="btn btn-primary" @click="load">{{
          tr('重试')
        }}</UiButton>
      </footer>
    </dialog>
  </Teleport>
</template>
<style scoped>
.open-shelf,
.achievement-dialog button:not(.btn) {
  appearance: none;
  background: none;
  border: 0;
  color: inherit;
  cursor: pointer;
  padding: 0;
  font: inherit;
  display: inline-flex;
  align-items: center;
  justify-content: center;
}
.open-shelf {
  gap: 6px;
  color: var(--color-primary);
  font-size: 0.9375rem;
  font-weight: 650;
  min-height: 36px;
  margin-top: 4px;
  flex-wrap: wrap;
}
.open-shelf span {
  color: var(--text-muted);
  font-size: 0.875rem;
  font-weight: 500;
  font-variant-numeric: tabular-nums;
}
.open-shelf:hover {
  text-decoration: underline;
}
.achievement-dialog {
  margin: auto;
  border: 1px solid var(--color-base-300);
  color: var(--color-base-content);
  background: var(--color-base-100);
  width: min(606px, calc(100% - 24px));
  max-width: none;
  max-height: calc(100dvh - 32px);
  padding: 0 16px;
  border-radius: 16px;
  overflow: auto;
  overscroll-behavior: contain;
  box-shadow: 0 12px 48px #0002;
  --line: color-mix(in srgb, var(--color-base-content) 15%, var(--color-base-100));
}
.achievement-dialog[open] {
  display: flex;
  flex-direction: column;
}
.achievement-dialog::backdrop {
  background: rgba(15, 18, 26, 0.4);
}
.achievement-dialog > :not(ul) {
  flex-shrink: 0;
}
.achievement-dialog header,
.achievement-dialog h2,
.achievement-dialog h3,
.filters,
footer,
.achievements li,
.progress-wrap {
  display: flex;
  align-items: center;
}
.achievement-dialog header {
  min-height: 66px;
  border-bottom: 1px solid var(--line);
  justify-content: space-between;
  padding-left: 4px;
}
.achievement-dialog h2,
.achievement-dialog h3 {
  margin: 0;
  font-size: 1.625rem;
  line-height: 1.3;
  font-weight: 750;
  gap: 12px;
}
.achievement-dialog h2 svg {
  color: var(--color-primary);
}
.achievement-dialog button.close {
  width: 40px;
  height: 40px;
  color: var(--text-muted);
  flex-shrink: 0;
}
.achievement-dialog .app-icon {
  stroke-width: 1.8;
}
.selection {
  padding: 16px 3px;
}
.achievement-dialog h3 {
  font-size: 1.25rem;
  justify-content: space-between;
}
.achievement-dialog h3 span {
  font-size: 1.125rem;
  white-space: nowrap;
  font-weight: 500;
  color: var(--text-muted);
  font-variant-numeric: tabular-nums;
}
.slots {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 12px;
  margin-top: 14px;
}
.slots button {
  min-width: 0;
}
.slots button:hover {
  filter: contrast(1.12);
}
.filters {
  gap: 20px;
  border-bottom: 1px solid var(--line);
}
.achievement-dialog .filters button {
  padding: 9px 14px;
  min-height: 46px;
  color: var(--text-muted);
  border-bottom: 3px solid transparent;
  font-size: 1.0625rem;
  font-weight: 550;
}
.achievement-dialog .filters button[aria-pressed='true'] {
  color: var(--color-primary);
  font-weight: 700;
  border-color: currentColor;
}
.achievements {
  margin: 8px 0;
  padding: 0;
  list-style: none;
  max-height: 276px;
  min-height: 72px;
  overflow-y: auto;
  scrollbar-width: thin;
  scrollbar-color: var(--line) transparent;
  overscroll-behavior: contain;
}
.achievements li {
  gap: 16px;
  min-height: 69px;
  padding: 9px 4px;
}
.achievements li + li {
  border-top: 1px solid var(--line);
}
.medallion {
  width: 48px;
  height: 48px;
  position: relative;
  display: grid;
  place-items: center;
  border-radius: 50%;
  background: var(--medal-tint);
  color: var(--medal-color);
  flex-shrink: 0;
}
.locked {
  position: absolute;
  bottom: 6px;
  right: 6px;
  background: var(--medal-tint);
  border-radius: 4px;
}
.detail {
  flex: 1;
  min-width: 0;
  overflow-wrap: anywhere;
  color: var(--text-muted);
  font-size: 0.9375rem;
  line-height: 1.4;
}
.medallion .app-icon:not(.locked) {
  transform: scale(1.1);
}
.detail strong {
  display: block;
  color: var(--color-base-content);
  font-size: 1.0625rem;
  line-height: 1.35;
  margin-bottom: 2px;
}
.detail a {
  display: inline-flex;
  align-items: center;
  color: var(--color-primary);
}

.achievement-dialog button.award-toggle {
  gap: 7px;
  min-height: 44px;
  color: var(--color-primary);
  font-weight: 650;
  padding: 0 3px;
  max-width: 35%;
  line-height: 1.35;
  overflow-wrap: anywhere;
}
.achievement-dialog button.award-toggle svg {
  flex: none;
  stroke-width: 2.2;
}
.achievement-dialog button:not(.btn):disabled {
  opacity: 0.5;
  cursor: not-allowed;
}
.achievement-dialog :is(.award-toggle, .close, .filters button):hover:enabled {
  text-decoration: underline;
  color: var(--color-primary);
}
.achievement-dialog button:focus-visible {
  outline-offset: -2px;
}
.progress-wrap {
  gap: 16px;
  color: var(--text-muted);
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
  font-size: 0.9375rem;
  max-width: 36%;
}
.progress-wrap progress {
  appearance: none;
  display: block;
  height: 9px;
  border: 0;
  width: 138px;
  min-width: 0;
  background: var(--line);
  border-radius: 999px;
  overflow: hidden;
}
.progress-wrap progress::-webkit-progress-bar {
  background: var(--line);
}
.progress-wrap progress::-webkit-progress-value {
  background: var(--color-primary);
  border-radius: 999px;
}
.progress-wrap progress::-moz-progress-bar {
  background: var(--color-primary);
  border-radius: 999px;
}
.state,
.problem {
  text-align: center;
  justify-content: center;
  color: var(--text-muted);
  padding: 16px 4px;
  margin: 0;
}
.problem {
  color: var(--color-error);
}
footer {
  padding: 14px 0;
  border-top: 1px solid var(--line);
  justify-content: flex-end;
  gap: 12px;
}
footer .btn {
  border-radius: 9px;
  min-height: 42px;
  min-width: 88px;
  font-size: 1rem;
  font-weight: 650;
}
footer .btn-primary {
  min-width: 124px;
}
@media (max-width: 550px) {
  .achievement-dialog {
    padding-inline: 12px;
  }
  .achievement-dialog header {
    min-height: 54px;
  }
  .achievement-dialog h2 {
    font-size: 1.25rem;
    gap: 8px;
  }
  .achievement-dialog h2 svg {
    width: 22px;
  }
  .achievement-dialog h3,
  .achievement-dialog h3 span {
    font-size: 1rem;
  }
  .selection {
    padding: 12px 0 6px;
  }
  .slots {
    gap: 5px;
    margin-top: 10px;
  }
  .filters {
    gap: 4px;
  }
  .achievement-dialog .filters button {
    flex: 1;
    padding: 8px 2px;
    font-size: 0.9375rem;
    overflow-wrap: anywhere;
  }
  .achievements {
    max-height: min(340px, 52dvh);
  }
  .achievements li {
    gap: 10px;
    padding: 10px 1px;
  }
  .medallion {
    width: 36px;
    height: 36px;
  }
  .medallion svg:first-child {
    width: 21px;
  }
  .locked {
    bottom: 2px;
    right: 3px;
    width: 14px;
  }
  .detail strong {
    font-size: 0.9375rem;
  }
  .detail,
  .progress-wrap {
    font-size: 0.8125rem;
  }
  .progress-wrap {
    flex-direction: column-reverse;
    align-items: flex-end;
    gap: 4px;
  }
  .progress-wrap progress {
    width: 60px;
    height: 6px;
  }
  .achievement-dialog button.award-toggle {
    gap: 3px;
    font-size: 0.875rem;
    padding: 0;
  }
  .achievement-dialog button.award-toggle svg {
    width: 16px;
  }
  footer {
    gap: 8px;
    padding: 10px 0;
  }
  footer .btn {
    font-size: 0.9375rem;
    min-width: 0;
    white-space: normal;
  }
}
@media (max-height: 530px) {
  .achievement-dialog[open] {
    display: block;
  }
  .achievements {
    max-height: none;
    overflow: visible;
  }
  footer {
    position: sticky;
    bottom: 0;
    background: var(--color-base-100);
  }
}
</style>
