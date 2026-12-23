import { defineConfig } from 'vite';
import vue from '@vitejs/plugin-vue';
import tailwindcss from '@tailwindcss/vite';
import { frontendSourcePlugin } from '../scripts/frontend-source.mjs';

export default defineConfig({
  base: '/next/',
  plugins: [vue(), tailwindcss(), frontendSourcePlugin()],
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
    proxy: process.env.OJSK_DEV_API
      ? { '/web-api': { target: process.env.OJSK_DEV_API } }
      : undefined,
    fs: { strict: true },
  },
});
