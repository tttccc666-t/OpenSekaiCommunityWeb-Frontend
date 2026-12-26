<script setup lang="ts">
import { locale, tr } from '../../../../i18n';

// SPDX-License-Identifier: AGPL-3.0-only
import { computed, nextTick, onMounted, ref, watch } from 'vue';
import { useRouter } from 'vue-router';
import { useAccount } from '../../../account/useAccount';
import Icon from '../EditorIcon.vue';
import PeerAvatar from './PeerAvatar.vue';
import StudioPanel from './StudioPanel.vue';
import { scratchCode, invitationUrl, type Invitation } from './invitation';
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
  sessionId,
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
    const tick = own ? props.tick : props.live.tickFor(peer.id);
    const measure =
      tick === undefined
        ? ''
        : tr('第') + ' ' + (props.bars.atTick(tick).measure + 1) + ' ' + tr('小节');
    const meta = [own ? tr('我') : peer.host ? tr('房主') : peer.agent?.model, device, measure]
      .filter(Boolean)
      .join(' · ');
    return { ...peer, label: device ? peer.name + ' ' + device : peer.name, meta };
  }),
);
const entry = ref(''),
  text = ref(''),
  copied = ref<'code' | 'link'>(),
  participate = ref(true);
const link = computed(() =>
  invitationUrl(tools, props.source ? sessionId.value : code.value, props.source),
);
const entryCode = computed(() => scratchCode(entry.value, tools));
watch(
  () => props.invitation,
  (invite) => {
    if (invite?.kind === 'scratch') entry.value = invite.value;
  },
  { immediate: true },
);
const box = ref<HTMLElement>(),
  log = ref<HTMLElement>(),
  invite = ref<HTMLInputElement>(),
  linkField = ref<HTMLInputElement>();
const format = computed(
  () => new Intl.DateTimeFormat(locale.value, { hour: '2-digit', minute: '2-digit' }),
);
function scroll() {
  if (log.value) log.value.scrollTop = log.value.scrollHeight;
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
function join() {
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
async function copy(which: 'code' | 'link') {
  const isLink = which === 'link';
  try {
    await navigator.clipboard.writeText(isLink ? link.value : code.value);
    copied.value = which;
  } catch {
    (isLink ? linkField : invite).value?.select();
    notice.value = isLink ? tr('邀请链接已选中，请手动复制。') : tr('房间码已选中，请手动复制。');
  }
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
watch(link, () => {
  copied.value = undefined;
});
</script>

<template>
  <div class="live-shade" @click.self="open = false" @keydown.esc.stop.prevent="open = false">
    <section
      ref="box"
      tabindex="-1"
      class="live-sheet"
      role="dialog"
      aria-modal="true"
      :aria-label="tr('协作房间')"
    >
      <div class="live-head">
        <Icon name="collaborate" />
        <strong>{{ tr('实时协作') }}</strong>
        <small v-if="source">#{{ source }}</small>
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
                : tr('复制邀请链接或房间码给信任的谱师。收到链接的登录用户均可加入和修改。')
            }}
          </p>
          <button class="primary" @click="start(true)">
            <Icon name="plus" />{{ tr('创建房间') }}
          </button>
        </div>
        <strong v-if="invitation">{{ tr('收到协作邀请') }}</strong>
        <label class="credit" v-if="!source">
          <input type="checkbox" v-model="participate" />
          <span
            >{{ tr('加入联合投稿')
            }}<small>{{
              tr('发布时自动收到邀请，接受后才会署名并获得编辑、重传权限。')
            }}</small></span
          >
        </label>
        <form class="row" @submit.prevent="join">
          <input
            v-if="!source"
            v-model="entry"
            :placeholder="tr('粘贴房间码或链接')"
            :aria-label="tr('房间码')"
            maxlength="512"
            autocapitalize="off"
            spellcheck="false"
            autocomplete="off"
          />
          <button type="submit" class="primary" :disabled="!source && !entryCode">
            {{ tr('加入房间') }}
          </button>
        </form>
        <small v-if="!source && entry.trim() && !entryCode" role="alert">{{
          tr('请填写 36 位房间码，或直接打开完整的站内协作链接。')
        }}</small>
        <small>{{
          tr(
            '同步谱面、聊天、光标和时间轴视角，不会自动发布。音频和封面由各自加载，房间闲置 7 天后清理。',
          )
        }}</small>
      </template>
      <template v-else>
        <div class="row" v-if="link">
          <input
            ref="linkField"
            :aria-label="tr('邀请链接')"
            readonly
            :value="link"
            @focus="linkField?.select()"
          />
          <button class="primary" @click="copy('link')">
            <Icon :name="copied === 'link' ? 'check' : 'copy'" />{{
              copied === 'link' ? tr('已复制') : tr('复制邀请链接')
            }}
          </button>
        </div>
        <small v-if="source">{{
          tr('仅作者与已接受邀请的共创谱师可用，房间结束后链接失效。')
        }}</small>
        <div class="row" v-if="code">
          <input
            ref="invite"
            :aria-label="tr('当前房间码')"
            readonly
            :value="code"
            @focus="invite?.select()"
          />
          <button @click="copy('code')">
            <Icon :name="copied === 'code' ? 'check' : 'copy'" />{{
              copied === 'code' ? tr('已复制') : tr('复制房间码')
            }}
          </button>
        </div>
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
        <small v-if="code && host"
          >{{ tr('仅分享给信任的人。已选共创：') }}{{ live.coauthors.value.length }}
          {{ tr('人，发布时可调整。') }}</small
        >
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
              <template v-if="m.id !== self">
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
          <button @click="exit">{{ self ? tr('退出房间') : tr('取消连接') }}</button>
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
  width: min(352px, 100%);
  max-height: 100%;
  display: flex;
  flex-direction: column;
  gap: 14px;
  padding: 16px;
  border: 1px solid #ccd7ff30;
  border-radius: 18px;
  outline: none;
  overflow: auto;
  overscroll-behavior: contain;
  background: linear-gradient(138deg, #252d3a, #191c24 52%);
  box-shadow: 0 15px 50px #03071e80;
  color: #f0f6ff;
  text-align: left;
  font: 14px/1.5 system-ui;
}
.sekai-mode .live-sheet {
  background: linear-gradient(140deg, #25264e, #131534);
  --focus: #68ffe1;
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
  font-size: 16px;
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
  color: #b9c3d5;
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
  background: #8fa6ee12;
  padding: 10px;
  border-radius: 12px;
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
.live-sheet .create {
  display: grid;
  gap: 9px;
}
.live-sheet button,
.live-sheet .row input {
  padding: 7px 11px;
  min-height: 38px;
  border: 1px solid #cbd5ff24;
  border-radius: 10px;
  color: inherit;
  background: #a7bae615;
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
  background: #05071559;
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
