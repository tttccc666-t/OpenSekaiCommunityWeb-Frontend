<script setup lang="ts">
import { tr } from '../../i18n';

import { computed, nextTick, onBeforeUnmount, onMounted, ref } from 'vue';
import { RequestError } from '../../lib/http';
import AppIcon from '../../components/AppIcon.vue';
import UiButton from '../../components/UiButton.vue';
import UiLink from '../../components/UiLink.vue';
import { useAccount } from '../account/useAccount';
import SonolusCode from './SonolusCode.vue';
import ScorePanel from './ScorePanel.vue';
import {
  changeLink,
  linkError,
  parseChallenge,
  readLink,
  sonolusUrl,
  type LinkState,
} from './contract';

const props = defineProps<{ login?: boolean; disabled?: boolean }>();
const emit = defineEmits<{ rating: [value: number | null] }>();
const account = useAccount();
const panel = ref<HTMLElement>();
const showCode = ref(true);
const status = ref<LinkState | null>(null);
const busy = ref(false),
  error = ref(''),
  notice = ref('');
const promptUnlink = ref(false);
const challenge = ref(''),
  code = ref(''),
  expires = ref(0),
  seconds = ref(0);
const blocked = computed(
  () => props.disabled || busy.value || account.pending.value || account.busy.value,
);
let timer: number | undefined;
const owner = new AbortController();
async function run(work: () => Promise<void>) {
  if (busy.value) return;
  busy.value = true;
  error.value = '';
  notice.value = '';
  try {
    await work();
  } catch (e) {
    if (owner.signal.aborted) return;
    if (
      e instanceof RequestError &&
      ['SONOLUS_LINK_TAKEN', 'SONOLUS_NOT_LINKED', 'SONOLUS_EXPIRED'].includes(e.code ?? '')
    ) {
      countdown(0);
    }
    error.value = linkError(e);
  } finally {
    busy.value = false;
  }
}
function countdown(end: number) {
  window.clearInterval(timer);
  expires.value = end;
  const tick = () => {
    seconds.value = Math.max(0, Math.ceil(expires.value - Date.now() / 1000));
    if (!seconds.value) {
      window.clearInterval(timer);
      if (end > 0) notice.value = tr('确认码已过期，请重新发起认证。');
      challenge.value = '';
      code.value = '';
    }
  };
  if (end > 0) timer = window.setInterval(tick, 1000);
  tick();
}
async function refresh() {
  status.value = await readLink(owner.signal);
  if (!owner.signal.aborted) countdown(status.value.pending?.expires ?? 0);
}
function change(action: 'start' | 'cancel' | 'confirm' | 'unlink') {
  const csrf = account.session.value?.csrf;
  if (!csrf || blocked.value) return;
  void run(async () => {
    const data = await changeLink(
      action,
      csrf,
      action === 'confirm' ? { code: code.value } : {},
      owner.signal,
    );
    if (owner.signal.aborted) return;
    if (action === 'start' && status.value) {
      const pair = parseChallenge(data, status.value.origin);
      challenge.value = pair.url;
      code.value = '';
      showCode.value = !window.matchMedia?.('(max-width: 600px)').matches;
      countdown(pair.expires);
      await nextTick();
      panel.value?.scrollIntoView?.({ block: 'center', behavior: 'instant' });
      return;
    }
    countdown(0);
    promptUnlink.value = false;
    if (action === 'cancel') return;
    if ((action === 'confirm' ? data.authenticated : data.unlinked) !== true) throw Error();
    emit('rating', null);
    await account.refresh();
    if (!owner.signal.aborted && !props.login) {
      await refresh();
      notice.value =
        action === 'unlink' ? tr('已解除关联。') : tr('关联成功，请回到 Sonolus 服务器重新认证。');
    }
  });
}
onMounted(() => void run(refresh));
onBeforeUnmount(() => {
  owner.abort();
  window.clearInterval(timer);
});
</script>

<template>
  <div class="sonolus-account" :class="{ 'sonolus-login': login }">
    <div v-if="!login" class="sonolus-heading">
      <span class="sonolus-emblem"><AppIcon name="sonolus" :size="24" /></span>
      <div>
        <h2>Sonolus</h2>
        <p v-if="status?.linked">
          <b>{{ status.linked.name }}</b> #{{ status.linked.handle }} ·
          {{ status.linked.expired ? tr('需重新关联') : tr('已关联') }}
        </p>
        <p v-else>
          {{ tr('关联后可用 Sonolus 登录，点赞、关注和讨论与社区同步。') }}
          {{ tr('通过「回放 → 创建」提交成绩，即可查看 Rating、B30 和 B50。') }}
        </p>
        <p>{{ tr('关联账号并在 Sonolus 认证后，可在「我的私有谱面」中试玩自己的作品。') }}</p>
      </div>
    </div>
    <template v-if="status">
      <div v-if="seconds > 0" class="sonolus-pair" ref="panel">
        <div v-if="challenge" class="sonolus-scan">
          <SonolusCode
            v-if="showCode"
            :url="challenge"
            :label="tr('用手机扫描，在 Sonolus 中确认身份')"
          />
          <UiLink class="btn btn-secondary" :href="challenge" rel="noreferrer"
            ><AppIcon name="external" />{{ tr('打开 Sonolus') }}</UiLink
          >
          <UiButton
            class="btn btn-ghost"
            layout-class="pair-toggle"
            type="button"
            :aria-expanded="showCode"
            @click="showCode = !showCode"
            >{{ showCode ? tr('隐藏二维码') : tr('显示二维码') }}</UiButton
          >
        </div>
        <form @submit.prevent="change('confirm')">
          <strong>{{ login ? tr('使用 Sonolus 登录') : tr('关联我的 Sonolus 账号') }}</strong>
          <p v-if="challenge">
            {{ tr('打开客户端确认身份，把显示的 6 位数字填在这里。请勿转发。') }}
          </p>
          <p v-else>{{ tr('输入刚才在客户端获得的确认码。未打开客户端时，请取消后重新发起。') }}</p>
          <label
            >{{ tr('确认码 ·') }} {{ seconds }} {{ tr('秒内有效') }}
            <input
              v-model="code"
              class="input"
              inputmode="numeric"
              pattern="[0-9]{6}"
              autocomplete="one-time-code"
              maxlength="6"
              placeholder="000000"
              required
            />
          </label>
          <div class="sonolus-controls">
            <UiButton
              type="submit"
              class="btn btn-primary"
              :disabled="blocked || !/^[0-9]{6}$/.test(code)"
              :loading="busy"
              >{{ login ? tr('登录') : tr('确认关联') }}</UiButton
            >
            <UiButton
              type="button"
              class="btn btn-ghost"
              :disabled="blocked"
              @click="change('cancel')"
              >{{ tr('取消') }}</UiButton
            >
          </div>
        </form>
      </div>

      <div v-else-if="promptUnlink" class="sonolus-unlink">
        <p>
          {{
            tr(
              '解除后将退出其他设备，包括已认证的 Sonolus 客户端。请确认你仍可通过邮箱、密码或 GitHub 登录。',
            )
          }}
        </p>
        <div class="sonolus-controls">
          <UiButton
            type="button"
            class="btn btn-error"
            destructive
            :disabled="blocked"
            @click="change('unlink')"
            >{{ tr('解除关联') }}</UiButton
          >
          <UiButton
            type="button"
            class="btn btn-ghost"
            :disabled="blocked"
            @click="promptUnlink = false"
            >{{ tr('返回') }}</UiButton
          >
        </div>
      </div>
      <div v-else class="sonolus-controls">
        <UiButton
          v-if="!status.linked || status.linked.expired"
          type="button"
          class="btn btn-secondary"
          :disabled="blocked"
          :loading="busy"
          @click="change('start')"
        >
          <AppIcon :name="login ? 'sonolus' : 'link'" />{{
            login ? tr('使用 Sonolus 登录') : status.linked ? tr('重新关联') : tr('关联账号')
          }}
        </UiButton>
        <UiLink v-if="!login" :href="sonolusUrl(status.origin)" class="btn btn-outline"
          ><AppIcon name="external" />{{ tr('打开服务器') }}</UiLink
        >
        <UiButton
          v-if="!login && status.linked"
          type="button"
          class="btn btn-ghost"
          :disabled="blocked"
          @click="promptUnlink = true"
          >{{ tr('解除关联') }}</UiButton
        >
      </div>
      <p v-if="!login" class="server-address">
        {{ tr('服务器地址') }} <code>{{ status.origin }}</code>
      </p>
      <ScorePanel
        v-if="!login && status.linked && !status.linked.expired"
        :key="status.linked.handle"
        @rating="emit('rating', $event)"
      />
    </template>
    <p v-if="error" role="alert" class="account-error">{{ error }}</p>
    <UiButton v-if="error && !status" type="button" class="btn btn-ghost" @click="run(refresh)">{{
      tr('重试')
    }}</UiButton>
    <p v-if="notice" role="status">{{ notice }}</p>
  </div>
</template>

<style scoped>
.sonolus-account {
  display: grid;
  gap: 1rem;
  min-width: 0;
}
.sonolus-account p {
  font-size: 0.9rem;
  line-height: 1.6;
  overflow-wrap: anywhere;
  margin: 0;
}
.sonolus-account p:not([role]) {
  opacity: 0.8;
}
.sonolus-heading,
.sonolus-controls,
.sonolus-scan {
  display: flex;
  align-items: center;
  gap: 0.65rem;
}
.sonolus-emblem {
  display: grid;
  place-items: center;
  flex: none;
  width: 3.25rem;
  height: 3.25rem;
  border-radius: 30%;
  color: var(--color-primary);
  background: color-mix(in srgb, currentColor 14%, transparent);
}
.sonolus-heading h2 {
  font-size: 1.25rem;
  font-weight: 750;
  margin: 0;
}
.sonolus-controls {
  flex-wrap: wrap;
}
.sonolus-login .sonolus-controls > :only-child {
  width: 100%;
}
.sonolus-pair {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 1rem;
  padding: 1rem;
  border-radius: 1.125rem;
  border: 1px solid var(--surface-border);
  background: color-mix(in srgb, var(--color-primary) 6%, transparent);
}
.sonolus-scan {
  flex: 1 0 10.5rem;
  flex-direction: column;
}
.sonolus-pair form,
.sonolus-unlink {
  display: grid;
  gap: 0.75rem;
  flex: 3 1 15rem;
  min-width: 0;
}
.sonolus-pair label {
  display: grid;
  gap: 0.45rem;
  font-size: 0.85rem;
}
.sonolus-pair input {
  width: 100%;
  font-size: 1.18rem;
  letter-spacing: 0.35em;
  font-variant-numeric: tabular-nums;
}
.server-address code {
  user-select: all;
}
.sonolus-scan > :last-child {
  display: none;
}
@media (max-width: 600px) {
  .sonolus-scan {
    flex: 1 1 100%;
    flex-flow: row wrap;
    justify-content: center;
    gap: 0.4rem;
  }
  .sonolus-scan > :last-child {
    display: inline-flex;
  }
  .sonolus-scan > :deep(.sonolus-code) {
    margin-inline: calc(50% - 90px);
  }
  .sonolus-pair {
    padding: 0.75rem;
  }
}
</style>
