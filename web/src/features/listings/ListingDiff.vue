<script setup lang="ts">
import { tr } from '../../i18n';
import { computed } from 'vue';
import { listingDelta, type ListingFields } from './edits';
const props = defineProps<{ before: ListingFields; after: ListingFields }>();
const changes = computed(() => listingDelta(props.before, props.after));
</script>
<template>
  <div v-if="changes.length" class="change-set">
    <h4>
      {{ tr('资料变更') }} <span>{{ tr('{0} 项', changes.length) }}</span>
    </h4>
    <dl>
      <div v-for="field in changes" :key="field.label" class="change-row">
        <dt>{{ tr(field.label) }}</dt>
        <dd class="removed">
          <small>− 原资料</small><del>{{ field.before || tr('未填写') }}</del>
        </dd>
        <dd class="added">
          <small>＋ 建议修改</small><ins>{{ field.after || tr('清空') }}</ins>
        </dd>
      </div>
    </dl>
  </div>
</template>
<style scoped>
.change-set {
  container-type: inline-size;
  margin-block: 0.9rem;
  min-width: 0;
}
.change-set h4 {
  display: flex;
  align-items: center;
  gap: 0.55rem;
  font-size: 0.94rem;
  font-weight: 700;
  margin-bottom: 0.6rem;
}
.change-set h4 span {
  font-size: 0.75rem;
  font-weight: 500;
  opacity: 0.75;
}
.change-set dl {
  display: grid;
  gap: 0.42rem;
  margin: 0;
}
.change-row {
  display: grid;
  grid-template-columns: 5rem repeat(2, minmax(0, 1fr));
  align-items: stretch;
  gap: 0.4rem;
}
.change-row dt {
  align-self: center;
  font-size: 0.84rem;
  font-weight: 600;
}
.change-row dd {
  display: grid;
  align-content: start;
  gap: 0.12rem;
  min-width: 0;
  border-radius: 0.65rem;
  margin: 0;
  padding: 0.5rem 0.8rem;
  overflow-wrap: anywhere;
  background: color-mix(in srgb, var(--tone) 12%, transparent);
  border-inline-start: 3px solid var(--tone);
}
.change-row small {
  font-size: 0.71rem;
  font-weight: 700;
  color: color-mix(in srgb, var(--tone) 56%, var(--color-base-content));
}
.change-row del,
.change-row ins {
  text-decoration: none;
  font-size: 0.9rem;
  font-weight: 600;
  white-space: pre-wrap;
}
.change-row .added {
  --tone: #11b981;
}
.change-row .removed {
  --tone: #fc546a;
}
@container (max-width: 32rem) {
  .change-row {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
  .change-row dt {
    grid-column: 1/-1;
    margin-top: 0.25rem;
  }
}
</style>
