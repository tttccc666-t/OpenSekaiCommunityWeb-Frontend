// Build-only helper; deployment uses the checked-in browser modules as-is.
import {build} from 'esbuild';
import {fileURLToPath} from 'node:url';
import {resolve,dirname} from 'node:path';
const here=dirname(fileURLToPath(import.meta.url));
await build({entryPoints:[resolve(here,'score-model.ts')],outfile:resolve(here,'../score-model.js'),bundle:true,format:'esm',platform:'browser',target:['es2020'],minify:false,legalComments:'inline',banner:{js:'/* GPL-3.0: Uni-PJSK-Viewer-Frontend parser + OJSK Website viewport model. Corresponding source: ./source/; license: ./LICENSE.txt. Modified 2026-12-12. */'}});
