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

const FRONTEND_URL = process.env.PLAYWRIGHT_BASE_URL || 'http://localhost:3000';
const API_BASE = process.env.E2E_API_URL || 'http://127.0.0.1:4000';

const E2E_RUN_ID = Date.now();
const E2E_FAMILY_EMAIL = `e2e.renewal.visit.${E2E_RUN_ID}@famidoc.invalid`;
const E2E_FAMILY_PASSWORD = 'Famidoc@E2E#2026';

interface SeededFixtures {
  userId: string;
  familyId: string;
  patientId: string;
  activeContractId: string;
  pendingActivationContractId: string;
  renewalEncounterId: string;
  renewalEncounter2Id: string;
  rescheduleRequestId: string;
}

const prisma = new PrismaClient();
let fixtures: SeededFixtures;

async function loginAsSeededFamily(page: Page): Promise<string> {
  const loginRes = await page.request.post(`${API_BASE}/api/v1/auth/login`, {
    data: { email: E2E_FAMILY_EMAIL, password: E2E_FAMILY_PASSWORD },
  });
  expect(loginRes.ok()).toBeTruthy();
  const json = await loginRes.json();
  const payload = json?.data ?? json;
  const token: string = payload?.accessToken ?? payload?.token ?? '';
  expect(token.length).toBeGreaterThan(10);

  const user = payload?.user ?? {
    id: fixtures.userId,
    email: E2E_FAMILY_EMAIL,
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

test.describe.serial(
  'Live E2E (FE 3000 + BE 4000): Renewal Home Visit Schedule Visibility & Locks',
  () => {
    test.beforeAll(async () => {
      const sampleContract = await prisma.medicalContract.findFirst({
        where: { contractStatus: 'ACTIVE', doctorId: { not: null } },
        select: {
          doctorId: true,
          facilityId: true,
          packageId: true,
          totalAmount: true,
          billingSnapshot: true,
        },
      });
      if (!sampleContract?.doctorId) {
        throw new Error('No ACTIVE sample MedicalContract with doctor found in DB');
      }

      const passwordHash = await bcrypt.hash(E2E_FAMILY_PASSWORD, 10);
      const user = await prisma.user.create({
        data: {
          email: E2E_FAMILY_EMAIL,
          passwordHash,
          role: 'FAMILY_REP',
          fullName: 'E2E Family Renewal Visit',
          phone: `098${String(E2E_RUN_ID).slice(-7)}`,
          status: 'ACTIVE',
        },
      });

      const family = await prisma.familyUnit.create({
        data: {
          representativeUser: { connect: { id: user.id } },
          homeAddress: '123 Lê Lợi, Quận 1, TP.HCM',
          emergencyPhone: '0909123456',
        },
      });

      const patient = await prisma.patient.create({
        data: {
          familyId: family.id,
          fullName: 'Nguyễn Văn E2E Visit',
          dateOfBirth: new Date('1988-05-10T00:00:00.000Z'),
          gender: 'MALE',
          relationshipToHead: 'HEAD',
        },
      });

      const now = new Date();
      const startActive = new Date(now.getTime() - 15 * 24 * 60 * 60 * 1000);
      const endActive = new Date(now.getTime() + 15 * 24 * 60 * 60 * 1000);
      const startPending = new Date(now.getTime() + 16 * 24 * 60 * 60 * 1000);
      const endPending = new Date(now.getTime() + 381 * 24 * 60 * 60 * 1000);
      const visitDate = new Date(now.getTime() + 20 * 24 * 60 * 60 * 1000);
      const visitDateIso = visitDate.toISOString().slice(0, 10);

      const activeContract = await prisma.medicalContract.create({
        data: {
          contractNumber: `MCE2EVACT${E2E_RUN_ID}`,
          familyId: family.id,
          doctorId: sampleContract.doctorId,
          facilityId: sampleContract.facilityId,
          packageId: sampleContract.packageId,
          contractStatus: 'ACTIVE',
          startDate: startActive,
          endDate: endActive,
          totalAmount: sampleContract.totalAmount,
          remainingHomeVisits: 1,
          remainingTelehealth: 2,
          homeVisitAddress: '123 Lê Lợi, Quận 1, TP.HCM',
          billingSnapshot: sampleContract.billingSnapshot ?? undefined,
          members: {
            create: [{ patientId: patient.id }],
          },
        },
      });

      const pendingRenewal = await prisma.medicalContract.create({
        data: {
          contractNumber: `MCE2EVREN${E2E_RUN_ID}`,
          familyId: family.id,
          doctorId: sampleContract.doctorId,
          facilityId: sampleContract.facilityId,
          packageId: sampleContract.packageId,
          upgradedFromId: activeContract.id,
          contractStatus: 'PENDING_ACTIVATION',
          startDate: startPending,
          endDate: endPending,
          totalAmount: sampleContract.totalAmount,
          remainingHomeVisits: 2,
          remainingTelehealth: 2,
          homeVisitAddress: '123 Lê Lợi, Quận 1, TP.HCM',
          billingSnapshot: sampleContract.billingSnapshot ?? undefined,
          members: {
            create: [{ patientId: patient.id }],
          },
        },
      });

      const renewalEncounter = await prisma.encounter.create({
        data: {
          contractId: pendingRenewal.id,
          doctorId: sampleContract.doctorId,
          encounterType: 'HOME_VISIT',
          category: 'PERIODIC_ROUTINE',
          visitScope: 'FAMILY',
          scheduledDate: new Date(`${visitDateIso}T00:00:00.000Z`),
          scheduledTime: new Date('1970-01-01T08:00:00.000Z'),
          slotWindow: 'MORNING',
          encounterStatus: 'CONFIRMED',
          cancelReason: 'Khám tại nhà định kỳ lần 1/4 (Khung Sáng 08:00-11:30)',
          participants: {
            create: [{ patientId: patient.id }],
          },
        },
      });

      const renewalEncounter2 = await prisma.encounter.create({
        data: {
          contractId: pendingRenewal.id,
          doctorId: sampleContract.doctorId,
          encounterType: 'HOME_VISIT',
          category: 'PERIODIC_ROUTINE',
          visitScope: 'FAMILY',
          scheduledDate: new Date(`${visitDateIso}T00:00:00.000Z`),
          scheduledTime: new Date('1970-01-01T13:30:00.000Z'),
          slotWindow: 'AFTERNOON',
          encounterStatus: 'CONFIRMED',
          cancelReason: 'Khám tại nhà định kỳ lần 2/4 (Khung Chiều 13:30-17:30)',
          participants: {
            create: [{ patientId: patient.id }],
          },
        },
      });

      const rescheduleReq = await prisma.encounterRescheduleRequest.create({
        data: {
          encounterId: renewalEncounter2.id,
          requestedByRole: 'DOCTOR',
          requestedByUserId: user.id,
          proposedDate: new Date(`${visitDateIso}T00:00:00.000Z`),
          proposedTime: new Date('1970-01-01T14:00:00.000Z'),
          reason: 'E2E test reschedule request on renewal',
          status: 'PENDING',
          familyDecision: 'PENDING',
          doctorDecision: 'APPROVED',
        },
      });

      fixtures = {
        userId: user.id,
        familyId: family.id,
        patientId: patient.id,
        activeContractId: activeContract.id,
        pendingActivationContractId: pendingRenewal.id,
        renewalEncounterId: renewalEncounter.id,
        renewalEncounter2Id: renewalEncounter2.id,
        rescheduleRequestId: rescheduleReq.id,
      };
    });

    test.afterAll(async () => {
      if (fixtures?.familyId) {
        if (fixtures.rescheduleRequestId) {
          await prisma.encounterRescheduleRequest.deleteMany({
            where: { id: fixtures.rescheduleRequestId },
          });
        }
        const encIds = [
          fixtures.renewalEncounterId,
          fixtures.renewalEncounter2Id,
        ].filter(Boolean);
        if (encIds.length > 0) {
          await prisma.encounterParticipant.deleteMany({
            where: { encounterId: { in: encIds } },
          });
          await prisma.encounter.deleteMany({
            where: { id: { in: encIds } },
          });
        }
        const contractIds = [
          fixtures.pendingActivationContractId,
          fixtures.activeContractId,
        ].filter(Boolean);
        if (contractIds.length > 0) {
          await prisma.contractMember.deleteMany({
            where: { contractId: { in: contractIds } },
          });
          await prisma.medicalContract.deleteMany({
            where: { id: { in: contractIds }, upgradedFromId: { not: null } },
          });
          await prisma.medicalContract.deleteMany({
            where: { id: { in: contractIds } },
          });
        }
        await prisma.patient.deleteMany({ where: { familyId: fixtures.familyId } });
        await prisma.familyUnit.deleteMany({ where: { id: fixtures.familyId } });
      }
      if (fixtures?.userId) {
        await prisma.notification.deleteMany({ where: { userId: fixtures.userId } });
        await prisma.user.deleteMany({ where: { id: fixtures.userId } });
      }
      await prisma.$disconnect();
    });

    test('E2E-01: API getFamilyTimetable & getPendingRescheduleRequests return PENDING_ACTIVATION renewal when includeChildRenewals=true', async ({
      page,
    }) => {
      const token = await loginAsSeededFamily(page);
      const headers = { Authorization: `Bearer ${token}` };

      const withRenewals = await page.request.get(
        `${API_BASE}/api/v1/encounters/timetable/family?contractId=${fixtures.activeContractId}&includeChildRenewals=true&pageSize=50`,
        { headers },
      );
      expect(withRenewals.ok()).toBeTruthy();
      const withBody = await withRenewals.json();
      const itemsWith = withBody?.data?.data ?? withBody?.data ?? [];
      expect(
        itemsWith.some((e: { id: string }) => e.id === fixtures.renewalEncounterId),
      ).toBe(true);

      const withoutRenewals = await page.request.get(
        `${API_BASE}/api/v1/encounters/timetable/family?contractId=${fixtures.activeContractId}&includeChildRenewals=false&pageSize=50`,
        { headers },
      );
      expect(withoutRenewals.ok()).toBeTruthy();
      const withoutBody = await withoutRenewals.json();
      const itemsWithout = withoutBody?.data?.data ?? withoutBody?.data ?? [];
      expect(
        itemsWithout.some((e: { id: string }) => e.id === fixtures.renewalEncounterId),
      ).toBe(false);

      const pendingRes = await page.request.get(
        `${API_BASE}/api/v1/encounters/reschedule-requests/pending?contractId=${fixtures.activeContractId}&includeChildRenewals=true`,
        { headers },
      );
      expect(pendingRes.ok()).toBeTruthy();
      const pendingBody = await pendingRes.json();
      const pendingItems = pendingBody?.data ?? pendingBody ?? [];
      expect(
        pendingItems.some((r: { id: string }) => r.id === fixtures.rescheduleRequestId),
      ).toBe(true);
    });

    test('E2E-02: SubscriptionContractDetailView shows link to appointments for PENDING_ACTIVATION renewal and navigates to FamilyAppointmentsView showing the renewal visit', async ({
      page,
    }) => {
      await loginAsSeededFamily(page);

      await page.goto(`${FRONTEND_URL}/family/subscription/${fixtures.activeContractId}`);

      const renewalCard = page.getByTestId('active-child-renewal-card');
      await expect(renewalCard).toBeVisible({ timeout: 15_000 });

      const viewVisitsLink = renewalCard.getByRole('link', {
        name: 'Xem lịch khám tại nhà kỳ mới',
      });
      await expect(viewVisitsLink).toHaveAttribute('href', '/family/appointments');

      await viewVisitsLink.click();
      await page.waitForURL('**/family/appointments');

      const upcomingTab = page.getByRole('tab', { name: /Sắp tới \(2\)/i });
      await expect(upcomingTab).toBeVisible({ timeout: 15_000 });
      await upcomingTab.click();

      await expect(page.getByText('Kỳ gia hạn · Chờ hiệu lực').first()).toBeVisible();
      await expect(page.getByTestId('pending-activation-lock-notice')).toBeVisible();
    });

    test('E2E-03: FamilyDashboardView requests timetable with includeChildRenewals=true and counts upcoming renewal visit', async ({
      page,
    }) => {
      await loginAsSeededFamily(page);

      const timetableReqPromise = page.waitForRequest((req) =>
        req.url().includes('/api/v1/encounters/timetable/family') &&
        req.url().includes('includeChildRenewals=true'),
      );

      await page.goto(`${FRONTEND_URL}/family`);
      await timetableReqPromise;

      await expect(page.getByText(/Lịch hẹn:/)).toBeVisible({ timeout: 15_000 });
    });
  },
);
