<script setup lang="ts">
import { computed, onMounted, onBeforeUnmount, ref, watch } from 'vue';
import { tr } from '../../i18n';
import UiButton from '../../components/UiButton.vue';
import AppIcon from '../../components/AppIcon.vue';
import EarlyRegistration from '../event-actions/EarlyRegistration.vue';
import { eventCalendar, milestones } from './eventCalendar';
import type { CommunityEvent } from './types';

const props = defineProps<{ event: CommunityEvent }>();
const emit = defineEmits<{ refresh: [] }>();
const next = computed(() => milestones(props.event)[0]);
const now = ref(Date.now());
let skew = 0;
let lastRefresh = -Infinity;
let pendingRetries = 0;
let timer: number | undefined;

const countdown = computed(() => {
  const t = next.value;
  if (!t) return '';
  const rest = Math.max(0, Math.ceil((t.at - now.value) / 1000));
  if (!rest) return tr('正在更新…');
  const clock = [Math.floor(rest / 3600) % 24, Math.floor(rest / 60) % 60, rest % 60]
    .map((n) => String(n).padStart(2, '0'))
    .join(':');
  return rest >= 86400 ? tr('{0} 天', Math.floor(rest / 86400)) + ' ' + clock : clock;
});
function tick() {
  if (document.hidden) return;
  now.value = Date.now() + skew;
  if (
    props.event.serverTime &&
    ((next.value && next.value.at <= now.value) ||
      (props.event.releasePending && pendingRetries < 10)) &&
    Date.now() - lastRefresh > 15000
  ) {
    lastRefresh = Date.now();
    if (props.event.releasePending) pendingRetries++;
    emit('refresh');
  }
}
watch(
  () => props.event,
  (event, previous) => {
    if (event.id !== previous?.id || !event.releasePending) pendingRetries = 0;
    if (!previous || milestones(previous)[0]?.at !== milestones(event)[0]?.at)
      lastRefresh = -Infinity;
    skew = Number.isSafeInteger(event.serverTime)
      ? Number(event.serverTime) * 1000 - Date.now()
      : 0;
    now.value = Date.now() + skew;
  },
  { immediate: true },
);
onMounted(() => {
  timer = window.setInterval(tick, 1000);
  document.addEventListener('visibilitychange', tick);
});
onBeforeUnmount(() => {
  clearInterval(timer);
  document.removeEventListener('visibilitychange', tick);
});
function save() {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(
    new Blob([eventCalendar(props.event, now.value)], { type: 'text/calendar;charset=utf-8' }),
  );
  link.download = 'opensekai-event-' + props.event.id + '.ics';
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 30000);
}
</script>

<template>
  <p v-if="event.releasePending" class="event-description" role="status">
    {{ tr('已截止，正在分批公开参赛作品。') }}
    <UiButton class="btn btn-sm btn-ghost" type="button" @click="emit('refresh')">{{
      tr('刷新')
    }}</UiButton>
  </p>
  <aside v-else-if="next" class="schedule" :aria-label="tr('活动日程')">
    <EarlyRegistration
      v-if="event.registrationOpensAt && event.phase === 'upcoming'"
      :key="event.id"
      :event="event"
      @refresh="emit('refresh')"
    />
    <div class="times">
      <p v-if="event.concealed" class="reveal">
        <AppIcon name="clock" :size="18" />{{
          event.profile?.mode === 'limited' ? tr('曲目公布') : tr('主题公布')
        }}
        · {{ event.policy?.revealAt }}
        {{ tr('北京时间') }}
      </p>
      <p>
        <span>{{ tr('距{0}', next.name) }}</span
        ><strong class="remaining">{{ countdown }}</strong>
      </p>
      <UiButton class="btn btn-sm btn-ghost" size="md" type="button" @click="save"
        ><AppIcon name="calendar" :size="16" />{{ tr('添加到日历') }}</UiButton
      >
    </div>
    <p
      v-if="event.policy?.newOnly || event.policy?.entryLimit || event.policy?.sealed"
      class="conditions"
    >
      <span v-if="event.policy.newOnly">{{ tr('仅限开放投稿后上传的新作') }}</span>
      <span v-if="event.policy.entryLimit">{{
        tr('每人限投 {0} 份', event.policy.entryLimit)
      }}</span>
      <span v-if="event.policy.sealed">{{ tr('截止前封谱，截止自动公开') }}</span>
    </p>
  </aside>
</template>
<style scoped>
.schedule {
  padding-block: 14px;
  border-block: 1px solid color-mix(in srgb, currentColor 15%, transparent);
  font-size: 0.91rem;
  margin-block: 16px;
}
.times,
.times p,
.conditions {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
}
.times {
  gap: 8px 20px;
}
.reveal,
.remaining {
  font-weight: 700;
}
.remaining {
  font-variant-numeric: tabular-nums;
  font-size: 1.08rem;
}
.schedule p {
  margin: 0;
}
.schedule .conditions {
  margin-top: 6px;
  column-gap: 18px;
  font-size: 0.86rem;
}
.conditions span {
  opacity: 0.84;
}
</style>
