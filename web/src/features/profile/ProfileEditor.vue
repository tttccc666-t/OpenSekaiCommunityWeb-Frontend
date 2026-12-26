<script setup lang="ts">
import { tr } from '../../i18n';

import { vGlassPanel } from '../glass/glassPanel';
import UiButton from '../../components/UiButton.vue';

import { computed, onBeforeUnmount, ref, watch } from 'vue';
import AppIcon from '../../components/AppIcon.vue';
import PublicAvatar from '../../components/PublicAvatar.vue';
import { useAccount } from '../account/useAccount';
import { profileFileProblem, type ProfileMedia } from './contract';
import { useProfile } from './useProfile';

const account = useAccount(),
  profile = useProfile();
// The page header follows confirmed server data, never a pending local file.
defineExpose({ savedBanner: computed(() => profile.data.value?.bannerUrl) });
const username = ref(''),
  bio = ref(''),
  notice = ref(''),
  localError = ref('');
const selected = ref<{ avatar: File | null; banner: File | null }>({ avatar: null, banner: null });
const avatarPicker = ref<HTMLInputElement>();
const bannerPicker = ref<HTMLInputElement>();
const previews = ref({ avatar: '', banner: '' });
const dirty = computed(
  () =>
    !!profile.data.value &&
    (username.value !== profile.data.value.username || bio.value !== profile.data.value.bio),
);
const locked = computed(() => profile.pending.value || profile.busy.value);
const marker = () => {
  const value = account.session.value;
  return value?.user ? `${value.user.id}:${value.csrf}` : '';
};
function clearMedia(kind: ProfileMedia) {
  if (previews.value[kind]) URL.revokeObjectURL(previews.value[kind]);
  previews.value[kind] = '';
  selected.value[kind] = null;
}
watch(
  marker,
  () => {
    username.value = '';
    bio.value = '';
    notice.value = '';
    localError.value = '';
    clearMedia('avatar');
    clearMedia('banner');
    if (account.session.value?.user) void profile.load();
  },
  { immediate: true },
);
watch(profile.data, (value, previous) => {
  if (!value) return;
  const keepUsername = previous && username.value !== previous.username;
  const keepBio = previous && bio.value !== previous.bio;
  if (!keepUsername) username.value = value.username;
  if (!keepBio) bio.value = value.bio;
});
function choose(event: Event, kind: ProfileMedia) {
  const input = event.target as HTMLInputElement,
    file = input.files?.[0];
  input.value = '';
  if (!file || locked.value) return;
  localError.value = profileFileProblem(file, kind);
  if (localError.value) return;
  clearMedia(kind);
  selected.value[kind] = file;
  previews.value[kind] = URL.createObjectURL(file);
  notice.value = '';
}
async function save() {
  localError.value = '';
  notice.value = '';
  if (
    !username.value.trim() ||
    Array.from(username.value.trim()).length > 32 ||
    /[\u0000-\u001f\u007f]/.test(username.value) ||
    Array.from(bio.value).length > 2000
  ) {
    localError.value = tr('昵称需为 1–32 个字符且不能换行，简介最多 2000 字。');
    return;
  }
  if (await profile.save(username.value.trim(), bio.value.trim())) {
    // Normalize the confirmed draft, but retain per-field drafts on a reload
    // so an untouched bio cannot overwrite another page's newer changes.
    if (profile.data.value) {
      username.value = profile.data.value.username;
      bio.value = profile.data.value.bio;
    }
    notice.value = tr('个人资料已保存。');
  }
}
async function upload(kind: ProfileMedia) {
  const file = selected.value[kind];
  if (!file) return;
  localError.value = '';
  notice.value = '';
  if (await profile.upload(kind, file)) {
    clearMedia(kind);
    notice.value = kind === 'avatar' ? tr('头像已保存到云端。') : tr('头图已保存到云端。');
  }
}
onBeforeUnmount(() => {
  clearMedia('avatar');
  clearMedia('banner');
});
</script>
<template>
  <section v-glass-panel class="profile-editor" aria-labelledby="profile-editor-heading">
    <header class="profile-editor-header">
      <div>
        <h2 id="profile-editor-heading"><AppIcon name="users" :size="21" />{{ tr('个人资料') }}</h2>
        <p>{{ tr('用一个熟悉的头像，让更多人认识你的创作。') }}</p>
      </div>
      <UiButton type="button" class="btn btn-ghost btn-sm" :disabled="locked" @click="profile.load">
        {{ tr('重新加载') }}
      </UiButton>
    </header>
    <p v-if="notice" class="profile-message profile-success" role="status">
      <AppIcon name="check" :size="18" />{{ notice }}
    </p>
    <p v-if="localError || profile.error.value" class="profile-message profile-error" role="alert">
      {{ localError || profile.error.value }}
    </p>
    <p v-if="profile.pending.value && !profile.data.value" class="profile-message" role="status">
      <span class="loading loading-spinner loading-sm" />{{ tr('正在加载个人资料…') }}
    </p>
    <template v-if="profile.data.value">
      <div class="profile-media-grid">
        <section class="profile-avatar-editor">
          <div class="profile-avatar-preview">
            <PublicAvatar
              :url="previews.avatar || profile.data.value.avatarUrl || ''"
              :name="profile.data.value.username"
              :size="88"
            />
          </div>
          <div class="profile-media-copy">
            <h3>{{ tr('社区头像') }}</h3>
            <p>{{ tr('JPG、PNG、WebP · 最大 10MB') }}</p>
            <UiButton
              type="button"
              class="btn btn-secondary btn-sm"
              :disabled="locked"
              @click="avatarPicker?.click()"
              ><AppIcon name="plus" :size="16" />{{ tr('选择图片') }}</UiButton
            >
            <input
              ref="avatarPicker"
              type="file"
              hidden
              :aria-label="tr('选择头像图片')"
              accept="image/jpeg,image/png,image/webp"
              :disabled="locked"
              @change="choose($event, 'avatar')"
            />
          </div>
          <div v-if="selected.avatar" class="profile-media-actions">
            <span class="profile-filename">{{ selected.avatar.name }}</span
            ><UiButton
              variant="filled"
              type="button"
              class="btn btn-primary btn-sm"
              :disabled="locked"
              @click="upload('avatar')"
            >
              <AppIcon name="upload" :size="16" />{{ tr('上传头像') }}</UiButton
            ><UiButton
              type="button"
              class="btn btn-ghost btn-sm"
              :disabled="locked"
              @click="clearMedia('avatar')"
            >
              {{ tr('取消') }}
            </UiButton>
          </div>
        </section>
        <section class="profile-banner-editor">
          <div class="profile-banner-preview">
            <img
              v-if="previews.banner || profile.data.value.bannerUrl"
              :src="previews.banner || profile.data.value.bannerUrl || ''"
              :alt="tr('谱师主页头图预览')"
            />
            <div v-else>
              <AppIcon name="music" :size="28" /><span>{{ tr('你的创作空间') }}</span>
            </div>
          </div>
          <div class="profile-banner-bottom">
            <div>
              <h3>{{ tr('谱师主页头图') }}</h3>
              <p>{{ tr('最大 40MB，横向图片展示效果更好') }}</p>
            </div>
            <UiButton
              type="button"
              class="btn btn-secondary btn-sm"
              :disabled="locked"
              @click="bannerPicker?.click()"
              ><AppIcon name="plus" :size="16" />{{ tr('选择头图') }}</UiButton
            >
            <input
              ref="bannerPicker"
              type="file"
              hidden
              :aria-label="tr('选择谱师主页头图')"
              accept="image/jpeg,image/png,image/webp"
              :disabled="locked"
              @change="choose($event, 'banner')"
            />
          </div>
          <div v-if="selected.banner" class="profile-media-actions">
            <span class="profile-filename">{{ selected.banner.name }}</span
            ><UiButton
              variant="filled"
              type="button"
              class="btn btn-primary btn-sm"
              :disabled="locked"
              @click="upload('banner')"
            >
              <AppIcon name="upload" :size="16" />{{ tr('上传头图') }}</UiButton
            ><UiButton
              type="button"
              class="btn btn-ghost btn-sm"
              :disabled="locked"
              @click="clearMedia('banner')"
            >
              {{ tr('取消') }}
            </UiButton>
          </div>
        </section>
      </div>
      <div v-if="profile.busy.value" class="profile-progress" role="status" aria-live="polite">
        <span>{{ tr(profile.stage.value) }}</span
        ><progress
          v-if="profile.stage.value !== '正在保存资料'"
          class="progress progress-primary"
          :value="profile.progress.value"
          max="100"
        /><small v-if="profile.stage.value === '正在验证并保存到云端'">{{
          tr('文件已传输完成，正在检查云端文件。请稍候。')
        }}</small>
      </div>
      <form class="profile-text-form" @submit.prevent="save">
        <label
          >{{ tr('昵称') }}
          <div class="profile-label-count">{{ Array.from(username).length }} / 32</div>
          <input
            v-model="username"
            class="input"
            required
            maxlength="64"
            :disabled="locked"
            autocomplete="nickname" /></label
        ><label
          >{{ tr('个人简介')
          }}<span class="profile-label-count">{{ Array.from(bio).length }} / 2000</span
          ><textarea
            v-model="bio"
            class="textarea"
            rows="5"
            maxlength="4000"
            :disabled="locked"
            :placeholder="tr('介绍一下你的创作风格、喜欢的曲风，或想对玩家说的话。')"
          />
        </label>
        <footer>
          <p>
            {{
              tr(
                '头像和头图会公开展示，请勿上传敏感图片。图片直接存储在私有 OSS，不占用本站持久化文件空间。',
              )
            }}
          </p>
          <UiButton
            variant="filled"
            type="submit"
            class="btn btn-primary"
            :disabled="locked || !dirty"
          >
            <AppIcon name="check" :size="18" />{{
              profile.busy.value ? tr('正在处理…') : tr('保存资料')
            }}
          </UiButton>
        </footer>
      </form>
    </template>
  </section>
</template>
<style scoped>
.profile-editor {
  border: 1px solid var(--color-base-300);
  background: var(--color-base-100);
  border-radius: 24px;
  padding: 28px;
  --profile-muted: color-mix(in oklab, var(--color-base-content) 62%, transparent);
}
.profile-editor-header {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 16px;
  margin-bottom: 26px;
}
.profile-editor-header h2 {
  display: flex;
  align-items: center;
  gap: 9px;
  font-size: 1.25rem;
  font-weight: 700;
}
.profile-editor-header p {
  font-size: 0.8125rem;
  color: var(--profile-muted);
  line-height: 1.7;
  margin-top: 7px;
}
.profile-media-grid {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1.4fr);
  gap: 20px;
  margin-bottom: 26px;
}
.profile-avatar-editor,
.profile-banner-editor {
  border: 1px solid var(--color-base-300);
  border-radius: 18px;
  padding: 20px;
  min-width: 0;
}
.profile-avatar-editor {
  display: flex;
  align-items: center;
  gap: 20px;
  flex-wrap: wrap;
}
.profile-avatar-preview {
  flex: 0 0 88px;
  aspect-ratio: 1;
  width: 88px;
  height: 88px;
  overflow: hidden;
  border-radius: 50%;
}
.profile-media-copy {
  min-width: 0;
}
.profile-editor h3 {
  font-size: 0.875rem;
  font-weight: 600;
}
.profile-editor .profile-media-copy p,
.profile-banner-bottom p {
  font-size: 0.75rem;
  color: var(--profile-muted);
  line-height: 1.7;
  margin: 7px 0 14px;
}
.profile-banner-preview {
  width: 100%;
  aspect-ratio: 3.6;
  border-radius: 12px;
  overflow: hidden;
  background: linear-gradient(
    120deg,
    color-mix(in oklab, var(--color-primary) 18%, var(--color-base-100)),
    color-mix(in oklab, var(--color-accent) 12%, var(--color-base-100))
  );
  margin-bottom: 16px;
}
.profile-banner-preview img {
  display: block;
  width: 100%;
  height: 100%;
  object-fit: cover;
}
.profile-banner-preview > div {
  height: 100%;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 10px;
  color: var(--color-primary);
  font-size: 0.8125rem;
}
.profile-banner-bottom {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 14px;
  flex-wrap: wrap;
}
.profile-banner-bottom p {
  margin-bottom: 0;
}
.profile-media-actions {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
  width: 100%;
  margin-top: 16px;
}
.profile-filename {
  display: block;
  flex: 1 0 100%;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  color: var(--profile-muted);
  font-size: 0.75rem;
  margin-bottom: 6px;
  min-width: 0;
}
.profile-text-form {
  display: grid;
  gap: 20px;
}
.profile-text-form > label {
  display: grid;
  grid-template-columns: 1fr auto;
  gap: 9px;
  font-size: 0.8125rem;
  font-weight: 600;
}
.profile-label-count {
  color: var(--profile-muted);
  font-size: 0.75rem;
  font-weight: 400;
}
.profile-text-form .input,
.profile-text-form .textarea {
  width: 100%;
  max-width: 100%;
  grid-column: 1/-1;
  font-size: 0.875rem;
}
.profile-text-form .textarea {
  resize: vertical;
  min-height: 140px;
  line-height: 1.7;
}
.profile-text-form footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 20px;
}
.profile-text-form footer p {
  color: var(--profile-muted);
  font-size: 0.75rem;
  line-height: 1.8;
  max-width: 520px;
}
.profile-text-form footer .btn {
  flex: none;
}
.profile-message {
  display: flex;
  align-items: center;
  gap: 10px;
  font-size: 0.875rem;
  line-height: 1.7;
  padding: 14px 16px;
  border-radius: 12px;
  margin-bottom: 20px;
  background: var(--color-base-200);
}
.profile-success {
  background: color-mix(in oklab, var(--color-success) 12%, transparent);
}
.profile-success > svg {
  color: var(--color-success);
  flex: none;
}
.profile-error {
  background: color-mix(in oklab, var(--color-error) 12%, transparent);
  color: var(--color-error);
}
.profile-progress {
  display: grid;
  gap: 12px;
  padding: 16px 18px;
  border: 1px solid var(--color-base-300);
  border-radius: 14px;
  font-size: 0.8125rem;
  margin-bottom: 24px;
}
.profile-progress small {
  color: var(--profile-muted);
  font-size: 0.75rem;
}
.profile-editor button:focus-visible {
  outline: 2px solid var(--color-primary);
  outline-offset: 4px;
}
@media (max-width: 1000px) {
  .profile-media-grid {
    grid-template-columns: 1fr;
  }
  .profile-avatar-editor {
    flex-wrap: nowrap;
  }
  .profile-avatar-editor .profile-media-actions {
    width: auto;
    flex: 1;
    justify-content: flex-end;
  }
  .profile-filename {
    flex-basis: 100%;
  }
}
@media (max-width: 600px) {
  .profile-editor {
    padding: 20px;
    border-radius: 20px;
  }
  .profile-editor-header {
    gap: 10px;
    flex-wrap: wrap;
  }
  .profile-editor-header h2 {
    font-size: 1.125rem;
  }
  .profile-avatar-editor {
    flex-wrap: wrap;
    padding: 16px;
  }
  .profile-banner-editor {
    padding: 16px;
  }
  .profile-avatar-editor .profile-media-actions {
    flex: 1 0 100%;
    justify-content: flex-start;
  }
  .profile-banner-bottom {
    align-items: flex-start;
    gap: 12px;
  }
  .profile-editor-header > .btn {
    padding-inline: 7px;
    white-space: nowrap;
  }
  .profile-text-form footer {
    align-items: stretch;
    flex-direction: column;
    gap: 14px;
  }
  .profile-text-form footer > .btn {
    width: 100%;
  }
  .profile-text-form .input,
  .profile-text-form .textarea {
    font-size: 1rem;
  }
  .profile-banner-preview {
    aspect-ratio: 2.6;
  }
  .profile-media-copy {
    flex: 1;
    min-width: min(112px, 100%);
  }
  .profile-media-grid {
    gap: 14px;
  }
}
</style>
