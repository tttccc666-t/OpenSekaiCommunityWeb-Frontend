<script setup lang="ts">
import { allowed } from '../account/staff';
import { tr } from '../../i18n';

import ticketGuide from '../../assets/ticket-guide.jpg';
import PendingDot from '../admin/PendingDot.vue';
import { vGlassPanel } from '../glass/glassPanel';
import GlisseControl from '../glass/GlisseControl.vue';
import { surfaceStyle } from '../../lib/preferences';
import UiButton from '../../components/UiButton.vue';
import UiLink from '../../components/UiLink.vue';
import UiSelect from '../../components/UiSelect.vue';

import { computed, onMounted, reactive, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import AppIcon from '../../components/AppIcon.vue';
import ArtistPagination from '../artists/ArtistPagination.vue';
import { useAccount } from '../account/useAccount';
import {
  ticketCategories,
  ticketPriorities,
  ticketStatuses,
  type TicketPriority,
  type TicketStatus,
} from './contract';
import { useTickets } from './useTickets';

const categoryLabels = computed(() =>
  Object.fromEntries(ticketCategories.map((name) => [name, tr(name)])),
);
const account = useAccount(),
  tickets = useTickets(),
  route = useRoute(),
  router = useRouter();
const locked = computed(() => tickets.pending.value || tickets.busy.value);
const isAdmin = computed(() => allowed(account.session.value?.user, 'tickets'));
const scope = computed<'all' | 'mine'>(() =>
  route.query.scope === 'all' && isAdmin.value ? 'all' : 'mine',
);
const id = computed(() => {
  const value = Number(route.query.id ?? 0);
  return Number.isSafeInteger(value) && value > 0 ? value : 0;
});
const page = computed(() => {
  const value = Number(route.query.page ?? 1);
  return Number.isSafeInteger(value) && value > 0 ? value : 1;
});
const search = ref(''),
  statusFilter = ref(''),
  priorityFilter = ref(''),
  categoryFilter = ref('');
const composing = ref(false),
  notice = ref(''),
  validation = ref('');
const form = reactive({
  title: '',
  body: '',
  category: '系统bug' as (typeof ticketCategories)[number],
  priority: 'normal' as TicketPriority,
});
const extra = ref('');
let extraKey = key();
watch(
  extra,
  () => {
    extraKey = key();
    validation.value = '';
  },
  { flush: 'sync' },
);
const review = reactive({ status: 'processing' as TicketStatus, note: '' });
function key() {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
}
let requestId = key(),
  reviewRequestId = key();
watch(form, () => {
  requestId = key();
  validation.value = '';
});
watch(review, () => {
  reviewRequestId = key();
  validation.value = '';
});
function query(targetPage = page.value, targetId = id.value, targetScope = scope.value) {
  const values: Record<string, string> = {};
  if (targetScope === 'all') values.scope = 'all';
  if (targetPage > 1) values.page = String(targetPage);
  if (targetId > 0) values.id = String(targetId);
  for (const [name, value] of [
    ['q', search.value.trim()],
    ['status', statusFilter.value],
    ['priority', priorityFilter.value],
    ['category', categoryFilter.value],
  ])
    if (value) values[name!] = value;
  return values;
}
async function reload() {
  if (account.session.value?.user)
    await tickets.load(new URLSearchParams(query()), id.value, scope.value);
}
function navigate(targetPage: number, targetId = 0, targetScope = scope.value) {
  if (!locked.value)
    void router.push({ path: '/tickets', query: query(targetPage, targetId, targetScope) });
}
function applyFilters() {
  navigate(1);
}
watch(
  () => [
    route.fullPath,
    account.session.value?.user?.id,
    account.session.value?.csrf,
    isAdmin.value,
  ],
  () => {
    search.value = typeof route.query.q === 'string' ? route.query.q.slice(0, 100) : '';
    statusFilter.value =
      typeof route.query.status === 'string' && Object.hasOwn(ticketStatuses, route.query.status)
        ? route.query.status
        : '';
    priorityFilter.value =
      typeof route.query.priority === 'string' &&
      Object.hasOwn(ticketPriorities, route.query.priority)
        ? route.query.priority
        : '';
    categoryFilter.value = ticketCategories.includes(
      route.query.category as (typeof ticketCategories)[number],
    )
      ? String(route.query.category)
      : '';
    extra.value = '';
    extraKey = key();
    composing.value = false;
    tickets.reset();
    void reload();
  },
  { immediate: true },
);
watch(
  () => tickets.data.value?.ticket,
  (ticket) => {
    if (ticket) {
      review.status = ticket.status === 'pending' ? 'processing' : ticket.status;
      review.note = '';
    }
  },
);
onMounted(() => {
  void account.refresh();
});
function date(value: string) {
  return value.replace('T', ' ').slice(0, 16);
}
async function createTicket() {
  validation.value = '';
  notice.value = '';
  if (
    !form.title.trim() ||
    Array.from(form.title.trim()).length > 100 ||
    Array.from(form.body.trim()).length < 10 ||
    Array.from(form.body.trim()).length > 5000
  ) {
    validation.value = tr('请填写 1–100 字的标题与 10–5000 字的详细说明。');
    return;
  }
  const result = await tickets.mutate('create', { ...form, requestId });
  if (result) {
    notice.value =
      result.mailStatus === 'failed'
        ? tr('工单已保存，可查看进度。管理员邮件暂未送达，不需要重复提交工单。')
        : tr('工单已提交，后续处理记录会保存在此处。');
    form.title = '';
    form.body = '';
    composing.value = false;
    await router.push({ path: '/tickets', query: { id: result.ticketId } });
  }
}
async function supplement() {
  const ticket = tickets.data.value?.ticket;
  const note = extra.value.trim();
  if (
    !ticket ||
    ticket.user.id !== account.session.value?.user?.id ||
    !note ||
    Array.from(note).length > 2000 ||
    locked.value
  )
    return;
  notice.value = '';
  const ack = await tickets.mutate('supplement', {
    ticketId: ticket.id,
    version: ticket.version,
    note,
    requestId: extraKey,
  });
  if (ack) {
    extra.value = '';
    notice.value = tr('补充已添加到工单记录。');
    await reload();
  }
}
async function updateTicket() {
  const ticket = tickets.data.value?.ticket;
  if (!ticket?.canReview) return;
  validation.value = '';
  notice.value = '';
  if (Array.from(review.note).length > 2000) {
    validation.value = tr('处理备注不能超过 2000 字。');
    return;
  }
  const result = await tickets.mutate('update', {
    ticketId: ticket.id,
    status: review.status,
    note: review.note,
    version: ticket.version,
    requestId: reviewRequestId,
  });
  if (result) {
    notice.value = tr('处理进度已保存，已发送站内消息。');
    reviewRequestId = key();
    await reload();
  }
}
async function retryMail() {
  const ticket = tickets.data.value?.ticket;
  if (!ticket?.canReview) return;
  const result = await tickets.mutate('retry-mail', { ticketId: ticket.id });
  if (result) {
    notice.value =
      result.mailStatus === 'sent'
        ? tr('管理员邮件已发送。')
        : result.mailStatus === 'failed'
          ? tr('邮件暂未送达，工单及处理记录不受影响。')
          : tr('通知正在处理或一分钟内已尝试，请稍后查看。');
    await reload();
  }
}
</script>
<template>
  <div class="tickets-workspace">
    <header class="page-heading tickets-heading">
      <div>
        <h1>{{ scope === 'all' ? tr('工单管理') : tr('我的工单') }}</h1>
        <p>{{ tr('把问题说清楚，让每次反馈都有回音。') }}</p>
      </div>
      <UiButton
        variant="filled"
        v-if="account.session.value?.user && !id"
        class="btn btn-primary"
        :disabled="locked"
        @click="composing = !composing"
      >
        <AppIcon :name="composing ? 'close' : 'plus'" :size="18" />{{
          composing ? tr('收起表单') : tr('发起工单')
        }}
      </UiButton>
    </header>
    <div v-if="!account.session.value?.user" v-glass-panel class="tickets-empty">
      <AppIcon name="lock" :size="32" />
      <h2>{{ tr('登录后查看你的工单') }}</h2>
      <p>{{ tr('提交问题、申请认证或友情链接，并随时跟踪进度。') }}</p>
      <UiLink
        variant="filled"
        class="btn btn-primary"
        :to="{ path: '/login', query: { return: '/tickets' } }"
        ><AppIcon name="login" />{{ tr('登录社区') }}</UiLink
      >
    </div>
    <template v-else>
      <nav v-if="isAdmin" class="tickets-tabs" :aria-label="tr('工单范围')">
        <UiButton
          :aria-current="scope === 'mine' ? 'page' : undefined"
          :variant="scope === 'mine' ? 'filled' : 'glass'"
          :disabled="locked"
          @click="navigate(1, 0, 'mine')"
        >
          <AppIcon name="users" :size="17" />{{ tr('我的工单') }}</UiButton
        ><UiButton
          :aria-current="scope === 'all' ? 'page' : undefined"
          :variant="scope === 'all' ? 'filled' : 'glass'"
          :disabled="locked"
          @click="navigate(1, 0, 'all')"
        >
          <AppIcon name="shield" :size="17" />{{ tr('处理工单') }}
        </UiButton>
      </nav>
      <p v-if="notice" class="tickets-notice" role="status">
        <AppIcon name="check" :size="18" />{{ notice }}
      </p>
      <div v-if="tickets.error.value" class="tickets-error" role="alert">
        <span>{{ tickets.error.value }}</span
        ><UiButton class="btn btn-ghost btn-sm" :disabled="locked" @click="reload">{{
          tr('重新加载')
        }}</UiButton>
      </div>
      <p v-if="validation" class="tickets-error" role="alert">{{ validation }}</p>
      <form
        v-if="composing && !id"
        v-glass-panel
        class="tickets-compose tickets-panel"
        @submit.prevent="createTicket"
      >
        <div>
          <h2>{{ tr('发起新工单') }}</h2>
          <p>{{ tr('每 24 小时最多 5 份，相邻两次提交至少间隔一分钟。') }}</p>
        </div>
        <figure class="ticket-guide">
          <a
            :href="ticketGuide"
            target="_blank"
            rel="noopener noreferrer"
            :aria-label="tr('放大查看')"
          >
            <img
              :src="ticketGuide"
              width="1189"
              height="505"
              :alt="tr('解决问题收费表（玩笑图）')"
            />
          </a>
          <figcaption>
            {{ tr('玩笑图，提交工单免费。请尽量写清复现步骤、设备和报错信息。') }}
            <a :href="ticketGuide" target="_blank" rel="noopener noreferrer">{{
              tr('放大查看')
            }}</a>
          </figcaption>
        </figure>
        <div class="tickets-form-row">
          <label
            >{{ tr('问题类型')
            }}<UiSelect
              v-model="form.category"
              :label="tr('问题类型')"
              :options="categoryLabels"
              :disabled="locked" /></label
          ><label
            >{{ tr('优先级')
            }}<UiSelect
              v-model="form.priority"
              :label="tr('优先级')"
              :options="ticketPriorities"
              :disabled="locked"
          /></label>
        </div>
        <label
          >{{ tr('标题')
          }}<input
            v-model="form.title"
            class="input"
            required
            maxlength="100"
            :disabled="locked"
            :placeholder="tr('一句话说明遇到的问题或建议')"
        /></label>
        <label
          >{{ tr('详细说明')
          }}<textarea
            v-model="form.body"
            class="textarea"
            required
            minlength="10"
            maxlength="5000"
            :disabled="locked"
            rows="7"
            :placeholder="tr('例如：操作步骤、预期结果、实际结果，以及设备和浏览器版本。')"
          />
        </label>
        <p v-if="form.category === '友链申请'" class="tickets-hint">
          <AppIcon name="external" :size="17" />{{
            tr('请提供站点名称、完整网址及简介。审批完成不会自动发布友链，管理员需核实并配置。')
          }}
        </p>
        <p v-else-if="form.category === '黄v申请'" class="tickets-hint">
          <AppIcon name="shield" :size="17" />{{
            tr('请附上创作记录及认证依据。工单完成不等于自动授予认证。')
          }}
        </p>
        <div class="tickets-form-footer">
          <small
            >{{ tr('请勿填写密码、验证码或私人密钥。')
            }}{{ Array.from(form.body).length }}/5000</small
          ><UiButton variant="filled" type="submit" class="btn btn-primary" :disabled="locked">
            <AppIcon name="mail" :size="18" />{{
              tickets.busy.value ? tr('正在保存…') : tr('提交工单')
            }}
          </UiButton>
        </div>
      </form>
      <div v-if="tickets.pending.value" class="tickets-loading" role="status">
        <span class="loading loading-spinner" />{{ tr('正在加载工单…') }}
      </div>
      <template v-else-if="tickets.data.value?.ticket">
        <UiButton class="tickets-back" :disabled="locked" @click="navigate(page)">
          <AppIcon name="arrow" :size="17" class="rotate-arrow" />{{ tr('返回工单列表') }}
        </UiButton>
        <div class="tickets-detail-grid">
          <article v-glass-panel class="tickets-panel tickets-detail">
            <div class="tickets-item-meta">
              <span>#{{ tickets.data.value.ticket.id }}</span
              ><span class="ticket-status" :class="`ticket-${tickets.data.value.ticket.status}`"
                ><PendingDot
                  v-if="scope === 'all' && tickets.data.value.ticket.status === 'pending'"
                  :count="1"
                />{{ ticketStatuses[tickets.data.value.ticket.status] }}</span
              >
            </div>
            <h2>{{ tickets.data.value.ticket.title }}</h2>
            <p class="tickets-detail-meta">
              {{ tr(tickets.data.value.ticket.category) }} ·
              {{ ticketPriorities[tickets.data.value.ticket.priority] }}{{ tr('优先级 ·') }}
              {{ tickets.data.value.ticket.user.username }}
            </p>
            <p class="tickets-body">{{ tickets.data.value.ticket.body }}</p>
            <small class="tickets-muted"
              >{{ tr('提交于') }} {{ date(tickets.data.value.ticket.createdAt) }}
              {{ tr('· 更新于') }} {{ date(tickets.data.value.ticket.updatedAt) }}</small
            >
            <form
              v-if="tickets.data.value.ticket.user.id === tickets.data.value.viewerId"
              class="ticket-extra"
              @submit.prevent="supplement"
            >
              <label
                >{{ tr('补充说明')
                }}<textarea
                  v-model="extra"
                  class="textarea w-full"
                  rows="3"
                  maxlength="2000"
                  :disabled="locked"
                  :placeholder="tr('补充复现步骤或新的进展…')"
                  required
                />
              </label>
              <div class="tickets-form-footer">
                <small
                  >{{ tr('仅追加记录，不改变处理状态。') }} ·
                  {{ Array.from(extra).length }}/2000</small
                >
                <UiButton
                  type="submit"
                  variant="filled"
                  class="btn btn-primary"
                  :disabled="locked || !extra.trim()"
                  ><AppIcon name="plus" :size="17" />{{ tr('提交补充') }}</UiButton
                >
              </div>
            </form>
            <h3 class="tickets-history-title">
              <AppIcon name="clock" :size="18" />{{ tr('处理记录') }}
            </h3>
            <p v-if="!tickets.data.value.ticket.updates.length" class="tickets-muted">
              {{ tr('等待管理员处理。进度更新后，你也会收到站内消息。') }}
            </p>
            <ol class="tickets-history">
              <li
                v-for="update in tickets.data.value.ticket.updates"
                :key="update.id"
                :class="{ supplement: update.supplement }"
              >
                <div>
                  <strong>{{
                    update.supplement ? tr('发起人补充') : ticketStatuses[update.status]
                  }}</strong
                  ><time>{{ date(update.createdAt) }}</time>
                </div>
                <p>{{ update.note || tr('未附加备注') }}</p>
                <small>{{ update.actorName }}</small>
              </li>
            </ol>
          </article>
          <aside
            v-if="tickets.data.value.ticket.canReview"
            v-glass-panel
            class="tickets-panel tickets-review"
          >
            <h2><AppIcon name="shield" :size="20" />{{ tr('更新处理进度') }}</h2>
            <form @submit.prevent="updateTicket">
              <label
                >{{ tr('处理状态')
                }}<UiSelect
                  v-model="review.status"
                  :label="tr('处理状态')"
                  :options="ticketStatuses"
                  :disabled="locked" /></label
              ><label
                >{{ tr('处理备注（用户可见）')
                }}<textarea
                  v-model="review.note"
                  class="textarea"
                  rows="6"
                  maxlength="2000"
                  :disabled="locked"
                  :placeholder="tr('说明处理结果、所需补充资料或预计进度')"
                /></label
              ><UiButton variant="filled" type="submit" class="btn btn-primary" :disabled="locked">
                <AppIcon name="check" :size="18" />{{ tr('保存进度') }}
              </UiButton>
            </form>
            <p class="tickets-muted">
              {{ tr('工单结果不会自动授予认证或发布友链，请在对应管理功能中核实配置。') }}
            </p>
            <div class="tickets-mail">
              <span
                >{{ tr('管理员邮件：')
                }}{{
                  { sent: tr('已发送'), failed: tr('发送失败'), pending: tr('待发送') }[
                    tickets.data.value.ticket.mailStatus
                  ]
                }}</span
              ><UiButton
                v-if="tickets.data.value.ticket.mailStatus !== 'sent'"
                class="btn btn-ghost btn-sm"
                :disabled="locked"
                @click="retryMail"
              >
                {{ tr('重试通知') }}
              </UiButton>
            </div>
          </aside>
        </div>
      </template>
      <template v-else-if="!id">
        <form v-glass-panel class="tickets-filters tickets-panel" @submit.prevent="applyFilters">
          <GlisseControl
            v-if="surfaceStyle === 'glass'"
            v-model="search"
            kind="search"
            class="tickets-search"
            :label="tr('搜索工单')"
            :max-length="100"
            :placeholder="tr('搜索标题或内容')"
            :disabled="locked"
          />
          <label v-else class="tickets-search"
            ><AppIcon name="search" :size="18" /><input
              v-model="search"
              class="input"
              :aria-label="tr('搜索工单')"
              maxlength="100"
              :placeholder="tr('搜索标题或内容')"
              :disabled="locked" /></label
          ><label
            ><span>{{ tr('类型') }}</span
            ><UiSelect
              v-model="categoryFilter"
              :label="tr('类型')"
              :options="{ '': tr('全部类型'), ...categoryLabels }"
              :disabled="locked" /></label
          ><label
            ><span>{{ tr('优先级') }}</span
            ><UiSelect
              v-model="priorityFilter"
              :label="tr('优先级')"
              :options="{ '': tr('全部优先级'), ...ticketPriorities }"
              :disabled="locked" /></label
          ><label
            ><span>{{ tr('状态') }}</span
            ><UiSelect
              v-model="statusFilter"
              :label="tr('状态')"
              :options="{ '': tr('全部状态'), ...ticketStatuses }"
              :disabled="locked" /></label
          ><UiButton
            class="btn btn-secondary"
            layout-class="tickets-apply"
            type="submit"
            :disabled="locked"
          >
            <AppIcon name="search" :size="17" />{{ tr('筛选') }}
          </UiButton>
        </form>
        <div class="tickets-list">
          <article
            v-for="item in tickets.data.value?.items"
            :key="item.id"
            v-glass-panel
            class="tickets-list-item tickets-panel"
          >
            <div class="tickets-item-meta">
              <span v-if="item.hasSupplement" class="extra-flag">{{ tr('发起人补充') }}</span
              ><span>#{{ item.id }} · {{ tr(item.category) }}</span
              ><span class="ticket-status" :class="`ticket-${item.status}`"
                ><PendingDot v-if="scope === 'all' && item.status === 'pending'" :count="1" />{{
                  ticketStatuses[item.status]
                }}</span
              >
            </div>
            <h2>
              <button type="button" :disabled="locked" @click="navigate(page, item.id)">
                {{ item.title }}
              </button>
            </h2>
            <div class="tickets-item-footer">
              <span class="tickets-priority" :class="`priority-${item.priority}`"
                ><span aria-hidden="true" />{{ ticketPriorities[item.priority]
                }}{{ tr('优先级') }}</span
              ><span>{{ item.user.username }}</span
              ><time>{{ date(item.updatedAt) }}</time
              ><AppIcon name="arrow" :size="18" />
            </div>
          </article>
        </div>
        <div v-if="tickets.data.value && !tickets.data.value.items.length" class="tickets-empty">
          <AppIcon name="mail" :size="32" />
          <h2>
            {{
              search || statusFilter || categoryFilter || priorityFilter
                ? tr('没有符合条件的工单')
                : tr('暂无工单')
            }}
          </h2>
          <p>{{ tr('遇到问题或有新的建议，随时发起一份工单。') }}</p>
        </div>
        <ArtistPagination
          v-if="tickets.data.value"
          :page="tickets.data.value.page"
          :pages="tickets.data.value.pages"
          :pending="locked"
          :label="tr('工单分页')"
          @navigate="navigate($event)"
        />
      </template>
    </template>
  </div>
</template>
<style scoped>
.tickets-workspace {
  --ticket-muted: color-mix(in oklab, var(--color-base-content) 62%, transparent);
  max-width: 1180px;
  margin-inline: auto;
  min-width: 0;
}
:root[data-surface='glass'] .tickets-workspace {
  --ticket-muted: color-mix(in srgb, var(--color-base-content) 82%, transparent);
}
.tickets-heading {
  gap: 16px;
  flex-wrap: wrap;
}
.tickets-heading p,
.tickets-compose > div > p {
  color: var(--ticket-muted);
  font-size: 0.875rem;
  margin-top: 8px;
}
.tickets-tabs {
  display: flex;
  gap: 6px;
  border-bottom: 1px solid var(--color-base-300);
  margin: 8px 0 24px;
}
.tickets-tabs button:not(.lg-button) {
  display: flex;
  align-items: center;
  gap: 8px;
  border: 0;
  background: transparent;
  color: var(--ticket-muted);
  padding: 12px 18px;
  border-bottom: 2px solid transparent;
  min-height: 46px;
  cursor: pointer;
}
.tickets-tabs button:not(.lg-button)[aria-current] {
  color: var(--color-primary);
  border-color: var(--color-primary);
  font-weight: 700;
}
.tickets-panel {
  border: 1px solid var(--color-base-300);
  background: var(--color-base-100);
  border-radius: 22px;
  padding: 24px;
}
.tickets-filters {
  display: grid;
  grid-template-columns: minmax(180px, 1.8fr) repeat(3, minmax(110px, 1fr)) auto;
  align-items: end;
  gap: 12px;
  margin-bottom: 20px;
}
.tickets-filters label,
.tickets-compose label,
.tickets-review label {
  display: grid;
  gap: 9px;
  font-size: 0.8125rem;
  font-weight: 600;
  min-width: 0;
}
.tickets-filters .input,
.tickets-filters .select,
.tickets-compose .input,
.tickets-compose .select,
.tickets-compose .textarea,
.tickets-review .select,
.tickets-review .textarea {
  width: 100%;
  max-width: 100%;
  font-size: 0.875rem;
}
.tickets-search {
  position: relative;
}
.tickets-search > svg {
  position: absolute;
  left: 13px;
  top: 50%;
  transform: translateY(-50%);
  color: var(--ticket-muted);
  pointer-events: none;
}
.tickets-search .input {
  padding-left: 40px;
}
.tickets-list {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 12px;
}
.tickets-list-item {
  position: relative;
  min-width: 0;
  overflow-wrap: anywhere;
  padding: 18px 22px;
  transition:
    border-color 0.18s ease,
    transform 0.18s ease,
    box-shadow 0.18s ease;
}
.tickets-list-item:hover {
  border-color: var(--color-primary);
  transform: translateY(-2px);
  box-shadow: 0 6px 22px #6652a20d;
}
.tickets-list-item h2 {
  font-size: 1.125rem;
  line-height: 1.5;
  margin: 8px 0;
}
.tickets-list-item h2 button {
  text-align: start;
  color: inherit;
  overflow-wrap: anywhere;
}
/* One card-sized hit target, without wrapping the entire layout in a pill control. */
.tickets-list-item h2 button::after {
  content: '';
  position: absolute;
  inset: 0;
  border-radius: 22px;
}
.tickets-item-meta,
.tickets-item-footer {
  display: flex;
  align-items: center;
  gap: 14px;
  flex-wrap: wrap;
  color: var(--ticket-muted);
  font-size: 0.75rem;
}
.tickets-item-meta {
  justify-content: space-between;
}
.tickets-item-footer > svg {
  margin-left: auto;
}
.tickets-priority {
  display: inline-flex;
  align-items: center;
  gap: 6px;
}
.tickets-priority > span {
  width: 7px;
  height: 7px;
  aspect-ratio: 1;
  border-radius: 50%;
  background: #8e879b;
}
.tickets-priority.priority-high > span {
  background: #c7831f;
}
.tickets-priority.priority-urgent > span {
  background: #d35265;
}
.ticket-status {
  --status-ink: var(--color-base-content);
  align-items: center;
  display: inline-flex;
  padding: 5px 10px;
  border-radius: 9px;
  font-size: 0.75rem;
  font-weight: 600;
  color: color-mix(in srgb, var(--status-ink) 65%, var(--color-base-content));
  background: color-mix(in srgb, var(--status-ink) 12%, transparent);
}
.ticket-processing {
  --status-ink: var(--color-primary);
}
.ticket-completed {
  --status-ink: var(--color-success);
}
.ticket-rejected {
  --status-ink: var(--color-error);
}
.tickets-compose {
  display: grid;
  gap: 20px;
  margin-bottom: 24px;
}
.tickets-compose h2,
.tickets-detail h2,
.tickets-review h2 {
  font-size: 1.3125rem;
  line-height: 1.5;
}
.ticket-guide {
  display: grid;
  gap: 10px;
  width: min(100%, 770px);
  margin: 0 auto;
}
.ticket-guide img {
  display: block;
  width: 100%;
  height: auto;
  border-radius: 10px;
}
.ticket-guide figcaption {
  font-size: 0.8125rem;
  color: var(--ticket-muted);
  line-height: 1.7;
}
.ticket-guide figcaption a {
  color: var(--color-primary);
  white-space: nowrap;
  text-decoration: underline;
}
.ticket-extra {
  display: grid;
  gap: 10px;
  margin-top: 22px;
}
.ticket-extra .textarea {
  width: 100%;
  resize: vertical;
  min-height: 94px;
  margin-top: 8px;
}
.tickets-history li.supplement {
  border-color: var(--color-primary);
}
.supplement strong,
.extra-flag {
  color: var(--color-primary);
  font-weight: 650;
}
.tickets-form-row {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 18px;
}
.tickets-form-footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 20px;
}
.tickets-form-footer small,
.tickets-muted {
  color: var(--ticket-muted);
  font-size: 0.75rem;
  line-height: 1.7;
}
.tickets-hint {
  display: flex;
  align-items: flex-start;
  gap: 9px;
  color: var(--ticket-muted);
  font-size: 0.8125rem;
  line-height: 1.7;
}
.tickets-hint > svg {
  flex: none;
  margin-top: 2px;
}
.tickets-notice,
.tickets-error {
  padding: 15px 18px;
  border-radius: 14px;
  display: flex;
  align-items: center;
  gap: 12px;
  font-size: 0.875rem;
  line-height: 1.6;
  margin-bottom: 18px;
}
.tickets-notice {
  background: #368b6817;
  color: var(--color-base-content);
}
.tickets-notice > svg {
  color: #39856d;
  flex: none;
}
.tickets-error {
  background: #c4687817;
  color: var(--color-base-content);
  flex-wrap: wrap;
}
.tickets-error > .btn {
  margin-left: auto;
}
.tickets-loading,
.tickets-empty {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  text-align: center;
  gap: 14px;
  min-height: 250px;
  padding: 40px 20px;
  color: var(--ticket-muted);
}
.tickets-empty h2 {
  color: var(--color-base-content);
  font-size: 1.25rem;
}
.tickets-empty p {
  font-size: 0.875rem;
  line-height: 1.7;
}
.tickets-back {
  display: flex;
  align-items: center;
  gap: 6px;
  background: none;
  border: 0;
  color: var(--ticket-muted);
  padding: 10px 0;
  margin-bottom: 12px;
  cursor: pointer;
  min-height: 44px;
}
.tickets-detail-grid {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 320px;
  gap: 20px;
  align-items: start;
}
.tickets-detail:only-child {
  grid-column: 1/-1;
}
.tickets-detail h2 {
  margin: 18px 0 8px;
  overflow-wrap: anywhere;
}
.tickets-detail-meta {
  font-size: 0.8125rem;
  color: var(--ticket-muted);
}
.tickets-body {
  white-space: pre-wrap;
  overflow-wrap: anywhere;
  font-size: 0.9375rem;
  line-height: 1.9;
  margin: 28px 0;
}
.tickets-history-title {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 1rem;
  margin: 30px 0 18px;
}
.tickets-history {
  list-style: none;
  padding: 0;
  display: grid;
  gap: 20px;
}
.tickets-history li {
  border-left: 2px solid var(--color-base-300);
  padding: 0 0 0 16px;
}
.tickets-history li > div {
  display: flex;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
  font-size: 0.8125rem;
}
.tickets-history time,
.tickets-history small {
  font-size: 0.75rem;
  color: var(--ticket-muted);
}
.tickets-history p {
  white-space: pre-wrap;
  overflow-wrap: anywhere;
  font-size: 0.875rem;
  line-height: 1.8;
  margin: 9px 0;
}
.tickets-review h2 {
  display: flex;
  align-items: center;
  gap: 9px;
  font-size: 1.0625rem;
  margin-bottom: 24px;
}
.tickets-review form {
  display: grid;
  gap: 18px;
}
.tickets-review > .tickets-muted {
  margin: 22px 0;
}
.tickets-mail {
  border-top: 1px solid var(--color-base-300);
  padding-top: 16px;
  font-size: 0.75rem;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}
.tickets-review .textarea {
  min-height: 140px;
  resize: vertical;
}
.tickets-compose .textarea {
  resize: vertical;
  min-height: 180px;
}
.tickets-workspace button:not(.lg-button):focus-visible {
  outline: 2px solid var(--color-primary);
  outline-offset: 4px;
}
@media (max-width: 1050px) {
  .tickets-filters {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }
  .tickets-search {
    grid-column: 1/-1;
  }
  .tickets-filters > .btn,
  .tickets-filters > .tickets-apply {
    grid-column: 1/-1;
    justify-content: center;
  }
  .tickets-detail-grid {
    grid-template-columns: minmax(0, 1fr) 280px;
  }
}
@media (max-width: 760px) {
  .tickets-detail-grid {
    grid-template-columns: minmax(0, 1fr);
  }
  .tickets-panel {
    padding: 20px;
    border-radius: 18px;
  }
  .tickets-heading h1 {
    font-size: 1.5625rem;
  }
  .tickets-heading > .btn {
    width: 100%;
  }
  .tickets-tabs button:not(.lg-button) {
    flex: 1;
    justify-content: center;
    padding-inline: 10px;
  }
  .tickets-filters {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
  .tickets-filters > .btn,
  .tickets-filters > .tickets-apply {
    grid-column: auto;
  }
  .tickets-search :deep(input) {
    font-size: 1rem;
  }
  .tickets-item-footer {
    gap: 10px;
  }
  .tickets-item-footer time {
    margin-left: auto;
  }
  .tickets-item-footer > svg {
    display: none;
  }
  .tickets-form-footer {
    align-items: stretch;
    flex-direction: column;
    gap: 14px;
  }
  .tickets-form-footer > .btn {
    width: 100%;
  }
  .tickets-form-row {
    gap: 12px;
  }
  .tickets-compose .input,
  .tickets-compose .select,
  .tickets-compose .textarea,
  .tickets-filters .input,
  .tickets-filters .select,
  .tickets-review .select,
  .tickets-review .textarea {
    font-size: 1rem;
  }
  .tickets-detail h2 {
    font-size: 1.25rem;
  }
  .tickets-body {
    font-size: 0.875rem;
  }
  .tickets-detail .tickets-item-meta {
    gap: 8px;
  }
}
@media (max-width: 360px) {
  .tickets-filters {
    grid-template-columns: minmax(0, 1fr);
  }
}
@media (prefers-reduced-motion: reduce) {
  .tickets-list-item {
    transition: none;
  }
  .tickets-list-item:hover {
    transform: none;
  }
}
</style>
