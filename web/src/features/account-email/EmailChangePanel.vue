<script setup lang="ts">
import { tr } from '../../i18n';

import { computed, onBeforeUnmount, ref, watch } from 'vue';
import AppIcon from '../../components/AppIcon.vue';
import UiButton from '../../components/UiButton.vue';
import TurnstileChallenge from '../account/TurnstileChallenge.vue';
import { useAccount } from '../account/useAccount';
import { useEmailChange } from './useEmailChange';
import type { EmailChangeAction, EmailChangeChallenge } from './contract';
const emit = defineEmits<{ completed: [] }>();
const account = useAccount(),
  change = useEmailChange();
const open = ref(false),
  newEmail = ref(''),
  currentCode = ref(''),
  newCode = ref(''),
  token = ref(''),
  challengeKey = ref(0),
  current = ref<EmailChangeChallenge | null>(null),
  destination = ref<EmailChangeChallenge | null>(null),
  verified = ref(false),
  notice = ref(''),
  localError = ref(''),
  finished = ref(false),
  currentRetryUntil = ref(0),
  newRetryUntil = ref(0),
  now = ref(Date.now());
const timer = setInterval(() => {
  now.value = Date.now();
}, 1000);
onBeforeUnmount(() => clearInterval(timer));
const currentCooldown = computed(() =>
  Math.max(0, Math.ceil((currentRetryUntil.value - now.value) / 1000)),
);
const newCooldown = computed(() =>
  Math.max(0, Math.ceil((newRetryUntil.value - now.value) / 1000)),
);
const marker = () => {
  const session = account.session.value;
  return session?.user ? `${session.user.id}:${session.csrf}` : '';
};
function onToken(value: string) {
  token.value = value;
}
function clearFlow() {
  current.value = null;
  destination.value = null;
  currentRetryUntil.value = 0;
  newRetryUntil.value = 0;
  verified.value = false;
  currentCode.value = '';
  newCode.value = '';
  token.value = '';
  challengeKey.value++;
}
watch(
  marker,
  (value) => {
    clearFlow();
    newEmail.value = '';
    open.value = false;
    localError.value = '';
    if (value) {
      finished.value = false;
      notice.value = '';
    }
  },
  { flush: 'sync' },
);
watch(newEmail, () => {
  if (current.value) clearFlow();
});
async function expand() {
  open.value = !open.value;
  if (open.value) {
    finished.value = false;
    notice.value = '';
    await change.load();
  }
}
async function recheck() {
  const fresh = await account.refresh();
  if (fresh?.user) {
    change.reset();
    clearFlow();
    newEmail.value = '';
    open.value = true;
    await change.load();
    notice.value = tr('账户仍可登录，请确认当前绑定邮箱后重新开始验证。');
  } else {
    notice.value = tr('当前会话已失效，请重新登录检查绑定邮箱。未确认结果前不要重复改绑。');
  }
}
async function perform(action: EmailChangeAction) {
  localError.value = '';
  notice.value = '';
  if (!token.value) {
    localError.value = tr('请先完成人机验证。');
    return;
  }
  const email = newEmail.value.trim().toLowerCase();
  if (
    action === 'send-current' &&
    (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254)
  ) {
    localError.value = tr('请填写有效的新邮箱。');
    return;
  }
  if (action === 'verify-current' && !/^\d{6}$/.test(currentCode.value)) {
    localError.value = tr('请填写当前邮箱收到的六位验证码。');
    return;
  }
  if (action === 'complete' && !/^\d{6}$/.test(newCode.value)) {
    localError.value = tr('请填写新邮箱收到的六位验证码。');
    return;
  }
  const fields: Record<string, string> =
    action === 'send-current'
      ? { newEmail: email }
      : action === 'verify-current'
        ? { currentChallengeId: current.value?.challengeId ?? '', code: currentCode.value }
        : action === 'send-new'
          ? { currentChallengeId: current.value?.challengeId ?? '' }
          : {
              currentChallengeId: current.value?.challengeId ?? '',
              newChallengeId: destination.value?.challengeId ?? '',
              code: newCode.value,
            };
  const human = token.value;
  token.value = '';
  challengeKey.value++;
  const result = await change.submit(
    action,
    fields,
    human,
    action === 'send-current'
      ? account.session.value?.user?.email
      : action === 'send-new'
        ? email
        : '',
  );
  if (!result) return;
  if (result.action === 'send-current') {
    current.value = result;
    currentRetryUntil.value = Date.now() + result.retryAfter * 1000;
    destination.value = null;
    verified.value = false;
    currentCode.value = '';
    notice.value = tr('验证码已发送到当前绑定邮箱。新邮箱还未生效。');
  } else if (result.action === 'verify-current') {
    verified.value = true;
    currentCode.value = '';
    notice.value = tr('当前邮箱已验证。请继续发送新邮箱验证码。');
  } else if (result.action === 'send-new') {
    destination.value = result;
    newRetryUntil.value = Date.now() + result.retryAfter * 1000;
    newCode.value = '';
    notice.value = tr('验证码已发送到新邮箱，确认完成后才会改绑。');
  } else {
    finished.value = true;
    notice.value = tr(
      '邮箱已更换。所有设备已退出登录，请使用新邮箱重新登录；GitHub 仍指向原账号。',
    );
    clearFlow();
    emit('completed');
    await account.refresh();
  }
}
</script>
<template>
  <section class="email-change-panel" aria-labelledby="email-change-title">
    <header>
      <div>
        <h2 id="email-change-title"><AppIcon name="mail" :size="20" />{{ tr('更换绑定邮箱') }}</h2>
        <p>{{ tr('双邮箱验证，保护账号与谱师资料。') }}</p>
      </div>
      <UiButton
        type="button"
        v-if="account.session.value?.user && !finished"
        class="btn btn-outline"
        :disabled="change.busy.value"
        :aria-expanded="open"
        @click="expand"
      >
        {{ open ? tr('收起') : tr('更换邮箱') }}
      </UiButton>
    </header>
    <p v-if="notice" class="email-change-notice" role="status">{{ notice }}</p>
    <div v-if="open && !finished" class="email-change-body" :aria-busy="change.busy.value">
      <p v-if="change.data.value">{{ change.data.value.reason }}</p>
      <p v-if="change.busy.value" role="status">{{ tr('正在处理验证请求，请勿重复提交…') }}</p>
      <form v-if="change.data.value?.canChange && !change.uncertain.value" @submit.prevent>
        <p class="email-change-current">
          {{ tr('当前邮箱：') }}<span>{{ change.data.value.email }}</span>
        </p>
        <label for="email-change-target">{{ tr('新邮箱') }}</label>
        <input
          id="email-change-target"
          v-model="newEmail"
          class="input input-bordered"
          type="email"
          maxlength="254"
          autocomplete="email"
          :disabled="change.busy.value || !!current"
          :placeholder="tr('推荐 QQ 邮箱')"
        />
        <p class="email-change-hint">
          {{
            tr(
              '暂不支持 Gmail。验证完成前不会更改邮箱。原邮箱无法收信时，请通过工单联系管理员，不提供绕过验证入口。',
            )
          }}
        </p>
        <ol class="email-change-steps">
          <li :class="{ done: verified }">
            <h3>
              <AppIcon :name="verified ? 'check' : 'lock'" :size="17" />{{ tr('验证当前邮箱') }}
            </h3>
            <p>{{ tr('验证码发送至当前绑定邮箱，用于确认是本人操作。') }}</p>
            <UiButton
              type="button"
              class="btn btn-outline"
              :disabled="
                change.busy.value || verified || currentCooldown > 0 || !token || !newEmail
              "
              @click="perform('send-current')"
            >
              {{
                currentCooldown
                  ? tr('{0} 秒后可重发', currentCooldown)
                  : current
                    ? tr('重新发送当前邮箱验证码')
                    : tr('发送当前邮箱验证码')
              }}
            </UiButton>
            <template v-if="current && !verified">
              <label for="email-change-current-code">{{ tr('当前邮箱验证码') }}</label>
              <input
                id="email-change-current-code"
                v-model="currentCode"
                class="input input-bordered"
                inputmode="numeric"
                autocomplete="one-time-code"
                maxlength="6"
                :disabled="change.busy.value"
              />
              <UiButton
                type="button"
                class="btn btn-primary"
                variant="filled"
                :disabled="change.busy.value || !token || currentCode.length !== 6"
                @click="perform('verify-current')"
              >
                {{ tr('验证当前邮箱') }}
              </UiButton>
            </template>
          </li>
          <li :class="{ done: !!destination }">
            <h3><AppIcon name="mail" :size="17" />{{ tr('验证新邮箱') }}</h3>
            <p>{{ tr('当前邮箱通过后，才能向所填写的新地址发送验证码。') }}</p>
            <UiButton
              type="button"
              class="btn btn-outline"
              :disabled="change.busy.value || !verified || newCooldown > 0 || !token"
              @click="perform('send-new')"
            >
              {{
                newCooldown
                  ? tr('{0} 秒后可重发', newCooldown)
                  : destination
                    ? tr('重新发送新邮箱验证码')
                    : tr('发送新邮箱验证码')
              }}
            </UiButton>
            <template v-if="destination">
              <label for="email-change-new-code">{{ tr('新邮箱验证码') }}</label>
              <input
                id="email-change-new-code"
                v-model="newCode"
                class="input input-bordered"
                inputmode="numeric"
                autocomplete="one-time-code"
                maxlength="6"
                :disabled="change.busy.value"
              />
              <UiButton
                type="button"
                class="btn btn-primary"
                variant="filled"
                :disabled="change.busy.value || !token || newCode.length !== 6"
                @click="perform('complete')"
              >
                {{ tr('确认更换并退出所有设备') }}
              </UiButton>
            </template>
          </li>
        </ol>
        <TurnstileChallenge
          :key="challengeKey"
          :site-key="account.session.value?.turnstile.siteKey ?? ''"
          :disabled="change.busy.value"
          v-on="{ token: onToken }"
        />
        <UiButton
          type="button"
          v-if="current"
          class="btn btn-ghost"
          :disabled="change.busy.value"
          @click="
            clearFlow();
            newEmail = '';
          "
        >
          {{ tr('重新开始') }}
        </UiButton>
      </form>
      <p v-if="localError || change.error.value" class="email-change-error" role="alert">
        {{ localError || change.error.value }}
      </p>
      <UiButton
        type="button"
        v-if="change.uncertain.value"
        class="btn btn-outline"
        :disabled="account.pending.value"
        @click="recheck"
      >
        {{ tr('重新检查账户状态') }}
      </UiButton>
      <UiButton
        type="button"
        v-if="!change.data.value && !change.busy.value"
        class="btn btn-outline"
        @click="change.load"
      >
        {{ tr('重新检查') }}
      </UiButton>
    </div>
  </section>
</template>
<style scoped>
.email-change-panel {
  border: 1px solid var(--line);
  border-radius: var(--radius-lg, 20px);
  background: var(--surface);
  padding: 24px;
  min-width: 0;
}
header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
}
h2,
h3 {
  display: flex;
  align-items: center;
  gap: 8px;
  margin: 0;
}
h2 {
  font-size: 1.15rem;
}
h3 {
  font-size: 1rem;
}
p {
  color: var(--muted);
  line-height: 1.7;
  margin: 8px 0 0;
  overflow-wrap: anywhere;
}
.email-change-body {
  margin-top: 20px;
  border-top: 1px solid var(--line);
  padding-top: 16px;
}
form {
  display: grid;
  gap: 12px;
  margin-top: 16px;
}
label {
  font-size: 0.88rem;
  font-weight: 600;
}
.input {
  width: 100%;
  min-width: 0;
}
.email-change-current span {
  color: var(--text);
}
.email-change-hint {
  font-size: 0.82rem;
  margin-top: 0;
}
.email-change-steps {
  list-style: none;
  padding: 0;
  margin: 8px 0;
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 16px;
}
li {
  min-width: 0;
  padding: 20px;
  border: 1px solid var(--line);
  border-radius: 16px;
  display: flex;
  flex-direction: column;
  align-items: stretch;
  gap: 12px;
}
li.done {
  border-color: var(--accent);
}
li p {
  margin: 0;
  font-size: 0.85rem;
}
.btn {
  min-height: 44px;
  height: auto;
  white-space: normal;
}
.email-change-notice {
  padding: 14px 16px;
  border-radius: 12px;
  background: var(--accent-soft);
  color: var(--text);
}
.email-change-error {
  color: var(--error, #b3261e);
}
@media (max-width: 640px) {
  .email-change-panel {
    padding: 18px;
  }
  header {
    align-items: flex-start;
    flex-wrap: wrap;
  }
  .email-change-steps {
    grid-template-columns: 1fr;
  }
  li {
    padding: 16px;
  }
}
</style>
