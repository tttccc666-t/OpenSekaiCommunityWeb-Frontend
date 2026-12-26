import { tr } from '../../i18n';
import { computed, onScopeDispose, ref, shallowRef } from 'vue';
import { postJson, readJson, RequestError } from '../../lib/http';
import {
  CHUNK_BYTES,
  fileProblem,
  parseChunk,
  parseMutation,
  parseSnapshot,
  type UploadFields,
  type UploadJob,
  type UploadSnapshot,
} from './contract';
import { chunkHash, sendChunk } from './transport';

type Dependencies = {
  read?: (url: string, signal?: AbortSignal) => Promise<unknown>;
  post?: (
    url: string,
    body: Record<string, unknown>,
    action: string,
    signal?: AbortSignal,
  ) => Promise<unknown>;
  chunk?: typeof sendChunk;
  hash?: typeof chunkHash;
  pollMs?: number;
};
type Phase = 'idle' | 'preparing' | 'uploading' | 'finishing' | 'uncertain' | 'queued' | 'error';
type InitDraft = UploadFields & { name: string; size: number; requestId: string };
const active = (job: UploadJob) =>
  ['uploading', 'pending', 'processing', 'cancel_requested'].includes(job.status);
function message(reason: unknown) {
  return reason instanceof RequestError ||
    (reason instanceof Error && /格式异常/.test(reason.message))
    ? reason.message
    : tr('上传服务暂时不可用，请检查任务状态后重试。');
}
/** Explicit time budget, including mocks/transports that ignore AbortSignal. */
function bounded<T>(controller: AbortController, ms: number, work: () => Promise<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    let settled = false;
    const abort = () => done(() => reject(new DOMException('Upload aborted', 'AbortError')));
    const timer = setTimeout(() => {
      done(() =>
        reject(new RequestError(tr('请求超时，请重新检查任务后继续。'), 0, 'REQUEST_TIMEOUT')),
      );
      controller.abort();
    }, ms);
    function done(deliver: () => void) {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      controller.signal.removeEventListener('abort', abort);
      deliver();
    }
    controller.signal.addEventListener('abort', abort, { once: true });
    if (controller.signal.aborted) {
      abort();
      return;
    }
    try {
      void work().then(
        (value) => done(() => resolve(value)),
        (reason) => done(() => reject(reason)),
      );
    } catch (reason) {
      done(() => reject(reason));
    }
  });
}
export function useUploads(deps: Dependencies = {}) {
  const read = deps.read ?? readJson,
    post = deps.post ?? postJson,
    chunk = deps.chunk ?? sendChunk,
    hash = deps.hash ?? chunkHash;
  const snapshot = shallowRef<UploadSnapshot | null>(null);
  const file = shallowRef<File | null>(null);
  const selected = ref<string | null>(null);
  const pending = ref(false),
    busy = ref(false),
    error = ref(''),
    note = ref(''),
    needsLogin = ref(false);
  const phase = ref<Phase>('idle'),
    sentBytes = ref(0);
  const operation = ref<'transfer' | 'cancel' | 'retry' | 'dismiss' | null>(null);
  const cancelling = computed(() => operation.value === 'cancel');
  let owner: number | null = null,
    disposed = false,
    sequence = 0,
    readSequence = 0;
  let request: AbortController | undefined,
    readController: AbortController | undefined,
    poll: ReturnType<typeof setTimeout> | undefined;
  let draft: InitDraft | null = null;
  const selectedJob = computed(
    () => snapshot.value?.items.find((job) => job.id === selected.value) ?? null,
  );
  const initUncertain = computed(
    () => phase.value === 'uncertain' && draft !== null && !selectedJob.value,
  );
  const locked = computed(
    () => busy.value || draft !== null || selectedJob.value?.status === 'uploading',
  );
  const percentage = computed(() =>
    selectedJob.value
      ? Math.min(100, Math.floor((sentBytes.value / selectedJob.value.bytesTotal) * 100))
      : 0,
  );
  function stopRead() {
    readSequence++;
    readController?.abort();
    pending.value = false;
  }
  function stopOperation() {
    sequence++;
    request?.abort();
    busy.value = false;
    operation.value = null;
  }
  function setOwner(id: number | null) {
    if (disposed || owner === id) return;
    stopOperation();
    stopRead();
    clearTimeout(poll);
    owner = id;
    snapshot.value = null;
    file.value = null;
    selected.value = null;
    draft = null;
    phase.value = 'idle';
    error.value = '';
    note.value = '';
    sentBytes.value = 0;
    needsLogin.value = false;
  }
  function schedule() {
    clearTimeout(poll);
    if (disposed || !owner || deps.pollMs === 0 || !snapshot.value?.items.some(active)) return;
    poll = setTimeout(() => {
      if (!busy.value) void refresh();
      else schedule();
    }, deps.pollMs ?? 5000);
  }
  async function refresh(): Promise<UploadSnapshot | null> {
    if (disposed || !owner || busy.value) return null;
    stopRead();
    readController = new AbortController();
    const controller = readController,
      own = ++readSequence,
      identity = owner;
    pending.value = true;
    error.value = '';
    try {
      const data = parseSnapshot(
        await bounded(controller, 15000, () => read('/web-api/uploads.php', controller.signal)),
      );
      if (disposed || own !== readSequence || identity !== owner || controller.signal.aborted)
        return null;
      snapshot.value = data;
      needsLogin.value = false;
      if (selectedJob.value && !busy.value) sentBytes.value = selectedJob.value.bytesReceived;
      return data;
    } catch (reason) {
      if (own === readSequence && !disposed && identity === owner) {
        if (
          !controller.signal.aborted ||
          (reason instanceof RequestError && reason.code === 'REQUEST_TIMEOUT')
        )
          error.value = message(reason);
        if (reason instanceof RequestError && reason.status === 401) {
          needsLogin.value = true;
          snapshot.value = null;
          file.value = null;
          draft = null;
          selected.value = null;
        }
      }
      return null;
    } finally {
      if (own === readSequence) {
        pending.value = false;
        schedule();
      }
    }
  }
  function patch(data: ReturnType<typeof parseMutation>, dismiss = false) {
    if (!snapshot.value) return;
    const others = snapshot.value.items.filter((job) => job.id !== data.job.id);
    snapshot.value = {
      ...snapshot.value,
      quota: data.quota,
      queueCount: data.queueCount,
      items: dismiss ? others : [data.job, ...others],
    };
  }
  function choose(next: File | null) {
    if (busy.value) return;
    if (next) {
      const problem = fileProblem(next);
      if (problem) {
        file.value = null;
        error.value = problem;
        return;
      }
    }
    if (draft && !selected.value) {
      error.value = tr('上一次创建任务的结果尚未确定，请先重新确认任务，或从任务列表取消它。');
      return;
    }
    if (selectedJob.value && selectedJob.value.status !== 'uploading') {
      selected.value = null;
      draft = null;
    }
    file.value = next;
    error.value = '';
    note.value = '';
    if (!selected.value) phase.value = 'idle';
  }
  function selectJob(job: UploadJob) {
    if (busy.value || job.status !== 'uploading') return;
    selected.value = job.id;
    file.value = null;
    draft = null;
    sentBytes.value = job.bytesReceived;
    phase.value = 'idle';
    error.value = '';
    note.value =
      job.bytesReceived === job.bytesTotal
        ? tr('文件已传完，可继续提交到后台队列。')
        : tr('请选择同一个 ZIP 文件继续已接收的任务，不会重新占用投稿次数。');
  }
  function clearSelection() {
    if (busy.value) return;
    selected.value = null;
    file.value = null;
    draft = null;
    phase.value = 'idle';
    sentBytes.value = 0;
    error.value = '';
    note.value = '';
  }
  function begin(kind: 'transfer' | 'cancel' | 'retry' | 'dismiss' = 'transfer') {
    stopRead();
    clearTimeout(poll);
    request = new AbortController();
    const own = ++sequence;
    busy.value = true;
    operation.value = kind;
    error.value = '';
    note.value = '';
    return {
      own,
      controller: request,
      valid: () => !disposed && own === sequence && !request?.signal.aborted,
    };
  }
  async function act(
    action: 'finish' | 'cancel' | 'retry' | 'dismiss',
    id: string,
    controller: AbortController,
  ) {
    if (!snapshot.value?.csrf) throw new RequestError(tr('请重新检查登录和上传任务。'), 419);
    return parseMutation(
      await bounded(controller, 45000, () =>
        post(
          '/web-api/uploads.php',
          { action, id, csrf: snapshot.value!.csrf },
          'uploads',
          controller.signal,
        ),
      ),
      'job',
    );
  }
  async function reconcile(reason: unknown, own: number) {
    if (disposed || own !== sequence) return;
    const failure = message(reason);
    busy.value = false;
    phase.value = 'uncertain';
    if (reason instanceof RequestError && reason.status === 401) {
      needsLogin.value = true;
      snapshot.value = null;
      file.value = null;
      draft = null;
      selected.value = null;
      error.value = tr('登录已失效，请重新登录后检查上传任务。');
      return;
    }
    await refresh();
    if (disposed || own !== sequence) return;
    error.value = failure;
    const job = selectedJob.value;
    if (job && job.status !== 'uploading') {
      phase.value = job.status === 'failed' ? 'error' : 'queued';
      draft = null;
      file.value = null;
      note.value = tr('已重新取得服务器任务状态，请以下方任务记录为准。');
    } else
      note.value =
        reason instanceof RequestError && reason.status === 419
          ? tr('验证状态已刷新。没有自动重放提交，请重新操作。')
          : tr('没有自动重建或重复提交任务。网络恢复后可检查状态并继续。');
  }
  async function submit(fields: UploadFields, token: string) {
    if (disposed || busy.value || !owner || !snapshot.value || needsLogin.value) return;
    const existing = selectedJob.value;
    if (!existing && !file.value) {
      error.value = tr('请先选择谱面 ZIP 文件。');
      return;
    }
    if (!existing && !token && !draft) {
      error.value = tr('请先完成人机验证。');
      return;
    }
    const task = begin();
    try {
      let job = existing;
      if (!job) {
        if (!draft) {
          const bytes = new Uint8Array(16);
          crypto.getRandomValues(bytes);
          draft = {
            ...fields,
            name: file.value!.name,
            size: file.value!.size,
            requestId: Array.from(bytes, (v) => v.toString(16).padStart(2, '0')).join(''),
          };
        }
        phase.value = 'preparing';
        const data = parseMutation(
          await bounded(task.controller, 45000, () =>
            post(
              '/web-api/uploads.php',
              { action: 'init', ...draft, csrf: snapshot.value!.csrf, token },
              'uploads',
              task.controller.signal,
            ),
          ),
          'init',
        );
        if (!task.valid()) return;
        if (data.job.fileName !== draft.name || data.job.bytesTotal !== draft.size)
          throw new Error(tr('上传任务数据格式异常，请重新检查任务状态。'));
        patch(data);
        job = data.job;
        selected.value = job.id;
      }
      if (job.status !== 'uploading') {
        phase.value =
          job.status === 'failed' ? 'error' : job.status === 'cancelled' ? 'idle' : 'queued';
        draft = null;
        file.value = null;
        note.value = tr('服务器已返回原有任务状态，没有重复创建或扣除投稿次数。');
        return;
      }
      if (job.bytesReceived < job.bytesTotal) {
        const source = file.value;
        if (!source || source.name !== job.fileName || source.size !== job.bytesTotal)
          throw new RequestError(tr('请重新选择同一个 ZIP 文件再继续。'), 0);
        phase.value = 'uploading';
        const received = new Set(job.received);
        // Reconfirm the first accepted chunk, so an accidentally different file
        // cannot silently append to an existing transfer with the same name.
        const indices = Array.from({ length: job.totalChunks }, (_, index) => index).filter(
          (index) => !received.has(index) || index === 0,
        );
        let acknowledged = job.bytesReceived;
        for (const index of indices) {
          if (!task.valid()) return;
          const blob = source.slice(
            index * CHUNK_BYTES,
            Math.min(source.size, (index + 1) * CHUNK_BYTES),
          );
          const sha256 = await hash(blob);
          if (!task.valid()) return;
          const known = received.has(index);
          const progress = (bytes: number) => {
            if (task.valid())
              sentBytes.value = Math.min(source.size, acknowledged + (known ? 0 : bytes));
          };
          const response = parseChunk(
            await chunk({
              id: job.id,
              index,
              csrf: snapshot.value!.csrf,
              sha256,
              blob,
              signal: task.controller.signal,
              progress,
            }),
            index,
            sha256,
            job.bytesTotal,
          );
          if (!task.valid()) return;
          if (response.bytesReceived < acknowledged + (known ? 0 : blob.size))
            throw new Error(tr('上传任务数据格式异常，请重新检查任务状态。'));
          acknowledged = response.bytesReceived;
          sentBytes.value = acknowledged;
          received.add(index);
          if (snapshot.value)
            snapshot.value = {
              ...snapshot.value,
              items: snapshot.value.items.map((item) =>
                item.id === job!.id
                  ? {
                      ...item,
                      bytesReceived: acknowledged,
                      received: [...received].sort((a, b) => a - b),
                      progress: Math.floor((acknowledged / source.size) * 100),
                    }
                  : item,
              ),
            };
        }
      }
      if (!task.valid()) return;
      phase.value = 'finishing';
      const data = await act('finish', job.id, task.controller);
      if (!task.valid()) return;
      if (data.job.id !== job.id) throw new Error(tr('上传任务数据格式异常，请重新检查任务状态。'));
      patch(data);
      if (data.job.status === 'uploading')
        throw new RequestError(tr('文件尚未被确认入队，请重新检查任务状态。'), 409);
      sentBytes.value = data.job.bytesReceived;
      phase.value =
        data.job.status === 'failed'
          ? 'error'
          : data.job.status === 'cancelled'
            ? 'idle'
            : 'queued';
      draft = null;
      file.value = null;
      note.value =
        data.job.status === 'cancelled' || data.job.status === 'cancel_requested'
          ? tr('任务已进入撤销流程；请以下方服务器状态为准。')
          : tr('文件已交给后台处理，可离开此页；发布结果以下方任务状态为准。');
    } catch (reason) {
      if (task.own === sequence && !disposed) await reconcile(reason, task.own);
    } finally {
      if (task.own === sequence) {
        busy.value = false;
        operation.value = null;
        schedule();
      }
    }
  }
  async function mutate(action: 'cancel' | 'retry' | 'dismiss', job: UploadJob) {
    if (
      disposed ||
      !owner ||
      (busy.value && (action !== 'cancel' || operation.value !== 'transfer'))
    )
      return;
    if (
      (action === 'cancel' && !job.canCancel) ||
      (action === 'retry' && !job.canRetry) ||
      (action === 'dismiss' && !job.canDismiss)
    )
      return;
    if (action === 'cancel') stopOperation();
    const task = begin(action);
    try {
      const data = await act(action, job.id, task.controller);
      if (!task.valid()) return;
      if (data.job.id !== job.id) throw new Error(tr('上传任务数据格式异常，请重新检查任务状态。'));
      patch(data, action === 'dismiss');
      if (selected.value === job.id && action === 'cancel') {
        file.value = null;
        draft = null;
        phase.value = 'idle';
      }
      if (selected.value === job.id && action === 'dismiss') {
        selected.value = null;
        file.value = null;
        draft = null;
        phase.value = 'idle';
        sentBytes.value = 0;
      }
      note.value =
        action === 'cancel'
          ? data.job.status === 'cancel_requested'
            ? tr('已请求撤销，后台正在安全停止，请等待任务最终状态。')
            : tr('服务器已确认撤销此任务。')
          : action === 'retry'
            ? tr('已提交重试，请等待后台任务状态。')
            : tr('已关闭这条失败或取消的任务记录。');
    } catch (reason) {
      if (task.own === sequence && !disposed) await reconcile(reason, task.own);
    } finally {
      if (task.own === sequence) {
        busy.value = false;
        operation.value = null;
        schedule();
      }
    }
  }
  onScopeDispose(() => {
    disposed = true;
    stopOperation();
    stopRead();
    clearTimeout(poll);
    file.value = null;
    draft = null;
    snapshot.value = null;
    selected.value = null;
  });
  return {
    snapshot,
    file,
    selectedJob,
    cancelling,
    initUncertain,
    pending,
    busy,
    error,
    note,
    needsLogin,
    phase,
    sentBytes,
    percentage,
    locked,
    refresh,
    setOwner,
    choose,
    selectJob,
    clearSelection,
    submit,
    mutate,
  };
}
