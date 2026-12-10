import { expect, test, type Page } from '@playwright/test';

const FRONTEND_URL = process.env.PLAYWRIGHT_BASE_URL || 'http://localhost:3000';
const API_BASE = process.env.E2E_API_URL || 'http://127.0.0.1:4000';
const FAMILY_EMAIL = process.env.E2E_FAMILY_EMAIL || 'family.demo.20261204@famidoc.vn';
const FAMILY_PASSWORD = process.env.E2E_FAMILY_PASSWORD || 'Famidoc@123';

const BOOKING_PATH =
  '/booking?packageId=7b77dedc-ea6e-414b-8b89-40f01138d78f&doctorId=d664bc90-eaf0-44ef-9436-e4fc440cca82&facilityId=874303fd-1627-4dd1-8bf1-7ffeca9281cc&members=1';

async function loginAsFamily(page: Page) {
  const loginRes = await page.request.post(`${API_BASE}/api/v1/auth/login`, {
    data: { email: FAMILY_EMAIL, password: FAMILY_PASSWORD },
  });
  expect(loginRes.ok()).toBeTruthy();
  const json = await loginRes.json();
  const payload = json?.data ?? json;
  const token: string = payload?.accessToken ?? payload?.token ?? '';
  const user = payload?.user ?? {
    id: 'family-e2e',
    email: FAMILY_EMAIL,
    role: 'FAMILY_REP',
  };
  const cookieDomain = new URL(FRONTEND_URL).hostname;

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
    ({ t, u }) => {
      window.localStorage.setItem('famidoc_role', 'FAMILY_REP');
      window.localStorage.setItem('famidoc_token', t);
      window.localStorage.setItem('famidoc_user', JSON.stringify(u));
    },
    { t: token, u: user },
  );

  return token;
}

test.describe('Live E2E (FE 3000 + BE 4000): /booking Validation & Calendar Upgrade', () => {
  test('kiểm tra fullName (5-100 chữ, không số), Ngày sinh dd/mm/yyyy + calendar và giới hạn 1500 ký tự trên /booking', async ({
    page,
  }) => {
    const token = await loginAsFamily(page);

    // 1. Xác nhận Backend API từ chối fullName < 5 ký tự và fullName chứa số
    const shortNameRes = await page.request.post(`${API_BASE}/api/v1/patients`, {
      headers: { Authorization: `Bearer ${token}` },
      data: {
        fullName: 'An B',
        dateOfBirth: '1995-05-15',
        gender: 'MALE',
        relationshipToHead: 'CHILD',
      },
    });
    expect(shortNameRes.status()).toBe(422);

    const digitNameRes = await page.request.post(`${API_BASE}/api/v1/patients`, {
      headers: { Authorization: `Bearer ${token}` },
      data: {
        fullName: 'Nguyen Van 1',
        dateOfBirth: '1995-05-15',
        gender: 'MALE',
        relationshipToHead: 'CHILD',
      },
    });
    expect(digitNameRes.status()).toBe(422);

    // 2. Mở trang /booking thật
    await page.goto(`${FRONTEND_URL}${BOOKING_PATH}`, { waitUntil: 'load' });
    const intakeSection = page.getByTestId('pre-contract-health-intake-section');
    await intakeSection.waitFor({ state: 'visible', timeout: 20000 });

    // 3. Mở form thêm thành viên -> kiểm tra fullName (5-100 chữ, không số)
    await page.getByTestId('add-intake-member-btn').click();
    const editor = page.getByTestId('intake-member-editor');
    await editor.waitFor({ state: 'visible' });

    const nameInput = editor.locator('input[placeholder="VD: Nguyễn Thị B"]');
    await nameInput.fill('An B');
    await nameInput.blur();
    await expect(editor.getByText('Họ và tên phải có ít nhất 5 ký tự.')).toBeVisible();

    await nameInput.fill('Nguyen Van 1');
    await nameInput.blur();
    await expect(
      editor.getByText('Họ và tên chỉ được chứa chữ cái và khoảng trắng.'),
    ).toBeVisible();

    await nameInput.fill('Nguyen Van An');
    await nameInput.blur();
    await expect(editor.getByText('Họ và tên phải có ít nhất 5 ký tự.')).toHaveCount(0);

    // 4. Kiểm tra Ngày sinh * định dạng dd/mm/yyyy + chọn lịch (Calendar)
    const dobInput = editor.locator('input[placeholder="dd/mm/yyyy"]');
    await expect(dobInput).toBeVisible();

    await editor.getByRole('button', { name: 'Chọn ngày sinh trên lịch' }).click();
    await page.getByRole('button', { name: /^5$/ }).click();
    await expect(dobInput).toHaveValue(/^05\/\d{2}\/\d{4}$/);

    // Kiểm tra ngày không hợp lệ khi gõ tay (29/02/2023)
    await dobInput.fill('29/02/2023');
    await dobInput.blur();
    await expect(editor.getByText('Ngày sinh không hợp lệ.')).toBeVisible();

    await dobInput.fill('15/05/1995');
    await dobInput.blur();
    await expect(editor.getByText('Ngày sinh không hợp lệ.')).toHaveCount(0);

    // 5. Kiểm tra đồng bộ Bảng 2: careGoals & additionalNotes có maxLength=1500 trên UI
    await expect(page.locator('#intake-care-goals')).toHaveAttribute('maxlength', '1500');
    await expect(page.locator('#intake-additional-notes')).toHaveAttribute('maxlength', '1500');
  });
});
