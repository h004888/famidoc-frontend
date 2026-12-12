import { expect, test, type Page } from '@playwright/test';

const ADMIN_ORIGIN = process.env.E2E_ADMIN_ORIGIN || 'http://admin.localhost:3000';
const PUBLIC_ORIGIN = process.env.E2E_PUBLIC_ORIGIN || 'http://localhost:3000';
const API_BASE = process.env.E2E_API_URL || 'http://127.0.0.1:4000';
const ADMIN_EMAIL = process.env.E2E_ADMIN_EMAIL || 'admin@demo.famidoc.invalid';
const ADMIN_PASSWORD = process.env.E2E_ADMIN_PASSWORD || 'Famidoc@123';
const FAMILY_EMAIL = process.env.E2E_FAMILY_EMAIL || 'family2@demo.famidoc.invalid';
const FAMILY_PASSWORD = process.env.E2E_FAMILY_PASSWORD || 'Famidoc@123';
const DEFAULT_PACKAGE_ID = '82496f69-2e65-462f-b527-a16d38baa1c6';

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

test.describe.serial('Live E2E (FE 3000 + BE 4000): Admin Matching Control & Policy Sync', () => {
  let adminToken = '';
  let initialConfig: Record<string, unknown> | null = null;

  test.beforeAll(async ({ request }) => {
    const loginRes = await request.post(`${API_BASE}/api/v1/auth/login`, {
      data: { email: ADMIN_EMAIL, password: ADMIN_PASSWORD },
    });
    expect(loginRes.ok()).toBeTruthy();
    const json = await loginRes.json();
    const payload = json?.data ?? json;
    adminToken = payload?.accessToken ?? payload?.token ?? '';
    expect(adminToken.length).toBeGreaterThan(10);

    const cfgRes = await request.get(`${API_BASE}/api/v1/admin/matching-config`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    expect(cfgRes.ok()).toBeTruthy();
    const cfgJson = await cfgRes.json();
    initialConfig = cfgJson?.data ?? cfgJson;
  });

  test.afterAll(async ({ request }) => {
    if (!adminToken || !initialConfig) return;
    await request.patch(`${API_BASE}/api/v1/admin/matching-config`, {
      headers: { Authorization: `Bearer ${adminToken}` },
      data: {
        enabled: initialConfig.enabled,
        endpointUrl: initialConfig.endpointUrl,
        modelName: initialConfig.modelName,
        questionType: initialConfig.questionType,
        timeoutMs: initialConfig.timeoutMs,
        maxCandidates: initialConfig.maxCandidates,
        minFitThreshold: initialConfig.minFitThreshold,
        fitWeight: initialConfig.fitWeight,
        vacancyWeight: initialConfig.vacancyWeight,
        tieBreakerMode: initialConfig.tieBreakerMode,
        defaultIncludeNearbyAreas: initialConfig.defaultIncludeNearbyAreas,
        fallbackAreaWeight: initialConfig.fallbackAreaWeight,
        maxAlternatives: initialConfig.maxAlternatives,
        sessionTtlHours: initialConfig.sessionTtlHours,
        minCandidatesBeforeRelax: initialConfig.minCandidatesBeforeRelax,
        allowFamilyProfilePrefill: initialConfig.allowFamilyProfilePrefill,
        promptInstruction: initialConfig.promptInstruction,
        scoreCriteriaDescriptions: initialConfig.scoreCriteriaDescriptions,
      },
    });
  });

  test('[ADMIN-MATCH-01] Admin updates weights (100/0), policy toggles, and 5-level criteria and persists to DB', async ({
    page,
  }) => {
    test.setTimeout(90_000);
    await loginAs(page, ADMIN_ORIGIN, ADMIN_EMAIL, ADMIN_PASSWORD, 'ADMIN');

    const getConfigPromise = page.waitForResponse(
      (r) =>
        r.url().includes('/api/v1/admin/matching-config') &&
        r.request().method() === 'GET' &&
        r.status() === 200,
    );

    await page.goto(`${ADMIN_ORIGIN}/admin/matching-config`);
    await getConfigPromise;

    await expect(page.getByTestId('admin-matching-config-view')).toBeVisible();
    await expect(page.getByLabel('Trọng số điểm Model')).toBeVisible();

    // Đặt fitWeight = 1.00 -> kiểm tra hiển thị 100% / 0% (không nhảy về 70/30)
    await page.getByLabel('Trọng số điểm Model').fill('1.00');
    await expect(page.getByText(/Độ phù hợp Model AI: 100%/)).toBeVisible();
    await expect(page.getByText(/Độ trống Slot \/ Cân bằng tải: 0%/)).toBeVisible();

    await page.getByLabel('Trọng số địa chỉ fallback').fill('0.60');
    await page.getByLabel('Số bác sĩ thay thế tối đa').fill('2');
    await page.getByLabel('Thời hạn phiên (giờ)').fill('36');
    await page.getByLabel('Ngưỡng nới lỏng học vị').fill('2');
    await page.getByLabel('Chỉ dẫn bổ sung cho AI').fill('E2E ưu tiên bác sĩ cùng quận');

    // Đảm bảo tắt defaultIncludeNearbyAreas và allowFamilyProfilePrefill
    const nearbySwitch = page.getByLabel('Mặc định gợi ý quận lân cận');
    if ((await nearbySwitch.getAttribute('aria-checked')) === 'true') {
      await nearbySwitch.click();
    }
    const prefillSwitch = page.getByLabel('Tự động nạp hồ sơ gia đình');
    if ((await prefillSwitch.getAttribute('aria-checked')) === 'true') {
      await prefillSwitch.click();
    }

    const patchPromise = page.waitForResponse(
      (r) =>
        r.url().includes('/api/v1/admin/matching-config') &&
        r.request().method() === 'PATCH' &&
        r.status() === 200,
    );
    await page.getByRole('button', { name: 'Lưu cấu hình' }).click();
    const patchRes = await patchPromise;
    expect(patchRes.ok()).toBeTruthy();

    // Reload kiểm tra dữ liệu lưu thật trong DB
    await page.reload();
    await expect(page.getByLabel('Trọng số điểm Model')).toHaveValue('1.00');
    await expect(page.getByLabel('Số bác sĩ thay thế tối đa')).toHaveValue('2');
    await expect(page.getByLabel('Chỉ dẫn bổ sung cho AI')).toHaveValue(
      'E2E ưu tiên bác sĩ cùng quận',
    );
    await expect(page.getByLabel('Mặc định gợi ý quận lân cận')).toHaveAttribute(
      'aria-checked',
      'false',
    );
    await expect(page.getByLabel('Tự động nạp hồ sơ gia đình')).toHaveAttribute(
      'aria-checked',
      'false',
    );
  });

  test('[ADMIN-MATCH-02] Family /doctors/matching syncs matchingPolicy from Backend (nearby=false, prefill=false, maxAlternatives<=2)', async ({
    page,
  }) => {
    test.setTimeout(90_000);
    await loginAs(page, PUBLIC_ORIGIN, FAMILY_EMAIL, FAMILY_PASSWORD, 'FAMILY_REP');

    let familyContextCalled = false;
    page.on('request', (req) => {
      if (req.url().includes('/api/v1/matching/family-context')) {
        familyContextCalled = true;
      }
    });

    const optionsPromise = page.waitForResponse(
      (r) => r.url().includes('/api/v1/matching/options') && r.status() === 200,
    );

    await page.goto(
      `${PUBLIC_ORIGIN}/doctors/matching?packageId=${DEFAULT_PACKAGE_ID}&members=1`,
    );
    const optionsRes = await optionsPromise;
    const optionsJson = await optionsRes.json();
    const optionsPayload = optionsJson?.data ?? optionsJson;
    expect(optionsPayload.matchingPolicy).toEqual({
      defaultIncludeNearbyAreas: false,
      allowFamilyProfilePrefill: false,
    });

    const nearbyCheckbox = page.getByLabel(/quận\/phường lân cận/i);
    await expect(nearbyCheckbox).not.toBeChecked();
    expect(familyContextCalled).toBe(false);

    // Chọn nhu cầu và tìm bác sĩ thật qua API
    await page.getByRole('button', { name: 'Khám định kỳ cả nhà' }).click();
    const matchPromise = page.waitForResponse(
      (r) =>
        r.url().includes('/api/v1/matching/doctors') &&
        r.request().method() === 'POST' &&
        r.status() === 200,
    );
    await page.getByRole('button', { name: /Tìm bác sĩ phù hợp ngay/i }).click();
    const matchRes = await matchPromise;
    const matchJson = await matchPromise.then((r) => r.json()).catch(() => null);
    void matchRes;
    if (matchJson?.data?.outcome === 'MATCHED') {
      expect(matchJson.data.alternatives.length).toBeLessThanOrEqual(2);
    }

    await expect(
      page
        .getByTestId('matching-results-screen')
        .or(page.getByTestId('matching-platform-full-banner')),
    ).toBeVisible({ timeout: 20_000 });
  });
});
