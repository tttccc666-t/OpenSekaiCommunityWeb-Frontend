<script setup lang="ts">
import { banDate } from '../account/staff';
import AchievementTicket from '../achievements/AchievementTicket.vue';
import PlayerRating from '../../components/PlayerRating.vue';
import { tr } from '../../i18n';

import UiButton from '../../components/UiButton.vue';
import UiLink from '../../components/UiLink.vue';

import { computed, reactive, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import AppIcon from '../../components/AppIcon.vue';
import PageArtwork from '../../components/PageArtwork.vue';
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
const followersOverride = ref<number | null>(null);
watch(artistId, () => {
  followersOverride.value = null;
});
const verificationLabel = computed(() =>
  artist.value?.verificationType === 'yellow'
    ? tr('黄 V 认证')
    : artist.value?.verificationType === 'blue'
      ? tr('蓝 V 认证')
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
</script>
<template>
  <PageArtwork v-if="!profile.error.value" class="artist-profile-banner" :src="artist?.bannerUrl" />
  <div class="artist-back">
    <RouterLink to="/artists"
      ><AppIcon name="arrow" class="rotate-arrow" :size="15" />{{ tr('返回谱师列表') }}</RouterLink
    >
  </div>
  <div v-if="artistId === null" class="error-state" role="alert">
    <AppIcon name="users" :size="32" />
    <h1>{{ tr('无法打开谱师主页') }}</h1>
    <p>{{ tr('链接中的谱师编号无效，请从谱师列表重新选择。') }}</p>
    <UiLink variant="filled" class="btn btn-primary" to="/artists">{{ tr('浏览社区谱师') }}</UiLink>
  </div>
  <div v-else-if="profile.error.value" class="error-state" role="alert">
    <AppIcon name="info" :size="32" />
    <h1>{{ tr('暂时无法打开谱师主页') }}</h1>
    <p>{{ profile.error.value }}</p>
    <UiButton class="btn btn-outline" @click="refresh">{{ tr('重新加载') }}</UiButton>
  </div>
  <div
    v-else-if="profile.pending.value && !artist"
    class="loading-row"
    role="status"
    aria-busy="true"
  >
    <span class="loading loading-spinner" />
    <h1>{{ tr('谱师主页') }}</h1>
    <p>{{ tr('正在加载公开资料与谱面…') }}</p>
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
            <h1 id="artist-name">
              {{ artist.username }} <PlayerRating :rating="artist.playerRating" />
            </h1>
            <FollowArtistButton :artist-id="artist.id" @updated="followersOverride = $event" />
            <p v-if="verificationLabel" class="artist-profile-verification">
              {{ verificationLabel
              }}<span v-if="artist.verificationDescription">
                · {{ artist.verificationDescription }}</span
              >
            </p>
            <p v-if="days !== null" class="artist-membership">
              <time :datetime="artist.createdAt.replace(' ', 'T')"
                >{{ tr('加入社区') }} {{ days }} {{ tr('天') }}</time
              >
            </p>
          </div>
        </div>
        <aside v-if="artist.ban" role="status" class="artist-ban">
          <AppIcon name="shield" :size="20" />
          <div>
            <strong>{{ tr('此账号已被封禁') }}</strong>
            <span v-if="artist.ban.until"
              >{{ tr('预计解除时间') }}　<time
                :datetime="new Date(artist.ban.until * 1000).toISOString()"
                >{{ banDate(artist.ban.until) }}</time
              ></span
            >
          </div>
        </aside>
        <div>
          <p class="artist-profile-bio">{{ artist.bio || tr('这位谱师还没有填写简介。') }}</p>
          <ul
            v-if="!artist.ban && artist.achievements?.length"
            class="artist-achievements"
            :aria-label="tr('成就')"
          >
            <li v-for="code in artist.achievements" :key="code">
              <AchievementTicket :code="code" compact />
            </li>
          </ul>
        </div>
        <div class="artist-profile-bottom">
          <dl class="artist-profile-stats">
            <div>
              <dt>{{ tr('公开谱面') }}</dt>
              <dd>{{ artist.chartCount }}</dd>
            </div>
            <div>
              <dt>{{ tr('关注者') }}</dt>
              <dd>{{ followersOverride ?? artist.followersCount }}</dd>
            </div>
          </dl>
          <UiLink class="btn btn-outline btn-sm" :href="`/web-api/feed.php?artist=${artist.id}`"
            ><AppIcon name="rss" :size="16" />{{ tr('RSS 订阅谱面更新') }}</UiLink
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
          {{ parseArtistChartsFilter(route.query).q ? tr('谱面搜索结果') : tr('公开谱面') }}
        </h2>
        <span class="result-count" role="status">{{ charts.total }} {{ tr('个谱面') }}</span>
      </div>
      <form class="artist-chart-filters" @submit.prevent="apply">
        <GlisseControl
          v-if="surfaceStyle === 'glass'"
          v-model="filter.q"
          kind="search"
          class="artist-glass-search"
          :label="tr('搜索这位谱师的公开谱面')"
          :placeholder="tr('搜索这位谱师的曲名、简介或 #标签')"
          :max-length="100"
        />
        <label v-else class="search-field input"
          ><AppIcon name="search" /><input
            v-model="filter.q"
            type="search"
            maxlength="100"
            :placeholder="tr('搜索这位谱师的曲名、简介或 #标签')"
            :aria-label="tr('搜索这位谱师的公开谱面')" /></label
        ><label class="filter-field"
          ><span>{{ tr('排序') }}</span
          ><GlisseControl
            v-if="surfaceStyle === 'glass'"
            v-model="filter.sort"
            kind="select"
            :label="tr('谱面排序')"
            :items="[
              { value: 'new', label: tr('最新发布') },
              { value: 'hot', label: tr('热度优先') },
              { value: 'rating', label: tr('评分优先') },
            ]"
          /><select v-else v-model="filter.sort" class="select">
            <option value="new">{{ tr('最新发布') }}</option>
            <option value="hot">{{ tr('热度优先') }}</option>
            <option value="rating">{{ tr('评分优先') }}</option>
          </select></label
        ><UiButton variant="filled" class="btn btn-primary" type="submit"
          ><AppIcon name="search" />{{ tr('搜索谱面') }}</UiButton
        >
      </form>
      <div v-if="charts.items.length" class="chart-grid">
        <ChartCard v-for="chart in charts.items" :key="chart.id" :chart="chart" />
      </div>
      <div v-else class="empty-state">
        <AppIcon name="music" :size="32" />
        <h3>{{ tr('没有匹配的公开谱面') }}</h3>
        <p>{{ tr('试试其他曲名或标签关键词。') }}</p>
      </div>
      <ArtistPagination
        :page="page"
        :pages="charts.pages"
        :pending="profile.pending.value"
        :label="tr('谱师作品分页')"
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
.artist-profile-banner + .artist-back {
  position: relative;
  min-height: calc(var(--page-banner-height) - 92px);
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
  gap: 24px;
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
.artist-achievements {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin: 14px 0;
  padding: 0;
  list-style: none;
}
.artist-achievements li {
  display: flex;
  min-width: 0;
  max-width: 100%;
}
.artist-profile-bio {
  margin: 24px 0;
  max-width: 850px;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
  font-size: 0.8125rem;
}
.artist-profile-bottom {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 16px;
  flex-wrap: wrap;
  border-top: 1px solid var(--color-base-300);
  padding-top: 20px;
}
.artist-profile-stats {
  display: flex;
  gap: 32px;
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
  font-weight: 600;
  line-height: 1.4;
  font-variant-numeric: tabular-nums;
}
.artist-chart-filters {
  display: flex;
  align-items: end;
  flex-wrap: wrap;
  gap: 16px;
  margin: 16px 0 24px;
}
@media (max-width: 560px) {
  .artist-profile-banner + .artist-back {
    min-height: calc(var(--page-banner-height) - 64px);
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
.artist-ban {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  flex-wrap: wrap;
  margin-block: 1rem;
  padding: 0.85rem 1.1rem;
  border-radius: 14px;
  background: color-mix(in srgb, #df7331 13%, transparent);
  border: 1px solid color-mix(in srgb, #df7331 42%, transparent);
}
.artist-ban > div {
  display: flex;
  align-items: baseline;
  gap: 0.4rem 1.1rem;
  flex-wrap: wrap;
  min-width: 0;
  flex: 1;
}
.artist-ban > svg {
  color: #df7331;
}
.artist-ban span {
  font-size: 0.9rem;
}
.artist-ban time {
  font-variant-numeric: tabular-nums;
}
</style>
