<script setup lang="ts">
import { onMounted, ref } from 'vue';
import { useWorkspace } from '../../chart-workspace/useWorkspace';
import Icon from './EditorIcon.vue';
const emit = defineEmits<{ pick: [id: number] }>();
const { data, pending, error, load } = useWorkspace('mine');
const query = ref(''),
  q = ref('');
function search() {
  q.value = query.value.trim();
  void load(q.value);
}
function byId() {
  const id = Number(query.value.trim().replace(/^#/, ''));
  if (Number.isSafeInteger(id) && id > 0) emit('pick', id);
}
onMounted(search);
</script>

<template>
  <section class="release-picker">
    <form class="release-lookup" @submit.prevent="search">
      <input
        aria-label="搜索我的谱面"
        v-model="query"
        maxlength="80"
        placeholder="搜索我的谱面，或输入谱面编号"
      />
      <button type="submit" :disabled="pending">搜索</button>
      <button v-if="/^#?[1-9]\d{0,14}$/.test(query.trim())" type="button" @click="byId">
        按编号选择
      </button>
    </form>
    <div class="release-targets" :aria-busy="pending">
      <p v-if="pending">正在查找谱面…</p>
      <p v-else-if="error" role="alert">{{ error }}</p>
      <p v-else-if="!data?.items.length">没有符合条件的作品。合作谱面可以按编号选择。</p>
      <button
        v-for="item in data?.items"
        :key="item.id"
        type="button"
        @click="emit('pick', item.id)"
      >
        <div>
          <b>{{ item.title }}</b
          ><small
            >#{{ item.id }} · {{ item.scoreTitle || item.title }} ·
            {{ item.status === 'draft' ? '草稿' : '已发布' }} · 版本 {{ item.revision }}</small
          >
        </div>
        <span>{{ item.difficulty.toUpperCase() }} {{ item.playLevel }}</span>
        <Icon name="forward" />
      </button>
    </div>
    <div v-if="data && data.pages > 1" class="release-pages">
      <button :disabled="pending || data.page <= 1" @click="load(q, data.page - 1)">上一页</button>
      <span>{{ data.page }} / {{ data.pages }}</span>
      <button :disabled="pending || data.page >= data.pages" @click="load(q, data.page + 1)">
        下一页
      </button>
    </div>
  </section>
</template>
