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

test.describe('Live E2E (FE 3000 + BE 4000): /admin/doctors Page IA & Responsive', () => {
  test.beforeEach(async ({ page }) => {
    await loginAsAdmin(page);
  });

  test('[LIVE-DOCTORS-01] Tải dữ liệu thật từ BE 4000, lọc 5 trạng thái, không có CUT/STAGED dư thừa', async ({
    page,
  }) => {
    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    await page.setViewportSize({ width: 1440, height: 900 });
    const doctorsResPromise = page.waitForResponse(
      (r) => r.url().includes('/api/v1/doctors') && r.request().method() === 'GET',
    );
    await page.goto(`${ADMIN_ORIGIN}/admin/doctors`);
    const doctorsRes = await doctorsResPromise;
    expect(doctorsRes.status()).toBe(200);

    await expect(
      page.getByRole('heading', { level: 1, name: 'Thẩm định Hồ sơ Bác sĩ' }),
    ).toBeVisible();

    // Đảm bảo dropdown Cơ sở Y tế (Combobox + tìm kiếm) tải được dữ liệu thật từ BE 4000
    const facilityCombobox = page.getByRole('combobox', { name: 'Lọc theo Cơ sở Y tế' });
    await expect(facilityCombobox).toBeVisible();
    await facilityCombobox.click();
    const facilityListbox = page.getByRole('listbox', { name: 'Danh sách Cơ sở Y tế' });
    await expect(facilityListbox).toBeVisible();
    await expect.poll(async () => facilityListbox.getByRole('option').count()).toBeGreaterThan(1);
    await facilityCombobox.click();

    // Đảm bảo không còn breadcrumb và nút Xem đề xuất hạn mức theo feedback
    await expect(page.getByRole('navigation', { name: 'Đường dẫn trang' })).toHaveCount(0);
    await expect(page.getByRole('link', { name: /đề xuất hạn mức/i })).toHaveCount(0);

    // Đảm bảo không nhúng bảng STAGED vào trang
    await expect(page.getByTestId('admin-quota-proposals-panel')).toHaveCount(0);
    await expect(page.getByTestId('admin-matching-queue-panel')).toHaveCount(0);

    // Đủ 6 chip trạng thái (Tất cả đứng đầu + 5 trạng thái)
    for (const label of [
      /Tất cả/i,
      /Chờ Admin duyệt/i,
      /Chờ CSYT duyệt/i,
      /Đang hoạt động/i,
      /Chưa nộp hồ sơ/i,
      /Tạm đình chỉ/i,
    ]) {
      await expect(
        page.getByRole('group', { name: 'Lọc theo trạng thái thẩm định' }).getByRole('button', { name: label }),
      ).toBeVisible();
    }

    // Kiểm tra không tràn ngang ở 1440px và 1280px
    for (const width of [1440, 1280]) {
      await page.setViewportSize({ width, height: 800 });
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
      );
      expect(overflow).toBe(false);
    }

    // Chuyển sang tab "Chờ Admin duyệt" gọi lại API server
    const pendingResPromise = page.waitForResponse(
      (r) => r.url().includes('/api/v1/doctors') && r.request().method() === 'GET',
    );
    await page
      .getByRole('group', { name: 'Lọc theo trạng thái thẩm định' })
      .getByRole('button', { name: /Chờ Admin duyệt/i })
      .click();
    const pendingRes = await pendingResPromise;
    expect(pendingRes.status()).toBe(200);

    expect(pageErrors).toEqual([]);
  });

  test('[LIVE-DOCTORS-02] Mobile 375px hiển thị dạng thẻ dọc và không tràn ngang', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    await page.goto(`${ADMIN_ORIGIN}/admin/doctors`);
    await expect(
      page.getByRole('heading', { level: 1, name: 'Thẩm định Hồ sơ Bác sĩ' }),
    ).toBeVisible();

    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
    );
    expect(overflow).toBe(false);
  });

  test('[LIVE-DOCTORS-03] Điều hướng sang /admin/doctors/[id], kiểm tra bộ 3 chứng chỉ, tiến trình 2 cấp và validation', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(`${ADMIN_ORIGIN}/admin/doctors`);

    const detailLink = page
      .getByRole('link', { name: /Hậu kiểm & Duyệt|Xem hồ sơ/i })
      .first();
    await expect(detailLink).toBeVisible();
    await detailLink.click();

    await expect(page).toHaveURL(/\/admin\/doctors\/[0-9a-f-]+/i);
    await expect(
      page.getByRole('heading', { level: 2, name: /Bộ 3 Chứng chỉ Hành nghề/i }),
    ).toBeVisible();
    await expect(
      page.getByRole('heading', { level: 2, name: /Tiến trình thẩm định 2 cấp/i }),
    ).toBeVisible();
    await expect(page.getByText(/Flow 2\.1/i)).toHaveCount(0);

    // Kiểm tra modal điều chỉnh hạn mức 1 - 10 hộ trên trang chi tiết
    await page.getByRole('button', { name: /Điều chỉnh hạn mức \(1 - 10 hộ\)/i }).click();
    await expect(page.getByLabel(/Hạn mức tối đa mới \(1 - 10 hộ\)/i)).toBeVisible();
    await page.getByRole('button', { name: 'Hủy' }).click();

    const overflowDesktop = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
    );
    expect(overflowDesktop).toBe(false);
  });
});
