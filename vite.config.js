import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import path from 'node:path';
import { createRequire } from 'node:module';
const backend = 'http://127.0.0.1:17900';
const { version } = createRequire(import.meta.url)('./package.json');
export default defineConfig({
  root: 'web',
  plugins: [react(), tailwindcss()],
  define: { __APP_VERSION__: JSON.stringify(version) },
  resolve: { alias: { '@': path.resolve('web/src') } },
  build: { outDir: '../dist', emptyOutDir: true },
  server: {
    proxy: {
      '/ad-videos': { target: backend, changeOrigin: true },
      '/social-assets': { target: backend, changeOrigin: true },
      '/notification-fonts': { target: backend, changeOrigin: true },
      '/notification-assets': { target: backend, changeOrigin: true },
      '/api': {
        target: backend,
        changeOrigin: true,
        configure(proxy) {
          proxy.on('proxyReq', (request, incoming) => {
            if (incoming.headers.origin) request.setHeader('Origin', backend);
          });
        },
      },
    },
  },
});
