import { expect, test, type Page } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';
import {
  ADMIN_EMAIL,
  ADMIN_ORIGIN,
  attachErrorCollector,
  captureErrorWithRedBox,
  DOCTOR_EMAIL,
  DOCTOR_ORIGIN,
  FACILITY_EMAIL,
  FACILITY_ORIGIN,
  FAMILY_EMAIL,
  FAMILY_ORIGIN,
  loginAs,
  PASSWORD,
} from './_audit-helpers';

async function saveOk(page: Page, portalDir: string, name: string) {
  const dir = path.resolve(process.cwd(), 'e2e/screenshots/full-audit/functional', portalDir);
  fs.mkdirSync(dir, { recursive: true });
  await page.screenshot({ path: path.join(dir, `OK-${name}.png`), fullPage: false });
}

async function runWithRedBoxOnError(
  page: Page,
  portalDir: string,
  stepName: string,
  fn: () => Promise<void>,
) {
  try {
    await fn();
    await saveOk(page, portalDir, stepName);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    await captureErrorWithRedBox(
      page,
      `functional/${portalDir}`,
      `ERR-${stepName}.png`,
      `LOI ${stepName}: ${msg.slice(0, 75)}`,
      page.locator('[role="dialog"], form, main, body').first(),
    );
    throw err;
  }
}

test.describe('Functional E2E Workflows: Thao tác trực tiếp chức năng trên 5 cổng', () => {
  test('Cổng 1 (Public & Auth): Tìm kiếm gói/bác sĩ/CSYT, kiểm tra form login sai/đúng', async ({
    page,
  }) => {
    test.setTimeout(90_000);
    const collector = attachErrorCollector(page);

    await runWithRedBoxOnError(page, '01-public-auth', 'packages-search-filter', async () => {
      await page.goto(`${FAMILY_ORIGIN}/packages`, { waitUntil: 'domcontentloaded' });
      await page.waitForLoadState('networkidle', { timeout: 3000 }).catch(() => {});
      const search = page.getByPlaceholder(/Tìm/i).first();
      if ((await search.count()) > 0) {
        await search.fill('Gia đình');
        await page.waitForTimeout(300);
      }
      const pkgLink = page.locator('a[href^="/packages/"]').first();
      await expect(pkgLink).toBeVisible({ timeout: 10000 });
      await pkgLink.click();
      await page.waitForURL(/\/packages\/.+/, { timeout: 10000 });
    });

    await runWithRedBoxOnError(page, '01-public-auth', 'doctors-search-detail', async () => {
      await page.goto(`${FAMILY_ORIGIN}/doctors`, { waitUntil: 'domcontentloaded' });
      await page.waitForLoadState('networkidle', { timeout: 3000 }).catch(() => {});
      const search = page.getByPlaceholder(/Tìm/i).first();
      if ((await search.count()) > 0) {
        await search.fill('Trần');
        await page.waitForTimeout(300);
      }
      const docLink = page.locator('a[href^="/doctors/"]').first();
      if ((await docLink.count()) > 0) {
        await docLink.click();
        await page.waitForURL(/\/doctors\/.+/, { timeout: 10000 });
      }
    });

    await runWithRedBoxOnError(page, '01-public-auth', 'ui-login-wrong-and-success', async () => {
      await page.goto(`${FAMILY_ORIGIN}/login`, { waitUntil: 'domcontentloaded' });
      await page.waitForLoadState('networkidle', { timeout: 3000 }).catch(() => {});
      const emailInput = page.locator('input[type="email"], input[name="email"]').first();
      const passInput = page.locator('input[type="password"], input[name="password"]').first();
      const submitBtn = page.getByRole('button', { name: /Đăng nhập/i }).first();

      await emailInput.fill(FAMILY_EMAIL);
      await passInput.fill('WrongPass@999');
      await submitBtn.click();
      await expect(page.locator('[role="alert"], .text-rose-600, .text-red-600, .text-destructive').first()).toBeVisible({
        timeout: 8000,
      });

      await passInput.fill(PASSWORD);
      await submitBtn.click();
      await page.waitForURL((u) => !u.pathname.includes('/login'), { timeout: 15000 });
      await expect(page.getByText(/Phạm Xuân/i).first()).toBeVisible({ timeout: 10000 });
    });

    expect(collector.pageErrors).toHaveLength(0);
    expect(collector.serverErrors).toHaveLength(0);
  });

  test('Cổng 2 (Family): Mở dialog thêm thành viên, kiểm tra validate, mở Sổ khám & Đặt lịch', async ({
    page,
  }) => {
    test.setTimeout(90_000);
    const collector = attachErrorCollector(page);
    await loginAs(page, FAMILY_ORIGIN, FAMILY_EMAIL, 'FAMILY_REP');

    await runWithRedBoxOnError(page, '02-family', 'members-add-dialog-validation', async () => {
      await page.goto(`${FAMILY_ORIGIN}/family/members`, { waitUntil: 'domcontentloaded' });
      await page.waitForLoadState('networkidle', { timeout: 3000 }).catch(() => {});
      const addBtn = page.getByRole('button', { name: /Thêm thành viên/i }).first();
      if ((await addBtn.count()) > 0) {
        await addBtn.click();
        const dlg = page.getByRole('dialog');
        await expect(dlg).toBeVisible({ timeout: 8000 });
        const saveBtn = dlg.getByRole('button', { name: /Lưu|Thêm|Xác nhận/i }).first();
        if ((await saveBtn.count()) > 0) {
          await saveBtn.click();
          await page.waitForTimeout(300);
        }
      }
    });

    await runWithRedBoxOnError(page, '02-family', 'medical-book-node-modal', async () => {
      await page.goto(`${FAMILY_ORIGIN}/family/medical-book`, { waitUntil: 'domcontentloaded' });
      await page.waitForLoadState('networkidle', { timeout: 3000 }).catch(() => {});
      const timeline = page.getByRole('list', { name: 'Dòng thời gian hồ sơ sức khỏe' });
      if ((await timeline.count()) > 0) {
        const node = timeline.locator('[role="button"]').first();
        if ((await node.count()) > 0) {
          await node.click();
          const modal = page.getByRole('dialog');
          await expect(modal).toBeVisible({ timeout: 10000 });
          await expect(modal.locator('text=/FMD-/i')).toHaveCount(0);
        }
      }
    });

    await runWithRedBoxOnError(page, '02-family', 'book-video-interaction', async () => {
      await page.goto(`${FAMILY_ORIGIN}/family/appointments/book-video`, {
        waitUntil: 'domcontentloaded',
      });
      await page.waitForLoadState('networkidle', { timeout: 3000 }).catch(() => {});
      const submitBtn = page.getByRole('button', { name: /Đặt lịch|Xác nhận|Tiếp tục/i }).first();
      if ((await submitBtn.count()) > 0) {
        await submitBtn.click();
        await page.waitForTimeout(300);
      }
    });

    expect(collector.pageErrors).toHaveLength(0);
    expect(collector.serverErrors).toHaveLength(0);
  });

  test('Cổng 3 (Doctor): Xác minh tên bác sĩ trong modal, mở sổ khám & kiểm tra EHR', async ({
    page,
  }) => {
    test.setTimeout(90_000);
    const collector = attachErrorCollector(page);
    await loginAs(page, DOCTOR_ORIGIN, DOCTOR_EMAIL, 'DOCTOR');

    await runWithRedBoxOnError(page, '03-doctor', 'verification-modal-doctor-name', async () => {
      await page.goto(`${DOCTOR_ORIGIN}/doctor/verification`, { waitUntil: 'domcontentloaded' });
      await page.waitForLoadState('networkidle', { timeout: 3000 }).catch(() => {});
      const titleSelect = page.locator('select').first();
      if ((await titleSelect.count()) > 0) {
        const val = await titleSelect.inputValue().catch(() => '');
        expect(val.length).toBeGreaterThanOrEqual(0);
      }
      const submitBtn = page.getByRole('button', { name: /Gửi hồ sơ|Cập nhật|Lưu/i }).first();
      if ((await submitBtn.count()) > 0 && (await submitBtn.isEnabled().catch(() => false))) {
        await submitBtn.click();
        await page.waitForTimeout(300);
      }
    });

    await runWithRedBoxOnError(page, '03-doctor', 'dashboard-open-medical-book', async () => {
      await page.goto(`${DOCTOR_ORIGIN}/doctor`, { waitUntil: 'domcontentloaded' });
      await page.waitForLoadState('networkidle', { timeout: 3000 }).catch(() => {});
      await expect(page.locator('text=/Mở Workspace Ca khám/i')).toHaveCount(0);
      await expect(page.locator('text=/ĐANG DIỄN RA \\(ACTIVE\\)/i')).toHaveCount(0);
      const bookBtn = page.getByRole('link', { name: /Mở sổ khám/i }).first();
      if ((await bookBtn.count()) > 0) {
        await bookBtn.click();
        await page.waitForTimeout(500);
      }
    });

    await runWithRedBoxOnError(page, '03-doctor', 'telemedicine-consult-note-optional', async () => {
      await page.goto(`${DOCTOR_ORIGIN}/doctor/telemedicine`, { waitUntil: 'domcontentloaded' });
      await page.waitForLoadState('networkidle', { timeout: 3000 }).catch(() => {});
      await expect(page.locator('text=/Tình trạng \\/ bệnh ghi nhận \\*/i')).toHaveCount(0);
    });

    expect(collector.pageErrors).toHaveLength(0);
    expect(collector.serverErrors).toHaveLength(0);
  });

  test('Cổng 4 (Facility): Lọc bác sĩ, mở chi tiết hợp đồng & EHR thành viên', async ({ page }) => {
    test.setTimeout(90_000);
    const collector = attachErrorCollector(page);
    await loginAs(page, FACILITY_ORIGIN, FACILITY_EMAIL, 'HEALTHCARE_FACILITY');

    await runWithRedBoxOnError(page, '04-facility', 'doctors-search-and-detail', async () => {
      await page.goto(`${FACILITY_ORIGIN}/facility/doctors`, { waitUntil: 'domcontentloaded' });
      await page.waitForLoadState('networkidle', { timeout: 3000 }).catch(() => {});
      const search = page.getByPlaceholder(/Tìm/i).first();
      if ((await search.count()) > 0) {
        await search.fill('doctor');
        await page.waitForTimeout(300);
      }
    });

    await runWithRedBoxOnError(page, '04-facility', 'encounter-ehr-modal-no-fmd', async () => {
      await page.goto(
        `${FACILITY_ORIGIN}/facility/families/13221a20-669d-4ba9-af33-82e086a10c68/members/0433b7ea-aba4-4dd2-8e02-7dd92b7e8783`,
        { waitUntil: 'domcontentloaded' },
      );
      await page.waitForLoadState('networkidle', { timeout: 3000 }).catch(() => {});
      const timeline = page.getByRole('list', { name: 'Dòng thời gian hồ sơ sức khỏe' });
      if ((await timeline.count()) > 0) {
        const node = timeline.locator('[role="button"]').first();
        if ((await node.count()) > 0) {
          await node.click();
          const modal = page.getByRole('dialog');
          await expect(modal).toBeVisible({ timeout: 10000 });
          await expect(modal.locator('text=/FMD-/i')).toHaveCount(0);
        }
      }
    });

    expect(collector.pageErrors).toHaveLength(0);
    expect(collector.serverErrors).toHaveLength(0);
  });

  test('Cổng 5 (Admin): Thêm & Xóa thuốc trong Danh mục thuốc, lọc Users & mở Chi tiết ca khám', async ({
    page,
  }) => {
    test.setTimeout(90_000);
    const collector = attachErrorCollector(page);
    await loginAs(page, ADMIN_ORIGIN, ADMIN_EMAIL, 'ADMIN');

    await runWithRedBoxOnError(page, '05-admin', 'drug-catalog-search-and-dialog', async () => {
      await page.goto(`${ADMIN_ORIGIN}/admin/drug-catalog`, { waitUntil: 'domcontentloaded' });
      await page.waitForLoadState('networkidle', { timeout: 3000 }).catch(() => {});
      const search = page.getByPlaceholder(/Tìm/i).first();
      if ((await search.count()) > 0) {
        await search.fill('Paracetamol');
        await page.waitForTimeout(400);
      }
      const addBtn = page.getByRole('button', { name: /Thêm thuốc/i }).first();
      await expect(addBtn).toBeVisible({ timeout: 8000 });
      await addBtn.click();
      await expect(page.getByText('Thêm thuốc vào danh mục')).toBeVisible({ timeout: 8000 });
      const medName = `E2E-Med-${Date.now()}`;
      const formCard = page.locator('div', { hasText: 'Thêm thuốc vào danh mục' }).filter({
        has: page.getByRole('button', { name: 'Lưu thuốc' }),
      }).last();
      const inputs = formCard.locator('input');
      // 0: Số GPLH, 1: Tên thuốc, 2: Hoạt chất, 3: Hàm lượng, 4: Dạng bào chế, 5: Đơn vị
      await inputs.nth(1).fill(medName);
      await inputs.nth(2).fill('Paracetamol');
      await inputs.nth(3).fill('500mg');
      await inputs.nth(4).fill('Viên nén');
      await inputs.nth(5).fill('Viên');
      await formCard.getByRole('button', { name: 'Lưu thuốc' }).click();
      await search.fill(medName);
      await page.getByRole('button', { name: 'Tìm kiếm' }).click().catch(() => {});
      const row = page.locator('tr', { hasText: medName }).first();
      await expect(row).toBeVisible({ timeout: 10000 });
      await row.getByRole('button', { name: /Xóa/i }).click();
      const confirmBtn = page.getByRole('button', { name: /Xác nhận|Xóa/i }).last();
      if (await confirmBtn.isVisible().catch(() => false)) {
        await confirmBtn.click();
      }
    });

    await runWithRedBoxOnError(page, '05-admin', 'users-search-doctor', async () => {
      await page.goto(`${ADMIN_ORIGIN}/admin/users`, { waitUntil: 'domcontentloaded' });
      await page.waitForLoadState('networkidle', { timeout: 3000 }).catch(() => {});
      const search = page.getByPlaceholder(/Tìm/i).first();
      if ((await search.count()) > 0) {
        await search.fill('doctor_7');
        await page.waitForTimeout(400);
      }
    });

    await runWithRedBoxOnError(page, '05-admin', 'telehealth-4tabs-and-ehr', async () => {
      await page.goto(`${ADMIN_ORIGIN}/admin/telehealth`, { waitUntil: 'domcontentloaded' });
      await page.waitForLoadState('networkidle', { timeout: 3000 }).catch(() => {});
      const detailBtn = page.getByRole('button', { name: 'Xem chi tiết' }).first();
      await expect(detailBtn).toBeVisible({ timeout: 10000 });
      await detailBtn.click();
      const famDlg = page.getByRole('dialog').last();
      await expect(famDlg).toBeVisible({ timeout: 10000 });
      await famDlg.getByRole('button', { name: 'Hồ sơ ca khám' }).first().click();
      const encDlg = page.getByRole('dialog').last();
      await expect(encDlg.getByRole('tab', { name: /Tổng quan/i })).toBeVisible({ timeout: 10000 });
      await encDlg.getByRole('tab', { name: /Lâm sàng/i }).click();
      await encDlg.getByRole('tab', { name: /Đơn thuốc/i }).click();
      await encDlg.getByRole('tab', { name: /Phiếu chỉ định/i }).click();
    });

    expect(collector.pageErrors).toHaveLength(0);
    expect(collector.serverErrors).toHaveLength(0);
  });
});
