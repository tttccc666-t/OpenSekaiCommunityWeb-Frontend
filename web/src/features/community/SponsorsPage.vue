<script setup lang="ts">
import { tr } from '../../i18n';

import { vGlassPanel } from '../glass/glassPanel';
import UiLink from '../../components/UiLink.vue';

import AppIcon from '../../components/AppIcon.vue';
import PublicAvatar from '../../components/PublicAvatar.vue';
import ArtistPagination from '../artists/ArtistPagination.vue';
import AboutTabs from './AboutTabs.vue';
import AfdianLogo from './AfdianLogo.vue';
import CommunitySearch from './CommunitySearch.vue';
import CommunityState from './CommunityState.vue';
import { useCommunityList } from './useCommunityList';
const {
  filter,
  content: sponsorStore,
  page,
  pages,
  refresh,
  apply,
  go,
} = useCommunityList('sponsors');
const { result: sponsorList, pending: sponsorsPending, error: sponsorsError } = sponsorStore;
</script>
<template>
  <AboutTabs />
  <section v-glass-panel class="community-panel sponsor-introduction">
    <div>
      <p class="sponsor-kicker">SUPPORT OJSK WEBSITE</p>
      <h1>{{ tr('感谢每一位支持网站的朋友。') }}</h1>
      <p class="sponsor-description">
        {{
          tr(
            '你的赞助仅用于 Open Sekai Community 网站的服务器、对象存储与维护。本站与 Open Sekai 应用程序无关联。',
          )
        }}
      </p>
      <UiLink
        variant="filled"
        class="btn btn-primary sponsor-link"
        :href="sponsorList?.sponsorUrl ?? 'https://afdian.com/a/Fsg258'"
        target="_blank"
        rel="noopener noreferrer"
        referrerpolicy="no-referrer"
        ><AfdianLogo />{{ tr('在爱发电支持网站') }}<AppIcon name="external" :size="16"
      /></UiLink>
    </div>
    <span class="sponsor-illustration" aria-hidden="true"><AppIcon name="heart" :size="60" /></span>
  </section>
  <section aria-labelledby="sponsors-heading">
    <div class="section-heading">
      <div>
        <h2 id="sponsors-heading">{{ tr('赞助者名单') }}</h2>
        <p class="community-subtitle">{{ tr('感谢每一位支持网站持续运行的朋友') }}</p>
      </div>
      <span v-if="sponsorList" class="result-count">{{ sponsorList.total }} {{ tr('位') }}</span>
    </div>
    <CommunitySearch v-model="filter" kind="sponsors" :pending="sponsorsPending" @apply="apply" />
    <CommunityState
      :pending="sponsorsPending"
      :error="sponsorsError"
      :empty="!sponsorList?.items.length"
      :empty-title="filter.q ? tr('暂无符合条件的赞助者') : tr('感谢你的每一份支持')"
      :empty-description="
        filter.q ? tr('可更换关键词再试。') : tr('赞助者名单整理中，感谢你帮助这个社区持续运行。')
      "
      icon="heart"
      @retry="refresh"
      ><div class="sponsor-grid">
        <article
          v-for="sponsor in sponsorList?.items"
          :key="sponsor.id"
          v-glass-panel
          class="sponsor-card"
        >
          <PublicAvatar :url="sponsor.avatarUrl" :name="sponsor.name" :size="48" />
          <div>
            <h3>{{ sponsor.name }}</h3>
            <p>{{ sponsor.displayText || tr('感谢支持 OJSK Website') }}</p>
          </div>
        </article>
      </div></CommunityState
    >
    <ArtistPagination
      v-if="sponsorList"
      :page="page"
      :pages="pages"
      :pending="sponsorsPending"
      :label="tr('赞助者分页')"
      @navigate="go"
    />
  </section>
</template>
<style scoped>
.sponsor-introduction {
  display: flex;
  align-items: center;
  gap: 30px;
  margin-bottom: 38px;
  background: linear-gradient(
    115deg,
    color-mix(in srgb, var(--color-primary) 9%, var(--color-base-100)),
    var(--color-base-100)
  );
}
.sponsor-introduction > div {
  flex: 1;
  min-width: 0;
}
.sponsor-kicker {
  color: var(--color-primary);
  font-size: 0.625rem;
  font-weight: 700;
  letter-spacing: 0.12em;
  margin: 0 0 12px;
}
.sponsor-introduction h1 {
  font-size: clamp(1.4375rem, 3vw, 2rem);
  line-height: 1.5;
  margin: 0 0 18px;
}
.sponsor-description {
  max-width: 640px;
  margin: 0 0 24px;
  color: color-mix(in srgb, var(--color-base-content) 74%, transparent);
  line-height: 1.9;
  font-size: 0.8125rem;
}
.sponsor-link {
  width: fit-content;
  padding-inline: 18px;
  white-space: normal;
  text-align: center;
}
.sponsor-illustration {
  display: grid;
  place-items: center;
  flex: 0 0 110px;
  height: 110px;
  border-radius: 50%;
  background: var(--color-secondary);
  color: var(--color-primary);
}
.sponsor-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 16px;
}
.sponsor-card {
  display: flex;
  align-items: center;
  gap: 16px;
  padding: 22px;
  background: var(--color-base-100);
  border: 1px solid var(--color-base-300);
  border-radius: 12px;
  min-width: 0;
}
.sponsor-card > div {
  min-width: 0;
}
.sponsor-card h3 {
  margin: 0 0 6px;
  font-size: 0.9375rem;
  overflow-wrap: anywhere;
}
.sponsor-card p {
  margin: 0;
  font-size: 0.75rem;
  color: color-mix(in srgb, var(--color-base-content) 64%, transparent);
  overflow-wrap: anywhere;
  white-space: pre-line;
}
@media (max-width: 1200px) {
  .sponsor-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}
@media (max-width: 650px) {
  .sponsor-grid {
    grid-template-columns: 1fr;
  }
  .sponsor-illustration {
    display: none;
  }
}
</style>
