import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import stageDesktop from './scripts/postcss-stage-desktop.ts';

// Client build ra bản tĩnh (dist/). Khi dev/preview, /api và /hubs được proxy tới server .NET.
const backend = process.env.TCH_API_URL ?? 'http://localhost:5080';
const backendProxy = {
  '/api': { target: backend, changeOrigin: true },
  '/hubs': { target: backend, changeOrigin: true, ws: true },
};

export default defineConfig({
  plugins: [react()],
  // Ép bố cục desktop cho lớp trang của cửa sổ game (`.stage-page`); không đổi gì ngoài lớp đó.
  css: { postcss: { plugins: [stageDesktop()] } },
  server: { port: 5173, strictPort: false, proxy: backendProxy },
  preview: { port: 4173, strictPort: true, proxy: backendProxy },
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts', 'tests/**/*.test.ts'],
    exclude: ['e2e/**', 'node_modules/**', 'dist/**'],
  },
});
