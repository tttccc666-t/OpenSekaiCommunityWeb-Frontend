// SPDX-License-Identifier: AGPL-3.0-only
import { tr } from '../../../../i18n';
import { analyze, type Analysis as Scan } from '../../analysis';
import { analysisScore, silenceAtStart } from '../../engine/timing';
import { trackLive, refineGrid, liveChart } from '../../engine/liveBeats';
import { analyzeDraft, type Analysis } from '../../../rating/contract';
import { difficulties, type Difficulty } from '../../../catalog/types';
import type { EditorChart } from '../model';
import type { Release } from '../community';

export type StudioRequest = {
  action: 'request';
  requestId: string;
  from: string;
  rev: number;
  job:
    | 'context'
    | 'analyze_audio'
    | 'analyze_live_timing'
    | 'predict_rating'
    | 'analyze_fingering'
    | 'prepare_publish'
    | 'request_publish';
  args: {
    offset?: number;
    limit?: number;
    level?: number;
    difficulty?: Difficulty;
    start?: number;
    end?: number;
    bpm?: number;
    startSeconds?: number;
  };
};
export type LocalState = {
  chart: EditorChart;
  ids: string[];
  snap: number;
  playhead: number;
  audio: AudioBuffer | null;
  csrf?: string;
  release?: Release;
  replacing: boolean;
  following: boolean;
  showRating: (analysis: Analysis) => void;
  review: () => boolean;
};

function page<T>(rows: T[], { offset = 0, limit = 64 }: StudioRequest['args']) {
  return {
    total: rows.length,
    offset,
    next: offset + limit < rows.length ? offset + limit : null,
    items: rows.slice(offset, offset + limit),
  };
}

// Keep at most one analysis of each kind in memory, never in a room or local
// storage. A new score (including an edit) invalidates the worker results.
export function studioJobs() {
  let scan: { chart: EditorChart; audio: AudioBuffer; data: Scan } | undefined;
  let rating: { chart: EditorChart; key: string; data: Analysis } | undefined;
  function clear() {
    scan = undefined;
    rating = undefined;
  }
  async function run({ job, args }: StudioRequest, state: LocalState, signal: AbortSignal) {
    const { chart, audio, ids, release } = state;
    signal.throwIfAborted();
    if (job === 'context')
      return {
        playhead: state.playhead,
        snap: state.snap,
        count: ids.length,
        ids: ids.slice(0, 256),
        audio: !!audio,
        following: state.following,
      };
    if (job === 'prepare_publish') {
      return {
        mode: state.replacing ? 'replace' : 'new',
        notes: chart.notes.length,
        hasAudio: !!audio,
        hasCover: !!release?.cover,
        hasTitle: !!(release?.title || chart.metadata.title),
        hasDesigner: !!(release?.user || chart.metadata.designer),
        difficulty: release?.difficulty,
        level: release?.level,
        isPlus: release?.isPlus,
        needsOwnerReview: true,
      };
    }
    if (job === 'request_publish') {
      if (!state.review()) throw Error('Editor busy. Ask the host to return to the timeline.');
      return { reviewOpened: true };
    }
    if (job === 'analyze_audio' || job === 'analyze_live_timing') {
      if (!audio) throw Error(tr('请先在制谱器中打开音频。'));
      if (!scan || scan.chart !== chart || scan.audio !== audio) {
        const data = await analyze(
          audio,
          chart,
          silenceAtStart(audio),
          '',
          false,
          signal,
          () => {},
        );
        signal.throwIfAborted();
        scan = { chart, audio, data };
      }
      const { tempo, fit, attacks } = scan.data;
      if (job === 'analyze_audio') {
        const candidates = attacks
          .filter((row) => row.time >= (args.startSeconds ?? 0))
          .map(({ time, strength }) => ({ time, strength }));
        return {
          duration: audio.duration,
          offset_ms: fit?.offset ?? tempo?.offset,
          fit,
          downbeatReview: tempo?.downbeatReview,
          tempo: page(tempo?.events ?? [], args),
          attacks: page(candidates, args),
        };
      }
      const points =
        chart.notes.length && !args.bpm
          ? refineGrid(attacks, audio.duration, chart)
          : trackLive(attacks, audio.duration, chart, args.bpm);
      const suggestion = liveChart(chart, { points, precision: 'beat', tolerance: 15 });
      return {
        duration: audio.duration,
        offset_ms: suggestion.metadata.offset_ms,
        beats: page(points, args),
        bpms: page(suggestion.bpms, args),
      };
    }
    if (job !== 'predict_rating' && job !== 'analyze_fingering')
      throw Error('Unsupported editor action.');
    if (!state.csrf) throw Error('Sign in again in the editor.');
    const difficulty =
      args.difficulty ?? difficulties.find((d) => d === release?.difficulty) ?? 'master';
    const level = args.level ?? (release?.level ? release.level + (release.isPlus ? 0.5 : 0) : 0);
    const key = difficulty + ':' + level;
    if (!rating || rating.chart !== chart || rating.key !== key) {
      const data = await analyzeDraft(
        analysisScore(chart),
        difficulty,
        level > 0 && level <= 50 ? { playLevel: Math.floor(level), isPlus: level % 1 !== 0 } : null,
        state.csrf,
        signal,
      );
      signal.throwIfAborted();
      rating = { chart, key, data };
      state.showRating(data);
    }
    const { summary, axes, traits, windows, plans, fingers, points } = rating.data;
    if (job === 'predict_rating') return { summary, axes, traits, windows, plans };
    return {
      summary,
      plans,
      fingers,
      fields: ['ms', 'left', 'right', 'fingerIndex', 'aim', 'kind', 'risk', 'tick'],
      points: page(
        points.filter((p) => p[7] >= (args.start ?? 0) && p[7] <= (args.end ?? Infinity)),
        args,
      ),
    };
  }
  return { clear, run };
}
