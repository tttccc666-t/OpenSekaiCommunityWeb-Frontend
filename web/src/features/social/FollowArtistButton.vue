<script setup lang="ts">
import { tr } from '../../i18n';

import UiButton from '../../components/UiButton.vue';
import UiLink from '../../components/UiLink.vue';
import { computed, watch } from 'vue';
import { surfaceStyle } from '../../lib/preferences';
import AppIcon from '../../components/AppIcon.vue';
import { useAccount } from '../account/useAccount';
import { useFollowing } from './useSocial';
const props = defineProps<{ artistId: number }>();
const emit = defineEmits<{ updated: [followers: number] }>();
const account = useAccount();
const follow = useFollowing();
const locked = computed(() => follow.pending.value || follow.busy.value);
watch(
  () => [props.artistId, account.session.value?.user?.id ?? null, account.session.value?.csrf],
  () => void follow.load(props.artistId),
  { immediate: true },
);
watch(
  () => follow.result.value?.followers,
  (count) => {
    if (count !== undefined) emit('updated', count);
  },
);
</script>
<template>
  <div class="artist-follow">
    <div class="artist-follow-row">
      <span v-if="follow.result.value" class="artist-follow-count"
        ><AppIcon name="users" :size="16" />{{ follow.result.value.followers }}
        {{ tr('人关注') }}</span
      >
      <span v-else-if="follow.pending.value" class="artist-follow-count" role="status">{{
        tr('加载关注状态…')
      }}</span>
      <UiLink
        v-if="!account.session.value?.user"
        class="btn btn-outline"
        :to="{ path: '/login', query: { return: `/artist?id=${artistId}` } }"
        ><AppIcon name="plus" :size="17" />{{ tr('登录以关注') }}</UiLink
      >
      <UiButton
        type="button"
        v-else-if="follow.result.value?.canFollow"
        class="btn"
        :class="follow.result.value.following ? 'btn-outline' : 'btn-primary'"
        :aria-pressed="follow.result.value.following"
        :loading="follow.busy.value"
        :disabled="locked"
        @click="follow.set(artistId, !follow.result.value.following)"
      >
        <span
          v-if="follow.busy.value && surfaceStyle !== 'glass'"
          class="loading loading-spinner loading-xs"
        />
        <AppIcon v-else :name="follow.result.value.following ? 'check' : 'plus'" :size="17" />
        {{ follow.result.value.following ? tr('已关注 · 取消关注') : tr('关注谱师') }}
      </UiButton>
      <UiButton
        type="button"
        v-else-if="follow.error.value"
        class="btn btn-ghost"
        @click="follow.load(artistId)"
      >
        {{ tr('重试') }}
      </UiButton>
    </div>
    <p v-if="follow.error.value" class="artist-follow-feedback" role="alert">
      {{ follow.error.value }}
    </p>
    <p v-else-if="follow.notice.value" class="artist-follow-feedback" role="status">
      {{ follow.notice.value }}
    </p>
  </div>
</template>
<style scoped>
.artist-follow {
  margin-top: 18px;
  min-width: 0;
}
.artist-follow-row {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 12px;
}
.artist-follow-count {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  color: color-mix(in srgb, var(--color-base-content) 65%, transparent);
  font-size: 0.75rem;
}
.artist-follow .btn {
  min-height: 42px;
  font-size: 0.75rem;
}
.artist-follow-feedback {
  margin-top: 8px;
  color: color-mix(in srgb, var(--color-base-content) 70%, transparent);
  font-size: 0.75rem;
  overflow-wrap: anywhere;
}
</style>
