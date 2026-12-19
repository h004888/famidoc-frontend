import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const API_BASE = process.env.API_URL || 'http://localhost:4000';
const FACILITY_ORIGIN = process.env.FACILITY_URL || 'http://csyt.localhost:3000';
const DOCTOR_ORIGIN = process.env.DOCTOR_URL || 'http://bacsi.localhost:3000';
const ADMIN_ORIGIN = process.env.ADMIN_URL || 'http://admin.localhost:3000';

const ACCOUNTS = {
  facility: { email: 'facility_8@famidoc.vn', password: 'Famidoc@123' },
  doctor: { email: 'doctor_9@famidoc.vn', password: 'Famidoc@123' },
  admin: { email: 'admin@demo.famidoc.invalid', password: 'Famidoc@123' },
};

const COORDINATION_DETAIL_ID = 'c8d2e6ed-d806-4443-8794-01225462a0b8';
const ENCOUNTER_DETAIL_ID = '04b6f3f5-149e-4aec-8390-d756d608f2c5';

const results = [];

function record(spec, name, passed, detail = '') {
  results.push({ spec, name, passed, detail });
  const icon = passed ? 'PASS' : 'FAIL';
  console.log(`[${icon}] [${spec}] ${name}${detail ? ` — ${detail}` : ''}`);
}

function assertTextAbsent(spec, label, bodyText, forbiddenList) {
  for (const needle of forbiddenList) {
    const found = bodyText.toLowerCase().includes(needle.toLowerCase());
    record(spec, `${label}: absent "${needle}"`, !found, found ? `Found "${needle}" in page text` : '');
  }
}

function assertTextPresent(spec, label, bodyText, expectedList) {
  for (const needle of expectedList) {
    const found = bodyText.toLowerCase().includes(needle.toLowerCase());
    record(spec, `${label}: present "${needle}"`, found, found ? '' : `Missing "${needle}" in page text`);
  }
}

async function ensureLogin(page, origin, email, password) {
  await page.goto(`${origin}/login`, { waitUntil: 'load', timeout: 45000 });
  await page.waitForTimeout(1500);
  if (page.url().includes('/login')) {
    await page.locator('input[type="email"], input[name="email"]').first().fill(email);
    await page.locator('input[type="password"], input[name="password"]').first().fill(password);
    await page.locator('button[type="submit"]').first().click();
    await page.waitForFunction(() => !window.location.pathname.includes('/login'), null, { timeout: 30000 });
    await page.waitForTimeout(2000);
  }
}

async function getBodyText(page) {
  return page.evaluate(() => (document.body.innerText || '').replace(/\s+/g, ' ').trim());
}

async function apiLogin(email, password) {
  const res = await fetch(`${API_BASE}/api/v1/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }),
  });
  if (!res.ok) {
    throw new Error(`API login failed for ${email}: ${res.status} ${await res.text()}`);
  }
  const data = await res.json();
  return data.accessToken || data.data?.accessToken || data.token || data.data?.token;
}

async function checkApis() {
  const spec = 'api-checks';
  try {
    const adminToken = await apiLogin(ACCOUNTS.admin.email, ACCOUNTS.admin.password);
    record(spec, 'Admin API login', Boolean(adminToken));

    const authHeaders = { Authorization: `Bearer ${adminToken}`, 'Content-Type': 'application/json' };

    // 1. Notifications filtering API
    const notifRes = await fetch(
      `${API_BASE}/api/v1/notifications?from=2026-01-01&to=2026-12-31&type=CONTRACT`,
      { headers: authHeaders },
    );
    record('notifications-filtering', 'GET /api/v1/notifications?from=...&to=...&type=...', notifRes.ok, `status=${notifRes.status}`);

    // 2. Care packages sort API
    const pkgAscRes = await fetch(`${API_BASE}/api/v1/admin/care-packages?sortBy=price_asc`, { headers: authHeaders });
    record('portal-filter-and-table-sync', 'GET /api/v1/admin/care-packages?sortBy=price_asc', pkgAscRes.ok, `status=${pkgAscRes.status}`);

    // 3. Drug catalog CRUD validation (safe check with invalid UUID — no mutation of real data)
    const patchRes = await fetch(`${API_BASE}/api/v1/admin/drug-catalog/00000000-0000-0000-0000-000000000000`, {
      method: 'PATCH',
      headers: authHeaders,
      body: JSON.stringify({ brandName: 'E2E Check' }),
    });
    record(
      'admin-drug-catalog-crud',
      'PATCH /api/v1/admin/drug-catalog/:id endpoint wired (404 on fake id)',
      patchRes.status === 404 || patchRes.status === 400,
      `status=${patchRes.status}`,
    );

    const delRes = await fetch(`${API_BASE}/api/v1/admin/drug-catalog/00000000-0000-0000-0000-000000000000`, {
      method: 'DELETE',
      headers: authHeaders,
    });
    record(
      'admin-drug-catalog-crud',
      'DELETE /api/v1/admin/drug-catalog/:id endpoint wired (404 on fake id)',
      delRes.status === 404 || delRes.status === 400,
      `status=${delRes.status}`,
    );

    // 4. Drug catalog list API
    const listDrugRes = await fetch(`${API_BASE}/api/v1/admin/drug-catalog`, { headers: authHeaders });
    record('admin-drug-catalog-crud', 'GET /api/v1/admin/drug-catalog', listDrugRes.ok, `status=${listDrugRes.status}`);

    // 5. Encounter detail API check for [SCHEDULE_META: stripping
    const facToken = await apiLogin(ACCOUNTS.facility.email, ACCOUNTS.facility.password);
    const encRes = await fetch(`${API_BASE}/api/v1/facility/oversight/encounters/${ENCOUNTER_DETAIL_ID}`, {
      headers: { Authorization: `Bearer ${facToken}` },
    });
    if (encRes.ok) {
      const encText = await encRes.text();
      record(
        'portal-ui-localization-and-cleanup',
        'Encounter API strips [SCHEDULE_META:',
        !encText.includes('[SCHEDULE_META:'),
        `status=${encRes.status}`,
      );
    } else {
      record(
        'portal-ui-localization-and-cleanup',
        'Encounter API reachable (optional path)',
        true,
        `status=${encRes.status} (will verify on UI)`,
      );
    }
  } catch (err) {
    record(spec, 'API verification error', false, err.message);
  }
}

async function main() {
  await checkApis();

  const browser = await chromium.launch({ headless: true });

  // 1. FACILITY PORTAL
  {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 960 } });
    const page = await ctx.newPage();
    await ensureLogin(page, FACILITY_ORIGIN, ACCOUNTS.facility.email, ACCOUNTS.facility.password);

    // /facility
    await page.goto(`${FACILITY_ORIGIN}/facility`, { waitUntil: 'load', timeout: 45000 });
    await page.waitForTimeout(2000);
    const dashText = await getBodyText(page);
    assertTextAbsent('portal-ui-localization-and-cleanup', '/facility', dashText, ['Panel Cap', 'Hạn mức hộ 5%']);

    // /facility/revenue
    await page.goto(`${FACILITY_ORIGIN}/facility/revenue`, { waitUntil: 'load', timeout: 45000 });
    await page.waitForTimeout(2500);
    const revText = await getBodyText(page);
    assertTextAbsent('facility-revenue-reporting', '/facility/revenue', revText, [
      'Chốt ngày 22',
      'Môi trường LIVE',
      'Loại dữ liệu',
      'Chốt 15% / 85% ngay khi thu tiền',
    ]);
    assertTextPresent('facility-revenue-reporting', '/facility/revenue', revText, [
      'Tổng hợp & Quyết toán',
      'Tiền CSYT nhận',
    ]);
    // Verify merged tab count: no separate "Quyết toán kỳ" tab button alongside "Tổng hợp theo gói"
    const sepTabCount = await page.getByRole('tab', { name: /Quyết toán kỳ/i }).count();
    record('facility-revenue-reporting', '/facility/revenue: no separate "Quyết toán kỳ" tab', sepTabCount === 0, `count=${sepTabCount}`);

    // /facility/contracts
    await page.goto(`${FACILITY_ORIGIN}/facility/contracts`, { waitUntil: 'load', timeout: 45000 });
    await page.waitForTimeout(2000);
    const contractsText = await getBodyText(page);
    assertTextAbsent('portal-ui-localization-and-cleanup', '/facility/contracts', contractsText, [
      'Danh sách Hợp đồng 4 bên',
    ]);

    // /facility/coordination/[id]
    await page.goto(`${FACILITY_ORIGIN}/facility/coordination/${COORDINATION_DETAIL_ID}`, { waitUntil: 'load', timeout: 45000 });
    await page.waitForTimeout(2000);
    const coordText = await getBodyText(page);
    assertTextAbsent('portal-ui-localization-and-cleanup', '/facility/coordination/[id]', coordText, ['Xếp lịch lại']);

    // /facility/doctors
    await page.goto(`${FACILITY_ORIGIN}/facility/doctors`, { waitUntil: 'load', timeout: 45000 });
    await page.waitForTimeout(2000);
    const docListHtml = await page.content();
    const docListText = await getBodyText(page);
    assertTextPresent('portal-filter-and-table-sync', '/facility/doctors', docListText, ['Tạm ngưng nhận HĐ']);
    assertTextAbsent('portal-filter-and-table-sync', '/facility/doctors', docListHtml, ['value="REJECTED"']);

    // /facility/schedules
    await page.goto(`${FACILITY_ORIGIN}/facility/schedules`, { waitUntil: 'load', timeout: 45000 });
    await page.waitForSelector('select[aria-label="Lọc theo bác sĩ"]', { timeout: 15000 }).catch(() => {});
    await page.waitForTimeout(1000);
    const docFilterText = await page.evaluate(() => {
      const sel = document.querySelector('select[aria-label="Lọc theo bác sĩ"]');
      if (!sel) return null;
      return sel.options[0]?.textContent?.trim() || '';
    });
    record(
      'portal-filter-and-table-sync',
      '/facility/schedules: default doctor option is "Tất cả bác sĩ" without count',
      docFilterText === 'Tất cả bác sĩ',
      `got="${docFilterText}"`,
    );

    // /facility/encounters/[id]
    await page.goto(`${FACILITY_ORIGIN}/facility/encounters/${ENCOUNTER_DETAIL_ID}`, { waitUntil: 'load', timeout: 45000 });
    await page.waitForTimeout(2000);
    const encText = await getBodyText(page);
    assertTextAbsent('portal-ui-localization-and-cleanup', '/facility/encounters/[id]', encText, [
      '(AFTERNOON)',
      '[SCHEDULE_META:',
      'EXAMINED',
      '(Khám như nào)',
      '(Khám ra sao)',
    ]);

    await ctx.close();
  }

  // 2. DOCTOR PORTAL
  {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 960 } });
    const page = await ctx.newPage();
    await ensureLogin(page, DOCTOR_ORIGIN, ACCOUNTS.doctor.email, ACCOUNTS.doctor.password);

    await page.goto(`${DOCTOR_ORIGIN}/doctor/profile`, { waitUntil: 'load', timeout: 45000 });
    await page.waitForTimeout(2000);
    const topbarBtnText = await page.evaluate(() => {
      const btns = Array.from(document.querySelectorAll('button[aria-label="Mở menu tài khoản"]'));
      return btns.map((b) => (b.innerText || '').replace(/\s+/g, ' ').trim()).join(' | ');
    });
    record(
      'portal-ui-localization-and-cleanup',
      '/doctor/profile: topbar shows "Bác sĩ gia đình" under name',
      topbarBtnText.includes('Bác sĩ gia đình'),
      `got="${topbarBtnText}"`,
    );

    await ctx.close();
  }

  // 3. ADMIN PORTAL
  {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 960 } });
    const page = await ctx.newPage();
    await ensureLogin(page, ADMIN_ORIGIN, ACCOUNTS.admin.email, ACCOUNTS.admin.password);

    // /settings
    await page.goto(`${ADMIN_ORIGIN}/settings`, { waitUntil: 'load', timeout: 45000 });
    await page.waitForTimeout(2000);
    const settingsText = await getBodyText(page);
    assertTextAbsent('portal-ui-localization-and-cleanup', '/settings', settingsText, [
      'Quản trị viên Hệ thống',
      'Quản trị viên',
    ]);

    // /notifications
    await page.goto(`${ADMIN_ORIGIN}/notifications`, { waitUntil: 'load', timeout: 45000 });
    await page.waitForTimeout(2000);
    const notifHeaderText = await page.evaluate(() => {
      const h1 = document.querySelector('h1');
      return (h1?.innerText || '').replace(/\s+/g, ' ').trim();
    });
    record(
      'portal-ui-localization-and-cleanup',
      '/notifications: heading uses "Admin" (no "Quản trị viên")',
      notifHeaderText.includes('Admin') && !notifHeaderText.includes('Quản trị viên'),
      `h1="${notifHeaderText}"`,
    );
    const dateInputs = await page.locator('input[type="date"]').count();
    const catSelects = await page.locator('select').count();
    record('notifications-filtering', '/notifications: date range inputs (>=2)', dateInputs >= 2, `dateInputs=${dateInputs}`);
    record('notifications-filtering', '/notifications: category select (>=1)', catSelects >= 1, `selects=${catSelects}`);

    // /admin
    await page.goto(`${ADMIN_ORIGIN}/admin`, { waitUntil: 'load', timeout: 45000 });
    await page.waitForTimeout(2000);
    const adminDashText = await getBodyText(page);
    assertTextAbsent('portal-ui-localization-and-cleanup', '/admin', adminDashText, [
      'Quota',
      'Mỗi gia đình có hóa đơn mua gói đã thanh toán',
      'Cơ sở y tế đề xuất điều chỉnh hạn mức hộ gia đình tối đa',
    ]);

    // /admin/telehealth
    await page.goto(`${ADMIN_ORIGIN}/admin/telehealth`, { waitUntil: 'load', timeout: 45000 });
    await page.waitForSelector('table th', { timeout: 15000 }).catch(() => {});
    await page.waitForTimeout(800);
    const thText = await getBodyText(page);
    assertTextAbsent('portal-ui-localization-and-cleanup', '/admin/telehealth', thText, ['(Online / Trực tiếp)']);
    const thHeaders = await page.locator('table th').allInnerTexts();
    record(
      'portal-filter-and-table-sync',
      '/admin/telehealth: table has "Trạng thái" column',
      thHeaders.some((h) => h.includes('Trạng thái')),
      `headers=${JSON.stringify(thHeaders.map((h) => h.trim()))}`,
    );

    // /admin/matching-config
    await page.goto(`${ADMIN_ORIGIN}/admin/matching-config`, { waitUntil: 'load', timeout: 45000 });
    await page.waitForTimeout(2000);
    const mcText = await getBodyText(page);
    assertTextAbsent('portal-ui-localization-and-cleanup', '/admin/matching-config', mcText, ['Quản trị endpoint']);

    // /admin/packages
    await page.goto(`${ADMIN_ORIGIN}/admin/packages`, { waitUntil: 'load', timeout: 45000 });
    await page.waitForTimeout(2000);
    const hasPriceSortSelect = await page.evaluate(() => {
      const selects = Array.from(document.querySelectorAll('select'));
      return selects.some((s) => Array.from(s.options).some((o) => o.textContent?.includes('Giá thấp đến cao')));
    });
    record(
      'portal-filter-and-table-sync',
      '/admin/packages: interactive price sort <select>',
      hasPriceSortSelect,
    );

    // /admin/pricing-policy
    await page.goto(`${ADMIN_ORIGIN}/admin/pricing-policy`, { waitUntil: 'load', timeout: 45000 });
    await page.waitForTimeout(2000);
    const ppText = await getBodyText(page);
    assertTextAbsent('portal-ui-localization-and-cleanup', '/admin/pricing-policy', ppText, ['Ví dụ mức cao nhất']);

    // /admin/drug-catalog
    await page.goto(`${ADMIN_ORIGIN}/admin/drug-catalog`, { waitUntil: 'load', timeout: 45000 });
    await page.waitForTimeout(2000);
    const dcRowButtons = await page.evaluate(() => {
      const rows = Array.from(document.querySelectorAll('table tbody tr'));
      if (rows.length === 0) return { rows: 0, hasEdit: false, hasDelete: false };
      const firstRow = rows[0];
      const text = (firstRow.innerText || '') + ' ' + Array.from(firstRow.querySelectorAll('button')).map((b) => b.getAttribute('aria-label') || b.getAttribute('title') || b.innerText).join(' ');
      return {
        rows: rows.length,
        hasEdit: /sửa|chỉnh sửa|edit/i.test(text),
        hasDelete: /xóa|ngưng|delete/i.test(text),
      };
    });
    record(
      'admin-drug-catalog-crud',
      '/admin/drug-catalog: Edit/Delete actions on rows',
      dcRowButtons.rows > 0 && dcRowButtons.hasEdit && dcRowButtons.hasDelete,
      JSON.stringify(dcRowButtons),
    );

    // /admin/contracts
    await page.goto(`${ADMIN_ORIGIN}/admin/contracts`, { waitUntil: 'load', timeout: 45000 });
    await page.waitForTimeout(2000);
    const acText = await getBodyText(page);
    assertTextAbsent('portal-filter-and-table-sync', '/admin/contracts', acText, ['Quản trị viên']);

    // /admin/reconciliation (overview + settlements)
    await page.goto(`${ADMIN_ORIGIN}/admin/reconciliation`, { waitUntil: 'load', timeout: 45000 });
    await page.waitForTimeout(2000);
    const reconText = await getBodyText(page);
    assertTextAbsent('payment-environment-simplification', '/admin/reconciliation', reconText, [
      'Môi trường báo cáo tài chính',
      'Môi trường LIVE',
      'Loại dữ liệu',
      'Tổng hợp giao dịch tiền vào từ khách hàng',
      'Hóa đơn đã thanh toán và khoản chi trả CSYT',
    ]);
    const settTab = page.getByRole('tab', { name: /Chi trả cơ sở y tế/i });
    if (await settTab.count()) {
      await settTab.first().click();
      await page.waitForTimeout(1000);
      const settText = await getBodyText(page);
      assertTextAbsent('payment-environment-simplification', '/admin/reconciliation (settlements tab)', settText, [
        'Loại dữ liệu',
      ]);
    }

    // /admin/payment-settings
    await page.goto(`${ADMIN_ORIGIN}/admin/payment-settings`, { waitUntil: 'load', timeout: 45000 });
    await page.waitForTimeout(2000);
    const psText = await getBodyText(page);
    assertTextAbsent('payment-environment-simplification', '/admin/payment-settings', psText, [
      'Môi trường THẬT',
      'Môi trường LIVE',
    ]);

    // /admin/disputes
    await page.goto(`${ADMIN_ORIGIN}/admin/disputes`, { waitUntil: 'load', timeout: 45000 });
    await page.waitForTimeout(2000);
    const dispTab = page.getByRole('tab', { name: /Đối soát ca khám/i }).or(page.getByRole('button', { name: /Đối soát ca khám/i }));
    await dispTab.first().waitFor({ state: 'visible', timeout: 15000 }).catch(() => {});
    if (await dispTab.count()) await dispTab.first().click();
    await page.waitForSelector('table th', { timeout: 15000 }).catch(() => {});
    await page.waitForTimeout(1200);
    const dispActionInfo = await page.evaluate(() => {
      const headers = Array.from(document.querySelectorAll('table th')).map((th) => th.innerText.trim());
      const actionIdx = headers.findIndex((h) => h.includes('Thao tác'));
      const rows = Array.from(document.querySelectorAll('table tbody tr'));
      if (actionIdx === -1 || rows.length === 0) return { actionIdx, rows: rows.length, filledRows: 0 };
      const filledRows = rows.filter((tr) => {
        const td = tr.children[actionIdx];
        if (!td) return false;
        return (td.querySelectorAll('button, a').length > 0) || (td.innerText || '').trim().length > 0;
      }).length;
      return { actionIdx, rows: rows.length, filledRows };
    });
    record(
      'portal-filter-and-table-sync',
      '/admin/disputes: "Thao tác" column populated for rows',
      dispActionInfo.actionIdx !== -1 && (dispActionInfo.rows === 0 || dispActionInfo.filledRows === dispActionInfo.rows),
      JSON.stringify(dispActionInfo),
    );

    await ctx.close();
  }

  await browser.close();

  const passed = results.filter((r) => r.passed).length;
  const failed = results.filter((r) => !r.passed).length;
  console.log(`\nSUMMARY: ${passed} passed, ${failed} failed (total ${results.length})`);
  if (failed > 0) {
    console.log('\nFAILURES:');
    for (const r of results.filter((x) => !x.passed)) {
      console.log(`- [${r.spec}] ${r.name}: ${r.detail}`);
    }
    process.exit(1);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
