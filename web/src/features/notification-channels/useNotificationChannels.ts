import { tr } from '../../i18n';
import { readonly, shallowRef, watch } from 'vue';
import { postJson, readJson } from '../../lib/http';
import { useSocialOwner } from '../social/useSocial';
import {
  parseChannelAck,
  parseChannelChallenge,
  parseChannelState,
  type ChannelState,
  type ChannelAction,
  type NotificationType,
} from './contract';

export function useNotificationChannels() {
  const owner = useSocialOwner(),
    state = shallowRef<ChannelState | null>(null),
    feedPath = shallowRef('');
  watch(
    owner.identityKey,
    () => {
      owner.reset();
      state.value = null;
      feedPath.value = '';
    },
    { flush: 'sync' },
  );
  async function load() {
    if (!owner.userId()) return null;
    feedPath.value = '';
    const next = await owner.run(false, async (signal, user) =>
      parseChannelState(await readJson('/web-api/notification-channels.php', signal), user!),
    );
    if (next) state.value = next;
    return next;
  }
  async function sendCode(token: string) {
    const session = owner.account.session.value,
      current = state.value;
    if (
      !session?.user ||
      !current ||
      current.viewerId !== session.user.id ||
      !current.emailAvailable ||
      !token ||
      owner.pending.value
    )
      return null;
    const next = await owner.run(true, async (signal) =>
      parseChannelChallenge(
        await postJson(
          '/web-api/notification-channels.php',
          { action: 'email-code', version: current.version, token, csrf: session.csrf },
          'notification-channels',
          signal,
        ),
        session.user!.id,
      ),
    );
    if (next) owner.notice.value = tr('验证码已发送至当前账号邮箱，10 分钟内有效。');
    return next;
  }
  async function save(
    action: ChannelAction,
    extra: { types?: NotificationType[]; challengeId?: string; code?: string } = {},
  ) {
    const session = owner.account.session.value,
      current = state.value;
    if (!session?.user || !current || current.viewerId !== session.user.id || owner.pending.value)
      return null;
    const requestId = Array.from(crypto.getRandomValues(new Uint8Array(16)), (byte) =>
      byte.toString(16).padStart(2, '0'),
    ).join('');
    const ack = await owner.run(true, async (signal) =>
      parseChannelAck(
        await postJson(
          '/web-api/notification-channels.php',
          { action, ...extra, version: current.version, requestId, csrf: session.csrf },
          'notification-channels',
          signal,
        ),
        session.user!.id,
        action,
      ),
    );
    if (ack) {
      state.value = ack.state;
      if (action === 'rss-create' || action === 'rss-disable') feedPath.value = ack.feedPath ?? '';
      owner.notice.value =
        action === 'rss-create'
          ? ack.replayed
            ? tr('此请求已处理，私密链接不再次回显。若未保存，请重新生成。')
            : tr('已生成私密 RSS。链接仅在本页本次显示，请妥善保存，切勿分享。')
          : action === 'rss-disable'
            ? tr('私密 RSS 已关闭，旧链接立即失效。')
            : action === 'email-disable'
              ? tr('邮件提醒已关闭，尚未发送的任务已撤销。')
              : tr('邮件提醒设置已保存，仅适用于此后产生的新消息。');
    }
    return ack;
  }
  return {
    account: owner.account,
    state: readonly(state),
    feedPath: readonly(feedPath),
    busy: readonly(owner.busy),
    pending: readonly(owner.pending),
    error: readonly(owner.error),
    notice: readonly(owner.notice),
    identityKey: owner.identityKey,
    load,
    save,
    sendCode,
  };
}
