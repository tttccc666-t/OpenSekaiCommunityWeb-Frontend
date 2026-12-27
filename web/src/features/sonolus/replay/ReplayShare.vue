<script setup lang="ts">
import { ref, computed, onBeforeUnmount } from 'vue';
import { useRouter } from 'vue-router';
import { tr } from '../../../i18n';
import AppIcon from '../../../components/AppIcon.vue';
import { useAccount } from '../../account/useAccount';
import { linkError, changeLink } from '../contract';
import { validKey, sharedPath } from './contract';

const props = defineProps<{ id: number }>();
const share = defineModel<string | null>({ required: true });
const account = useAccount(),
  router = useRouter();
const dialog = ref<HTMLDialogElement>(),
  box = ref<HTMLInputElement>();
const pending = ref(false),
  feedback = ref('');
const link = computed(() =>
  share.value ? new URL(router.resolve(sharedPath(share.value)).href, location.origin).href : '',
);
const owner = new AbortController();
function open() {
  feedback.value = '';
  dialog.value?.showModal();
}
async function change() {
  const csrf = account.session.value?.csrf;
  if (!csrf || pending.value) return;
  pending.value = true;
  feedback.value = '';
  try {
    const result = await changeLink(
      share.value ? 'unshare' : 'share',
      csrf,
      { id: props.id },
      owner.signal,
    );
    if (owner.signal.aborted) return;
    if (
      result.id !== props.id ||
      !(share.value ? result.shareKey === null : validKey(result.shareKey))
    )
      throw Error();
    share.value = result.shareKey as string | null;
    feedback.value = share.value ? tr('链接已创建') : tr('分享已撤销');
  } catch (e) {
    feedback.value = linkError(e);
  } finally {
    pending.value = false;
  }
}
async function copy() {
  try {
    await navigator.clipboard.writeText(link.value);
    feedback.value = tr('链接已复制');
  } catch {
    box.value?.focus();
    box.value?.select();
    feedback.value = tr('请手动复制链接');
  }
}
onBeforeUnmount(() => owner.abort());
</script>
<template>
  <span class="rp-privacy"
    ><AppIcon :name="share ? 'link' : 'lock'" :size="24" />{{
      share ? tr('链接可见') : tr('仅自己可见')
    }}</span
  >
  <button class="rp-share" type="button" @click="open">
    <AppIcon name="share" :size="23" />{{ share ? tr('管理分享') : tr('分享') }}
  </button>
  <dialog ref="dialog" aria-labelledby="share-title">
    <div class="share-body">
      <h2 id="share-title">{{ tr('分享回放') }}</h2>
      <p>
        {{
          tr(
            '拿到链接的人可以查看本局成绩、判定和手元轨迹，也可以在 Sonolus 下载。撤销链接不会删除他人已经保存的副本。',
          )
        }}
      </p>
      <input
        v-if="link"
        ref="box"
        readonly
        :aria-label="tr('分享链接')"
        :value="link"
        @focus="box?.select()"
      />
      <p v-if="feedback" role="status">{{ feedback }}</p>
      <div class="share-buttons">
        <button type="button" @click="dialog?.close()">{{ tr('关闭') }}</button>
        <button v-if="link" type="button" :disabled="pending" @click="change">
          {{ tr('撤销分享') }}
        </button>
        <button
          type="button"
          :disabled="pending"
          class="share-confirm"
          @click="link ? copy() : change()"
        >
          {{ link ? tr('复制链接') : tr('创建分享链接') }}
        </button>
      </div>
    </div>
  </dialog>
</template>
<style scoped>
.rp-share,
.rp-privacy {
  display: inline-flex;
  align-items: center;
  gap: 0.73em;
  line-height: 1.2;
}
.rp-share {
  min-height: 40px;
}
dialog {
  position: fixed;
  inset: 0;
  margin: auto;
  background: #1e1e30;
  border: 1px solid #ffffff28;
  border-radius: 20px;
  padding: 0;
  color: #f8f7ff;
  width: min(450px, 92vw);
  font-size: 16px;
  box-shadow: 0 20px 60px #0006;
}
dialog::backdrop {
  background: #040414a8;
}
.share-body {
  display: grid;
  padding: 22px;
  gap: 16px;
}
h2 {
  font-size: 1.3rem;
  font-weight: 700;
}
p {
  color: #cfcadd;
  line-height: 1.6;
}
input {
  border: 1px solid #908aa6;
  min-width: 0;
  width: 100%;
  padding: 9px 12px;
  border-radius: 10px;
  font: inherit;
}
.share-buttons {
  display: flex;
  gap: 12px;
  justify-content: flex-end;
  flex-wrap: wrap;
}
.share-buttons button {
  padding: 8px 12px;
  border-radius: 10px;
  border: 1px solid #aca0cf55;
}
.share-buttons .share-confirm {
  color: #201a32;
  background: #cbaeff;
}
.share-buttons button.share-confirm:hover {
  background: #e4d7ff;
  color: #201a32;
}
@media (max-width: 720px) {
  .rp-privacy {
    display: none;
  }
  .rp-share {
    font-size: 0.9em;
    gap: 4px;
  }
  .rp-share svg {
    width: 17px;
  }
}
</style>
