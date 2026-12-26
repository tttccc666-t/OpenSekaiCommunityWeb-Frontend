import { tr } from '../../i18n';
import { computed, onScopeDispose, ref, shallowRef } from 'vue';
import type { EmailChallenge, EmailPurpose } from './contract';

export function mailboxProblem(value: string, purpose: EmailPurpose): string {
  const email = value.trim().toLowerCase();
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
    return tr('请填写有效的邮箱地址。');
  const domain = email.split('@')[1]!;
  if (domain === 'noreply.github.com' || domain.endsWith('.noreply.github.com'))
    return tr('GitHub 隐私邮箱无法接收验证码，请使用账号已绑定的可收件邮箱。');
  if (purpose === 'register' && ['gmail.com', 'googlemail.com'].includes(domain))
    return tr('注册暂不支持 Gmail，请使用其他可收件邮箱；QQ 邮箱通常收件更快。');
  return '';
}
/** ACK-only cooldowns are per mailbox + purpose. Changing targets discards the
 * proof, not a server-confirmed cooldown. Nothing is written to storage. */
export function useEmailProof() {
  const proof = shallowRef<EmailChallenge | null>(null);
  const target = ref('');
  const now = ref(Date.now());
  const cooldowns = new Map<string, number>();
  const updated = ref(0);
  const timer = setInterval(() => {
    now.value = Date.now();
  }, 1000);
  const key = (email: string, purpose: EmailPurpose) => `${purpose}:${email.trim().toLowerCase()}`;
  const remaining = computed(() => {
    void updated.value;
    return Math.max(0, Math.ceil(((cooldowns.get(target.value) ?? 0) - now.value) / 1000));
  });
  const valid = computed(() => proof.value !== null && proof.value.expiresAt * 1000 > now.value);
  function bind(email: string, purpose: EmailPurpose) {
    target.value = key(email, purpose);
    proof.value = null;
    now.value = Date.now();
  }
  function accept(ack: EmailChallenge) {
    if (key(ack.email, ack.purpose) !== target.value) return false;
    proof.value = ack;
    now.value = Date.now();
    cooldowns.set(target.value, now.value + ack.retryAfter * 1000);
    updated.value++;
    return true;
  }
  function clear() {
    proof.value = null;
  }
  onScopeDispose(() => {
    clearInterval(timer);
    proof.value = null;
    cooldowns.clear();
  });
  return { proof, remaining, valid, bind, accept, clear };
}
