import { expect, test, type Locator, type Page } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';

const SCREENSHOT_DIR = path.resolve(
  process.cwd(),
  'e2e/screenshots/unified-ehr-timeline-all-portals',
);
fs.mkdirSync(SCREENSHOT_DIR, { recursive: true });

const API_BASE = process.env.E2E_API_URL || 'http://127.0.0.1:4000';
const FAMILY_ORIGIN = process.env.E2E_FAMILY_ORIGIN || 'http://localhost:3000';
const DOCTOR_ORIGIN = process.env.E2E_DOCTOR_ORIGIN || 'http://bacsi.localhost:3000';
const FACILITY_ORIGIN = process.env.E2E_FACILITY_ORIGIN || 'http://csyt.localhost:3000';

const PASSWORD = process.env.E2E_PASSWORD || 'Famidoc@123';
const FAMILY_EMAIL = 'hungpxhe186353@gmail.com';
const DOCTOR_EMAIL = 'doctor_7@famidoc.vn';
const FACILITY_EMAIL = 'facility_1@famidoc.vn';

const CONTRACT_ID = '13221a20-669d-4ba9-af33-82e086a10c68';
const PATIENT_ID = '0433b7ea-aba4-4dd2-8e02-7dd92b7e8783';
const FACILITY_ENCOUNTER_ID = 'f553cab3-88e5-40fe-b18f-10c640b3fad9';

async function loginAs(
  page: Page,
  origin: string,
  email: string,
  expectedRole: 'FAMILY_REP' | 'DOCTOR' | 'HEALTHCARE_FACILITY',
) {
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

test.describe('Unified EHR Timeline across Family, Doctor & Facility', () => {
  test.setTimeout(90_000);

  test('1. Gia đình: click trực tiếp card trên Dòng thời gian mở modal chi tiết 3 tab', async ({
    page,
  }) => {
    await loginAs(page, FAMILY_ORIGIN, FAMILY_EMAIL, 'FAMILY_REP');
    await page.goto(`${FAMILY_ORIGIN}/family/medical-book`, {
      waitUntil: 'domcontentloaded',
    });

    const timelineBtn = page.getByRole('button', { name: 'Dòng thời gian' });
    await expect(timelineBtn).toBeVisible({ timeout: 20_000 });
    await timelineBtn.click();

    const timelineList = page.getByRole('list', { name: 'Dòng thời gian sổ khám' });
    await expect(timelineList).toBeVisible({ timeout: 15_000 });

    const firstCard = timelineList.locator('li div[role="button"]').first();
    await expect(firstCard).toBeVisible({ timeout: 10_000 });
    await firstCard.click();

    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible({ timeout: 10_000 });
    await expect(dialog.getByRole('button', { name: 'Lâm sàng' })).toBeVisible({
      timeout: 15_000,
    });
    await expect(dialog.getByRole('button', { name: 'Đơn thuốc' })).toBeVisible();
    await expect(dialog.getByRole('button', { name: 'Phiếu chỉ định' })).toBeVisible();

    await highlightRedBoxes(page, [
      { locator: dialog, label: 'Gia đình: click card mở modal 3 tab đầy đủ' },
    ]);
    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, '01-family-timeline-card-click-modal.png'),
    });
  });

  test('2. Bác sĩ: click node Đơn thuốc mở SharedEhrDetailModal 3 tab (đủ mẫu Bạch Mai, ẩn mã FMD-...)', async ({
    page,
  }) => {
    await loginAs(page, DOCTOR_ORIGIN, DOCTOR_EMAIL, 'DOCTOR');
    await page.goto(
      `${DOCTOR_ORIGIN}/doctor/families/${CONTRACT_ID}/members/${PATIENT_ID}`,
      { waitUntil: 'domcontentloaded' },
    );

    const timelineList = page.getByRole('list', {
      name: 'Dòng thời gian hồ sơ sức khỏe',
    });
    await expect(timelineList).toBeVisible({ timeout: 20_000 });
    await expect(timelineList).not.toContainText(/Mã đơn\s+FMD-/i);

    const homeVisitCard = timelineList
      .locator('li div[role="button"]', { hasText: 'Khám tại nhà' })
      .first();
    const targetCard =
      (await homeVisitCard.count()) > 0
        ? homeVisitCard
        : timelineList.locator('li div[role="button"]').first();
    await expect(targetCard).toBeVisible({ timeout: 10_000 });
    await targetCard.click();

    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible({ timeout: 10_000 });
    await expect(dialog.getByRole('button', { name: 'Lâm sàng' })).toBeVisible({
      timeout: 15_000,
    });
    await expect(dialog.getByRole('button', { name: 'Đơn thuốc' })).toBeVisible();
    await expect(dialog.getByRole('button', { name: 'Phiếu chỉ định' })).toBeVisible();
    await dialog.getByRole('button', { name: 'Đơn thuốc' }).click();
    await expect(dialog).not.toContainText(/FMD-[0-9a-f-]{8,}/i);
    await expect(
      dialog.getByRole('button', { name: /Cập nhật tình trạng & Nộp kết quả khám/i }),
    ).toHaveCount(0);

    await highlightRedBoxes(page, [
      {
        locator: dialog,
        label: 'Bác sĩ: SharedEhrDetailModal 3 tab + ẩn mã FMD-...',
      },
    ]);
    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, '02-doctor-ehr-shared-3tab-modal.png'),
    });
  });

  test('3. Cơ sở y tế: từ /facility/encounters/[id] bấm "Hồ sơ EHR" sang dòng thời gian & mở modal 3 tab chỉ đọc', async ({
    page,
  }) => {
    await loginAs(page, FACILITY_ORIGIN, FACILITY_EMAIL, 'HEALTHCARE_FACILITY');
    await page.goto(
      `${FACILITY_ORIGIN}/facility/encounters/${FACILITY_ENCOUNTER_ID}`,
      { waitUntil: 'domcontentloaded' },
    );

    const ehrLink = page.getByRole('link', { name: 'Hồ sơ EHR' }).first();
    await expect(ehrLink).toBeVisible({ timeout: 20_000 });

    await highlightRedBoxes(page, [
      { locator: ehrLink, label: 'CSYT: Nút mở Hồ sơ EHR thành viên' },
    ]);
    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, '03-facility-encounter-ehr-link.png'),
    });

    await ehrLink.click();
    await page.waitForURL(/\/facility\/families\/.+\/members\/.+/, {
      timeout: 15_000,
    });

    const timelineList = page.getByRole('list', {
      name: 'Dòng thời gian hồ sơ sức khỏe',
    });
    await expect(timelineList).toBeVisible({ timeout: 20_000 });

    const firstNode = timelineList
      .locator('li div[role="button"]', { hasText: 'Khám tại nhà' })
      .first();
    const targetNode =
      (await firstNode.count()) > 0
        ? firstNode
        : timelineList.locator('li div[role="button"]').first();
    await expect(targetNode).toBeVisible({ timeout: 10_000 });
    await targetNode.click();

    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible({ timeout: 10_000 });
    await expect(dialog.getByRole('button', { name: 'Lâm sàng' })).toBeVisible({
      timeout: 15_000,
    });
    await expect(dialog.getByRole('button', { name: 'Đơn thuốc' })).toBeVisible();
    await expect(dialog.getByRole('button', { name: 'Phiếu chỉ định' })).toBeVisible();
    await expect(dialog).not.toContainText(/FMD-[0-9a-f-]{8,}/i);
    await expect(
      dialog.getByRole('button', { name: /Cập nhật tình trạng & Nộp kết quả khám/i }),
    ).toHaveCount(0);

    await highlightRedBoxes(page, [
      {
        locator: dialog,
        label: 'CSYT: Modal chi tiết EHR 3 tab (chỉ đọc)',
      },
    ]);
    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, '04-facility-member-ehr-modal.png'),
    });
  });
});
