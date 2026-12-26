<script setup lang="ts">
import { tr } from '../../i18n';

import { computed, ref, watch } from 'vue';
import AppIcon from '../../components/AppIcon.vue';
import { zoneLabels, type Zone } from '../catalog/types';
import type { ChartDetailData } from './types';

const props = defineProps<{
  title: string;
  subtitle: string;
  cover?: string | null;
  difficulty: string;
  level: number | string;
  zone: string;
  credits: ChartDetailData['detail']['credits'];
}>();
const failed = ref(false);
watch(
  () => props.cover,
  () => {
    failed.value = false;
  },
);
// Older uploads sometimes differ only in punctuation width or whitespace.
const comparable = (s: string) => s.normalize('NFKC').replace(/\s/g, '').toLowerCase();
const secondary = computed(() =>
  comparable(props.title) === comparable(props.subtitle) ? '' : props.subtitle,
);
const zoneName = computed(() =>
  Object.hasOwn(zoneLabels, props.zone) ? zoneLabels[props.zone as Zone] : props.zone,
);
const musicCredits = computed(() => {
  const { lyricist, composer, arranger, singer } = props.credits;
  const grouped = new Map<string, string[]>();
  for (const [role, name] of [
    [tr('作词'), lyricist],
    [tr('作曲'), composer],
    [tr('编曲'), arranger],
    [tr('演唱'), singer],
  ] as const) {
    const value = name.trim();
    if (value) grouped.set(value, [...(grouped.get(value) ?? []), role]);
  }
  return [...grouped].map(([name, roles]) => ({ name, label: roles.join('、') }));
});
</script>
<template>
  <div class="song-frame">
    <header class="chart-detail-header">
      <div class="chart-detail-artwork">
        <img
          v-if="cover && !failed"
          :key="cover"
          :src="cover"
          :alt="tr('{0} 曲绘', title)"
          fetchpriority="high"
          decoding="async"
          @error="failed = true"
        />
        <AppIcon v-else name="music" :size="56" />
      </div>
      <div class="song-meta">
        <div class="song">
          <h1 id="chart-title">{{ title }}</h1>
          <div class="song-subline">
            <p v-if="secondary" class="alternate-title">{{ secondary }}</p>
            <div class="chart-detail-badges">
              <span class="detail-difficulty" :data-difficulty="difficulty"
                >{{ difficulty.toUpperCase() }} · {{ level || '—' }}</span
              >
              <span v-if="zoneName" class="detail-zone" :data-zone="zone">{{ zoneName }}</span>
            </div>
          </div>
        </div>
        <dl v-if="musicCredits.length" class="song-credits">
          <div v-for="credit in musicCredits" :key="credit.name">
            <dt>{{ credit.label }}</dt>
            <dd>{{ credit.name }}</dd>
          </div>
        </dl>
        <div class="song-people"><slot /></div>
        <div class="song-actions"><slot name="actions" /></div>
      </div>
    </header>
  </div>
</template>
<style scoped>
.song-frame {
  container: song / inline-size;
  --song-muted: color-mix(in srgb, var(--color-base-content) 78%, transparent);
}
.chart-detail-header {
  display: grid;
  grid-template-columns: clamp(200px, 22.5cqi, 288px) minmax(0, 1fr);
  gap: clamp(22px, 3cqi, 40px);
  align-items: center;
}
.chart-detail-artwork {
  display: grid;
  place-items: center;
  width: 100%;
  aspect-ratio: 1;
  border-radius: clamp(13px, 1.5cqi, 20px);
  overflow: hidden;
  color: var(--color-primary);
  background: var(--color-secondary);
  box-shadow:
    0 14px 34px rgb(9 8 24 / 14%),
    0 2px 6px rgb(9 8 24 / 10%);
}
.chart-detail-artwork img {
  display: block;
  width: 100%;
  height: 100%;
  object-fit: cover;
}
.song-meta {
  display: grid;
  gap: clamp(14px, 1.55cqi, 22px);
  grid-template-columns: minmax(0, 1fr);
}
.song-meta,
.song,
.song-people,
.song-actions {
  min-width: 0;
  overflow-wrap: anywhere;
}
h1 {
  margin: 0;
  font-size: clamp(1.9rem, 3.5cqi, 2.85rem);
  font-weight: 800;
  line-height: 1.2;
  letter-spacing: -0.025em;
}
.song-subline,
.chart-detail-badges,
.song-credits {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px 14px;
}
.song-subline {
  margin-top: 10px;
}
.alternate-title {
  margin: 0;
  font-size: clamp(1rem, 1.5cqi, 1.22rem);
  font-weight: 500;
  line-height: 1.45;
  color: var(--song-muted);
}
.chart-detail-badges {
  gap: 6px;
}
.detail-difficulty,
.detail-zone {
  display: inline-flex;
  align-items: center;
  border-radius: 5px;
  padding: 3px 8px;
  font-size: 0.75rem;
  font-weight: 700;
  line-height: 1.5;
}
.detail-difficulty {
  color: white;
  background: #8421a6;
}
.detail-difficulty[data-difficulty='easy'] {
  background: #277b48;
}
.detail-difficulty[data-difficulty='normal'] {
  background: #1d69bb;
}
.detail-difficulty[data-difficulty='hard'] {
  background: #966009;
}
.detail-difficulty[data-difficulty='expert'] {
  background: #bd343e;
}
.detail-difficulty[data-difficulty='append'] {
  background: #a72c9b;
}
.detail-zone {
  background: #e0f2e8;
  color: #276445;
}
.detail-zone[data-zone='beginner'] {
  background: #ebe8f5;
  color: #5a5077;
}
.detail-zone[data-zone='abstract'] {
  background: #fff0cf;
  color: #845412;
}

.song-credits {
  align-items: baseline;
  gap: 4px 20px;
  font-size: 0.9375rem;
  line-height: 1.55;
  margin: 0;
}
.song-credits > div {
  display: flex;
  align-items: baseline;
  gap: 8px;
  min-width: 0;
}
.song-credits dt {
  flex: none;
  color: var(--song-muted);
}
.song-credits dd {
  margin: 0;
  font-weight: 630;
}
@container song (max-width: 680px) {
  .chart-detail-header {
    grid-template-columns: clamp(88px, 30cqi, 150px) minmax(0, 1fr);
    gap: 15px;
  }
  .song-meta {
    display: contents;
  }
  .song-credits,
  .song-people,
  .song-actions {
    grid-column: 1/-1;
  }
  h1 {
    font-size: clamp(1.22rem, 5.6cqi, 1.86rem);
    letter-spacing: -0.02em;
  }
  .song-subline {
    margin-top: 5px;
    gap: 8px;
  }
  .alternate-title {
    font-size: 0.94rem;
    flex-basis: 100%;
  }
  .detail-difficulty,
  .detail-zone {
    padding: 3px 6px;
    font-size: 0.6875rem;
  }
  .song-credits {
    font-size: 0.8125rem;
    gap: 3px 14px;
  }
  .song-credits > div {
    gap: 6px;
  }
}
@container song (max-width: 360px) {
  .chart-detail-header {
    gap: 12px;
  }
  .song-credits > div {
    flex-wrap: wrap;
    row-gap: 0;
  }
}
</style>
