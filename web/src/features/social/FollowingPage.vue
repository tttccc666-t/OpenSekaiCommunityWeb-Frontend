<script setup lang="ts">
import { tr } from '../../i18n';

import { vGlassPanel } from '../glass/glassPanel';
import UiButton from '../../components/UiButton.vue';
import UiLink from '../../components/UiLink.vue';

import { computed, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import AppIcon from '../../components/AppIcon.vue';
import PublicAvatar from '../../components/PublicAvatar.vue';
import GlisseControl from '../glass/GlisseControl.vue';
import { surfaceStyle } from '../../lib/preferences';
import ArtistPagination from '../artists/ArtistPagination.vue';
import { useAccount } from '../account/useAccount';
import { useFollowingList } from './useSocial';
const account = useAccount(),
  following = useFollowingList(),
  route = useRoute(),
  router = useRouter();
const search = ref(typeof route.query.q === 'string' ? route.query.q : '');
const page = computed(() => {
  const n = Number(route.query.page ?? 1);
  return Number.isSafeInteger(n) && n > 0 ? n : 1;
});
const q = computed(() => (typeof route.query.q === 'string' ? route.query.q : ''));
function go(target: number) {
  void router.push({
    path: '/following',
    query: { ...(q.value ? { q: q.value } : {}), ...(target > 1 ? { page: target } : {}) },
  });
}
function apply() {
  void router.push({
    path: '/following',
    query: search.value.trim() ? { q: search.value.trim() } : {},
  });
}
watch(
  () => [account.session.value?.user?.id, account.session.value?.csrf, page.value, q.value],
  () => {
    search.value = q.value;
    if (account.session.value?.user) void following.load(page.value, q.value);
  },
  { immediate: true },
);
if (!account.session.value && !account.pending.value) void account.refresh();
</script>
<template>
  <section class="following-page" aria-labelledby="following-heading">
    <header>
      <div>
        <h1 id="following-heading"><AppIcon name="heart" :size="26" />{{ tr('我的关注') }}</h1>
        <p>{{ tr('让喜欢的创作者，离你更近一点。') }}</p>
      </div>
      <span v-if="following.result.value"
        >{{ following.result.value.total }} {{ tr('位谱师') }}</span
      >
    </header>
    <div v-if="account.pending.value" class="following-empty" role="status">
      <span class="loading loading-spinner" />{{ tr('正在确认登录状态…') }}
    </div>
    <div v-else-if="!account.session.value?.user" class="following-empty">
      <AppIcon name="users" :size="38" />
      <h2>{{ tr('登录后管理你的关注') }}</h2>
      <p>{{ tr('在谱师主页点击关注，就能在这里找到他们。') }}</p>
      <UiLink
        variant="filled"
        class="btn btn-primary"
        :to="{ path: '/login', query: { return: '/following' } }"
        >{{ tr('登录社区') }}</UiLink
      >
    </div>
    <template v-else>
      <form class="following-search" @submit.prevent="apply">
        <GlisseControl
          v-if="surfaceStyle === 'glass'"
          v-model="search"
          kind="search"
          class="following-glass-search"
          :label="tr('搜索已关注的谱师')"
          :placeholder="tr('搜索已关注的谱师…')"
          :max-length="100"
        />
        <template v-else
          ><AppIcon name="search" :size="20" /><input
            v-model="search"
            class="input"
            maxlength="100"
            :aria-label="tr('搜索已关注的谱师')"
            :placeholder="tr('搜索已关注的谱师…')" /></template
        ><UiButton variant="filled" class="btn btn-primary" :disabled="following.pending.value">{{
          tr('搜索')
        }}</UiButton>
      </form>
      <p v-if="following.error.value" class="inline-error" role="alert">
        {{ following.error.value
        }}<UiButton class="btn btn-ghost" @click="following.load(page, q)">{{
          tr('重试')
        }}</UiButton>
      </p>
      <div
        v-if="following.pending.value && !following.result.value"
        class="following-empty"
        role="status"
      >
        <span class="loading loading-spinner" />{{ tr('正在加载关注…') }}
      </div>
      <div v-else-if="following.result.value?.items.length === 0" class="following-empty">
        <AppIcon name="users" :size="38" />
        <h2>{{ q ? tr('没有找到匹配的谱师') : tr('还没有关注谱师') }}</h2>
        <p>{{ tr('去社区发现喜欢的作品，认识它们背后的创作者。') }}</p>
        <UiLink class="btn btn-outline" to="/artists">{{ tr('发现社区谱师') }}</UiLink>
      </div>
      <div v-else class="following-grid" :aria-busy="following.pending.value">
        <RouterLink
          v-for="artist in following.result.value?.items"
          :key="artist.id"
          v-glass-panel
          class="following-card"
          :to="{ path: '/artist', query: { id: artist.id } }"
          ><PublicAvatar
            :url="artist.avatarUrl ?? undefined"
            :verification="artist.verificationType"
            :size="54" />
          <div>
            <h2>{{ artist.username }}</h2>
            <p>
              {{ artist.chartCount }} {{ tr('个公开谱面 ·') }} {{ artist.followersCount }}
              {{ tr('位关注者') }}
            </p>
            <small>{{ tr('关注于') }} {{ artist.followedAt.slice(0, 10) }}</small>
          </div>
          <AppIcon name="arrow" :size="17"
        /></RouterLink>
      </div>
      <ArtistPagination
        v-if="following.result.value"
        :page="following.result.value.page"
        :pages="following.result.value.pages"
        :pending="following.pending.value"
        :label="tr('我的关注分页')"
        @navigate="go"
      />
    </template>
  </section>
</template>
<style scoped>
.following-page {
  max-width: 1050px;
  margin: 28px auto 64px;
  min-width: 0;
}
.following-page header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  margin-bottom: 28px;
}
.following-page h1 {
  display: flex;
  align-items: center;
  gap: 12px;
  font-size: 1.75rem;
}
.following-page header p {
  font-size: 0.8125rem;
  opacity: 0.6;
  margin-top: 8px;
}
.following-page header > span {
  font-size: 0.75rem;
  white-space: nowrap;
  color: var(--color-primary);
}
.following-search {
  display: flex;
  align-items: center;
  gap: 10px;
  margin-bottom: 24px;
}
.following-search .input {
  flex: 1;
  min-width: 0;
}
.following-glass-search {
  flex: 1;
  min-width: 0;
}
.following-glass-search :deep(.lg-input) {
  width: 100%;
  max-width: none;
}
@media (max-width: 700px) {
  .following-glass-search :deep(input) {
    font-size: 1rem;
  }
}
.following-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 14px;
}
.following-card {
  display: flex;
  align-items: center;
  gap: 14px;
  min-width: 0;
  border: 1px solid var(--color-base-300);
  border-radius: 16px;
  background: var(--color-base-100);
  padding: 22px;
  color: inherit;
  transition:
    transform 0.2s,
    border-color 0.2s;
}
.following-card:hover {
  transform: translateY(-2px);
  border-color: var(--color-primary);
}
.following-card > div {
  flex: 1;
  min-width: 0;
}
.following-card h2 {
  font-size: 0.9375rem;
  overflow-wrap: anywhere;
  line-height: 1.65;
}
.following-card p {
  font-size: 0.6875rem;
  opacity: 0.65;
  margin-top: 5px;
}
.following-card small {
  display: block;
  font-size: 0.625rem;
  opacity: 0.5;
  margin-top: 8px;
}
.following-card > svg {
  flex-shrink: 0;
  color: var(--color-primary);
}
.following-empty {
  display: grid;
  justify-items: center;
  gap: 16px;
  padding: 65px 20px;
  border: 1px dashed var(--color-base-300);
  border-radius: 20px;
  text-align: center;
}
.following-empty h2 {
  font-size: 1.125rem;
}
.following-empty p {
  font-size: 0.8125rem;
  opacity: 0.65;
  line-height: 1.8;
}
@media (max-width: 700px) {
  .following-grid {
    grid-template-columns: 1fr;
  }
  .following-page {
    margin-top: 12px;
  }
  .following-card {
    padding: 18px;
  }
  .following-page h1 {
    font-size: 1.5rem;
  }
  .following-search > svg {
    display: none;
  }
}
@media (prefers-reduced-motion: reduce) {
  .following-card {
    transition: none;
  }
  .following-card:hover {
    transform: none;
  }
}
</style>
