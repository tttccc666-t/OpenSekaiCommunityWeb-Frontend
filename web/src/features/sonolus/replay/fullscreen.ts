// SPDX-License-Identifier: AGPL-3.0-only
import { onBeforeUnmount, onMounted, ref, watch, type Ref } from 'vue';

type WebKitDocument = Document & {
  webkitFullscreenElement?: Element | null;
  webkitExitFullscreen?: () => void;
};
type WebKitSurface = HTMLElement & { webkitRequestFullscreen?: () => void };

// The stage is a group of canvases, not a <video>. Keep the in-page mode
// usable even if the host only supports video fullscreen or rejects a request.
export function useReplayFullscreen(surface: Ref<HTMLElement | undefined>) {
  const expanded = ref(false);
  const doc = document as WebKitDocument;
  const current = () => doc.fullscreenElement ?? doc.webkitFullscreenElement;
  let native = false;

  function exitNative() {
    if (!surface.value || current() !== surface.value) return;
    try {
      const exit = doc.exitFullscreen ?? doc.webkitExitFullscreen;
      void Promise.resolve(exit?.call(doc)).catch(() => {});
    } catch {
      // WebKit may already be leaving fullscreen.
    }
  }
  function close() {
    expanded.value = false;
    exitNative();
  }
  function change() {
    if (surface.value && current() === surface.value) {
      native = true;
      if (!expanded.value) exitNative(); // closed before the request completed
    } else if (native) {
      native = false;
      expanded.value = false;
    }
  }
  function toggleFullscreen() {
    if (expanded.value) return close();
    const el: WebKitSurface | undefined = surface.value;
    if (!el) return;
    expanded.value = true;
    try {
      // Must be called directly in the tap, before awaiting a render.
      const request = el.requestFullscreen ?? el.webkitRequestFullscreen;
      void Promise.resolve(request?.call(el)).catch(() => {});
    } catch {
      // Keep the same controls in the viewport-sized fallback.
    }
  }
  watch(
    expanded,
    (open, _, cleanup) => {
      if (!open) return;
      const root = doc.documentElement.style;
      const body = doc.body.style;
      const prev = [root.overflow, body.overflow];
      root.overflow = body.overflow = 'hidden';
      cleanup(() => {
        [root.overflow, body.overflow] = prev;
      });
    },
    { flush: 'sync' },
  );
  const events = ['fullscreenchange', 'webkitfullscreenchange'];
  onMounted(() => events.forEach((e) => doc.addEventListener(e, change)));
  onBeforeUnmount(() => {
    events.forEach((e) => doc.removeEventListener(e, change));
    close();
  });
  return { expanded, toggleFullscreen, close };
}
