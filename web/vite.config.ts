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
