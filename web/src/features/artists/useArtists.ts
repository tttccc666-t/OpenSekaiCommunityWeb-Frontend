import { tr } from '../../i18n';
import { onScopeDispose, ref, shallowRef } from 'vue';
import { readJson, RequestError } from '../../lib/http';
import { parseArtistPage, parseArtistsPage } from './contract';

function usePublicResource<T>(
  endpoint: string,
  parse: (value: unknown) => T,
  identity?: (query: Record<string, string>) => string,
) {
  const result = shallowRef<T | null>(null);
  const pending = ref(false);
  const error = ref('');
  let controller: AbortController | undefined;
  let generation = 0;
  let disposed = false;
  let currentIdentity: string | undefined;

  function reset() {
    generation++;
    controller?.abort();
    result.value = null;
    pending.value = false;
    error.value = '';
    currentIdentity = undefined;
  }

  async function load(query: Record<string, string>) {
    if (disposed) return;
    controller?.abort();
    controller = new AbortController();
    const current = ++generation;
    const signal = controller.signal;
    pending.value = true;
    const nextIdentity = identity?.(query);
    if (!identity || currentIdentity !== nextIdentity) result.value = null;
    currentIdentity = nextIdentity;
    error.value = '';
    try {
      const response = await readJson<unknown>(`${endpoint}?${new URLSearchParams(query)}`, signal);
      const data = parse(response);
      if (current === generation) result.value = data;
    } catch (reason) {
      if (current === generation && !signal.aborted) {
        error.value =
          reason instanceof RequestError ||
          (reason instanceof Error && /格式异常/.test(reason.message))
            ? reason.message
            : tr('暂时无法加载谱师信息，请稍后重试。');
      }
    } finally {
      if (current === generation) pending.value = false;
    }
  }

  onScopeDispose(() => {
    disposed = true;
    generation++;
    controller?.abort();
    pending.value = false;
  });
  return { result, pending, error, load, reset };
}

export const useArtists = () => usePublicResource('/web-api/artists.php', parseArtistsPage);
export const useArtist = () =>
  usePublicResource('/web-api/artist.php', parseArtistPage, (query) => query.id ?? '');
