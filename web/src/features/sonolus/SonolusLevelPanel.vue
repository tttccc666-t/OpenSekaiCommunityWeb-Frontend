<script setup lang="ts">
import { tr } from '../../i18n';

import { computed, onBeforeUnmount, ref, watch } from 'vue';
import AppIcon from '../../components/AppIcon.vue';
import UiButton from '../../components/UiButton.vue';
import UiLink from '../../components/UiLink.vue';
import { readJson } from '../../lib/http';
import { useAccount } from '../account/useAccount';
import { parseChartDetail } from '../charts/contract';
import { changeLink, linkError, sonolusUrl, type SonolusLevel } from './contract';
import SonolusCode from './SonolusCode.vue';

const props = defineProps<{ id: number; revision: number; info: SonolusLevel; owner: boolean }>();
const emit = defineEmits<{ refreshPractice: [] }>();
const practice = computed(() => props.info.zone === 'private');
const account = useAccount();
const stage = ref(props.info.state);
const url = computed(() => sonolusUrl(props.info.origin, props.id, props.info.zone));
const prompt = ref<'grant' | 'revoke' | null>(null),
  qr = ref(false),
  busy = ref(false),
  error = ref('');
const life = new AbortController();
watch(
  () => props.owner,
  () => {
    prompt.value = null;
    error.value = '';
  },
);
watch(
  [() => props.info.state, () => props.id, () => props.revision, () => props.info.zone],
  ([state]) => {
    stage.value = state;
    prompt.value = null;
    qr.value = false;
    error.value = '';
  },
);
onBeforeUnmount(() => life.abort());
async function act(command: 'grant' | 'revoke' | 'refresh') {
  const csrf = account.session.value?.csrf;
  if (!props.owner || !csrf || busy.value) return;
  busy.value = true;
  error.value = '';
  try {
    const fields = { chartId: props.id, revision: props.revision };
    if (command === 'refresh') {
      if (practice.value) return emit('refreshPractice');
      const result = parseChartDetail(
        await readJson('/web-api/chart.php?id=' + props.id, life.signal),
      );
      if (
        result.chart.id !== props.id ||
        result.detail.revision !== props.revision ||
        !result.detail.sonolus ||
        result.detail.sonolus.zone !== props.info.zone
      ) {
        error.value = tr('谱面已更新，请刷新页面。');
        return;
      }
      stage.value = result.detail.sonolus.state;
    } else {
      const data = await changeLink(command, csrf, fields, life.signal);
      if (data.state !== 'off' && data.state !== 'queued' && data.state !== 'ready') throw Error();
      stage.value = data.state;
    }
    qr.value = false;
    prompt.value = null;
  } catch (e) {
    error.value = linkError(e);
  } finally {
    busy.value = false;
  }
}
</script>
<template>
  <section
    v-if="(!practice && stage === 'ready') || (props.owner && info.eligible)"
    class="sonolus-level"
    aria-label="Sonolus"
  >
    <h2><AppIcon name="sonolus" />Sonolus</h2>
    <p v-if="practice">
      {{
        tr(
          '仅上传者本人试玩。请先在 Sonolus 认证，再打开「我的私有谱面」。不提交成绩，请勿分享资源链接。',
        )
      }}
    </p>
    <p v-else-if="info.zone === 'beginner' || info.zone === 'abstract'">
      {{ info.zone === 'beginner' ? tr('未上架') : tr('抽象区') }} ·
      {{ tr('仅记个人成绩，不保存回放，不计入 Rating 和排行榜。') }}
    </p>
    <template v-if="stage === 'ready'">
      <div class="level-choices">
        <UiLink :href="url" class="btn btn-secondary"
          ><AppIcon name="play" />{{
            practice ? tr('在 Sonolus 试玩') : tr('在 Sonolus 游玩')
          }}</UiLink
        >
        <UiButton
          v-if="!practice"
          type="button"
          class="btn btn-ghost"
          :aria-expanded="qr"
          @click="qr = !qr"
          >{{ qr ? tr('收起') : tr('手机扫码') }}</UiButton
        >
      </div>
      <div class="level-code" v-if="qr && !practice">
        <SonolusCode :url="url" :label="tr('扫描二维码，在 Sonolus 中游玩此谱面')" />
        <p>
          {{ tr('安装 Sonolus 后扫码，或手动添加服务器：') }}<br /><code>{{ info.origin }}</code>
        </p>
      </div>
    </template>
    <p v-else-if="stage === 'off'">{{ tr('已关闭自动同步。重新上架或重传后也会保持关闭。') }}</p>
    <p v-else-if="stage === 'queued'" role="status">
      {{ tr('正在同步到 Sonolus，完成后可在这里游玩。') }}
    </p>
    <p v-else role="status">{{ tr('暂未转换成功，请检查谱面、音频和封面，或稍后重试。') }}</p>
    <template v-if="props.owner">
      <p v-if="stage === 'ready' && !prompt && !practice">
        {{ tr('已自动同步。重传后会自动更新。') }}
      </p>
      <div class="level-choices" v-if="!prompt">
        <UiButton
          v-if="stage === 'off' || stage === 'failed'"
          type="button"
          class="btn btn-outline"
          @click="prompt = 'grant'"
          >{{ stage === 'failed' ? tr('重新转换') : tr('恢复自动同步') }}</UiButton
        >
        <UiButton
          v-if="stage === 'queued'"
          type="button"
          class="btn btn-outline"
          :loading="busy"
          @click="act('refresh')"
          ><AppIcon name="refresh" />{{ tr('查看进度') }}</UiButton
        >
        <UiButton
          v-if="stage !== 'off'"
          type="button"
          class="btn btn-ghost"
          :disabled="busy"
          @click="prompt = 'revoke'"
          >{{ tr('关闭自动同步') }}</UiButton
        >
      </div>
      <template v-else>
        <p v-if="prompt === 'grant'">
          {{ tr('确认同步当前第') }} {{ revision }}
          {{ tr('版及后续版本？公开后会同步到对应分区。') }}
        </p>
        <p v-else>
          {{
            tr(
              '关闭后，Sonolus 将不再提供此谱面，重传也不会恢复同步。已下载的文件和短期有效的资源链接无法立即收回。',
            )
          }}
        </p>
        <div class="level-choices">
          <UiButton type="button" class="btn btn-primary" :loading="busy" @click="act(prompt!)">{{
            prompt === 'grant' ? tr('确认同步') : tr('确认关闭')
          }}</UiButton>
          <UiButton type="button" class="btn btn-ghost" :disabled="busy" @click="prompt = null">{{
            tr('取消')
          }}</UiButton>
        </div>
      </template>
    </template>
    <p v-if="error" role="alert">{{ error }}</p>
  </section>
</template>

<style scoped>
.sonolus-level h2 {
  display: flex;
  gap: 9px;
  align-items: center;
  margin: 0;
  font-size: clamp(1.05rem, 1.5cqi, 1.24rem);
  line-height: 1.4;
}
.sonolus-level h2 .app-icon {
  color: var(--color-primary);
}
.sonolus-level,
.level-code {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 0.8rem;
  min-width: 0;
}
.level-code {
  justify-items: center;
}
.sonolus-level p {
  font-size: 0.9rem;
  line-height: 1.65;
  opacity: 0.83;
  overflow-wrap: anywhere;
  margin: 0;
}
.level-choices {
  display: flex;
  min-width: 0;
  flex-wrap: wrap;
  gap: 0.4rem;
}
.level-code code {
  user-select: all;
}
</style>
