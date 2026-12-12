import { expect, test, type Page } from '@playwright/test';

const PUBLIC_ORIGIN = process.env.E2E_PUBLIC_ORIGIN || 'http://localhost:3000';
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

test.describe('Live E2E (FE 3000 + BE 4000): Real DB/API Directory Filters & Facility Address', () => {
  test('[LIVE-01] /doctors loads real catalogs & Vietnam provinces from BE and filters via API', async ({
    page,
  }) => {
    const areasPromise = page.waitForResponse(
      (r) => r.url().includes('/api/v1/matching/options') && r.status() === 200,
    );
    const catalogsPromise = page.waitForResponse(
      (r) => r.url().includes('/api/v1/public/catalogs') && r.status() === 200,
    );

    await page.goto(`${PUBLIC_ORIGIN}/doctors`);
    await Promise.all([areasPromise, catalogsPromise]);

    const citySelect = page.getByLabel(/Khu vực, tỉnh thành/i);
    const titleSelect = page.getByLabel(/Học hàm, học vị/i);

    await citySelect.click();
    const listbox = page.getByRole('listbox');
    await expect(listbox).toBeVisible();
    await expect(async () => {
      const cityCount = await listbox.getByRole('option').count();
      expect(cityCount).toBeGreaterThan(10);
    }).toPass();

    await titleSelect.click();
    await expect(page.getByRole('listbox').getByRole('option', { name: 'Giáo sư' })).toHaveCount(1);
    await page.keyboard.press('Escape');

    const filterResPromise = page.waitForResponse(
      (r) =>
        r.url().includes('/api/v1/public/doctors') &&
        r.url().includes('city=') &&
        r.status() === 200,
    );
    await listbox.getByRole('option', { name: 'Thành phố Hà Nội' }).click();
    await filterResPromise;
  });

  test('[LIVE-02] /facilities loads Vietnam provinces from BE and filters via API', async ({
    page,
  }) => {
    const areasPromise = page.waitForResponse(
      (r) => r.url().includes('/api/v1/matching/options') && r.status() === 200,
    );

    await page.goto(`${PUBLIC_ORIGIN}/facilities`);
    await areasPromise;

    const citySelect = page.getByLabel(/Lọc theo tỉnh thành/i);
    await expect(async () => {
      const cityCount = await citySelect.locator('option').count();
      expect(cityCount).toBeGreaterThan(10);
    }).toPass();

    const filterResPromise = page.waitForResponse(
      (r) =>
        r.url().includes('/api/v1/public/facilities') &&
        r.url().includes('city=') &&
        r.status() === 200,
    );
    await citySelect.selectOption('Thành phố Hà Nội');
    await filterResPromise;
  });

  test('[LIVE-03] /admin/facilities creates facility with API Province/Ward + Street Address and cleans up', async ({
    page,
  }) => {
    await loginAsAdmin(page);
    const runId = Date.now().toString().slice(-7);
    const facilityName = `Phòng khám Live Address ${runId}`;
    const email = `live.addr.${runId}@test.famidoc.vn`;
    const phone = `095${runId}`;

    await page.goto(`${ADMIN_ORIGIN}/admin/facilities?onboardingStatus=ALL&sort=NEWEST`);
    await page.getByRole('button', { name: /Tạo CSYT|Tạo Cơ sở Y tế mới/i }).first().click();

    const dialog = page.getByRole('dialog', { name: 'Tạo tài khoản Cơ sở Y tế mới' });
    await expect(dialog).toBeVisible();

    const provinceSelect = dialog.getByLabel(/^Tỉnh \/ Thành phố/i);
    const wardSelect = dialog.getByLabel(/^Phường \/ Xã/i);

    await expect(wardSelect).toBeDisabled();
    await expect(async () => {
      expect(await provinceSelect.locator('option').count()).toBeGreaterThan(10);
    }).toPass();

    await provinceSelect.selectOption('Thành phố Hà Nội');
    await expect(wardSelect).toBeEnabled();
    await wardSelect.selectOption('Phường Bạch Mai');

    await dialog.getByLabel(/^Tên Cơ sở Y tế/i).fill(facilityName);
    await dialog.getByLabel(/^Địa chỉ cụ thể/i).fill('10 Phố Huế');
    await dialog.getByLabel(/^Người đại diện/i).fill('TS.BS Nguyễn Văn Live');
    await dialog.getByLabel(/^Email liên hệ/i).fill(email);
    await dialog.getByLabel(/^Số di động người đại diện/i).fill(phone);

    await expect(
      dialog.getByText('Địa chỉ đầy đủ: 10 Phố Huế, Phường Bạch Mai, Thành phố Hà Nội'),
    ).toBeVisible();

    const createResPromise = page.waitForResponse(
      (r) => r.url().includes('/api/v1/admin/facilities') && r.request().method() === 'POST',
    );
    await dialog.getByRole('button', { name: 'Khởi tạo & Gửi Email' }).click();
    const createRes = await createResPromise;
    expect(createRes.status()).toBe(201);

    const createdJson = await createRes.json();
    const createdId = createdJson?.data?.id ?? createdJson?.id;
    const createdAddress = createdJson?.data?.address ?? createdJson?.address;
    expect(createdAddress).toBe('10 Phố Huế, Phường Bạch Mai, Thành phố Hà Nội');

    if (createdId) {
      const cookies = await page.context().cookies(ADMIN_ORIGIN);
      const tokenCookie = cookies.find((c) => c.name === 'famidoc_token')?.value;
      if (tokenCookie) {
        await page.request.delete(`${API_BASE}/api/v1/admin/facilities/${createdId}`, {
          headers: { Authorization: `Bearer ${tokenCookie}` },
          data: { reason: 'Cleanup E2E live test' },
        });
      }
    }
  });
});
