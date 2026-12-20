import { expect, test, type Locator, type Page } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const BACKEND_DIR = path.resolve(process.cwd(), '../famidoc-backend');
const SCREENSHOT_DIR = path.resolve(
  process.cwd(),
  'e2e/screenshots/simplify-video-consultation-flow',
);
fs.mkdirSync(SCREENSHOT_DIR, { recursive: true });

const API_BASE = process.env.E2E_API_URL || 'http://127.0.0.1:4000';
const FAMILY_ORIGIN = process.env.PLAYWRIGHT_BASE_URL || 'http://localhost:3000';
const DOCTOR_ORIGIN = process.env.E2E_DOCTOR_ORIGIN || 'http://bacsi.localhost:3000';
const PASSWORD = process.env.E2E_PASSWORD || 'Famidoc@123';

const DOCTOR_EMAIL = 'doctor_7@famidoc.vn';
const FAMILY_EMAIL = 'hungpxhe186353@gmail.com';
const CONTRACT_ID = '13221a20-669d-4ba9-af33-82e086a10c68';
const DOCTOR_ID = 'bd74b4a8-0d57-4ee9-98e6-042035231771';
const PATIENT_ID = '0433b7ea-aba4-4dd2-8e02-7dd92b7e8783';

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

function seedTelehealthEncounter(): { encounterId: string } {
  const script = `
    const { PrismaClient } = require('@prisma/client');
    const baseUrl = process.env.DATABASE_URL || '';
    const sep = baseUrl.includes('?') ? '&' : '?';
    const prisma = new PrismaClient({
      datasources: { db: { url: baseUrl + sep + 'connection_limit=1' } },
    });
    (async () => {
      const args = JSON.parse(process.argv[1]);
      const vnNow = new Date(Date.now() + 7 * 60 * 60 * 1000);
      const scheduledDate = new Date(vnNow.toISOString().slice(0, 10) + 'T00:00:00.000Z');
      const hh = String(vnNow.getUTCHours()).padStart(2, '0');
      const mm = String(vnNow.getUTCMinutes()).padStart(2, '0');
      const scheduledTime = new Date('1970-01-01T' + hh + ':' + mm + ':00.000Z');

      const enc = await prisma.encounter.create({
        data: {
          contractId: args.contractId,
          doctorId: args.doctorId,
          encounterType: 'TELEHEALTH',
          category: 'AD_HOC_ON_DEMAND',
          encounterStatus: 'CONFIRMED',
          scheduledDate,
          scheduledTime,
          participants: {
            create: {
              patientId: args.patientId,
              attendanceStatus: 'PLANNED',
            },
          },
        },
        select: { id: true },
      });
      console.log(JSON.stringify({ encounterId: enc.id }));
      await prisma.$disconnect();
    })().catch(async (err) => {
      console.error(err);
      await prisma.$disconnect();
      process.exit(1);
    });
  `;
  return runBackendScript<{ encounterId: string }>(script, {
    contractId: CONTRACT_ID,
    doctorId: DOCTOR_ID,
    patientId: PATIENT_ID,
  });
}

function cleanupTelehealthEncounter(encounterId: string | null) {
  if (!encounterId) return;
  const script = `
    const { PrismaClient } = require('@prisma/client');
    const baseUrl = process.env.DATABASE_URL || '';
    const sep = baseUrl.includes('?') ? '&' : '?';
    const prisma = new PrismaClient({
      datasources: { db: { url: baseUrl + sep + 'connection_limit=1' } },
    });
    (async () => {
      const { encounterId } = JSON.parse(process.argv[1]);
      await prisma.notification.deleteMany({ where: { referenceId: encounterId } });
      const emrs = await prisma.clinicalEmr.findMany({
        where: { encounterId },
        select: { id: true },
      });
      const emrIds = emrs.map((e) => e.id);
      if (emrIds.length > 0) {
        const rxs = await prisma.prescription.findMany({
          where: { emrId: { in: emrIds } },
          select: { id: true },
        });
        const rxIds = rxs.map((r) => r.id);
        if (rxIds.length > 0) {
          await prisma.notification.deleteMany({ where: { referenceId: { in: rxIds } } });
          await prisma.prescriptionDetail.deleteMany({ where: { prescriptionId: { in: rxIds } } });
          await prisma.prescription.deleteMany({ where: { id: { in: rxIds } } });
        }
        await prisma.clinicalEmr.deleteMany({ where: { id: { in: emrIds } } });
      }
      await prisma.telehealthConsultNote.deleteMany({ where: { encounterId } });
      await prisma.telehealthMessage.deleteMany({ where: { encounterId } });
      await prisma.telehealthSession.deleteMany({ where: { encounterId } });
      await prisma.encounterParticipant.deleteMany({ where: { encounterId } });
      await prisma.encounter.deleteMany({ where: { id: encounterId } });
      console.log(JSON.stringify({ cleaned: true }));
      await prisma.$disconnect();
    })();
  `;
  try {
    runBackendScript(script, { encounterId });
  } catch {
    // Best-effort cleanup
  }
}

async function loginAs(
  page: Page,
  email: string,
  role: 'DOCTOR' | 'FAMILY',
  origin: string,
) {
  const loginRes = await page.request.post(`${API_BASE}/api/v1/auth/login`, {
    data: { email, password: PASSWORD },
  });
  expect(loginRes.ok(), `Login failed for ${email}: ${loginRes.status()}`).toBeTruthy();
  const json = await loginRes.json();
  const payload = json?.data ?? json;
  const token: string = payload?.accessToken ?? payload?.token ?? '';
  const refreshToken: string = payload?.refreshToken ?? '';
  const rawUser = payload?.user ?? {};
  const user = {
    id: rawUser.id ?? 'e2e-user',
    name: rawUser.fullName ?? rawUser.name ?? email,
    phone: rawUser.phone ?? '',
    email: rawUser.email ?? email,
    role,
    avatarText: (rawUser.fullName ?? email).slice(0, 2).toUpperCase(),
  };
  const cookieDomain = new URL(origin).hostname;

  await page.context().addCookies([
    { name: 'famidoc_role', value: role, domain: cookieDomain, path: '/' },
    { name: 'famidoc_token', value: token, domain: cookieDomain, path: '/' },
    ...(refreshToken
      ? [{ name: 'famidoc_refresh_token', value: refreshToken, domain: cookieDomain, path: '/' }]
      : []),
    {
      name: 'famidoc_user',
      value: encodeURIComponent(JSON.stringify(user)),
      domain: cookieDomain,
      path: '/',
    },
  ]);

  await page.addInitScript(
    ({ r, t, rt, u }) => {
      window.localStorage.setItem('famidoc_role', r);
      window.localStorage.setItem('famidoc_token', t);
      if (rt) window.localStorage.setItem('famidoc_refresh_token', rt);
      window.localStorage.setItem('famidoc_user', JSON.stringify(u));
    },
    { r: role, t: token, rt: refreshToken, u: user },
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

test.describe.serial('Simplify Video Consultation Flow E2E', () => {
  let encounterId: string | null = null;

  test.beforeAll(() => {
    const seeded = seedTelehealthEncounter();
    encounterId = seeded.encounterId;
  });

  test.afterAll(() => {
    cleanupTelehealthEncounter(encounterId);
  });

  test('1. Bác sĩ ghi chú (không trùng thuốc), kê đơn tự điền SĐT/địa chỉ, không kẹt khi tắt phòng và chốt ca trực tiếp', async ({
    browser,
  }) => {
    test.setTimeout(90_000);
    const context = await browser.newContext({
      permissions: ['camera', 'microphone'],
    });
    const page = await context.newPage();
    page.on('console', (msg) => {
      if (msg.type() === 'error' || msg.type() === 'warning') {
        console.log('[E2E CONSOLE]', msg.type(), msg.text());
      }
    });
    page.on('request', (req) => {
      if (req.url().includes('/api/v1/')) {
        console.log('[E2E REQ]', req.method(), req.url());
      }
    });
    page.on('response', (res) => {
      if (res.status() >= 400) {
        console.log('[E2E HTTP ERROR]', res.status(), res.url());
      }
    });
    page.on('pageerror', (err) => {
      console.log('[E2E PAGE ERROR]', err.message);
    });
    await loginAs(page, DOCTOR_EMAIL, 'DOCTOR', DOCTOR_ORIGIN);

    await page.goto(`${DOCTOR_ORIGIN}/doctor/telemedicine?encounterId=${encounterId}`, {
      waitUntil: 'domcontentloaded',
    });

    const joinBtn = page.getByRole('button', {
      name: /Mở cuộc gọi Video|Tham gia phòng ngay/i,
    });
    await expect(joinBtn).toBeVisible({ timeout: 20_000 });
    await joinBtn.click();

    await expect(page.getByRole('heading', { name: /Phòng khám Video/i })).toBeVisible({
      timeout: 15_000,
    });

    // 1. Kiểm tra Tab Ghi chú khám đã bỏ ô nhập thuốc tự do
    const conditionBox = page.getByLabel(/Tình trạng \/ bệnh ghi nhận/i);
    await expect(conditionBox).toBeVisible({ timeout: 10_000 });
    await expect(page.getByLabel(/Thuốc nên mua \/ cách dùng/i)).toHaveCount(0);

    await conditionBox.fill('Viêm họng cấp nhẹ, theo dõi tại nhà');
    await expect(page.getByText(/Đã lưu nháp/i)).toBeVisible({ timeout: 10_000 });

    await highlightRedBoxes(page, [
      {
        locator: conditionBox,
        label: '1. Ghi chu kham (da bo o thuoc trung lap)',
      },
    ]);
    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, '01-doctor-consult-note-simplified.png'),
      fullPage: false,
    });

    // 2. Chuyển sang Tab Đơn thuốc -> gõ dở -> kiểm tra KHÔNG chặn tắt phòng
    await page.getByRole('tab', { name: 'Đơn thuốc' }).click();
    const rxCheckbox = page.getByLabel(/Kê đơn thuốc/i);
    await expect(rxCheckbox).toBeVisible();
    await rxCheckbox.check();

    await page.getByLabel('Tên thuốc').fill('Paracetamol');

    // Chuyển tab qua Chat rồi quay lại Đơn thuốc -> giữ nguyên tên thuốc
    await page.getByRole('tab', { name: /Chat y tế/i }).click();
    await page.getByRole('tab', { name: 'Đơn thuốc' }).click();
    await expect(page.getByLabel('Tên thuốc')).toHaveValue('Paracetamol');

    // Bấm Kết Thúc Ca Khám (hoặc Chốt ca không cần Video nếu LiveKit lỗi)
    const endTrigger = page
      .getByRole('button', { name: /Kết Thúc Ca Khám|Chốt ca không cần Video/i })
      .first();
    await endTrigger.click();

    await expect(
      page.getByText(/Đơn thuốc đang nhập dở chưa đủ thông tin/i),
    ).toBeVisible();
    await highlightRedBoxes(page, [
      {
        locator: page.getByRole('dialog'),
        label: '2. Don nhap do khong chan nut ket thuc',
      },
    ]);
    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, '02-doctor-end-dialog-incomplete-rx-nonblocking.png'),
      fullPage: false,
    });

    await page.getByRole('button', { name: 'Tiếp tục khám' }).click();

    // 3. Điền đủ đơn thuốc -> xác nhận SĐT & Địa chỉ đã tự điền sẵn
    await page.getByLabel('Hoạt chất').fill('Paracetamol');
    await page.getByLabel('Hàm lượng').fill('500mg');
    await page.getByLabel('Đơn vị').fill('viên');
    await page.getByLabel('Đường dùng 1').selectOption('Uống');
    await page.getByLabel('Liều mỗi lần').fill('1 viên');
    await page.getByRole('button', { name: 'Sáng' }).click();
    await page.getByLabel('Số ngày').fill('5');
    await page.getByLabel('Tổng số lượng').fill('5');

    const addressInput = page.getByLabel('Nơi cư trú');
    const phoneInput = page.getByLabel('Số điện thoại');
    await expect(addressInput).not.toHaveValue('');
    await expect(phoneInput).toHaveValue('0377509183');
    await expect(
      page.getByRole('button', { name: /Xem trước đơn thuốc/i }),
    ).toBeVisible();

    await highlightRedBoxes(page, [
      {
        locator: phoneInput,
        label: '3a. Tu dien SDT & Dia chi',
      },
      {
        locator: page.getByRole('button', { name: /Xem trước đơn thuốc/i }),
        label: '3b. Nut xem truoc don (Dialog)',
      },
    ]);
    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, '03-doctor-prescription-prefilled.png'),
      fullPage: false,
    });

    // 4. Mở lại hộp thoại kết thúc -> chốt ca trực tiếp
    await endTrigger.click();
    await expect(
      page.getByText(/Hợp lệ — sẽ gửi khi hoàn tất/i),
    ).toBeVisible();

    await highlightRedBoxes(page, [
      {
        locator: page.getByRole('dialog'),
        label: '4. Chot ca & gui don truc tiep trong phong Video',
      },
    ]);
    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, '04-doctor-end-dialog-complete-inline.png'),
      fullPage: false,
    });

    await page.getByRole('button', { name: /Kết thúc & Hoàn tất ca/i }).click();
    await page.waitForURL(/\/doctor\/encounters/, { timeout: 20_000 });

    await context.close();
  });

  test('2. Gia đình xem kết quả gộp (Lời dặn + Đơn thuốc) và kiểm tra đã gỡ /family/doctor-notes', async ({
    browser,
  }) => {
    test.setTimeout(60_000);
    const context = await browser.newContext();
    const page = await context.newPage();
    await loginAs(page, FAMILY_EMAIL, 'FAMILY', FAMILY_ORIGIN);

    // 1. /family/doctor-notes phải trả 404
    const res = await page.goto(`${FAMILY_ORIGIN}/family/doctor-notes`, {
      waitUntil: 'domcontentloaded',
    });
    expect(res?.status()).toBe(404);

    // 2. Sidebar không còn "Lời dặn của bác sĩ"
    await page.goto(`${FAMILY_ORIGIN}/family/telemedicine?encounterId=${encounterId}`, {
      waitUntil: 'domcontentloaded',
    });
    await expect(
      page.getByText(/Buổi Tư vấn Video đã kết thúc/i),
    ).toBeVisible({ timeout: 15_000 });
    await expect(page.locator('a[href="/family/doctor-notes"]')).toHaveCount(0);

    // 3. Tab Kết quả hiển thị cả Lời dặn lẫn Đơn thuốc chính thức
    const resultTab = page.getByRole('tab', { name: /Kết quả/i });
    await resultTab.click();
    await expect(
      page.getByText('Viêm họng cấp nhẹ, theo dõi tại nhà'),
    ).toBeVisible({ timeout: 10_000 });
    await expect(page.getByText(/Đơn thuốc chính thức/i)).toBeVisible();
    await expect(page.getByText('Đơn thuốc đã kê')).toBeVisible();
    await expect(page.getByText(/FMD-/)).toHaveCount(0);

    await highlightRedBoxes(page, [
      {
        locator: page.getByText(/Đơn thuốc chính thức/i).locator('..').locator('..'),
        label: '5a. Don thuoc chinh thuc ngay trong tab Ket qua',
      },
      {
        locator: page.getByRole('link', { name: /Xem trong Sổ khám bệnh/i }),
        label: '5b. Dieu huong ve So kham benh',
      },
    ]);
    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, '05-family-unified-result-and-sidebar.png'),
      fullPage: false,
    });

    await context.close();
  });
});
