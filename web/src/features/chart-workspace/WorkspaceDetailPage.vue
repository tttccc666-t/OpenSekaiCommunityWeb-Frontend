<script setup lang="ts">
import { vGlassPanel } from '../glass/glassPanel';
import UiButton from '../../components/UiButton.vue';
import UiLink from '../../components/UiLink.vue';
import { computed, onMounted, ref, watch } from 'vue';
import { useRoute } from 'vue-router';
import AppIcon from '../../components/AppIcon.vue';
import RevisionLinks from '../chart-history/RevisionLinks.vue';
import { useAccount } from '../account/useAccount';
import { usePlaybackFocus } from '../../lib/playbackFocus';
import PreviewButton from '../charts/PreviewButton.vue';
import { workspaceTrack } from '../charts/previewSession';
import ConfirmationImage from '../charts/ConfirmationImage.vue';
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
const videoFocus = usePlaybackFocus(() => video.value?.pause());
const audio = computed(() => detail.value && workspaceTrack(detail.value));
const canReplace = computed(() => {
  const user = account.session.value?.user,
    chart = detail.value;
  return !!(
    user &&
    chart &&
    (user.isAdmin ||
      user.isOwner ||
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
  <UiLink class="btn btn-ghost" to="/my-charts"
    ><AppIcon name="arrow" class="rotate-arrow" />我的作品与邀请</UiLink
  >
  <section v-if="!account.session.value?.user" v-glass-panel class="private-panel">
    <h1>登录后查看作品</h1>
    <p>私有作品仅向上传者、已接受的共同作者和管理员开放。</p>
    <UiLink
      class="btn btn-primary"
      :to="{ path: '/login', query: { return: `/my-chart?id=${id}` } }"
      >登录社区</UiLink
    >
  </section>
  <p v-if="resource.pending.value" role="status">正在验证作品权限…</p>
  <p v-if="resource.error.value" role="alert" class="account-error">{{ resource.error.value }}</p>
  <template v-if="detail">
    <section v-glass-panel class="private-panel private-hero">
      <img v-if="detail.coverUrl" :src="detail.coverUrl" alt="歌曲封面" />
      <div>
        <span class="private-state"
          ><AppIcon :name="detail.status === 'draft' ? 'lock' : 'eye'" :size="16" />{{
            detail.status === 'draft' ? '仅自己及已接受的共同作者可见' : '公开作品'
          }}</span
        >
        <h1>{{ detail.title }}</h1>
        <p>{{ detail.scoreTitle }}</p>
        <p>
          {{ detail.difficulty.toUpperCase() }} · {{ detail.playLevel || '—' }} ·
          {{
            detail.zone === 'quality' ? '上架' : detail.zone === 'abstract' ? '抽象区' : '未上架'
          }}
        </p>
        <p>
          上传者 {{ detail.owner.username
          }}<span v-if="detail.cocreators.length">
            · 与 {{ detail.cocreators.map((v) => v.username).join('、') }} 共创</span
          >
        </p>
        <small>发布于 {{ detail.createdAt }} · 第 {{ detail.revision }} 版</small>
        <div class="private-actions">
          <PreviewButton v-if="audio" :track="audio" />
          <UiLink
            v-if="detail.canManage"
            class="btn btn-outline"
            :to="`/my-charts?chart=${detail.chartId}`"
            ><AppIcon name="users" />管理作品</UiLink
          ><RevisionLinks v-if="canReplace" :id="detail.chartId" />
          <UiLink
            v-if="detail.status === 'published'"
            class="btn btn-ghost"
            :to="`/chart?id=${detail.chartId}`"
            >公开详情与评论</UiLink
          >
        </div>
      </div>
    </section>
    <section v-glass-panel class="private-panel">
      <h2>下载与预览</h2>
      <p>资源访问会重新核对当前权限。私有作品不会出现在广场、公开 RSS 或谱师主页。</p>
      <div class="private-actions">
        <UiButton class="btn btn-primary" :disabled="resource.busy.value" @click="grant(false)">
          <AppIcon name="download" />准备下载</UiButton
        ><UiButton class="btn btn-outline" :disabled="resource.busy.value" @click="grant(true)">
          <AppIcon name="play" />准备在线预览
        </UiButton>
      </div>
      <p v-if="download">
        <UiLink
          class="btn btn-primary"
          :href="download"
          referrerpolicy="no-referrer"
          rel="noreferrer"
          >下载谱面（链接短时有效）</UiLink
        >
      </p>
      <p v-if="preview">
        在线预览由外部 WebSekai 提供，打开后它将获得本作品的短时资源地址。<UiLink
          class="btn btn-outline"
          :href="preview"
          target="_blank"
          rel="noopener noreferrer"
          referrerpolicy="no-referrer"
          >前往在线预览<AppIcon name="external" :size="16"
        /></UiLink>
      </p>
    </section>
    <section v-glass-panel class="private-panel">
      <h2>谱面信息</h2>
      <p v-if="detail.originalTitle">原曲名：{{ detail.originalTitle }}</p>
      <p v-if="detail.translatedTitle">中文译名：{{ detail.translatedTitle }}</p>
      <p class="private-description">{{ detail.description || '暂无简介' }}</p>
      <dl class="private-credits">
        <template v-for="(value, key) in detail.credits" :key="key"
          ><dt>
            {{
              {
                charter: '谱师署名',
                composer: '作曲',
                lyricist: '作词',
                arranger: '编曲',
                singer: '演唱',
              }[key]
            }}
          </dt>
          <dd>{{ value || '—' }}</dd></template
        >
      </dl>
    </section>
    <section v-if="detail.imageUrl" v-glass-panel class="private-panel">
      <h2>谱面确认图</h2>
      <ConfirmationImage :src="detail.imageUrl" :title="detail.title" />
    </section>
    <section v-if="detail.videoUrl" v-glass-panel class="private-panel">
      <h2>歌曲视频</h2>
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
      <p v-if="videoError" role="status">视频暂时无法播放，请检查资源或稍后重试。</p>
    </section>
  </template>
</template>
<style scoped>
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
  font-size: 1.375rem;
  margin-bottom: 14px;
}
.private-panel p {
  line-height: 1.8;
  margin: 10px 0;
}
.private-hero {
  display: flex;
  gap: 26px;
  align-items: center;
}
.private-hero > img {
  width: 180px;
  height: 180px;
  object-fit: cover;
  border-radius: 18px;
}
.private-hero > div {
  min-width: 0;
}
.private-state,
.private-actions {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
}
.private-state {
  font-size: 0.8125rem;
  color: var(--color-primary);
  margin-bottom: 10px;
}
.private-actions {
  margin-top: 18px;
}
.private-credits {
  display: grid;
  grid-template-columns: 100px 1fr;
  gap: 8px;
  margin-top: 20px;
}
.private-credits dt {
  opacity: 0.6;
}
.private-description {
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}
@media (max-width: 600px) {
  .private-panel {
    padding: 20px;
  }
  .private-hero {
    align-items: start;
    gap: 16px;
    flex-direction: column;
  }
  .private-hero > img {
    width: 100px;
    height: 100px;
  }
  .private-actions .btn {
    min-height: 44px;
  }
}
</style>
