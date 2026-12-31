<script setup lang="ts">
import { tr } from '../../i18n';

import { vGlassPanel } from '../glass/glassPanel';
import { computed, watch } from 'vue';
import { useRoute } from 'vue-router';
import AppIcon from '../../components/AppIcon.vue';
import CommunityState from './CommunityState.vue';
import SafeMarkdown from './SafeMarkdown.vue';
import ContentTranslation from '../assistant/ContentTranslation.vue';
import { dateText, detailId } from './query';
import { useCommunity } from './useCommunity';
const route = useRoute();
const content = useCommunity('announcement');
const id = computed(() => detailId(route.query.id));
const announcement = computed(() => content.result.value?.announcement);
function refresh() {
  if (id.value) return content.load({ id: String(id.value) });
  content.reset();
}
watch(() => route.query.id, refresh, { immediate: true });
</script>
<template>
  <RouterLink to="/announcements" class="community-back"
    ><AppIcon name="arrow" :size="16" />{{ tr('全部公告') }}</RouterLink
  >
  <CommunityState
    :pending="content.pending.value"
    :error="id ? content.error.value : tr('公告链接不完整，请从公告列表重新打开。')"
    :empty="!announcement"
    :empty-title="tr('公告不可用')"
    :empty-description="tr('这篇公告可能已被移除。')"
    icon="bell"
    @retry="refresh"
  >
    <article v-if="announcement" v-glass-panel class="community-panel announcement-detail">
      <ContentTranslation
        :id="announcement.id"
        resource="announcement"
        :source="announcement.bodyMarkdown"
      >
        <template #heading
          ><header class="community-detail-heading">
            <h1>{{ announcement.title }}</h1>
            <div class="community-meta">
              <span>{{ announcement.author.username }}</span
              ><time :datetime="announcement.createdAt.replace(' ', 'T')"
                >{{ tr('发布于') }} {{ dateText(announcement.createdAt, true) }}</time
              ><span
                v-if="announcement.updatedAt && announcement.updatedAt !== announcement.createdAt"
                >{{ tr('更新于') }} {{ dateText(announcement.updatedAt, true) }}</span
              >
            </div>
          </header></template
        >

        <SafeMarkdown :source="announcement.bodyMarkdown" />
      </ContentTranslation>
    </article>
  </CommunityState>
</template>
<style scoped>
.announcement-detail {
  max-width: 900px;
  margin-inline: auto;
}
</style>
