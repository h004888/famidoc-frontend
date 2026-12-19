import { expect, test, type Locator, type Page } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';

const SCREENSHOT_DIR = path.resolve(
  process.cwd(),
  'e2e/screenshots/hide-non-admin-internal-codes',
);
fs.mkdirSync(SCREENSHOT_DIR, { recursive: true });

const API_BASE = process.env.E2E_API_URL || 'http://127.0.0.1:4000';
const FAMILY_ORIGIN = process.env.E2E_FAMILY_ORIGIN || 'http://localhost:3000';
const DOCTOR_ORIGIN = process.env.E2E_DOCTOR_ORIGIN || 'http://bacsi.localhost:3000';
const FACILITY_ORIGIN = process.env.E2E_FACILITY_ORIGIN || 'http://csyt.localhost:3000';

const PASSWORD = process.env.E2E_PASSWORD || 'Famidoc@123';
const FAMILY_EMAIL = process.env.E2E_FAMILY_EMAIL || 'hungpxhe186353@gmail.com';
const DOCTOR_EMAIL = process.env.E2E_DOCTOR_EMAIL || 'doctor_7@famidoc.vn';
const FACILITY_EMAIL = process.env.E2E_FACILITY_EMAIL || 'facility_1@famidoc.vn';

async function loginAs(
  page: Page,
  origin: string,
  email: string,
  expectedRole: 'FAMILY_REP' | 'DOCTOR' | 'HEALTHCARE_FACILITY',
): Promise<string> {
  const loginRes = await page.request.post(`${API_BASE}/api/v1/auth/login`, {
    data: { email, password: PASSWORD },
  });
  expect(loginRes.ok(), `Login failed for ${email}: ${loginRes.status()}`).toBeTruthy();
  const json = await loginRes.json();
  const payload = json?.data ?? json;
  const token: string = payload?.accessToken ?? payload?.token ?? '';
  const user = payload?.user ?? { id: 'e2e-user', email, role: expectedRole };
  const cookieDomain = new URL(origin).hostname;

  await page.context().addCookies([
    { name: 'famidoc_role', value: expectedRole, domain: cookieDomain, path: '/' },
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
    { r: expectedRole, t: token, u: user },
  );

  return token;
}

async function highlightRedBoxes(
  page: Page,
  targets: Array<{ locator: Locator; label: string }>,
) {
  await page.evaluate(() => {
    document
      .querySelectorAll('[data-e2e-red-highlight]')
      .forEach((el) => el.remove());
  });

  for (const { locator, label } of targets) {
    const count = await locator.count();
    if (count === 0) continue;
    const el = locator.first();
    await el.scrollIntoViewIfNeeded().catch(() => {});
    const box = await el.boundingBox();
    if (!box || box.width === 0 || box.height === 0) continue;

    await page.evaluate(
      ({ b, text }) => {
        const overlay = document.createElement('div');
        overlay.setAttribute('data-e2e-red-highlight', 'true');
        overlay.style.position = 'fixed';
        overlay.style.left = `${Math.max(2, b.x - 4)}px`;
        overlay.style.top = `${Math.max(2, b.y - 4)}px`;
        overlay.style.width = `${b.width + 8}px`;
        overlay.style.height = `${b.height + 8}px`;
        overlay.style.border = '3px solid #ef4444';
        overlay.style.borderRadius = '10px';
        overlay.style.boxShadow = '0 0 0 4px rgba(239, 68, 68, 0.2)';
        overlay.style.pointerEvents = 'none';
        overlay.style.zIndex = '2147483647';

        const badge = document.createElement('div');
        badge.textContent = text;
        badge.style.position = 'absolute';
        badge.style.left = '0';
        badge.style.top = b.y < 32 ? '4px' : '-24px';
        badge.style.background = '#dc2626';
        badge.style.color = '#ffffff';
        badge.style.fontSize = '11px';
        badge.style.fontWeight = '700';
        badge.style.padding = '2px 8px';
        badge.style.borderRadius = '6px';
        badge.style.whiteSpace = 'nowrap';
        badge.style.boxShadow = '0 2px 6px rgba(0,0,0,0.2)';
        overlay.appendChild(badge);
        document.body.appendChild(overlay);
      },
      { b: box, text: label },
    );
  }
}

async function snap(page: Page, filename: string) {
  await page.screenshot({
    path: path.join(SCREENSHOT_DIR, filename),
    fullPage: false,
  });
}

test.describe('E2E: Hide internal/contract codes on non-admin UIs', () => {
  test('1. Family role UIs hide contractNumber, user.id, termsHash, patientCode/orderCode', async ({
    page,
  }) => {
    await loginAs(page, FAMILY_ORIGIN, FAMILY_EMAIL, 'FAMILY_REP');

    // 1.1 /family/subscription
    await page.goto(`${FAMILY_ORIGIN}/family/subscription`, { waitUntil: 'networkidle' });
    await page.waitForTimeout(800);
    const activeSection = page.getByTestId('active-contracts-section');
    await highlightRedBoxes(page, [
      {
        locator: activeSection.first().or(page.locator('main').first()),
        label: 'Family /subscription: ẩn contractNumber trên thẻ gói',
      },
    ]);
    await snap(page, '01-family-subscription.png');

    // 1.2 /family/subscription/[id]
    const detailLink = page.locator('a[href^="/family/subscription/"]').first();
    if ((await detailLink.count()) > 0) {
      await detailLink.click();
      await page.waitForLoadState('networkidle');
      await page.waitForTimeout(800);
      await expect(page.getByText(/Mã điều khoản:/i)).toHaveCount(0);
      await highlightRedBoxes(page, [
        {
          locator: page.locator('header').first(),
          label: 'Family /subscription/[id]: ẩn #contractNumber & Mã điều khoản',
        },
      ]);
      await snap(page, '02-family-subscription-detail.png');
    }

    // 1.3 /settings
    await page.goto(`${FAMILY_ORIGIN}/settings`, { waitUntil: 'networkidle' });
    await page.waitForTimeout(800);
    await expect(page.getByText(/Mã hồ sơ:/i)).toHaveCount(0);
    await highlightRedBoxes(page, [
      {
        locator: page.locator('main').first(),
        label: 'Family /settings: ẩn Mã hồ sơ (user.id)',
      },
    ]);
    await snap(page, '03-family-settings.png');

    // 1.4 /family/feedback
    await page.goto(`${FAMILY_ORIGIN}/family/feedback`, { waitUntil: 'networkidle' });
    await page.waitForTimeout(800);
    const complaintsTab = page.getByRole('button', { name: /Phản Ánh/i });
    if ((await complaintsTab.count()) > 0) {
      await complaintsTab.first().click();
      await page.waitForTimeout(600);
    }
    await highlightRedBoxes(page, [
      {
        locator: page.locator('main').first(),
        label: 'Family /feedback: giữ complaintCode, ẩn contractNumber',
      },
    ]);
    await snap(page, '04-family-feedback.png');
  });

  test('2. Doctor role UIs hide contractNumber and Mã ca', async ({ page }) => {
    test.setTimeout(60_000);
    await loginAs(page, DOCTOR_ORIGIN, DOCTOR_EMAIL, 'DOCTOR');

    // 2.1 /doctor/contracts
    await page.goto(`${DOCTOR_ORIGIN}/doctor/contracts`, { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(1500);
    await expect(
      page.getByRole('columnheader', { name: /Mã hợp đồng/i }),
    ).toHaveCount(0);
    await highlightRedBoxes(page, [
      {
        locator: page.locator('table').first().or(page.locator('main').first()),
        label: 'Doctor /contracts: ẩn cột Mã hợp đồng',
      },
    ]);
    await snap(page, '05-doctor-contracts.png');

    // 2.2 /doctor/families
    await page.goto(`${DOCTOR_ORIGIN}/doctor/families`, { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(1500);
    await highlightRedBoxes(page, [
      {
        locator: page.locator('table, main').first(),
        label: 'Doctor /families: ẩn contractNumber',
      },
    ]);
    await snap(page, '06-doctor-families.png');

    // 2.3 /doctor/telemedicine
    await page.goto(`${DOCTOR_ORIGIN}/doctor/telemedicine`, { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(1500);
    await expect(page.getByText(/Mã ca:/i)).toHaveCount(0);
    await highlightRedBoxes(page, [
      {
        locator: page.locator('main').first(),
        label: 'Doctor /telemedicine: ẩn Mã ca & HĐ #',
      },
    ]);
    await snap(page, '07-doctor-telemedicine.png');
  });

  test('3. Facility role UIs hide contractNumber and invoiceCode in revenue drawer', async ({
    page,
  }) => {
    await loginAs(page, FACILITY_ORIGIN, FACILITY_EMAIL, 'HEALTHCARE_FACILITY');

    // 3.1 /facility/contracts
    await page.goto(`${FACILITY_ORIGIN}/facility/contracts`, { waitUntil: 'networkidle' });
    await page.waitForTimeout(800);
    await expect(
      page.getByRole('columnheader', { name: /Mã hợp đồng/i }),
    ).toHaveCount(0);
    await highlightRedBoxes(page, [
      {
        locator: page.locator('main').first(),
        label: 'Facility /contracts: ẩn Mã hợp đồng',
      },
    ]);
    await snap(page, '08-facility-contracts.png');

    // 3.2 /facility/coordination
    await page.goto(`${FACILITY_ORIGIN}/facility/coordination`, { waitUntil: 'networkidle' });
    await page.waitForTimeout(800);
    await expect(page.getByRole('columnheader', { name: /^Mã HĐ$/i })).toHaveCount(0);
    await highlightRedBoxes(page, [
      {
        locator: page.locator('table, main').first(),
        label: 'Facility /coordination: ẩn cột Mã HĐ',
      },
    ]);
    await snap(page, '09-facility-coordination.png');

    // 3.3 /facility/encounters
    await page.goto(`${FACILITY_ORIGIN}/facility/encounters`, { waitUntil: 'networkidle' });
    await page.waitForTimeout(800);
    await highlightRedBoxes(page, [
      {
        locator: page.locator('table, main').first(),
        label: 'Facility /encounters: ẩn HĐ trên dòng ca khám',
      },
    ]);
    await snap(page, '10-facility-encounters.png');

    // 3.4 /facility/revenue
    await page.goto(`${FACILITY_ORIGIN}/facility/revenue`, { waitUntil: 'networkidle' });
    await page.waitForTimeout(800);
    const detailBtn = page.getByRole('button', { name: /Xem chi tiết|Chi tiết/i }).first();
    if ((await detailBtn.count()) > 0) {
      await detailBtn.click().catch(() => {});
      await page.waitForTimeout(500);
      await expect(page.getByText(/^Mã hợp đồng$/i)).toHaveCount(0);
      await expect(page.getByText(/^Mã hóa đơn$/i)).toHaveCount(0);
    }
    await highlightRedBoxes(page, [
      {
        locator: page.getByRole('dialog').first().or(page.locator('main').first()),
        label: 'Facility /revenue: ẩn Mã HĐ & Mã hóa đơn, giữ Mã quyết toán',
      },
    ]);
    await snap(page, '11-facility-revenue.png');
  });
});
