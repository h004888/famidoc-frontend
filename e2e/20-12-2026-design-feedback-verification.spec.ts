import { expect, test, type Locator, type Page } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';

const SCREENSHOT_DIR = path.resolve(
  process.cwd(),
  'e2e/screenshots/design-feedback-verification',
);
fs.mkdirSync(SCREENSHOT_DIR, { recursive: true });

const API_BASE = process.env.E2E_API_URL || 'http://127.0.0.1:4000';
const FAMILY_ORIGIN = process.env.E2E_FAMILY_ORIGIN || 'http://localhost:3000';
const DOCTOR_ORIGIN = process.env.E2E_DOCTOR_ORIGIN || 'http://bacsi.localhost:3000';
const ADMIN_ORIGIN = process.env.E2E_ADMIN_ORIGIN || 'http://admin.localhost:3000';

const PASSWORD = process.env.E2E_PASSWORD || 'Famidoc@123';
const FAMILY_EMAIL = process.env.E2E_FAMILY_EMAIL || 'hungpxhe186353@gmail.com';
const DOCTOR_EMAIL = process.env.E2E_DOCTOR_EMAIL || 'doctor_7@famidoc.vn';
const ADMIN_EMAIL = process.env.E2E_ADMIN_EMAIL || 'admin@demo.famidoc.invalid';

async function loginAs(
  page: Page,
  origin: string,
  email: string,
  expectedRole: 'FAMILY_REP' | 'DOCTOR' | 'ADMIN',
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

async function highlightRedBoxes(
  page: Page,
  targets: Array<{ locator: Locator; label: string }>,
) {
  await page.evaluate(() => {
    document.querySelectorAll('[data-e2e-red-highlight]').forEach((el) => el.remove());
  });

  for (const { locator, label } of targets) {
    const count = await locator.count();
    if (count === 0) continue;
    const el = locator.first();
    await el.scrollIntoViewIfNeeded().catch(() => {});
    const box = await el.boundingBox();
    if (!box || box.width === 0 || box.height === 0) continue;

    await page.evaluate(
      ({ b, text }) => {
        const overlay = document.createElement('div');
        overlay.setAttribute('data-e2e-red-highlight', 'true');
        overlay.style.position = 'fixed';
        overlay.style.left = `${Math.max(2, b.x - 4)}px`;
        overlay.style.top = `${Math.max(2, b.y - 4)}px`;
        overlay.style.width = `${b.width + 8}px`;
        overlay.style.height = `${b.height + 8}px`;
        overlay.style.border = '3px solid #ef4444';
        overlay.style.borderRadius = '10px';
        overlay.style.boxShadow = '0 0 0 4px rgba(239, 68, 68, 0.2)';
        overlay.style.pointerEvents = 'none';
        overlay.style.zIndex = '2147483647';

        const badge = document.createElement('div');
        badge.textContent = text;
        badge.style.position = 'absolute';
        badge.style.left = '0';
        badge.style.top = b.y < 32 ? '4px' : '-24px';
        badge.style.background = '#dc2626';
        badge.style.color = '#ffffff';
        badge.style.fontSize = '11px';
        badge.style.fontWeight = '700';
        badge.style.padding = '2px 8px';
        badge.style.borderRadius = '6px';
        badge.style.whiteSpace = 'nowrap';
        badge.style.boxShadow = '0 2px 6px rgba(0,0,0,0.2)';
        overlay.appendChild(badge);
        document.body.appendChild(overlay);
      },
      { b: box, text: label },
    );
  }
}

async function snap(page: Page, filename: string) {
  await page.screenshot({
    path: path.join(SCREENSHOT_DIR, filename),
    fullPage: false,
  });
}

test.describe('Design Feedback Verification & Red-Highlight Screenshots', () => {
  test.setTimeout(90_000);

  test('1. /booking & /doctors/[id] & /booking/tracking & /family/subscription/[id]', async ({ page }) => {
    await loginAs(page, FAMILY_ORIGIN, FAMILY_EMAIL, 'FAMILY_REP');

    // A. /doctors/[id] pricing breakdown
    const docId = 'cf7306f4-0eef-47c0-9d7e-8fe8c38d08da';
    await page.goto(`${FAMILY_ORIGIN}/doctors/${docId}`, { waitUntil: 'networkidle' });
    const tierBox = page.getByTestId('selector-tier-surcharge');
    if ((await tierBox.count()) > 0) {
      await highlightRedBoxes(page, [
        { locator: tierBox, label: 'Phụ thu hạng tách dòng rõ ràng' },
      ]);
      await snap(page, '02-doctors-detail-pricing.png');
    }

    // B. /booking validation & contract label
    await page.goto(
      `${FAMILY_ORIGIN}/booking?packageId=03403e07-8661-4ba5-a69f-086615a247bc&doctorId=${docId}&members=1`,
      { waitUntil: 'networkidle' },
    );
    const selfBtn = page.getByTestId('registration-mode-self');
    await expect(selfBtn).toBeVisible({ timeout: 15_000 });
    await expect(selfBtn).not.toContainText('#MC');
    await expect(selfBtn).not.toContainText('HĐ #');

    const addBtn = page.getByTestId('add-intake-member-btn');
    await addBtn.click();
    const editor = page.getByTestId('intake-member-editor');
    await expect(editor).toBeVisible();

    const heightInput = editor.locator('input[placeholder="165"]');
    await heightInput.fill('-');
    await heightInput.blur();
    await expect(editor.getByText(/Chiều cao phải là số từ 30 đến 250 cm/i)).toBeVisible();

    const bloodSelect = editor.locator('select').nth(2);
    await bloodSelect.selectOption('OTHER');
    const customBlood = editor.getByPlaceholder(/Nhập nhóm máu/i);
    await expect(customBlood).toBeVisible();
    await customBlood.fill('-');
    await customBlood.blur();
    await expect(editor.getByText(/Nhóm máu tùy chỉnh/i)).toBeVisible();

    const chronicInput = editor.locator('input[placeholder*="Tăng huyết áp"]');
    await chronicInput.fill('-');
    await chronicInput.blur();
    await expect(editor.getByText(/Mỗi tên bệnh nền/i)).toBeVisible();

    await editor.getByRole('button', { name: /\+ Thêm dị ứng/i }).click();
    const allergenInput = editor.getByLabel('Chất hoặc thuốc gây dị ứng 1');
    await allergenInput.fill('-');
    await allergenInput.blur();
    await expect(editor.getByText(/Tên dị nguyên phải có ít nhất 2 ký tự/i)).toBeVisible();

    await highlightRedBoxes(page, [
      { locator: selfBtn, label: 'Ẩn mã HĐ (#MC...)' },
      { locator: heightInput, label: 'Chặn "-" ở Chiều cao' },
      { locator: customBlood, label: 'Nhóm máu Khác tự nhập' },
      { locator: chronicInput, label: 'Validate Bệnh nền' },
      { locator: allergenInput, label: 'Validate Dị ứng từng dòng' },
    ]);
    await snap(page, '01-booking-self-locked-and-validation.png');

    // C. /booking/tracking doctor title prefix (route mock for PENDING_DOCTOR_REVIEW)
    await page.route('**/api/v1/contracts/medical/ctr-review-e2e**', async (route) => {
      if (route.request().method() === 'GET') {
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            success: true,
            data: {
              id: 'ctr-review-e2e',
              contractNumber: 'MC-E2E-01',
              contractStatus: 'PENDING_DOCTOR_REVIEW',
              memberCount: 1,
              doctor: { id: docId, doctorName: 'Trần Hoàng Thành' },
              facility: { id: 'fac-1', facilityName: 'BV Đa khoa A' },
              servicePackage: { id: 'pkg-1', packageName: 'Trải nghiệm', durationMonths: 1 },
              signatures: [],
              initialHealthSnapshot: { members: [] },
            },
          }),
        });
      } else {
        await route.continue();
      }
    });
    await page.goto(`${FAMILY_ORIGIN}/booking/tracking?contractId=ctr-review-e2e`, {
      waitUntil: 'networkidle',
    });
    const trackingHeading = page.getByRole('heading', {
      name: /Đang chờ Bác sĩ Trần Hoàng Thành thẩm định hồ sơ sức khỏe ban đầu/i,
    });
    await expect(trackingHeading).toBeVisible();
    await highlightRedBoxes(page, [
      { locator: trackingHeading, label: 'Thêm chức danh "Bác sĩ" trước tên' },
    ]);
    await snap(page, '05a-booking-tracking-title.png');

    // D. /family/subscription/[id] replacement title (no Điều 5.2.a)
    await page.route('**/api/v1/contracts/doctor-incidents**', async (route) => {
      const url = route.request().url();
      if (url.includes('/inc-e2e-1')) {
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            success: true,
            data: {
              id: 'inc-e2e-1',
              contractId: '64879271-047e-4b3f-a054-eb5fc2d65534',
              status: 'PENDING_FAMILY_CONSENT',
              reasonCategory: 'PERSONAL_EMERGENCY',
              reasonDetail: 'Bác sĩ có việc đột xuất',
              createdAt: new Date().toISOString(),
              facility: { id: 'fac-1', facilityName: 'BV Đa khoa A' },
              proposedDoctor: {
                id: 'doc-2',
                doctorName: 'Nguyễn Văn B',
                academicTitle: 'ThS. BS',
                specialty: 'Nội tổng quát',
              },
              affectedEncounters: [],
            },
          }),
        });
        return;
      }
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          success: true,
          data: {
            items: [
              {
                id: 'inc-e2e-1',
                contractId: '64879271-047e-4b3f-a054-eb5fc2d65534',
                status: 'PENDING_FAMILY_CONSENT',
                reasonCategory: 'PERSONAL_EMERGENCY',
                reasonDetail: 'Bác sĩ có việc đột xuất',
                createdAt: new Date().toISOString(),
                facility: { id: 'fac-1', facilityName: 'BV Đa khoa A' },
                proposedDoctor: {
                  id: 'doc-2',
                  doctorName: 'Nguyễn Văn B',
                  academicTitle: 'ThS. BS',
                  specialty: 'Nội tổng quát',
                },
                affectedEncounters: [],
              },
            ],
            total: 1,
            page: 1,
            limit: 5,
          },
        }),
      });
    });
    await page.goto(
      `${FAMILY_ORIGIN}/family/subscription/64879271-047e-4b3f-a054-eb5fc2d65534`,
      { waitUntil: 'networkidle' },
    );
    const replHeading = page.getByRole('heading', { name: 'Đề xuất Bác sĩ thay thế' });
    await expect(replHeading).toBeVisible();
    await expect(replHeading).not.toContainText('Điều 5.2.a');
    await highlightRedBoxes(page, [
      { locator: replHeading, label: 'Đã bỏ "(Cần đồng thuận... Điều 5.2.a)"' },
    ]);
    await snap(page, '05b-replacement-title.png');
  });

  test('2. /family/appointments, reschedule, book-video & /family/telemedicine', async ({ page }) => {
    await loginAs(page, FAMILY_ORIGIN, FAMILY_EMAIL, 'FAMILY_REP');

    // A. /family/appointments
    await page.route('**/api/v1/encounters/reschedule-requests/pending**', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          success: true,
          data: [
            {
              id: 'rr-e2e-1',
              encounterId: '292f670b-e05d-47de-a2f7-48b3f02aaa99',
              status: 'PENDING',
              familyDecision: 'APPROVED',
              doctorDecision: 'PENDING',
              requestedByRole: 'FAMILY',
              proposedDate: '2027-01-05',
              proposedTime: '08:00',
              reason: 'Bận đi chơi không khám được',
              encounter: {
                id: '292f670b-e05d-47de-a2f7-48b3f02aaa99',
                encounterType: 'HOME_VISIT',
                scheduledDate: '2027-01-04',
                scheduledTime: '08:00',
                doctor: { doctorName: 'Trần Hoàng Thành' },
              },
            },
          ],
        }),
      });
    });
    await page.goto(`${FAMILY_ORIGIN}/family/appointments`, { waitUntil: 'networkidle' });
    await expect(page.getByText(/tạm giữ khung tối đa 24 giờ/i)).toHaveCount(0);
    await expect(page.getByText(/Đã quá hạn đổi lịch/i)).toHaveCount(0);
    const oldSlotSpan = page.locator('p:has-text("Lịch cũ:") span.tabular-nums').first();
    await expect(oldSlotSpan).toHaveClass(/font-bold/);
    await highlightRedBoxes(page, [
      { locator: oldSlotSpan, label: 'In đậm Lịch cũ & bỏ dòng tiến độ thừa' },
    ]);
    await snap(page, '03a-family-appointments.png');

    // B. /family/appointments/[id]/reschedule
    await page.goto(
      `${FAMILY_ORIGIN}/family/appointments/292f670b-e05d-47de-a2f7-48b3f02aaa99/reschedule`,
      { waitUntil: 'networkidle' },
    );
    const textarea = page.locator('textarea').first();
    await expect(textarea).toBeVisible();
    await textarea.fill('-----');
    await textarea.blur();
    await expect(page.getByText(/Lý do đổi lịch phải chứa chữ cái/i)).toBeVisible();
    await highlightRedBoxes(page, [
      { locator: textarea, label: 'Validate Lý do đổi lịch khi blur' },
    ]);
    await snap(page, '03b-reschedule-validation.png');

    // C. /family/appointments/book-video
    await page.goto(`${FAMILY_ORIGIN}/family/appointments/book-video`, {
      waitUntil: 'networkidle',
    });
    await expect(page.getByTestId('book-video-contract-selector')).toHaveCount(0);
    await expect(page.getByText(/Chọn gói chăm sóc để đặt Tư vấn Video/i)).toHaveCount(0);
    await snap(page, '04a-book-video.png');

    // D. /family/telemedicine (mock active waiting room encounter)
    await page.route('**/api/v1/encounters/enc-tele-e2e', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          success: true,
          data: {
            id: 'enc-tele-e2e',
            contractId: '13221a20-669d-4ba9-af33-82e086a10c68',
            encounterType: 'TELEHEALTH',
            encounterStatus: 'CONFIRMED',
            scheduledDate: '2099-06-20',
            scheduledTime: '09:00',
            slotWindow: 'MORNING',
            doctor: { id: 'doc-1', doctorName: 'BS. Lưu Hồng Hải' },
            telehealthSession: null,
          },
        }),
      });
    });
    await page.goto(`${FAMILY_ORIGIN}/family/telemedicine?encounterId=enc-tele-e2e`, {
      waitUntil: 'networkidle',
    });
    const preJoinHeading = page.getByRole('heading', { name: 'Phòng chờ Tư vấn Video' });
    if ((await preJoinHeading.count()) > 0) {
      await expect(page.getByText(/Pre-Join/i)).toHaveCount(0);
      await highlightRedBoxes(page, [
        { locator: preJoinHeading, label: 'Đã bỏ (Pre-Join)' },
      ]);
    }
    await snap(page, '04b-family-telemedicine.png');
  });

  test('3. /doctor/timetable, /doctor/contracts, /doctor/encounters & /admin/packages', async ({
    page,
  }) => {
    await loginAs(page, DOCTOR_ORIGIN, DOCTOR_EMAIL, 'DOCTOR');

    // A. /doctor/timetable
    await page.route('**/api/v1/encounters/reschedule-requests/pending**', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          success: true,
          data: [
            {
              id: 'rr-doc-e2e-1',
              encounterId: 'enc-1',
              status: 'PENDING',
              familyDecision: 'APPROVED',
              doctorDecision: 'PENDING',
              requestedByRole: 'FAMILY',
              proposedDate: '2099-06-22',
              proposedTime: '08:00',
              reason: 'Gia đình bận việc đột xuất',
              encounter: {
                id: 'enc-1',
                encounterType: 'HOME_VISIT',
                scheduledDate: '2099-06-20',
                scheduledTime: '08:00',
              },
            },
          ],
        }),
      });
    });
    await page.goto(`${DOCTOR_ORIGIN}/doctor/timetable`, { waitUntil: 'domcontentloaded' });
    await expect(page.getByText(/Lịch làm việc/i).first()).toBeVisible({ timeout: 15_000 });
    await expect(page.getByText(/Tiến độ: Gia đình đã đề xuất/i)).toHaveCount(0);
    const reasonText = page.getByText('Gia đình bận việc đột xuất');
    if ((await reasonText.count()) > 0) {
      await highlightRedBoxes(page, [
        { locator: reasonText, label: 'Đã bỏ dòng Tiến độ thừa' },
      ]);
    }
    await snap(page, '06a-doctor-timetable.png');

    // B. /doctor/contracts -> Xem hồ sơ gia đình
    await page.goto(`${DOCTOR_ORIGIN}/doctor/contracts`, { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(1500);
    const inspectBtn = page.getByRole('button', { name: /Xem hồ sơ gia đình/i });
    if ((await inspectBtn.count()) > 0) {
      await inspectBtn.first().click();
      const dialog = page.getByRole('dialog');
      await expect(dialog).toBeVisible();
      await highlightRedBoxes(page, [
        { locator: dialog, label: 'Modal Xem hồ sơ gia đình mở ổn định' },
      ]);
    }
    await snap(page, '06b-doctor-contracts-care-summary.png');

    // C. /doctor/encounters -> SOAP & Rx validation
    await page.goto(`${DOCTOR_ORIGIN}/doctor/encounters`, { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(1500);
    const chiefInput = page.locator('#chief-complaint');
    if ((await chiefInput.count()) > 0) {
      await chiefInput.fill('----------');
      await chiefInput.blur();
      await expect(page.getByText(/Lý do khám phải chứa chữ cái hợp lệ/i)).toBeVisible();

      const weightInput = page.locator('#weight-kg');
      await weightInput.fill('-');
      await weightInput.blur();
      await expect(page.getByText(/Cân nặng phải là số hợp lệ/i)).toBeVisible();

      await highlightRedBoxes(page, [
        { locator: chiefInput, label: 'Validate Lý do khám real-time' },
        { locator: weightInput, label: 'Chặn "-" ở Cân nặng' },
      ]);
    }
    await snap(page, '07-doctor-encounters.png');
  });

  test('4. /admin/packages (Tạo gói & validate blur)', async ({ page }) => {
    await loginAs(page, ADMIN_ORIGIN, ADMIN_EMAIL, 'ADMIN');
    await page.goto(`${ADMIN_ORIGIN}/admin/packages`, { waitUntil: 'domcontentloaded' });
    const createBtn = page.getByRole('button', { name: /Tạo gói/i });
    await expect(createBtn).toBeVisible({ timeout: 15_000 });
    await createBtn.click();
    const pkgDialog = page.getByRole('dialog');
    await expect(pkgDialog).toBeVisible();
    const nameInput = pkgDialog.getByLabel('Tên gói');
    await nameInput.fill('abc');
    await nameInput.blur();
    await expect(nameInput).toHaveAttribute('aria-invalid', 'true');

    const durationInput = pkgDialog.getByLabel(/Thời hạn gói/i);
    await durationInput.fill('37');
    await durationInput.blur();
    await expect(durationInput).toHaveAttribute('aria-invalid', 'true');

    await highlightRedBoxes(page, [
      { locator: nameInput, label: 'Validate Tên gói khi blur' },
      { locator: durationInput, label: 'Giới hạn Thời hạn <= 36 tháng' },
    ]);
    await snap(page, '08-admin-packages.png');
  });
});
