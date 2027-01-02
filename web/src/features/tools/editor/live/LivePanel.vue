<script setup lang="ts">
import { locale, tr } from '../../../../i18n';

// SPDX-License-Identifier: AGPL-3.0-only
import { computed, nextTick, onMounted, ref, watch } from 'vue';
import { useRouter } from 'vue-router';
import { useAccount } from '../../../account/useAccount';
import Icon from '../EditorIcon.vue';
import PeerAvatar from './PeerAvatar.vue';
import StudioPanel from './StudioPanel.vue';
import RoomInvites from './RoomInvites.vue';
import { scratchCode, watchKey, type Invitation } from './invitation';
import { peerColor } from './coordinates';
import type { Collaboration } from './useCollaboration';

const props = defineProps<{
  live: Collaboration;
  bars: { atTick: (tick: number) => { measure: number } };
  tick: number;
  source?: number;
  dirty: boolean;
  invitation?: Invitation;
}>();
const emit = defineEmits<{ seek: [number] }>();
const account = useAccount();
const router = useRouter();
const login = router.resolve('/login').href;
const tools = router.resolve('/tools').href;
const {
  active,
  online,
  status,
  uid,
  notice,
  open,
  host,
  code,
  viewing,
  enrolled,
  setCredit,
  pending,
  members,
  following,
  canFollow,
  messages,
  revision,
  self,
  presence: { cursors },
  start,
  leave,
  end,
  chat,
} = props.live;
// A phone and a desktop may share a profile. Number only repeated
// connections in this room; never send device identifiers.
const peers = computed(() =>
  members.value.map((peer) => {
    const devices = members.value.filter((p) => p.uid === peer.uid);
    const device = devices.length > 1 ? tr('设备') + ' ' + (devices.indexOf(peer) + 1) : '';
    const own = peer.id === self.value;
    const tick = peer.viewer ? undefined : own ? props.tick : props.live.tickFor(peer.id);
    const measure =
      tick === undefined ? '' : tr('小节') + ' ' + (props.bars.atTick(tick).measure + 1);
    const meta = [
      own ? tr('我') : '',
      peer.viewer ? tr('观众') : peer.host ? tr('房主') : peer.agent?.model,
      device,
      measure,
    ]
      .filter(Boolean)
      .join(' · ');
    return { ...peer, label: device ? peer.name + ' ' + device : peer.name, meta };
  }),
);
const entry = ref(''),
  text = ref(''),
  participate = ref(true);
const entryCode = computed(() => scratchCode(entry.value, tools));
watch(
  () => props.invitation,
  (invite) => {
    if (invite && invite.kind !== 'chart') entry.value = invite.value;
  },
  { immediate: true },
);
const box = ref<HTMLElement>(),
  log = ref<HTMLElement>();
const format = computed(
  () => new Intl.DateTimeFormat(locale.value, { hour: '2-digit', minute: '2-digit' }),
);
function scroll() {
  if (log.value) log.value.scrollTop = log.value.scrollHeight;
}
// The room dialog can replace its whole body on join, reconnect and exit.
// Resolve the current tab stops at the boundary rather than caching them.
function cycleFocus(event: KeyboardEvent) {
  const panel = box.value;
  if (!panel || event.altKey || event.ctrlKey || event.metaKey) return;
  const stops = Array.from(
    panel.querySelectorAll<HTMLElement>('button, input, textarea, a[href], summary, [tabindex]'),
  ).filter((el) => el.tabIndex >= 0 && !el.matches(':disabled') && el.getClientRects().length);
  const first = stops[0];
  const last = stops.at(-1);
  const current = document.activeElement;
  if (current === panel || current === (event.shiftKey ? first : last)) {
    event.preventDefault();
    ((event.shiftKey ? last : first) ?? panel).focus();
  }
}
onMounted(() => {
  box.value?.focus({ preventScroll: true });
  scroll();
});
watch(messages, async (list) => {
  const el = log.value;
  if (
    !el ||
    el.scrollHeight - el.scrollTop - el.clientHeight < 65 ||
    list.at(-1)?.uid === uid.value
  ) {
    await nextTick();
    scroll();
  }
});
function send() {
  if (chat(text.value)) text.value = '';
}
const watchEntry = computed(() => watchKey.test(entryCode.value));
function join() {
  if (!props.source && !entryCode.value) return;
  if (watchEntry.value) return start(false, entryCode.value, false);
  if (props.dirty && !window.confirm(tr('加入将载入房间内的谱面。请先保存自己的工程，确认继续？')))
    return;
  start(
    false,
    entryCode.value,
    participate.value,
    props.invitation?.kind === 'chart' ? props.invitation.value : '',
  );
}
function exit() {
  if (!pending.value || window.confirm(tr('你还有未同步的修改。退出后仅保留在本地，确定退出？')))
    leave();
}
function finish() {
  if (
    window.confirm(
      tr(
        '结束后所有人都将离开，服务器上的协作草稿和聊天记录也会删除。已发布作品和各自画布上的谱面不变。确定结束？',
      ),
    )
  )
    end();
}
function locate(id: string) {
  const point = cursors.value.find((p) => p.id === id)?.point;
  if (!point) return;
  emit('seek', point.tick);
  open.value = false;
}
function observe(id: string) {
  props.live.follow(following.value?.id === id ? '' : id);
  open.value = false;
}
</script>

<template>
  <div class="live-shade" @click.self="open = false" @keydown.esc.stop.prevent="open = false">
    <section
      ref="box"
      tabindex="-1"
      @keydown.tab="cycleFocus"
      class="live-sheet"
      role="dialog"
      aria-modal="true"
      :aria-label="tr('协作房间')"
    >
      <div class="live-head">
        <Icon name="collaborate" />
        <strong>{{ tr('实时协作') }}</strong>
        <small v-if="source && !viewing">#{{ source }}</small>
        <span v-if="active" role="status" :class="{ sync: online && !pending }">{{
          online
            ? pending
              ? tr('同步中')
              : tr('已同步 ·') + ' ' + revision
            : status === 'connecting'
              ? tr('正在连接')
              : tr('正在重连')
        }}</span>
        <button :aria-label="tr('收起协作')" @click="open = false"><Icon name="close" /></button>
      </div>
      <p v-if="notice" role="alert">{{ notice }}</p>
      <template v-if="!uid">
        <p>{{ tr('登录后可以一起编辑谱面，查看队友的光标和消息。') }}</p>
        <div class="row">
          <a :href="login" target="_blank" rel="noopener">{{ tr('登录社区') }}</a>
          <button :disabled="account.pending.value" @click="account.refresh()">
            {{ tr('我已登录') }}
          </button>
        </div>
      </template>
      <template v-else-if="!active">
        <div v-if="!invitation" class="create">
          <strong>{{ source ? tr('和共创谱师一起编辑') : tr('用当前谱面开始协作') }}</strong>
          <p>
            {{
              source
                ? tr('作者创建房间后，已接受共创邀请的谱师可打开同一版本的作品并加入。')
                : tr('创建后，可分别邀请编辑者和观众。')
            }}
          </p>
          <button class="primary" @click="start(true)">
            <Icon name="plus" />{{ tr('创建房间') }}
          </button>
        </div>
        <form class="join-room" :class="{ divided: !invitation }" @submit.prevent="join">
          <strong>{{
            invitation ? (watchEntry ? tr('收到观看邀请') : tr('收到协作邀请')) : tr('加入已有房间')
          }}</strong>
          <div class="row">
            <input
              v-if="!source"
              v-model="entry"
              :placeholder="tr('粘贴编辑码、观看码或链接')"
              :aria-label="tr('房间码')"
              maxlength="512"
              autocapitalize="off"
              spellcheck="false"
              autocomplete="off"
              enterkeyhint="go"
            />
            <button
              type="submit"
              :class="{ primary: entryCode || source }"
              :disabled="!source && !entryCode"
            >
              {{ watchEntry ? tr('加入观看') : tr('加入房间') }}
            </button>
          </div>
          <small v-if="!source && entry.trim() && !entryCode" role="alert">{{
            tr('请检查邀请码或粘贴完整的站内协作链接。')
          }}</small>
          <p v-if="watchEntry" class="watch-note">
            <Icon name="observe" />{{ tr('可跟随和聊天，不显示你的光标。退出后返回原工程。') }}
          </p>
          <label class="credit" v-else-if="!source && entryCode">
            <input type="checkbox" v-model="participate" />
            <span
              >{{ tr('加入联合投稿')
              }}<small>{{
                tr('发布时自动收到邀请，接受后才会署名并获得编辑、重传权限。')
              }}</small></span
            >
          </label>
        </form>
        <small class="policy">{{ tr('音频与封面需自行加载。房间闲置 7 天后清理。') }}</small>
      </template>
      <template v-else>
        <RoomInvites v-if="online && !viewing" :live :tools :source />
        <label v-if="code && enrolled !== undefined && !host" class="credit">
          <input
            type="checkbox"
            :checked="enrolled"
            :disabled="!online"
            @change="setCredit(($event.target as HTMLInputElement).checked)"
          />
          <span
            >{{ tr('加入联合投稿')
            }}<small>{{ tr('发布时邀请，接受后署名。退出房间会保留选择。') }}</small></span
          >
        </label>
        <StudioPanel v-if="host && online && live.studio.enabled.value" :live />
        <section v-if="members.length" class="views" :aria-label="tr('成员视角')">
          <header>
            <strong>{{ tr('成员视角') }}</strong
            ><small>{{ members.length }} {{ tr('在线') }}</small>
          </header>
          <div class="peers">
            <div
              v-for="m in peers"
              :key="m.id"
              class="peer"
              :class="{ observing: following?.id === m.id }"
            >
              <PeerAvatar :peer="m" :src="live.portrait(m)" />
              <span class="peer-caption">
                <bdi class="peer-name" :style="{ color: peerColor(m.id) }" :title="m.label">{{
                  m.name
                }}</bdi>
                <small v-if="m.meta" :title="m.meta">{{ m.meta }}</small>
              </span>
              <template v-if="!m.viewer && m.id !== self">
                <button
                  :disabled="!cursors.some((c) => c.id === m.id)"
                  :aria-label="tr('定位到') + ' ' + m.label + ' ' + tr('的光标')"
                  :title="tr('定位光标')"
                  @click="locate(m.id)"
                >
                  <Icon name="locate" />
                </button>
                <button
                  class="observe"
                  :aria-pressed="following?.id === m.id"
                  :disabled="!canFollow(m.id)"
                  :aria-label="
                    (following?.id === m.id ? tr('退出跟随') + ' ' : tr('跟随') + ' ') + m.label
                  "
                  :title="canFollow(m.id) ? m.label + ' ' + tr('的视角') : tr('对方尚未共享视角')"
                  @click="observe(m.id)"
                >
                  <Icon name="observe" />{{
                    following?.id === m.id ? tr('退出') : canFollow(m.id) ? tr('跟随') : tr('等待')
                  }}
                </button>
              </template>
            </div>
          </div>
        </section>
        <div v-if="self" ref="log" class="chat" role="log" :aria-label="tr('协作聊天')">
          <p v-if="!messages.length">{{ tr('还没有消息，和队友说点什么吧。') }}</p>
          <div v-for="m in messages" :key="m.id" :class="{ mine: m.uid === uid }">
            <small>{{ m.name }} · {{ format.format(m.at) }}</small
            ><span>{{ m.text }}</span>
          </div>
        </div>
        <form v-if="self" class="row" @submit.prevent="send">
          <input
            v-model="text"
            maxlength="500"
            :aria-label="tr('协作消息')"
            :placeholder="tr('发消息给房间成员')"
            autocomplete="off"
            enterkeyhint="send"
          />
          <button
            class="primary"
            type="submit"
            :disabled="!online || !text.trim()"
            :aria-label="tr('发送消息')"
          >
            <Icon name="sendChat" />
          </button>
        </form>
        <div class="end row">
          <button @click="exit">
            {{ self ? (viewing ? tr('退出观看') : tr('退出房间')) : tr('取消连接') }}
          </button>
          <button v-if="host" :disabled="!online || pending" @click="finish">
            {{ tr('结束协作') }}
          </button>
        </div>
      </template>
    </section>
  </div>
</template>

<style scoped>
.live-shade {
  position: absolute;
  inset: 0;
  z-index: 20;
  display: flex;
  justify-content: flex-end;
  align-items: flex-start;
  background: #0708174d;
  padding: max(42px, env(safe-area-inset-top)) max(12px, env(safe-area-inset-right))
    max(12px, env(safe-area-inset-bottom)) max(12px, env(safe-area-inset-left));
}
.live-sheet {
  --well: #14171c;
  --cell: #2b303a;
  --stroke: #ffffff23;
  --muted: #b0b9c7;
  --ink: #f3f6fa;
  --focus: #69dfcd;
  width: min(384px, 100%);
  max-height: 100%;
  display: flex;
  flex-direction: column;
  gap: 14px;
  padding: 16px 20px 18px;
  border: 1px solid var(--stroke);
  border-radius: 14px;
  outline: none;
  overflow: auto;
  overscroll-behavior: contain;
  background: #20232b;
  box-shadow:
    0 18px 50px #0006,
    0 3px 9px #0002;
  color: var(--ink);
  text-align: left;
  font: 14px/1.5 system-ui;
}
.sekai-mode .live-sheet {
  background: #1d213d;
  --well: #131630;
  --cell: #323957;
  --muted: #c2c9de;
}
.live-head {
  margin: -2px 0 0;
  flex: none;
}
.live-sheet .live-head button {
  padding: 5px;
  min-width: 34px;
  min-height: 34px;
  color: var(--muted);
  flex: none;
}
.live-sheet .live-head svg {
  width: 19px;
  height: 19px;
}
.live-sheet :is(.join-room, .create) {
  display: grid;
  flex: none;
  gap: 9px;
}
.live-sheet .create p {
  margin: -6px 0 3px;
}
.live-sheet .divided {
  border-top: 1px solid var(--stroke);
  padding-top: 16px;
  margin-top: 4px;
}
.live-sheet .policy {
  font-size: 12px;
  line-height: 1.6;
}
.live-sheet .watch-note {
  display: flex;
  align-items: flex-start;
  gap: 7px;
  color: var(--focus);
}
.watch-note svg {
  width: 16px;
  height: 16px;
  flex: none;
  margin-top: 2px;
}
.live-sheet :is(button, input, a):focus-visible {
  outline: 2px solid var(--focus);
  outline-offset: 2px;
}
.live-head,
.row,
.views header,
.peer,
.live-sheet .peers button {
  display: flex;
  align-items: center;
  gap: 8px;
}
.live-head > svg,
.live-head .sync,
.live-sheet a {
  color: var(--focus);
}
.live-head strong {
  font-size: 17px;
  min-width: 0;
  line-height: 1.35;
  overflow-wrap: anywhere;
}
.live-head svg {
  flex: none;
}
.live-head span {
  font-size: 11px;
  color: #ffd493;
}
.live-head button {
  margin-left: auto;
}
.live-sheet strong {
  font-weight: 680;
}
.live-sheet p,
.live-sheet small {
  color: var(--muted);
  font-size: 13px;
  margin: 0;
  overflow-wrap: anywhere;
}
.live-sheet small {
  font-size: 12px;
}
.live-sheet [role='alert'] {
  color: #ffcc9d;
}
.live-sheet .row {
  flex: none;
}
.live-sheet .credit {
  display: flex;
  gap: 10px;
  align-items: flex-start;
  padding: 4px 0;
  cursor: pointer;
}
.live-sheet .credit input {
  flex: none;
  width: 18px;
  height: 18px;
  margin-top: 2px;
  accent-color: var(--focus);
}
.live-sheet .credit small {
  display: block;
  margin-top: 2px;
}
.live-sheet button,
.live-sheet .row input {
  padding: 7px 11px;
  min-height: 40px;
  border: 1px solid var(--stroke);
  border-radius: 8px;
  color: inherit;
  background: var(--cell);
  font-size: 14px;
}
.live-sheet button:disabled {
  opacity: 0.52;
}
.live-sheet button:hover:not(:disabled) {
  background: #7994e645;
}
.live-sheet .row input {
  flex: 1;
  min-width: 0;
  width: 0;
  background: var(--well);
}
.live-sheet .row input::placeholder {
  color: #98a4b6;
}
.live-sheet .row input:focus {
  border-color: var(--focus);
}
.live-sheet .row button {
  flex: none;
}
.live-sheet button {
  overflow-wrap: anywhere;
  white-space: normal;
  line-height: 1.35;
}
.live-sheet .row button:not(:only-child) {
  max-width: 55%;
}
.live-sheet .end.row button {
  flex: 0 1 auto;
}
.live-sheet .join-room {
  grid-template-columns: minmax(0, 1fr);
}
.live-sheet .create button {
  gap: 6px;
}
.live-sheet .create button svg {
  width: 17px;
  height: 17px;
}
.live-sheet form.row,
.live-sheet .end {
  flex: none;
}
.live-sheet .chat {
  border-block: 1px solid var(--stroke);
}
.live-sheet button.primary {
  font-weight: 700;
  background: var(--focus);
  color: #112733;
}
.live-sheet button.primary:hover:not(:disabled) {
  background: #99fae9;
}
.live-sheet .create button,
.live-sheet .row button:only-child {
  width: 100%;
}
.live-sheet .views {
  flex: none;
}
.views header {
  justify-content: space-between;
  margin-bottom: 6px;
}
.live-sheet .peers {
  max-height: clamp(96px, 18dvh, 176px);
  overflow: auto;
  overscroll-behavior: contain;
}
.peer {
  gap: 6px;
  border-radius: 10px;
  padding: 4px;
  min-height: 40px;
}
.peer.observing {
  background: #69f4da18;
}
.peer-caption {
  display: grid;
  min-width: 0;
}
.peer-name {
  font-weight: 600;
}
.peer-caption :is(.peer-name, small) {
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.live-sheet .peers button {
  flex: none;
  font-size: 12px;
  gap: 5px;
  min-height: 32px;
  padding: 4px 7px;
  border-radius: 8px;
  background: #0c1027a1;
}
.live-sheet .peers button:first-of-type {
  margin-left: auto;
}
.live-sheet .peers .observe {
  color: var(--focus);
  max-width: 43%;
}
.live-sheet .peers .observe[aria-pressed='true'] {
  background: var(--focus);
  color: #122934;
}
.live-sheet .peers button svg {
  width: 16px;
  height: 16px;
}
@media (pointer: coarse) {
  .live-sheet .peers button {
    min-height: 40px;
    min-width: 40px;
  }
}
.live-sheet .chat {
  display: flex;
  flex-direction: column;
  gap: 12px;
  min-height: 88px;
  height: min(32dvh, 290px);
  overflow-y: auto;
  overscroll-behavior: contain;
  padding: 10px 3px;
}
.chat > p {
  margin: auto;
  text-align: center;
}
.chat > div {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 4px;
  overflow-wrap: anywhere;
}
.chat small {
  color: #b0b5cd;
  font-size: 11px;
}
.chat span {
  white-space: pre-wrap;
  background: #959fc224;
  border-radius: 2px 12px 12px;
  padding: 7px 11px;
  max-width: 92%;
}
.chat > .mine {
  align-items: flex-end;
}
.chat > .mine span {
  background: #27645e;
  border-radius: 12px 2px 12px 12px;
}
.live-sheet .end {
  justify-content: space-between;
  border-top: 1px solid #ffffff18;
  padding-top: 6px;
}
.live-sheet .end button,
.live-sheet .live-head button {
  border: none;
  background: transparent;
}
.end button:nth-child(2) {
  color: #ffb6bf;
}
@media (max-width: 600px) {
  .live-shade {
    align-items: flex-end;
  }
  .live-sheet {
    width: 100%;
    padding-inline: 16px;
  }
  .live-sheet .row input {
    font-size: 16px;
  }
  .live-sheet button {
    min-height: 42px;
  }
}
@media (max-height: 570px) {
  .live-shade {
    padding-block: max(8px, env(safe-area-inset-top)) max(8px, env(safe-area-inset-bottom));
  }
  .live-sheet {
    gap: 6px;
    padding: 10px;
  }
  .live-sheet .chat {
    height: 120px;
  }
}
@media (max-width: 728px) {
  .live-shade {
    padding-top: calc(42px + env(safe-area-inset-top));
  }
}
</style>
