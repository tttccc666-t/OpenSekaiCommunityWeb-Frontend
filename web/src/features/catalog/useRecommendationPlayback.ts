import { tr } from '../../i18n';
import { computed, ref, watch } from 'vue';
import { chartTrack, usePreview } from '../charts/previewSession';
import { useChart } from '../charts/useChart';

// Resolve the media endpoint on demand, without mounting a detail page or
// incrementing its view counter. Only the most recent choice may start audio.
export function useRecommendationPlayback() {
  const preview = usePreview();
  const detail = useChart();
  const loading = ref<number | null>(null);
  const playbackError = ref('');
  const selected = computed(() => {
    const track = preview.track.value;
    return track?.viewerId == null ? track?.id : undefined;
  });
  const playing = computed(() => (preview.player.value?.playing ? selected.value : undefined));

  function cancel() {
    loading.value = null;
    playbackError.value = '';
    detail.reset();
  }
  watch(preview.track, cancel, { flush: 'sync' });

  async function listen(id: number) {
    cancel();
    if (selected.value === id && preview.track.value) {
      await preview.toggle(preview.track.value);
      return;
    }
    loading.value = id;
    await detail.load(id);
    if (loading.value !== id || detail.pending.value) return;
    loading.value = null;
    const data = detail.result.value;
    const song = data && data.chart.id === id && chartTrack(data);
    if (!song) {
      playbackError.value = detail.error.value || tr('这张谱面暂无可用的试听音频。');
      return;
    }
    await preview.toggle(song);
  }
  return { loading, playing, playbackError, listen, cancel };
}
