import { expect, test, type Page } from '@playwright/test';
import path from 'node:path';
import fs from 'node:fs';

const SCREENSHOT_DIR = path.resolve(process.cwd(), 'e2e/screenshots/refine-ui-and-care-flows');
fs.mkdirSync(SCREENSHOT_DIR, { recursive: true });

async function snap(page: Page, filename: string) {
  await page.screenshot({ path: path.join(SCREENSHOT_DIR, filename), fullPage: true });
}

const FAMILY_ORIGIN = process.env.E2E_FAMILY_ORIGIN || 'http://localhost:3000';
const DOCTOR_ORIGIN = process.env.E2E_DOCTOR_ORIGIN || 'http://bacsi.localhost:3000';
const FACILITY_ORIGIN = process.env.E2E_FACILITY_ORIGIN || 'http://csyt.localhost:3000';
const API_BASE = process.env.E2E_API_URL || 'http://127.0.0.1:4000';

const PASSWORD = process.env.E2E_PASSWORD || 'Famidoc@123';
const FAMILY_EMAIL = process.env.E2E_FAMILY_EMAIL || 'hungpxhe186353@gmail.com';
const DOCTOR_ACTIVE_EMAIL = process.env.E2E_DOCTOR_ACTIVE_EMAIL || 'doctor_7@famidoc.vn';
const DOCTOR_EXPIRED_EMAIL = process.env.E2E_DOCTOR_EXPIRED_EMAIL || 'doctor_1@famidoc.vn';
const FACILITY_EMAIL = process.env.E2E_FACILITY_EMAIL || 'facility_1@famidoc.vn';

const ACTIVE_CONTRACT_ID = '13221a20-669d-4ba9-af33-82e086a10c68';
const EXPIRED_CONTRACT_ID = 'e2e00000-0000-4000-8000-000000000001';
const FAMILY_ID = '16babb6a-5ce9-44fd-9528-fa66cf9bb933';

async function loginAs(
  page: Page,
  email: string,
  expectedRole: 'FAMILY_REP' | 'DOCTOR' | 'HEALTHCARE_FACILITY',
  origin: string,
): Promise<string> {
  const loginRes = await page.request.post(`${API_BASE}/api/v1/auth/login`, {
    data: { email, password: PASSWORD },
  });
  expect(loginRes.ok(), `Login failed for ${email}: ${loginRes.status()}`).toBeTruthy();
  const json = await loginRes.json();
  const payload = json?.data ?? json;
  const token: string = payload?.accessToken ?? payload?.token ?? '';
  const user = payload?.user ?? { id: 'e2e-user', email, role: expectedRole };
  const cookieDomain = new URL(origin).hostname;

  await page.context().addCookies([
    { name: 'famidoc_role', value: expectedRole, domain: cookieDomain, path: '/' },
    { name: 'famidoc_token', value: token, domain: cookieDomain, path: '/' },
    {
      name: 'famidoc_user',
      value: encodeURIComponent(JSON.stringify(user)),
      domain: cookieDomain,
      path: '/',
    },
  ]);

  await page.addInitScript(
    ({ r, t, u }) => {
      window.localStorage.setItem('famidoc_role', r);
      window.localStorage.setItem('famidoc_token', t);
      window.localStorage.setItem('famidoc_user', JSON.stringify(u));
    },
    { r: expectedRole, t: token, u: user },
  );

  return token;
}

test.describe('E2E Verification: refine-ui-and-care-flows', () => {
  test('1. Family Dashboard, Billing & Billing Detail UI/copy', async ({ page }) => {
    const token = await loginAs(page, FAMILY_EMAIL, 'FAMILY_REP', FAMILY_ORIGIN);

    // /family
    await page.goto(`${FAMILY_ORIGIN}/family`);
    await page.waitForLoadState('networkidle');
    await expect(page.locator('body')).not.toContainText('Ban quản trị');
    await snap(page, '01-family-dashboard.png');

    // /family/billing
    await page.goto(`${FAMILY_ORIGIN}/family/billing`);
    await page.waitForLoadState('networkidle');
    await expect(page.locator('body')).not.toContainText('# MC25D8DDB25C84485BBD6974E387D42A74');
    await expect(page.locator('body')).not.toContainText('Ban quản trị');
    await snap(page, '02-family-billing.png');

    // Lấy 1 billing/payment ID thật từ API để mở /family/billing/[id]
    const billingRes = await page.request.get(`${API_BASE}/api/v1/payments/family/history`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (billingRes.ok()) {
      const bJson = await billingRes.json();
      const items = bJson?.data?.items ?? bJson?.data ?? [];
      if (Array.isArray(items) && items.length > 0 && items[0]?.id) {
        await page.goto(`${FAMILY_ORIGIN}/family/billing/${items[0].id}`);
        await page.waitForLoadState('networkidle');
        const bodyText = await page.locator('body').innerText();
        expect(bodyText).not.toContain('(Gross)');
        expect(bodyText).not.toContain('Thuế GTGT (VAT)');
        expect(bodyText).not.toContain('MATCHED');
        expect(bodyText).not.toMatch(/PKG_\d+_/);
        await snap(page, '03-family-billing-detail.png');
      }
    }
  });

  test('2. Family Medical Book: đại diện lên đầu & nhãn mô tả lần khám', async ({ page }) => {
    await loginAs(page, FAMILY_EMAIL, 'FAMILY_REP', FAMILY_ORIGIN);
    await page.goto(`${FAMILY_ORIGIN}/family/medical-book`);
    await page.waitForLoadState('networkidle');

    const memberItems = page.locator('li').filter({ hasText: /Đại diện|Con|Vợ|Chồng|Bố|Mẹ/ });
    const count = await memberItems.count();
    if (count > 0) {
      const firstText = await memberItems.first().innerText();
      expect(firstText).toContain('Đại diện');
    }

    // Kiểm tra nhãn mô tả lần khám nếu có visit
    const visitTrigger = page.getByText(/Tại nhà|Video|Trực tiếp/i).first();
    if (await visitTrigger.isVisible().catch(() => false)) {
      await visitTrigger.click().catch(() => {});
      await page.waitForTimeout(500);
      const bodyText = await page.locator('body').innerText();
      if (bodyText.includes('Diễn tiến:')) {
        expect(bodyText).toContain('Người:');
        expect(bodyText).toContain('Bác sĩ:');
        expect(bodyText).toContain('Hình thức khám:');
      }
    }
    await snap(page, '04-family-medical-book.png');
  });

  test('3. Family Appointments: ẩn nút Phòng tư vấn Video ở header & sidebar khi hết lượt', async ({
    page,
  }) => {
    await loginAs(page, FAMILY_EMAIL, 'FAMILY_REP', FAMILY_ORIGIN);
    await page.goto(`${FAMILY_ORIGIN}/family/appointments`);
    await page.waitForLoadState('networkidle');

    const pageHeader = page.locator('header').filter({ hasText: 'Lịch Hẹn Tư Vấn Gia Đình' });
    await expect(pageHeader).toBeVisible();
    // Cả header lẫn sidebar trái đều không còn link Phòng tư vấn Video khi remaining_telehealth = 0
    await expect(page.getByRole('link', { name: /Phòng tư vấn Video/i })).toHaveCount(0);
    await snap(page, '05-family-appointments.png');
  });

  test('4. Family Messages: giao diện 2 cột & xem lịch sử gói hết hạn read-only', async ({
    page,
  }) => {
    await loginAs(page, FAMILY_EMAIL, 'FAMILY_REP', FAMILY_ORIGIN);
    await page.goto(`${FAMILY_ORIGIN}/family/messages`);
    await page.waitForLoadState('networkidle');

    await expect(page.getByRole('button', { name: 'Hết hạn', exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'Hết hạn', exact: true }).click();

    await expect(page.getByText('Trần Trung Dũng').first()).toBeVisible();
    await page.getByText('Trần Trung Dũng').first().click();

    await expect(page.getByText('Tin nhan lich su goi da het han E2E')).toBeVisible();
    await expect(page.getByText(/Gói chăm sóc đã kết thúc/i)).toBeVisible();
    await snap(page, '06-family-messages-expired.png');
  });

  test('5. Family Feedback & Contact UI/copy', async ({ page }) => {
    await loginAs(page, FAMILY_EMAIL, 'FAMILY_REP', FAMILY_ORIGIN);

    await page.goto(`${FAMILY_ORIGIN}/family/feedback`);
    await page.waitForLoadState('networkidle');
    const feedbackText = await page.locator('body').innerText();
    expect(feedbackText).not.toContain('Ban quản trị');
    expect(feedbackText).not.toContain('đang chờ gia đình gửi giải trình');
    await expect(page.getByRole('button', { name: 'Gửi giải trình' })).toHaveCount(0);
    await snap(page, '07-family-feedback.png');

    await page.goto(`${FAMILY_ORIGIN}/contact`);
    await page.waitForLoadState('networkidle');
    const contactText = await page.locator('body').innerText();
    expect(contactText).not.toContain('72 Lê Thánh Tôn');
    expect(contactText).not.toContain('49 Hai Bà Trưng');
    await expect(page.locator('iframe[src*="google.com/maps"]')).toHaveCount(0);
    await snap(page, '08-contact.png');
  });

  test('6. Facility Legal Profile: label Tên Cơ Sở Y Tế', async ({ page }) => {
    await loginAs(page, FACILITY_EMAIL, 'HEALTHCARE_FACILITY', FACILITY_ORIGIN);
    await page.goto(`${FACILITY_ORIGIN}/facility/legal-profile`);
    await page.waitForLoadState('networkidle');

    const bodyText = await page.locator('body').innerText();
    expect(bodyText).not.toContain('Tên Pháp Nhân Cơ Sở Y Tế');
    expect(bodyText).toContain('Tên Cơ Sở Y Tế');
    await snap(page, '09-facility-legal-profile.png');
  });

  test('7. Doctor Dashboard, Profile, Verification, Families & Encounters', async ({ page }) => {
    await loginAs(page, DOCTOR_ACTIVE_EMAIL, 'DOCTOR', DOCTOR_ORIGIN);

    // /doctor
    await page.goto(`${DOCTOR_ORIGIN}/doctor`, { waitUntil: 'domcontentloaded' });
    await expect(page.getByRole('heading', { level: 1, name: /Lịch hôm nay/i })).toBeVisible({
      timeout: 15000,
    });
    await page.waitForTimeout(1000);
    const dashText = await page.locator('body').innerText();
    expect(dashText).not.toContain('Ca trực hôm nay');
    expect(dashText).not.toContain('xung đột lịch trực');
    expect(dashText).not.toContain('lịch trực');
    expect(dashText).not.toContain('Ban quản trị');
    await snap(page, '10-doctor-dashboard.png');

    // /doctor/profile
    await page.goto(`${DOCTOR_ORIGIN}/doctor/profile`, { waitUntil: 'domcontentloaded' });
    const fileInput = page.locator('input#avatar-immediate-input');
    await expect(fileInput).toHaveCount(1, { timeout: 15000 });
    const profileText = await page.locator('body').innerText();
    expect(profileText).not.toContain(
      'Bằng Bác sĩ đa khoa, Thạc sĩ, Chuyên khoa I/II hoặc Tiến sĩ Y khoa.',
    );
    await snap(page, '11-doctor-profile.png');

    // /doctor/verification
    await page.goto(`${DOCTOR_ORIGIN}/doctor/verification`, { waitUntil: 'domcontentloaded' });
    await expect(page.getByText('Định mức hộ gia đình')).toBeVisible({ timeout: 15000 });
    const verText = await page.locator('body').innerText();
    expect(verText).not.toContain('Định mức Panel');
    await snap(page, '12-doctor-verification.png');

    // /doctor/families
    await page.goto(`${DOCTOR_ORIGIN}/doctor/families`, { waitUntil: 'domcontentloaded' });
    await expect(page.getByRole('columnheader', { name: 'Nhóm chăm sóc' })).toBeVisible({
      timeout: 15000,
    });
    const famText = await page.locator('body').innerText();
    expect(famText).not.toContain('Nhóm chăm sóc & Liên hệ');
    await snap(page, '13-doctor-families.png');

    // /doctor/families/[id]
    await page.goto(`${DOCTOR_ORIGIN}/doctor/families/${ACTIVE_CONTRACT_ID}`, {
      waitUntil: 'domcontentloaded',
    });
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible({ timeout: 15000 });
    await page.waitForTimeout(1000);
    await expect(page.getByRole('button', { name: 'Yêu cầu sửa' })).toHaveCount(0);
    await snap(page, '14-doctor-family-detail.png');

    // /doctor/encounters
    await page.goto(`${DOCTOR_ORIGIN}/doctor/encounters`, { waitUntil: 'domcontentloaded' });
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible({ timeout: 15000 });
    await page.waitForTimeout(1000);
    const encText = await page.locator('body').innerText();
    expect(encText).not.toContain('Đang khám / Chờ chốt hồ sơ');
    expect(encText).not.toContain('Đã hoàn tất (xem lại)');
    await snap(page, '15-doctor-encounters.png');
  });

  test('8. Backend PHI Access Control: EXPIRED & CANCELLED bị chặn đọc PHI', async ({ page }) => {
    // doctor_1@famidoc.vn chỉ có hợp đồng EXPIRED với FAMILY_ID
    const docToken = await loginAs(page, DOCTOR_EXPIRED_EMAIL, 'DOCTOR', DOCTOR_ORIGIN);

    const famListRes = await page.request.get(`${API_BASE}/api/v1/doctors/me/families`, {
      headers: { Authorization: `Bearer ${docToken}` },
    });
    expect(famListRes.ok()).toBeTruthy();
    const famListJson = await famListRes.json();
    const famRows = famListJson?.data?.items ?? famListJson?.data ?? [];
    const hasExpiredContract = Array.isArray(famRows)
      ? famRows.some(
          (r: { id?: string; contractId?: string }) =>
            r.id === EXPIRED_CONTRACT_ID || r.contractId === EXPIRED_CONTRACT_ID,
        )
      : false;
    expect(hasExpiredContract).toBe(false);

    // Thử gọi trực tiếp detail hợp đồng hết hạn ở doctor-families -> phải bị chặn (403/404)
    const famDetailRes = await page.request.get(
      `${API_BASE}/api/v1/doctors/me/families/${EXPIRED_CONTRACT_ID}`,
      { headers: { Authorization: `Bearer ${docToken}` } },
    );
    expect([403, 404]).toContain(famDetailRes.status());

    // Care-chat vẫn giữ quyền đọc read-only
    const chatRes = await page.request.get(
      `${API_BASE}/api/v1/care-chat/conversations/${EXPIRED_CONTRACT_ID}/messages`,
      { headers: { Authorization: `Bearer ${docToken}` } },
    );
    expect(chatRes.ok()).toBeTruthy();
  });

  test('9. Backend AI Matching: cho phép báo giá & chọn bác sĩ #2-#4', async ({ page }) => {
    const famToken = await loginAs(page, FAMILY_EMAIL, 'FAMILY_REP', FAMILY_ORIGIN);

    // Tìm 1 gói dịch vụ từ API
    const pkgRes = await page.request.get(`${API_BASE}/api/v1/care-packages`);
    expect(pkgRes.ok()).toBeTruthy();
    const pkgJson = await pkgRes.json();
    const pkgs = pkgJson?.data?.items ?? pkgJson?.data ?? [];
    expect(Array.isArray(pkgs) && pkgs.length > 0).toBeTruthy();
    const pkgId = pkgs[0].id;

    // Gọi match bác sĩ AI
    const matchRes = await page.request.post(`${API_BASE}/api/v1/doctors/match`, {
      headers: { Authorization: `Bearer ${famToken}` },
      data: {
        familyId: FAMILY_ID,
        packageId: pkgId,
      },
    });
    if (matchRes.ok()) {
      const mJson = await matchRes.json();
      const mData = mJson?.data ?? mJson;
      const sessionId = mData?.matchingSessionId;
      const alts = mData?.alternatives ?? [];
      if (sessionId && Array.isArray(alts) && alts.length > 0) {
        const secondDoctorId = alts[0]?.doctor?.id;
        expect(secondDoctorId).toBeTruthy();

        const quoteRes = await page.request.post(`${API_BASE}/api/v1/care-packages/${pkgId}/quote`, {
          headers: { Authorization: `Bearer ${famToken}` },
          data: {
            matchingSessionId: sessionId,
            doctorId: secondDoctorId,
          },
        });
        expect(quoteRes.status(), await quoteRes.text()).toBeLessThan(400);
      }
    }
  });
});
