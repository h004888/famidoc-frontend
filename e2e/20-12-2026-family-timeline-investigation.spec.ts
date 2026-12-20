import { expect, test, type Page } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';

const SCREENSHOT_DIR = path.resolve(
  process.cwd(),
  'e2e/screenshots/doctor-ui-feedback-fixes',
);
fs.mkdirSync(SCREENSHOT_DIR, { recursive: true });

const API_BASE = process.env.E2E_API_URL || 'http://127.0.0.1:4000';
const FAMILY_ORIGIN = process.env.E2E_FAMILY_ORIGIN || 'http://localhost:3000';
const FAMILY_EMAIL = 'hungpxhe186353@gmail.com';
const PASSWORD = process.env.E2E_PASSWORD || 'Famidoc@123';

async function loginAsFamily(page: Page) {
  const loginRes = await page.request.post(`${API_BASE}/api/v1/auth/login`, {
    data: { email: FAMILY_EMAIL, password: PASSWORD },
  });
  expect(loginRes.ok(), `Login failed: ${loginRes.status()}`).toBeTruthy();
  const json = await loginRes.json();
  const payload = json?.data ?? json;
  const token: string = payload?.accessToken ?? payload?.token ?? '';
  const user = payload?.user ?? { id: 'e2e-family', email: FAMILY_EMAIL, role: 'FAMILY_REP' };
  const cookieDomain = new URL(FAMILY_ORIGIN).hostname;

  await page.context().addCookies([
    { name: 'famidoc_role', value: 'FAMILY_REP', domain: cookieDomain, path: '/' },
    { name: 'famidoc_token', value: token, domain: cookieDomain, path: '/' },
    {
      name: 'famidoc_user',
      value: encodeURIComponent(JSON.stringify(user)),
      domain: cookieDomain,
      path: '/',
    },
  ]);

  await page.addInitScript(
    ({ r, t, u }) => {
      window.localStorage.setItem('famidoc_role', r);
      window.localStorage.setItem('famidoc_token', t);
      window.localStorage.setItem('famidoc_user', JSON.stringify(u));
    },
    { r: 'FAMILY_REP', t: token, u: user },
  );
}

test('Family medical-book timeline investigation', async ({ page }) => {
  test.setTimeout(60_000);
  await loginAsFamily(page);
  await page.goto(`${FAMILY_ORIGIN}/family/medical-book`, {
    waitUntil: 'domcontentloaded',
  });

  // Mở chế độ Dòng thời gian (button "Dòng thời gian")
  const timelineBtn = page.getByRole('button', { name: 'Dòng thời gian' });
  await expect(timelineBtn).toBeVisible({ timeout: 15_000 });
  await timelineBtn.click();

  const viewDetailBtn = page.getByRole('button', { name: 'Xem chi tiết' }).first();
  await expect(viewDetailBtn).toBeVisible({ timeout: 15_000 });
  await page.screenshot({
    path: path.join(SCREENSHOT_DIR, '08-family-timeline-list.png'),
  });

  await viewDetailBtn.click();
  await page.waitForLoadState('networkidle', { timeout: 15_000 }).catch(() => {});
  await page.waitForTimeout(1500);
  await page.screenshot({
    path: path.join(SCREENSHOT_DIR, '09-family-timeline-detail-page.png'),
  });
});
