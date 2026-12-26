// SPDX-License-Identifier: AGPL-3.0-only
import { ref, shallowRef } from 'vue';
import { holdShape, bend } from '../roll';
import type { Note } from '../model';
import type { Change } from './changes';
import type { ChartPoint, MemberView, Peer } from './coordinates';

// Replay is presentation only. One revision is already committed in full.
// Never manufacture a partial note: clip the original curve at the moving tick.
export function buildPhrase(before: Note[], patch: Change) {
  const groups = new Map<number, Note[]>();
  const affected = new Set(patch.drop);
  for (const note of patch.put) {
    affected.add(note.id);
    const chord = groups.get(note.tick) ?? [];
    chord.push(note);
    groups.set(note.tick, chord);
  }
  const restore = before.filter((n) => affected.has(n.id));
  let elapsed = 0;
  const beats = [...groups.entries()]
    .sort(([a], [b]) => a - b)
    .map(([tick, chord]) => {
      const end = Math.max(...chord.map((n) => (n.type === 'hold' ? n.end.tick : n.tick)));
      const length =
        end > tick
          ? Math.min(1450, 510 + (end - tick) * 0.42)
          : Math.max(80, Math.min(245, 6000 / groups.size));
      const at = elapsed;
      elapsed += length;
      return { tick, chord, end, length, at };
    });
  return { beats, elapsed, affected, restore };
}

export function cursorAt(note: Note, tick: number): ChartPoint {
  if (note.type !== 'hold')
    return { tick: note.tick, lane: note.lane + note.width / 2, touch: true };
  const anchors = holdShape(note).anchors;
  const at = Math.max(note.tick, Math.min(note.end.tick, tick));
  const index = anchors.findIndex((p, i) => i > 0 && p.tick >= at);
  const a = anchors[index - 1],
    b = anchors[index];
  const point = a && b ? bend(a, b, (at - a.tick) / Math.max(1, b.tick - a.tick)) : note.end;
  return { tick: at, lane: point.lane + point.width / 2, touch: true };
}
type Phrase = ReturnType<typeof buildPhrase>;
export type Reveal = {
  hide: Set<string>;
  restore: Note[];
  clip: Map<string, number>;
  peer: Peer;
  current: number;
  total: number;
};
type Batch = { peer: Peer; phrase: Phrase; span: number };
export function revealAt({ peer, phrase }: Batch, ms: number, queue: Batch[]) {
  const i = phrase.beats.findIndex((beat) => beat.at + beat.length > ms);
  const index = i < 0 ? phrase.beats.length - 1 : i;
  const beat = phrase.beats[index];
  const drawing = beat.end > beat.tick;
  const phase = Math.min(1, Math.max(0, (ms - beat.at) / beat.length));
  const tick = beat.tick + (beat.end - beat.tick) * (phase * phase * (3 - 2 * phase));
  const clip = new Map<string, number>();
  const hide = new Set<string>();
  const restore = new Map<string, Note>();
  // Rewind queued batches in reverse order, including edits to the same ID.
  for (let k = queue.length - 1; k >= 0; k--) {
    const future = queue[k].phrase;
    for (const id of future.affected) {
      hide.add(id);
      restore.delete(id);
    }
    for (const n of future.restore) restore.set(n.id, n);
  }
  const later = new Set<string>();
  for (let j = index + 1; j < phrase.beats.length; j++)
    for (const n of phrase.beats[j].chord) {
      hide.add(n.id);
      later.add(n.id);
      restore.delete(n.id);
    }
  for (const n of phrase.restore) if (later.has(n.id)) restore.set(n.id, n);
  for (const n of beat.chord) if (n.type === 'hold' && n.end.tick > tick) clip.set(n.id, tick);
  const target = drawing
    ? beat.chord.find((n) => n.type === 'hold' && n.end.tick === beat.end)!
    : beat.chord[0];
  const point = cursorAt(target, tick);
  if (!drawing)
    point.lane = beat.chord.reduce((x, n) => x + n.lane + n.width / 2, 0) / beat.chord.length;
  return {
    point,
    frame: {
      hide,
      restore: [...restore.values()],
      clip,
      peer,
      current: index + 1,
      total: phrase.beats.length,
    },
  };
}

export function useReplay(
  cursor: (id: string, point: ChartPoint | null) => void,
  view: (id: string, camera: MemberView) => void,
) {
  const frame = shallowRef<Reveal>();
  const paused = ref(false),
    speed = ref(1);
  const queue: Batch[] = [];
  let batch: Batch | undefined,
    raf = 0,
    ms = 0,
    last = 0,
    lastPaint = -Infinity;
  function focus(b: Batch, point: ChartPoint) {
    const { tick } = point;
    cursor(b.peer.id, point);
    view(b.peer.id, { tick, first: Math.max(0, tick - b.span * 0.22), span: b.span });
  }
  function finish() {
    paused.value = false;
    if (raf) cancelAnimationFrame(raf);
    raf = 0;
    queue.length = 0;
    batch = undefined;
    frame.value = undefined;
  }
  function skip() {
    if (batch) {
      for (const b of [batch, ...queue]) focus(b, revealAt(b, b.phrase.elapsed, []).point);
    }
    finish();
  }
  function render() {
    if (!batch) return;
    const { point, frame: next } = revealAt(batch, ms, queue);
    frame.value = next;
    focus(batch, point);
  }
  function advance(time: number) {
    raf = 0;
    if (!batch || paused.value) return;
    ms += Math.max(0, time - last) * speed.value;
    last = time;
    if (ms >= batch.phrase.elapsed) {
      render();
      batch = queue.shift();
      if (!batch) return finish();
      ms = 0;
      lastPaint = -Infinity;
    }
    if (time - lastPaint > 32) {
      lastPaint = time;
      render();
    }
    raf = requestAnimationFrame(advance);
  }
  function toggle() {
    if (!batch) return;
    paused.value = !paused.value;
    if (paused.value) {
      cancelAnimationFrame(raf);
      raf = 0;
    } else {
      last = performance.now();
      raf = requestAnimationFrame(advance);
    }
  }
  function start(peer: Peer, before: Note[], patch: Change, span = 3840, instant = false) {
    const fresh = { peer, phrase: buildPhrase(before, patch), span };
    if (!fresh.phrase.beats.length) return skip();
    if (
      instant ||
      document.hidden ||
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    ) {
      skip();
      focus(fresh, revealAt(fresh, fresh.phrase.elapsed, []).point);
      return;
    }
    if (queue.length >= 5) skip();
    if (batch) {
      queue.push(fresh);
      render();
      return;
    }
    batch = fresh;
    ms = 0;
    lastPaint = last = performance.now();
    render();
    raf = requestAnimationFrame(advance);
  }
  function roster(list: Peer[]) {
    if (batch && [batch, ...queue].some((b) => !list.some((p) => b.peer.id === p.id))) finish();
  }
  return { frame, paused, speed, toggle, skip, finish, start, roster };
}
