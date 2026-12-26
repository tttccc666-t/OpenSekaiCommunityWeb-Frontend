import { tr } from '../../../i18n';
// SPDX-License-Identifier: AGPL-3.0-only
import { computed, ref, watch, onBeforeUnmount, onMounted, shallowRef, type Ref } from 'vue';
import { useAccount } from '../../account/useAccount';
import { asEditorChart, type EditorChart } from './model';
import type { Release } from './community';
import { normalizeChart } from '../engine/timing';

export type Draft = {
  id: string;
  title: string;
  name: string;
  at: number;
  chart: EditorChart;
  release?: Release;
  position: number;
};
export function plainRelease(value?: Release) {
  if (!value) return;
  const result = { ...value };
  delete result.source;
  delete result.originalAudio;
  delete result.cover;
  delete result.video;
  return result;
}
export function loadDraft(draft: Draft) {
  if (
    !draft ||
    typeof draft.name !== 'string' ||
    typeof draft.title !== 'string' ||
    !Number.isFinite(draft.position)
  )
    throw Error(tr('无法读取草稿。'));
  return {
    ...draft,
    chart: asEditorChart(normalizeChart(structuredClone(draft.chart))),
    release: plainRelease(draft.release),
  };
}

// Atomic read-modify-write by account. Keep a small local history, no media, sessions
// or upload target/version values. Never overwrite an opened draft on another tab.
const table = 'recent';
function db() {
  return new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open('ojsk-editor', 1);
    request.onupgradeneeded = () => request.result.createObjectStore(table);
    request.onsuccess = () => resolve(request.result);
    request.onerror = request.onblocked = () => reject(Error(tr('草稿存储不可用。')));
  });
}
export async function editorRows<T = Draft>(owner: string, update?: (rows: T[]) => T[]) {
  const conn = await db();
  try {
    return await new Promise<T[]>((resolve, reject) => {
      const tx = conn.transaction(table, update ? 'readwrite' : 'readonly');
      const store = tx.objectStore(table);
      const request = store.get(owner);
      let result: T[] = [];
      tx.onabort = tx.onerror = () => reject(Error(tr('无法存储草稿。')));
      tx.oncomplete = () => resolve(result);
      request.onsuccess = () => {
        result = Array.isArray(request.result) ? request.result : [];
        if (update) {
          try {
            result = update(result);
            store.put(result, owner);
          } catch {
            tx.abort();
          }
        }
      };
    });
  } finally {
    conn.close();
  }
}

export const drafts = editorRows<Draft>;
export function useEditorOwner() {
  const account = useAccount();
  onMounted(() => {
    if (!account.session.value && !account.pending.value && !account.error.value)
      void account.refresh();
  });
  return computed(() => {
    const session = account.session.value;
    if (!session && !account.error.value) return '';
    return session?.user ? 'account:' + session.user.id : 'guest';
  });
}

export function useDrafts(
  chart: Ref<EditorChart>,
  name: Ref<string>,
  release: Ref<Release | undefined>,
  position: Ref<number>,
) {
  const scope = useEditorOwner();
  const state = ref(''),
    rows = shallowRef<Draft[]>([]);
  let timer = 0,
    id = '',
    generation = 0;
  let owner = '';
  let scheduled: Draft | undefined;
  const fail = () => {
    state.value = tr('无法存储草稿，请手动保存工程');
  };
  async function list() {
    const seq = ++generation;
    try {
      const data = await drafts(owner);
      if (seq === generation) rows.value = data;
    } catch {
      if (seq === generation) fail();
    }
  }
  function fresh() {
    flush();
    scheduled = undefined;
    id = '';
    state.value = '';
  }
  function schedule() {
    clearTimeout(timer);
    if (!id) id = crypto.randomUUID?.() ?? Date.now().toString(36) + Math.random().toString(36);
    scheduled = {
      chart: chart.value,
      name: name.value,
      release: plainRelease(release.value),
      position: position.value,
      id,
      at: Date.now(),
      title: chart.value.metadata.title || tr('未命名'),
    };
    state.value = tr('正在保存草稿…');
    timer = window.setTimeout(flush, 850);
  }
  function flush() {
    clearTimeout(timer);
    const data = scheduled;
    if (!data || !owner) return;
    scheduled = undefined;
    const seq = ++generation;
    void drafts(owner, (items) => [data, ...items.filter((t) => t.id !== data.id)].slice(0, 5))
      .then((items) => {
        if (seq === generation) {
          rows.value = items;
          if (!scheduled && id === data.id) state.value = tr('草稿已保存');
        }
      })
      .catch(() => {
        if (seq === generation) fail();
      });
  }

  function visibility() {
    if (document.hidden) flush();
  }
  watch(
    scope,
    (uid) => {
      if (owner) fresh();
      owner = uid;
      generation++;
      rows.value = [];
      if (!uid) return;
      if (scheduled) flush();
      else void list();
    },
    { immediate: true, flush: 'sync' },
  );
  onMounted(() => {
    window.addEventListener('pagehide', flush);
    document.addEventListener('visibilitychange', visibility);
  });
  onBeforeUnmount(() => {
    flush();
    generation++;
    window.removeEventListener('pagehide', flush);
    document.removeEventListener('visibilitychange', visibility);
  });
  function discard(key: string) {
    if (!window.confirm(tr('删除这份本地草稿？已导出的文件和站内谱面不会受影响。'))) return;
    if (id === key) {
      scheduled = undefined;
      clearTimeout(timer);
      id = '';
      state.value = '';
    }
    const seq = ++generation;
    void drafts(owner, (items) => items.filter((t) => t.id !== key))
      .then((items) => {
        if (seq === generation) rows.value = items;
      })
      .catch(() => {
        if (seq === generation) fail();
      });
  }
  return { rows, state, discard, schedule, flush, fresh };
}
