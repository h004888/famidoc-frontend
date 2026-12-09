import fs from 'node:fs';
import path from 'node:path';
import { expect, test } from '@playwright/test';

const FRONTEND_URL = process.env.PLAYWRIGHT_BASE_URL || 'http://localhost:3000';
const EVIDENCE_DIR = path.resolve(process.cwd(), '..', 'logs', 'verify-famidoc', '20261208-google-auth');

test.describe('Google OAuth UI & Callback Flow', () => {
  test.beforeAll(() => {
    fs.mkdirSync(EVIDENCE_DIR, { recursive: true });
  });

  test('GOOG-UI-01: /login renders Google button and initiates /api/v1/auth/google', async ({ page }) => {
    await page.goto(`${FRONTEND_URL}/login`, { waitUntil: 'load' });
    const googleBtn = page.locator('button[data-testid="google-login-button"]:visible');
    await expect(googleBtn).toBeVisible({ timeout: 15000 });
    await page.screenshot({ path: path.join(EVIDENCE_DIR, '01-login-google-button.png'), fullPage: true });

    const [navReq] = await Promise.all([
      page.waitForRequest((req) => req.url().includes('/api/v1/auth/google')),
      googleBtn.click(),
    ]);
    expect(navReq.url()).toContain('/api/v1/auth/google');
    expect(navReq.url()).toContain('origin=');
  });

  test('GOOG-UI-02: /auth/google/callback applies FAMILY session cookies and redirects without update-depth error', async ({ page }) => {
    const consoleErrors: string[] = [];
    page.on('console', (m) => {
      if (m.type() === 'error') consoleErrors.push(m.text());
    });
    // Stub API calls on `/` so the stub JWT doesn't trigger a 401 -> clearAuthSession() during redirect assertion
    await page.route('**/api/v1/**', (route) =>
      route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ success: true, data: null }) }),
    );
    const fragment = new URLSearchParams({
      accessToken: 'eyJhbGciOiJub25lIiwidHlwIjoiSldUIn0.eyJzdWIiOiJnb29nLXVpLTEiLCJleHAiOjQxMDI0NDQ4MDB9.',
      refreshToken: 'rft_test_123',
      role: 'FAMILY_REP',
      user: JSON.stringify({
        id: 'goog-ui-1',
        fullName: 'Nguyễn Văn Google',
        email: 'googletest@gmail.com',
        phone: null,
        avatarUrl: 'https://lh3.googleusercontent.com/a/ACg8oc',
        mustChangePassword: false,
      }),
      redirect: '/',
    });
    await page.goto(`${FRONTEND_URL}/auth/google/callback#${fragment.toString()}`, { waitUntil: 'load' });
    await page.waitForFunction(() => window.location.pathname === '/', null, { timeout: 10000 });
    await page.waitForTimeout(500);

    expect(consoleErrors.filter((e) => e.includes('Maximum update depth'))).toEqual([]);
    const cookies = await page.context().cookies();
    expect(cookies.some((c) => c.name === 'famidoc_role' && c.value === 'FAMILY')).toBe(true);
    expect(cookies.some((c) => c.name === 'famidoc_token' && c.value.length > 10)).toBe(true);
    expect(cookies.some((c) => c.name === 'famidoc_refresh_token' && c.value === 'rft_test_123')).toBe(true);
    await page.screenshot({ path: path.join(EVIDENCE_DIR, '02-google-callback-home.png'), fullPage: true });
  });

  test('GOOG-UI-03: /auth/google/callback blocks non-FAMILY role and shows alert', async ({ page }) => {
    const userPayload = encodeURIComponent(
      JSON.stringify({ id: 'adm-1', fullName: 'Admin', email: 'admin@famidoc.vn' }),
    );
    const hash = `#accessToken=eyJhbGciOiJub25lIiwidHlwIjoiSldUIn0.eyJzdWIiOiJhZG0tMSIsImV4cCI6NDEwMjQ0NDgwMH0.&role=ADMIN&user=${userPayload}&redirect=%2F`;
    await page.goto(`${FRONTEND_URL}/auth/google/callback${hash}`, { waitUntil: 'load' });

    const alert = page.locator('[role="alert"]').filter({ hasText: 'Khách hàng Gia đình' });
    await expect(alert).toBeVisible({ timeout: 5000 });
    await page.screenshot({ path: path.join(EVIDENCE_DIR, '03-google-callback-wrong-role.png'), fullPage: true });
  });
});
