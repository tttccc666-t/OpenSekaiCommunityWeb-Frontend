<script setup lang="ts">
import { tr } from '../../i18n';

import { vGlassPanel } from '../glass/glassPanel';
import UiButton from '../../components/UiButton.vue';
import AccountInput from './AccountInput.vue';

import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import AppIcon from '../../components/AppIcon.vue';
import BanNotice from './BanNotice.vue';
import GlisseControl from '../glass/GlisseControl.vue';
import { surfaceStyle } from '../../lib/preferences';
import {
  accountDestination,
  githubCallbackMessage,
  parseGithubAuthorization,
  type EmailPurpose,
} from './contract';
import { postJson, RequestError } from '../../lib/http';
import { mailboxProblem, useEmailProof } from './emailFlow';
import { useAccount } from './useAccount';
import SonolusAccount from '../sonolus/SonolusAccount.vue';
import TurnstileChallenge from './TurnstileChallenge.vue';
type Mode = 'password' | 'code' | 'register' | 'reset';
const account = useAccount();
const { session, pending, busy, error, ban } = account;
const restricted = ref<HTMLElement>();
watch(
  restricted,
  (panel) => {
    if (!panel) return;
    // Submitting from below the fold on a phone must not leave the title
    // above the sticky header after the form is replaced.
    panel.focus({ preventScroll: true });
    panel.scrollIntoView?.({ block: 'center', behavior: 'instant' });
  },
  { flush: 'post' },
);
const router = useRouter(),
  route = useRoute();
const mode = computed<Mode>(() =>
  ['code', 'register', 'reset'].includes(String(route.query.mode))
    ? (route.query.mode as Mode)
    : 'password',
);
const purpose = computed<EmailPurpose>(() =>
  mode.value === 'register' ? 'register' : mode.value === 'reset' ? 'reset' : 'login',
);
const email = ref(''),
  password = ref(''),
  confirmation = ref(''),
  username = ref(''),
  code = ref(''),
  visible = ref(false),
  token = ref('');
const localError = ref(''),
  sending = ref(false),
  resetComplete = ref(false);
const githubPending = ref(false);
const submitting = computed(() => busy.value && !sending.value);
const modeLocked = computed(() => busy.value || githubPending.value);
const emailCodeEnabled = computed(() => session.value?.capabilities.emailCode === true);
const githubMessage = computed(() => githubCallbackMessage(route.query.github));
const challenge = ref<InstanceType<typeof TurnstileChallenge>>();
const mail = useEmailProof();
const usedChallenges = new Set<string>();
let owner = new AbortController(),
  generation = 0,
  disposed = false;
const destination = computed(() => accountDestination(route.query.return));
const title = computed(() => {
  if (mode.value === 'password') return tr('邮箱密码登录');
  if (mode.value === 'code') return tr('邮箱验证码登录');
  if (mode.value === 'register') return tr('创建社区账号');
  return tr('重置或设置密码');
});
const passwordAutocomplete = computed(() => {
  if (mode.value === 'password') return 'current-password';
  return 'new-password';
});
const available = computed(() =>
  Boolean(
    session.value &&
      (mode.value === 'password' ||
        (mode.value === 'code' && session.value.capabilities.emailCode) ||
        (mode.value === 'register' && session.value.capabilities.registration) ||
        (mode.value === 'reset' && session.value.capabilities.passwordReset)),
  ),
);
const canSend = computed(
  () =>
    available.value &&
    mode.value !== 'password' &&
    !!session.value?.csrf &&
    !!token.value &&
    !busy.value &&
    !githubPending.value &&
    !pending.value &&
    mail.remaining.value === 0,
);
const ready = computed(
  () =>
    available.value &&
    !!session.value?.csrf &&
    !!token.value &&
    !busy.value &&
    !githubPending.value &&
    !pending.value &&
    (mode.value === 'password' || (mail.valid.value && /^\d{6}$/.test(code.value))),
);
function onToken(value: string) {
  token.value = usedChallenges.has(value) ? '' : value;
}
function resetWidget() {
  token.value = '';
  challenge.value?.reset();
}
function clearSecrets() {
  password.value = '';
  confirmation.value = '';
  code.value = '';
  token.value = '';
  visible.value = false;
}
function rebind() {
  generation++;
  owner.abort();
  owner = new AbortController();
  clearSecrets();
  sending.value = false;
  githubPending.value = false;
  localError.value = '';
  resetComplete.value = false;
  account.clearError();
  mail.bind(email.value, purpose.value);
  challenge.value?.reset();
}
watch(() => `${mode.value}:${email.value.trim().toLowerCase()}`, rebind, { immediate: true });
watch(mode, (next) => {
  if (next === 'reset' && !email.value && session.value?.user)
    email.value = session.value.user.email;
});
async function chooseMode(next: Mode) {
  if (modeLocked.value || (next === 'code' && !emailCodeEnabled.value)) return;
  const query: Record<string, string> = {};
  if (next !== 'password') query.mode = next;
  if (typeof route.query.return === 'string') query.return = route.query.return;
  await router.replace({ path: '/login', query });
}
async function switchAccount() {
  email.value = '';
  mail.clear();
  rebind();
  await chooseMode('password');
  account.dismissBan();
  await nextTick();
  document.getElementById('account-email')?.focus();
}
async function githubLogin() {
  if (!session.value?.capabilities.github || busy.value || pending.value || githubPending.value)
    return;
  githubPending.value = true;
  localError.value = '';
  const own = generation,
    signal = owner.signal;
  const timer = window.setTimeout(() => owner.abort(), 15000);
  try {
    const result = await postJson(
      '/web-api/github-start.php',
      { csrf: session.value.csrf, returnPath: destination.value },
      'github-start',
      signal,
    );
    if (disposed || generation !== own || signal.aborted) return;
    window.location.assign(parseGithubAuthorization(result));
  } catch (reason) {
    if (disposed || generation !== own) return;
    localError.value = signal.aborted
      ? tr('GitHub 登录请求超时，请重新发起登录。')
      : reason instanceof RequestError ||
          (reason instanceof Error && /格式异常/.test(reason.message))
        ? reason.message
        : tr('GitHub 登录暂时无法连接，请稍后重试。');
    if (reason instanceof RequestError && [401, 419].includes(reason.status))
      await account.refresh();
  } finally {
    window.clearTimeout(timer);
    if (!disposed && generation === own) {
      githubPending.value = false;
      if (signal.aborted) owner = new AbortController();
    }
  }
}
async function send() {
  if (!canSend.value) return;
  localError.value = mailboxProblem(email.value, purpose.value);
  if (localError.value) return;
  mail.clear();
  code.value = '';
  sending.value = true;
  const own = generation,
    signal = owner.signal;
  const challengeToken = token.value;
  usedChallenges.add(challengeToken);
  const ack = await account.sendCode(email.value.trim(), purpose.value, challengeToken, signal);
  if (disposed || own !== generation || signal.aborted) return;
  sending.value = false;
  resetWidget();
  if (ack) mail.accept(ack);
}
async function submit() {
  if (!ready.value) return;
  localError.value = '';
  if (mode.value === 'password') {
    if (!email.value.trim() || !password.value) {
      localError.value = tr('请填写邮箱和密码。');
      return;
    }
  } else {
    localError.value = mailboxProblem(email.value, purpose.value);
    if (localError.value) return;
    if (!mail.proof.value || !mail.valid.value || !/^\d{6}$/.test(code.value)) {
      localError.value = tr('请先申请并填写有效的 6 位邮箱验证码。');
      return;
    }
    if (
      mode.value === 'register' &&
      (!username.value.trim() || Array.from(username.value.trim()).length > 32)
    ) {
      localError.value = tr('昵称应为 1–32 个字符。');
      return;
    }
    if (mode.value === 'register' || mode.value === 'reset') {
      const size = new TextEncoder().encode(password.value).length;
      if (size < 8 || size > 72) {
        localError.value = tr('新密码长度应为 8–72 字节，建议使用较长且不重复的密码。');
        return;
      }
      if (password.value !== confirmation.value) {
        localError.value = tr('两次输入的密码不一致。');
        return;
      }
    }
  }
  const own = generation,
    signal = owner.signal,
    submittedMode = mode.value;
  const target = email.value.trim(),
    proof = mail.proof.value;
  const challengeToken = token.value;
  usedChallenges.add(challengeToken);
  const result =
    mode.value === 'password'
      ? await account.login(target, password.value, challengeToken, signal)
      : mode.value === 'code'
        ? await account.loginCode(target, proof!.challengeId, code.value, challengeToken, signal)
        : mode.value === 'register'
          ? await account.register(
              target,
              proof!.challengeId,
              code.value,
              username.value.trim(),
              password.value,
              challengeToken,
              signal,
            )
          : await account.resetPassword(
              target,
              proof!.challengeId,
              code.value,
              password.value,
              challengeToken,
              signal,
            );
  if (disposed || own !== generation || signal.aborted) return;
  clearSecrets();
  challenge.value?.reset();
  if (result && submittedMode === 'reset') {
    mail.clear();
    resetComplete.value = true;
  } else if (result?.user) await router.replace(destination.value);
}
watch(
  () => session.value?.user?.id,
  (id) => {
    if (id && !busy.value && mode.value !== 'reset') void router.replace(destination.value);
  },
);
onMounted(async () => {
  const result = await account.refresh();
  if (disposed) return;
  if (mode.value === 'reset' && result?.user && !email.value) email.value = result.user.email;
  else if (result?.user && mode.value !== 'reset') await router.replace(destination.value);
});
onBeforeUnmount(() => {
  disposed = true;
  generation++;
  owner.abort();
  clearSecrets();
  mail.clear();
  usedChallenges.clear();
});
</script>
<template>
  <section
    v-if="ban"
    ref="restricted"
    tabindex="-1"
    :aria-label="tr('账号已被封禁')"
    v-glass-panel
    class="account-panel restricted-login"
  >
    <BanNotice context="login" :until="ban.until" />
    <div class="restricted-actions">
      <UiButton class="btn btn-primary" variant="filled" type="button" @click="switchAccount">
        <AppIcon name="login" :size="18" />{{ tr('切换账号') }}
      </UiButton>
      <RouterLink class="btn btn-outline" to="/" @click="account.dismissBan">{{
        tr('返回谱面广场')
      }}</RouterLink>
    </div>
  </section>
  <div v-else class="account-layout">
    <section class="account-intro">
      <span class="account-eyebrow"><AppIcon name="music" :size="16" />YOUR COMMUNITY</span>
      <h1>{{ tr('找回你的身份，') }}<br />{{ tr('继续相遇好谱。') }}</h1>
      <p>{{ tr('使用邮箱登录、验证注册或设置密码。已有账号、谱面和创作记录仍然保留。') }}</p>
      <div class="account-intro-note">
        <AppIcon name="shield" /><span>{{
          tr('验证码只用于本次账号操作。请勿把密码或验证码交给他人。')
        }}</span>
      </div>
      <RouterLink class="account-text-button" to="/"
        ><AppIcon name="music" :size="17" />{{ tr('先逛逛谱面广场') }}</RouterLink
      >
    </section>
    <section v-glass-panel class="account-panel" aria-labelledby="login-heading">
      <div class="account-panel-icon">
        <AppIcon
          :name="mode === 'reset' ? 'lock' : mode === 'register' ? 'users' : 'login'"
          :size="26"
        />
      </div>
      <h2 id="login-heading">{{ resetComplete ? tr('密码已更新') : title }}</h2>
      <template v-if="resetComplete"
        ><p class="account-status" role="status">
          {{ tr('密码已更新，旧登录会话将失效。请使用新密码重新登录。') }}
        </p>
        <UiButton
          variant="filled"
          class="btn btn-primary"
          type="button"
          @click="chooseMode('password')"
        >
          <AppIcon name="login" />{{ tr('返回登录') }}
        </UiButton></template
      >
      <template v-else>
        <GlisseControl
          v-if="
            surfaceStyle === 'glass' && emailCodeEnabled && (mode === 'password' || mode === 'code')
          "
          class="account-mode-picker"
          :model-value="mode"
          kind="segmented"
          :label="tr('登录方式')"
          :items="[
            { value: 'password', label: tr('密码登录') },
            { value: 'code', label: tr('邮箱验证码') },
          ]"
          :disabled="modeLocked"
          @update:model-value="(value) => chooseMode(value === 'code' ? 'code' : 'password')"
        />
        <div
          v-else-if="mode === 'password' || mode === 'code'"
          class="account-login-modes"
          role="tablist"
          :aria-label="tr('登录方式')"
        >
          <UiButton
            type="button"
            role="tab"
            :aria-selected="mode === 'password'"
            :variant="mode === 'password' ? 'filled' : 'glass'"
            :disabled="modeLocked"
            @click="chooseMode('password')"
          >
            <AppIcon name="lock" :size="16" />{{ tr('密码登录') }}</UiButton
          ><UiButton
            type="button"
            role="tab"
            :aria-selected="mode === 'code'"
            :variant="mode === 'code' ? 'filled' : 'glass'"
            :disabled="modeLocked || !emailCodeEnabled"
            @click="chooseMode('code')"
          >
            <AppIcon name="mail" :size="16" />{{ tr('邮箱验证码') }}
          </UiButton>
        </div>
        <UiButton
          v-else
          type="button"
          class="account-text-button account-back"
          layout-class="account-back"
          :disabled="busy"
          @click="chooseMode('password')"
        >
          <AppIcon name="chevron-left" :size="15" />{{ tr('返回登录') }}
        </UiButton>
        <p v-if="pending" role="status" class="account-status">{{ tr('正在检查登录状态…') }}</p>
        <p v-if="localError || error || githubMessage" role="alert" class="account-error">
          {{ localError || error || githubMessage }}
        </p>
        <UiButton
          v-if="!session && !pending"
          class="btn btn-secondary"
          type="button"
          :disabled="busy"
          @click="account.refresh"
        >
          {{ tr('重新检查登录状态') }}
        </UiButton>
        <p v-if="session && !available" class="account-status" role="status">
          {{ tr('此通道暂未开放，请使用密码登录或稍后重试。') }}
        </p>
        <form class="account-form" :aria-busy="busy" @submit.prevent="submit">
          <label for="account-email">{{ tr('邮箱') }}</label>
          <AccountInput
            icon="mail"
            :label="tr('邮箱')"
            id="account-email"
            v-model="email"
            type="email"
            name="email"
            autocomplete="username"
            :max-length="254"
            :disabled="busy"
            :placeholder="tr('账号已绑定的可收件邮箱')"
          />
          <p v-if="mode === 'register'" class="account-mail-hint">
            {{
              tr('注册暂不支持 Gmail（含 googlemail.com）；QQ 邮箱通常收件更快。注册必须验证邮箱。')
            }}
          </p>
          <p v-else-if="mode !== 'password'" class="account-mail-hint">
            {{ tr('QQ 邮箱通常收件更快，也请检查垃圾邮件。旧 Gmail 账号仍可尝试登录或找回密码。') }}
          </p>
          <template v-if="mode === 'register'"
            ><label for="account-username"
              >{{ tr('昵称') }} <small>{{ Array.from(username).length }} / 32</small></label
            >
            <AccountInput
              icon="users"
              :label="tr('昵称')"
              id="account-username"
              v-model="username"
              autocomplete="nickname"
              :max-length="64"
              :disabled="busy"
              :placeholder="tr('社区里大家如何称呼你')"
          /></template>
          <template v-if="mode !== 'code'"
            ><label for="account-password">{{
              mode === 'password' ? tr('密码') : tr('新密码')
            }}</label>
            <AccountInput
              icon="lock"
              :label="mode === 'password' ? tr('密码') : tr('新密码')"
              id="account-password"
              v-model="password"
              :type="visible ? 'text' : 'password'"
              name="password"
              :autocomplete="passwordAutocomplete"
              :max-length="mode === 'password' ? 1024 : 72"
              :disabled="busy"
              :placeholder="
                mode === 'password' ? tr('输入账号密码') : tr('设置足够长且不重复的密码')
              "
              ><UiButton
                class="account-eye"
                type="button"
                :aria-label="visible ? tr('隐藏密码') : tr('显示密码')"
                :aria-pressed="visible"
                @click="visible = !visible"
              >
                <AppIcon :name="visible ? 'eye-off' : 'eye'" /> </UiButton></AccountInput
          ></template>
          <template v-if="mode === 'register' || mode === 'reset'"
            ><label for="account-confirm">{{ tr('确认新密码') }}</label>
            <AccountInput
              icon="lock"
              :label="tr('确认新密码')"
              id="account-confirm"
              v-model="confirmation"
              :type="visible ? 'text' : 'password'"
              autocomplete="new-password"
              :max-length="72"
              :disabled="busy"
              :placeholder="tr('再次输入新密码')"
          /></template>
          <template v-if="mode !== 'password'"
            ><label for="account-code">{{ tr('邮箱验证码') }}</label>
            <div class="account-code-row">
              <AccountInput
                icon="mail"
                :label="tr('邮箱验证码')"
                id="account-code"
                v-model="code"
                type="text"
                inputmode="numeric"
                autocomplete="one-time-code"
                pattern="[0-9]{6}"
                :max-length="6"
                :disabled="busy"
                :placeholder="tr('6 位数字')"
              />
              <UiButton
                class="btn btn-secondary"
                type="button"
                :disabled="!canSend"
                :loading="sending"
                @click="send"
              >
                {{
                  sending
                    ? tr('正在申请…')
                    : mail.remaining.value
                      ? tr('{0} 秒后重发', mail.remaining.value)
                      : tr('发送验证码')
                }}
              </UiButton>
            </div>
            <p class="account-mail-hint">
              {{ tr('先完成人机验证再发送验证码；发送成功后需重新验证，再提交')
              }}{{
                mode === 'register' ? tr('注册') : mode === 'reset' ? tr('新密码') : tr('登录')
              }}。
            </p>
            <p v-if="mail.proof.value" class="account-status" role="status">
              {{ mail.valid.value ? mail.proof.value.message : tr('验证码已过期，请重新申请。') }}
            </p></template
          >
          <TurnstileChallenge
            v-if="session?.turnstile.siteKey"
            ref="challenge"
            :site-key="session.turnstile.siteKey"
            :disabled="busy"
            v-on="{ token: onToken }"
          />
          <UiButton
            variant="filled"
            class="btn btn-primary account-submit"
            layout-class="account-submit"
            type="submit"
            :disabled="!ready"
            :loading="submitting"
          >
            <span
              v-if="submitting && surfaceStyle !== 'glass'"
              class="loading loading-spinner loading-xs"
              aria-hidden="true"
            /><AppIcon v-else-if="!submitting" :name="mode === 'reset' ? 'lock' : 'login'" />{{
              submitting
                ? tr('正在提交…')
                : mode === 'register'
                  ? tr('验证邮箱并注册')
                  : mode === 'reset'
                    ? tr('验证并更新密码')
                    : tr('登录社区')
            }}
          </UiButton>
        </form>
        <UiButton
          v-if="session?.capabilities.github && (mode === 'password' || mode === 'code')"
          class="btn btn-secondary account-submit"
          layout-class="account-submit"
          type="button"
          :disabled="busy || pending || githubPending"
          :loading="githubPending"
          @click="githubLogin"
        >
          <span
            v-if="githubPending && surfaceStyle !== 'glass'"
            class="loading loading-spinner loading-xs"
            aria-hidden="true"
          />
          <svg
            v-else-if="!githubPending"
            xmlns="http://www.w3.org/2000/svg"
            viewBox="0 0 24 24"
            width="20"
            height="20"
            fill="currentColor"
            aria-hidden="true"
          >
            <path
              d="M12 .8a11.2 11.2 0 0 0-3.54 21.83c.56.1.77-.24.77-.54v-2.1c-3.13.68-3.79-1.33-3.79-1.33-.51-1.3-1.25-1.65-1.25-1.65-1.02-.7.08-.69.08-.69 1.13.08 1.72 1.16 1.72 1.16 1 1.72 2.62 1.22 3.26.93.1-.72.39-1.22.71-1.5-2.5-.28-5.12-1.25-5.12-5.57 0-1.23.44-2.24 1.16-3.03-.12-.29-.5-1.43.11-2.98 0 0 .95-.3 3.08 1.15a10.7 10.7 0 0 1 5.6 0c2.13-1.44 3.08-1.15 3.08-1.15.61 1.55.23 2.7.11 2.98.72.79 1.16 1.8 1.16 3.03 0 4.33-2.63 5.28-5.14 5.56.4.35.76 1.03.76 2.08v3.1c0 .3.2.65.77.54A11.2 11.2 0 0 0 12 .8Z"
            />
          </svg>
          {{ githubPending ? tr('正在前往 GitHub…') : tr('使用 GitHub 继续') }}
        </UiButton>
        <SonolusAccount
          v-if="session?.capabilities.sonolus && (mode === 'password' || mode === 'code')"
          login
          :disabled="modeLocked || pending"
        />
        <div class="account-entry-options">
          <UiButton
            type="button"
            class="account-text-button"
            :disabled="modeLocked || session?.capabilities.registration === false"
            @click="chooseMode('register')"
          >
            <AppIcon name="users" :size="15" />{{ tr('注册新账号') }}</UiButton
          ><UiButton
            type="button"
            class="account-text-button"
            :disabled="modeLocked || session?.capabilities.passwordReset === false"
            @click="chooseMode('reset')"
          >
            <AppIcon name="lock" :size="15" />{{ tr('忘记 / 未设置密码') }}
          </UiButton>
        </div>
        <div class="account-availability">
          <AppIcon name="info" :size="17" />
          <p>
            {{
              tr(
                '使用 GitHub 登录会读取账号身份与已验证邮箱，不读取代码仓库。已有 GitHub 账号也可通过邮箱验证码登录或设置密码，无需重新注册。',
              )
            }}
          </p>
        </div>
        <p class="account-fineprint">
          {{
            tr(
              '登录成功后保留 30 天会话。公共设备使用后请退出登录；密码、验证码及验证令牌不会写入浏览器存储。',
            )
          }}
        </p>
      </template>
    </section>
  </div>
</template>
