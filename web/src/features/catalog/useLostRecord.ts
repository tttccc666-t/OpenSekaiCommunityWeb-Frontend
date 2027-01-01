import { computed, onScopeDispose, ref, watch } from 'vue';
import { useRoute } from 'vue-router';
import { useAccount } from '../account/useAccount';
import { chartTrack, usePreview } from '../charts/previewSession';
import { useChart } from '../charts/useChart';
import { tourOpen } from '../tour/tour';
import { earnBadge, isLostChart, lostBusy, lostDraw, lostTitle } from './lost67';
import type { CatalogFilter } from './types';

export function useLostRecord() {
  const route = useRoute();
  const account = useAccount();
  const preview = usePreview();
  const fixture = useChart();
  const forced = computed(() => route.query.lost === '67');
  const card = computed(() =>
    isLostChart(fixture.result.value) ? fixture.result.value!.chart : null,
  );
  const owns = computed(() => preview.track.value?.onEnded === overrun);
  const active = ref(false);
  const corrupt = ref(0);
  const unavailable = ref(false);
  const toast = ref<'local' | 'account' | 'session' | null>(null);
  let earned: ReturnType<typeof earnBadge> | undefined;
  let generation = 0;
  let timer: ReturnType<typeof setTimeout>;

  function overrun() {
    if (!owns.value || !card.value) return;
    if (
      route.path !== '/' ||
      document.hidden ||
      tourOpen.value ||
      document.querySelector('dialog[open]')
    ) {
      reset();
      return;
    }
    active.value = true;
    preview.close();
  }

  function listen() {
    const data = fixture.result.value;
    const song = card.value && data && chartTrack(data);
    if (!song || active.value) return;
    // A previous listen on the detail page is a normal track, never an armed one.
    if (preview.matches(song) && !owns.value) preview.close();
    void preview.toggle({
      ...song,
      author: 'loadtest',
      scoreTitle: lostTitle,
      startSec: 0,
      cover: null,
      onEnded: overrun,
    });
  }

  function stop() {
    if (owns.value) preview.close();
  }
  function reset() {
    ++generation;
    clearTimeout(timer);
    toast.value = null;
    earned = undefined;
    active.value = false;
    corrupt.value = 0;
    unavailable.value = false;
    stop();
    fixture.reset();
  }
  async function draw(filter: CatalogFilter, guaranteed: boolean) {
    reset();
    if (!guaranteed && !lostDraw(filter)) return;
    const current = generation;
    await fixture.load(67);
    if (current === generation) unavailable.value = guaranteed && !card.value;
  }
  function reveal() {
    if (!active.value || earned) return;
    const session = account.session.value;
    earned = earnBadge(session?.user?.id, session?.csrf);
  }
  async function finish() {
    if (!active.value) return;
    const award = earned;
    reset();
    const current = generation;
    if (!award) return;
    const result = await award;
    if (current !== generation) return;
    toast.value = result;
    timer = setTimeout(() => {
      toast.value = null;
    }, 4200);
  }
  function escape(event: KeyboardEvent) {
    if (event.key === 'Escape') stop();
  }
  function background() {
    if (document.hidden) {
      if (active.value) reset();
      else stop();
    }
  }
  watch([owns, active], ([playing, showing], _, cleanup) => {
    lostBusy.value = playing || showing;
    if (!lostBusy.value) return;
    window.addEventListener('keydown', escape);
    document.addEventListener('visibilitychange', background);
    cleanup(() => {
      window.removeEventListener('keydown', escape);
      document.removeEventListener('visibilitychange', background);
      lostBusy.value = false;
    });
  });
  watch(
    () => account.session.value?.user?.id,
    (id, previous) => {
      if (previous != null && id !== previous) reset();
    },
  );
  onScopeDispose(reset);
  return {
    forced,
    card,
    active,
    corrupt,
    unavailable,
    toast,
    pending: fixture.pending,
    draw,
    stop,
    listen,
    reveal,
    finish,
  };
}
