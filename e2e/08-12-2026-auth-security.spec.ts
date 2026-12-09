import { expect, test } from '@playwright/test';

const FRONTEND_URL = process.env.PLAYWRIGHT_BASE_URL || 'http://localhost:3000';

test.describe('Authentication UI Security & Validation', () => {
  test('AUTH-UI-01: /login empty validation and invalid credentials show alert', async ({ page }) => {
    await page.goto(`${FRONTEND_URL}/login`, { waitUntil: 'load' });
    const form = page.locator('form[data-purpose="login-form"]:visible');
    await form.locator('#login-email').waitFor({ state: 'visible', timeout: 15000 });

    await form.locator('button[type="submit"]').click();
    const alerts = form.locator('[role="alert"]');
    await expect(alerts.first()).toBeVisible();

    await form.locator('#login-email').fill('ui-invalid@famidoc.invalid');
    await form.locator('#login-password').fill('WrongPassword@123');
    await form.locator('button[type="submit"]').click();
    await expect(alerts.first()).toContainText('không chính xác');
  });

  test('AUTH-UI-02: /register rejects password without lowercase or special character', async ({ page }) => {
    await page.goto(`${FRONTEND_URL}/register`, { waitUntil: 'load' });
    const pwdInput = page.locator('input[type="password"]').first();
    await pwdInput.waitFor({ state: 'visible', timeout: 15000 });

    // Password has uppercase + digit + length 8, but NO lowercase and NO special char
    await pwdInput.fill('ABCDEF12');
    const confirmInput = page.locator('input[type="password"]').nth(1);
    if (await confirmInput.isVisible().catch(() => false)) {
      await confirmInput.fill('ABCDEF12');
    }
    const submitBtn = page.locator('form button[type="submit"]').first();
    await submitBtn.click();

    await expect(page.locator('form [role="alert"]').filter({ hasText: /chữ thường|ký tự đặc biệt/i }).first()).toBeVisible({ timeout: 5000 });
  });

  test('AUTH-UI-03: admin.localhost/admin redirects unauthenticated to /login?redirect=%2Fadmin', async ({ page }) => {
    const parsed = new URL(FRONTEND_URL);
    const adminOrigin = `${parsed.protocol}//admin.${parsed.host}`;
    await page.goto(`${adminOrigin}/admin`, { waitUntil: 'load' });
    await page.waitForURL('**/login?redirect=%2Fadmin', { timeout: 10000 });
    await expect(page.getByRole('heading', { level: 1, name: 'Đăng nhập Quản trị viên' })).toBeVisible();
  });

  test('AUTH-UI-04: logout clears session cookies and redirects to /login (never /family)', async ({ page }) => {
    await page.route('**/api/v1/auth/logout', (route) =>
      route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ success: true }) }),
    );
    await page.route('**/api/v1/contracts/family/gate-status', (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ success: true, data: { state: 'PRE_ACTIVATION', hasActiveContract: false } }),
      }),
    );

    const fragment = new URLSearchParams({
      accessToken: 'eyJhbGciOiJub25lIiwidHlwIjoiSldUIn0.eyJzdWIiOiJnb29nLWxvZ291dCIsImV4cCI6NDEwMjQ0NDgwMH0.',
      refreshToken: 'rft_logout_test',
      role: 'FAMILY_REP',
      user: JSON.stringify({ id: 'goog-logout', fullName: 'Logout Tester', email: 'logout@gmail.com', phone: null }),
      redirect: '/',
    });
    await page.goto(`${FRONTEND_URL}/auth/google/callback#${fragment.toString()}`, { waitUntil: 'load' });
    await page.waitForFunction(() => window.location.pathname === '/', null, { timeout: 10000 });

    const userBtn = page.locator('header button').filter({ hasText: 'Logout Tester' }).first();
    await userBtn.waitFor({ state: 'visible', timeout: 10000 });
    await userBtn.click();

    await page.getByRole('menuitem', { name: 'Đăng xuất' }).click();
    await page.waitForFunction(() => window.location.pathname === '/login', null, { timeout: 10000 });
    expect(new URL(page.url()).pathname).toBe('/login');

    const cookies = await page.context().cookies();
    expect(cookies.some((c) => c.name === 'famidoc_token' || c.name === 'famidoc_role' || c.name === 'famidoc_refresh_token')).toBe(false);
  });
});
