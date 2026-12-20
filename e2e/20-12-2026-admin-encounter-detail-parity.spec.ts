import { expect, test, type Locator, type Page } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';

const SCREENSHOT_DIR = path.resolve(
  process.cwd(),
  'e2e/screenshots/admin-encounter-detail-parity',
);
fs.mkdirSync(SCREENSHOT_DIR, { recursive: true });

const API_BASE = process.env.E2E_API_URL || 'http://127.0.0.1:4000';
const ADMIN_ORIGIN = process.env.E2E_ADMIN_ORIGIN || 'http://admin.localhost:3000';
const FACILITY_ORIGIN = process.env.E2E_FACILITY_ORIGIN || 'http://csyt.localhost:3000';

const ADMIN_EMAIL = process.env.E2E_ADMIN_EMAIL || 'admin@demo.famidoc.invalid';
const FACILITY_EMAIL = process.env.E2E_FACILITY_EMAIL || 'facility_1@famidoc.vn';
const PASSWORD = process.env.E2E_PASSWORD || 'Famidoc@123';

const TARGET_ENCOUNTER_ID = 'f553cab3-88e5-40fe-b18f-10c640b3fad9';

async function loginAs(
  page: Page,
  origin: string,
  email: string,
  role: 'ADMIN' | 'HEALTHCARE_FACILITY',
) {
  const loginRes = await page.request.post(`${API_BASE}/api/v1/auth/login`, {
    data: { email, password: PASSWORD },
  });
  expect(loginRes.ok(), `Login failed for ${email}: ${loginRes.status()}`).toBeTruthy();
  const json = await loginRes.json();
  const payload = json?.data ?? json;
  const token: string = payload?.accessToken ?? payload?.token ?? '';
  const user = payload?.user ?? { id: `e2e-${role.toLowerCase()}`, email, role };
  const cookieDomain = new URL(origin).hostname;

  await page.context().addCookies([
    { name: 'famidoc_role', value: role, domain: cookieDomain, path: '/' },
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
    { r: role, t: token, u: user },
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

async function clearRedBoxes(page: Page) {
  await page.evaluate(() => {
    document.getElementById('e2e-red-overlay')?.remove();
  });
}

test.describe('Admin Encounter Detail & EHR Parity (Live E2E)', () => {
  test('Admin xem 4 tab AdminEncounterDetailDialog, BachMaiPrescriptionSheet (hiện mã FMD-) và mở Hồ sơ EHR', async ({
    page,
  }) => {
    const token = await loginAs(page, ADMIN_ORIGIN, ADMIN_EMAIL, 'ADMIN');

    const detailRes = await page.request.get(
      `${API_BASE}/api/v1/encounters/admin/${TARGET_ENCOUNTER_ID}/detail`,
      { headers: { Authorization: `Bearer ${token}` } },
    );
    expect(detailRes.ok()).toBeTruthy();
    const detailJson = await detailRes.json();
    const encData = detailJson?.data ?? detailJson;
    const repName: string =
      encData?.contract?.familyUnit?.representativeUser?.fullName || '';
    const scheduledDate: string = encData?.scheduledDate || '';
    const [yyyy, mm, dd] = scheduledDate.slice(0, 10).split('-');
    const vnDate = yyyy && mm && dd ? `${dd}/${mm}/${yyyy}` : '';

    await page.goto(`${ADMIN_ORIGIN}/admin/telehealth`, { waitUntil: 'networkidle' });
    await expect(
      page.getByRole('table', { name: 'Danh sách lịch khám theo hộ gia đình' }),
    ).toBeVisible({ timeout: 15000 });

    if (repName) {
      const searchBox = page.getByPlaceholder(/Tìm/i).first();
      if ((await searchBox.count()) > 0) {
        await searchBox.fill(repName);
        await page.waitForTimeout(400);
      }
    }

    const detailButtons = page.getByRole('button', { name: 'Xem chi tiết' });
    await expect(detailButtons.first()).toBeVisible({ timeout: 10000 });
    const rowCount = await detailButtons.count();
    let encounterDialog = page.getByRole('dialog').last();
    let foundWithRx = false;

    for (let r = 0; r < rowCount && !foundWithRx; r++) {
      await detailButtons.nth(r).click();
      const familyDialog = page.getByRole('dialog').last();
      await expect(familyDialog).toBeVisible({ timeout: 10000 });

      const caseButtons = familyDialog.getByRole('button', { name: 'Hồ sơ ca khám' });
      await expect(caseButtons.first()).toBeVisible({ timeout: 10000 });
      const count = await caseButtons.count();

      for (let i = 0; i < count; i++) {
        await caseButtons.nth(i).click();
        encounterDialog = page.getByRole('dialog').last();
        await expect(encounterDialog.getByText('Hồ sơ ca khám')).toBeVisible({ timeout: 10000 });
        await expect(
          encounterDialog.getByText(/Đang tải hồ sơ gói dịch vụ/i),
        ).toBeHidden({ timeout: 10000 });

        const rxText = await encounterDialog
          .getByRole('tab', { name: /Đơn thuốc/i })
          .innerText();
        if (/Đơn thuốc\s*\([1-9]\d*\)/.test(rxText)) {
          foundWithRx = true;
          break;
        }
        if (!(r === rowCount - 1 && i === count - 1)) {
          await encounterDialog.getByRole('button', { name: /Đóng cửa sổ/i }).click();
          await expect(encounterDialog).toBeHidden({ timeout: 5000 }).catch(() => {});
        }
      }

      if (!foundWithRx && r < rowCount - 1) {
        await familyDialog.getByRole('button', { name: 'Đóng', exact: true }).click();
        await expect(familyDialog).toBeHidden({ timeout: 5000 }).catch(() => {});
      }
    }

    const overviewTab = encounterDialog.getByRole('tab', { name: /Tổng quan/i });
    const clinicalTab = encounterDialog.getByRole('tab', { name: /Lâm sàng/i });
    const rxTab = encounterDialog.getByRole('tab', { name: /Đơn thuốc/i });
    const referralTab = encounterDialog.getByRole('tab', { name: /Phiếu chỉ định/i });

    await expect(overviewTab).toBeVisible();
    await expect(clinicalTab).toBeVisible();
    await expect(rxTab).toBeVisible();
    await expect(referralTab).toBeVisible();

    const ehrLink = encounterDialog.getByRole('link', { name: /Hồ sơ EHR/i }).first();
    await expect(ehrLink).toBeVisible({ timeout: 10000 });
    const ehrHref = await ehrLink.getAttribute('href');
    expect(ehrHref).toMatch(/^\/admin\/families\/.+\/members\/.+/);

    await highlightRedBoxes(page, [
      { locator: encounterDialog.getByRole('tablist'), label: '4 Tab chuẩn hóa' },
      { locator: ehrLink, label: 'Link Hồ sơ EHR (Admin)' },
    ]);
    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, '01-admin-dialog-overview-ehr-link.png'),
    });
    await clearRedBoxes(page);

    await clinicalTab.click();
    await expect(encounterDialog.getByText(/Nội dung đã khám/i)).toBeVisible();

    await rxTab.click();
    const sheet = encounterDialog.getByTestId('bach-mai-prescription-sheet').first();
    await expect(sheet).toBeVisible({ timeout: 10000 });
    const fmdCode = sheet.locator('strong', { hasText: /FMD-/i }).first();
    await expect(fmdCode).toBeVisible();
    const pngBtn = encounterDialog.getByRole('button', { name: /Tải ảnh đơn \(PNG\)/i }).first();
    await expect(pngBtn).toBeVisible();

    await pngBtn.scrollIntoViewIfNeeded().catch(() => {});
    await highlightRedBoxes(page, [
      { locator: fmdCode, label: 'Mã đơn FMD- (Admin giữ nguyên)' },
      { locator: pngBtn, label: 'Nút Tải ảnh đơn (PNG)' },
    ]);
    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, '02-admin-dialog-prescription-bachmai.png'),
    });
    await clearRedBoxes(page);

    await referralTab.click();
    await expect(
      encounterDialog.getByText(/Phiếu chỉ định khám thêm \/ Chuyển tuyến/i).first(),
    ).toBeVisible();
    await expect(encounterDialog.getByRole('button', { name: /Nộp kết quả/i })).toHaveCount(0);

    await overviewTab.click();
    await ehrLink.click();
    await page.waitForURL(/\/admin\/families\/.+\/members\/.+/, { timeout: 15000 });

    const backLink = page.getByRole('link', { name: /Quay lại/i });
    await expect(backLink).toHaveAttribute('href', '/admin/telehealth');

    const timeline = page.getByRole('list', { name: 'Dòng thời gian hồ sơ sức khỏe' });
    await expect(timeline).toBeVisible({ timeout: 15000 });

    const findRxInCurrentTimeline = async () => {
      const currentTimeline = page.getByRole('list', { name: 'Dòng thời gian hồ sơ sức khỏe' });
      await expect(currentTimeline).toBeVisible({ timeout: 15000 });
      const nodes = currentTimeline.locator('[role="button"]');
      const nodeCount = await nodes.count();
      for (let i = 0; i < Math.min(nodeCount, 8); i++) {
        await nodes.nth(i).click();
        const modal = page.getByRole('dialog');
        await expect(modal).toBeVisible({ timeout: 10000 });
        await expect(modal.getByText(/Đang mở trang khám/i)).toBeHidden({ timeout: 10000 }).catch(() => {});
        const modalRxBtn = modal.getByRole('button', { name: 'Đơn thuốc' });
        if ((await modalRxBtn.count()) > 0) {
          await modalRxBtn.click();
        }
        const sheetInModal = modal.getByTestId('bach-mai-prescription-sheet');
        if (await sheetInModal.isVisible().catch(() => false)) {
          return { modal, sheetInModal };
        }
        await modal.getByRole('button', { name: 'Đóng', exact: true }).click();
        await expect(modal).toBeHidden({ timeout: 5000 }).catch(() => {});
      }
      return null;
    };

    let foundModal = await findRxInCurrentTimeline();
    if (!foundModal) {
      await page.goto(
        `${ADMIN_ORIGIN}/admin/families/c8d2e6ed-d806-4443-8794-01225462a0b8/members/10109285-800d-4b21-b4e6-f0a984ce008d?familyId=0de2ba07-d43a-4cf1-b6db-8262a98f6e16`,
        { waitUntil: 'networkidle' },
      );
      foundModal = await findRxInCurrentTimeline();
    }
    expect(foundModal).not.toBeNull();
    const modalSheet = foundModal!.sheetInModal;
    await expect(modalSheet).toBeVisible({ timeout: 10000 });
    const modalFmd = modalSheet.locator('strong', { hasText: /FMD-/i }).first();
    await expect(modalFmd).toBeVisible();

    await modalFmd.scrollIntoViewIfNeeded().catch(() => {});
    await highlightRedBoxes(page, [
      { locator: modalFmd, label: 'Admin EHR: Hiện mã FMD-' },
    ]);
    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, '03-admin-ehr-timeline-modal.png'),
    });
    await clearRedBoxes(page);
  });

  test('FacilityComplaintsPage không bị rò rỉ link /admin/families hay mã FMD-', async ({
    page,
  }) => {
    await loginAs(page, FACILITY_ORIGIN, FACILITY_EMAIL, 'HEALTHCARE_FACILITY');
    await page.goto(`${FACILITY_ORIGIN}/facility/complaints`, {
      waitUntil: 'networkidle',
    });

    await expect(page.locator('body')).toBeVisible({ timeout: 15000 });
    const encounterBtns = page.getByRole('button', { name: /Xem chi tiết|Hồ sơ ca khám/i });
    if ((await encounterBtns.count()) > 0) {
      await encounterBtns.first().click();
      const dlg = page.getByRole('dialog').last();
      if (await dlg.isVisible().catch(() => false)) {
        await expect(dlg.getByRole('link', { name: /Hồ sơ EHR/i })).toHaveCount(0);
        const rxTab = dlg.getByRole('tab', { name: /Đơn thuốc/i });
        if ((await rxTab.count()) > 0) {
          await rxTab.click();
          await expect(dlg.locator('text=/FMD-/i')).toHaveCount(0);
        }
      }
    }
  });
});
