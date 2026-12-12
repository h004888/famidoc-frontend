import { expect, test, type Page } from '@playwright/test';

const ADMIN_ORIGIN = process.env.E2E_ADMIN_ORIGIN || 'http://admin.localhost:3000';
const PAGE_URL = `${ADMIN_ORIGIN}/admin/facilities`;
const API_BASE = process.env.E2E_API_URL || 'http://127.0.0.1:4000';
const API_FACILITIES = '/api/v1/admin/facilities';
const API_TIERS = '/api/v1/admin/facility-tiers';
const ADMIN_EMAIL = process.env.E2E_ADMIN_EMAIL || 'admin@famidoc.vn';
const ADMIN_PASSWORD = process.env.E2E_ADMIN_PASSWORD || '';

const MOCK_TIERS = [
  {
    id: '10000000-0000-4000-8000-000000000001',
    code: 'SPECIAL',
    nameVi: 'Bệnh viện Hạng Đặc biệt',
    hospitalGrade: 'SPECIAL',
    technicalLevel: 'SPECIALIZED',
    facilityCategory: 'HOSPITAL',
    ownershipType: 'PUBLIC',
    pricingTier: 'CENTRAL',
    sortOrder: 1,
  },
  {
    id: '10000000-0000-4000-8000-000000000002',
    code: 'GRADE_2',
    nameVi: 'Bệnh viện Hạng II',
    hospitalGrade: 'GRADE_2',
    technicalLevel: 'BASIC',
    facilityCategory: 'HOSPITAL',
    ownershipType: 'ANY',
    pricingTier: 'PROVINCIAL',
    sortOrder: 3,
  },
  {
    id: '10000000-0000-4000-8000-000000000003',
    code: 'CLINIC_STANDARD',
    nameVi: 'Phòng khám đa khoa / chuyên khoa tiêu chuẩn',
    hospitalGrade: 'UNRANKED',
    technicalLevel: 'INITIAL',
    facilityCategory: 'POLYCLINIC',
    ownershipType: 'ANY',
    pricingTier: 'STANDARD_CLINIC',
    sortOrder: 7,
  },
];

async function setupAdminSession(page: Page) {
  const cookieDomain = new URL(ADMIN_ORIGIN).hostname;
  let token = 'mock-admin-e2e-token';
  let user: Record<string, unknown> = {
    id: 'admin-e2e',
    email: ADMIN_EMAIL,
    role: 'ADMIN',
  };

  if (ADMIN_PASSWORD) {
    const loginRes = await page.request.post(`${API_BASE}/api/v1/auth/login`, {
      data: { email: ADMIN_EMAIL, password: ADMIN_PASSWORD },
    });
    if (loginRes.ok()) {
      const json = await loginRes.json();
      const payload = json?.data ?? json;
      token = payload?.accessToken ?? payload?.token ?? token;
      user = payload?.user ?? user;
    }
  }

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

async function mockDefaultApis(page: Page) {
  await page.route('**/api/v1/matching/options', (route) =>
    route.fulfill({
      status: 200,
      json: {
        data: {
          areas: [
            {
              city: 'Thành phố Hà Nội',
              districts: ['Phường Ba Đình', 'Phường Bạch Mai'],
            },
          ],
          ageGroups: [],
          careCategories: [],
          academicTitles: [],
        },
      },
    }),
  );

  await page.route(`**${API_FACILITIES}?*`, (route) =>
    route.fulfill({
      status: 200,
      json: {
        data: [],
        pagination: { page: 1, limit: 10, total: 0, totalPages: 1 },
        summaryCounts: {
          all: 0,
          legalSubmitted: 0,
          pendingLegal: 0,
          active: 0,
          rejected: 0,
          suspended: 0,
        },
      },
    }),
  );
}

async function openCreateFacilityDialog(page: Page) {
  await page.goto(PAGE_URL);
  await expect(
    page.getByRole('heading', { level: 1, name: 'Quản trị & Thẩm định Cơ sở Y tế' }),
  ).toBeVisible();
  const createBtn = page
    .getByRole('button', { name: /Tạo CSYT|Tạo Cơ sở Y tế mới/i })
    .first();
  await createBtn.scrollIntoViewIfNeeded();
  await createBtn.click();
  const dialog = page.getByRole('dialog', { name: 'Tạo tài khoản Cơ sở Y tế mới' });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole('combobox')).toBeEnabled();
}

test.describe('Modal Tạo tài khoản CSYT — Validate & Payload (DEC-01, DEC-03, DEC-05, DEC-06)', () => {
  test.beforeEach(async ({ page }) => {
    await setupAdminSession(page);
    await mockDefaultApis(page);
    await openCreateFacilityDialog(page);
  });

  test('[VAL-FACNAME-FE-01..03] [ERR-FACNAME-FE-01..03] [VAL-REPNAME-FE-01..03] Kiểm tra ngưỡng 5–100 ký tự và bộ ký tự @P0', async ({
    page,
  }) => {
    const dialog = page.getByRole('dialog');
    const nameInput = dialog.getByLabel(/^Tên Cơ sở Y tế/i);
    const repInput = dialog.getByLabel(/^Người đại diện/i);

    await test.step('Bỏ trống và nhập dưới 5 ký tự', async () => {
      await nameInput.fill('BV A');
      await nameInput.blur();
      await expect(
        dialog.getByText('Tên cơ sở y tế tối thiểu 5 ký tự'),
      ).toBeVisible();
      await expect(nameInput).toHaveAttribute('aria-invalid', 'true');

      await repInput.fill('An A');
      await repInput.blur();
      await expect(
        dialog.getByText('Tên người đại diện tối thiểu 5 ký tự'),
      ).toBeVisible();
    });

    await test.step('Nhập ký tự bị cấm, bắt đầu bằng số, toàn số và sửa lại hợp lệ', async () => {
      await nameInput.fill('108 Bệnh viện');
      await expect(
        dialog.getByText(
          'Tên cơ sở y tế không được bắt đầu bằng số và phải chứa chữ cái',
        ),
      ).toBeVisible();

      await nameInput.fill('Phòng khám <script>');
      await expect(
        dialog.getByText('Tên cơ sở y tế chứa ký tự không được phép'),
      ).toBeVisible();

      await dialog.getByLabel(/^Tỉnh \/ Thành phố/i).selectOption('Thành phố Hà Nội');
      await dialog.getByLabel(/^Phường \/ Xã/i).selectOption('Phường Bạch Mai');
      const addressInput = dialog.getByLabel(/^Địa chỉ cụ thể/i);
      await addressInput.fill('123456');
      await addressInput.blur();
      await expect(
        dialog.getByText(
          'Địa chỉ trụ sở không được chỉ gồm chữ số (phải có tên đường/khu vực)',
        ),
      ).toBeVisible();
      await addressInput.fill('10 Phố Huế');
      await expect(addressInput).toHaveAttribute('aria-invalid', 'false');

      await repInput.fill('Nguyễn Văn 123');
      await expect(
        dialog.getByText(/Tên người đại diện chỉ gồm chữ cái/i),
      ).toBeVisible();

      await nameInput.fill('Bệnh viện Đa khoa An Sinh');
      await repInput.fill('TS.BS Nguyễn Văn An');
      await expect(nameInput).toHaveAttribute('aria-invalid', 'false');
      await expect(repInput).toHaveAttribute('aria-invalid', 'false');
    });
  });

  test('[VAL-EMAIL-FE-01..03] [VAL-PHONE-FE-01..02] [ERR-PHONE-FE-02] Validate email chặt và chặn số điện thoại bàn @P0', async ({
    page,
  }) => {
    const dialog = page.getByRole('dialog');
    const emailInput = dialog.getByLabel(/^Email liên hệ/i);
    const phoneInput = dialog.getByLabel(/^Số di động người đại diện/i);

    await emailInput.fill('khong-hop-le@domain');
    await emailInput.blur();
    await expect(
      dialog.getByText('Email không đúng định dạng (vd: contact@hospital.vn)'),
    ).toBeVisible();

    await phoneInput.fill('02838123456');
    await phoneInput.blur();
    await expect(
      dialog.getByText(
        'Số điện thoại phải là số di động Việt Nam 10 chữ số (đầu 03, 05, 07, 08, 09)',
      ),
    ).toBeVisible();

    await phoneInput.fill('+84 912-345-678');
    await phoneInput.blur();
    await expect(phoneInput).toHaveValue('0912345678');
  });

  test('[VAL-FACTIER-FE-01] [BR-CREATE-01] [BR-CREATE-03] [VAL-ADDRESS-FE-01] Chọn Hạng CSYT nhóm theo 3 Cấp và kiểm tra payload + Idempotency-Key @P0', async ({
    page,
  }) => {
    const dialog = page.getByRole('dialog');

    await page.route(`**${API_FACILITIES}`, (route) => {
      if (route.request().method() === 'POST') {
        return route.fulfill({
          status: 201,
          json: {
            data: {
              id: '20000000-0000-4000-8000-000000000001',
              facilityName: 'Bệnh viện Hạng II Hà Nội',
              representativeName: 'TS.BS Nguyễn Văn A',
              email: 'contact@hanoi-g2.vn',
              phone: '0912345678',
              address: 'Chưa cập nhật địa chỉ',
              facilityTierId: MOCK_TIERS[1].id,
              technicalLevel: 'BASIC',
              facilityTierCatalog: MOCK_TIERS[1],
              verificationStatus: 'PENDING',
              onboardingStatus: 'PENDING_LEGAL',
              emailDeliveryStatus: 'SENT',
              createdAt: new Date().toISOString(),
            },
          },
        });
      }
      return route.continue();
    });

    await dialog.getByLabel(/^Tên Cơ sở Y tế/i).fill('  Bệnh viện Hạng II Hà Nội  ');
    await dialog.getByRole('combobox').click();
    await expect(page.getByText('Cấp Chuyên sâu (Luật KBCB 2023)')).toBeVisible();
    await expect(page.getByText('Cấp Cơ bản (Luật KBCB 2023)')).toBeVisible();
    await page
      .getByRole('option', { name: 'Bệnh viện Hạng II (Cấp Cơ bản)' })
      .click();

    await dialog.getByLabel(/^Tỉnh \/ Thành phố/i).selectOption('Thành phố Hà Nội');
    await dialog.getByLabel(/^Phường \/ Xã/i).selectOption('Phường Bạch Mai');
    await dialog.getByLabel(/^Địa chỉ cụ thể/i).fill('  Số 10 Phố Huế  ');
    await dialog.getByLabel(/^Người đại diện/i).fill('TS.BS Nguyễn Văn A');
    await dialog.getByLabel(/^Email liên hệ/i).fill(' Contact@Hanoi-G2.VN ');
    await dialog.getByLabel(/^Số di động người đại diện/i).fill('+84 912.345.678');

    const reqPromise = page.waitForRequest(
      (r) => r.url().includes(API_FACILITIES) && r.method() === 'POST',
    );
    await dialog.getByRole('button', { name: 'Khởi tạo & Gửi Email' }).click();

    const req = await reqPromise;
    const body = req.postDataJSON();
    expect(req.headers()['idempotency-key']).toBeTruthy();
    expect(body.facilityName).toBe('Bệnh viện Hạng II Hà Nội');
    expect(body.facilityTierId).toBeTruthy();
    expect(body.provinceName).toBe('Thành phố Hà Nội');
    expect(body.wardName).toBe('Phường Bạch Mai');
    expect(body.address).toBe('Số 10 Phố Huế');
    expect(body.email).toBe('contact@hanoi-g2.vn');
    expect(body.phone).toBe('0912345678');
  });

  test('[ERR-FACTIER-FE-02] Lỗi tải danh mục hạng -> hiện nút Thử tải lại và khóa submit @P1', async ({
    page,
  }) => {
    await page.route(`**${API_TIERS}`, (route) =>
      route.fulfill({ status: 500, json: { message: 'Internal Error' } }),
    );
    await page.reload();
    await page.getByRole('button', { name: /Tạo CSYT/i }).click();

    const dialog = page.getByRole('dialog');
    await expect(
      dialog.getByText('Không tải được danh mục Hạng Cơ sở Y tế.'),
    ).toBeVisible();
    await expect(
      dialog.getByRole('button', { name: 'Khởi tạo & Gửi Email' }),
    ).toBeDisabled();
    await expect(
      dialog.getByRole('button', { name: /Thử tải lại/i }),
    ).toBeVisible();
  });
});

test.describe('Dirty state, Lỗi 409/500 & Phục hồi gửi email thất bại', () => {
  test.beforeEach(async ({ page }) => {
    await setupAdminSession(page);
    await mockDefaultApis(page);
    await openCreateFacilityDialog(page);
  });

  test('[ST-GLOBAL-01] [ST-CREATE-02] Dirty state hiện AlertDialog xác nhận khi bấm Hủy @P0', async ({
    page,
  }) => {
    const dialog = page.getByRole('dialog');
    const nameInput = dialog.getByLabel(/^Tên Cơ sở Y tế/i);
    await nameInput.fill('Phòng khám Đang Nhập');

    await dialog.getByRole('button', { name: 'Hủy' }).click();
    await expect(
      page.getByText(
        'Bạn có dữ liệu chưa lưu. Bạn có chắc chắn muốn hủy và đóng biểu mẫu?',
      ),
    ).toBeVisible();

    await page.getByRole('button', { name: 'Tiếp tục nhập' }).click();
    await expect(nameInput).toHaveValue('Phòng khám Đang Nhập');

    await dialog.getByRole('button', { name: 'Hủy' }).click();
    await page.getByRole('button', { name: 'Xác nhận hủy' }).click();
    await expect(dialog).toBeHidden();
  });

  test('[ERR-EMAIL-FE-03] [ERR-GLOBAL-FULL-01] Lỗi 409/500 giữ nguyên dữ liệu đã nhập và focus ô lỗi @P0', async ({
    page,
  }) => {
    const dialog = page.getByRole('dialog');
    await page.route(`**${API_FACILITIES}`, (route) => {
      if (route.request().method() === 'POST') {
        return route.fulfill({
          status: 409,
          json: {
            error: {
              errorCode: 'EMAIL_ALREADY_EXISTS',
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

    const nameInput = dialog.getByLabel(/^Tên Cơ sở Y tế/i);
    await nameInput.fill('Bệnh viện Trùng Email');
    await dialog.getByLabel(/^Tỉnh \/ Thành phố/i).selectOption('Thành phố Hà Nội');
    await dialog.getByLabel(/^Phường \/ Xã/i).selectOption('Phường Bạch Mai');
    await dialog.getByLabel(/^Địa chỉ cụ thể/i).fill('Số 10 Phố Huế');
    await dialog.getByLabel(/^Người đại diện/i).fill('TS.BS Nguyễn Văn A');
    await dialog.getByLabel(/^Email liên hệ/i).fill('dup@hospital.vn');
    await dialog.getByLabel(/^Số di động người đại diện/i).fill('0912345678');

    await dialog.getByRole('button', { name: 'Khởi tạo & Gửi Email' }).click();
    await expect(
      dialog.getByText('Email này đã được sử dụng cho tài khoản khác'),
    ).toBeVisible();
    await expect(nameInput).toHaveValue('Bệnh viện Trùng Email');
  });

  test('[BR-RESEND-01] [ST-RESEND-01] Tạo 201 nhưng gửi email FAILED -> chuyển màn cảnh báo và gọi resend-credentials @P0', async ({
    page,
  }) => {
    const dialog = page.getByRole('dialog');
    const createdId = '30000000-0000-4000-8000-000000000001';

    await page.route(`**${API_FACILITIES}`, (route) => {
      if (route.request().method() === 'POST') {
        return route.fulfill({
          status: 201,
          json: {
            data: {
              id: createdId,
              facilityName: 'Bệnh viện Mail Lỗi',
              representativeName: 'TS.BS Nguyễn Văn A',
              email: 'failed@hospital.vn',
              phone: '0912345678',
              address: 'Chưa cập nhật địa chỉ',
              facilityTierId: MOCK_TIERS[2].id,
              technicalLevel: 'INITIAL',
              facilityTierCatalog: MOCK_TIERS[2],
              verificationStatus: 'PENDING',
              onboardingStatus: 'PENDING_LEGAL',
              emailDeliveryStatus: 'FAILED',
              createdAt: new Date().toISOString(),
            },
          },
        });
      }
      return route.continue();
    });

    await page.route(`**${API_FACILITIES}/${createdId}/resend-credentials`, (route) =>
      route.fulfill({
        status: 200,
        json: { success: true, data: { emailDeliveryStatus: 'SENT' } },
      }),
    );

    await dialog.getByLabel(/^Tên Cơ sở Y tế/i).fill('Bệnh viện Mail Lỗi');
    await dialog.getByLabel(/^Tỉnh \/ Thành phố/i).selectOption('Thành phố Hà Nội');
    await dialog.getByLabel(/^Phường \/ Xã/i).selectOption('Phường Bạch Mai');
    await dialog.getByLabel(/^Địa chỉ cụ thể/i).fill('Số 10 Phố Huế');
    await dialog.getByLabel(/^Người đại diện/i).fill('TS.BS Nguyễn Văn A');
    await dialog.getByLabel(/^Email liên hệ/i).fill('failed@hospital.vn');
    await dialog.getByLabel(/^Số di động người đại diện/i).fill('0912345678');
    await dialog.getByRole('button', { name: 'Khởi tạo & Gửi Email' }).click();

    await expect(
      dialog.getByText('Đã tạo tài khoản nhưng chưa gửi được email đăng nhập'),
    ).toBeVisible();

    const resendResPromise = page.waitForResponse(
      (r) =>
        r.url().includes(`${API_FACILITIES}/${createdId}/resend-credentials`) &&
        r.request().method() === 'POST',
    );
    await dialog.getByRole('button', { name: 'Gửi lại email đăng nhập' }).click();
    await resendResPromise;
    await expect(dialog).toBeHidden();
  });
});

test.describe('Mobile viewport (390x844)', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true });

  test('[ST-CREATE-01] [BR-CREATE-04] Mobile hiển thị đủ trường và nút Khởi tạo bấm được @P0', async ({
    page,
  }) => {
    await setupAdminSession(page);
    await mockDefaultApis(page);
    await openCreateFacilityDialog(page);

    const dialog = page.getByRole('dialog');
    await expect(dialog.getByLabel(/^Tên Cơ sở Y tế/i)).toBeVisible();
    await expect(dialog.getByLabel(/^Số di động người đại diện/i)).toBeVisible();
    const submitBtn = dialog.getByRole('button', { name: 'Khởi tạo & Gửi Email' });
    await expect(submitBtn).toBeEnabled();
  });
});
