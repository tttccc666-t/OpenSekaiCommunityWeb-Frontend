import { computed, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { listQuery, pageNumber, parseListFilter } from './query';
import { useCommunity } from './useCommunity';

export function useCommunityList<K extends 'announcements' | 'events' | 'friends' | 'sponsors'>(
  resource: K,
) {
  const route = useRoute();
  const router = useRouter();
  const filter = ref(parseListFilter(route.query));
  const content = useCommunity(resource);
  const page = computed(() => content.result.value?.page ?? pageNumber(route.query.page));
  const pages = computed(() => content.result.value?.pages ?? 1);
  function refresh() {
    return content.load(
      listQuery(resource, parseListFilter(route.query), pageNumber(route.query.page)),
    );
  }
  function apply() {
    const next = listQuery(resource, filter.value);
    if (
      JSON.stringify(next) ===
      JSON.stringify(
        listQuery(resource, parseListFilter(route.query), pageNumber(route.query.page)),
      )
    )
      void refresh();
    else void router.push({ path: `/${resource}`, query: next });
  }
  function go(target: number) {
    void router.push({
      path: `/${resource}`,
      query: listQuery(resource, parseListFilter(route.query), target),
    });
  }
  watch(
    () => route.query,
    () => {
      filter.value = parseListFilter(route.query);
      void refresh();
    },
    { immediate: true },
  );
  return { filter, content, page, pages, refresh, apply, go };
}
