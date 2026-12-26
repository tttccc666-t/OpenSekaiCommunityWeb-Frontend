<script setup lang="ts">
// SPDX-License-Identifier: AGPL-3.0-only
import { ref, watch } from 'vue';
import { tr } from '../../../../i18n';
import { agentLabels } from '../../../catalog/agentCredits';
import AgentAvatar from '../../../catalog/AgentAvatar.vue';
import type { AgentIdentity } from './coordinates';
const props = defineProps<{ agent: AgentIdentity; busy: boolean }>();
const emit = defineEmits<{
  save: [value: { profile: string; label: string | null; avatar?: string | null }];
}>();
const kind = ref(''),
  name = ref(''),
  image = ref<string | null>(),
  error = ref(''),
  reading = ref(false);
let generation = 0;
watch(
  () => [props.agent.profile, props.agent.avatar, props.agent.label] as const,
  ([profile, avatar, label], old) => {
    if (old && old[0] === profile && old[1] === avatar && old[2] === label) return;
    generation++;
    kind.value = profile;
    name.value = label ?? '';
    image.value = undefined;
    reading.value = false;
    error.value = '';
  },
  { immediate: true },
);
async function avatar(event: Event) {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  input.value = '';
  if (!file) return;
  const task = ++generation;
  error.value = '';
  reading.value = true;
  try {
    if (
      !['image/png', 'image/webp', 'image/jpeg'].includes(file.type) ||
      file.size > 4 * 1024 * 1024
    )
      throw Error();
    const source = await createImageBitmap(file, { resizeWidth: 128 });
    try {
      if (task !== generation) return;
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = 96;
      const side = Math.min(source.width, source.height);
      canvas
        .getContext('2d')!
        .drawImage(
          source,
          (source.width - side) / 2,
          (source.height - side) / 2,
          side,
          side,
          0,
          0,
          96,
          96,
        );
      image.value = canvas.toDataURL('image/png');
    } finally {
      source.close();
    }
  } catch {
    if (task === generation) error.value = tr('请选择 4 MB 以内的 PNG、JPG 或 WebP 图片。');
  } finally {
    if (task === generation) reading.value = false;
  }
}
function apply() {
  const label = name.value.trim() || null;
  if (label && !/^[\p{L}\p{N} ._()+-]{1,32}$/u.test(label)) {
    error.value = tr('名称最多 32 字，支持文字、数字、空格和 ._()+-');
    return;
  }
  error.value = '';
  emit('save', { profile: kind.value, label, avatar: image.value });
}
</script>
<template>
  <details class="profile-settings">
    <summary>{{ tr('调整名称和头像') }}</summary>
    <div class="form">
      <div class="card">
        <img v-if="image" :src="image" alt="" />
        <AgentAvatar v-else :profile="kind" :avatar="image === null ? undefined : agent.avatar" />
        <span>AI · {{ name.trim() || agentLabels[kind] }}</span>
      </div>
      <label
        >{{ tr('Agent / 框架')
        }}<select v-model="kind">
          <option v-for="(title, key) in agentLabels" :key="key" :value="key">
            {{ tr(title) }}
          </option>
        </select></label
      >
      <label
        >{{ tr('显示名称') }}<input v-model="name" maxlength="32" :placeholder="agentLabels[kind]"
      /></label>
      <label class="upload"
        >{{ tr('自定义头像')
        }}<input
          type="file"
          accept="image/png,image/jpeg,image/webp"
          :disabled="reading || busy"
          @change="avatar"
      /></label>
      <div class="foot">
        <button type="button" :disabled="reading || busy" @click="image = null">
          {{ tr('恢复图标') }}
        </button>
        <button type="button" :disabled="reading || busy" @click="apply">
          {{ tr('更新身份') }}
        </button>
      </div>
      <small v-if="error" role="alert">{{ error }}</small>
    </div>
  </details>
</template>
<style scoped>
.profile-settings {
  min-width: 0;
  font-size: 0.82rem;
  color: #cec9ff;
}
summary {
  cursor: pointer;
  padding: 0.35rem 0;
}
.form {
  display: grid;
  gap: 0.45rem;
  padding: 0.7rem;
  background: #171829;
  border-radius: 12px;
}
label {
  display: grid;
  gap: 4px;
  font-size: 0.8rem;
  min-width: 0;
}
.card,
.foot {
  display: flex;
  align-items: center;
  gap: 8px;
  overflow-wrap: anywhere;
}
.form .card {
  flex-direction: row;
  --portrait: 36px;
  color: white;
  font-weight: 600;
  min-width: 0;
}
.card img {
  width: 36px;
  height: 36px;
  border-radius: 50%;
  object-fit: cover;
}
.form input,
.form select,
.form button {
  color: #eeeefe;
  border: 1px solid #504d74;
  border-radius: 8px;
  background: #2a2b41;
  max-width: 100%;
  min-width: 0;
  font-size: 1rem;
  padding: 0.36rem;
}
.form button {
  font-size: 0.82rem;
  cursor: pointer;
}
.foot button:last-child {
  background: #5c50aa;
  flex: 1;
}
.form input[type='file'] {
  font-size: 0.75rem;
}
small {
  color: #ffb1c3;
}
</style>
