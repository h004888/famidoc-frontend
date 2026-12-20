import { expect, test, type Locator, type Page } from '@playwright/test';
import * as fs from 'node:fs';
import * as path from 'node:path';

const ADMIN_ORIGIN = process.env.E2E_ADMIN_ORIGIN || 'http://admin.localhost:3000';
const PUBLIC_ORIGIN = process.env.PLAYWRIGHT_BASE_URL || 'http://127.0.0.1:3000';
const API_BASE = process.env.E2E_API_URL || 'http://127.0.0.1:4000';
const ADMIN_EMAIL = process.env.E2E_ADMIN_EMAIL || 'admin@demo.famidoc.invalid';
const ADMIN_PASSWORD = process.env.E2E_ADMIN_PASSWORD || 'Famidoc@123';

const SCREENSHOT_DIR = path.resolve(
  __dirname,
  'screenshots/allow-non-zero-base-tier-surcharge',
);

test.use({
  viewport: { width: 1440, height: 900 },
  video: { mode: 'on', size: { width: 1440, height: 900 } },
});

async function getAdminToken(page: Page): Promise<{ token: string; user: Record<string, unknown> }> {
  const loginRes = await page.request.post(`${API_BASE}/api/v1/auth/login`, {
    data: { email: ADMIN_EMAIL, password: ADMIN_PASSWORD },
  });
  expect(loginRes.ok()).toBeTruthy();
  const json = await loginRes.json();
  const payload = json?.data ?? json;
  const token: string = payload?.accessToken ?? payload?.token ?? '';
  expect(token.length).toBeGreaterThan(10);
  const user = payload?.user ?? { id: 'e2e-admin', email: ADMIN_EMAIL, role: 'ADMIN' };
  return { token, user };
}

async function loginAsAdmin(page: Page, token: string, user: Record<string, unknown>) {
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

/** Khoanh vùng màu đỏ quanh các locator đã thay đổi và chụp ảnh full-page. */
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
    if ((await loc.count()) === 0) continue;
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
        tag.style.top = `${Math.max(0, rect.y + scrollY - 22)}px`;
        tag.style.background = '#ef4444';
        tag.style.color = '#ffffff';
        tag.style.fontSize = '11px';
        tag.style.fontWeight = '700';
        tag.style.padding = '2px 6px';
        tag.style.borderRadius = '4px';
        tag.style.whiteSpace = 'nowrap';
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

test.describe('Allow Non-Zero Base Tier Surcharge — Live E2E', () => {
  test('Admin mở khóa & lưu phụ thu > 0 đ cho mức cơ bản, cảnh báo vàng, và Family UI hiển thị đúng', async ({
    page,
  }) => {
    const { token, user } = await getAdminToken(page);
    await loginAsAdmin(page, token, user);

    // Lưu lại chính sách gốc để khôi phục sau khi test xong
    const adminPolicyRes = await page.request.get(`${API_BASE}/api/v1/admin/pricing-policy`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    expect(adminPolicyRes.ok()).toBeTruthy();
    const adminPolicyJson = await adminPolicyRes.json();
    const originalActive = (adminPolicyJson?.data ?? adminPolicyJson)?.active;
    expect(originalActive).toBeTruthy();

    try {
      // 1. Mở trang Admin Pricing Policy
      await page.goto(`${ADMIN_ORIGIN}/admin/pricing-policy`, {
        waitUntil: 'networkidle',
      });
      await expect(page.getByTestId('admin-pricing-policy-view')).toBeVisible({
        timeout: 15_000,
      });

      const baseFacilityHome = page.getByLabel(
        /Phòng khám thông thường – phụ thu mỗi lượt khám tại nhà/i,
      );
      const baseDoctorVideo = page.getByLabel(
        /Bác sĩ đa khoa \(BS\) – phụ thu mỗi lượt tư vấn video/i,
      );

      await expect(baseFacilityHome).toBeEnabled();
      await expect(baseDoctorVideo).toBeEnabled();

      // 2. Nhập giá > 0 đ cho cả 2 hạng cơ bản để kích hoạt cảnh báo không có dòng 0 đ
      await baseFacilityHome.fill('30000');
      await baseDoctorVideo.fill('20000');

      const facilityZeroWarning = page.getByText(/Không có hạng CSYT nào ở mức 0 đ/);
      const doctorZeroWarning = page.getByText(/Không có nhóm bác sĩ nào ở mức 0 đ/);
      await expect(facilityZeroWarning).toBeVisible();
      await expect(doctorZeroWarning).toBeVisible();

      const saveBtn = page.getByRole('button', { name: 'Lưu phiên bản mới' });
      await expect(saveBtn).toBeEnabled();

      await captureWithRedBoxes(page, '01-admin-unlocked-base-and-warnings.png', [
        { locator: baseFacilityHome, label: 'Mở khóa CSYT cơ bản (30.000đ)' },
        { locator: baseDoctorVideo, label: 'Mở khóa BS cơ bản (20.000đ)' },
        { locator: facilityZeroWarning, label: 'Cảnh báo vàng không có mức 0đ' },
      ]);

      // 3. Lưu phiên bản mới và reload để xác nhận persist từ DB
      await saveBtn.click();
      await expect(page.getByText(/Đã lưu chính sách giá phiên bản/)).toBeVisible({
        timeout: 10_000,
      });

      await page.reload({ waitUntil: 'networkidle' });
      await expect(
        page.getByLabel(/Phòng khám thông thường – phụ thu mỗi lượt khám tại nhà/i),
      ).toHaveValue('30.000');
      await expect(
        page.getByLabel(/Bác sĩ đa khoa \(BS\) – phụ thu mỗi lượt tư vấn video/i),
      ).toHaveValue('20.000');

      await captureWithRedBoxes(page, '02-admin-saved-after-reload.png', [
        {
          locator: page.getByLabel(
            /Phòng khám thông thường – phụ thu mỗi lượt khám tại nhà/i,
          ),
          label: 'Đã lưu 30.000đ sau reload',
        },
        {
          locator: page.getByLabel(
            /Bác sĩ đa khoa \(BS\) – phụ thu mỗi lượt tư vấn video/i,
          ),
          label: 'Đã lưu 20.000đ sau reload',
        },
        {
          locator: page.getByText(/Đang áp dụng: phiên bản/),
          label: 'Phiên bản mới đã publish',
        },
      ]);

      // 4. Mở trang Family Matching Wizard để kiểm tra PricingTierPicker hiển thị phụ thu thực tế
      await page.goto(`${PUBLIC_ORIGIN}/doctors/matching`, {
        waitUntil: 'networkidle',
      });
      const picker = page.getByTestId('pricing-tier-picker');
      await expect(picker).toBeVisible({ timeout: 15_000 });

      const estimate = page.getByTestId('pricing-tier-estimate');
      await expect(picker).toContainText('+30.000đ/lượt tại nhà');
      await expect(picker).toContainText('+20.000đ/lượt video');
      await expect(estimate).not.toContainText(/không phụ thu hạng/i);

      const standardClinicOption = picker.locator('label', {
        hasText: 'Phòng khám thông thường',
      });
      const basicDoctorOption = picker.locator('label', {
        hasText: 'Bác sĩ đa khoa',
      });

      await expect(standardClinicOption).not.toContainText('Mức cơ bản');
      await expect(basicDoctorOption).not.toContainText('Mức cơ bản');

      await captureWithRedBoxes(page, '03-family-matching-non-zero-base-picker.png', [
        { locator: standardClinicOption, label: 'CSYT cơ bản hiện +30.000đ (không gắn Mức cơ bản)' },
        { locator: basicDoctorOption, label: 'BS cơ bản hiện +20.000đ (không gắn Mức cơ bản)' },
        { locator: estimate, label: 'Tổng ước tính cộng phụ thu thực tế' },
      ]);
    } finally {
      // Khôi phục lại chính sách giá ban đầu để giữ sạch dữ liệu DB
      await page.request.post(`${API_BASE}/api/v1/admin/pricing-policy`, {
        headers: { Authorization: `Bearer ${token}` },
        data: {
          facilityTierSurcharges: originalActive.facilityTierSurcharges,
          doctorGroupSurcharges: originalActive.doctorGroupSurcharges,
          note: 'Restore after E2E test',
        },
      });
    }
  });
});
