<script setup lang="ts">
import { tr } from '../../i18n';

import { vGlassPanel } from '../glass/glassPanel';
import AppIcon from '../../components/AppIcon.vue';
import ArtistPagination from '../artists/ArtistPagination.vue';
import AboutTabs from './AboutTabs.vue';
import CommunitySearch from './CommunitySearch.vue';
import CommunityState from './CommunityState.vue';
import { useCommunityList } from './useCommunityList';
const { filter, content, page, pages, refresh, apply, go } = useCommunityList('friends');
</script>
<template>
  <AboutTabs />
  <header class="page-heading">
    <div>
      <h1>{{ tr('友情链接') }}</h1>
      <p class="community-subtitle">
        {{ tr('发现更多创作与交流的空间。以下外部站点由各自运营者维护。') }}
      </p>
    </div>
    <span v-if="content.result.value" class="result-count"
      >{{ content.result.value.total }} {{ tr('个站点') }}</span
    >
  </header>
  <CommunitySearch
    v-model="filter"
    kind="friends"
    :pending="content.pending.value"
    @apply="apply"
  />
  <CommunityState
    :pending="content.pending.value"
    :error="content.error.value"
    :empty="!content.result.value?.items.length"
    :empty-title="tr('期待认识更多朋友')"
    :empty-description="tr('暂无符合条件的友情链接，可更换关键词再试。')"
    icon="external"
    @retry="refresh"
  >
    <div class="friend-grid">
      <a
        v-for="friend in content.result.value?.items"
        :key="friend.id"
        :href="friend.url"
        v-glass-panel
        class="friend-card"
        target="_blank"
        rel="noopener noreferrer"
        referrerpolicy="no-referrer"
        ><div class="friend-name">
          <h2>{{ friend.name }}</h2>
          <AppIcon name="external" :size="18" />
        </div>
        <p v-if="friend.description">{{ friend.description }}</p>
        <span class="friend-url">{{ friend.url }}</span></a
      >
    </div>
  </CommunityState>
  <ArtistPagination
    v-if="content.result.value"
    :page="page"
    :pages="pages"
    :pending="content.pending.value"
    :label="tr('友情链接分页')"
    @navigate="go"
  />
  <p class="community-notice friend-disclaimer">
    <AppIcon name="shield" />{{
      tr('友情链接不代表本站与对方存在隶属、合作或担保关系。请勿在外部站点提供本站密码或验证码。')
    }}
  </p>
  <p class="community-muted">
    {{ tr('希望交换友情链接？')
    }}<RouterLink to="/tickets" class="link link-primary">{{ tr('提交友链申请工单') }}</RouterLink
    >。
  </p>
</template>
<style scoped>
.friend-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 18px;
}
.friend-card {
  display: flex;
  flex-direction: column;
  min-width: 0;
  padding: 24px;
  border: 1px solid var(--color-base-300);
  border-radius: 14px;
  background: var(--color-base-100);
  transition: border-color 0.16s;
}
.friend-card:hover {
  border-color: var(--color-primary);
}
.friend-name {
  display: flex;
  align-items: center;
  gap: 14px;
  justify-content: space-between;
}
.friend-name h2 {
  overflow-wrap: anywhere;
  margin: 0;
  font-size: 1.125rem;
}
.friend-name .app-icon {
  color: var(--color-primary);
}
.friend-card p {
  white-space: pre-line;
  overflow-wrap: anywhere;
  flex: 1;
  line-height: 1.8;
  margin: 14px 0;
  color: color-mix(in srgb, var(--color-base-content) 74%, transparent);
}
.friend-url {
  overflow-wrap: anywhere;
  font-size: 0.6875rem;
  color: color-mix(in srgb, var(--color-base-content) 56%, transparent);
  margin-top: 14px;
}
.friend-disclaimer {
  margin-top: 30px;
}
@media (max-width: 650px) {
  .friend-grid {
    grid-template-columns: 1fr;
    gap: 14px;
  }
}
</style>
