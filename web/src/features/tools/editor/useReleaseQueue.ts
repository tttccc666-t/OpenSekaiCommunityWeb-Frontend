// SPDX-License-Identifier: AGPL-3.0-only
import { computed, ref, shallowRef, watch } from 'vue';
import { readJson, postJson } from '../../../lib/http';
import { recordUsage } from '../../../lib/toolUsage';
import { useAccount } from '../../account/useAccount';
import { readReplacement, type Target } from '../../publishing/replacement';
import { useUploads } from '../../publishing/useUploads';
import type { Release } from './community';

export function useReleaseQueue() {
  const account = useAccount();
  const user = computed(() => account.session.value?.user);
  const replace = ref(false),
    targetId = ref(0);
  const target = shallowRef<Target | null>(null),
    observed = shallowRef<Target | null>(null),
    commitMessage = ref(''),
    stale = ref(false),
    token = ref('');
  const sessionKey = computed(() =>
    JSON.stringify([user.value?.id, account.session.value?.csrf, replace.value, targetId.value]),
  );

  const upload = useUploads({
    async read(url, signal) {
      if (!replace.value) return readJson(url, signal);
      const marker = sessionKey.value;
      const result = await readReplacement(targetId.value, user.value?.id, signal);
      if (signal?.aborted || marker !== sessionKey.value)
        throw new DOMException('Aborted', 'AbortError');
      // Never silently advance the version the author selected, even during background polling.
      observed.value = result.target;
      if (!target.value) target.value = result.target;
      else if (target.value.version !== result.target.version) stale.value = true;
      return result.snapshot;
    },
    post: (url, body, action, signal) =>
      replace.value
        ? postJson('/web-api/chart-replacements.php', body, 'chart-replacements', signal)
        : postJson(url, body, action, signal),
  });
  function reset() {
    upload.setOwner(null);
    commitMessage.value = '';
    token.value = '';
    target.value = null;
    observed.value = null;
    stale.value = false;
    if (user.value && (!replace.value || targetId.value)) {
      upload.setOwner(user.value.id);
      void upload.refresh();
    }
  }
  watch(sessionKey, reset, { immediate: true, flush: 'sync' });

  const job = upload.selectedJob;
  // The queue polls and can return a new copy of the same receipt. Only the
  // job selected by this dialog counts, once, on server-confirmed success.
  const counted = new Set<string>();
  watch(job, (receipt) => {
    if (!receipt?.chartId || receipt.status !== 'done' || counted.has(receipt.id)) return;
    if (replace.value && receipt.chartId !== targetId.value) return;
    counted.add(receipt.id);
    void recordUsage(replace.value ? 'editor-replace' : 'editor-publish');
  });
  // A server-confirmed receipt for this exact selection is the only way to
  // keep editing a just-published version without importing the ZIP again.
  const committed = computed(() => {
    const current = observed.value,
      original = target.value,
      receipt = job.value;
    if (
      !original ||
      !current ||
      receipt?.status !== 'done' ||
      receipt.chartId !== original.id ||
      receipt.committedRevision !== original.revision + 1 ||
      current.revision !== receipt.committedRevision ||
      current.id !== original.id ||
      current.permission !== original.permission ||
      current.status !== original.status
    )
      return null;
    return current;
  });
  const quotaBlocked = computed(
    () => !replace.value && upload.snapshot.value?.quota.remaining === 0,
  );
  const resuming = computed(() => upload.initUncertain.value || job.value?.status === 'uploading');
  const ready = computed(
    () =>
      !!user.value &&
      !!upload.snapshot.value &&
      !upload.busy.value &&
      !upload.pending.value &&
      !!upload.file.value &&
      (resuming.value ||
        (!job.value &&
          !quotaBlocked.value &&
          !!token.value &&
          (!replace.value || (!!target.value && !stale.value)))),
  );
  async function submit(
    fields: Release,
    previewStartSec: number | null,
    coauthorIds: number[] = [],
    attribution?: { aiReceipt?: string; showAI: boolean },
    activity?: { eventId: number; eventVersion: string },
  ) {
    if (!ready.value) return;
    const replacement = replace.value ? target.value : null;
    const { originalTitle, translatedTitle, description, zone } = fields;
    const data = {
      originalTitle,
      translatedTitle,
      description: description ?? '',
      zone: replacement ? ('beginner' as const) : zone,
      previewStartSec,
      ...(!replacement && coauthorIds.length ? { coauthorIds } : {}),
      ...attribution,
      ...(!replacement ? activity : {}),
      ...(replacement
        ? {
            replaceChartId: replacement.id,
            replaceVersion: replacement.version,
            ...(commitMessage.value.trim() ? { commitMessage: commitMessage.value.trim() } : {}),
          }
        : {}),
    };
    await upload.submit(data, token.value);
    token.value = '';
  }
  return {
    account,
    user,
    sessionKey,
    replace,
    targetId,
    commitMessage,
    target,
    stale,
    token,
    reset,
    upload,
    job,
    committed,
    quotaBlocked,
    resuming,
    ready,
    submit,
  };
}
