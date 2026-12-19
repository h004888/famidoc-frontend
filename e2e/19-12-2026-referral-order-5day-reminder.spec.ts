import { expect, test, type Locator, type Page } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const BACKEND_DIR = path.resolve(process.cwd(), '../famidoc-backend');
const SCREENSHOT_DIR = path.resolve(
  process.cwd(),
  'e2e/screenshots/referral-order-5day-reminder',
);
fs.mkdirSync(SCREENSHOT_DIR, { recursive: true });

const API_BASE = process.env.E2E_API_URL || 'http://127.0.0.1:4000';
const FAMILY_ORIGIN = process.env.E2E_FAMILY_ORIGIN || 'http://localhost:3000';
const PASSWORD = process.env.E2E_PASSWORD || 'Famidoc@123';
const FAMILY_EMAIL = process.env.E2E_FAMILY_EMAIL || 'hungpxhe186353@gmail.com';

interface SeedResult {
  userId: string;
  encounterId: string;
  emrId: string;
  createdEmr: boolean;
  referralId: string;
  referralCode: string;
  notificationId: string;
  patientName: string;
}

function runBackendScript<T>(script: string, args: Record<string, unknown> = {}): T {
  const out = execFileSync(
    'node',
    ['--env-file=.env', '-e', script, JSON.stringify(args)],
    {
      cwd: BACKEND_DIR,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
    },
  );
  const lines = out.trim().split(/\r?\n/);
  return JSON.parse(lines[lines.length - 1]) as T;
}

function seedAndTriggerReminder(): SeedResult {
  const script = `
    const { PrismaClient } = require('@prisma/client');
    const { EncounterRemindersService } = require('./dist/modules/encounters/services/impl/encounter-reminders.service');
    const baseUrl = process.env.DATABASE_URL || '';
    const sep = baseUrl.includes('?') ? '&' : '?';
    const prisma = new PrismaClient({
      datasources: { db: { url: baseUrl + sep + 'connection_limit=1' } },
    });
    (async () => {
      const args = JSON.parse(process.argv[1]);
      const user = await prisma.user.findUnique({
        where: { email: args.email },
        select: { id: true, email: true, fullName: true },
      });
      if (!user) throw new Error('Family user not found: ' + args.email);

      let createdEmr = false;
      let emr = await prisma.clinicalEmr.findFirst({
        where: {
          referralOrder: null,
          encounter: {
            contract: {
              familyUnit: { representativeUserId: user.id },
              contractStatus: { notIn: ['CANCELLED', 'TERMINATED'] },
            },
          },
        },
        orderBy: { encounter: { scheduledDate: 'desc' } },
        select: { id: true, encounterId: true, patient: { select: { fullName: true } } },
      });

      if (!emr) {
        const enc = await prisma.encounter.findFirst({
          where: {
            contract: {
              familyUnit: { representativeUserId: user.id },
              contractStatus: { notIn: ['CANCELLED', 'TERMINATED'] },
            },
          },
          select: {
            id: true,
            contract: {
              select: {
                familyUnit: {
                  select: {
                    patients: { select: { id: true, fullName: true }, take: 1 },
                  },
                },
              },
            },
          },
        });
        if (!enc || !enc.contract.familyUnit.patients[0]) {
          throw new Error('No encounter/patient available for E2E seed');
        }
        const patient = enc.contract.familyUnit.patients[0];
        emr = await prisma.clinicalEmr.create({
          data: {
            encounterId: enc.id,
            patientId: patient.id,
            chiefComplaint: 'E2E test complaint',
            clinicalFindings: 'E2E test findings',
            icd10Code: 'J00',
            icd10Diagnosis: 'Viêm mũi họng cấp',
            treatmentPlan: 'Theo dõi và khám chuyên khoa',
            isFinalized: true,
            finalizedAt: new Date(),
          },
          select: { id: true, encounterId: true, patient: { select: { fullName: true } } },
        });
        createdEmr = true;
      }

      const referralCode = 'REF-E2E-' + Date.now().toString().slice(-6);
      const sixDaysAgo = new Date(Date.now() - 6 * 86400000);
      const referral = await prisma.referralOrder.create({
        data: {
          emrId: emr.id,
          referralCode,
          targetFacilityName: 'Bệnh viện Đại học Y Dược - Khoa Tim mạch',
          reasonForReferral: 'Siêu âm tim kiểm tra định kỳ (E2E)',
          clinicalSummary: 'Bệnh nhân cần tầm soát thêm tại chuyên khoa.',
          status: 'ISSUED',
          patientProgress: 'PENDING',
          issuedAt: sixDaysAgo,
          reminderSentAt: null,
        },
      });

      const remindersService = new EncounterRemindersService(prisma, undefined, undefined);
      const now = new Date();
      await remindersService.runReminders(now);
      // Second run must be idempotent (no duplicate notification)
      await remindersService.runReminders(now);
      remindersService.onModuleDestroy();

      const updatedRef = await prisma.referralOrder.findUnique({ where: { id: referral.id } });
      if (!updatedRef || !updatedRef.reminderSentAt) {
        throw new Error('reminderSentAt was not set by runReminders()');
      }
      if (updatedRef.status !== 'ISSUED' || updatedRef.patientProgress !== 'PENDING') {
        throw new Error('Referral status/progress mutated unexpectedly');
      }

      const notifs = await prisma.notification.findMany({
        where: {
          userId: user.id,
          type: 'REFERRAL_ORDER_REMINDER_5D',
          referenceId: emr.encounterId,
          content: { contains: referralCode },
        },
      });
      if (notifs.length !== 1) {
        throw new Error('Expected exactly 1 notification, got ' + notifs.length);
      }

      console.log(JSON.stringify({
        userId: user.id,
        encounterId: emr.encounterId,
        emrId: emr.id,
        createdEmr,
        referralId: referral.id,
        referralCode,
        notificationId: notifs[0].id,
        patientName: emr.patient.fullName,
      }));
      await prisma.$disconnect();
    })().catch(async (err) => {
      console.error(err);
      await prisma.$disconnect();
      process.exit(1);
    });
  `;
  return runBackendScript<SeedResult>(script, { email: FAMILY_EMAIL });
}

function cleanupSeed(seed: SeedResult | null) {
  if (!seed) return;
  const script = `
    const { PrismaClient } = require('@prisma/client');
    const baseUrl = process.env.DATABASE_URL || '';
    const sep = baseUrl.includes('?') ? '&' : '?';
    const prisma = new PrismaClient({
      datasources: { db: { url: baseUrl + sep + 'connection_limit=1' } },
    });
    (async () => {
      const args = JSON.parse(process.argv[1]);
      await prisma.notification.deleteMany({ where: { id: args.notificationId } });
      await prisma.referralOrder.deleteMany({ where: { id: args.referralId } });
      if (args.createdEmr) {
        await prisma.clinicalEmr.deleteMany({ where: { id: args.emrId } });
      }
      console.log(JSON.stringify({ cleaned: true }));
      await prisma.$disconnect();
    })();
  `;
  try {
    runBackendScript(script, seed as unknown as Record<string, unknown>);
  } catch {
    // Best-effort cleanup
  }
}

async function loginAsFamily(page: Page, email: string): Promise<void> {
  const loginRes = await page.request.post(`${API_BASE}/api/v1/auth/login`, {
    data: { email, password: PASSWORD },
  });
  expect(loginRes.ok(), `Login failed for ${email}: ${loginRes.status()}`).toBeTruthy();
  const json = await loginRes.json();
  const payload = json?.data ?? json;
  const token: string = payload?.accessToken ?? payload?.token ?? '';
  const user = payload?.user ?? { id: 'e2e-user', email, role: 'FAMILY_REP' };
  const cookieDomain = new URL(FAMILY_ORIGIN).hostname;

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
    ({ r, t, u }) => {
      window.localStorage.setItem('famidoc_role', r);
      window.localStorage.setItem('famidoc_token', t);
      window.localStorage.setItem('famidoc_user', JSON.stringify(u));
    },
    { r: 'FAMILY_REP', t: token, u: user },
  );
}

async function highlightRedBoxes(
  page: Page,
  targets: Array<{ locator: Locator; label: string }>,
) {
  await page.evaluate(() => {
    document
      .querySelectorAll('[data-e2e-red-highlight]')
      .forEach((el) => el.remove());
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
        overlay.style.zIndex = '99999';

        const tag = document.createElement('div');
        tag.textContent = text;
        tag.style.position = 'absolute';
        tag.style.top = '-24px';
        tag.style.left = '0';
        tag.style.background = '#ef4444';
        tag.style.color = '#ffffff';
        tag.style.fontSize = '11px';
        tag.style.fontWeight = '700';
        tag.style.padding = '2px 8px';
        tag.style.borderRadius = '6px';
        tag.style.whiteSpace = 'nowrap';
        overlay.appendChild(tag);

        document.body.appendChild(overlay);
      },
      { b: box, text: label },
    );
  }
}

test('E2E: 5-day referral order reminder creates notification, routes to /family/medical-book, and is idempotent', async ({
  page,
}) => {
  let seed: SeedResult | null = null;
  try {
    seed = seedAndTriggerReminder();
    await loginAsFamily(page, FAMILY_EMAIL);

    // 1. Open /notifications and verify REFERRAL_ORDER_REMINDER_5D rendering + routing
    await page.goto(`${FAMILY_ORIGIN}/notifications`, { waitUntil: 'networkidle' });

    const notifText = page.getByText(seed.referralCode, { exact: false }).first();
    await expect(notifText).toBeVisible({ timeout: 15000 });

    const actionLink = page
      .locator(`a[href*="/family/medical-book?encounterId=${seed.encounterId}"]`)
      .first();
    await expect(actionLink).toBeVisible({ timeout: 10000 });

    const badge = page.getByText('Nhắc chỉ định khám', { exact: false }).first();
    await expect(badge).toBeVisible();

    const notifCard = notifText.locator('xpath=ancestor::li[1]');
    await highlightRedBoxes(page, [
      { locator: notifCard, label: 'Thông báo nhắc sau 5 ngày (REFERRAL_ORDER_REMINDER_5D)' },
      { locator: actionLink, label: 'Nút điều hướng -> /family/medical-book' },
    ]);
    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, '01-family-notifications-reminder.png'),
      fullPage: false,
    });

    // 2. Clear overlays and click "Xem chi tiết" -> must land on /family/medical-book?encounterId=...
    await page.evaluate(() => {
      document
        .querySelectorAll('[data-e2e-red-highlight]')
        .forEach((el) => el.remove());
    });
    await actionLink.click();
    await page.waitForURL(
      new RegExp(`/family/medical-book\\?encounterId=${seed.encounterId}`),
      { timeout: 15000 },
    );

    const referralTabBtn = page.getByRole('button', { name: 'Phiếu chỉ định' });
    await expect(referralTabBtn).toBeVisible({ timeout: 15000 });

    // If the seeded referral belongs to another family member, select that member first
    const memberBtn = page
      .getByRole('region', { name: 'Thành viên trong gia đình' })
      .getByRole('button', { name: new RegExp(seed.patientName, 'i') })
      .first();
    if ((await memberBtn.count()) > 0) {
      const pressed = await memberBtn.getAttribute('aria-pressed');
      if (pressed !== 'true') {
        await memberBtn.click();
      }
    }

    await referralTabBtn.click();

    const referralOnMedicalBook = page
      .locator('main article')
      .getByText(seed.referralCode, { exact: false })
      .first();
    await expect(referralOnMedicalBook).toBeVisible({ timeout: 15000 });

    const referralCard = referralOnMedicalBook.locator(
      'xpath=ancestor::article[1]',
    );
    await highlightRedBoxes(page, [
      { locator: referralCard, label: `Phiếu chỉ định ${seed.referralCode} (Sổ y bạ)` },
    ]);
    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, '02-family-medical-book-referral.png'),
      fullPage: false,
    });
  } finally {
    cleanupSeed(seed);
  }
});
