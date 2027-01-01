<script setup lang="ts">
import { ref, watch } from 'vue';
import { tr } from '../../i18n';
import UiButton from '../../components/UiButton.vue';
import UiLink from '../../components/UiLink.vue';
import AppIcon from '../../components/AppIcon.vue';
import { readJson, postJson } from '../../lib/http';
import { useSocialOwner } from '../social/useSocial';
import type { CommunityEvent } from '../community/types';
import { requestKey } from './contract';

const props = defineProps<{ event: CommunityEvent }>();
const emit = defineEmits<{ refresh: [] }>();
const { identityKey, userId, account, pending, busy, error, reset, run } = useSocialOwner();
const registered = ref<boolean | null>(null);
const endpoint = '/web-api/event-actions.php';

function checked(data: unknown, id: number, viewer: number, action?: string) {
  const state = data as Record<string, unknown>;
  if (
    !state ||
    state.eventId !== id ||
    state.viewerId !== viewer ||
    typeof state.registered !== 'boolean' ||
    (action
      ? state.action !== action || typeof state.replayed !== 'boolean'
      : typeof state.registrationOpen !== 'boolean')
  )
    throw new Error(tr('活动响应格式异常，请刷新后重试。'));
  return state;
}

async function load() {
  const id = props.event.id,
    viewer = userId();
  if (!viewer || !props.event.registrationOpen) return;
  const state = await run(false, async (signal) =>
    checked(await readJson<unknown>(endpoint + '?view=signup&event_id=' + id, signal), id, viewer),
  );
  if (!state) return;
  if (!state.registrationOpen) {
    registered.value = null;
    emit('refresh');
    return;
  }
  registered.value = state.registered as boolean;
}

watch(
  [identityKey, () => props.event.id, () => props.event.registrationOpen],
  () => {
    reset();
    registered.value = null;
    void load();
  },
  { immediate: true, flush: 'sync' },
);

async function change() {
  const id = props.event.id,
    viewer = userId(),
    csrf = account.session.value?.csrf;
  if (
    !props.event.registrationOpen ||
    !viewer ||
    !csrf ||
    pending.value ||
    busy.value ||
    registered.value === null
  )
    return;
  const action = registered.value ? 'unregister' : 'register';
  const state = await run(true, async (signal) =>
    checked(
      await postJson<unknown>(
        endpoint,
        { action, eventId: id, csrf, requestId: requestKey() },
        'event-actions',
        signal,
      ),
      id,
      viewer,
      action,
    ),
  );
  if (state) {
    registered.value = state.registered as boolean;
    emit('refresh');
  } else if (error.value) {
    registered.value = null;
    emit('refresh');
  }
}
</script>

<template>
  <div class="early">
    <div class="copy" role="status">
      <strong
        ><AppIcon :name="registered ? 'check' : 'users'" :size="18" />{{
          !event.registrationOpen
            ? tr('提前报名')
            : registered
              ? tr('已提前报名')
              : tr('提前报名中')
        }}</strong
      >
      <span v-if="!event.registrationOpen"
        >{{ tr('{0} 开放报名', event.registrationOpensAt) }} · {{ tr('北京时间') }}</span
      >
      <span v-else>{{
        registered
          ? tr('开赛前可取消。投稿开放后，请再提交参赛谱面。')
          : tr('现在只需报名，无需选谱。未提前报名也可在投稿开放后参赛。')
      }}</span>
    </div>
    <template v-if="event.registrationOpen">
      <UiLink
        v-if="!userId() && !account.pending.value"
        class="btn btn-primary"
        variant="filled"
        :to="{ path: '/login', query: { return: '/event?id=' + event.id } }"
        >{{ tr('登录后报名') }}</UiLink
      >
      <UiButton v-else-if="error" class="btn btn-ghost" type="button" @click="load">{{
        tr('刷新')
      }}</UiButton>
      <UiButton
        v-else
        class="btn"
        :class="registered ? 'btn-ghost' : 'btn-primary'"
        :variant="registered ? 'glass' : 'filled'"
        :disabled="busy || pending || registered === null"
        type="button"
        @click="change"
        >{{ registered ? tr('取消报名') : tr('提前报名') }}</UiButton
      >
    </template>
    <p v-if="error" role="alert">{{ error }}</p>
  </div>
</template>

<style scoped>
.early,
.copy strong {
  display: flex;
  align-items: center;
  gap: 8px;
}
.early {
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 14px;
  margin-block: 4px 18px;
}
.copy {
  display: grid;
  flex: 1 1 280px;
  gap: 5px;
}
.copy strong {
  font-size: 1.06rem;
}
.copy span {
  opacity: 0.84;
  line-height: 1.6;
}
.early [role='alert'] {
  flex-basis: 100%;
}
@media (max-width: 550px) {
  .early > :deep(:is(.btn, .glisse-control)) {
    width: 100%;
  }
}
</style>
