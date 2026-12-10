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
const E2E_FAMILY_EMAIL = `e2e.cancel.renewal.${E2E_RUN_ID}@famidoc.invalid`;
const E2E_FAMILY_PASSWORD = 'Famidoc@E2E#2026';

interface SeededFixtures {
  userId: string;
  familyId: string;
  patientId: string;
  activeContractId: string;
  activeContractNumber: string;
  pendingActivationContractId: string;
  pendingActivationContractNumber: string;
  doctorId: string;
  facilityId: string;
  packageId: string;
}

const prisma = new PrismaClient();
let fixtures: SeededFixtures;

async function loginAsSeededFamily(page: Page) {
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
  'Live E2E (FE 3000 + BE 4000): Family Self-Cancellation & Resumable Renewal',
  () => {
    test.beforeAll(async () => {
      // Find an existing active contract to borrow valid doctor, facility, and package IDs
      const sampleContract = await prisma.medicalContract.findFirst({
        where: { contractStatus: 'ACTIVE' },
        select: {
          doctorId: true,
          facilityId: true,
          packageId: true,
          totalAmount: true,
          billingSnapshot: true,
        },
      });
      if (!sampleContract) {
        throw new Error('No ACTIVE sample MedicalContract found in DB for E2E fixture setup');
      }

      const passwordHash = await bcrypt.hash(E2E_FAMILY_PASSWORD, 10);
      const user = await prisma.user.create({
        data: {
          email: E2E_FAMILY_EMAIL,
          passwordHash,
          role: 'FAMILY_REP',
          fullName: 'E2E Family Cancel Renewal',
          phone: `099${String(E2E_RUN_ID).slice(-7)}`,
          status: 'ACTIVE',
        },
      });

      const family = await prisma.familyUnit.create({
        data: {
          representativeUser: { connect: { id: user.id } },
          homeAddress: '123 Nguyễn Huệ, Quận 1, TP.HCM',
          emergencyPhone: '0909123456',
        },
      });

      const patient = await prisma.patient.create({
        data: {
          familyId: family.id,
          fullName: 'Nguyễn Văn E2E',
          dateOfBirth: new Date('1990-01-15T00:00:00.000Z'),
          gender: 'MALE',
          relationshipToHead: 'HEAD',
        },
      });

      const patient2 = await prisma.patient.create({
        data: {
          familyId: family.id,
          fullName: 'Trần Thị E2E Hai',
          dateOfBirth: new Date('1992-03-20T00:00:00.000Z'),
          gender: 'FEMALE',
          relationshipToHead: 'SPOUSE',
        },
      });

      const now = new Date();
      const startActive = new Date(now.getTime() - 15 * 24 * 60 * 60 * 1000);
      const endActive = new Date(now.getTime() + 15 * 24 * 60 * 60 * 1000);
      const startPending = new Date(now.getTime() + 5 * 24 * 60 * 60 * 1000);
      const endPending = new Date(now.getTime() + 35 * 24 * 60 * 60 * 1000);

      const activeContractNumber = `MCE2EACT${E2E_RUN_ID}`;
      const pendingContractNumber = `MCE2EPND${E2E_RUN_ID}`;

      const activeContract = await prisma.medicalContract.create({
        data: {
          contractNumber: activeContractNumber,
          familyId: family.id,
          doctorId: sampleContract.doctorId,
          facilityId: sampleContract.facilityId,
          packageId: sampleContract.packageId,
          contractStatus: 'ACTIVE',
          startDate: startActive,
          endDate: endActive,
          totalAmount: sampleContract.totalAmount,
          remainingHomeVisits: 2,
          remainingTelehealth: 2,
          billingSnapshot: sampleContract.billingSnapshot ?? undefined,
          members: {
            create: [{ patientId: patient.id }],
          },
        },
      });

      const pendingActivationContract = await prisma.medicalContract.create({
        data: {
          contractNumber: pendingContractNumber,
          familyId: family.id,
          doctorId: sampleContract.doctorId,
          facilityId: sampleContract.facilityId,
          packageId: sampleContract.packageId,
          contractStatus: 'PENDING_ACTIVATION',
          startDate: startPending,
          endDate: endPending,
          totalAmount: sampleContract.totalAmount,
          remainingHomeVisits: 1,
          remainingTelehealth: 1,
          billingSnapshot: sampleContract.billingSnapshot ?? undefined,
          members: {
            create: [{ patientId: patient2.id }],
          },
        },
      });

      fixtures = {
        userId: user.id,
        familyId: family.id,
        patientId: patient.id,
        activeContractId: activeContract.id,
        activeContractNumber,
        pendingActivationContractId: pendingActivationContract.id,
        pendingActivationContractNumber: pendingContractNumber,
        doctorId: sampleContract.doctorId,
        facilityId: sampleContract.facilityId,
        packageId: sampleContract.packageId,
      };
    });

    test.afterAll(async () => {
      if (fixtures?.familyId) {
        const contracts = await prisma.medicalContract.findMany({
          where: { familyId: fixtures.familyId },
          select: { id: true },
        });
        const contractIds = contracts.map((c: { id: string }) => c.id);

        if (contractIds.length > 0) {
          await prisma.paymentTransaction.deleteMany({
            where: { invoice: { contractId: { in: contractIds } } },
          });
          await prisma.invoice.deleteMany({
            where: { contractId: { in: contractIds } },
          });
          await prisma.contractMember.deleteMany({
            where: { contractId: { in: contractIds } },
          });
          await prisma.auditLog.deleteMany({
            where: { actorUserId: fixtures.userId },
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
        await prisma.notification.deleteMany({
          where: {
            OR: [{ userId: fixtures.userId }],
          },
        });
        await prisma.user.deleteMany({ where: { id: fixtures.userId } });
      }
      await prisma.$disconnect();
    });

    test('E2E-01: Create renewal, close dialog, verify activeChildRenewal card & resume PENDING_PAYMENT VietQR', async ({
      page,
    }) => {
      await loginAsSeededFamily(page);

      await page.goto(`${FRONTEND_URL}/family/subscription/${fixtures.activeContractId}`, {
        waitUntil: 'load',
      });

      await expect(
        page.getByText(`#${fixtures.activeContractNumber}`),
      ).toBeVisible({ timeout: 20000 });
      await expect(page.getByText('Đang hiệu lực')).toBeVisible();

      // 1. Open renewal dialog and create a PENDING_PAYMENT renewal
      await page.getByRole('button', { name: 'Gia hạn hợp đồng' }).click();
      const renewDialog = page.getByRole('dialog', {
        name: 'Gia hạn hợp đồng chăm sóc sức khỏe',
      });
      await expect(renewDialog).toBeVisible();

      // Wait for renewal preview to load
      await expect(
        renewDialog.getByRole('button', { name: 'Xác nhận gia hạn' }),
      ).toBeVisible({ timeout: 15000 });

      await renewDialog.getByRole('checkbox').click();
      const confirmResPromise = page.waitForResponse(
        (r) =>
          r.url().includes(`/api/v1/contracts/${fixtures.activeContractId}/renew`) &&
          r.request().method() === 'POST',
      );
      const qrResPromise = page.waitForResponse(
        (r) =>
          r.url().includes('/api/v1/payments/requests') &&
          r.request().method() === 'POST',
      );
      await renewDialog.getByRole('button', { name: 'Xác nhận gia hạn' }).click();
      const confirmRes = await confirmResPromise;
      expect(confirmRes.status()).toBe(201);
      const qrRes = await qrResPromise;
      expect([200, 201]).toContain(qrRes.status());

      await expect(
        renewDialog.getByText('Thanh toán VietQR để kích hoạt kỳ gia hạn'),
      ).toBeVisible();

      // 2. Close dialog and reload detail page -> verify activeChildRenewal card renders
      await renewDialog.getByRole('button', { name: 'Đóng' }).click();
      await expect(renewDialog).toBeHidden();

      await page.reload({ waitUntil: 'load' });
      const childCard = page.getByTestId('active-child-renewal-card');
      await expect(childCard).toBeVisible({ timeout: 15000 });
      await expect(childCard.getByText('Kỳ gia hạn chờ thanh toán')).toBeVisible();
      await expect(
        childCard.getByRole('button', { name: 'Tiếp tục thanh toán' }),
      ).toBeVisible();
      await expect(
        childCard.getByRole('button', { name: 'Hủy gia hạn' }),
      ).toBeVisible();

      // 3. Click "Tiếp tục thanh toán" -> ContractRenewalDialog resumes VietQR automatically
      // instead of showing a dead-end RENEWAL_ALREADY_EXISTS error
      const resumePreviewPromise = page.waitForResponse(
        (r) =>
          r.url().includes(`/api/v1/contracts/${fixtures.activeContractId}/renewal-preview`) &&
          r.request().method() === 'GET',
      );
      const resumeQrPromise = page.waitForResponse(
        (r) =>
          r.url().includes('/api/v1/payments/requests') &&
          r.request().method() === 'POST',
      );
      await childCard.getByRole('button', { name: 'Tiếp tục thanh toán' }).click();

      const resumePreview = await resumePreviewPromise;
      expect(resumePreview.status()).toBe(200);
      const resumeQr = await resumeQrPromise;
      expect([200, 201]).toContain(resumeQr.status());

      await expect(renewDialog).toBeVisible();
      await expect(
        renewDialog.getByText('Thanh toán VietQR để kích hoạt kỳ gia hạn'),
      ).toBeVisible();
      await expect(
        renewDialog.getByText('Không thể gia hạn hợp đồng này'),
      ).toHaveCount(0);

      await renewDialog.getByRole('button', { name: 'Đóng' }).click();
    });

    test('E2E-02: Family 1-step self-cancellation on ACTIVE contract zeroes quotas, warns no-refund, and cascades child renewal', async ({
      page,
    }) => {
      const token = await loginAsSeededFamily(page);

      await page.goto(`${FRONTEND_URL}/family/subscription/${fixtures.activeContractId}`, {
        waitUntil: 'load',
      });

      await expect(page.getByTestId('active-child-renewal-card')).toBeVisible({
        timeout: 15000,
      });

      // 1. Open self-cancellation confirmation dialog
      await page.getByRole('button', { name: 'Hủy gói dịch vụ' }).click();
      const cancelDialog = page.getByRole('dialog', {
        name: 'Xác nhận hủy gói dịch vụ',
      });
      await expect(cancelDialog).toBeVisible();

      // Verify no-refund and benefit-loss warnings
      await expect(
        cancelDialog.getByText('Gói đã hủy sẽ không được hoàn tiền theo chính sách dịch vụ.'),
      ).toBeVisible();
      await expect(
        cancelDialog.getByText(
          'Toàn bộ quyền lợi khám tại nhà và tư vấn video còn lại sẽ bị mất ngay lập tức.',
        ),
      ).toBeVisible();

      const submitBtn = cancelDialog.getByRole('button', {
        name: 'Xác nhận hủy gói',
      });
      await expect(submitBtn).toBeDisabled();

      // Short reason (< 10 chars) + ack still keeps submit disabled
      const reasonInput = cancelDialog.locator('#cancel-contract-reason');
      await reasonInput.fill('Hủy gấp');
      await cancelDialog.getByRole('checkbox').click();
      await expect(submitBtn).toBeDisabled();

      // Valid reason (>= 10 chars) + ack enables submit
      await reasonInput.fill('Gia đình chuyển nơi ở nên không tiếp tục sử dụng gói');
      await expect(submitBtn).toBeEnabled();

      // 2. Confirm 1-step cancellation -> real backend terminate endpoint
      const terminateResPromise = page.waitForResponse(
        (r) =>
          r.url().includes(`/api/v1/contracts/${fixtures.activeContractId}/termination`) &&
          r.request().method() === 'POST',
      );
      await submitBtn.click();
      const terminateRes = await terminateResPromise;
      expect([200, 201]).toContain(terminateRes.status());

      await expect(cancelDialog).toBeHidden();

      // 3. Verify UI updates: TERMINATED badge, 0 quotas, disabled booking, cascaded child renewal gone
      await expect(page.getByText('Đã chấm dứt')).toBeVisible();
      await expect(
        page.getByRole('button', { name: 'Hủy gói dịch vụ' }),
      ).toHaveCount(0);
      await expect(
        page.getByRole('button', { name: 'Gia hạn hợp đồng' }),
      ).toHaveCount(0);
      await expect(page.getByRole('link', { name: 'Mua gói mới' })).toBeVisible();
      await expect(page.getByTestId('active-child-renewal-card')).toHaveCount(0);

      // Verify quota zeroing in UI
      await expect(page.getByText(/Còn 0 \/ \d+ lượt/).first()).toBeVisible();
      await expect(
        page.getByRole('link', { name: 'Đặt lịch Tư vấn Video' }),
      ).toHaveCount(0);

      // 4. Verify backend API state directly
      const detailRes = await page.request.get(
        `${API_BASE}/api/v1/contracts/medical/${fixtures.activeContractId}`,
        { headers: { Authorization: `Bearer ${token}` } },
      );
      expect(detailRes.status()).toBe(200);
      const detailJson = await detailRes.json();
      const detailData = detailJson?.data ?? detailJson;
      expect(detailData.contractStatus).toBe('TERMINATED');
      expect(detailData.remainingHomeVisits).toBe(0);
      expect(detailData.remainingTelehealth).toBe(0);
      expect(detailData.activeChildRenewal).toBeNull();
    });

    test('E2E-03: Family 1-step self-cancellation on PENDING_ACTIVATION contract', async ({
      page,
    }) => {
      const token = await loginAsSeededFamily(page);

      await page.goto(
        `${FRONTEND_URL}/family/subscription/${fixtures.pendingActivationContractId}`,
        { waitUntil: 'load' },
      );

      await expect(
        page.getByText(`#${fixtures.pendingActivationContractNumber}`),
      ).toBeVisible({ timeout: 20000 });
      await expect(page.getByText('Đã thanh toán – chờ hiệu lực')).toBeVisible();

      await page.getByRole('button', { name: 'Hủy gói dịch vụ' }).click();
      const cancelDialog = page.getByRole('dialog', {
        name: 'Xác nhận hủy gói dịch vụ',
      });
      await expect(cancelDialog).toBeVisible();
      await expect(
        cancelDialog.getByText('Gói đã hủy sẽ không được hoàn tiền theo chính sách dịch vụ.'),
      ).toBeVisible();

      await cancelDialog
        .locator('#cancel-contract-reason')
        .fill('Gia đình thay đổi kế hoạch chăm sóc trước khi gói kích hoạt');
      await cancelDialog.getByRole('checkbox').click();

      const terminateResPromise = page.waitForResponse(
        (r) =>
          r.url().includes(
            `/api/v1/contracts/${fixtures.pendingActivationContractId}/termination`,
          ) && r.request().method() === 'POST',
      );
      await cancelDialog.getByRole('button', { name: 'Xác nhận hủy gói' }).click();
      const terminateRes = await terminateResPromise;
      expect([200, 201]).toContain(terminateRes.status());

      await expect(cancelDialog).toBeHidden();
      await expect(page.getByText('Đã chấm dứt')).toBeVisible();

      const detailRes = await page.request.get(
        `${API_BASE}/api/v1/contracts/medical/${fixtures.pendingActivationContractId}`,
        { headers: { Authorization: `Bearer ${token}` } },
      );
      expect(detailRes.status()).toBe(200);
      const detailJson = await detailRes.json();
      const detailData = detailJson?.data ?? detailJson;
      expect(detailData.contractStatus).toBe('TERMINATED');
      expect(detailData.remainingHomeVisits).toBe(0);
      expect(detailData.remainingTelehealth).toBe(0);
    });
  },
);
