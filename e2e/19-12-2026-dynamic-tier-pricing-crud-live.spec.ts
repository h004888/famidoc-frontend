import { expect, test, type Locator, type Page } from '@playwright/test';
import * as fs from 'node:fs';
import * as path from 'node:path';

const ADMIN_ORIGIN = process.env.E2E_ADMIN_ORIGIN || 'http://admin.localhost:3000';
const API_BASE = process.env.E2E_API_URL || 'http://127.0.0.1:4000';
const ADMIN_EMAIL = process.env.E2E_ADMIN_EMAIL || 'admin@demo.famidoc.invalid';
const ADMIN_PASSWORD = process.env.E2E_ADMIN_PASSWORD || 'Famidoc@123';

const SCREENSHOT_DIR = path.resolve(
  __dirname,
  'screenshots/dynamic-tier-pricing-crud',
);

async function loginAsAdmin(page: Page) {
  const loginRes = await page.request.post(`${API_BASE}/api/v1/auth/login`, {
    data: { email: ADMIN_EMAIL, password: ADMIN_PASSWORD },
  });
  expect(loginRes.ok()).toBeTruthy();
  const json = await loginRes.json();
  const payload = json?.data ?? json;
  const token: string = payload?.accessToken ?? payload?.token ?? '';
  expect(token.length).toBeGreaterThan(10);
  const user = payload?.user ?? { id: 'e2e-admin', email: ADMIN_EMAIL, role: 'ADMIN' };
  const cookieDomain = new URL(ADMIN_ORIGIN).hostname;

  await page.context().addCookies([
    { name: 'famidoc_role', value: 'ADMIN', domain: cookieDomain, path: '/' },
    { name: 'famidoc_token', value: token, domain: cookieDomain, path: '/' },
    {
      name: 'famidoc_user',
      value: encodeURIComponent(JSON.stringify(user)),
      domain: cookieDomain,
      path: '/',
    },
  ]);

  await page.addInitScript(
    ({ t, u, r }) => {
      window.localStorage.setItem('famidoc_role', r);
      window.localStorage.setItem('famidoc_token', t);
      window.localStorage.setItem('famidoc_user', JSON.stringify(u));
    },
    { t: token, u: user, r: 'ADMIN' },
  );
}

/** Draw red highlight boxes around Playwright Locators, capture screenshot, then clean up overlays. */
async function captureWithRedBoxes(
  page: Page,
  filename: string,
  targets: Array<{ locator: Locator; label?: string }>,
) {
  fs.mkdirSync(SCREENSHOT_DIR, { recursive: true });
  const boxes: Array<{
    x: number;
    y: number;
    width: number;
    height: number;
    label?: string;
  }> = [];
  for (const t of targets) {
    const loc = t.locator.first();
    await loc.scrollIntoViewIfNeeded();
    const box = await loc.boundingBox();
    if (box) {
      boxes.push({ ...box, label: t.label });
    }
  }

  await page.evaluate((items) => {
    const container = document.createElement('div');
    container.id = 'e2e-redbox-overlay';
    container.style.position = 'absolute';
    container.style.inset = '0';
    container.style.pointerEvents = 'none';
    container.style.zIndex = '99999';
    document.body.appendChild(container);

    const scrollX = window.scrollX;
    const scrollY = window.scrollY;

    for (const rect of items) {
      const box = document.createElement('div');
      box.style.position = 'absolute';
      box.style.left = `${Math.max(0, rect.x + scrollX - 4)}px`;
      box.style.top = `${Math.max(0, rect.y + scrollY - 4)}px`;
      box.style.width = `${rect.width + 8}px`;
      box.style.height = `${rect.height + 8}px`;
      box.style.border = '3px solid #ef4444';
      box.style.borderRadius = '8px';
      box.style.boxShadow = '0 0 0 2px rgba(239, 68, 68, 0.25)';
      container.appendChild(box);

      if (rect.label) {
        const tag = document.createElement('span');
        tag.textContent = rect.label;
        tag.style.position = 'absolute';
        tag.style.left = `${Math.max(0, rect.x + scrollX - 4)}px`;
        tag.style.top = `${Math.max(0, rect.y + scrollY - 24)}px`;
        tag.style.background = '#ef4444';
        tag.style.color = '#ffffff';
        tag.style.fontSize = '11px';
        tag.style.fontWeight = '700';
        tag.style.padding = '2px 6px';
        tag.style.borderRadius = '4px';
        container.appendChild(tag);
      }
    }
  }, boxes);

  await page.screenshot({
    path: path.join(SCREENSHOT_DIR, filename),
    fullPage: true,
  });

  await page.evaluate(() => {
    document.getElementById('e2e-redbox-overlay')?.remove();
  });
}

test.describe('Dynamic Tier Pricing CRUD Live E2E', () => {
  test('Admin CRUD bậc giá CSYT, hạng chi tiết, nhóm giá BS và đồng bộ Tab Bảng phụ thu', async ({
    page,
  }) => {
    await loginAsAdmin(page);
    await page.setViewportSize({ width: 1440, height: 960 });
    await page.goto(`${ADMIN_ORIGIN}/admin/pricing-policy`, {
      waitUntil: 'networkidle',
    });

    // 1. Verify Tab 1 & 3-tab navigation
    await expect(page.getByTestId('admin-pricing-policy-view')).toBeVisible();
    await expect(page.getByRole('tab', { name: 'Bảng phụ thu' })).toBeVisible();
    await expect(page.getByRole('tab', { name: 'Phân hạng CSYT' })).toBeVisible();
    await expect(page.getByRole('tab', { name: /Phân hạng & Trình độ BS/ })).toBeVisible();

    await captureWithRedBoxes(page, '01-tab1-surcharges.png', [
      { locator: page.getByRole('tablist'), label: '3 Tabs mới' },
      {
        locator: page.getByRole('button', { name: /Quản lý hạng CSYT/i }),
        label: 'Điều hướng CRUD CSYT',
      },
    ]);

    // 2. Switch to Tab 2 (Phân hạng CSYT) & verify isBase protection + Create Tier + Create Catalog
    await page.getByRole('tab', { name: 'Phân hạng CSYT' }).click();
    await expect(page.getByText('Bậc giá CSYT (nhóm tính phụ thu)')).toBeVisible();
    await expect(page.getByLabel('Xóa Phòng khám thông thường')).toHaveCount(0);

    // Create new FacilityPricingTier: E2E_INTL_HOSP
    await page.getByRole('button', { name: /Thêm bậc CSYT/i }).click();
    await page.getByLabel(/Mã bậc giá/i).fill('E2E_INTL_HOSP');
    await page.getByLabel(/Tên hiển thị/i).fill('Bệnh viện Quốc tế E2E');
    await page.getByRole('button', { name: 'Tạo mới' }).click();
    await expect(page.getByText('Bệnh viện Quốc tế E2E')).toBeVisible();

    // Create new FacilityTierCatalog: E2E_CAT_INTL mapped to E2E_INTL_HOSP
    await page.getByRole('button', { name: /Thêm hạng chi tiết/i }).click();
    await page.getByLabel(/Mã hạng chi tiết/i).fill('E2E_CAT_INTL');
    await page.getByLabel(/Tên hạng \(VI\)/i).fill('Phòng khám Quốc tế E2E');
    await page.getByRole('combobox', { name: /Thuộc bậc giá CSYT/i }).click();
    await page.getByRole('option', { name: 'Bệnh viện Quốc tế E2E' }).click();
    await page.getByRole('button', { name: 'Tạo mới' }).click();
    await expect(page.getByText('Phòng khám Quốc tế E2E')).toBeVisible();

    await captureWithRedBoxes(page, '02-tab2-facility-tiers-crud.png', [
      {
        locator: page.locator('tr', { hasText: 'E2E_INTL_HOSP' }),
        label: 'Bậc giá CSYT mới',
      },
      {
        locator: page.locator('tr', { hasText: 'E2E_CAT_INTL' }),
        label: 'Hạng chi tiết mới',
      },
    ]);

    // 3. Switch back to Tab 1 -> verify E2E_INTL_HOSP dynamically appears!
    await page.getByRole('tab', { name: 'Bảng phụ thu' }).click();
    const newTierInput = page.getByLabel(
      'Bệnh viện Quốc tế E2E – phụ thu mỗi lượt khám tại nhà',
    );
    await expect(newTierInput).toBeVisible();

    await captureWithRedBoxes(page, '03-tab1-dynamic-new-tier.png', [
      {
        locator: newTierInput,
        label: 'Tự động đồng bộ bậc mới (0đ)',
      },
    ]);

    // 4. Switch to Tab 3 (Phân hạng & Trình độ BS) -> Create DoctorPricingGroup E2E_GRP_4
    await page.getByRole('tab', { name: /Phân hạng & Trình độ BS/ }).click();
    await expect(page.getByText('Nhóm giá trình độ bác sĩ')).toBeVisible();
    await page.getByRole('button', { name: /Thêm nhóm giá BS/i }).click();
    await page.getByLabel(/Mã nhóm giá/i).fill('E2E_GRP_4');
    await page.getByLabel(/Tên hiển thị/i).fill('Chuyên gia đầu ngành E2E');
    await page.getByRole('button', { name: 'Tạo mới' }).click();
    await expect(page.getByText('Chuyên gia đầu ngành E2E')).toBeVisible();

    await captureWithRedBoxes(page, '04-tab3-doctor-tiers-crud.png', [
      {
        locator: page.locator('tr', { hasText: 'E2E_GRP_4' }),
        label: 'Nhóm giá BS mới (rankOrder)',
      },
      {
        locator: page.getByRole('tab', { name: /Học vị/i }),
        label: '3 sub-tab danh mục BS',
      },
    ]);

    // 5. Cleanup test records (Delete via UI AlertDialog)
    await page.getByLabel('Xóa Chuyên gia đầu ngành E2E').click();
    await page.getByRole('button', { name: 'Xác nhận' }).click();
    await expect(page.getByText('Chuyên gia đầu ngành E2E')).toHaveCount(0);

    await page.getByRole('tab', { name: 'Phân hạng CSYT' }).click();
    await page.getByLabel('Xóa Phòng khám Quốc tế E2E').click();
    await page.getByRole('button', { name: 'Xác nhận' }).click();
    await expect(page.getByText('Phòng khám Quốc tế E2E')).toHaveCount(0);

    await page.getByLabel('Xóa Bệnh viện Quốc tế E2E').click();
    await page.getByRole('button', { name: 'Xác nhận' }).click();
    await expect(page.getByText('Bệnh viện Quốc tế E2E')).toHaveCount(0);
  });
});
