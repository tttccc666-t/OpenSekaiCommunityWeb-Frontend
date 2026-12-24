<script setup lang="ts">
import UiButton from '../../components/UiButton.vue';
import UiLink from '../../components/UiLink.vue';

import { computed, reactive, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import AppIcon from '../../components/AppIcon.vue';
import PublicAvatar from '../../components/PublicAvatar.vue';
import GlisseControl from '../glass/GlisseControl.vue';
import { surfaceStyle } from '../../lib/preferences';
import ChartCard from '../catalog/ChartCard.vue';
import ArtistPagination from './ArtistPagination.vue';
import {
  artistChartsQuery,
  artistIdFromQuery,
  memberDays,
  pageFromQuery,
  parseArtistChartsFilter,
} from './query';
import { useArtist } from './useArtists';
import FollowArtistButton from '../social/FollowArtistButton.vue';

const route = useRoute();
const router = useRouter();
const profile = useArtist();
const filter = reactive(parseArtistChartsFilter(route.query));
const artistId = computed(() => artistIdFromQuery(route.query.id));
const artist = computed(() => profile.result.value?.artist);
const charts = computed(() => profile.result.value?.charts);
const page = computed(() => charts.value?.page ?? pageFromQuery(route.query.page));
const days = computed(() => (artist.value ? memberDays(artist.value.createdAt) : null));
const failedBanner = ref(false);
const banner = computed(() =>
  !profile.error.value && !failedBanner.value ? artist.value?.bannerUrl : undefined,
);
const followersOverride = ref<number | null>(null);
watch(artistId, () => {
  followersOverride.value = null;
});
const verificationLabel = computed(() =>
  artist.value?.verificationType === 'yellow'
    ? '黄 V 认证'
    : artist.value?.verificationType === 'blue'
      ? '蓝 V 认证'
      : '',
);

async function refresh() {
  if (artistId.value === null) {
    profile.reset();
    return;
  }
  await profile.load(
    artistChartsQuery(
      artistId.value,
      parseArtistChartsFilter(route.query),
      pageFromQuery(route.query.page),
    ),
  );
}
function apply() {
  if (artistId.value === null) return;
  const next = artistChartsQuery(artistId.value, filter);
  if (
    JSON.stringify(next) ===
    JSON.stringify(
      artistChartsQuery(
        artistId.value,
        parseArtistChartsFilter(route.query),
        pageFromQuery(route.query.page),
      ),
    )
  )
    void refresh();
  else void router.push({ path: '/artist', query: next });
}
function go(target: number) {
  if (artistId.value !== null)
    void router.push({
      path: '/artist',
      query: artistChartsQuery(artistId.value, parseArtistChartsFilter(route.query), target),
    });
}
watch(
  () => route.query,
  () => {
    Object.assign(filter, parseArtistChartsFilter(route.query));
    void refresh();
  },
  { immediate: true },
);
watch(
  () => artist.value?.bannerUrl,
  () => {
    failedBanner.value = false;
  },
);
</script>
<template>
  <div v-if="banner" class="artist-profile-banner" aria-hidden="true">
    <img
      :key="banner"
      :src="banner"
      alt=""
      fetchpriority="high"
      decoding="async"
      @error="failedBanner = true"
    />
  </div>
  <div class="artist-back">
    <RouterLink to="/artists"
      ><AppIcon name="arrow" class="rotate-arrow" :size="15" />返回谱师列表</RouterLink
    >
  </div>
  <div v-if="artistId === null" class="error-state" role="alert">
    <AppIcon name="users" :size="32" />
    <h1>无法打开谱师主页</h1>
    <p>链接中的谱师编号无效，请从谱师列表重新选择。</p>
    <UiLink variant="filled" class="btn btn-primary" to="/artists">浏览社区谱师</UiLink>
  </div>
  <div v-else-if="profile.error.value" class="error-state" role="alert">
    <AppIcon name="info" :size="32" />
    <h1>暂时无法打开谱师主页</h1>
    <p>{{ profile.error.value }}</p>
    <UiButton class="btn btn-outline" @click="refresh">重新加载</UiButton>
  </div>
  <div
    v-else-if="profile.pending.value && !artist"
    class="loading-row"
    role="status"
    aria-busy="true"
  >
    <span class="loading loading-spinner" />
    <h1>谱师主页</h1>
    <p>正在加载公开资料与谱面…</p>
  </div>
  <template v-else-if="artist && charts">
    <section class="artist-profile" aria-labelledby="artist-name">
      <div class="artist-profile-content">
        <div class="artist-profile-identity">
          <PublicAvatar
            :url="artist.avatarUrl"
            :verification="artist.verificationType"
            :size="88"
          />
          <div class="artist-profile-name">
            <h1 id="artist-name">{{ artist.username }}</h1>
            <FollowArtistButton :artist-id="artist.id" @updated="followersOverride = $event" />
            <p v-if="verificationLabel" class="artist-profile-verification">
              {{ verificationLabel
              }}<span v-if="artist.verificationDescription">
                · {{ artist.verificationDescription }}</span
              >
            </p>
            <p v-if="days !== null" class="artist-membership">
              <time :datetime="artist.createdAt.replace(' ', 'T')">加入社区 {{ days }} 天</time>
            </p>
          </div>
        </div>
        <p class="artist-profile-bio">{{ artist.bio || '这位谱师还没有填写简介。' }}</p>
        <div class="artist-profile-bottom">
          <dl class="artist-profile-stats">
            <div>
              <dt>公开谱面</dt>
              <dd>{{ artist.chartCount }}</dd>
            </div>
            <div>
              <dt>关注者</dt>
              <dd>{{ followersOverride ?? artist.followersCount }}</dd>
            </div>
          </dl>
          <UiLink class="btn btn-outline btn-sm" :href="`/web-api/feed.php?artist=${artist.id}`"
            ><AppIcon name="rss" :size="16" />RSS 订阅谱面更新</UiLink
          >
        </div>
      </div>
    </section>
    <section
      class="artist-works"
      aria-labelledby="artist-charts-title"
      :aria-busy="profile.pending.value"
    >
      <div class="section-heading">
        <h2 id="artist-charts-title">
          {{ parseArtistChartsFilter(route.query).q ? '谱面搜索结果' : '公开谱面' }}
        </h2>
        <span class="result-count" role="status">{{ charts.total }} 个谱面</span>
      </div>
      <form class="artist-chart-filters" @submit.prevent="apply">
        <GlisseControl
          v-if="surfaceStyle === 'glass'"
          v-model="filter.q"
          kind="search"
          class="artist-glass-search"
          label="搜索这位谱师的公开谱面"
          placeholder="搜索这位谱师的曲名、简介或 #标签"
          :max-length="100"
        />
        <label v-else class="search-field input"
          ><AppIcon name="search" /><input
            v-model="filter.q"
            type="search"
            maxlength="100"
            placeholder="搜索这位谱师的曲名、简介或 #标签"
            aria-label="搜索这位谱师的公开谱面" /></label
        ><label class="filter-field"
          ><span>排序</span
          ><GlisseControl
            v-if="surfaceStyle === 'glass'"
            v-model="filter.sort"
            kind="select"
            label="谱面排序"
            :items="[
              { value: 'new', label: '最新发布' },
              { value: 'hot', label: '热度优先' },
              { value: 'rating', label: '评分优先' },
            ]"
          /><select v-else v-model="filter.sort" class="select">
            <option value="new">最新发布</option>
            <option value="hot">热度优先</option>
            <option value="rating">评分优先</option>
          </select></label
        ><UiButton variant="filled" class="btn btn-primary" type="submit"
          ><AppIcon name="search" />搜索谱面</UiButton
        >
      </form>
      <div v-if="charts.items.length" class="chart-grid">
        <ChartCard v-for="chart in charts.items" :key="chart.id" :chart="chart" />
      </div>
      <div v-else class="empty-state">
        <AppIcon name="music" :size="32" />
        <h3>没有匹配的公开谱面</h3>
        <p>试试其他曲名或标签关键词。</p>
      </div>
      <ArtistPagination
        :page="page"
        :pages="charts.pages"
        :pending="profile.pending.value"
        label="谱师作品分页"
        @navigate="go"
      />
    </section>
  </template>
</template>
<style scoped>
.artist-back {
  margin: 0 0 18px;
  color: color-mix(in srgb, var(--color-base-content) 65%, transparent);
  font-size: 0.75rem;
}
.artist-back a {
  display: inline-flex;
  align-items: center;
  gap: 5px;
}
.artist-back a:hover {
  color: var(--color-primary);
}
/* The cover spans the main column, including its gutters, but never the navigation. */
:global(.app-main:has(.artist-profile-banner)) {
  position: relative;
  --artist-cover-height: clamp(236px, 18.5vw, 400px);
}
:global(.app-main:has(.artist-profile-banner) > [role='status']) {
  position: relative;
  z-index: 1;
}
:global(.page-content:has(> .artist-profile-banner)) {
  transform: none;
  transition-property: opacity;
}
.artist-profile-banner {
  position: absolute;
  inset: 0 0 auto;
  height: var(--artist-cover-height);
  pointer-events: none;
  mask-image: linear-gradient(
    to bottom,
    #000 15%,
    rgb(0 0 0 / 88%) 40%,
    rgb(0 0 0 / 36%) 68%,
    rgb(0 0 0 / 7%) 88%,
    transparent
  );
}
.artist-profile-banner img {
  display: block;
  width: 100%;
  height: 100%;
  object-fit: cover;
}
.artist-profile-banner + .artist-back {
  position: relative;
  min-height: calc(var(--artist-cover-height) - 92px);
  margin-bottom: 0;
}
.artist-profile-banner + .artist-back a {
  min-height: 38px;
  padding: 0 15px 0 10px;
  color: white;
  background: rgb(10 12 27 / 58%);
  border-radius: 99px;
  backdrop-filter: blur(14px);
}
.artist-profile-banner + .artist-back a:hover {
  background: rgb(10 12 27 / 78%);
}
.artist-profile {
  position: relative;
  container: artist-profile / inline-size;
  margin-bottom: 32px;
}
.artist-profile-identity .public-avatar {
  box-shadow:
    0 0 0 3px var(--color-base-100),
    0 4px 20px rgb(0 0 0 / 16%);
}
.artist-profile-identity {
  display: flex;
  align-items: start;
  gap: 22px;
  min-width: 0;
}
.artist-profile-name {
  min-width: 0;
}
.artist-profile-name h1 {
  overflow-wrap: anywhere;
  font-size: 1.75rem;
}
.artist-profile-verification,
.artist-membership {
  margin: 4px 0 0;
  font-size: 0.75rem;
  color: color-mix(in srgb, var(--color-base-content) 65%, transparent);
  overflow-wrap: anywhere;
}
.artist-profile-bio {
  margin: 22px 0;
  max-width: 850px;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
  font-size: 0.8125rem;
}
.artist-profile-bottom {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 18px;
  flex-wrap: wrap;
  border-top: 1px solid var(--color-base-300);
  padding-top: 20px;
}
.artist-profile-stats {
  display: flex;
  gap: 34px;
  margin: 0;
}
.artist-profile-stats > div {
  display: flex;
  align-items: baseline;
  flex-direction: column-reverse;
}
.artist-profile-stats dt {
  font-size: 0.6875rem;
  color: color-mix(in srgb, var(--color-base-content) 60%, transparent);
}
.artist-profile-stats dd {
  margin: 0;
  font-size: 1.375rem;
  font-weight: 700;
  line-height: 1.4;
  font-variant-numeric: tabular-nums;
}
.artist-chart-filters {
  display: flex;
  align-items: end;
  flex-wrap: wrap;
  gap: 12px;
  margin: 20px 0 24px;
}
@media (max-width: 560px) {
  :global(.app-main:has(.artist-profile-banner)) {
    --artist-cover-height: clamp(188px, 48vw, 236px);
  }
  .artist-profile-banner + .artist-back {
    min-height: calc(var(--artist-cover-height) - 64px);
  }
  .artist-profile-banner + .artist-back a {
    min-height: 44px;
  }
  .artist-profile-identity {
    gap: 16px;
    align-items: start;
  }
  .artist-profile-name h1 {
    font-size: 1.4375rem;
  }
  .artist-profile-verification,
  .artist-membership {
    font-size: 0.6875rem;
  }
  .artist-profile-stats {
    gap: 26px;
  }
  .artist-chart-filters > .btn {
    flex: 1;
  }
}
.artist-glass-search {
  flex: 1;
  min-width: min(260px, 100%);
}
.artist-glass-search :deep(.lg-input) {
  width: 100%;
  max-width: none;
}
.tablet-layout .artist-back {
  margin-bottom: 10px;
  font-size: 0.875rem;
}
.tablet-layout .artist-back a {
  min-height: 44px;
}
.tablet-layout .artist-profile {
  margin-bottom: 24px;
}
.tablet-layout .artist-profile-identity {
  gap: 16px;
}
.tablet-layout .artist-follow {
  margin-top: 8px;
}
.tablet-layout .artist-profile-bio {
  margin: 16px 0;
  font-size: 0.875rem;
  line-height: 1.65;
}
.tablet-layout .artist-profile-bottom {
  padding-top: 14px;
}
.tablet-layout .artist-profile-bottom .btn {
  min-height: 44px;
}
.tablet-layout .artist-profile-stats dt {
  font-size: 0.8125rem;
}
@container artist-profile (min-width: 720px) {
  .artist-profile-content {
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto;
    column-gap: 24px;
  }
  .artist-profile-content .artist-profile-bio {
    margin-bottom: 0;
  }
  .artist-profile-content .artist-profile-bottom {
    grid-area: 1 / 2 / 3;
    flex-direction: column;
    justify-content: center;
    padding: 0 0 0 24px;
    border-top: 0;
    border-left: 1px solid var(--color-base-300);
  }
}
.tablet-layout .artist-works {
  container: artist-works / inline-size;
}
.tablet-layout .artist-chart-filters {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto auto;
  align-items: center;
  margin-block: 16px 20px;
}
.tablet-layout .filter-field {
  grid-template-columns: auto 9rem;
  align-items: center;
  gap: 8px;
  font-size: 0.8125rem;
}
.tablet-layout .search-field,
.tablet-layout .artist-glass-search {
  width: 100%;
  min-width: 0;
}
.tablet-layout .search-field input {
  font-size: 1rem;
}
@container artist-works (max-width: 660px) {
  .artist-works .artist-chart-filters {
    grid-template-columns: 1fr auto;
    row-gap: 10px;
  }
  .artist-chart-filters > :first-child {
    grid-column: 1 / -1;
  }
  .artist-chart-filters .filter-field {
    justify-content: start;
  }
}
@media (max-width: 560px) {
  .artist-glass-search {
    flex-basis: 100%;
  }
  .artist-glass-search :deep(input) {
    font-size: 1rem;
  }
}
</style>
