<script setup lang="ts">
import { allowed } from '../account/staff';
import AgentByline from '../catalog/AgentByline.vue';
import { tr } from '../../i18n';

import { levelLabel } from '../catalog/types';
import { vGlassPanel } from '../glass/glassPanel';
import UiButton from '../../components/UiButton.vue';
import UiLink from '../../components/UiLink.vue';
import { computed, onMounted, ref, watch } from 'vue';
import { useRoute } from 'vue-router';
import AppIcon from '../../components/AppIcon.vue';
import PageArtwork from '../../components/PageArtwork.vue';
import SongHeader from '../charts/SongHeader.vue';
import RevisionLinks from '../chart-history/RevisionLinks.vue';
import { useAccount } from '../account/useAccount';
import { usePlaybackFocus } from '../../lib/playbackFocus';
import PreviewButton from '../charts/PreviewButton.vue';
import { workspaceTrack } from '../charts/previewSession';
import ConfirmationImage from '../charts/ConfirmationImage.vue';
import SonolusLevelPanel from '../sonolus/SonolusLevelPanel.vue';
import { useWorkspaceDetail } from './useWorkspace';
const account = useAccount(),
  route = useRoute(),
  resource = useWorkspaceDetail();
const detail = computed(() => resource.data.value);
const id = computed(() =>
  typeof route.query.id === 'string' && /^[1-9]\d*$/.test(route.query.id)
    ? Number(route.query.id)
    : 0,
);
const preview = ref(''),
  download = ref('');
const videoError = ref(false);
const video = ref<HTMLVideoElement>();
const confirmation = ref<InstanceType<typeof ConfirmationImage>>();
const videoFocus = usePlaybackFocus(() => video.value?.pause());
const audio = computed(() => detail.value && workspaceTrack(detail.value));
const canReplace = computed(() => {
  const user = account.session.value?.user,
    chart = detail.value;
  return !!(
    user &&
    chart &&
    (allowed(user, 'charts') ||
      user.id === chart.owner.id ||
      chart.cocreators.some((member) => member.id === user.id))
  );
});
watch(
  () => [id.value, account.session.value?.user?.id, account.session.value?.csrf],
  () => {
    preview.value = '';
    download.value = '';
    videoError.value = false;
    resource.reset();
    if (id.value && account.session.value?.user) void resource.load(id.value);
  },
  { immediate: true, flush: 'sync' },
);
onMounted(() => void account.refresh());
async function grant(isPreview: boolean) {
  const result = await resource.grant(isPreview);
  if (!result) return;
  if (isPreview) preview.value = result.url;
  else download.value = result.url;
}
</script>
<template>
  <PageArtwork :src="detail?.coverUrl" mode="cover" />
  <UiLink class="btn btn-ghost private-back" layout-class="private-back" to="/my-charts"
    ><AppIcon name="arrow" class="rotate-arrow" />{{ tr('我的作品与邀请') }}</UiLink
  >
  <section v-if="!account.session.value?.user" v-glass-panel class="private-panel">
    <h1>{{ tr('登录后查看作品') }}</h1>
    <p>{{ tr('私有作品仅向上传者、已接受的共同作者和管理员开放。') }}</p>
    <UiLink
      class="btn btn-primary"
      :to="{ path: '/login', query: { return: `/my-chart?id=${id}` } }"
      >{{ tr('登录社区') }}</UiLink
    >
  </section>
  <p v-if="resource.pending.value" role="status">{{ tr('正在验证作品权限…') }}</p>
  <p v-if="resource.error.value" role="alert" class="account-error">{{ resource.error.value }}</p>
  <template v-if="detail">
    <SongHeader
      :key="detail.chartId"
      :title="detail.title"
      :subtitle="detail.scoreTitle"
      :cover="detail.coverUrl"
      :difficulty="detail.difficulty"
      :level="levelLabel(detail)"
      :zone="detail.zone"
      :credits="detail.credits"
    >
      <div class="private-byline">
        <RouterLink
          v-if="detail.sealedUntil"
          :to="{ path: '/event', query: { id: detail.eventId, view: 'join' } }"
          >{{ tr('活动封谱 · {0} 自动公开', detail.sealedUntil) }}</RouterLink
        >
        <span class="private-state"
          ><AppIcon :name="detail.status === 'draft' ? 'lock' : 'eye'" :size="16" />{{
            detail.status === 'draft' ? tr('仅自己及已接受的共同作者可见') : tr('公开作品')
          }}</span
        >
        <span
          >{{ tr('上传者') }} <b>{{ detail.owner.username }}</b
          ><template v-if="detail.cocreators.length">
            {{ tr('· 与') }} {{ detail.cocreators.map((v) => v.username).join('、') }}
            {{ tr('共创') }}</template
          ></span
        >
        <AgentByline :items="detail.aiCredits" />
        <small v-if="detail.showAI === false">{{ tr('AI 署名仅自己可见') }}</small>
        <span
          >{{ tr('发布于') }} {{ detail.createdAt }} {{ tr('· 第') }} {{ detail.revision }}
          {{ tr('版') }}</span
        >
      </div>
      <template #actions>
        <div class="private-actions work-commands">
          <PreviewButton v-if="audio" :track="audio" />
          <UiLink
            v-if="detail.canManage"
            class="btn btn-outline"
            :to="`/my-charts?chart=${detail.chartId}`"
            ><AppIcon name="users" />{{ tr('管理作品') }}</UiLink
          ><RevisionLinks v-if="canReplace" :id="detail.chartId" />
          <UiLink
            v-if="detail.status === 'published'"
            class="btn btn-ghost"
            :to="`/chart?id=${detail.chartId}`"
            >{{ tr('公开详情与评论') }}</UiLink
          >
        </div>
      </template>
    </SongHeader>
    <div class="work-body">
      <SonolusLevelPanel
        v-if="detail.sonolus && detail.canManage"
        :key="detail.chartId + ':' + detail.revision"
        v-glass-panel
        class="private-panel"
        :info="detail.sonolus"
        :id="detail.chartId"
        :revision="detail.revision"
        :owner="detail.canManage"
        @refresh-practice="resource.load(detail.chartId)"
      />
      <section v-else-if="detail.sonolusLinkRequired" v-glass-panel class="private-panel">
        <h2><AppIcon name="sonolus" />Sonolus</h2>
        <p>{{ tr('关联账号并在 Sonolus 认证后，可在「我的私有谱面」中试玩自己的作品。') }}</p>
        <UiLink to="/account" class="btn btn-outline">{{ tr('关联账号') }}</UiLink>
      </section>
      <div class="work-grid">
        <section v-glass-panel class="private-panel">
          <h2><AppIcon name="download" />{{ tr('下载与预览') }}</h2>
          <p>
            {{ tr('资源访问会重新核对当前权限。私有作品不会出现在广场、公开 RSS 或谱师主页。') }}
          </p>
          <div class="private-actions">
            <UiButton class="btn btn-primary" :disabled="resource.busy.value" @click="grant(false)">
              <AppIcon name="download" />{{ tr('准备下载') }}</UiButton
            ><UiButton class="btn btn-outline" :disabled="resource.busy.value" @click="grant(true)">
              <AppIcon name="play" />{{ tr('准备在线预览') }}
            </UiButton>
          </div>
          <p v-if="download">
            <UiLink
              class="btn btn-primary"
              :href="download"
              referrerpolicy="no-referrer"
              rel="noreferrer"
              >{{ tr('下载谱面（链接短时有效）') }}</UiLink
            >
          </p>
          <p v-if="preview">
            {{ tr('在线预览由外部 WebSekai 提供，打开后它将获得本作品的短时资源地址。')
            }}<UiLink
              class="btn btn-outline"
              :href="preview"
              target="_blank"
              rel="noopener noreferrer"
              referrerpolicy="no-referrer"
              >{{ tr('前往在线预览') }}<AppIcon name="external" :size="16"
            /></UiLink>
          </p>
        </section>
        <div v-if="detail.imageUrl || detail.videoUrl" class="work-media">
          <section v-if="detail.imageUrl" v-glass-panel class="private-panel">
            <div class="private-image-heading">
              <h2><AppIcon name="waveform" />{{ tr('谱面确认图') }}</h2>
              <UiButton
                v-if="!confirmation?.failed"
                class="btn btn-ghost"
                type="button"
                @click="confirmation?.enlarge()"
              >
                <AppIcon name="expand" :size="17" />{{ tr('放大查看') }}
              </UiButton>
            </div>
            <ConfirmationImage
              ref="confirmation"
              embedded
              :src="detail.imageUrl"
              :title="detail.title"
            />
          </section>
          <section v-if="detail.videoUrl" v-glass-panel class="private-panel">
            <h2><AppIcon name="play" />{{ tr('歌曲视频') }}</h2>
            <video
              ref="video"
              @play="videoFocus.claim"
              @pause="videoFocus.release"
              :key="`${detail.chartId}-${detail.revision}`"
              :src="detail.videoUrl"
              controls
              playsinline
              preload="none"
              style="width: 100%; max-height: 65vh; border-radius: 12px"
              @error="videoError = true"
            />
            <p v-if="videoError" role="status">
              {{ tr('视频暂时无法播放，请检查资源或稍后重试。') }}
            </p>
          </section>
        </div>
        <section v-glass-panel class="private-panel">
          <h2><AppIcon name="info" />{{ tr('谱面信息') }}</h2>
          <p v-if="detail.originalTitle">{{ tr('原曲名：') }}{{ detail.originalTitle }}</p>
          <p v-if="detail.translatedTitle">{{ tr('中文译名：') }}{{ detail.translatedTitle }}</p>
          <p class="private-description">{{ detail.description || tr('暂无简介') }}</p>
          <p>
            {{ tr('谱师署名：')
            }}{{
              [
                ...new Set([
                  detail.credits.charter || detail.owner.username,
                  ...detail.cocreators.map((person) => person.username),
                ]),
              ].join('、')
            }}
          </p>
        </section>
      </div>
    </div>
  </template>
</template>
<style scoped>
.work-body {
  container: work / inline-size;
  margin-top: clamp(24px, 2.8vw, 38px);
}
.work-grid,
.work-media {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: clamp(14px, 1.5vw, 22px);
  align-items: start;
  min-width: 0;
}
.work-grid .private-panel {
  margin: 0;
  padding: clamp(14px, 1.6cqi, 22px);
  box-shadow: var(--surface-shadow);
  border: none;
}
@container work (min-width: 860px) {
  .work-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
  .work-grid:has(.work-media) {
    grid-template-columns: minmax(0, 1fr) clamp(350px, 33%, 410px);
    grid-template-rows: auto 1fr;
  }
  .work-media {
    grid-area: 1/1/3/2;
  }
}
.private-panel {
  padding: 26px;
  margin: 18px 0;
  border: 1px solid var(--color-base-300);
  border-radius: 22px;
  background: var(--color-base-100);
  min-width: 0;
}
.private-panel h1 {
  font-size: clamp(1.5rem, 4vw, 2.25rem);
  line-height: 1.4;
  overflow-wrap: anywhere;
}
.private-panel h2 {
  display: flex;
  align-items: center;
  gap: 9px;
  font-size: clamp(1.05rem, 1.5cqi, 1.24rem);
  margin-bottom: 14px;
}
.private-panel h2 .app-icon {
  color: var(--color-primary);
}
.private-panel p {
  overflow-wrap: anywhere;
  line-height: 1.8;
  margin: 10px 0;
}
.private-image-heading {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  flex-wrap: wrap;
  border-bottom: 1px solid var(--surface-border);
  padding-bottom: 12px;
}
.private-image-heading h2 {
  margin: 0;
}
.private-image-heading .btn {
  padding-inline: 8px;
  min-height: 38px;
}
.private-back {
  margin: -12px 0 16px;
}
.private-byline,
.private-actions,
.private-state {
  display: flex;
  align-items: center;
  gap: 8px 14px;
  flex-wrap: wrap;
}
.private-byline {
  color: var(--song-muted);
  font-size: 0.875rem;
}
.private-state {
  color: var(--color-base-content);
  font-weight: 650;
  gap: 6px;
}
.private-actions {
  gap: 8px;
}
.work-commands :deep(.btn) {
  border-radius: 100px;
}
@container song (max-width: 680px) {
  .work-commands > :deep(*) {
    flex: 1 1 6.25rem;
    min-width: min-content;
  }
  .work-commands :deep(.btn),
  .work-commands :deep(.ui-action button),
  .work-commands :deep(.ui-link .lg-glass) {
    width: 100%;
    min-height: 44px;
    padding-inline: 8px;
    font-size: 0.8125rem;
  }
  .work-commands :deep(.ui-link .lg-glass) {
    display: grid;
    align-items: center;
  }
  .work-commands :deep(.ui-link-content) {
    white-space: nowrap;
  }
}
.private-panel .private-actions {
  margin-top: 18px;
}
.private-description {
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}
@media (max-width: 600px) {
  .private-panel {
    padding: 20px;
  }
  .private-byline {
    font-size: 0.8125rem;
  }
  .private-actions :deep(.btn) {
    min-height: 44px;
  }
}
</style>
