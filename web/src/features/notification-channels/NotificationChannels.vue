<script setup lang="ts">
import { tr } from '../../i18n';

import UiButton from '../../components/UiButton.vue';

import { computed, onBeforeUnmount, ref, watch } from 'vue';
import AppIcon from '../../components/AppIcon.vue';
import TurnstileChallenge from '../account/TurnstileChallenge.vue';
import {
  notificationTypes,
  notificationTypeLabels,
  type NotificationType,
  type ChannelAction,
} from './contract';
import { useNotificationChannels } from './useNotificationChannels';

const channels = useNotificationChannels();
const types = ref<NotificationType[]>([...notificationTypes]),
  proof = ref(''),
  code = ref(''),
  token = ref('');
const cooldown = ref(0),
  copied = ref(''),
  verifying = ref(false);
const challenge = ref<InstanceType<typeof TurnstileChallenge>>();
function acceptVerification(value: string) {
  token.value = value;
}
let cooldownTimer: ReturnType<typeof setTimeout> | undefined;
function tick() {
  clearTimeout(cooldownTimer);
  if (cooldown.value > 0)
    cooldownTimer = setTimeout(() => {
      cooldown.value--;
      tick();
    }, 1000);
}
onBeforeUnmount(() => clearTimeout(cooldownTimer));
const locked = computed(() => channels.busy.value || channels.pending.value);
const feedUrl = computed(() =>
  channels.feedPath.value ? `${window.location.origin}${channels.feedPath.value}` : '',
);
watch(
  channels.identityKey,
  () => {
    proof.value = '';
    code.value = '';
    token.value = '';
    cooldown.value = 0;
    clearTimeout(cooldownTimer);
    verifying.value = false;
    copied.value = '';
    if (channels.account.session.value?.user) void channels.load();
  },
  { immediate: true, flush: 'sync' },
);
watch(
  () => channels.state.value,
  (state) => {
    if (state) types.value = [...state.types];
  },
);
async function save(action: ChannelAction) {
  copied.value = '';
  const result = await channels.save(
    action,
    action === 'email-enable'
      ? { types: types.value, challengeId: proof.value, code: code.value }
      : action === 'email-update'
        ? { types: types.value }
        : {},
  );
  if (result && action.startsWith('email-')) {
    proof.value = '';
    code.value = '';
    verifying.value = false;
  }
}
async function sendCode() {
  if (cooldown.value > 0) return;
  const marker = channels.identityKey();
  const result = await channels.sendCode(token.value);
  if (marker !== channels.identityKey()) return;
  token.value = '';
  challenge.value?.reset();
  if (result) {
    proof.value = result.challengeId;
    code.value = '';
    cooldown.value = result.retryAfter;
    tick();
  }
}
async function copy() {
  copied.value = '';
  try {
    await navigator.clipboard.writeText(feedUrl.value);
    copied.value = tr('私密链接已复制，请勿分享给他人。');
  } catch {
    copied.value = tr('浏览器未允许复制，请手动选择上方地址。');
  }
}
</script>
<template>
  <section
    v-if="channels.account.session.value?.user"
    class="notification-channels"
    aria-labelledby="notification-channel-heading"
  >
    <header class="channel-heading">
      <div>
        <h2 id="notification-channel-heading">
          <AppIcon name="settings" :size="20" />{{ tr('通知渠道') }}
        </h2>
        <p>{{ tr('站内信始终保留；由你决定是否在站外接收提醒。') }}</p>
      </div>
      <UiButton class="btn btn-ghost" :disabled="locked" @click="channels.load">
        <AppIcon name="refresh" :size="16" />{{ tr('刷新状态') }}
      </UiButton>
    </header>
    <p v-if="channels.pending.value && !channels.state.value" role="status">
      {{ tr('正在读取通知设置…') }}
    </p>
    <div v-if="channels.state.value" class="channel-grid">
      <section aria-labelledby="private-feed-heading" class="channel-card">
        <header>
          <span class="channel-symbol"><AppIcon name="rss" :size="22" /></span>
          <div>
            <h3 id="private-feed-heading">{{ tr('私密 RSS') }}</h3>
            <span class="channel-state">{{
              channels.state.value.rssEnabled ? tr('已开启') : tr('默认关闭')
            }}</span>
          </div>
        </header>
        <p>
          {{
            tr(
              '在阅读器中订阅自己的站内信。链接等同于读取消息的钥匙，请勿分享；重新生成或关闭后，旧地址立即失效。',
            )
          }}
        </p>
        <div class="channel-actions">
          <UiButton class="btn btn-outline" :disabled="locked" @click="save('rss-create')">
            <AppIcon :name="channels.state.value.rssEnabled ? 'refresh' : 'plus'" :size="16" />{{
              channels.state.value.rssEnabled ? tr('重新生成链接') : tr('开启私密 RSS')
            }}</UiButton
          ><UiButton
            v-if="channels.state.value.rssEnabled"
            class="btn btn-ghost"
            :disabled="locked"
            @click="save('rss-disable')"
          >
            {{ tr('关闭 RSS') }}
          </UiButton>
        </div>
        <div v-if="feedUrl" class="private-feed-box">
          <label for="notification-private-feed">{{ tr('私密地址（仅本次显示）') }}</label
          ><input
            id="notification-private-feed"
            :value="feedUrl"
            readonly
            autocomplete="off"
            spellcheck="false"
          /><UiButton class="btn btn-ghost" @click="copy">{{ tr('复制地址') }}</UiButton>
          <p v-if="copied" role="status">{{ copied }}</p>
        </div>
        <small v-else-if="channels.state.value.rssEnabled">{{
          tr('链接不保存在浏览器，也不能再次取回。未保存时请重新生成。')
        }}</small>
      </section>
      <section aria-labelledby="mail-channel-heading" class="channel-card">
        <header>
          <span class="channel-symbol"><AppIcon name="mail" :size="22" /></span>
          <div>
            <h3 id="mail-channel-heading">{{ tr('邮件提醒') }}</h3>
            <span class="channel-state">{{
              channels.state.value.emailEnabled ? tr('已开启') : tr('默认关闭')
            }}</span>
          </div>
        </header>
        <p>
          {{
            tr('仅发送开启后产生、符合所选类型的新消息，不补发历史记录。开启时需验证当前账号邮箱。')
          }}
        </p>
        <p class="channel-address">
          {{ channels.state.value.email ?? tr('当前未绑定可接收邮件的邮箱') }}
        </p>
        <fieldset :disabled="locked">
          <legend>{{ tr('接收哪些消息') }}</legend>
          <label v-for="type in notificationTypes" :key="type" class="channel-type"
            ><input v-model="types" type="checkbox" :value="type" />{{
              notificationTypeLabels[type]
            }}</label
          >
        </fieldset>
        <div v-if="channels.state.value.emailEnabled" class="channel-actions">
          <UiButton
            class="btn btn-outline"
            :disabled="locked || !types.length"
            @click="save('email-update')"
          >
            <AppIcon name="check" :size="16" />{{ tr('保存类型') }}</UiButton
          ><UiButton class="btn btn-ghost" :disabled="locked" @click="save('email-disable')">
            {{ tr('关闭邮件提醒') }}
          </UiButton>
        </div>
        <UiButton
          v-else-if="!verifying"
          class="btn btn-outline"
          :disabled="locked || !channels.state.value.emailAvailable"
          @click="verifying = true"
        >
          <AppIcon name="mail" :size="16" />{{ tr('验证邮箱并开启') }}
        </UiButton>
        <form v-else class="channel-proof" @submit.prevent="save('email-enable')">
          <TurnstileChallenge
            ref="challenge"
            :site-key="channels.account.session.value.turnstile.siteKey"
            :disabled="locked"
            v-on="{ token: acceptVerification }"
          />
          <UiButton
            type="button"
            class="btn btn-outline"
            :disabled="locked || !token || cooldown > 0"
            @click="sendCode"
          >
            {{ cooldown > 0 ? tr('{0} 秒后可重发', cooldown) : tr('发送验证邮件') }}
          </UiButton>
          <label for="notification-email-code">{{ tr('当前邮箱验证码') }}</label
          ><input
            id="notification-email-code"
            v-model="code"
            inputmode="numeric"
            autocomplete="one-time-code"
            maxlength="6"
            pattern="[0-9]{6}"
            :placeholder="tr('6 位验证码')"
            :disabled="locked || !proof"
          />
          <div class="channel-actions">
            <UiButton
              variant="filled"
              class="btn btn-primary"
              :disabled="locked || !proof || !/^[0-9]{6}$/.test(code) || !types.length"
              type="submit"
            >
              <AppIcon name="check" :size="16" />{{ tr('确认开启') }}</UiButton
            ><UiButton
              class="btn btn-ghost"
              type="button"
              :disabled="locked"
              @click="
                verifying = false;
                proof = '';
                code = '';
              "
            >
              {{ tr('取消') }}
            </UiButton>
          </div>
          <small>{{
            tr(
              '验证码 10 分钟内有效。发送成功后请等待至少 1 分钟再重发；失败不会触发成功发送冷却。',
            )
          }}</small>
        </form>
        <p
          v-if="
            channels.state.value.delivery.pending ||
            channels.state.value.delivery.failed ||
            channels.state.value.delivery.uncertain
          "
          class="delivery-summary"
        >
          {{ tr('待处理') }} {{ channels.state.value.delivery.pending }} {{ tr('· 发送失败') }}
          {{ channels.state.value.delivery.failed }} {{ tr('· 结果未确认') }}
          {{ channels.state.value.delivery.uncertain
          }}{{ tr('。未确认的邮件不会自动重复发送，站内信不受影响。') }}
        </p>
      </section>
    </div>
    <p v-if="channels.notice.value" class="channel-notice" role="status">
      {{ channels.notice.value }}
    </p>
    <p v-if="channels.error.value" class="channel-error" role="alert">
      {{ channels.error.value }} {{ tr('如提交结果不确定，请先刷新状态。') }}
    </p>
  </section>
</template>
<style scoped>
.notification-channels {
  --channel-muted: color-mix(in srgb, var(--color-base-content) 65%, transparent);
  margin-block: 28px;
  min-width: 0;
}
.channel-heading {
  display: flex;
  gap: 16px;
  justify-content: space-between;
  align-items: flex-start;
  margin-bottom: 16px;
}
.channel-heading h2 {
  display: flex;
  align-items: center;
  gap: 8px;
  margin: 0 0 6px;
  font-size: 1.25rem;
}
.channel-heading p,
.channel-card p {
  color: var(--channel-muted);
  font-size: 0.8125rem;
  line-height: 1.8;
  margin: 8px 0 16px;
}
.channel-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 16px;
}
.channel-card {
  min-width: 0;
  padding: 24px;
  border: 1px solid var(--color-base-300);
  border-radius: 20px;
  background: var(--color-base-100);
}
.channel-card header {
  display: flex;
  gap: 12px;
  align-items: center;
}
.channel-card h3 {
  font-size: 1rem;
  margin: 0 0 4px;
}
.channel-state {
  font-size: 0.75rem;
  color: var(--channel-muted);
}
.channel-symbol {
  display: grid;
  place-items: center;
  width: 44px;
  height: 44px;
  flex: 0 0 44px;
  border-radius: 14px;
  color: var(--color-primary);
  background: var(--color-secondary);
}
.channel-actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  margin-top: 14px;
}
.channel-card .channel-address {
  color: var(--color-base-content);
  font-weight: 600;
  overflow-wrap: anywhere;
}
.channel-card fieldset {
  border: 0;
  padding: 0;
  margin: 16px 0;
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px 12px;
}
.channel-card legend {
  font-size: 0.75rem;
  color: var(--channel-muted);
  margin-bottom: 8px;
}
.channel-type {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 0.75rem;
  min-height: 44px;
}
.channel-type input {
  accent-color: var(--color-primary);
  width: 16px;
  height: 16px;
  flex: 0 0 auto;
}
.private-feed-box,
.channel-proof {
  display: grid;
  gap: 10px;
  margin-top: 20px;
}
.private-feed-box {
  padding: 14px;
  border-radius: 14px;
  background: var(--color-base-200);
}
.private-feed-box label,
.channel-proof label {
  font-size: 0.75rem;
  font-weight: 600;
}
.private-feed-box input,
.channel-proof input {
  min-width: 0;
  width: 100%;
  border: 1px solid var(--color-base-300);
  border-radius: 12px;
  padding: 12px;
  background: var(--color-base-100);
  color: var(--color-base-content);
  font-size: 0.8125rem;
}
.channel-card small {
  display: block;
  font-size: 0.75rem;
  color: var(--channel-muted);
  line-height: 1.8;
  margin-top: 12px;
}
.channel-notice,
.channel-error {
  padding: 12px 16px;
  margin-top: 14px;
  font-size: 0.8125rem;
  line-height: 1.8;
  border-radius: 12px;
  overflow-wrap: anywhere;
}
.channel-notice {
  background: var(--color-secondary);
  color: var(--color-secondary-content);
}
.channel-error {
  background: color-mix(in srgb, var(--color-error) 12%, transparent);
  color: var(--color-error);
}
.channel-card .delivery-summary {
  margin-top: 16px;
  font-size: 0.75rem;
}
@media (max-width: 760px) {
  .channel-grid {
    grid-template-columns: 1fr;
  }
  .channel-card {
    padding: 20px;
  }
  .channel-heading {
    flex-wrap: wrap;
  }
  .channel-heading .btn {
    margin-left: auto;
  }
  .private-feed-box input,
  .channel-proof input {
    font-size: 1rem;
  }
}
@media (prefers-reduced-motion: no-preference) {
  .channel-card {
    animation: channel-appear 0.25s ease-out;
  }
  @keyframes channel-appear {
    from {
      opacity: 0;
      transform: translateY(6px);
    }
    to {
      opacity: 1;
      transform: none;
    }
  }
}
</style>
