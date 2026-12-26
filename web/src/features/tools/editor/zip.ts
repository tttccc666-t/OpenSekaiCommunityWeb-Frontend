import { tr } from '../../../i18n';
// SPDX-License-Identifier: AGPL-3.0-only
// Read only the five known files. Never extract paths or follow references in the manifest.
import { zipCrc } from '../engine/timing';
import { fileProblem } from '../../publishing/contract';
const MB = 1024 ** 2;
const check = (ok: unknown, msg = tr('ZIP 目录损坏或不完整。')) => {
  if (!ok) throw Error(msg);
};
type Entry = {
  path: string;
  offset: number;
  method: number;
  compressed: number;
  size: number;
  crc: number;
};
const record = async (blob: Blob, at: number, len: number) => {
  check(at >= 0 && at + len <= blob.size);
  return new DataView(await blob.slice(at, at + len).arrayBuffer());
};
function budget(name: string) {
  if (/^manifest\.json$/i.test(name)) return MB;
  if (/^score\.json$/i.test(name)) return 16 * MB;
  if (/^jacket\.jpe?g$|^jacket\.png$/i.test(name)) return 10 * MB;
  if (/^audio\.(wav|mp3|ogg)$|^video\.mp4$/i.test(name)) return 200 * MB;
  return 0;
}

async function directory(file: File, signal: AbortSignal) {
  const fail = fileProblem(file);
  if (fail) throw Error(fail);
  const tail = await record(file, Math.max(0, file.size - 65557), Math.min(file.size, 65557));
  let end = tail.byteLength - 22;
  while (
    end >= 0 &&
    (tail.getUint32(end, true) !== 0x06054b50 ||
      end + 22 + tail.getUint16(end + 20, true) !== tail.byteLength)
  )
    end--;
  check(end >= 0, tr('无法识别 ZIP 文件。'));
  const count = tail.getUint16(end + 10, true),
    offset = tail.getUint32(end + 16, true),
    length = tail.getUint32(end + 12, true);
  check(
    tail.getUint32(end + 4, true) === 0 &&
      tail.getUint16(end + 8, true) === count &&
      count <= 1024 &&
      length <= 2 * MB &&
      offset + length <= file.size - tail.byteLength + end,
    tr('不支持分卷、ZIP64 或过大的 ZIP 目录。'),
  );
  const data = await record(file, offset, length);
  const entries: Entry[] = [];
  let cursor = 0;
  const decoder = new TextDecoder();
  for (let i = 0; i < count; i++) {
    signal.throwIfAborted();
    check(cursor + 46 <= length && data.getUint32(cursor, true) === 0x02014b50);
    const word = (index: number) => data.getUint16(cursor + index, true);
    const dword = (index: number) => data.getUint32(cursor + index, true);
    const next = cursor + 46 + word(28) + word(30) + word(32);
    check(next <= length);
    const path = decoder
      .decode(new Uint8Array(data.buffer, cursor + 46, word(28)))
      .replaceAll('\\', '/');
    const name = path.split('/').at(-1) ?? '';
    const limit = budget(name);
    if (limit && !path.startsWith('__MACOSX/')) {
      check(
        !path.startsWith('/') && !path.includes('\0') && !path.split('/').includes('..'),
        tr('ZIP 包含不安全的目录。'),
      );
      check(
        (word(8) & 1) === 0 && [0, 8].includes(word(10)),
        tr('仅支持未加密的存储或 Deflate ZIP。'),
      );
      check(
        dword(24) > 0 && dword(24) <= limit,
        name + ' ' + tr('为空或超过') + ' ' + limit / MB + ' MB。',
      );
      entries.push({
        path,
        offset: dword(42),
        method: word(10),
        size: dword(24),
        compressed: dword(20),
        crc: dword(16),
      });
    }
    cursor = next;
  }

  const manifests = entries.filter((e) => /(^|\/)manifest\.json$/i.test(e.path));
  check(manifests.length === 1, tr('每次请导入包含一份 manifest.json 的单谱 ZIP。'));
  const folder = manifests[0].path.slice(0, -'manifest.json'.length);
  const files = new Map<string, Entry>();
  let total = 0;
  for (const entry of entries) {
    if (!entry.path.startsWith(folder)) continue;
    const name = entry.path.slice(folder.length).toLowerCase();
    if (!budget(name)) continue;
    check(!files.has(name), tr('ZIP 中有重复文件：') + name);
    files.set(name, entry);
    total += entry.size;
  }
  check(total <= 320 * MB, tr('展开后的媒体文件过大。'));
  return { files, offset };
}

async function extract(file: File, entry: Entry, limit: number, signal: AbortSignal) {
  signal.throwIfAborted();
  const local = await record(file, entry.offset, 30);
  check(
    local.getUint32(0, true) === 0x04034b50 &&
      local.getUint16(8, true) === entry.method &&
      !(local.getUint16(6, true) & 1),
  );
  const start = entry.offset + 30 + local.getUint16(26, true) + local.getUint16(28, true);
  check(start + entry.compressed <= limit);
  const raw = file.slice(start, start + entry.compressed);
  let output = raw;
  if (entry.method === 8) {
    if (!globalThis.DecompressionStream)
      throw Error(tr('浏览器不支持 ZIP 解压，请使用新版浏览器。'));
    const reader = raw.stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader();
    let size = 0;
    const chunks: BlobPart[] = [];
    try {
      while (true) {
        signal.throwIfAborted();
        const { value, done } = await reader.read();
        if (done) break;
        size += value.byteLength;
        check(size <= entry.size, tr('ZIP 解压结果超过声明大小。'));
        chunks.push(value);
      }
    } finally {
      await reader.cancel().catch(() => {});
    }
    output = new Blob(chunks);
  }
  check(
    output.size === entry.size &&
      (await zipCrc(output, () => signal.throwIfAborted())) === entry.crc,
    tr('ZIP 内容校验失败，请重新选择原文件。'),
  );
  return output;
}
export async function openZip(file: File, signal: AbortSignal) {
  const { files, offset } = await directory(file, signal);
  return {
    names: [...files.keys()],
    async get(name: string, type: string) {
      const entry = files.get(name);
      if (!entry) throw Error(tr('谱面包中缺少') + ' ' + name + '。');
      return new File([await extract(file, entry, offset, signal)], name, { type });
    },
  };
}
