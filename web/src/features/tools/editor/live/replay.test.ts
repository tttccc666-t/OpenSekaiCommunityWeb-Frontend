// SPDX-License-Identifier: AGPL-3.0-only
import { describe, expect, it } from 'vitest';
import { makeNote } from '../model';
import { buildPhrase, cursorAt, revealAt } from './replay';

const peer = { id: 'test', name: 'AI', uid: -1, host: false };
describe('agent phrase playback', () => {
  it('keeps chords simultaneous, only masks subsequent notes and never rewrites saved notes', () => {
    const put = [makeNote('tap', 480, 4, 3), makeNote('tap', 0, 0, 3), makeNote('tap', 0, 9, 3)];
    const saved = structuredClone(put);
    const phrase = buildPhrase([], { set: {}, drop: [], put });
    const batch = { peer, phrase, span: 3000 };
    const { point, frame } = revealAt(batch, 0, []);
    expect([point.lane, frame.current, frame.total]).toEqual([6, 1, 2]);
    expect([...frame.hide]).toEqual([put[0].id]);
    expect(revealAt(batch, phrase.elapsed, []).frame.hide.size).toBe(0);
    expect(put).toEqual(saved);
  });
  it('traces the actual eased guide and clips it without mutating the endpoint', () => {
    const guide = makeNote('guide', 480, 0, 2, 1440, 8);
    if (guide.type !== 'hold') throw Error();
    guide.ease = 'in';
    const phrase = buildPhrase([], { set: {}, drop: [], put: [guide] });
    const { point, frame } = revealAt({ peer, phrase, span: 1500 }, phrase.elapsed / 2, []);
    expect(point).toEqual({ tick: 960, lane: 3, touch: true });
    expect(frame.clip.get(guide.id)).toBe(960);
    expect(cursorAt(guide, 3000).lane).toBe(9);
    expect(guide.end.tick).toBe(1440);
  });
  it('rewinds subsequent moves and removals of the same note while a phrase plays', () => {
    const old = makeNote('tap', 0, 4, 2);
    const changed = { ...old, lane: 8 };
    const batch = { peer, span: 1200, phrase: buildPhrase([], { put: [old], set: {}, drop: [] }) };
    const queue = [
      { ...batch, phrase: buildPhrase([old], { put: [changed], set: {}, drop: [] }) },
      { ...batch, phrase: buildPhrase([changed], { put: [], set: {}, drop: [old.id] }) },
    ];
    const { frame } = revealAt(batch, 0, queue);
    expect(frame.hide.has(old.id)).toBe(true);
    expect(frame.restore).toEqual([old]);
  });
});
