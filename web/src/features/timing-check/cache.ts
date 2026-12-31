import type { TimingSource } from './check';
import type { Alignment } from './alignment';

// This version covers both onset extraction and the matching windows. Only
// bounded numerical summaries are persisted, never audio, notes or consent.
export const TIMING_CACHE = 'ojsk:timing:v3';
const lifetime = 14 * 86400000;
const maximum = 48;
const chunk = 4 * 1024 * 1024;
type Row = { key: string; time: number; result: Alignment };

function whole(v: number, max = 3200) {
  return Number.isSafeInteger(v) && v >= 0 && v <= max;
}
function valid(a: Alignment) {
  if (
    !a ||
    !['aligned', 'uncertain', 'offset', 'outside', 'drift'].includes(a.status) ||
    !whole(a.tested) ||
    !whole(a.matched, a.tested) ||
    !whole(a.corrected, a.tested) ||
    !whole(a.attacks!, 1000000) ||
    !whole(a.outside!, a.tested) ||
    !whole(Math.abs(a.offsetMs), 9320) ||
    (a.status === 'drift' && !whole(Math.abs(a.endMs!), 320)) ||
    !Array.isArray(a.segments) ||
    a.segments.length > 8
  )
    return false;
  return a.segments.every(
    (s) =>
      s &&
      Number.isSafeInteger(s.start) &&
      Number.isSafeInteger(s.end) &&
      s.start <= s.end &&
      whole(s.tested, a.tested) &&
      whole(s.matched, s.tested) &&
      whole(Math.abs(s.offsetMs), 9320) &&
      typeof s.reliable === 'boolean',
  );
}
function rows(): Row[] {
  try {
    const raw = localStorage.getItem(TIMING_CACHE);
    if (!raw || raw.length > 160000) return [];
    const now = Date.now();
    const entries = JSON.parse(raw);
    return Array.isArray(entries)
      ? entries
          .slice(0, maximum)
          .filter(
            (r: Row) =>
              r &&
              typeof r.key === 'string' &&
              r.key.length < 140 &&
              Number.isSafeInteger(r.time) &&
              now >= r.time &&
              now - r.time < lifetime &&
              valid(r.result),
          )
      : [];
  } catch {
    return [];
  }
}
export function rememberTiming(key: string, result: Alignment) {
  if (!key || !valid(result)) return;
  try {
    const next = [{ key, time: Date.now(), result }, ...rows().filter((r) => r.key !== key)].slice(
      0,
      maximum,
    );
    localStorage.setItem(TIMING_CACHE, JSON.stringify(next));
  } catch {
    /* Storage disabled or full: the fresh result remains usable. */
  }
}

async function digest(buffer: ArrayBuffer) {
  const data = new Uint8Array(await crypto.subtle.digest('SHA-256', buffer));
  return Array.from(data, (n) => n.toString(16).padStart(2, '0')).join('');
}
// Hash all bytes in bounded blocks: two ZIPs can have the same size,
// file name and modification date but completely different offsets.
async function fingerprint(input: Exclude<TimingSource, { chartId: number }>, signal: AbortSignal) {
  const pieces: string[] = [];
  const media = 'archive' in input ? input.archive : input.audio;
  if ('chart' in input) pieces.push(JSON.stringify(input.chart));
  if (media instanceof File) {
    pieces.push('file', String(media.size));
    for (let i = 0; i < media.size; i += chunk) {
      signal.throwIfAborted();
      pieces.push(await digest(await media.slice(i, i + chunk).arrayBuffer()));
    }
  } else {
    pieces.push(
      'pcm',
      String(media.sampleRate),
      String(media.numberOfChannels),
      String(media.length),
    );
    for (let n = 0; n < media.numberOfChannels; n++) {
      const values = media.getChannelData(n);
      for (let i = 0; i < values.length; i += chunk / 4) {
        signal.throwIfAborted();
        pieces.push(await digest(values.slice(i, i + chunk / 4).buffer));
      }
    }
  }
  return 'local:' + (await digest(new TextEncoder().encode(JSON.stringify(pieces)).buffer));
}
type Prepared = { source: TimingSource; key: string; hit?: Alignment };
export async function prepareTiming(
  source: TimingSource,
  signal: AbortSignal,
  probe = false,
  force = false,
): Promise<Prepared> {
  const empty = { source, key: '' };
  try {
    const saved = rows();
    if ('chartId' in source) {
      const prefix = 'published:' + source.chartId + ':';
      if (probe && !saved.some((r) => r.key.startsWith(prefix))) return empty;
      let revision = source.revision;
      let hit = force ? undefined : saved.find((r) => r.key === prefix + revision);
      if (!revision || hit) {
        // Reject a removed, private or replaced chart even on a cache hit.
        const res = await fetch('/web-api/chart-score.php?id=' + source.chartId, {
          method: 'HEAD',
          cache: 'no-store',
          credentials: 'same-origin',
          redirect: 'error',
          signal,
        });
        const current = Number(res.headers.get('X-OJSK-Revision'));
        if (
          !res.ok ||
          !Number.isSafeInteger(current) ||
          current < 1 ||
          (revision && revision !== current)
        )
          return empty;
        revision = current;
        hit = force ? undefined : saved.find((r) => r.key === prefix + revision);
      }
      return { source: { ...source, revision }, key: prefix + revision, hit: hit?.result };
    }
    if (probe && !saved.some((r) => r.key.startsWith('local:'))) return empty;
    const key = await fingerprint(source, signal);
    return { source, key, hit: force ? undefined : saved.find((r) => r.key === key)?.result };
  } catch {
    return empty;
  }
}
