import { expect, test, type Page } from '@playwright/test';

const ADMIN_ORIGIN = process.env.E2E_ADMIN_ORIGIN || 'http://admin.localhost:3000';
const PUBLIC_ORIGIN = process.env.E2E_PUBLIC_ORIGIN || 'http://localhost:3000';
const API_BASE = process.env.E2E_API_URL || 'http://127.0.0.1:4000';
const ADMIN_EMAIL = process.env.E2E_ADMIN_EMAIL || 'admin@demo.famidoc.invalid';
const ADMIN_PASSWORD = process.env.E2E_ADMIN_PASSWORD || 'Famidoc@123';
const FAMILY_EMAIL = process.env.E2E_FAMILY_EMAIL || 'family2@demo.famidoc.invalid';
const FAMILY_PASSWORD = process.env.E2E_FAMILY_PASSWORD || 'Famidoc@123';

async function loginAs(
  page: Page,
  origin: string,
  email: string,
  password: string,
  role: 'ADMIN' | 'FAMILY_REP',
) {
  const loginRes = await page.request.post(`${API_BASE}/api/v1/auth/login`, {
    data: { email, password },
  });
  expect(loginRes.ok()).toBeTruthy();
  const json = await loginRes.json();
  const payload = json?.data ?? json;
  const token: string = payload?.accessToken ?? payload?.token ?? '';
  expect(token.length).toBeGreaterThan(10);
  const user = payload?.user ?? { id: `e2e-${role.toLowerCase()}`, email, role };
  const cookieDomain = new URL(origin).hostname;

  await page.context().addCookies([
    { name: 'famidoc_role', value: role, domain: cookieDomain, path: '/' },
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
    { t: token, u: user, r: role },
  );

  return token;
}

test.describe('Live E2E (FE 3000 + BE 4000): Sync New Contract Templates', () => {
  test('Backend 4-party stateless PDF preview returns valid PDF binary', async ({ page }) => {
    const familyToken = await loginAs(page, PUBLIC_ORIGIN, FAMILY_EMAIL, FAMILY_PASSWORD, 'FAMILY_REP');

    const pkgRes = await page.request.get(`${API_BASE}/api/v1/public/packages`);
    expect(pkgRes.ok()).toBeTruthy();
    const pkgJson = await pkgRes.json();
    const pkgData = pkgJson?.data ?? pkgJson;
    const packages = Array.isArray(pkgData) ? pkgData : pkgData?.items ?? [];
    expect(packages.length).toBeGreaterThan(0);

    const docRes = await page.request.get(`${API_BASE}/api/v1/public/doctors`);
    expect(docRes.ok()).toBeTruthy();
    const docJson = await docRes.json();
    const docData = docJson?.data ?? docJson;
    const doctors = Array.isArray(docData) ? docData : docData?.items ?? [];
    expect(doctors.length).toBeGreaterThan(0);

    const previewRes = await page.request.post(`${API_BASE}/api/v1/contracts/four-party/preview-pdf`, {
      headers: { Authorization: `Bearer ${familyToken}` },
      data: { packageId: packages[0].id, doctorId: doctors[0].id, memberCount: 2 },
    });
    expect([200, 201]).toContain(previewRes.status());
    expect(previewRes.headers()['content-type']).toContain('application/pdf');
    const pdfBuffer = await previewRes.body();
    expect(pdfBuffer.byteLength).toBeGreaterThan(10_000);
    expect(pdfBuffer.subarray(0, 5).toString('ascii')).toBe('%PDF-');
  });

  test('Admin B2B contract edit view reflects 8-article terms without obsolete 10-article text', async ({
    page,
  }) => {
    const adminToken = await loginAs(page, ADMIN_ORIGIN, ADMIN_EMAIL, ADMIN_PASSWORD, 'ADMIN');

    const listRes = await page.request.get(`${API_BASE}/api/v1/contracts/staffing`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    expect(listRes.ok()).toBeTruthy();
    const listJson = await listRes.json();
    const listData = listJson?.data ?? listJson;
    const contracts = Array.isArray(listData) ? listData : listData?.items ?? [];
    expect(contracts.length).toBeGreaterThan(0);

    await page.goto(`${ADMIN_ORIGIN}/admin/contracts/${contracts[0].id}/edit?type=b2b`, {
      waitUntil: 'networkidle',
    });

    await expect(page.getByText(/8 Điều khoản chuẩn B2B/i)).toBeVisible({ timeout: 15_000 });
    await expect(page.getByText(/10 Điều khoản chuẩn B2B/i)).toHaveCount(0);
    await expect(page.getByText(/Điều 5\.2\.a/)).toHaveCount(0);
  });

  test('Family official contract viewer loads live contract from backend with updated title', async ({
    page,
  }) => {
    let contracts: Array<{ id: string }> = [];
    for (const candidateEmail of [
      FAMILY_EMAIL,
      'family.demo.20261204@famidoc.vn',
      'family@demo.famidoc.invalid',
      'family1@demo.famidoc.invalid',
    ]) {
      const loginTry = await page.request.post(`${API_BASE}/api/v1/auth/login`, {
        data: { email: candidateEmail, password: FAMILY_PASSWORD },
      });
      if (!loginTry.ok()) continue;
      const loginJson = await loginTry.json();
      const tok = loginJson?.data?.accessToken ?? loginJson?.data?.token ?? loginJson?.accessToken ?? '';
      if (!tok) continue;
      const listRes = await page.request.get(`${API_BASE}/api/v1/contracts/medical`, {
        headers: { Authorization: `Bearer ${tok}` },
      });
      if (!listRes.ok()) continue;
      const listJson = await listRes.json();
      const listData = listJson?.data ?? listJson;
      const arr = Array.isArray(listData) ? listData : listData?.items ?? [];
      if (arr.length > 0) {
        await loginAs(page, PUBLIC_ORIGIN, candidateEmail, FAMILY_PASSWORD, 'FAMILY_REP');
        contracts = arr;
        break;
      }
    }

    test.skip(contracts.length === 0, 'No medical contracts seeded for demo family accounts');

    await page.goto(`${PUBLIC_ORIGIN}/family/subscription/contract?contractId=${contracts[0].id}`, {
      waitUntil: 'networkidle',
    });

    await expect(
      page.getByRole('heading', { name: /HỢP ĐỒNG DỊCH VỤ CHĂM SÓC SỨC KHỎE GIA ĐÌNH/i }),
    ).toBeVisible({ timeout: 15_000 });
  });
});
