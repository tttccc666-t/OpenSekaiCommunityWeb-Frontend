<script setup lang="ts">
import { tr } from '../../i18n';

import UiButton from '../../components/UiButton.vue';
import UiLink from '../../components/UiLink.vue';

import { computed, onMounted, ref } from 'vue';
import AppIcon from '../../components/AppIcon.vue';
import { useAccount } from '../account/useAccount';
const account = useAccount();
const checked = ref(false);
const user = computed(() => account.session.value?.user);
async function check() {
  checked.value = false;
  const session = await account.refresh();
  checked.value = session !== null;
}
onMounted(check);
</script>
<template>
  <section class="repair-artist account-panel">
    <AppIcon name="users" :size="32" />
    <h1>{{ tr('谱师主页检测') }}</h1>
    <p>
      {{
        tr(
          '根据当前账号的上传、已接受共创记录重新识别主页入口。删除最后一张谱面不会再让已解锁的主页消失。',
        )
      }}
    </p>
    <p v-if="account.pending.value" role="status">{{ tr('正在检查账号与主页入口…') }}</p>
    <p v-if="account.error.value" role="alert" class="account-error">{{ account.error.value }}</p>
    <template v-if="checked && user">
      <p v-if="user.artistUrl" role="status">
        {{ tr('主页入口正常，可以直接访问。已删除的谱面不会重新公开。') }}
      </p>
      <p v-else role="status">
        {{
          tr(
            '没有找到可解锁主页的上传或已接受共创记录。如果历史谱面已被彻底删除，请通过工单联系管理员核对，不要重复注册。',
          )
        }}
      </p>
      <UiLink
        variant="filled"
        v-if="user.artistUrl"
        :to="`/artist?id=${user.id}`"
        class="btn btn-primary"
        ><AppIcon name="external" />{{ tr('打开我的谱师主页') }}</UiLink
      >
      <UiLink v-else to="/tickets" class="btn btn-secondary"
        ><AppIcon name="mail" />{{ tr('联系管理员') }}</UiLink
      >
    </template>
    <UiLink
      variant="filled"
      v-else-if="checked"
      :to="{ path: '/login', query: { return: '/repair-artist' } }"
      class="btn btn-primary"
      >{{ tr('登录后检测自己的主页') }}</UiLink
    >
    <UiButton
      class="btn btn-outline"
      :disabled="account.pending.value || account.busy.value"
      @click="check"
    >
      <AppIcon name="refresh" />{{ tr('重新检测') }}
    </UiButton>
    <p class="account-muted">
      {{ tr('此页面只核对自己的入口，不重建账号、不修改谱面归属，也不恢复已删除文件。') }}
    </p>
  </section>
</template>
<style scoped>
.repair-artist {
  max-width: 700px;
  margin: 0 auto;
  display: flex;
  flex-wrap: wrap;
  gap: 18px;
  align-items: center;
}
.repair-artist h1,
.repair-artist p {
  flex: 1 1 100%;
}
.repair-artist h1 {
  font-size: 1.5rem;
  font-weight: 700;
}
.repair-artist p {
  line-height: 1.8;
  overflow-wrap: anywhere;
}
</style>
