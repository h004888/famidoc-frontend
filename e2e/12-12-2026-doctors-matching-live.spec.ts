import { expect, test, type Page } from '@playwright/test';

const PUBLIC_ORIGIN = process.env.E2E_PUBLIC_ORIGIN || 'http://localhost:3000';
const API_BASE = process.env.E2E_API_URL || 'http://127.0.0.1:4000';
const FAMILY_EMAIL = process.env.E2E_FAMILY_EMAIL || 'family2@demo.famidoc.invalid';
const FAMILY_PASSWORD = process.env.E2E_FAMILY_PASSWORD || 'Famidoc@123';
const DEFAULT_PACKAGE_ID = '82496f69-2e65-462f-b527-a16d38baa1c6';

async function loginAsFamily(page: Page) {
  const loginRes = await page.request.post(`${API_BASE}/api/v1/auth/login`, {
    data: { email: FAMILY_EMAIL, password: FAMILY_PASSWORD },
  });
  expect(loginRes.ok()).toBeTruthy();
  const json = await loginRes.json();
  const payload = json?.data ?? json;
  const token: string = payload?.accessToken ?? payload?.token ?? '';
  expect(token.length).toBeGreaterThan(10);
  const user = payload?.user ?? {
    id: 'family-e2e',
    email: FAMILY_EMAIL,
    role: 'FAMILY_REP',
  };
  const cookieDomain = new URL(PUBLIC_ORIGIN).hostname;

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
}

test.describe('Live E2E (FE 3000 + BE 4000): /doctors/matching', () => {
  test('[MATCH-LIVE-01] Guest (chua dang nhap) dung duoc /doctors/matching ma khong bi redirect sang /login', async ({
    page,
  }) => {
    const packagesPromise = page.waitForResponse(
      (r) => r.url().includes('/api/v1/public/packages') && r.status() === 200,
    );
    const optionsPromise = page.waitForResponse(
      (r) => r.url().includes('/api/v1/matching/options') && r.status() === 200,
    );
    const pricingPromise = page.waitForResponse(
      (r) => r.url().includes('/api/v1/pricing-policy') && r.status() === 200,
    );
    const familyCtxPromise = page.waitForResponse(
      (r) => r.url().includes('/api/v1/matching/family-context') && r.status() === 200,
    );

    await page.goto(
      `${PUBLIC_ORIGIN}/doctors/matching?packageId=${DEFAULT_PACKAGE_ID}&members=1`,
    );

    await Promise.all([
      packagesPromise,
      optionsPromise,
      pricingPromise,
      familyCtxPromise,
    ]);

    // Khong bi redirect sang /login
    await expect(page).toHaveURL(/\/doctors\/matching/);
    await expect(page.getByTestId('family-context-banner')).toHaveCount(0);

    // Khong tick san mac dinh nhom tuoi va nhu cau
    const elderlyTag = page.getByRole('button', { name: 'Người cao tuổi (≥60 tuổi)' });
    const periodicTag = page.getByRole('button', { name: 'Khám định kỳ cả nhà' });
    await expect(elderlyTag).toHaveAttribute('aria-pressed', 'false');
    await expect(periodicTag).toHaveAttribute('aria-pressed', 'false');

    await elderlyTag.click();
    await periodicTag.click();

    const matchPromise = page.waitForResponse(
      (r) =>
        r.url().includes('/api/v1/matching/doctors') &&
        r.request().method() === 'POST' &&
        r.status() === 200,
    );
    await page.getByRole('button', { name: /Tìm bác sĩ phù hợp ngay/i }).click();
    await matchPromise;

    await expect(
      page
        .getByTestId('matching-results-screen')
        .or(page.getByTestId('matching-platform-full-banner')),
    ).toBeVisible({ timeout: 20_000 });
  });

  test('[MATCH-LIVE-02] Logged-in FAMILY_REP loads real options, family-context, availability & full matching results', async ({
    page,
  }) => {
    await loginAsFamily(page);

    const packagesPromise = page.waitForResponse(
      (r) => r.url().includes('/api/v1/public/packages') && r.status() === 200,
    );
    const optionsPromise = page.waitForResponse(
      (r) => r.url().includes('/api/v1/matching/options') && r.status() === 200,
    );
    const pricingPromise = page.waitForResponse(
      (r) => r.url().includes('/api/v1/pricing-policy') && r.status() === 200,
    );
    const familyCtxPromise = page.waitForResponse(
      (r) => r.url().includes('/api/v1/matching/family-context') && r.status() === 200,
    );

    await page.goto(
      `${PUBLIC_ORIGIN}/doctors/matching?packageId=${DEFAULT_PACKAGE_ID}&members=1`,
    );

    await Promise.all([
      packagesPromise,
      optionsPromise,
      pricingPromise,
      familyCtxPromise,
    ]);

    // Khong co noi dung ngoai nghiep vu
    await expect(page.getByText(/Ưu tiên hình thức/i)).toHaveCount(0);
    await expect(page.getByText(/Thời gian thuận tiện/i)).toHaveCount(0);

    // PricingTierPicker hien thi so bac si san sang tu API
    const picker = page.getByTestId('pricing-tier-picker');
    await expect(picker).toBeVisible();
    await expect(picker).toContainText(/bác sĩ sẵn sàng|Tạm hết bác sĩ nhận mới/i);

    // Neu co banner ho so gia dinh thi checkbox useFamilyHealthProfile hoat dong
    const familyBanner = page.getByTestId('family-context-banner');
    if ((await familyBanner.count()) > 0) {
      await expect(familyBanner).toBeVisible();
    } else {
      const elderlyTag = page.getByRole('button', { name: 'Người cao tuổi (≥60 tuổi)' });
      await expect(elderlyTag).toHaveAttribute('aria-pressed', 'false');
    }

    // Dam bao co it nhat 1 nhu cau duoc chon truoc khi submit
    const periodicTag = page.getByRole('button', { name: 'Khám định kỳ cả nhà' });
    if ((await periodicTag.getAttribute('aria-pressed')) !== 'true') {
      await periodicTag.click();
    }

    const nearbyCheckbox = page.getByLabel(/quận\/phường lân cận/i);
    await expect(nearbyCheckbox).toBeChecked();

    // Submit tim bac si -> goi API that POST /api/v1/matching/doctors
    const matchPromise = page.waitForResponse(
      (r) =>
        r.url().includes('/api/v1/matching/doctors') &&
        r.request().method() === 'POST' &&
        r.status() === 200,
    );
    await page.getByRole('button', { name: /Tìm bác sĩ phù hợp ngay/i }).click();
    await matchPromise;

    const resultScreen = page.getByTestId('matching-results-screen');
    const fullBanner = page.getByTestId('matching-platform-full-banner');
    await expect(resultScreen.or(fullBanner)).toBeVisible({ timeout: 20_000 });

    if (await resultScreen.isVisible()) {
      const topCard = page.getByTestId('matching-top1-card');
      await expect(topCard).toBeVisible();
      await expect(topCard).toContainText(/% phù hợp/);
      await expect(topCard).toContainText(/Còn \d+\/\d+ chỗ/);
      await expect(topCard).toContainText(/đánh giá/);
      await expect(topCard).toContainText(/Lý do gợi ý:/);
      await expect(page.getByTestId('matching-top1-price')).toBeVisible();

      const altCard = page.getByTestId('matching-alt-card-2');
      if ((await altCard.count()) > 0) {
        await expect(altCard).toBeVisible();
        await expect(page.getByTestId('matching-alt-price-2')).toBeVisible();
      }
    }
  });
});
