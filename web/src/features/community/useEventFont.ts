import { ref, watch } from 'vue';
import { eventFontUrl } from './eventDesign';

const limit = 12 * 1024 * 1024;
let serial = 0;

// Only this event's versioned resource or the administrator's local file.
// A fresh, internal family name prevents cross-event cache/name collisions.
export function useEventFont(source: () => File | string | undefined) {
  const family = ref<string>();
  const failed = ref(false);
  watch(
    source,
    async (file, _, cleanup) => {
      family.value = undefined;
      failed.value = false;
      if (!file) return;
      const controller = new AbortController();
      const { signal } = controller;
      let face: FontFace | undefined;
      cleanup(() => {
        controller.abort();
        if (face) document.fonts.delete(face);
      });
      try {
        let data: ArrayBuffer;
        if (typeof file === 'string') {
          if (!eventFontUrl(file)) throw new Error();
          const response = await fetch(file, {
            signal,
            credentials: 'same-origin',
            redirect: 'error',
          });
          if (!response.ok || Number(response.headers.get('Content-Length')) > limit)
            throw new Error();
          data = await response.arrayBuffer();
        } else data = await file.arrayBuffer();
        if (signal.aborted) return;
        if (!data.byteLength || data.byteLength > limit) throw new Error();
        const name = 'OpenSekaiEvent' + ++serial;
        const loaded = await new FontFace(name, data).load();
        if (signal.aborted) return;
        document.fonts.add(loaded);
        face = loaded;
        family.value = name;
      } catch {
        if (!signal.aborted) failed.value = true;
      }
    },
    { immediate: true },
  );
  return { family, failed };
}
