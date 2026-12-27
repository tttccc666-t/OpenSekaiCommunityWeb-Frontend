import { recordUsage } from '../../../lib/toolUsage';
import { tr } from '../../../i18n';
// SPDX-License-Identifier: AGPL-3.0-only
import { shallowRef, computed } from 'vue';
import { rebase } from './live/changes';
import {
  asEditorChart,
  duplicateNote,
  mirrorNote,
  withNotes,
  type EditorChart,
  type Note,
} from './model';

type Snapshot = { chart: EditorChart; ids: string[] };
type Undo = Snapshot & { against: EditorChart };
export function useDocument(initial: EditorChart, report: (e: unknown) => void) {
  const chart = shallowRef(initial);
  const ids = shallowRef<string[]>([]);
  const selected = computed(() => {
    const set = new Set(ids.value);
    return chart.value.notes.filter((n) => set.has(n.id));
  });
  const saved = shallowRef(initial);
  let edited = false;
  const dirty = computed(() => chart.value !== saved.value);
  const past = shallowRef<Undo[]>([]);
  const future = shallowRef<Undo[]>([]);
  const clips = shallowRef<Note[][]>([]);
  const current = () => ({ chart: chart.value, ids: ids.value });
  function restore(s: Snapshot) {
    chart.value = s.chart;
    ids.value = s.ids;
  }
  function replace(value: EditorChart) {
    restore({ chart: value, ids: [] });
    saved.value = value;
    edited = false;
    past.value = [];
    future.value = [];
    clips.value = [];
  }
  function history(redo = false) {
    const [from, to] = redo ? [future, past] : [past, future];
    const last = from.value.at(-1);
    if (!last) return;
    // Undo our delta, not an old copy of everyone else's edits. Rebase lazily
    // only when a peer has changed this history entry's starting point.
    try {
      const next =
        last.against === chart.value ? last.chart : rebase(last.against, last.chart, chart.value);
      to.value = [...to.value, { ...current(), against: next }];
      from.value = from.value.slice(0, -1);
      restore({ chart: next, ids: retained(next, last.ids) });
    } catch {
      from.value = [];
      report(tr('协作者已修改此处，为保留对方的改动，无法继续撤销或重做。'));
    }
  }
  function retained(value: EditorChart, selection: string[]) {
    if (!selection.length) return selection;
    const existing = new Set(value.notes.map((n) => n.id));
    return selection.every((id) => existing.has(id))
      ? selection
      : selection.filter((id) => existing.has(id));
  }
  function receive(value: EditorChart) {
    restore({ chart: value, ids: retained(value, ids.value) });
  }
  function change(value: EditorChart, selection = ids.value) {
    // Share unchanged notes across snapshots. Cap retained work for large projects.
    const cap = Math.max(4, Math.min(60, Math.floor(200000 / Math.max(1, value.notes.length))));
    past.value = [...past.value, { ...current(), against: value }].slice(-cap);
    future.value = [];
    restore({ chart: value, ids: selection });
    if (!edited) {
      edited = true;
      void recordUsage('editor');
    }
  }
  function properties(value: EditorChart) {
    try {
      const valid = asEditorChart({ ...value, notes: [] });
      change({ ...valid, notes: chart.value.notes });
      return true;
    } catch (e) {
      report(e);
      return false;
    }
  }
  function edit(notes: Note[], selection: string[]) {
    try {
      change(withNotes(chart.value, notes), selection);
      return true;
    } catch (e) {
      report(e);
      return false;
    }
  }
  function modify(update: (n: Note) => Note) {
    if (!selected.value.length) return;
    const set = new Set(ids.value);
    try {
      edit(
        chart.value.notes.map((n) => (set.has(n.id) ? update(n) : n)),
        ids.value,
      );
    } catch (e) {
      report(e);
    }
  }
  const mirror = () => modify(mirrorNote);
  function remove() {
    if (!selected.value.length) return;
    const set = new Set(ids.value);
    edit(
      chart.value.notes.filter((n) => !set.has(n.id)),
      [],
    );
  }
  function copy() {
    if (!selected.value.length) return;
    // Immutable snapshots; retain only a small project-local history, never
    // audio, metadata or notes from the previous document.
    const latest = selected.value;
    const older = clips.value.filter(
      (batch) => batch.length !== latest.length || batch.some((n, i) => n !== latest[i]),
    );
    let size = 0;
    clips.value = [latest, ...older].slice(0, 8).filter((batch) => {
      size += batch.length;
      return size <= 50000;
    });
  }
  function insert(source: Note[], delta: number) {
    if (!source.length) return;
    const notes = source.map((n) => duplicateNote(n, delta));
    edit(
      [...chart.value.notes, ...notes],
      notes.map((n) => n.id),
    );
  }
  function paste(at: number, flipped = false, index = 0) {
    const clipboard = clips.value[index];
    if (clipboard?.length)
      insert(flipped ? clipboard.map(mirrorNote) : clipboard, at - clipboard[0].tick);
    else report(tr('请先复制一组音符。'));
  }
  function duplicate(step: number) {
    if (!selected.value.length) return;
    const end = selected.value.reduce(
      (max, n) => Math.max(max, n.type === 'hold' ? n.end.tick : n.tick),
      0,
    );
    insert(selected.value, end - selected.value[0].tick + step);
  }
  return {
    chart,
    ids,
    selected,
    saved,
    dirty,
    past,
    future,
    history,
    receive,
    replace,
    properties,
    edit,
    modify,
    mirror,
    remove,
    clips,
    copy,
    paste,
    duplicate,
    insert,
  };
}
