import { defineConfig, devices } from '@playwright/test';

/**
 * E2E hồ sơ bác sĩ/CSYT trên môi trường test riêng (DB `*_test`).
 * Cần sẵn: backend ở E2E_API_URL, frontend (build với NEXT_PUBLIC_API_URL đó) ở cổng
 * E2E_WEB_PORT, và đã chạy `famidoc-backend/test/seed-profile-e2e.js`.
 */
export default defineConfig({
  testDir: './e2e',
  testMatch: 'profile-editing.spec.ts',
  workers: 1,
  timeout: 180_000,
  expect: { timeout: 20_000 },
  reporter: [['list']],
  use: {
    ...devices['Desktop Chrome'],
    // Dùng trình duyệt đã cài trên máy; đặt E2E_BROWSER_CHANNEL= để dùng bản của Playwright.
    channel: process.env.E2E_BROWSER_CHANNEL ?? 'chrome',
    screenshot: 'only-on-failure',
    trace: 'retain-on-failure',
  },
});
