import { mkdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { defineConfig, normalizePath, type Plugin } from 'vite';
import vue from '@vitejs/plugin-vue';
import tailwindcss from '@tailwindcss/vite';
import { frontendSourcePlugin } from '../scripts/frontend-source.mjs';

// Keep editable PNGs and Sonolus sources intact. Build-only lossless WebP
// for the life counter, HUD plates, particles, flick arrows and editor backgrounds.
function backgroundAssets(): Plugin {
  return {
    name: 'ojsk-background-assets',
    apply: 'build',
    async config() {
      const { default: sharp } = await import('sharp');
      const cache = new URL('./node_modules/.vite/ojsk-backgrounds/', import.meta.url);
      await mkdir(cache, { recursive: true });
      const paths = [
        'assets/game/sekai-background',
        'features/tools/editor/chartmaker/editor/stage',
        'features/tools/editor/chartmaker/editor/default',
        'features/tools/editor/chartmaker/editor/hud/life/digit/s0',
        'features/tools/editor/chartmaker/editor/hud/life/digit/s1',
        'features/tools/editor/chartmaker/editor/hud/life/bg',
        'features/tools/editor/chartmaker/editor/hud/score/bg',
        'features/tools/editor/chartmaker/effect/0/tex_note_common_all_v2',
      ];
      // Keep the original glob keys in noteSkins. Only change the delivered
      // URL; both skin directories contain the same names, but different art.
      for (const skin of [
        'features/game/vendor/skins/custom01',
        'features/tools/editor/skins/custom02',
      ]) {
        for (let width = 1; width <= 6; width++) {
          for (const variant of ['', '_crtcl']) {
            const arrow = skin + '/notes_flick_arrow' + variant + '_0' + width;
            paths.push(arrow, arrow + '_diagonal');
          }
        }
      }
      const alias = await Promise.all(
        paths.map(async (path) => {
          const source = fileURLToPath(new URL('./src/' + path + '.png', import.meta.url));
          const basename =
            path.endsWith('/bg') || path.includes('/skins/')
              ? path.split('/').slice(-2).join('-')
              : path.split('/').at(-1);
          const target = fileURLToPath(new URL(basename + '.webp', cache));
          const options =
            path === 'assets/game/sekai-background'
              ? { quality: 100, smartSubsample: true, effort: 5 }
              : { lossless: true, effort: 5 };
          const data = await sharp(source).webp(options).toBuffer();
          await writeFile(target, data);
          const tail = path.split('/').slice(-3).join('/');
          return {
            find: new RegExp('^(?:.*/)?' + tail + '\\.png(?=\\?|$)'),
            replacement: normalizePath(target),
          };
        }),
      );
      return { resolve: { alias } };
    },
  };
}

export default defineConfig({
  base: '/next/',
  plugins: [vue(), tailwindcss(), backgroundAssets(), frontendSourcePlugin()],
  build: {
    manifest: true,
    sourcemap: false,
    assetsDir: 'assets',
    modulePreload: {
      // Lazy pages share the shell's runtime. The single HTML entry has already
      // loaded it; asking WebKit to preload it again produces unused requests.
      resolveDependencies: (_, dependencies, { hostType }) =>
        hostType === 'js'
          ? dependencies.filter((file) => !/^assets\/index-[\w-]+\.js$/.test(file))
          : dependencies,
    },
    chunkSizeWarningLimit: 250,
  },
  server: {
    strictPort: true,
    // Opt-in loopback bridge only. No production data or credential proxy.
    proxy: {
      ...(process.env.OJSK_DEV_API && { '/web-api': { target: process.env.OJSK_DEV_API } }),
      ...(process.env.OJSK_DEV_LIVE === '1' && {
        '/editor-live': { target: 'ws://127.0.0.1:8796', ws: true },
      }),
    },
    fs: { strict: true },
  },
});
