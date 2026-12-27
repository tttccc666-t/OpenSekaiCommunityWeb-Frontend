// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest';
import { createApp, h, ref } from 'vue';
import { useReplayFullscreen } from './fullscreen';

afterEach(() => {
  document.body.style.overflow = '';
  document.documentElement.style.overflow = '';
  vi.restoreAllMocks();
});

function fixture() {
  const surface = ref<HTMLElement>();
  let mode!: ReturnType<typeof useReplayFullscreen>;
  const app = createApp({
    setup() {
      mode = useReplayFullscreen(surface);
      return () => h('div', { ref: surface });
    },
  });
  app.mount(document.createElement('div'));
  return { el: surface.value!, mode, unmount: () => app.unmount() };
}
it('keeps in-page fullscreen after denial and restores scroll styles on exit and unmount', async () => {
  document.body.style.overflow = 'auto';
  const { mode, el, unmount } = fixture();
  el.requestFullscreen = vi.fn().mockRejectedValue(new Error('user denied'));
  mode.toggleFullscreen();
  await Promise.resolve();
  expect(el.requestFullscreen).toHaveBeenCalledOnce();
  expect(mode.expanded.value).toBe(true);
  expect(document.body.style.overflow).toBe('hidden');
  mode.toggleFullscreen();
  expect(document.body.style.overflow).toBe('auto');
  mode.toggleFullscreen();
  unmount();
  expect(document.body.style.overflow).toBe('auto');
  expect(document.documentElement.style.overflow).toBe('');
});
it.each(['standard', 'webkit'])(
  'follows %s native exits and never exits someone else’s fullscreen',
  (variant) => {
    const { mode, el, unmount } = fixture();
    const standard = variant === 'standard';
    const key = standard ? 'fullscreenElement' : 'webkitFullscreenElement';
    const exit = standard ? 'exitFullscreen' : 'webkitExitFullscreen';
    const name = standard ? 'fullscreenchange' : 'webkitfullscreenchange';
    const change = (value: Element | null) => {
      Object.defineProperty(document, key, { configurable: true, value });
      document.dispatchEvent(new Event(name));
    };
    const leave = vi.fn(() => change(null));
    Object.defineProperty(document, exit, { configurable: true, value: leave });
    Object.defineProperty(el, standard ? 'requestFullscreen' : 'webkitRequestFullscreen', {
      value: () => change(el),
    });
    try {
      mode.toggleFullscreen();
      expect(mode.expanded.value).toBe(true);
      change(null);
      expect(mode.expanded.value).toBe(false);
      mode.toggleFullscreen();
      mode.close();
      expect(leave).toHaveBeenCalledOnce();
      change(document.body);
      mode.close();
      expect(leave).toHaveBeenCalledOnce();
    } finally {
      unmount();
      Reflect.deleteProperty(document, key);
      Reflect.deleteProperty(document, exit);
    }
  },
);
