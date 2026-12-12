import { expect, test, type Page } from '@playwright/test';

const ADMIN_ORIGIN = process.env.E2E_ADMIN_ORIGIN || 'http://admin.localhost:3000';
const API_BASE = process.env.E2E_API_URL || 'http://127.0.0.1:4000';
const ADMIN_EMAIL = process.env.E2E_ADMIN_EMAIL || 'admin@demo.famidoc.invalid';
const ADMIN_PASSWORD = process.env.E2E_ADMIN_PASSWORD || 'Famidoc@123';

async function loginAsAdmin(page: Page) {
  const loginRes = await page.request.post(`${API_BASE}/api/v1/auth/login`, {
    data: { email: ADMIN_EMAIL, password: ADMIN_PASSWORD },
  });
  expect(loginRes.ok()).toBeTruthy();
  const json = await loginRes.json();
  const payload = json?.data ?? json;
  const token: string = payload?.accessToken ?? payload?.token ?? '';
  const user = payload?.user ?? {
    id: 'admin-e2e',
    email: ADMIN_EMAIL,
    role: 'ADMIN',
  };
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
    ({ t, u }) => {
      window.localStorage.setItem('famidoc_role', 'ADMIN');
      window.localStorage.setItem('famidoc_token', t);
      window.localStorage.setItem('famidoc_user', JSON.stringify(u));
    },
    { t: token, u: user },
  );
}

test.describe('Live E2E (FE 3000 + BE 4000): Tạo CSYT -> Menu thao tác ⋮ -> Hủy/Xóa & Chi tiết HĐ B2B', () => {
  test.beforeEach(async ({ page }) => {
    await loginAsAdmin(page);
  });

  test('[LIVE-E2E-01] Tạo CSYT thật qua UI -> mở menu ⋮ -> Hủy/Xóa CSYT thật trên DB @P0', async ({
    page,
  }) => {
    const runId = Date.now().toString().slice(-7);
    const facilityName = `Phòng khám Live E2E ${runId}`;
    const email = `live.e2e.${runId}@test.famidoc.vn`;
    const phone = `096${runId}`;

    await page.goto(`${ADMIN_ORIGIN}/admin/facilities?onboardingStatus=ALL&sort=NEWEST`);
    await expect(
      page.getByRole('heading', { level: 1, name: 'Quản trị & Thẩm định Cơ sở Y tế' }),
    ).toBeVisible();

    await test.step('Mở modal Tạo CSYT và tạo thật vào BE 4000', async () => {
      await page.getByRole('button', { name: /Tạo CSYT|Tạo Cơ sở Y tế mới/i }).first().click();
      const dialog = page.getByRole('dialog', { name: 'Tạo tài khoản Cơ sở Y tế mới' });
      await expect(dialog).toBeVisible();
      await expect(dialog.getByRole('combobox')).toBeEnabled();

      await dialog.getByLabel(/^Tên Cơ sở Y tế/i).fill(facilityName);
      await dialog.getByLabel(/^Tỉnh \/ Thành phố/i).selectOption('Thành phố Hà Nội');
      await dialog.getByLabel(/^Phường \/ Xã/i).selectOption('Phường Bạch Mai');
      await dialog.getByLabel(/^Địa chỉ cụ thể/i).fill('10 Phố Huế');
      await dialog.getByLabel(/^Người đại diện/i).fill('TS.BS Nguyễn Văn Live');
      await dialog.getByLabel(/^Email liên hệ/i).fill(email);
      await dialog.getByLabel(/^Số di động người đại diện/i).fill(phone);

      const createResPromise = page.waitForResponse(
        (r) => r.url().includes('/api/v1/admin/facilities') && r.request().method() === 'POST',
      );
      await dialog.getByRole('button', { name: 'Khởi tạo & Gửi Email' }).click();
      const createRes = await createResPromise;
      expect(createRes.status()).toBe(201);

      const failedHeading = dialog.getByText(
        'Đã tạo tài khoản nhưng chưa gửi được email đăng nhập',
      );
      if (await failedHeading.isVisible().catch(() => false)) {
        await dialog.getByRole('button', { name: 'Đóng' }).click();
      }
      await expect(dialog).toBeHidden();
    });

    await test.step('Tìm CSYT vừa tạo trên danh sách, mở menu ⋮ và Hủy/Xóa vĩnh viễn', async () => {
      const searchBox = page.getByRole('textbox', { name: 'Tìm kiếm cơ sở y tế' });
      const searchResPromise = page.waitForResponse(
        (r) =>
          r.url().includes('/api/v1/admin/facilities') &&
          r.url().includes('search=') &&
          r.request().method() === 'GET',
      );
      await searchBox.fill(facilityName);
      await searchResPromise;
      await expect(page.getByRole('table').getByText(facilityName)).toBeVisible();

      await page
        .getByRole('button', { name: `Thao tác khác cho ${facilityName}` })
        .first()
        .click();
      await page.getByRole('menuitem', { name: /Hủy \/ Xóa cơ sở y tế/i }).click();

      const confirmDialog = page.getByRole('alertdialog');
      await expect(confirmDialog).toBeVisible();
      const deleteBtn = confirmDialog.getByRole('button', {
        name: 'Xác nhận hủy vĩnh viễn',
      });
      await expect(deleteBtn).toBeDisabled();

      await confirmDialog
        .getByLabel(/Lý do hủy/i)
        .fill('Xóa dữ liệu sau kiểm thử Live E2E.');
      await expect(deleteBtn).toBeEnabled();

      const deleteResPromise = page.waitForResponse(
        (r) =>
          r.url().includes('/api/v1/admin/facilities/') &&
          r.request().method() === 'DELETE',
      );
      await deleteBtn.click();
      const deleteRes = await deleteResPromise;
      expect(deleteRes.status()).toBe(200);
      await expect(confirmDialog).toBeHidden();
      await expect(page.getByRole('table').getByText(facilityName)).toHaveCount(0);
    });
  });

  test('[LIVE-E2E-02] Trang chi tiết CSYT: đã gỡ FacilityTierAdminCard, card header & bảng HĐ B2B cũ @P0', async ({
    page,
  }) => {
    await page.goto(`${ADMIN_ORIGIN}/admin/facilities?onboardingStatus=ALL&sort=NEWEST`);
    await expect(
      page.getByRole('heading', { level: 1, name: 'Quản trị & Thẩm định Cơ sở Y tế' }),
    ).toBeVisible();

    const firstViewBtn = page
      .getByRole('table')
      .getByRole('link', { name: /Xem hồ sơ|Thẩm định/i })
      .first();
    await firstViewBtn.click();

    await expect(page).toHaveURL(/\/admin\/facilities\/[0-9a-f-]+/i);
    await page.getByRole('button', { name: /3\. Thương mại & Hợp đồng B2B/i }).click();

    await expect(page.getByTestId('facility-tier-admin-card')).toHaveCount(0);
    await expect(page.getByText('Tạo Dự Thảo Hợp Đồng B2B')).toHaveCount(0);
    await expect(page.getByRole('link', { name: /Quản lý HĐ B2B/i })).toHaveCount(0);
    await expect(page.getByRole('table')).toHaveCount(0);
  });
});
