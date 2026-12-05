import { defineConfig, devices } from '@playwright/test';

/**
 * E2E chạy với SERVER THẬT (.NET + PostgreSQL) và bản production của client (`vite preview`,
 * proxy `/api` + `/hubs` tới API theo `vite.config.ts`) ở hai khung: desktop 1440 × 900 và điện thoại dọc 360px.
 *
 * `webServer` tự khởi động cả hai nếu chưa chạy (`reuseExistingServer`): API cần Docker cho
 * PostgreSQL (`docker compose up -d --wait`), sẵn sàng khi `GET /api/health` trả 200.
 * Quy ước tên tệp: `*.desktop.spec.ts` chỉ chạy ở project desktop, `*.mobile.spec.ts` chỉ ở
 * mobile-360, còn lại chạy ở cả hai.
 */
const API_URL = process.env.TCH_API_URL ?? 'http://localhost:5080';
const CLIENT_URL = 'http://localhost:4173';

export default defineConfig({
  testDir: './e2e',
  timeout: 120_000,
  expect: { timeout: 10_000 },
  fullyParallel: true,
  workers: 4,
  retries: 0,
  reporter: [['list']],
  use: {
    baseURL: CLIENT_URL,
    trace: 'retain-on-failure',
  },
  webServer: [
    {
      command: 'docker compose up -d --wait && TestClock__Enabled=true dotnet run --project server/src/TramCongHuong.Api',
      url: `${API_URL}/api/health`,
      reuseExistingServer: true,
      timeout: 240_000,
    },
    {
      // `vite build` (không kèm tsc): typecheck là bước riêng của `npm run check`.
      command: 'npx vite build && npx vite preview',
      url: CLIENT_URL,
      reuseExistingServer: true,
      timeout: 180_000,
    },
  ],
  projects: [
    {
      name: 'desktop',
      testIgnore: /\.mobile\.spec\.ts$/,
      // Mốc kiểm tra desktop của đặc tả giao diện (docs/DAC-TA-GIAO-DIEN.md, mục 2.8): 1440 × 900.
      use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 } },
    },
    {
      name: 'mobile-360',
      testIgnore: /\.desktop\.spec\.ts$/,
      use: {
        ...devices['Desktop Chrome'],
        viewport: { width: 360, height: 740 },
        hasTouch: true,
        isMobile: false,
      },
    },
  ],
});
