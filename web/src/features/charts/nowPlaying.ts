// Keep a public track's identity separate from the <audio> source. The latter may
// carry an authenticated URL, and must never be used for lock-screen artwork.
export type NowPlayingTrack = { title: string; author: string; cover: string | null };

function artwork(cover: string | null): MediaImage[] {
  if (!cover || !/^\/web-api\/cover\.php\?id=\d+(?:&v=\d+)?$/.test(cover)) return [];
  return [{ src: new URL(cover, location.origin).href }];
}

function attempt(write: () => void) {
  // Safari, in-app browsers and embedded views can implement just part of the API.
  // Failure of a single operation must never interrupt playback or other actions.
  try {
    write();
  } catch {
    /* unavailable in this context */
  }
}

export function createNowPlaying(controls: {
  play: () => void;
  pause: () => void;
  seek: (time: number) => void;
  skip: (offset: number) => void;
}) {
  let session: MediaSession | undefined;
  let lastPosition = -Infinity;
  let lastDuration: number | null = null;
  let lastState: MediaSessionPlaybackState = 'none';
  const actions: Partial<Record<MediaSessionAction, MediaSessionActionHandler>> = {
    play: controls.play,
    pause: controls.pause,
    seekto: ({ seekTime }) => {
      if (seekTime != null) controls.seek(seekTime);
    },
    seekbackward: ({ seekOffset }) => controls.skip(-(seekOffset ?? 10)),
    seekforward: ({ seekOffset }) => controls.skip(seekOffset ?? 10),
  };

  function identify(track: NowPlayingTrack | null) {
    const target = session;
    if (!target) return;
    const title = track?.title.trim() || 'OpenSekai';
    const artist = track?.author.trim() || '';
    attempt(() => {
      try {
        target.metadata = new MediaMetadata({
          title,
          artist,
          artwork: artwork(track?.cover ?? null),
        });
      } catch {
        target.metadata = new MediaMetadata({ title, artist });
      }
    });
  }
  function claim(track: NowPlayingTrack | null) {
    if (session) return;
    try {
      session = navigator.mediaSession;
    } catch {
      return;
    }
    const target = session;
    if (!target) return;
    identify(track);
    for (const key of Object.keys(actions) as MediaSessionAction[]) {
      attempt(() =>
        target.setActionHandler(key, (details) => {
          if (session === target) actions[key]?.(details);
        }),
      );
    }
  }

  function sync(media: HTMLMediaElement, duration: number | null, running: boolean, force = false) {
    const target = session;
    if (!target) return;
    const state = running ? 'playing' : 'paused';
    if (lastState !== state) {
      lastState = state;
      force = true;
      attempt(() => {
        target.playbackState = state;
      });
    }
    if (typeof target.setPositionState !== 'function') return;
    if (duration === null || !Number.isFinite(duration) || duration <= 0) {
      if (lastDuration !== null) attempt(() => target.setPositionState());
      lastDuration = null;
      return;
    }
    const position = Math.max(0, Math.min(duration, media.currentTime));
    if (!Number.isFinite(position)) return;
    if (!force && duration === lastDuration && Math.abs(position - lastPosition) < 1) return;
    lastDuration = duration;
    lastPosition = position;
    const playbackRate = media.playbackRate || 1;
    attempt(() => target.setPositionState({ duration, position, playbackRate }));
  }
  function clear() {
    const target = session;
    if (!target) return;
    session = undefined;
    for (const key of Object.keys(actions) as MediaSessionAction[]) {
      attempt(() => target.setActionHandler(key, null));
    }
    lastState = 'none';
    lastPosition = -Infinity;
    lastDuration = null;
    attempt(() => target.setPositionState?.());
    attempt(() => {
      target.playbackState = 'none';
    });
    attempt(() => {
      target.metadata = null;
    });
  }
  return { claim, identify, sync, clear };
}
