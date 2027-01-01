<script setup lang="ts">
import { onScopeDispose, ref, shallowRef, watch } from 'vue';
import { tr } from '../../i18n';
import AppIcon from '../../components/AppIcon.vue';
import UiButton from '../../components/UiButton.vue';
import { readJson, RequestError } from '../../lib/http';
import { useAccount } from '../account/useAccount';
import { allowed } from '../account/staff';
import ArtistPagination from '../artists/ArtistPagination.vue';
import { parseParticipants, type ParticipantPage } from './participants';

const props = defineProps<{ eventId: number }>();
const emit = defineEmits<{ close: [] }>();
const account = useAccount();
const result = shallowRef<ParticipantPage>();
const q = ref(''),
  search = ref(''),
  pending = ref(false),
  error = ref('');
let active: AbortController | undefined;
function clear() {
  active?.abort();
  active = undefined;
  result.value = undefined;
  pending.value = false;
  error.value = '';
}
onScopeDispose(clear);
watch(
  [
    () => props.eventId,
    () => account.session.value?.user?.id,
    () => account.session.value?.csrf,
    () => allowed(account.session.value?.user, 'events'),
  ],
  () => {
    clear();
    q.value = '';
    void load(1, '');
  },
  { immediate: true, flush: 'sync' },
);

async function load(page = 1, term = search.value) {
  clear();
  const user = account.session.value?.user;
  if (!user || !allowed(user, 'events')) return;
  const request = new AbortController();
  active = request;
  search.value = term;
  pending.value = true;
  const timer = setTimeout(() => request.abort(), 20000);
  const event = props.eventId;
  try {
    const params = new URLSearchParams({
      resource: 'events',
      view: 'participants',
      event_id: String(event),
      q: term,
      page: String(page),
    });
    const raw = await readJson('/web-api/content-admin.php?' + params, request.signal);
    if (active === request) {
      if (request.signal.aborted) throw new Error();
      result.value = parseParticipants(raw, user.id, event);
    }
  } catch (reason) {
    if (active !== request) return;
    error.value = request.signal.aborted
      ? tr('加载超时，请重试。')
      : reason instanceof Error
        ? reason.message
        : tr('暂时无法读取内容。');
    if (reason instanceof RequestError && [401, 403, 419].includes(reason.status))
      void account.refresh();
  } finally {
    clearTimeout(timer);
    if (active === request) pending.value = false;
  }
}
</script>

<template>
  <section
    :id="'participants-' + eventId"
    class="event-participants"
    :aria-label="tr('报名名单')"
    :aria-busy="pending"
  >
    <header>
      <h3>
        {{ tr('报名名单') }}
        <span v-if="result && !search" class="content-muted">{{
          tr('{0} 人已报名', result.total)
        }}</span>
      </h3>
      <UiButton
        class="btn btn-ghost btn-sm"
        type="button"
        :aria-label="tr('关闭')"
        @click="emit('close')"
        ><AppIcon name="close" :size="18"
      /></UiButton>
    </header>
    <form @submit.prevent="load(1, q.trim())">
      <label class="content-search">
        <AppIcon name="search" :size="18" />
        <input
          v-model="q"
          type="search"
          autocomplete="off"
          maxlength="100"
          class="input"
          :aria-label="tr('昵称或用户编号')"
          :placeholder="tr('昵称或用户编号')"
        />
      </label>
      <UiButton type="submit" class="btn btn-primary">{{ tr('搜索') }}</UiButton>
      <UiButton
        v-if="search"
        type="button"
        class="btn btn-ghost"
        @click="
          q = '';
          load(1, '');
        "
        >{{ tr('清空') }}</UiButton
      >
    </form>
    <p v-if="pending" role="status" class="content-muted">{{ tr('加载中…') }}</p>
    <p v-else-if="error" role="alert">
      {{ error }} <UiButton class="btn btn-sm btn-ghost" @click="load()">{{ tr('重试') }}</UiButton>
    </p>
    <template v-else-if="result">
      <p v-if="!result.items.length" role="status" class="content-muted">
        {{ search ? tr('暂无匹配的参赛记录') : tr('暂无报名') }}
      </p>
      <template v-else>
        <ul>
          <li v-for="p in result.items" :key="p.userId">
            <RouterLink class="person" :to="{ path: '/artist', query: { id: p.userId } }"
              >{{ p.username }} <span class="content-muted">#{{ p.userId }}</span></RouterLink
            >
            <div class="times content-muted">
              <span v-if="p.registeredAt"
                >{{ tr('提前报名') }} <time>{{ p.registeredAt }}</time></span
              >
              <span v-if="p.firstSubmittedAt"
                >{{ tr('首次投稿') }} <time>{{ p.firstSubmittedAt }}</time></span
              >
            </div>
            <span class="entries" :class="{ 'content-muted': !p.submissionCount }">{{
              p.submissionCount ? tr('投稿 {0} 张', p.submissionCount) : tr('未投稿')
            }}</span>
          </li>
        </ul>
        <footer>
          <small class="content-muted">UTC+8</small>
          <ArtistPagination
            v-if="result.pages > 1"
            :page="result.page"
            :pages="result.pages"
            :pending="pending"
            :label="tr('{0}分页', tr('报名名单'))"
            @navigate="load"
          />
        </footer>
      </template>
    </template>
  </section>
</template>
<style scoped>
.event-participants {
  grid-column: 1/-1;
  min-width: 0;
  border-top: 1px solid var(--color-base-300);
  padding-block: 14px 4px;
  font-size: 0.875rem;
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 12px;
}
header,
form,
footer {
  display: flex;
  align-items: center;
  gap: 8px;
}
header,
footer {
  justify-content: space-between;
  flex-wrap: wrap;
}
h3,
.person {
  font-weight: 650;
  overflow-wrap: anywhere;
}
h3 span,
.person span,
.times {
  font-weight: 400;
  font-size: 0.8125rem;
}
h3 span,
.person span {
  margin-inline-start: 5px;
}
.person:hover {
  text-decoration: underline;
}
ul {
  margin: 0;
  padding: 0;
  list-style: none;
}
li {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1.5fr) auto;
  align-items: center;
  gap: 12px;
  border-top: 1px solid var(--color-base-300);
  padding-block: 12px;
}
.entries {
  font-weight: 600;
}
.times {
  display: grid;
  gap: 4px;
  font-variant-numeric: tabular-nums;
}
time {
  white-space: nowrap;
}
@media (max-width: 720px) {
  li {
    grid-template-columns: minmax(0, 1fr) auto;
    gap: 5px;
  }
  .times {
    grid-column: 1/-1;
    grid-row: 2;
  }
  form {
    flex-wrap: wrap;
  }
  .content-search {
    flex-basis: 154px;
  }
  .content-search > svg {
    display: none;
  }
  .content-search .input {
    padding-inline-start: 12px;
  }
}
</style>
