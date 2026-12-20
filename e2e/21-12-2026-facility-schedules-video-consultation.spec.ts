import path from 'node:path';
import { expect, test, type Page } from '@playwright/test';

// eslint-disable-next-line @typescript-eslint/no-require-imports
const dotenv = require(
  path.resolve(__dirname, '../../famidoc-backend/node_modules/dotenv'),
);
dotenv.config({
  path: path.resolve(__dirname, '../../famidoc-backend/.env'),
});

// eslint-disable-next-line @typescript-eslint/no-require-imports
const { PrismaClient } = require(
  path.resolve(__dirname, '../../famidoc-backend/node_modules/@prisma/client'),
);
// eslint-disable-next-line @typescript-eslint/no-require-imports
const bcrypt = require(
  path.resolve(__dirname, '../../famidoc-backend/node_modules/bcryptjs'),
);

const API_BASE = process.env.E2E_API_URL || 'http://127.0.0.1:4000';
const FACILITY_ORIGIN = process.env.E2E_FACILITY_ORIGIN || 'http://csyt.localhost:3000';
const E2E_RUN_ID = Date.now();
const E2E_FACILITY_EMAIL = `e2e.facility.video.${E2E_RUN_ID}@famidoc.invalid`;
const E2E_FACILITY_PASSWORD = 'Famidoc@E2E#2026';

const prisma = new PrismaClient();
let seededIds: {
  userId: string;
  facilityId: string;
  b2bContractId: string;
} | null = null;

async function loginAsSeededFacility(page: Page): Promise<string> {
  const loginRes = await page.request.post(`${API_BASE}/api/v1/auth/login`, {
    data: { email: E2E_FACILITY_EMAIL, password: E2E_FACILITY_PASSWORD },
  });
  expect(loginRes.ok(), `Login failed: ${loginRes.status()}`).toBeTruthy();
  const json = await loginRes.json();
  const payload = json?.data ?? json;
  const token: string = payload?.accessToken ?? payload?.token ?? '';
  expect(token.length).toBeGreaterThan(10);

  const user = payload?.user ?? {
    id: seededIds?.userId,
    email: E2E_FACILITY_EMAIL,
    role: 'HEALTHCARE_FACILITY',
  };
  const cookieDomain = new URL(FACILITY_ORIGIN).hostname;

  await page.context().addCookies([
    { name: 'famidoc_role', value: 'HEALTHCARE_FACILITY', domain: cookieDomain, path: '/' },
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
      window.localStorage.setItem('famidoc_role', 'HEALTHCARE_FACILITY');
      window.localStorage.setItem('famidoc_token', t);
      window.localStorage.setItem('famidoc_user', JSON.stringify(u));
    },
    { t: token, u: user },
  );

  return token;
}

test.describe.serial('Facility Schedules (/facility/schedules) — Video Consultation (TELEHEALTH)', () => {
  test.beforeAll(async () => {
    const passwordHash = await bcrypt.hash(E2E_FACILITY_PASSWORD, 10);
    const user = await prisma.user.create({
      data: {
        email: E2E_FACILITY_EMAIL,
        passwordHash,
        role: 'HEALTHCARE_FACILITY',
        fullName: 'E2E Cơ sở Y tế Video',
        status: 'ACTIVE',
      },
    });
    const tier = await prisma.facilityTierCatalog.findFirst({ select: { id: true } });
    if (!tier) throw new Error('Missing FacilityTierCatalog in DB');

    const facility = await prisma.healthcareFacility.create({
      data: {
        userId: user.id,
        facilityName: 'Phòng khám Đa khoa E2E',
        licenseNumber: `E2E-GPHD-${E2E_RUN_ID}`,
        taxCode: `010${String(E2E_RUN_ID).slice(-7)}`,
        address: '123 Đường E2E, Hà Nội',
        hotline: '0901234567',
        bankName: 'Vietcombank',
        bankAccountNumber: '1234567890',
        bankAccountHolder: 'E2E FACILITY',
        verificationStatus: 'ACTIVE',
        facilityTierId: tier.id,
      },
    });
    const b2bContract = await prisma.b2bStaffingContract.create({
      data: {
        facilityId: facility.id,
        contractCode: `B2B-E2E-${E2E_RUN_ID}`,
        startDate: new Date('2026-01-01T00:00:00.000Z'),
        endDate: new Date('2027-01-01T00:00:00.000Z'),
        status: 'ACTIVE',
      },
    });
    seededIds = {
      userId: user.id,
      facilityId: facility.id,
      b2bContractId: b2bContract.id,
    };
  });

  test.afterAll(async () => {
    if (seededIds) {
      await prisma.b2bStaffingContract.deleteMany({ where: { id: seededIds.b2bContractId } });
      await prisma.healthcareFacility.deleteMany({ where: { id: seededIds.facilityId } });
      await prisma.user.deleteMany({ where: { id: seededIds.userId } });
    }
    await prisma.$disconnect();
  });

  test('[E2E-01] Backend /api/v1/encounters/facility/schedule-board supports encounterType filter & validates invalid values', async ({
    page,
  }) => {
    const token = await loginAsSeededFacility(page);
    const headers = { Authorization: `Bearer ${token}` };

    const allRes = await page.request.get(`${API_BASE}/api/v1/encounters/facility/schedule-board`, {
      headers,
    });
    expect(allRes.status()).toBe(200);
    const allJson = await allRes.json();
    expect(Array.isArray((allJson?.data ?? allJson)?.encounters)).toBe(true);

    const teleRes = await page.request.get(
      `${API_BASE}/api/v1/encounters/facility/schedule-board?encounterType=TELEHEALTH`,
      { headers },
    );
    expect(teleRes.status()).toBe(200);
    const teleJson = await teleRes.json();
    const teleEncounters = (teleJson?.data ?? teleJson)?.encounters ?? [];
    for (const enc of teleEncounters) {
      expect(enc.encounterType).toBe('TELEHEALTH');
    }

    const invalidRes = await page.request.get(
      `${API_BASE}/api/v1/encounters/facility/schedule-board?encounterType=INVALID_TYPE`,
      { headers },
    );
    expect(invalidRes.status()).toBe(422);
  });

  test('[E2E-02] /facility/schedules renders both HOME_VISIT and TELEHEALTH, filters by type, and shows distinct UI across all tabs', async ({
    page,
  }) => {
    await loginAsSeededFacility(page);

    const pageErrors: string[] = [];
    page.on('pageerror', (err) => {
      if (!err.message.includes('Hydration failed')) {
        pageErrors.push(err.message);
      }
    });

    const todayIso = new Date().toISOString().slice(0, 10);

    await page.route('**/api/v1/encounters/facility/schedule-board**', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          success: true,
          data: {
            facilityId: seededIds?.facilityId ?? 'fac-e2e-1',
            encounters: [
              {
                id: 'enc-home-e2e',
                contractId: 'ctr-e2e-1',
                patientId: 'p-home-1',
                doctorId: 'doc-e2e-1',
                scheduledDate: `${todayIso}T00:00:00.000Z`,
                scheduledTime: '08:30:00',
                encounterType: 'HOME_VISIT',
                category: 'PERIODIC_ROUTINE',
                encounterStatus: 'CONFIRMED',
                doctor: { id: 'doc-e2e-1', doctorName: 'BS. Trần Hoàng Thành' },
                participants: [
                  { patientId: 'p-home-1', patient: { id: 'p-home-1', fullName: 'Hộ Phạm Xuân Hùng' } },
                ],
                contract: {
                  contractNumber: 'MC-E2E-001',
                  familyUnit: { homeAddress: 'Thôn Xuân Đỉnh, Tân Yên, Bắc Ninh' },
                },
                rescheduleRequests: [],
              },
              {
                id: 'enc-tele-e2e',
                contractId: 'ctr-e2e-1',
                patientId: 'p-tele-1',
                doctorId: 'doc-e2e-1',
                scheduledDate: `${todayIso}T00:00:00.000Z`,
                scheduledTime: '14:30:00',
                encounterType: 'TELEHEALTH',
                category: 'AD_HOC_ON_DEMAND',
                encounterStatus: 'IN_PROGRESS',
                doctor: { id: 'doc-e2e-1', doctorName: 'BS. Trần Hoàng Thành' },
                participants: [
                  { patientId: 'p-tele-1', patient: { id: 'p-tele-1', fullName: 'Bệnh nhân Khám Video' } },
                ],
                rescheduleRequests: [],
              },
            ],
            pendingRescheduleRequests: [],
          },
        }),
      });
    });

    await page.goto(`${FACILITY_ORIGIN}/facility/schedules`, { waitUntil: 'domcontentloaded' });

    // Both HOME_VISIT and TELEHEALTH appear in Theo ngày view
    await expect(page.getByText('Hộ Phạm Xuân Hùng')).toBeVisible();
    await expect(page.getByText('Bệnh nhân Khám Video')).toBeVisible();

    // Distinct labels & progress bars
    await expect(page.getByText('Khám video trực tuyến')).toBeVisible();
    await expect(page.getByText('Tiến độ tư vấn video:')).toBeVisible();
    await expect(page.getByText('Tiến độ thực địa:')).toBeVisible();

    // Only HOME_VISIT CONFIRMED has facility reschedule button
    await expect(page.getByRole('button', { name: /Đổi lịch \(chỉ cần Gia đình XN\)/i })).toHaveCount(1);

    // Filter to Khám video only
    await page.getByRole('button', { name: /^Khám video$/i }).click();
    await expect(page.getByText('Bệnh nhân Khám Video')).toBeVisible();
    await expect(page.getByText('Hộ Phạm Xuân Hùng')).toBeHidden();

    // Switch to Lịch tuần Bác sĩ
    await page.getByRole('button', { name: /Lịch tuần Bác sĩ/i }).click();
    await expect(page.getByRole('columnheader', { name: /Bác sĩ/i })).toBeVisible();
    await expect(page.getByText('Bệnh nhân Khám Video')).toBeVisible();

    // Switch to Đối soát Ca khám
    await page.getByRole('button', { name: /Đối soát Ca khám/i }).click();
    await expect(page.getByText('Bệnh nhân Khám Video')).toBeVisible();

    expect(pageErrors).toEqual([]);
  });
});
