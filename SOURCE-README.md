# OpenSekai Community Web — frontend corresponding source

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
