<script setup lang="ts">
import { tr } from '../../i18n';

import { computed, ref, watch } from 'vue';
import { useWorkspace } from './useWorkspace';
import type { WorkspaceUser } from './contract';
import AppIcon from '../../components/AppIcon.vue';

const props = defineProps<{ disabled?: boolean; suggestions?: WorkspaceUser[] }>();
const selected = defineModel<WorkspaceUser[]>({ required: true });
const search = ref('');
const input = ref<HTMLInputElement>();
const list = ref<HTMLUListElement>();
const users = useWorkspace('candidates');
const results = users.data;
const maximum = 10;
const added = computed(() => new Set(selected.value.map((p) => p.id)));
const peers = computed(() => props.suggestions?.filter((p) => !added.value.has(p.id)) ?? []);
watch(
  results,
  (page) => {
    // Keep the input and first results within reach inside the mobile release dialog.
    if (page && input.value === document.activeElement && list.value) {
      list.value.scrollTop = 0;
      const first = list.value.querySelector('li');
      first?.scrollIntoView?.({ block: 'nearest' });
    }
  },
  { flush: 'post' },
);
watch([search, () => props.disabled], ([value], _, cancel) => {
  users.reset();
  if (!value.trim() || props.disabled) return;
  const timer = window.setTimeout(() => users.load(value.trim()), 320);
  cancel(() => window.clearTimeout(timer));
});
function choose(person: WorkspaceUser) {
  if (props.disabled || added.value.has(person.id) || selected.value.length >= maximum) return;
  selected.value = [...selected.value, { id: person.id, username: person.username }];
  search.value = '';
  input.value?.focus({ preventScroll: true });
}
</script>
<template>
  <details class="coauthor-selector">
    <summary>
      <AppIcon name="users" :size="18" />{{ tr('联合投稿')
      }}<span>{{ selected.length ? selected.length + ' / 10' : tr('可选') }}</span
      ><AppIcon name="arrow" :size="15" />
    </summary>
    <p>{{ tr('发布成功后发出邀请。对方接受后将共同署名，并可编辑和重传这份谱面。') }}</p>
    <div class="chosen" v-if="selected.length">
      <button
        v-for="person in selected"
        :key="person.id"
        type="button"
        :disabled="disabled"
        :aria-label="tr('移除') + ' ' + person.username"
        @click="selected = selected.filter((p) => p.id !== person.id)"
      >
        {{ person.username }} <AppIcon name="close" :size="14" />
      </button>
    </div>
    <div v-if="selected.length < maximum">
      <div v-if="peers.length && !search" class="chosen room-members">
        <small>{{ tr('当前协作成员') }}</small>
        <button
          v-for="person in peers"
          :key="person.id"
          type="button"
          :disabled="disabled"
          @click="choose(person)"
        >
          <AppIcon name="plus" :size="15" />{{ person.username }}
        </button>
      </div>
      <input
        ref="input"
        v-model="search"
        type="search"
        :disabled="disabled"
        :aria-label="tr('搜索共创谱师')"
        :placeholder="tr('搜索昵称或输入 #用户编号')"
        autocomplete="off"
        maxlength="100"
        @keydown.enter.prevent
      />
      <p v-if="users.pending.value" role="status">{{ tr('正在搜索…') }}</p>
      <p v-else-if="users.error.value" role="alert">{{ users.error.value }}</p>
      <template v-else-if="results">
        <p v-if="!results.items.length" role="status">{{ tr('未找到可邀请的用户') }}</p>
        <ul v-else ref="list">
          <li v-for="person in results.items" :key="person.id">
            <button
              type="button"
              :disabled="disabled || added.has(person.id)"
              @click="choose(person)"
            >
              <b>{{ person.username }}</b
              ><small>#{{ person.id }}</small
              ><span>{{ added.has(person.id) ? tr('已添加') : tr('添加') }}</span>
            </button>
          </li>
        </ul>
        <div v-if="results.pages > 1" class="pick-pages">
          <button
            type="button"
            :disabled="disabled || results.page <= 1"
            @click="users.load(search.trim(), results.page - 1)"
          >
            {{ tr('上一页') }}
          </button>
          {{ results.page }} / {{ results.pages }}
          <button
            type="button"
            :disabled="disabled || results.page >= results.pages"
            @click="users.load(search.trim(), results.page + 1)"
          >
            {{ tr('下一页') }}
          </button>
        </div>
      </template>
    </div>
  </details>
</template>
<style scoped>
.coauthor-selector {
  min-width: 0;
  margin-block: 10px;
  padding: 10px 12px;
  border: 1px solid color-mix(in srgb, currentColor 19%, transparent);
  border-radius: 12px;
  font-size: 0.9rem;
}
.coauthor-selector summary,
.coauthor-selector button,
.chosen,
.pick-pages {
  display: flex;
  align-items: center;
  gap: 8px;
}
.coauthor-selector summary {
  cursor: pointer;
  min-height: 32px;
  font-weight: 600;
}
.coauthor-selector summary::-webkit-details-marker {
  display: none;
}
.coauthor-selector summary span {
  margin-left: auto;
  opacity: 0.74;
  font-size: 0.85em;
}
.coauthor-selector[open] summary > :last-child {
  transform: rotate(90deg);
}
.coauthor-selector p {
  line-height: 1.55;
  font-size: 0.85rem;
  margin: 6px 0 12px;
  opacity: 0.85;
}
.coauthor-selector input {
  display: block;
  width: 100%;
  max-width: 100%;
  min-width: 0;
  min-height: 40px;
  padding: 6px 10px;
  color: inherit;
  background: color-mix(in srgb, currentColor 6%, transparent);
  border: 1px solid color-mix(in srgb, currentColor 22%, transparent);
  border-radius: 9px;
}
.coauthor-selector button {
  min-height: 36px;
  padding: 6px 10px;
  font: inherit;
  cursor: pointer;
  border-radius: 8px;
  height: auto;
  overflow-wrap: anywhere;
  white-space: normal;
}
.coauthor-selector button:disabled {
  opacity: 0.55;
  cursor: default;
}
.coauthor-selector button:hover:not(:disabled),
.chosen:not(.room-members) button {
  background: color-mix(in srgb, currentColor 10%, transparent);
}
.room-members button {
  border: 1px dashed color-mix(in srgb, currentColor 36%, transparent);
  background: transparent;
}
.chosen {
  flex-wrap: wrap;
  margin-bottom: 10px;
}
.coauthor-selector ul {
  padding: 0;
  list-style: none;
  overflow-y: auto;
  max-height: 196px;
  margin: 6px 0 0;
  overscroll-behavior: contain;
}
.coauthor-selector li {
  scroll-margin-block-end: 86px;
}
.coauthor-selector li b {
  min-width: 0;
  overflow-wrap: anywhere;
}
.coauthor-selector li button {
  width: 100%;
  text-align: left;
  justify-content: flex-start;
  min-height: 42px;
}
.coauthor-selector li span {
  margin-left: auto;
  white-space: nowrap;
}
.coauthor-selector small {
  opacity: 0.7;
}
.pick-pages {
  justify-content: space-between;
}
</style>
