#!/usr/bin/env node
/** Public corresponding-source packaging only. No backend/runtime discovery. */
import { constants } from 'node:fs';
import { lstat, open, readdir, realpath, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { dirname, isAbsolute, join, relative, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { deflateRawSync, inflateRawSync } from 'node:zlib';
import { contentFindings, pathFindings } from './check-secrets.mjs';

const PROJECT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const VIRTUAL = 'virtual:frontend-source';
const RESOLVED = '\0' + VIRTUAL;
const LICENSE = 'AGPL-3.0-only';
export const SOURCE_LIMITS = Object.freeze({
  file: 16 * 1024 * 1024,
  total: 32 * 1024 * 1024,
  archive: 24 * 1024 * 1024,
  entries: 2048,
});
const FIXED = Object.freeze([
  'package.json',
  'package-lock.json',
  'web/package.json',
  'web/tsconfig.json',
  'web/vite.config.ts',
  'web/index.html',
  'web/LICENSE',
  'scripts/frontend-source.mjs',
  'scripts/check-secrets.mjs',
]);
const FONT = 'web/src/assets/fonts/NotoSansCJKsc-VF.woff2';
const OFL = 'web/src/assets/fonts/OFL.txt';
const GAME_BACKGROUND = 'web/src/assets/game/sekai-background.png';
const EVENT_BANNER = 'web/src/assets/events/vinyl.webp';
const FESTIVE_ART = ['lanterns', 'spark'].map((name) => 'web/src/assets/events/' + name + '.webp');
const TICKET_GUIDE = 'web/src/assets/ticket-guide.jpg';
const RECORD_SLEEVE = 'web/src/assets/record-sleeve.webp';
const TIMING = 'web/src/features/tools/engine/';
const AUDIO_NOTICES = 'web/src/features/tools/audioFiller-NOTICES.txt';
const VENDOR = 'web/src/features/game/vendor/';
const VENDOR_TEXT = new Set([
  'LICENSE.txt',
  'score-model.js',
  'vertical-preview.js',
  'vertical-preview.d.ts',
  'source/build.mjs',
  'source/README.md',
  'source/score-model.ts',
  'source/upstream-integrity.json',
  'source/upstream/customScoreJson.ts',
  'source/upstream/fraction.ts',
  'source/upstream/model.ts',
  'source/upstream/renderer.ts',
]);
const RENDERER_SKINS = new Set([
  ...Array.from({ length: 7 }, (_, n) => `skins/custom01/notes_${n}.png`),
  ...Array.from({ length: 6 }, (_, n) => String(n + 1).padStart(2, '0')).flatMap((n) => [
    `skins/custom01/notes_flick_arrow_${n}.png`,
    `skins/custom01/notes_flick_arrow_${n}_diagonal.png`,
    `skins/custom01/notes_flick_arrow_crtcl_${n}.png`,
    `skins/custom01/notes_flick_arrow_crtcl_${n}_diagonal.png`,
  ]),
  ...[
    'friction_among_crtcl',
    'friction_among_flick',
    'friction_among_long',
    'long_among',
    'long_among_crtcl',
  ].map((n) => `skins/custom01/notes_${n}.png`),
]);
const EDITOR = 'web/src/features/tools/editor/';
const PREVIEW_BASE = [
  'editor/default',
  'editor/stage',
  'editor/hud/score/bg',
  'editor/hud/score/fg',
  'editor/hud/score/bar',
  'editor/hud/life/bg',
  'editor/hud/life/normal',
  'editor/hud/judge/perfect',
  ...['0', '1', 's0', 's1'].map((n) => 'editor/hud/life/digit/' + n),
  ...['p', 'b'].flatMap((kind) => [...'0123456789'].map((n) => 'editor/combo/' + kind + n)),
  'editor/combo/pe',
  'editor/combo/pt',
  ...['', 's'].flatMap((kind) =>
    [...'0123456789n'].map((n) => 'editor/hud/score/digit/' + kind + n),
  ),
  ...['chr', 'txt/en'].flatMap((dir) =>
    [...'dcbas'].map((rank) => 'editor/hud/score/rank/' + dir + '/' + rank),
  ),
  ...['01', '02'].flatMap((n) =>
    ['longNoteLine', 'touchLine_eff'].map((name) => 'notes/' + n + '/' + name),
  ),
];
PREVIEW_BASE.push('editor/timeline_tools','effect/0/tex_note_common_all_v2');
export const PREVIEW_TEXTURES = PREVIEW_BASE.map((name) => EDITOR + 'chartmaker/' + name + '.png');
export const PREVIEW_SOUNDS = ['01','02'].flatMap(n => ['perfect','critical','flick','flick_critical','connect','connect_critical','long','long_critical','trace','trace_critical'].map(voice=>EDITOR + 'chartmaker/sound/'+n+'/se_live_'+voice+'.mp3'));
export const REPLAY_SOUNDS = ['tap', 'great', 'good'].map(
  voice => EDITOR + 'chartmaker/sound/01/se_live_' + voice + '.mp3',
);
const EDITOR_ASSETS = new Set([
  ...PREVIEW_TEXTURES,
  ...PREVIEW_SOUNDS,
  ...[...RENDERER_SKINS].map((name) => EDITOR + name.replace('custom01/', 'custom02/')),
]);
const INTEGRITY_PATHS = new Set([
  'LICENSE.txt',
  'source/upstream/customScoreJson.ts',
  'source/upstream/fraction.ts',
  'source/upstream/model.ts',
  'source/upstream/renderer.ts',
  ...RENDERER_SKINS,
]);
const README = `# OpenSekai Community Web — frontend corresponding source

This archive contains the complete buildable frontend used by this release,
including the integrated GPL-3.0 renderer's source, original note skins and notices.
It deliberately contains no server implementation, credentials, database, uploads,
private configuration, deployment data, dependency directory or test fixtures.

## Build

Use Node.js 24 (the project supports Node >=22.18) and the committed npm lockfile:

    npm ci --ignore-scripts
    npm run build

The production frontend is written to web/dist for the /next/ base path. Its own
corresponding-source ZIP is emitted by the included Vite plugin. No PHP/backend
or local secret is required for this build. Runtime /web-api endpoints are separate
services and are not implemented by this frontend-only archive. Some root scripts
refer to development/server tests intentionally excluded from this public archive;
they are not needed for npm run build.

## Licensing and renderer

The original website frontend is licensed under GNU AGPL v3 only
(AGPL-3.0-only, web/LICENSE), without warranty. This applies to the frontend,
not to the independent server or user uploads. Keep all existing notices.
The vertical renderer remains under GNU GPL v3, not AGPL. Preserve its
license and files in web/src/features/game/vendor/ when redistributing. That directory
contains the supplied original TypeScript parser/renderer, the readable browser
adapter and Canvas implementation, skins, integrity list and build helper.
The checked-in readable score-model.js is used by the normal frontend build.
To regenerate that parser module from its TypeScript source separately, install
esbuild 0.27.4 (npm install --ignore-scripts --no-save esbuild@0.27.4), then run:

    node web/src/features/game/vendor/source/build.mjs

The retained vendor/source/README.md is an upstream integration history; its old
assets/score58 paths refer to the prior website layout. Use the paths above for
this Vue migration. No proprietary Rodin font is included. The bundled Noto Sans
CJK font is redistributed with web/src/assets/fonts/OFL.txt under the SIL OFL.
Third-party packages are obtained with their own licenses through npm; the lockfile
records versions and integrity. This frontend license does not relicense server
software, user-submitted chart/audio/artwork or unrelated third-party content.

The PJSK timing modules from mmwmcp are AGPL-3.0-only. See
web/src/features/tools/engine/AGPL.txt and NOTICE.txt for terms and attribution.
Their integration does not relicense the other components. See GPLv3 section 13
and AGPLv3 section 13 for combination and network source obligations.
The audio codec notices are in web/src/features/tools/audioFiller-NOTICES.txt.

The chart editor reuses the bundled custom01 sprites and the corresponding
custom02 set supplied in OJskImage (renderer/static/notes_new). Preserve
the vendor attribution and license. The editor stage is original background art.

FRONTEND-SOURCE-MANIFEST.json lists the SHA-256 and size of each supplied input.
The ZIP uses sorted UTF-8 paths, fixed DOS timestamps and deflate/CRC32. Identical
input bytes and the same Node/zlib version produce identical archive bytes. No Git
state, machine paths or wall-clock build timestamp is embedded.
`;
const posix = (value) => value.replaceAll('\\', '/');
const within = (base, target) => {
  const part = relative(base, target);
  return (
    part === '' ||
    (!isAbsolute(part) &&
      part !== '..' &&
      !part.startsWith('..' + (process.platform === 'win32' ? '\\' : '/')))
  );
};
const hash = (bytes) => createHash('sha256').update(bytes).digest('hex');
const rejected = (file, code) => new Error(`Frontend source rejected: ${file} (${code})`);

export function safeSourcePath(name) {
  return (
    typeof name === 'string' &&
    name.length <= 240 &&
    /^[A-Za-z0-9_./-]+$/.test(name) &&
    !name.startsWith('/') &&
    !name.includes('//') &&
    !name.split('/').some((part) => part === '.' || part === '..' || part === '') &&
    !pathFindings(name).length
  );
}
const testInput = (name) =>
  /(?:^|\/)(?:__tests__|tests)(?:\/|$)/.test(name) ||
  /\.(?:test|spec|test-support)\.[A-Za-z0-9]+$/.test(name);
export function allowedFrontendInput(name) {
  if (!safeSourcePath(name) || testInput(name)) return false;
  if (
    FIXED.includes(name) ||
    name === 'web/public/favicon.svg' ||
    name === FONT ||
    name === OFL ||
    name === AUDIO_NOTICES ||
    name === TIMING + 'AGPL.txt' ||
    name === TIMING + 'NOTICE.txt' ||
    name === GAME_BACKGROUND ||
    name === EVENT_BANNER ||
    FESTIVE_ART.includes(name) ||
    name === TICKET_GUIDE ||
    name === RECORD_SLEEVE ||
    EDITOR_ASSETS.has(name) ||
    REPLAY_SOUNDS.includes(name)
  )
    return true;
  if (name.startsWith(VENDOR)) {
    const tail = name.slice(VENDOR.length);
    return VENDOR_TEXT.has(tail) || RENDERER_SKINS.has(tail);
  }
  return name.startsWith('web/src/') && /\.(?:vue|ts|js|css)$/.test(name);
}

async function regularBytes(root, name) {
  if (!allowedFrontendInput(name)) throw rejected(name, 'NOT_ALLOWLISTED');
  const file = resolve(root, name);
  if (!within(root, file)) throw rejected(name, 'OUTSIDE_ROOT');
  const before = await lstat(file);
  if (
    !before.isFile() ||
    before.isSymbolicLink() ||
    before.nlink !== 1 ||
    before.size > SOURCE_LIMITS.file
  )
    throw rejected(name, 'NON_REGULAR_OR_OVERSIZED');
  if (!within(root, await realpath(file))) throw rejected(name, 'OUTSIDE_ROOT');
  const handle = await open(file, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0));
  try {
    const first = await handle.stat();
    if (
      !first.isFile() ||
      first.ino !== before.ino ||
      first.dev !== before.dev ||
      first.nlink !== 1
    )
      throw rejected(name, 'CHANGED_INPUT');
    const chunks = [];
    let size = 0;
    while (true) {
      const buffer = Buffer.allocUnsafe(Math.min(65536, SOURCE_LIMITS.file + 1 - size));
      const { bytesRead } = await handle.read(buffer, 0, buffer.length, null);
      if (!bytesRead) break;
      size += bytesRead;
      if (size > SOURCE_LIMITS.file) throw rejected(name, 'OVERSIZED');
      chunks.push(buffer.subarray(0, bytesRead));
    }
    const last = await handle.stat(),
      entry = await lstat(file);
    if (
      !entry.isFile() ||
      entry.isSymbolicLink() ||
      entry.ino !== first.ino ||
      entry.dev !== first.dev ||
      first.size !== size ||
      last.size !== first.size ||
      last.mtimeMs !== first.mtimeMs ||
      last.ctimeMs !== first.ctimeMs
    )
      throw rejected(name, 'CHANGED_INPUT');
    return Buffer.concat(chunks, size);
  } finally {
    await handle.close();
  }
}

/** Fixed roots only. Unknown files below public/src fail instead of silently
 * broadening what a public download could contain. Tests are explicitly omitted. */
export async function collectFrontendSources(projectRoot = PROJECT) {
  const root = resolve(projectRoot),
    resolvedRoot = await realpath(root),
    rootStat = await lstat(root);
  if (!rootStat.isDirectory() || rootStat.isSymbolicLink() || resolvedRoot !== root)
    throw rejected('.', 'UNSAFE_ROOT');
  const names = new Set(FIXED);
  async function walk(name) {
    const file = resolve(root, name),
      info = await lstat(file);
    if (info.isSymbolicLink()) throw rejected(name, 'SYMLINK');
    if (!within(root, file) || !within(root, await realpath(file)))
      throw rejected(name, 'OUTSIDE_ROOT');
    if (testInput(name)) return;
    if (info.isDirectory()) {
      if (pathFindings(name + '/').length) throw rejected(name, 'DENIED_DIRECTORY');
      for (const entry of (await readdir(file)).sort()) await walk(name + '/' + entry);
    } else if (info.isFile() && allowedFrontendInput(name)) names.add(name);
    else throw rejected(name, 'NOT_ALLOWLISTED');
  }
  await walk('web/src');
  await walk('web/public');
  // Fixed paths may also have symlinked parents. No symlink in the input tree,
  // including web/scripts, is allowed to redirect a read outside this checkout.
  for (const name of names) {
    for (let parent = dirname(name); parent !== '.'; parent = dirname(parent)) {
      const info = await lstat(resolve(root, parent));
      if (!info.isDirectory() || info.isSymbolicLink()) throw rejected(name, 'SYMLINK_PARENT');
    }
  }
  const records = [];
  let total = 0;
  for (const name of [...names].sort()) {
    const bytes = await regularBytes(root, name);
    total += bytes.length;
    if (records.length >= SOURCE_LIMITS.entries - 2 || total > SOURCE_LIMITS.total)
      throw rejected('.', 'SOURCE_BUDGET');
    records.push({ name, bytes });
  }
  validateFrontendInputs(records);
  const generated = [
    { name: 'SOURCE-README.md', bytes: Buffer.from(README) },
    {
      name: 'FRONTEND-SOURCE-MANIFEST.json',
      bytes: Buffer.from(
        JSON.stringify(
          {
            schema: 1,
            license: LICENSE,
            scope: 'frontend-only',
            files: records.map(({ name, bytes }) => ({
              path: name,
              bytes: bytes.length,
              sha256: hash(bytes),
            })),
          },
          null,
          2,
        ) + '\n',
      ),
    },
  ];
  for (const record of generated) {
    if (!safeSourcePath(record.name) || contentFindings(record.name, record.bytes).length)
      throw rejected(record.name, 'GENERATED_INPUT_REJECTED');
  }
  return [...records, ...generated].sort((a, b) =>
    a.name < b.name ? -1 : a.name > b.name ? 1 : 0,
  );
}

function validateFrontendInputs(records) {
  const byName = new Map(records.map((record) => [record.name, record.bytes]));
  const peer = (name) => byName.get(posix(name))?.toString('utf8') ?? null;
  for (const record of records) {
    const findings = [
      ...pathFindings(record.name),
      ...contentFindings(record.name, record.bytes, peer),
    ];
    if (findings.length) throw rejected(record.name, findings[0].category);
  }
  for (const [file, marker] of [
    ['web/LICENSE', 'GNU AFFERO GENERAL PUBLIC LICENSE'],
    [VENDOR + 'LICENSE.txt', 'GNU GENERAL PUBLIC LICENSE'],
    [OFL, 'SIL OPEN FONT LICENSE'],
    ...(records.some(({ name }) => name.startsWith(TIMING))
      ? [
          [TIMING + 'AGPL.txt', 'GNU AFFERO GENERAL PUBLIC LICENSE'],
          [TIMING + 'NOTICE.txt', 'AGPL-3.0-only'],
        ]
      : []),
    ...(byName.has('web/src/features/tools/audioFiller.ts')
      ? [[AUDIO_NOTICES, '@audio/encode-ogg']]
      : []),
  ]) {
    if (!peer(file)?.includes(marker)) throw rejected(file, 'LICENSE_MISSING');
  }
  for (const name of [
    ...FIXED,
    FONT,
    OFL,
    GAME_BACKGROUND,
    ...FESTIVE_ART.filter((path) =>
      peer('web/src/features/festival/festival.css')?.includes(path.split('/').at(-1)),
    ),
    ...(byName.has('web/src/features/community/EventBanner.vue') ? [EVENT_BANNER] : []),
    ...(peer('web/src/features/tickets/TicketsPage.vue')?.includes('ticket-guide.jpg')
      ? [TICKET_GUIDE]
      : []),
    ...(peer('web/src/features/catalog/RecommendedTrack.vue')?.includes('record-sleeve.webp')
      ? [RECORD_SLEEVE]
      : []),
    ...(byName.has(EDITOR + 'noteSkins.ts') ? EDITOR_ASSETS : []),
    ...(byName.has('web/src/features/sonolus/replay/sound.ts') ||
    REPLAY_SOUNDS.some((name) => byName.has(name)) ? REPLAY_SOUNDS : []),
    'web/public/favicon.svg',
    ...[...VENDOR_TEXT, ...RENDERER_SKINS].map((tail) => VENDOR + tail),
  ]) {
    if (!byName.has(name)) throw rejected(name, 'REQUIRED_INPUT_MISSING');
  }
  const integrityName = VENDOR + 'source/upstream-integrity.json';
  let integrity;
  try {
    integrity = JSON.parse(peer(integrityName));
  } catch {
    throw rejected(integrityName, 'INVALID_INTEGRITY');
  }
  if (
    !integrity ||
    typeof integrity !== 'object' ||
    Array.isArray(integrity) ||
    Object.keys(integrity).length !== INTEGRITY_PATHS.size ||
    Object.keys(integrity).some((tail) => !INTEGRITY_PATHS.has(tail))
  )
    throw rejected(integrityName, 'INVALID_INTEGRITY');
  for (const [tail, digest] of Object.entries(integrity)) {
    const name = VENDOR + tail;
    if (
      !allowedFrontendInput(name) ||
      typeof digest !== 'string' ||
      !/^[a-f0-9]{64}$/.test(digest) ||
      !byName.has(name) ||
      hash(byName.get(name)) !== digest
    )
      throw rejected(integrityName, 'INTEGRITY_MISMATCH');
  }
}

const CRC_TABLE = Uint32Array.from({ length: 256 }, (_, value) => {
  let crc = value;
  for (let bit = 0; bit < 8; bit++) crc = crc & 1 ? 0xedb88320 ^ (crc >>> 1) : crc >>> 1;
  return crc >>> 0;
});
export function crc32(bytes) {
  let crc = 0xffffffff;
  for (const byte of bytes) crc = CRC_TABLE[(crc ^ byte) & 255] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}
export function encodeFrontendZip(entries) {
  if (!Array.isArray(entries) || !entries.length || entries.length > SOURCE_LIMITS.entries)
    throw rejected('.', 'ENTRY_BUDGET');
  const files = [...entries].sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
  const seen = new Set(),
    local = [],
    central = [];
  let offset = 0,
    total = 0,
    centralSize = 0;
  for (const { name, bytes } of files) {
    if (
      !safeSourcePath(name) ||
      !Buffer.isBuffer(bytes) ||
      bytes.length > SOURCE_LIMITS.file ||
      seen.has(name.toLowerCase())
    )
      throw rejected('.', 'INVALID_ZIP_INPUT');
    seen.add(name.toLowerCase());
    total += bytes.length;
    if (total > SOURCE_LIMITS.total) throw rejected('.', 'SOURCE_BUDGET');
    const encoded = Buffer.from(name),
      compressed = deflateRawSync(bytes, { level: 9 }),
      checksum = crc32(bytes);
    const header = Buffer.alloc(30);
    header.writeUInt32LE(0x04034b50);
    header.writeUInt16LE(20, 4);
    header.writeUInt16LE(0x0800, 6);
    header.writeUInt16LE(8, 8);
    header.writeUInt16LE(0x21, 12);
    header.writeUInt32LE(checksum, 14);
    header.writeUInt32LE(compressed.length, 18);
    header.writeUInt32LE(bytes.length, 22);
    header.writeUInt16LE(encoded.length, 26);
    local.push(header, encoded, compressed);
    const directory = Buffer.alloc(46);
    directory.writeUInt32LE(0x02014b50);
    directory.writeUInt16LE(0x0314, 4);
    directory.writeUInt16LE(20, 6);
    directory.writeUInt16LE(0x0800, 8);
    directory.writeUInt16LE(8, 10);
    directory.writeUInt16LE(0x21, 14);
    directory.writeUInt32LE(checksum, 16);
    directory.writeUInt32LE(compressed.length, 20);
    directory.writeUInt32LE(bytes.length, 24);
    directory.writeUInt16LE(encoded.length, 28);
    directory.writeUInt32LE((0o100644 << 16) >>> 0, 38);
    directory.writeUInt32LE(offset, 42);
    central.push(directory, encoded);
    centralSize += directory.length + encoded.length;
    offset += header.length + encoded.length + compressed.length;
    if (offset + centralSize + 22 > SOURCE_LIMITS.archive) throw rejected('.', 'ARCHIVE_BUDGET');
  }
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50);
  end.writeUInt16LE(files.length, 8);
  end.writeUInt16LE(files.length, 10);
  end.writeUInt32LE(centralSize, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...local, ...central, end], offset + centralSize + end.length);
}
export async function buildFrontendSource(root = PROJECT) {
  const entries = await collectFrontendSources(root),
    bytes = encodeFrontendZip(entries),
    sha256 = hash(bytes);
  return { entries, bytes, sha256, filename: `assets/frontend-source-${sha256.slice(0, 12)}.zip` };
}

/** Used by release packaging. Inspect every bounded ZIP entry, not the opaque
 * archive extension; the general secret scanner's archive denial stays intact. */
export function validateFrontendSourceArchive(bytes, assetName) {
  if (!Buffer.isBuffer(bytes) || bytes.length < 22 || bytes.length > SOURCE_LIMITS.archive)
    throw rejected('.', 'INVALID_ARCHIVE');
  const sha256 = hash(bytes);
  if (
    assetName !== undefined &&
    (!/^assets\/frontend-source-[a-f0-9]{12}\.zip$/.test(assetName) ||
      assetName !== `assets/frontend-source-${sha256.slice(0, 12)}.zip`)
  )
    throw rejected('.', 'ARCHIVE_NAME_MISMATCH');
  const tail = bytes.subarray(-22);
  if (
    tail.readUInt32LE(0) !== 0x06054b50 ||
    tail.readUInt16LE(4) ||
    tail.readUInt16LE(6) ||
    tail.readUInt16LE(20)
  )
    throw rejected('.', 'INVALID_END_RECORD');
  const count = tail.readUInt16LE(10),
    centralStart = tail.readUInt32LE(16),
    centralSize = tail.readUInt32LE(12);
  if (
    tail.readUInt16LE(8) !== count ||
    !count ||
    count > SOURCE_LIMITS.entries ||
    centralStart + centralSize !== bytes.length - 22
  )
    throw rejected('.', 'INVALID_CENTRAL_DIRECTORY');
  const entries = [],
    seen = new Set();
  let cursor = centralStart,
    localCursor = 0,
    total = 0,
    previous = '';
  for (let index = 0; index < count; index++) {
    if (cursor + 46 > bytes.length - 22) throw rejected('.', 'TRUNCATED_DIRECTORY');
    const header = bytes.subarray(cursor, cursor + 46);
    if (
      header.readUInt32LE(0) !== 0x02014b50 ||
      header.readUInt16LE(4) !== 0x0314 ||
      header.readUInt16LE(6) !== 20 ||
      header.readUInt16LE(8) !== 0x0800 ||
      header.readUInt16LE(10) !== 8 ||
      header.readUInt16LE(12) !== 0 ||
      header.readUInt16LE(14) !== 0x21 ||
      header.readUInt16LE(30) ||
      header.readUInt16LE(32) ||
      header.readUInt16LE(34) ||
      header.readUInt16LE(36) ||
      header.readUInt32LE(38) !== (0o100644 << 16) >>> 0 ||
      header.readUInt32LE(42) !== localCursor
    )
      throw rejected('.', 'INVALID_DIRECTORY_RECORD');
    const compressedSize = header.readUInt32LE(20),
      size = header.readUInt32LE(24),
      nameLength = header.readUInt16LE(28),
      checksum = header.readUInt32LE(16);
    if (
      !nameLength ||
      nameLength > 240 ||
      size > SOURCE_LIMITS.file ||
      cursor + 46 + nameLength > bytes.length - 22
    )
      throw rejected('.', 'INVALID_ENTRY_SIZE');
    const nameBytes = bytes.subarray(cursor + 46, cursor + 46 + nameLength);
    let name;
    try {
      name = new TextDecoder('utf-8', { fatal: true }).decode(nameBytes);
    } catch {
      throw rejected('.', 'INVALID_ENTRY_NAME');
    }
    if (
      !safeSourcePath(name) ||
      seen.has(name.toLowerCase()) ||
      (previous && name <= previous) ||
      !(
        allowedFrontendInput(name) ||
        ['SOURCE-README.md', 'FRONTEND-SOURCE-MANIFEST.json'].includes(name)
      )
    )
      throw rejected('.', 'INVALID_ENTRY_NAME');
    seen.add(name.toLowerCase());
    previous = name;
    cursor += 46 + nameLength;
    if (localCursor + 30 + nameLength + compressedSize > centralStart)
      throw rejected('.', 'INVALID_LOCAL_BOUNDS');
    const localHeader = bytes.subarray(localCursor, localCursor + 30);
    if (
      localHeader.readUInt32LE(0) !== 0x04034b50 ||
      localHeader.readUInt16LE(4) !== 20 ||
      localHeader.readUInt16LE(6) !== 0x0800 ||
      localHeader.readUInt16LE(8) !== 8 ||
      localHeader.readUInt16LE(10) !== 0 ||
      localHeader.readUInt16LE(12) !== 0x21 ||
      localHeader.readUInt32LE(14) !== checksum ||
      localHeader.readUInt32LE(18) !== compressedSize ||
      localHeader.readUInt32LE(22) !== size ||
      localHeader.readUInt16LE(26) !== nameLength ||
      localHeader.readUInt16LE(28) ||
      !bytes.subarray(localCursor + 30, localCursor + 30 + nameLength).equals(nameBytes)
    )
      throw rejected('.', 'INVALID_LOCAL_RECORD');
    const compressed = bytes.subarray(
      localCursor + 30 + nameLength,
      localCursor + 30 + nameLength + compressedSize,
    );
    let content;
    try {
      const inflated = inflateRawSync(compressed, { maxOutputLength: size + 1, info: true });
      if (inflated.engine.bytesWritten !== compressed.length)
        throw new Error('Unused compressed bytes');
      content = inflated.buffer;
    } catch {
      throw rejected('.', 'INVALID_DEFLATE');
    }
    if (content.length !== size || crc32(content) !== checksum)
      throw rejected('.', 'INVALID_ENTRY_CHECKSUM');
    total += size;
    if (total > SOURCE_LIMITS.total) throw rejected('.', 'SOURCE_BUDGET');
    entries.push({ name, bytes: content });
    localCursor += 30 + nameLength + compressedSize;
  }
  if (cursor !== bytes.length - 22 || localCursor !== centralStart)
    throw rejected('.', 'NON_CANONICAL_ARCHIVE');
  const byName = new Map(entries.map((record) => [record.name, record.bytes]));
  if (!byName.has('SOURCE-README.md') || !byName.has('FRONTEND-SOURCE-MANIFEST.json'))
    throw rejected('.', 'SOURCE_DOCUMENTATION_MISSING');
  for (const name of ['SOURCE-README.md', 'FRONTEND-SOURCE-MANIFEST.json'])
    if (contentFindings(name, byName.get(name)).length)
      throw rejected(name, 'GENERATED_INPUT_REJECTED');
  const inputs = entries.filter(
    (record) => !['SOURCE-README.md', 'FRONTEND-SOURCE-MANIFEST.json'].includes(record.name),
  );
  validateFrontendInputs(inputs);
  let manifest;
  try {
    manifest = JSON.parse(byName.get('FRONTEND-SOURCE-MANIFEST.json').toString('utf8'));
  } catch {
    throw rejected('.', 'INVALID_SOURCE_MANIFEST');
  }
  if (
    !manifest ||
    typeof manifest !== 'object' ||
    Array.isArray(manifest) ||
    Object.keys(manifest).sort().join(',') !== 'files,license,schema,scope' ||
    manifest.schema !== 1 ||
    manifest.license !== LICENSE ||
    manifest.scope !== 'frontend-only' ||
    !Array.isArray(manifest.files) ||
    manifest.files.length !== inputs.length ||
    !byName
      .get('FRONTEND-SOURCE-MANIFEST.json')
      .equals(Buffer.from(JSON.stringify(manifest, null, 2) + '\n'))
  )
    throw rejected('.', 'INVALID_SOURCE_MANIFEST');
  for (let index = 0; index < inputs.length; index++) {
    const input = inputs[index],
      description = manifest.files[index];
    if (
      !description ||
      typeof description !== 'object' ||
      Array.isArray(description) ||
      Object.keys(description).sort().join(',') !== 'bytes,path,sha256' ||
      description.path !== input.name ||
      description.bytes !== input.bytes.length ||
      description.sha256 !== hash(input.bytes)
    )
      throw rejected('.', 'SOURCE_MANIFEST_MISMATCH');
  }
  return { files: entries.length, inputs: inputs.length, bytes: bytes.length, sha256 };
}

/** Vite/Rollup plugin: public URL only, never absolute local source paths. */
export function frontendSourcePlugin({ projectRoot = PROJECT } = {}) {
  let command = '',
    base = '/next/',
    reference = '',
    devBuild;
  return {
    name: 'ojsk-frontend-corresponding-source',
    configResolved(config) {
      command = config.command;
      base = config.base;
      if (resolve(config.root) !== join(resolve(projectRoot), 'web'))
        throw rejected('.', 'VITE_ROOT_MISMATCH');
    },
    async buildStart() {
      if (command !== 'build') return;
      const source = await buildFrontendSource(projectRoot);
      reference = this.emitFile({ type: 'asset', fileName: source.filename, source: source.bytes });
    },
    resolveId(id) {
      return id === VIRTUAL ? RESOLVED : undefined;
    },
    load(id) {
      if (id !== RESOLVED) return;
      return command === 'build'
        ? `export default import.meta.ROLLUP_FILE_URL_${reference};`
        : `export default ${JSON.stringify(base + '__frontend-source.zip')};`;
    },
    configureServer(server) {
      server.middlewares.use(async (request, response, next) => {
        if (request.url?.split('?')[0] !== base + '__frontend-source.zip') return next();
        response.setHeader('Cache-Control', 'no-store');
        response.setHeader('X-Content-Type-Options', 'nosniff');
        if (!['GET', 'HEAD'].includes(request.method ?? '')) {
          response.statusCode = 405;
          response.setHeader('Allow', 'GET, HEAD');
          response.end();
          return;
        }
        try {
          devBuild ??= buildFrontendSource(projectRoot).finally(() => {
            devBuild = undefined;
          });
          const source = await devBuild;
          response.setHeader('Content-Type', 'application/zip');
          response.setHeader('Content-Disposition', 'attachment; filename="frontend-source.zip"');
          response.setHeader('Content-Length', source.bytes.length);
          response.end(request.method === 'HEAD' ? undefined : source.bytes);
        } catch {
          response.statusCode = 503;
          response.setHeader('Content-Type', 'text/plain; charset=utf-8');
          response.end('Frontend source package unavailable. Check local build diagnostics.');
        }
      });
    },
  };
}

export async function main(args = process.argv.slice(2)) {
  if (args.length === 1 && args[0] === '--help') {
    process.stdout.write(
      'Usage: node scripts/frontend-source.mjs --check | --out=/absolute/NEW.zip\nFrontend allowlist only; refuses existing outputs, backend/runtime paths and unreviewed content.\n',
    );
    return 0;
  }
  const check = args.length === 1 && args[0] === '--check';
  const output = args.length === 1 && args[0].startsWith('--out=') ? args[0].slice(6) : '';
  if (!check && (!output || !isAbsolute(output))) throw rejected('.', 'INVALID_ARGUMENTS');
  const source = await buildFrontendSource();
  if (!check) await writeFile(output, source.bytes, { flag: 'wx', mode: 0o644 });
  process.stdout.write(
    JSON.stringify({
      checked: check,
      files: source.entries.length,
      bytes: source.bytes.length,
      sha256: source.sha256,
      asset: source.filename,
    }) + '\n',
  );
  return 0;
}
if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  try {
    process.exitCode = await main();
  } catch {
    process.stderr.write('Frontend source packaging failed; no unreviewed archive was emitted.\n');
    process.exitCode = 1;
  }
}
