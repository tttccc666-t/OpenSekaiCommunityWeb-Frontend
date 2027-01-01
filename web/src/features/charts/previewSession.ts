import {
  computed,
  inject,
  nextTick,
  provide,
  shallowRef,
  type DeepReadonly,
  type InjectionKey,
} from 'vue';
import type AudioPlayer from './AudioPlayer.vue';
import type { ChartDetailData } from './types';
import type { WorkspaceDetail } from '../chart-workspace/contract';

export interface PreviewTrack {
  id: number;
  revision: number;
  viewerId?: number;
  title: string;
  scoreTitle: string;
  translatedTitle: string;
  author: string;
  cover: string | null;
  src: string;
  mimeType: string | null;
  durationSec: number | null;
  fillerSec: number;
  startSec?: number | null;
  startMiddle?: boolean;
  /** Only the shelf's special preview opts into an ending. */
  onEnded?: () => void;
}

export function chartTrack({ chart, detail }: ChartDetailData, game = false): PreviewTrack | null {
  if (!detail.audioUrl) return null;
  return {
    id: chart.id,
    revision: detail.revision,
    title: chart.title,
    scoreTitle: chart.scoreTitle,
    translatedTitle: chart.translatedTitle,
    author: chart.author.username,
    cover: chart.coverUrl,
    src: detail.audioUrl,
    mimeType: detail.audioMimeType,
    durationSec: chart.audioDurationSec,
    fillerSec: detail.fillerSec,
    startSec: chart.previewStartSec,
    startMiddle: game,
  };
}

export function workspaceTrack(detail: DeepReadonly<WorkspaceDetail>): PreviewTrack | null {
  if (!detail.audioUrl) return null;
  return {
    id: detail.chartId,
    revision: detail.revision,
    viewerId: detail.viewerId,
    title: detail.title,
    scoreTitle: detail.scoreTitle,
    translatedTitle: detail.translatedTitle,
    author: detail.owner.username,
    cover: detail.coverUrl,
    src: detail.audioUrl,
    mimeType: detail.audioMimeType,
    durationSec: detail.durationSec,
    fillerSec: detail.fillerSec,
  };
}

// A source belongs to one revision and one access scope. Never persist private
// media URLs or playback state beyond the lifetime of this application.
export function trackKey(track: PreviewTrack) {
  return [track.viewerId ?? 'public', track.id, track.revision, track.src].join(':');
}

function createSession() {
  const track = shallowRef<PreviewTrack | null>(null);
  const player = shallowRef<InstanceType<typeof AudioPlayer> | null>(null);
  const gameTrack = shallowRef<PreviewTrack | null>(null);
  const matches = (song?: PreviewTrack | null) =>
    !!song && !!track.value && trackKey(song) === trackKey(track.value);
  const smooth = computed(() => matches(gameTrack.value));

  function close() {
    player.value?.pause();
    track.value = null;
  }

  function offer(song: PreviewTrack) {
    if (!track.value || !player.value?.engaged) track.value = song;
  }

  function release(song: PreviewTrack) {
    if (matches(song) && !player.value?.engaged) close();
  }

  async function toggle(song: PreviewTrack) {
    if (!matches(song)) {
      track.value = song;
      await nextTick();
    }
    if (matches(song)) await player.value?.toggle();
  }

  async function seek(song: PreviewTrack, seconds: number) {
    if (!matches(song)) {
      track.value = song;
      await nextTick();
    }
    if (matches(song)) player.value?.seekTo(seconds);
  }

  return { track, player, gameTrack, smooth, matches, close, offer, release, toggle, seek };
}

const sessionKey: InjectionKey<ReturnType<typeof createSession>> = Symbol('chart-preview');

export function providePreview() {
  const session = createSession();
  provide(sessionKey, session);
  return session;
}

export function usePreview() {
  const session = inject(sessionKey);
  if (!session) throw new Error('Missing app preview session');
  return session;
}
