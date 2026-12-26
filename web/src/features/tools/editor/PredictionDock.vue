<script setup lang="ts">
import { tr } from '../../../i18n';
import AppIcon from '../../../components/AppIcon.vue';
import { handColors } from '../../rating/hands';
defineProps<{ estimate?: number; available: boolean }>();
const visible = defineModel<boolean>({ required: true });
defineEmits<{ open: [] }>();
</script>

<template>
  <div class="rating-dock" :style="{ '--left-hand': handColors.L, '--right-hand': handColors.R }">
    <button
      type="button"
      class="predict"
      :aria-label="tr('定数预测')"
      :title="tr('查看估计、难段与指法')"
      @click="$emit('open')"
    >
      <AppIcon name="waveform" :size="16" />
      <span>{{ tr('定数预测') }}</span>
      <b v-if="estimate !== undefined" aria-live="polite">{{ estimate.toFixed(2) }}</b>
    </button>
    <button
      v-if="available"
      type="button"
      class="hands"
      :aria-pressed="visible"
      :aria-label="tr('双色手序')"
      :title="tr('双色手序')"
      @click="visible = !visible"
    >
      <i aria-hidden="true">L</i><i aria-hidden="true">R</i>
      <span>{{ tr('双色手序') }}</span>
    </button>
  </div>
</template>

<style scoped>
.rating-dock {
  display: flex;
  align-items: center;
  gap: 5px;
  min-width: 0;
}
.pulse-editor .rating-dock button {
  border-radius: 6px;
  font-size: 13px;
  font-weight: 600;
  padding: 3px 9px;
  gap: 6px;
  min-height: 27px;
  line-height: 1.2;
  box-shadow: none;
  color: #cbd0df;
  border: 1px solid #505568;
  background: #292e41;
}
.pulse-editor .rating-dock .predict {
  background: #143b42;
  color: #7df6e1;
  border-color: #327579;
}
.pulse-editor .rating-dock button svg {
  width: 16px;
  height: 16px;
  flex-shrink: 0;
}
.rating-dock b {
  color: #fff;
  font-variant-numeric: tabular-nums;
}
.rating-dock i {
  font:
    900 11px/16px Arial,
    sans-serif;
  width: 16px;
  height: 16px;
  flex: none;
  border-radius: 50%;
  background: #929ab0;
  color: #0c1630;
}
.rating-dock i + i {
  margin-left: -3px;
}
.pulse-editor .rating-dock .hands[aria-pressed='true'] {
  background: #2b304a;
  color: #f3f3ff;
  border-color: #686f9e;
}
.hands[aria-pressed='true'] i:first-child {
  background: var(--left-hand);
}
.hands[aria-pressed='true'] i + i {
  background: var(--right-hand);
}
@media (hover: hover) {
  .pulse-editor .rating-dock button:not(:disabled):hover {
    filter: brightness(1.24);
  }
}
@media (max-width: 1100px) and (min-width: 801px) {
  .rating-dock .hands span {
    display: none;
  }
}
@media (aspect-ratio > 11/10) {
  .sk-left .rating-dock {
    container-type: inline-size;
    gap: 3px;
  }
  .pulse-editor .sk-left .rating-dock button {
    min-height: clamp(26px, 5dvh, 40px);
    padding: 2px 4px;
    gap: 4px;
    border-radius: 7px;
  }
  .sk-left .predict {
    flex: 1;
  }
  .sk-left .hands span {
    display: none;
  }
  @container (width < 221px) {
    .rating-dock .predict:has(b) span {
      display: none;
    }
  }
  @container (width < 167px) {
    .rating-dock .predict svg {
      display: none;
    }
  }
}
@media (max-aspect-ratio: 11/10) {
  .sk-left .rating-dock {
    grid-area: rating;
    padding: 0 var(--pad) 5px;
    background: #10112cd9;
  }
  .pulse-editor .sk-left .rating-dock button {
    min-height: 32px;
    border-radius: 8px;
    flex: 1;
  }
}
@media (max-width: 800px) {
  .pulse-editor .rating-dock button {
    min-height: 32px;
  }
}
.rating-dock span {
  overflow: hidden;
  text-overflow: ellipsis;
  min-width: 0;
}
</style>
