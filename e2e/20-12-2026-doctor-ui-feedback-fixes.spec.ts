import { expect, test, type Locator, type Page } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';

const SCREENSHOT_DIR = path.resolve(
  process.cwd(),
  'e2e/screenshots/doctor-ui-feedback-fixes',
);
fs.mkdirSync(SCREENSHOT_DIR, { recursive: true });

const API_BASE = process.env.E2E_API_URL || 'http://127.0.0.1:4000';
const DOCTOR_ORIGIN = process.env.E2E_DOCTOR_ORIGIN || 'http://bacsi.localhost:3000';
const PASSWORD = process.env.E2E_PASSWORD || 'Famidoc@123';

const VERIFICATION_DOCTOR_EMAIL = 'doctor_32@famidoc.vn';
const ENCOUNTERS_DOCTOR_EMAIL = 'doctor_19@famidoc.vn';
const TELEMED_DOCTOR_EMAIL = 'doctor_7@famidoc.vn';
const EHR_DOCTOR_EMAIL = 'doctor_7@famidoc.vn';

const HOME_VISIT_ENCOUNTER_ID = '8cd1dd4a-1edd-4ca8-b714-8ba4175d46bf';
const TELEMED_ENCOUNTER_ID = '2283de0c-9de5-4783-9e5a-d84f568db3f4';
const EHR_URL =
  '/doctor/families/13221a20-669d-4ba9-af33-82e086a10c68/members/0433b7ea-aba4-4dd2-8e02-7dd92b7e8783';

async function loginAsDoctor(page: Page, email: string): Promise<string> {
  const loginRes = await page.request.post(`${API_BASE}/api/v1/auth/login`, {
    data: { email, password: PASSWORD },
  });
  expect(loginRes.ok(), `Login failed for ${email}: ${loginRes.status()}`).toBeTruthy();
  const json = await loginRes.json();
  const payload = json?.data ?? json;
  const token: string = payload?.accessToken ?? payload?.token ?? '';
  const user = payload?.user ?? { id: 'e2e-doctor', email, role: 'DOCTOR' };
  const cookieDomain = new URL(DOCTOR_ORIGIN).hostname;

  await page.context().addCookies([
    { name: 'famidoc_role', value: 'DOCTOR', domain: cookieDomain, path: '/' },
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
    { r: 'DOCTOR', t: token, u: user },
  );

  return token;
}

async function highlightRedBoxes(
  page: Page,
  targets: Array<{ locator: Locator; label?: string }>,
) {
  const boxes: Array<{
    x: number;
    y: number;
    width: number;
    height: number;
    label?: string;
  }> = [];

  for (const item of targets) {
    const count = await item.locator.count();
    if (count === 0) continue;
    const el = item.locator.first();
    await el.scrollIntoViewIfNeeded().catch(() => {});
    const box = await el.boundingBox();
    if (box && box.width > 0 && box.height > 0) {
      boxes.push({ ...box, label: item.label });
    }
  }

  await page.evaluate((rects) => {
    const existing = document.getElementById('e2e-red-overlay');
    if (existing) existing.remove();
    const root = document.createElement('div');
    root.id = 'e2e-red-overlay';
    root.style.position = 'fixed';
    root.style.inset = '0';
    root.style.pointerEvents = 'none';
    root.style.zIndex = '999999';

    for (const r of rects) {
      const box = document.createElement('div');
      box.style.position = 'fixed';
      box.style.left = `${Math.max(0, r.x - 4)}px`;
      box.style.top = `${Math.max(0, r.y - 4)}px`;
      box.style.width = `${r.width + 8}px`;
      box.style.height = `${r.height + 8}px`;
      box.style.border = '3px solid #ef4444';
      box.style.borderRadius = '8px';
      box.style.boxShadow = '0 0 0 2px rgba(239,68,68,0.22)';
      root.appendChild(box);

      if (r.label) {
        const tag = document.createElement('div');
        tag.textContent = r.label;
        tag.style.position = 'fixed';
        tag.style.left = `${Math.max(0, r.x - 4)}px`;
        tag.style.top = `${Math.max(4, r.y - 26)}px`;
        tag.style.background = '#ef4444';
        tag.style.color = '#ffffff';
        tag.style.fontSize = '11px';
        tag.style.fontWeight = '700';
        tag.style.padding = '2px 7px';
        tag.style.borderRadius = '4px';
        tag.style.fontFamily = 'sans-serif';
        root.appendChild(tag);
      }
    }
    document.body.appendChild(root);
  }, boxes);
}

test.describe('Doctor UI Feedback Fixes E2E', () => {
  test.setTimeout(90_000);

  test('#1 & #2: /doctor/verification nạp Học hàm/Học vị và hiện tên bác sĩ trong modal xác nhận', async ({
    page,
  }) => {
    await loginAsDoctor(page, VERIFICATION_DOCTOR_EMAIL);
    await page.goto(`${DOCTOR_ORIGIN}/doctor/verification`, {
      waitUntil: 'domcontentloaded',
    });

    const titleSelect = page.getByLabel(/Học hàm \/ Học vị/i);
    await expect(titleSelect).toBeVisible({ timeout: 20_000 });
    await expect(titleSelect).not.toHaveValue('');

    await highlightRedBoxes(page, [
      { locator: titleSelect, label: '#1 Đã nạp Học hàm / Học vị' },
    ]);
    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, '01-verification-academic-title.png'),
    });

    // Đảm bảo profile có đủ 3 giấy tờ khi mở form revision trên /doctor/profile để bấm "Gửi yêu cầu duyệt" mở modal xác nhận #2
    await page.route('**/api/v1/doctors/me*', async (route) => {
      if (route.request().method() === 'GET') {
        const res = await route.fetch();
        const body = await res.json();
        const doc = body?.data ?? body;
        if (doc && typeof doc === 'object') {
          const existing = Array.isArray(doc.credentials) ? doc.credentials : [];
          const byType = new Set(existing.map((c: { credentialType?: string }) => c.credentialType));
          const extra: unknown[] = [];
          if (!byType.has('DEGREE')) {
            extra.push({
              id: 'e2e-deg',
              credentialType: 'DEGREE',
              certificateNumber: 'QH-2018/123456',
              issuingAuthority: 'Đại học Y Hà Nội',
              issueDate: '2018-06-15',
              files: [{ id: 'f-deg', fileName: 'bang.pdf', mimeType: 'application/pdf', size: 1024, uploadedAt: '2026-01-01', fileUrl: '/bang.pdf' }],
            });
          }
          if (!byType.has('FAMILY_MEDICINE_CERT')) {
            extra.push({
              id: 'e2e-fmc',
              credentialType: 'FAMILY_MEDICINE_CERT',
              certificateNumber: '125/2020/CC-YHGD',
              issuingAuthority: 'Đại học Y Hà Nội',
              issueDate: '2020-08-20',
              files: [{ id: 'f-fmc', fileName: 'yhgd.pdf', mimeType: 'application/pdf', size: 1024, uploadedAt: '2026-01-01', fileUrl: '/yhgd.pdf' }],
            });
          }
          doc.credentials = [...existing, ...extra];
        }
        await route.fulfill({ json: body?.data ? { ...body, data: doc } : doc });
        return;
      }
      await route.continue();
    });

    // Chuyển sang /doctor/profile -> bấm "Yêu cầu chỉnh sửa" để mở DoctorVerificationView mode="revision" và mở SubmissionConfirmDialog kiểm chứng #2
    await page.goto(`${DOCTOR_ORIGIN}/doctor/profile`, {
      waitUntil: 'domcontentloaded',
    });
    const openRevisionBtn = page.getByRole('button', { name: /Yêu cầu chỉnh sửa/i });
    await expect(openRevisionBtn).toBeVisible({ timeout: 20_000 });
    await openRevisionBtn.click();

    const revisionBtn = page.getByRole('button', { name: /Gửi yêu cầu duyệt/i });
    await expect(revisionBtn).toBeVisible({ timeout: 15_000 });
    await revisionBtn.click();

    const dialog = page.getByRole('alertdialog');
    await expect(dialog).toBeVisible({ timeout: 10_000 });
    const doctorRow = dialog.locator('dl > div').first();
    await expect(doctorRow).toContainText('Trần Hoàng Thành');
    await expect(doctorRow).not.toContainText('—');

    await highlightRedBoxes(page, [
      { locator: doctorRow, label: '#2 Tên bác sĩ trong modal' },
    ]);
    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, '02-verification-confirm-modal-doctor-name.png'),
    });
  });

  test('#3 & #4: /doctor hiển thị "ĐANG DIỄN RA" (không ACTIVE) và nút "Mở sổ khám", /doctor/timetable hiển thị "Mở sổ khám"', async ({
    page,
  }) => {
    await loginAsDoctor(page, ENCOUNTERS_DOCTOR_EMAIL);

    const nowVn = new Date();
    const todayVn = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Ho_Chi_Minh',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(nowVn);
    const timeVn = new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Asia/Ho_Chi_Minh',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false,
    }).format(nowVn);

    await page.route('**/api/v1/encounters/timetable/doctor*', async (route) => {
      if (route.request().method() === 'GET') {
        try {
          const res = await route.fetch();
          const body = await res.json();
          const sampleEnc = {
            id: 'e2e-active-today',
            encounterType: 'HOME_VISIT',
            encounterStatus: 'CONFIRMED',
            scheduledDate: todayVn,
            scheduledTime: timeVn,
            familyConfirmedArrivalAt: new Date().toISOString(),
            patient: { id: 'p-e2e', fullName: 'Nguyễn Văn An (Hôm nay)' },
            contract: { careGroupName: 'Gia đình mẫu' },
          };

          if (body?.data && Array.isArray(body.data.data)) {
            await route.fulfill({
              json: { ...body, data: { ...body.data, data: [sampleEnc, ...body.data.data] } },
            });
          } else if (Array.isArray(body?.data)) {
            await route.fulfill({
              json: { ...body, data: [sampleEnc, ...body.data] },
            });
          } else if (Array.isArray(body)) {
            await route.fulfill({ json: [sampleEnc, ...body] });
          } else {
            await route.fulfill({ json: { data: [sampleEnc], pagination: { page: 1, pageSize: 50, totalItems: 1, totalPages: 1 } } });
          }
        } catch {
          // Ignore disposed response during page navigation
        }
        return;
      }
      await route.continue();
    });

    await page.goto(`${DOCTOR_ORIGIN}/doctor`, { waitUntil: 'domcontentloaded' });
    const badge = page.getByText('ĐANG DIỄN RA', { exact: true }).first();
    const openLink = page.getByRole('link', { name: 'Mở sổ khám' }).first();

    await expect(badge).toBeVisible({ timeout: 20_000 });
    await expect(page.getByText(/ĐANG DIỄN RA \(ACTIVE\)/i)).toHaveCount(0);
    await expect(openLink).toBeVisible();

    await highlightRedBoxes(page, [
      { locator: badge, label: '#4 Bỏ (ACTIVE)' },
      { locator: openLink, label: '#3 Mở sổ khám' },
    ]);
    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, '03-doctor-dashboard-labels.png'),
    });

    // Kiểm tra thêm /doctor/timetable
    await page.goto(`${DOCTOR_ORIGIN}/doctor/timetable`, { waitUntil: 'domcontentloaded' });
    await expect(page.getByText(/Mở Workspace Ca khám/i)).toHaveCount(0);
    const timetableCard = page
      .getByRole('button', { name: /Nguyễn Văn An \(Hôm nay\)/i })
      .first();
    await expect(timetableCard).toBeVisible({ timeout: 15_000 });
    await timetableCard.click();

    const ttOpenLink = page.getByRole('link', { name: 'Mở sổ khám' }).first();
    await expect(ttOpenLink).toBeVisible({ timeout: 10_000 });
    await highlightRedBoxes(page, [
      { locator: ttOpenLink, label: '#3 Mở sổ khám (Timetable)' },
    ]);
    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, '04-doctor-timetable-open-book.png'),
    });
  });

  test('#5: /doctor/encounters khối Thuốc # 1 có dấu * bắt buộc và validation realtime', async ({
    page,
  }) => {
    await loginAsDoctor(page, ENCOUNTERS_DOCTOR_EMAIL);

    const todayVn = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Ho_Chi_Minh',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(new Date());

    await page.route(`**/api/v1/encounters/${HOME_VISIT_ENCOUNTER_ID}**`, async (route) => {
      if (route.request().method() === 'GET') {
        const res = await route.fetch();
        const body = await res.json();
        const enc = body?.data ?? body;
        if (enc && typeof enc === 'object') {
          enc.scheduledDate = todayVn;
          enc.encounterStatus = 'CONFIRMED';
          enc.familyConfirmedArrivalAt = enc.familyConfirmedArrivalAt || new Date().toISOString();
          enc.familyConfirmedAt = enc.familyConfirmedAt || new Date().toISOString();
          const members = enc.contract?.familyUnit?.members ?? enc.contract?.members?.map((m: { patient?: unknown }) => m.patient).filter(Boolean) ?? [];
          if (Array.isArray(enc.participants) && enc.participants.length > 0) {
            enc.participants = enc.participants.map((p: Record<string, unknown>) => ({
              ...p,
              attendanceStatus: 'PRESENT',
            }));
          } else if (Array.isArray(members) && members.length > 0) {
            enc.participants = members.map((m: { id: string }) => ({
              id: `local-${m.id}`,
              patientId: m.id,
              attendanceStatus: 'PRESENT',
            }));
          }
        }
        await route.fulfill({ json: body?.data ? { ...body, data: enc } : enc });
        return;
      }
      await route.continue();
    });

    await page.goto(
      `${DOCTOR_ORIGIN}/doctor/encounters?encounterId=${HOME_VISIT_ENCOUNTER_ID}`,
      { waitUntil: 'domcontentloaded' },
    );

    const examBtn = page.getByRole('button', { name: /^Khám$/i }).first();
    await expect(examBtn).toBeEnabled({ timeout: 20_000 });
    await examBtn.click();

    const rxToggle = page.getByRole('checkbox', { name: /Kê đơn thuốc/i });
    await expect(rxToggle).toBeVisible({ timeout: 15_000 });
    if (!(await rxToggle.isChecked())) {
      await rxToggle.check();
    }

    const strengthInput = page.locator('#rx-0-strength');
    const unitInput = page.locator('#rx-0-unit');
    if (!(await strengthInput.isVisible().catch(() => false))) {
      await page.getByRole('button', { name: 'Thêm thuốc' }).click();
    }
    await expect(strengthInput).toBeVisible({ timeout: 10_000 });

    await strengthInput.focus();
    await strengthInput.blur();
    await unitInput.focus();
    await unitInput.blur();

    await expect(page.getByText('Vui lòng nhập hàm lượng.')).toBeVisible();
    await expect(page.getByText('Vui lòng nhập đơn vị.')).toBeVisible();

    const drugCard = page.locator('div.rounded-xl.border', { hasText: 'Thuốc #1' }).first();
    await highlightRedBoxes(page, [
      { locator: drugCard, label: '#5 Dấu * & Validation realtime' },
    ]);
    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, '05-encounters-prescription-required-realtime.png'),
    });
  });

  test('#7: /doctor/telemedicine bỏ dấu * bắt buộc ở "Tình trạng / bệnh ghi nhận"', async ({
    page,
  }) => {
    await loginAsDoctor(page, TELEMED_DOCTOR_EMAIL);
    await page.goto(
      `${DOCTOR_ORIGIN}/doctor/telemedicine?encounterId=${TELEMED_ENCOUNTER_ID}`,
      { waitUntil: 'domcontentloaded' },
    );

    const noteLabel = page.locator('label[for="note-conditionSummary"]');
    await expect(noteLabel).toBeVisible({ timeout: 20_000 });
    await expect(noteLabel).toHaveText('Tình trạng / bệnh ghi nhận');
    await expect(noteLabel).not.toContainText('*');

    const fieldBox = page.locator('div', { has: noteLabel }).first();
    await highlightRedBoxes(page, [
      { locator: fieldBox, label: '#7 Không còn dấu * bắt buộc' },
    ]);
    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, '06-telemedicine-consult-note-optional.png'),
    });
  });

  test('#8: /doctor/families/.../members/... ấn vào node Hồ sơ mở modal xem luôn', async ({
    page,
  }) => {
    await loginAsDoctor(page, EHR_DOCTOR_EMAIL);
    await page.goto(`${DOCTOR_ORIGIN}${EHR_URL}`, {
      waitUntil: 'domcontentloaded',
    });

    const timelineList = page.getByRole('list', {
      name: 'Dòng thời gian hồ sơ sức khỏe',
    });
    await expect(timelineList).toBeVisible({ timeout: 20_000 });
    await expect(timelineList).not.toContainText(/Mã đơn\s+FMD-/i);

    const firstNodeCard = timelineList.locator('li div[role="button"]').first();
    await expect(firstNodeCard).toBeVisible({ timeout: 10_000 });
    await firstNodeCard.click();

    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible({ timeout: 10_000 });
    await expect(dialog.locator('.animate-pulse')).toHaveCount(0, { timeout: 15_000 });
    await expect(dialog).not.toContainText(/FMD-[0-9a-f-]{8,}/i);

    await highlightRedBoxes(page, [
      { locator: dialog, label: '#8 Modal chi tiết node Hồ sơ (đã tải đủ nội dung)' },
    ]);
    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, '07-member-ehr-timeline-modal.png'),
    });
  });
});
