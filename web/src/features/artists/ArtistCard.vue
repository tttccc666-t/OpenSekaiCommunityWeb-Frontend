<script setup lang="ts">
import { tr } from '../../i18n';

import { vGlassPanel } from '../glass/glassPanel';
import { ref, watch } from 'vue';
import PublicAvatar from '../../components/PublicAvatar.vue';
import type { PublicArtist } from './types';
const props = defineProps<{ artist: PublicArtist }>();
const failedBanner = ref(false);
watch(
  () => props.artist.bannerUrl,
  () => {
    failedBanner.value = false;
  },
);
</script>
<template>
  <article v-glass-panel class="artist-card">
    <RouterLink
      :to="{ path: '/artist', query: { id: String(artist.id) } }"
      class="artist-card-link"
      :aria-label="tr('查看谱师 {0} 的主页', artist.username)"
    >
      <div
        class="artist-card-banner"
        :class="{ 'without-banner': !artist.bannerUrl || failedBanner }"
      >
        <img
          v-if="artist.bannerUrl && !failedBanner"
          :src="artist.bannerUrl"
          alt=""
          loading="lazy"
          decoding="async"
          @error="failedBanner = true"
        />
      </div>
      <div class="artist-card-content">
        <div class="artist-card-identity">
          <PublicAvatar
            :url="artist.avatarUrl"
            :verification="artist.verificationType"
            :size="54"
          />
          <div class="artist-card-name">
            <h3 :title="artist.username">{{ artist.username }}</h3>
          </div>
        </div>
        <p class="artist-card-bio">{{ artist.bio || tr('这位谱师还没有填写简介。') }}</p>
        <div class="artist-card-stats">
          <span>{{ artist.chartCount }} {{ tr('个公开谱面') }}</span
          ><span>{{ artist.followersCount }} {{ tr('位关注者') }}</span>
        </div>
      </div>
    </RouterLink>
  </article>
</template>
<style scoped>
.artist-card {
  min-width: 0;
  border: 1px solid var(--color-base-300);
  border-radius: 12px;
  overflow: hidden;
  background: var(--color-base-100);
  transition:
    border-color 0.16s,
    transform 0.16s;
}
.artist-card:hover {
  border-color: color-mix(in srgb, var(--color-primary) 50%, var(--color-base-300));
  transform: translateY(-2px);
}
.artist-card-link {
  display: block;
  height: 100%;
  color: inherit;
}
.artist-card-banner {
  height: 96px;
  background: var(--color-secondary);
  overflow: hidden;
}
.artist-card-banner img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}
.artist-card-banner.without-banner {
  height: 20px;
}
.artist-card-content {
  padding: 18px;
}
.artist-card-identity {
  display: flex;
  align-items: center;
  gap: 12px;
  min-width: 0;
}
.artist-card-name {
  display: flex;
  align-items: center;
  gap: 7px;
  min-width: 0;
}
.artist-card-name h3 {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: 1rem;
}
.artist-card-bio {
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  min-height: 42px;
  overflow: hidden;
  overflow-wrap: anywhere;
  margin: 14px 0 18px;
  color: color-mix(in srgb, var(--color-base-content) 65%, transparent);
  font-size: 0.75rem;
}
.artist-card-stats {
  display: flex;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 4px 14px;
  font-size: 0.6875rem;
  color: color-mix(in srgb, var(--color-base-content) 65%, transparent);
}
.tablet-layout .artist-card {
  border-radius: var(--radius-panel);
}
.tablet-layout .artist-card-identity {
  gap: 10px;
}
html[data-surface='glass'] .artist-card {
  overflow: visible;
  border-radius: var(--radius-floating);
}
.tablet-layout .artist-card-link,
html[data-surface='glass'] .artist-card-link {
  display: flex;
  flex-direction: column;
  border-radius: inherit;
}
html[data-surface='glass'] .artist-card-banner {
  margin: 10px 10px 0;
  border-radius: calc(var(--radius-floating) - 10px);
}
html[data-surface='glass'] .artist-card-banner.without-banner {
  display: none;
}
.tablet-layout .artist-card-content,
html[data-surface='glass'] .artist-card-content {
  flex: 1;
  display: flex;
  flex-direction: column;
  padding: var(--card-padding, 16px);
}
html[data-surface='glass'] .artist-card-content {
  justify-content: center;
  padding: var(--card-padding, 18px) 18px;
}
/* Centre the profile itself when no artwork is available, including when
   the neighbouring artist's banner makes this row taller. */
html[data-surface='glass'] .without-banner + .artist-card-content .artist-card-identity {
  flex: 1;
  justify-content: center;
  flex-direction: column;
  gap: 8px;
}
html[data-surface='glass'] .artist-card-name {
  max-width: 100%;
}
html[data-surface='glass'] .artist-card-name h3 {
  font-size: 1.0625rem;
  font-weight: 700;
}
html[data-surface='glass'] .artist-card :is(.artist-card-bio, .artist-card-stats) {
  color: color-mix(in srgb, var(--color-base-content) 83%, transparent);
}
.tablet-layout .artist-card-bio,
html[data-surface='glass'] .artist-card-bio {
  font-size: 0.8125rem;
  line-height: 1.6;
  min-height: 3.2em;
  margin-block: var(--card-subtitle-gap, 12px);
}
.tablet-layout .artist-card-stats,
html[data-surface='glass'] .artist-card-stats {
  border-top: 1px solid var(--surface-border);
  padding-top: 10px;
  margin-top: auto;
  font-size: 0.75rem;
  font-variant-numeric: tabular-nums;
}
@media (prefers-reduced-motion: reduce) {
  .artist-card {
    transition: none;
  }
  .artist-card:hover {
    transform: none;
  }
}
</style>
