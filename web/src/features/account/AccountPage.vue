<script setup lang="ts">
import { vGlassPanel } from '../glass/glassPanel';
import UiButton from '../../components/UiButton.vue';
import UiLink from '../../components/UiLink.vue';

import { computed, onBeforeUnmount, onMounted, ref } from 'vue';
import { useRouter } from 'vue-router';
import AppIcon from '../../components/AppIcon.vue';
import PublicAvatar from '../../components/PublicAvatar.vue';
import { useAccount } from './useAccount';
import { mailboxProblem } from './emailFlow';
import ProfileEditor from '../profile/ProfileEditor.vue';
import EmailChangePanel from '../account-email/EmailChangePanel.vue';
const emailChanged = ref(false);
const account = useAccount();
const { session, pending, busy, error } = account;
const user = computed(() => session.value?.user);
const resetProblem = computed(() => (user.value ? mailboxProblem(user.value.email, 'reset') : ''));
const router = useRouter();
const confirmLogout = ref(false);
const owner = new AbortController();
async function logout() {
  const result = await account.logout(owner.signal);
  confirmLogout.value = false;
  if (result && !owner.signal.aborted) await router.replace('/login');
}
onMounted(account.refresh);
onBeforeUnmount(() => owner.abort());
</script>
<template>
  <header class="page-heading">
    <div>
      <h1>我的账户</h1>
      <p class="account-muted">管理你的社区身份与登录状态。</p>
    </div>
    <UiLink to="/settings" class="btn btn-ghost"><AppIcon name="settings" />网站设置</UiLink>
  </header>
  <div class="account-overview">
    <section v-if="emailChanged" v-glass-panel class="account-panel" role="status">
      <h2>邮箱已更换</h2>
      <p>所有设备的旧会话已失效，请使用新邮箱重新登录。GitHub 仍绑定同一账号。</p>
      <UiLink variant="filled" to="/login" class="btn btn-primary">重新登录</UiLink>
    </section>
    <p v-if="pending" class="account-status" role="status">正在检查登录状态…</p>
    <div v-if="error" v-glass-panel class="account-panel">
      <p class="account-error" role="alert">{{ error }}</p>
      <UiButton class="btn btn-secondary" :disabled="pending || busy" @click="account.refresh">
        重新检查登录状态
      </UiButton>
    </div>
    <section v-if="user" v-glass-panel class="account-panel account-identity">
      <PublicAvatar :url="user.avatarUrl ?? ''" :name="user.username" :size="76" />
      <div class="account-identity-copy">
        <span class="account-eyebrow">HELLO AGAIN</span>
        <h2>{{ user.username }}</h2>
        <p class="account-muted">{{ user.email }}</p>
      </div>
      <span class="account-status-pill"><AppIcon name="check" :size="15" />已登录</span>
    </section>
    <template v-if="user">
      <ProfileEditor />
      <EmailChangePanel @completed="emailChanged = true" />
      <div class="account-detail-grid">
        <section v-glass-panel class="account-panel">
          <div class="account-card-heading">
            <AppIcon name="users" />
            <h2>我的创作</h2>
          </div>
          <p class="account-muted">
            {{
              user.artistUrl
                ? '从谱师主页查看你公开发布的谱面。'
                : '公开发布或参与共创谱面后，可解锁谱师主页。'
            }}
          </p>
          <UiLink v-if="user.artistUrl" :to="`/artist?id=${user.id}`" class="btn btn-secondary"
            ><AppIcon name="external" />我的谱师主页</UiLink
          >
          <UiLink to="/upload" class="btn btn-outline"><AppIcon name="upload" />发布新谱面</UiLink>
          <UiLink to="/my-charts" class="btn btn-outline"
            ><AppIcon name="music" />作品与共创管理</UiLink
          >
          <UiLink to="/listings" class="btn btn-outline"
            ><AppIcon name="shield" />我的上架申请</UiLink
          >
          <UiLink to="/inbox" class="btn btn-ghost"><AppIcon name="mail" />站内消息</UiLink>
          <UiLink to="/repair-artist" class="btn btn-ghost"
            ><AppIcon name="refresh" />主页入口检测</UiLink
          >
        </section>
        <section v-glass-panel class="account-panel">
          <div class="account-card-heading">
            <AppIcon name="shield" />
            <h2>登录与安全</h2>
          </div>
          <p>
            <b>{{ user.hasPassword ? '已设置密码' : '未设置密码' }}</b>
          </p>
          <p class="account-muted">
            {{
              user.hasPassword
                ? '可使用邮箱和密码登录。重置密码需要验证已绑定的邮箱。'
                : '可通过已绑定邮箱接收验证码，验证后设置密码；无需重新注册。'
            }}
          </p>
          <UiLink
            v-if="session?.capabilities.passwordReset && !resetProblem"
            :to="{ path: '/login', query: { mode: 'reset', return: '/account' } }"
            class="btn btn-secondary"
            ><AppIcon name="lock" />{{ user.hasPassword ? '重置密码' : '设置密码' }}</UiLink
          >
          <p v-else-if="resetProblem" class="account-fineprint">
            {{ resetProblem }} 如无法收信，请联系站长核验账号，不要填写他人邮箱。
          </p>
          <p v-else class="account-fineprint">密码设置通道暂未开放，请稍后再试。</p>
          <p class="account-fineprint">更新密码后，其他设备的旧会话会失效。请保管好已绑定邮箱。</p>
        </section>
      </div>
      <section v-glass-panel class="account-panel account-session-actions">
        <div>
          <h2>登录状态</h2>
          <p class="account-muted">公共设备使用后，记得退出账户。</p>
        </div>
        <UiButton
          v-if="!confirmLogout"
          class="btn btn-ghost"
          :disabled="busy || pending"
          @click="confirmLogout = true"
        >
          <AppIcon name="logout" />退出登录
        </UiButton>
        <div v-else class="account-logout-confirm">
          <span>确定退出当前账户？</span
          ><UiButton class="btn btn-ghost" :disabled="busy" @click="confirmLogout = false">
            取消</UiButton
          ><UiButton class="btn btn-secondary" :disabled="busy" @click="logout">
            <AppIcon name="logout" />{{ busy ? '正在退出…' : '确认退出' }}
          </UiButton>
        </div>
      </section>
    </template>
    <section v-else-if="session && !pending" v-glass-panel class="account-panel account-guest">
      <div class="account-panel-icon"><AppIcon name="users" :size="28" /></div>
      <h2>登录，找回你的社区身份</h2>
      <p class="account-muted">无需登录也能浏览、试听和下载公开谱面。</p>
      <UiLink variant="filled" to="/login" class="btn btn-primary"
        ><AppIcon name="login" />登录社区</UiLink
      >
    </section>
  </div>
</template>
