import { expect, test, type Locator, type Page } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';

const SCREENSHOT_DIR = path.resolve(
  process.cwd(),
  'e2e/screenshots/paused-doctor-visibility-and-reopen',
);
fs.mkdirSync(SCREENSHOT_DIR, { recursive: true });

const API_BASE = process.env.E2E_API_URL || 'http://127.0.0.1:4000';
const ADMIN_ORIGIN = process.env.E2E_ADMIN_ORIGIN || 'http://admin.localhost:3000';
const FACILITY_ORIGIN = process.env.E2E_FACILITY_ORIGIN || 'http://csyt.localhost:3000';
const DOCTOR_ORIGIN = process.env.E2E_DOCTOR_ORIGIN || 'http://bacsi.localhost:3000';

const PASSWORD = process.env.E2E_PASSWORD || 'Famidoc@123';
const ADMIN_EMAIL = process.env.E2E_ADMIN_EMAIL || 'admin@demo.famidoc.invalid';
const FACILITY_EMAIL = process.env.E2E_FACILITY_EMAIL || 'facility_1@famidoc.vn';
const DOCTOR_EMAIL = process.env.E2E_DOCTOR_EMAIL || 'doctor_7@famidoc.vn';

async function loginAs(
  page: Page,
  origin: string,
  email: string,
  expectedRole: 'ADMIN' | 'HEALTHCARE_FACILITY' | 'DOCTOR',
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

async function highlightBoxes(
  page: Page,
  targets: Array<{ locator: Locator; label: string }>,
) {
  await page.evaluate(() => {
    document
      .querySelectorAll('[data-e2e-highlight-overlay]')
      .forEach((el) => el.remove());
  });

  for (const { locator, label } of targets) {
    const count = await locator.count();
    if (count === 0) continue;
    const el = locator.first();
    await el.scrollIntoViewIfNeeded().catch(() => {});
    const box = await el.boundingBox();
    if (!box) continue;

    await page.evaluate(
      ({ b, text }) => {
        const overlay = document.createElement('div');
        overlay.setAttribute('data-e2e-highlight-overlay', 'true');
        overlay.style.position = 'fixed';
        overlay.style.left = `${Math.max(2, b.x - 4)}px`;
        overlay.style.top = `${Math.max(2, b.y - 4)}px`;
        overlay.style.width = `${b.width + 8}px`;
        overlay.style.height = `${b.height + 8}px`;
        overlay.style.border = '3px solid #ef4444';
        overlay.style.borderRadius = '10px';
        overlay.style.boxShadow = '0 0 0 4px rgba(239, 68, 68, 0.18)';
        overlay.style.pointerEvents = 'none';
        overlay.style.zIndex = '2147483647';

        const badge = document.createElement('div');
        badge.textContent = text;
        badge.style.position = 'absolute';
        badge.style.left = '0';
        badge.style.top = b.y < 30 ? '4px' : '-24px';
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

async function clearHighlights(page: Page) {
  await page.evaluate(() => {
    document
      .querySelectorAll('[data-e2e-highlight-overlay]')
      .forEach((el) => el.remove());
  });
}

async function snap(page: Page, filename: string, fullPage = false) {
  await page.screenshot({
    path: path.join(SCREENSHOT_DIR, filename),
    fullPage,
  });
}

const SAMPLE_DOCTORS = [
  {
    id: '11111111-1111-4111-8111-111111111101',
    userId: 'u-paused-free',
    facilityId: 'fac-e2e-1',
    doctorName: 'BS Trần Thị B',
    academicTitle: 'ThS.BS',
    specialty: 'Nhi khoa',
    clinicalTier: 'SENIOR',
    experienceYears: 9,
    onboardingStatus: 'ACTIVE',
    acceptingNewContracts: false,
    unavailableReason: 'Nghỉ ốm đột xuất (0 HĐ active)',
    unavailableSince: '2026-12-19T07:20:00.000Z',
    activePanelCount: 0,
    maxPanelCapacity: 10,
    remainingSlots: 10,
    pendingContractCount: 2,
    facilityName: 'PKĐK Tâm An',
    facility: { id: 'fac-e2e-1', facilityName: 'PKĐK Tâm An' },
    credentials: [],
  },
  {
    id: '11111111-1111-4111-8111-111111111102',
    userId: 'u-paused-busy',
    facilityId: 'fac-e2e-1',
    doctorName: 'BS Lê Văn E',
    academicTitle: 'BS.CKI',
    specialty: 'Nội khoa',
    clinicalTier: 'STANDARD',
    experienceYears: 6,
    onboardingStatus: 'ACTIVE',
    acceptingNewContracts: false,
    unavailableReason: 'Chấn thương tay phải (đang có sự cố mở)',
    unavailableSince: '2026-12-18T03:00:00.000Z',
    activePanelCount: 1,
    maxPanelCapacity: 10,
    remainingSlots: 9,
    pendingContractCount: 0,
    facilityName: 'PKĐK Tâm An',
    facility: { id: 'fac-e2e-1', facilityName: 'PKĐK Tâm An' },
    credentials: [],
  },
  {
    id: '11111111-1111-4111-8111-111111111103',
    userId: 'u-active-pending',
    facilityId: 'fac-e2e-1',
    doctorName: 'BS Nguyễn Văn A',
    academicTitle: 'BS',
    specialty: 'Y học gia đình',
    clinicalTier: 'STANDARD',
    experienceYears: 5,
    onboardingStatus: 'ACTIVE',
    acceptingNewContracts: true,
    unavailableReason: null,
    unavailableSince: null,
    activePanelCount: 0,
    maxPanelCapacity: 10,
    remainingSlots: 10,
    pendingContractCount: 2,
    facilityName: 'PKĐK Tâm An',
    facility: { id: 'fac-e2e-1', facilityName: 'PKĐK Tâm An' },
    credentials: [],
  },
  {
    id: '11111111-1111-4111-8111-111111111104',
    userId: 'u-suspended',
    facilityId: 'fac-e2e-1',
    doctorName: 'BS Hoàng Văn F',
    academicTitle: 'BS',
    specialty: 'Tim mạch',
    clinicalTier: 'STANDARD',
    experienceYears: 7,
    onboardingStatus: 'SUSPENDED',
    acceptingNewContracts: false,
    unavailableReason: 'Đã đình chỉ công tác',
    unavailableSince: '2026-12-10T01:00:00.000Z',
    activePanelCount: 0,
    maxPanelCapacity: 10,
    remainingSlots: 10,
    pendingContractCount: 0,
    facilityName: 'PKĐK Tâm An',
    facility: { id: 'fac-e2e-1', facilityName: 'PKĐK Tâm An' },
    credentials: [],
  },
];

const SAMPLE_OPEN_INCIDENT = {
  id: 'inc-e2e-1',
  incidentCode: 'INC-202612-001',
  contractId: 'contract-e2e-1',
  facilityId: 'fac-e2e-1',
  originalDoctorId: '11111111-1111-4111-8111-111111111102',
  reasonCategory: 'ACCIDENT',
  reasonDetail: 'Chấn thương tay phải không thể khám',
  status: 'OPEN',
  slaDeadlineAt: new Date(Date.now() + 24 * 3600_000).toISOString(),
  isOverdue: false,
  proposalHistory: [],
  contract: {
    id: 'contract-e2e-1',
    contractNumber: 'HD-E2E-089',
    contractStatus: 'ACTIVE',
    familyUnit: { representativeUser: { fullName: 'Nguyễn Minh' } },
  },
  facility: { id: 'fac-e2e-1', facilityName: 'PKĐK Tâm An' },
  originalDoctor: {
    id: '11111111-1111-4111-8111-111111111102',
    doctorName: 'BS Lê Văn E',
    acceptingNewContracts: false,
  },
};

const STATUS_COUNTS = {
  ALL: 4,
  FACILITY_VERIFIED: 0,
  PENDING_FACILITY_REVIEW: 0,
  ACTIVE: 3,
  PENDING_SUBMISSION: 0,
  SUSPENDED: 1,
};

test.describe('E2E: paused-doctor-visibility-and-reopen', () => {
  test('1. Live BE contract: acceptingNewContracts filter & pendingContractCount', async ({
    page,
  }) => {
    const token = await loginAs(page, ADMIN_ORIGIN, ADMIN_EMAIL, 'ADMIN');
    const res = await page.request.get(
      `${API_BASE}/api/v1/doctors?onboardingStatus=ACTIVE&acceptingNewContracts=false&limit=10`,
      { headers: { Authorization: `Bearer ${token}` } },
    );
    expect(res.ok()).toBeTruthy();
    const body = await res.json();
    const items = body?.data?.items ?? [];
    expect(Array.isArray(items)).toBeTruthy();
    for (const item of items) {
      expect(item.onboardingStatus).toBe('ACTIVE');
      expect(item.acceptingNewContracts).toBe(false);
      expect(typeof item.pendingContractCount).toBe('number');
    }
  });

  test('2. Admin /admin/contracts: paused section + report modal warnings', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await loginAs(page, ADMIN_ORIGIN, ADMIN_EMAIL, 'ADMIN');

    let sawPausedQuery = false;
    await page.route('**/api/v1/contracts/doctor-incidents**', async (route) => {
      if (route.request().method() === 'GET') {
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            success: true,
            data: {
              items: [SAMPLE_OPEN_INCIDENT],
              total: 1,
              page: 1,
              limit: 50,
              totalPages: 1,
            },
          }),
        });
        return;
      }
      await route.continue();
    });

    await page.route('**/api/v1/doctors**', async (route) => {
      const url = new URL(route.request().url());
      if (
        url.pathname === '/api/v1/doctors' &&
        route.request().method() === 'GET'
      ) {
        const accepting = url.searchParams.get('acceptingNewContracts');
        const onboarding = url.searchParams.get('onboardingStatus');
        let items = [...SAMPLE_DOCTORS];
        if (accepting === 'false') {
          sawPausedQuery = true;
          items = items.filter((d) => d.acceptingNewContracts === false);
        }
        if (onboarding) {
          items = items.filter((d) => d.onboardingStatus === onboarding);
        }
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            success: true,
            data: {
              items,
              total: items.length,
              page: 1,
              limit: 50,
              statusCounts: STATUS_COUNTS,
            },
          }),
        });
        return;
      }
      await route.continue();
    });

    await page.goto(`${ADMIN_ORIGIN}/admin/contracts`);
    const pausedSection = page.getByTestId('admin-paused-doctors-section');
    await expect(pausedSection).toBeVisible({ timeout: 15_000 });
    expect(sawPausedQuery).toBeTruthy();

    await expect(pausedSection).toContainText('BS Trần Thị B');
    await expect(pausedSection).toContainText('Nghỉ ốm đột xuất');
    await expect(pausedSection).toContainText('Có 2 HĐ chờ ký/thanh toán/kích hoạt');
    await expect(pausedSection).not.toContainText('BS Hoàng Văn F');
    await expect(pausedSection).not.toContainText('BS Lê Văn E');

    await highlightBoxes(page, [
      { locator: pausedSection, label: 'KHOI BS TAM NGUNG (0 HD ACTIVE)' },
      {
        locator: page.getByTestId('btn-reopen-paused-doctor-11111111-1111-4111-8111-111111111101'),
        label: 'NUT MO NHAN HD',
      },
    ]);
    await snap(page, '01-admin-incidents-paused-section.png');

    // Modal báo sự cố - case pendingContractCount > 0
    await clearHighlights(page);
    await page.getByTestId('btn-admin-emergency-report').click();
    const select = page.locator('#admin-report-doctor');
    await expect(select).toBeVisible();
    await select.selectOption('11111111-1111-4111-8111-111111111103');
    const pendingWarn = page.getByTestId('admin-report-pending-warning');
    await expect(pendingWarn).toBeVisible();
    await highlightBoxes(page, [
      { locator: select, label: 'DROPDOWN HIEN SO HD & TRANG THAI' },
      { locator: pendingWarn, label: 'CANH BAO HD CHO TRUOC KHI GUI' },
    ]);
    await snap(page, '02-admin-report-modal-pending-warning.png');

    // Modal báo sự cố - case duplicate 0-contract pause
    await clearHighlights(page);
    await select.selectOption('11111111-1111-4111-8111-111111111101');
    const dupAlert = page.locator('[role="dialog"] [role="alert"]');
    await expect(dupAlert).toContainText('đã ở trạng thái tạm ngưng');
    const submitBtn = page.getByTestId('btn-admin-submit-emergency-report');
    await expect(submitBtn).toBeDisabled();
    await highlightBoxes(page, [
      { locator: dupAlert, label: 'CHAN BAO TRUNG 0 HD' },
      { locator: submitBtn, label: 'SUBMIT BI DISABLE' },
    ]);
    await snap(page, '03-admin-report-modal-duplicate-guard.png');
  });

  test('3. Admin /admin/doctors: paused badge + open-incident lock (desktop & mobile)', async ({
    page,
  }) => {
    await loginAs(page, ADMIN_ORIGIN, ADMIN_EMAIL, 'ADMIN');

    await page.route('**/api/v1/contracts/doctor-incidents**', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          success: true,
          data: {
            items: [SAMPLE_OPEN_INCIDENT],
            total: 1,
            page: 1,
            limit: 50,
            totalPages: 1,
          },
        }),
      });
    });

    await page.route('**/api/v1/doctors**', async (route) => {
      const url = new URL(route.request().url());
      if (url.pathname === '/api/v1/doctors') {
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            success: true,
            data: {
              items: SAMPLE_DOCTORS,
              total: SAMPLE_DOCTORS.length,
              page: 1,
              limit: 10,
              statusCounts: STATUS_COUNTS,
            },
          }),
        });
        return;
      }
      await route.continue();
    });

    // Desktop
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(`${ADMIN_ORIGIN}/admin/doctors`);
    const freeBtn = page.getByTestId('btn-admin-reopen-availability-11111111-1111-4111-8111-111111111101');
    const busyBtn = page.getByTestId('btn-admin-reopen-availability-11111111-1111-4111-8111-111111111102');
    await expect(freeBtn).toBeEnabled({ timeout: 15_000 });
    await expect(busyBtn).toBeDisabled();
    await highlightBoxes(page, [
      { locator: freeBtn, label: 'MO NHAN HD (KHONG CO SU CO MO)' },
      { locator: busyBtn, label: 'KHOA (DANG CO SU CO MO)' },
    ]);
    await snap(page, '04-admin-doctors-desktop.png');

    // Mobile
    await clearHighlights(page);
    await page.setViewportSize({ width: 390, height: 844 });
    const freeMobile = page.getByTestId('btn-admin-reopen-availability-mobile-11111111-1111-4111-8111-111111111101');
    const busyMobile = page.getByTestId('btn-admin-reopen-availability-mobile-11111111-1111-4111-8111-111111111102');
    await expect(freeMobile).toBeEnabled();
    await expect(busyMobile).toBeDisabled();
    await highlightBoxes(page, [
      { locator: freeMobile, label: 'MOBILE: MO NHAN HD' },
      { locator: busyMobile, label: 'MOBILE: KHOA DO SU CO MO' },
    ]);
    await snap(page, '05-admin-doctors-mobile.png');
  });

  test('4. Facility /facility/staff: paused section, staff lock, report modal warning', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await loginAs(page, FACILITY_ORIGIN, FACILITY_EMAIL, 'HEALTHCARE_FACILITY');

    await page.route('**/api/v1/contracts/doctor-incidents**', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          success: true,
          data: {
            items: [SAMPLE_OPEN_INCIDENT],
            total: 1,
            page: 1,
            limit: 50,
            totalPages: 1,
          },
        }),
      });
    });

    await page.route('**/api/v1/facilities/doctors**', async (route) => {
      const url = new URL(route.request().url());
      const accepting = url.searchParams.get('acceptingNewContracts');
      const onboarding = url.searchParams.get('onboardingStatus');
      let items = [...SAMPLE_DOCTORS];
      if (accepting === 'false') {
        items = items.filter((d) => d.acceptingNewContracts === false);
      }
      if (onboarding) {
        items = items.filter((d) => d.onboardingStatus === onboarding);
      }
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          success: true,
          data: {
            items,
            total: items.length,
            page: 1,
            limit: 50,
          },
        }),
      });
    });

    await page.goto(`${FACILITY_ORIGIN}/facility/staff`);
    const pausedSection = page.getByTestId('facility-paused-doctors-section');
    await expect(pausedSection).toBeVisible({ timeout: 15_000 });
    const freeStaffBtn = page.getByTestId('btn-reopen-availability-11111111-1111-4111-8111-111111111101');
    const busyStaffBtn = page.getByTestId('btn-reopen-availability-11111111-1111-4111-8111-111111111102');
    await expect(freeStaffBtn).toBeEnabled();
    await expect(busyStaffBtn).toBeDisabled();

    await highlightBoxes(page, [
      { locator: freeStaffBtn, label: 'CSYT: MO NHAN HD (0 SU CO MO)' },
      { locator: busyStaffBtn, label: 'CSYT: KHOA (CO SU CO MO)' },
      { locator: pausedSection, label: 'KHOI BS TAM NGUNG THUOC CSYT' },
    ]);
    await snap(page, '06-facility-staff-and-paused-section.png', true);

    // Facility report modal warning
    await clearHighlights(page);
    await page.getByTestId('btn-facility-report-incident').click();
    const select = page.locator('#facility-report-doctor');
    await expect(select).toBeVisible();
    await select.selectOption('11111111-1111-4111-8111-111111111103');
    const pendingWarn = page.getByTestId('facility-report-pending-warning');
    await expect(pendingWarn).toBeVisible();
    await highlightBoxes(page, [
      { locator: select, label: 'DROPDOWN BS + SO HD' },
      { locator: pendingWarn, label: 'CANH BAO HD CHO TRUOC KHI GUI' },
    ]);
    await snap(page, '07-facility-report-modal-warning.png');
  });

  test('5. Doctor /doctor/contracts: paused banner & disabled report button', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await loginAs(page, DOCTOR_ORIGIN, DOCTOR_EMAIL, 'DOCTOR');

    await page.route('**/api/v1/doctors/me', async (route) => {
      if (route.request().method() === 'GET') {
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            success: true,
            data: {
              ...SAMPLE_DOCTORS[0],
              id: 'doc-me-e2e',
              doctorName: 'BS Trần Thị B',
              acceptingNewContracts: false,
              unavailableReason: 'Nghỉ ốm đột xuất (chưa có HĐ hiệu lực)',
              unavailableSince: '2026-12-19T07:20:00.000Z',
            },
          }),
        });
        return;
      }
      await route.continue();
    });

    await page.route('**/api/v1/contracts/doctor-incidents**', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          success: true,
          data: { items: [], total: 0, page: 1, limit: 50, totalPages: 1 },
        }),
      });
    });

    await page.route('**/api/v1/contracts/doctor**', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          success: true,
          data: { items: [], total: 0, page: 1, limit: 50 },
        }),
      });
    });

    await page.goto(`${DOCTOR_ORIGIN}/doctor/contracts`);
    const banner = page.getByTestId('doctor-paused-banner');
    await expect(banner).toBeVisible({ timeout: 15_000 });
    await expect(banner).toContainText('Tài khoản đang tạm ngưng nhận gia đình mới');
    const reportBtn = page.getByTestId('btn-open-report-incident');
    await expect(reportBtn).toBeDisabled();

    await highlightBoxes(page, [
      { locator: banner, label: 'BANNER BS DANG TAM NGUNG NHAN GIA DINH' },
      { locator: reportBtn, label: 'NUT BAO SU CO BI KHOA (0 HD)' },
    ]);
    await snap(page, '08-doctor-paused-banner.png');
  });
});
