<script setup lang="ts">
import { tr } from '../../i18n';
import { computed } from 'vue';
import AppIcon from '../../components/AppIcon.vue';
import type { EventTrack } from './eventProfile';
const props = defineProps<{
  id: number;
  songs: string[];
  tracks: EventTrack[];
  canSubmit: boolean;
}>();
const rows = computed(() =>
  props.songs.map((title) => ({ title, ...props.tracks.find((t) => t.title === title) })),
);
let current: HTMLAudioElement | undefined;
function play(event: Event) {
  if (current !== event.target) current?.pause();
  current = event.target as HTMLAudioElement;
}
</script>
<template>
  <section class="event-soundtrack" :aria-label="tr('限定曲目')">
    <h2><AppIcon name="music" :size="20" />{{ tr('限定曲目') }}</h2>
    <article v-for="(row, index) in rows" :key="row.title">
      <div class="track-identity">
        <img v-if="row.coverUrl" :src="row.coverUrl" loading="lazy" alt="" />
        <span v-else>{{ String(index + 1).padStart(2, '0') }}</span>
        <div>
          <h3>{{ row.title }}</h3>
          <div class="track-links">
            <a
              v-if="row.audioUrl"
              :href="row.audioUrl + '&download=1'"
              :download="row.title + '.' + row.audioExt"
              ><AppIcon name="download" :size="15" />{{ tr('下载音频') }}</a
            >
            <a
              v-if="row.coverUrl"
              :href="row.coverUrl + '&download=1'"
              :download="row.title + '.' + row.coverExt"
              ><AppIcon name="download" :size="15" />{{ tr('下载封面') }}</a
            >
          </div>
        </div>
      </div>
      <audio
        v-if="row.audioUrl"
        :src="row.audioUrl"
        :aria-label="tr('试听') + ' · ' + row.title"
        controls
        preload="none"
        @play="play"
      />
      <RouterLink
        v-if="canSubmit && (row.audioUrl || row.coverUrl)"
        class="track-upload"
        :to="{ path: '/upload', query: { event: id, song: row.title } }"
        ><AppIcon name="upload" :size="17" />{{ tr('带入投稿') }}</RouterLink
      >
    </article>
  </section>
</template>
<style scoped>
.event-soundtrack {
  margin-block: 24px 32px;
  container-type: inline-size;
}
.event-soundtrack h2,
.track-identity,
.track-links,
article {
  display: flex;
  align-items: center;
  gap: 14px;
}
.event-soundtrack h2 {
  font-size: 1.25rem;
  gap: 9px;
  margin: 0 0 12px;
}
article {
  padding-block: 16px;
  border-top: 1px solid color-mix(in srgb, currentColor 18%, transparent);
  flex-wrap: wrap;
  gap: 14px 22px;
}
.track-identity {
  flex: 1 1 15rem;
  overflow-wrap: anywhere;
  min-width: 0;
}
.track-identity h3 {
  margin: 0;
  font-size: 1.1rem;
}
.track-identity :is(span, img) {
  border-radius: 12px;
  width: 72px;
  height: 72px;
  object-fit: cover;
  flex: none;
  background: color-mix(in srgb, currentColor 10%, transparent);
  display: grid;
  place-items: center;
  font-weight: bold;
  font-size: 1.5rem;
}
.track-links {
  flex-wrap: wrap;
  margin-top: 5px;
  gap: 4px 16px;
}
a {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 5px;
  min-height: 32px;
  color: inherit;
  font-size: 0.9rem;
}
a:hover {
  text-decoration: underline;
}
.track-upload {
  min-height: 42px;
  background: var(--color-primary);
  color: var(--color-primary-content);
  padding: 8px 16px;
  font-weight: bold;
  border-radius: 100px;
}
audio {
  width: clamp(14rem, 34%, 24rem);
  max-width: 100%;
  height: 40px;
}
@container (width < 700px) {
  .track-identity {
    flex-basis: 100%;
  }
  audio {
    flex: 1 1 210px;
  }
  .track-upload {
    flex: 1 1 auto;
  }
}
</style>
