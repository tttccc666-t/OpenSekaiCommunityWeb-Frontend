import { tr } from '../../i18n';
import { onScopeDispose, ref, shallowRef } from 'vue';
import { readJson } from '../../lib/http';
import type { CatalogPage } from './types';
import { parseCatalogPage } from './contract';
export function useCatalog() {
  const result = shallowRef<CatalogPage | null>(null);
  const pending = ref(false);
  const error = ref('');
  let controller: AbortController | undefined;
  let generation = 0;
  async function load(query: Record<string, string>) {
    controller?.abort();
    controller = new AbortController();
    const current = ++generation;
    pending.value = true;
    error.value = '';
    try {
      const data = parseCatalogPage(
        await readJson<unknown>(
          `/web-api/catalog.php?${new URLSearchParams(query)}`,
          controller.signal,
        ),
      );
      if (current === generation) result.value = data;
    } catch (reason) {
      if (
        current === generation &&
        !(reason instanceof DOMException && reason.name === 'AbortError')
      ) {
        error.value = reason instanceof Error ? reason.message : tr('暂时无法加载谱面。');
      }
    } finally {
      if (current === generation) pending.value = false;
    }
  }
  onScopeDispose(() => {
    generation++;
    controller?.abort();
  });
  return { result, pending, error, load };
}
