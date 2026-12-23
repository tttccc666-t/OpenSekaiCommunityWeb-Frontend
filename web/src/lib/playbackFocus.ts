import { inject, onBeforeUnmount, provide, type InjectionKey } from 'vue';

type Owner = { pause(): void };
const key: InjectionKey<{ current?: Owner }> = Symbol('playback-focus');

// Keep independent Vue apps isolated. Browsing does not interrupt a preview;
// only another player actually starting playback can take over.
export function providePlaybackFocus() {
  provide(key, {});
}

export function usePlaybackFocus(pause: () => void) {
  const focus = inject(key, null);
  const owner = { pause };
  function claim() {
    if (!focus || focus.current === owner) return;
    focus.current?.pause();
    focus.current = owner;
  }
  function release() {
    if (focus?.current === owner) focus.current = undefined;
  }
  onBeforeUnmount(release);
  return { claim, release };
}
