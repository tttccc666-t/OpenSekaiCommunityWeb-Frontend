<script setup lang="ts">
import { ref } from 'vue';
import { tr } from '../../../i18n';

const delay = defineModel<number>({ required: true });
const draft = ref(delay.value);
function adjust(value: number) {
  if (!Number.isFinite(value)) return;
  delay.value = draft.value = Math.max(-1000, Math.min(1000, Math.round(value)));
}
</script>

<template>
  <details class="rp-sync">
    <summary>
      {{ tr('音画校准') }}
      <span>{{ draft > 0 ? '+' : '' }}{{ draft }} ms</span>
    </summary>
    <div>
      <button type="button" :disabled="draft <= -1000" @click="adjust(draft - 10)">−10 ms</button>
      <input
        type="range"
        min="-1000"
        max="1000"
        step="10"
        :aria-label="tr('音画校准')"
        :aria-valuetext="draft + ' ms'"
        v-model.number="draft"
        @change="adjust(draft)"
      />
      <button type="button" :disabled="draft >= 1000" @click="adjust(draft + 10)">+10 ms</button>
      <button type="button" :disabled="!draft" @click="adjust(0)">{{ tr('重置') }}</button>
    </div>
    <p>{{ tr('音乐偏早就调大，偏晚就调小。仅影响本机回放，不改变判定。') }}</p>
  </details>
</template>

<style scoped>
.rp-sync {
  margin: 0.65em 0.25vw 0;
  font-size: 0.9em;
}
summary {
  color: #e0dafa;
  cursor: pointer;
  width: fit-content;
  padding-block: 0.65em;
  min-height: 40px;
}
summary::marker,
span {
  color: var(--rp-accent);
}
span {
  margin-left: 0.6em;
  font-weight: 650;
}
div {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 0.6em;
  margin-top: 0.3em;
}
button {
  padding: 0.5em 0.75em;
  min-height: 40px;
  background: #302f47;
  border-radius: 9px;
}
input {
  flex: 1;
  min-width: 84px;
  accent-color: var(--rp-accent);
  height: 38px;
  margin: 0;
}
p {
  margin: 0.45em 0 0;
  color: var(--rp-faint);
}
@media (max-width: 490px) {
  input {
    flex-basis: 100%;
    order: -1;
  }
  div {
    gap: 2px 7px;
  }
}
</style>
