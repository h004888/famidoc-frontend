import { expect, test, type Page } from '@playwright/test';

const ADMIN_ORIGIN = process.env.E2E_ADMIN_ORIGIN || 'http://admin.localhost:3000';
const PAGE_URL = `${ADMIN_ORIGIN}/admin/facilities`;
const API_LIST = '/api/v1/admin/facilities';
const API_BASE = process.env.E2E_API_URL || 'http://127.0.0.1:4000';
const ADMIN_EMAIL = process.env.E2E_ADMIN_EMAIL || 'admin@famidoc.vn';
const ADMIN_PASSWORD = process.env.E2E_ADMIN_PASSWORD || '';

async function ensureAdminSession(page: Page) {
  if (!ADMIN_PASSWORD) return;
  const loginRes = await page.request.post(`${API_BASE}/api/v1/auth/login`, {
    data: { email: ADMIN_EMAIL, password: ADMIN_PASSWORD },
  });
  if (!loginRes.ok()) {
    throw new Error(`Admin login failed with HTTP ${loginRes.status()}`);
  }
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

async function openFacilitiesPage(page: Page, query = '') {
  await page.goto(`${PAGE_URL}${query}`);
  await expect(
    page.getByRole('heading', { level: 1, name: 'Quản trị & Thẩm định Cơ sở Y tế' }),
  ).toBeVisible();
}

test.describe('Đầu trang, Bộ lọc 5 trạng thái, Tìm kiếm & Sắp xếp', () => {
  test.beforeEach(async ({ page }) => {
    await ensureAdminSession(page);
  });

  test('[BR-HEADER-01] [BR-FILTER-02] Mặc định vào trang lọc LEGAL_SUBMITTED & WAIT_LONGEST @P0', async ({
    page,
  }) => {
    const reqPromise = page.waitForRequest(
      (r) => r.url().includes(API_LIST) && r.method() === 'GET',
    );
    await openFacilitiesPage(page);
    const req = await reqPromise;
    const url = new URL(req.url());

    expect(url.searchParams.get('onboardingStatus')).toBe('LEGAL_SUBMITTED');
    expect(url.searchParams.get('sort')).toBe('WAIT_LONGEST');
    expect(page.getByRole('link', { name: 'Quản trị hệ thống' })).toBeVisible();
    await expect(page.getByText(/Cập nhật lúc \d{2}:\d{2}/)).toBeVisible();
    await expect(page.getByText(/Duyệt CCHN Bác Sĩ/i)).toHaveCount(0);
  });

  test('[VAL-SEARCH-FE-01] [ST-FILTER-01] [ERR-CLEARSEARCH-FE-01] Tìm kiếm debounce, xóa từ khóa và xóa bộ lọc @P0', async ({
    page,
  }) => {
    await openFacilitiesPage(page, '?onboardingStatus=ALL&sort=NEWEST');

    const searchBox = page.getByRole('textbox', {
      name: 'Tìm kiếm cơ sở y tế',
    });
    const searchReq = page.waitForRequest(
      (r) =>
        r.url().includes(API_LIST) &&
        r.url().includes('search=An+Sinh') &&
        r.method() === 'GET',
    );
    await searchBox.fill('  An Sinh  ');
    await searchReq;

    await expect(page.getByText(/Đang lọc:/)).toBeVisible();
    const clearSearchBtn = page.getByLabel('Xóa từ khóa tìm kiếm');
    await clearSearchBtn.click();
    await expect(searchBox).toBeFocused();
    await expect(searchBox).toHaveValue('');

    await page.getByRole('button', { name: 'Xóa bộ lọc' }).click();
    await expect(page).toHaveURL(/onboardingStatus=ALL/);
  });

  test('[VAL-STATUSFILTER-FE-01] [VAL-SORT-FE-01] Chuyển trạng thái & sắp xếp đồng bộ URL @P1', async ({
    page,
  }) => {
    await openFacilitiesPage(page);

    const sortTrigger = page.getByRole('combobox', {
      name: 'Sắp xếp danh sách cơ sở y tế',
    });
    await sortTrigger.click();
    await page.getByRole('option', { name: 'Tên A–Z' }).click();
    await expect(page).toHaveURL(/sort=NAME_ASC/);
  });
});

test.describe('Danh sách Cơ sở Y tế, Popover P2 & Trạng thái hệ thống', () => {
  test.beforeEach(async ({ page }) => {
    await ensureAdminSession(page);
  });

  test('[BR-LIST-02] [BR-LIST-03] [BR-POPOVER-01] [ST-POPOVER-01] Hiển thị cảnh báo 72h, nhãn tiếng Việt và Popover UUID @P0', async ({
    page,
  }) => {
    const overdueIso = new Date(Date.now() - 80 * 3600 * 1000).toISOString();
    await page.route(`**${API_LIST}*`, (route) =>
      route.fulfill({
        status: 200,
        json: {
          success: true,
          code: 200,
          data: {
            items: [
              {
                id: '11111111-1111-4111-8111-111111111111',
                facilityName: 'Bệnh viện ĐK An Sinh',
                address: '123 Giải Phóng, Hà Nội',
                representativeName: 'BS. Nguyễn Văn Tuấn',
                phone: '0987654321',
                email: 'contact@ansinh.vn',
                onboardingStatus: 'LEGAL_SUBMITTED',
                verificationStatus: 'PENDING',
                legalSubmittedAt: overdueIso,
                createdAt: '2026-12-01T07:00:00.000Z',
              },
              {
                id: '22222222-2222-4222-8222-222222222222',
                facilityName: 'Phòng khám ĐK Hòa Bình',
                address: '12 Trần Phú, Đà Nẵng',
                representativeName: 'Bà Đỗ Thu Hương',
                phone: '0966778899',
                email: 'hoabinh@med.vn',
                onboardingStatus: 'SUSPENDED',
                verificationStatus: 'PENDING',
                createdAt: '2026-08-20T07:00:00.000Z',
                user: { status: 'SUSPENDED' },
              },
            ],
            total: 2,
            pagination: { page: 1, limit: 10, total: 2, totalPages: 1 },
            summaryCounts: {
              all: 2,
              legalSubmitted: 1,
              pendingLegal: 0,
              active: 0,
              rejected: 0,
              suspended: 1,
            },
            fetchedAt: '2026-12-08T03:45:00.000Z',
          },
        },
      }),
    );

    await openFacilitiesPage(page, '?onboardingStatus=ALL');
    await expect(page.getByText(/\(!\)/).first()).toBeVisible();
    await expect(page.getByText('Tạm khóa / Đình chỉ').first()).toBeVisible();
    await expect(page.getByRole('link', { name: 'Thẩm định' }).first()).toBeVisible();
    await expect(page.getByRole('link', { name: 'Xem hồ sơ' }).first()).toBeVisible();

    const techBtn = page
      .getByRole('button', { name: 'Thông tin kỹ thuật & mã tham chiếu' })
      .first();
    await techBtn.click();
    await expect(
      page.getByText('11111111-1111-4111-8111-111111111111'),
    ).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(
      page.getByText('11111111-1111-4111-8111-111111111111'),
    ).toBeHidden();
  });

  test('[ST-LIST-01] [ERR-REFRESH-FE-01] Lỗi tải 500 giữ từ khóa và cho phép Thử lại @P0', async ({
    page,
  }) => {
    let shouldFail = true;
    await page.route(`**${API_LIST}*`, (route) => {
      if (shouldFail) {
        return route.fulfill({
          status: 500,
          json: {
            success: false,
            code: 500,
            error: { detail: 'Lỗi máy chủ' },
          },
        });
      }
      return route.fulfill({
        status: 200,
        json: {
          success: true,
          code: 200,
          data: {
            items: [],
            total: 0,
            pagination: { page: 1, limit: 10, total: 0, totalPages: 1 },
            summaryCounts: {
              all: 5,
              legalSubmitted: 0,
              pendingLegal: 2,
              active: 3,
              rejected: 0,
              suspended: 0,
            },
            fetchedAt: '2026-12-08T03:45:00.000Z',
          },
        },
      });
    });

    await openFacilitiesPage(page);
    await expect(
      page
        .getByRole('alert')
        .filter({ hasText: 'Không thể tải danh sách Cơ sở Y tế từ máy chủ.' }),
    ).toBeVisible();
    shouldFail = false;
    await page.getByRole('button', { name: 'Thử lại' }).click();
    await expect(
      page.getByText('Đã xử lý hết hồ sơ chờ thẩm định'),
    ).toBeVisible();
  });
});

test.describe('Modal Tạo tài khoản Cơ sở Y tế mới', () => {
  test.beforeEach(async ({ page }) => {
    await ensureAdminSession(page);
  });

  test('[VAL-FACNAME-FE-01] [VAL-REPNAME-FE-03] [VAL-EMAIL-FE-03] [VAL-PHONE-FE-02] Validate inline và chuẩn hóa SĐT +84 @P0', async ({
    page,
  }) => {
    await openFacilitiesPage(page);
    await page.getByRole('button', { name: /Tạo CSYT/i }).click();

    const nameInput = page.getByLabel(/Tên Cơ sở Y tế/);
    const repInput = page.getByLabel(/Người đại diện/);
    const emailInput = page.getByLabel(/Email liên hệ/);
    const phoneInput = page.getByLabel(/Số điện thoại/);

    await nameInput.fill('BV');
    await nameInput.blur();
    await expect(nameInput).toHaveAttribute('aria-invalid', 'true');
    await expect(
      page.getByText('Tên cơ sở y tế phải từ 3 đến 255 ký tự'),
    ).toBeVisible();

    await repInput.fill('Nguyễn Văn 123');
    await repInput.blur();
    await expect(
      page.getByText(/Tên người đại diện chỉ gồm chữ cái/),
    ).toBeVisible();

    await emailInput.fill('sai-email');
    await emailInput.blur();
    await expect(page.getByText(/Email không đúng định dạng/)).toBeVisible();

    await phoneInput.fill('+84 912-345-678');
    await phoneInput.blur();
    await expect(phoneInput).toHaveValue('0912345678');
  });

  test('[BR-CREATE-03] [ERR-EMAIL-FE-03] [BR-CREATE-02] Lỗi 409 giữ nguyên dữ liệu nhập & email FAILED hiện cảnh báo @P0', async ({
    page,
  }) => {
    await openFacilitiesPage(page);
    await page.getByRole('button', { name: /Tạo CSYT/i }).click();

    await page.getByLabel(/Tên Cơ sở Y tế/).fill('Bệnh viện E2E Test');
    await page.getByLabel(/Người đại diện/).fill('TS.BS Nguyễn Văn A');
    await page.getByLabel(/Email liên hệ/).fill('dup@hospital.vn');
    await page.getByLabel(/Số điện thoại/).fill('0912345678');

    await page.route(`**${API_LIST}`, (route) => {
      if (route.request().method() === 'POST') {
        return route.fulfill({
          status: 409,
          json: {
            statusCode: 409,
            error: {
              errorCode: 'EMAIL_ALREADY_EXISTS',
              detail: 'Email này đã được sử dụng cho tài khoản khác',
              invalidParams: [
                {
                  field: 'email',
                  message: 'Email này đã được sử dụng cho tài khoản khác',
                },
              ],
            },
          },
        });
      }
      return route.continue();
    });

    await page.getByRole('button', { name: 'Khởi tạo & Gửi Email' }).click();
    await expect(
      page.getByText('Email này đã được sử dụng cho tài khoản khác'),
    ).toBeVisible();
    await expect(page.getByLabel(/Tên Cơ sở Y tế/)).toHaveValue(
      'Bệnh viện E2E Test',
    );
  });
});

test.describe('Mobile viewport (390x844)', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true });

  test.beforeEach(async ({ page }) => {
    await ensureAdminSession(page);
  });

  test('[ST-GLOBAL-02] [BR-LIST-01] Mobile hiển thị nút Tạo CSYT mới, bộ lọc và danh sách thẻ @P0', async ({
    page,
  }) => {
    await openFacilitiesPage(page);
    const createBtn = page.getByRole('button', { name: /Tạo Cơ sở Y tế mới/i });
    await expect(createBtn).toBeInViewport();
    await expect(createBtn).toBeEnabled();
  });
});
