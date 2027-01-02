<script setup lang="ts">
// SPDX-License-Identifier: AGPL-3.0-only
import AppIcon from '../../components/AppIcon.vue';
import { tr } from '../../i18n';
import { banDate } from './staff';

defineProps<{ until: number | null; context: 'login' | 'session' | 'profile' | 'staff' }>();
defineEmits<{ dismiss: [] }>();
</script>

<template>
  <aside
    class="ban-notice"
    :class="'ban-' + context"
    :role="context === 'profile' || context === 'staff' ? 'status' : 'alert'"
  >
    <div class="ban-emblem"><AppIcon name="lock" :size="context === 'login' ? 30 : 21" /></div>
    <div class="ban-copy">
      <h2 v-if="context === 'login'">{{ tr('账号已被封禁') }}</h2>
      <strong v-else>{{
        context === 'session' ? tr('账号已被封禁，已退出登录') : tr('此账号已被封禁')
      }}</strong>
      <p v-if="context === 'login'">
        {{
          until ? tr('封禁期间无法登录。解除后，请重新登录。') : tr('当前无法使用这个账号登录。')
        }}
      </p>
      <div class="ban-term">
        <AppIcon v-if="context === 'login'" name="calendar" :size="18" />
        <span>{{ until ? tr('预计解除时间') : tr('未设置自动解封时间') }}</span>
        <time v-if="until" :datetime="new Date(until * 1000).toISOString()">{{
          banDate(until)
        }}</time>
      </div>
      <p v-if="context === 'login'" class="ban-help">
        {{ tr('如有疑问，请联系社区管理员核实。请勿提供密码或验证码。') }}
      </p>
    </div>
    <button
      v-if="context === 'session'"
      type="button"
      :aria-label="tr('关闭')"
      class="ban-dismiss"
      @click="$emit('dismiss')"
    >
      <AppIcon name="close" :size="18" />
    </button>
  </aside>
</template>

<style scoped>
.ban-notice {
  --ban-tone: color-mix(in srgb, #e66348 75%, var(--color-base-content));
  --ban-ink: color-mix(in srgb, var(--color-base-content) 74%, transparent);
  display: flex;
  align-items: center;
  gap: 0.85rem;
  color: var(--color-base-content);
  border: 1px solid color-mix(in srgb, var(--ban-tone) 27%, transparent);
  background: color-mix(in srgb, var(--ban-tone) 7%, var(--color-base-100));
  border-radius: 12px;
  padding: 0.95rem 1.1rem;
  font-size: 0.94rem;
  text-align: left;
  line-height: 1.55;
  overflow-wrap: anywhere;
}
.ban-profile,
.ban-session {
  margin-block: 1rem;
}
.ban-emblem {
  display: grid;
  flex: none;
  place-items: center;
  width: 38px;
  height: 38px;
  color: var(--ban-tone);
  background: color-mix(in srgb, var(--ban-tone) 13%, transparent);
  border-radius: 50%;
}
.ban-copy {
  min-width: 0;
  display: flex;
  align-items: baseline;
  gap: 0.15rem 1.15rem;
  flex-wrap: wrap;
}
.ban-copy strong {
  font-weight: 680;
}
.ban-term {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 0.15rem 0.65rem;
  font-size: 0.87rem;
  color: var(--ban-ink);
}
.ban-term time {
  color: var(--color-base-content);
  font-variant-numeric: tabular-nums;
  font-weight: 550;
}
.ban-notice .ban-dismiss {
  display: grid;
  place-items: center;
  width: 38px;
  height: 38px;
  flex: none;
  margin-left: auto;
  border-radius: 8px;
  color: var(--ban-ink);
}
.ban-dismiss:hover {
  background: color-mix(in srgb, var(--ban-tone) 12%, transparent);
}
.ban-login {
  display: block;
  background: none;
  border: 0;
  padding: 0;
}
.ban-login .ban-emblem {
  width: 58px;
  height: 58px;
  margin: 0 0 1.25rem;
}
.ban-login .ban-copy {
  display: block;
}
.ban-login h2 {
  font-size: 1.55rem;
  font-weight: 720;
  margin: 0 0 0.45rem;
  line-height: 1.35;
}
.ban-login p {
  color: var(--ban-ink);
  line-height: 1.75;
  margin: 0;
}
.ban-login .ban-term {
  display: grid;
  grid-template-columns: auto 1fr;
  column-gap: 0.6rem;
  padding: 1rem;
  background: color-mix(in srgb, var(--ban-tone) 7%, transparent);
  border: 1px solid color-mix(in srgb, var(--ban-tone) 22%, transparent);
  border-radius: 12px;
  margin: 1.35rem 0 1.1rem;
}
.ban-login .ban-term svg {
  color: var(--ban-tone);
}
.ban-login time {
  grid-column: 2;
  font-size: 1.04rem;
}
.ban-login .ban-help {
  font-size: 0.875rem;
}
@media (max-width: 560px) {
  .ban-notice:not(.ban-login) .ban-copy {
    align-items: flex-start;
    flex-direction: column;
  }
  .ban-notice:not(.ban-login) {
    align-items: flex-start;
    padding: 0.9rem;
    gap: 0.65rem;
  }
  .ban-notice:not(.ban-login) .ban-term {
    display: grid;
    gap: 1px;
    font-size: 0.82rem;
  }
  .ban-notice:not(.ban-login) .ban-emblem {
    width: 32px;
    height: 32px;
  }
  .ban-notice .ban-dismiss {
    margin: -0.4rem -0.4rem 0 auto;
  }
}
</style>
