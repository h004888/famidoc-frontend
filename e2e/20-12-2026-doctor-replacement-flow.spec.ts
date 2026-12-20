import { expect, test, type Locator, type Page } from '@playwright/test';
import * as fs from 'node:fs';
import * as path from 'node:path';

const FAMILY_ORIGIN = process.env.E2E_FAMILY_ORIGIN || 'http://localhost:3000';
const DOCTOR_ORIGIN = process.env.E2E_DOCTOR_ORIGIN || 'http://bacsi.localhost:3000';
const FACILITY_ORIGIN =
  process.env.E2E_FACILITY_ORIGIN || 'http://csyt.localhost:3000';
const ADMIN_ORIGIN = process.env.E2E_ADMIN_ORIGIN || 'http://admin.localhost:3000';
const API_BASE = process.env.E2E_API_URL || 'http://127.0.0.1:4000';

const PASSWORD = process.env.E2E_PASSWORD || 'Famidoc@123';
const CONTRACT_ID = 'aed76889-44b9-4424-b5a0-12511d454758';
const OLD_DOCTOR_ID = '8928dcf8-8de1-481d-86d6-8df669355427'; // doctor_14
const NEW_DOCTOR_ID = 'd45e65d2-6190-43ab-8360-05558a85e86e'; // doctor_11
const OLD_CONVERSATION_ID = '5745923e-ef8a-4f26-872c-7d65d9aeb74b';

const ACCOUNTS = {
  family: 'hungpxhe186353@fpt.edu.vn',
  oldDoctor: 'doctor_14@famidoc.vn',
  newDoctor: 'doctor_11@famidoc.vn',
  facility: 'facility_6@famidoc.vn',
  admin: 'admin@demo.famidoc.invalid',
};

const SCREENSHOT_DIR = path.resolve(
  __dirname,
  'screenshots/doctor-replacement-flow',
);

test.use({
  viewport: { width: 1440, height: 900 },
  video: { mode: 'on', size: { width: 1440, height: 900 } },
});

type AuthSession = {
  token: string;
  user: Record<string, unknown>;
  role: string;
};

async function apiLogin(page: Page, email: string): Promise<AuthSession> {
  const res = await page.request.post(`${API_BASE}/api/v1/auth/login`, {
    data: { email, password: PASSWORD },
  });
  expect(res.ok(), `Login failed for ${email}: ${res.status()}`).toBeTruthy();
  const json = await res.json();
  const payload = json?.data ?? json;
  const token: string = payload?.accessToken ?? payload?.token ?? '';
  const user: Record<string, unknown> = payload?.user ?? {};
  const role = String(user.role ?? '');
  expect(token.length).toBeGreaterThan(10);
  return { token, user, role };
}

async function setPortalAuth(
  page: Page,
  origin: string,
  session: AuthSession,
) {
  const cookieDomain = new URL(origin).hostname;
  const cookieRole = session.role;
  await page.context().clearCookies();
  await page.context().addCookies([
    { name: 'famidoc_role', value: cookieRole, domain: cookieDomain, path: '/' },
    { name: 'famidoc_token', value: session.token, domain: cookieDomain, path: '/' },
    {
      name: 'famidoc_user',
      value: encodeURIComponent(JSON.stringify(session.user)),
      domain: cookieDomain,
      path: '/',
    },
  ]);
  await page.addInitScript(
    ({ t, u, r }) => {
      window.localStorage.setItem('famidoc_role', r);
      window.localStorage.setItem('famidoc_token', t);
      window.localStorage.setItem('famidoc_user', JSON.stringify(u));
    },
    { t: session.token, u: session.user, r: cookieRole },
  );
}

async function captureWithRedBoxes(
  page: Page,
  filename: string,
  targets: Array<{ locator: Locator; label?: string }>,
  fullPage = true,
) {
  fs.mkdirSync(SCREENSHOT_DIR, { recursive: true });
  const boxes: Array<{
    x: number;
    y: number;
    width: number;
    height: number;
    label?: string;
  }> = [];
  for (const t of targets) {
    const loc = t.locator.first();
    if ((await loc.count()) === 0) continue;
    await loc.scrollIntoViewIfNeeded().catch(() => {});
    const box = await loc.boundingBox().catch(() => null);
    if (box && box.width > 0 && box.height > 0) {
      boxes.push({ ...box, label: t.label });
    }
  }

  await page.evaluate((items) => {
    document.getElementById('e2e-redbox-overlay')?.remove();
    const container = document.createElement('div');
    container.id = 'e2e-redbox-overlay';
    container.style.position = 'absolute';
    container.style.inset = '0';
    container.style.pointerEvents = 'none';
    container.style.zIndex = '99999';
    document.body.appendChild(container);

    const sx = window.scrollX;
    const sy = window.scrollY;
    for (const rect of items) {
      const box = document.createElement('div');
      box.style.position = 'absolute';
      box.style.left = `${Math.max(0, rect.x + sx - 4)}px`;
      box.style.top = `${Math.max(0, rect.y + sy - 4)}px`;
      box.style.width = `${rect.width + 8}px`;
      box.style.height = `${rect.height + 8}px`;
      box.style.border = '3px solid #ef4444';
      box.style.borderRadius = '8px';
      box.style.background = 'rgba(239, 68, 68, 0.06)';
      box.style.boxShadow = '0 0 0 2px rgba(255,255,255,0.85)';
      if (rect.label) {
        const badge = document.createElement('span');
        badge.textContent = rect.label;
        badge.style.position = 'absolute';
        badge.style.top = '-22px';
        badge.style.left = '0';
        badge.style.background = '#dc2626';
        badge.style.color = '#fff';
        badge.style.fontSize = '11px';
        badge.style.fontWeight = '700';
        badge.style.padding = '1px 6px';
        badge.style.borderRadius = '4px';
        badge.style.whiteSpace = 'nowrap';
        box.appendChild(badge);
      }
      container.appendChild(box);
    }
  }, boxes);

  await page.waitForTimeout(250);
  await page.screenshot({
    path: path.join(SCREENSHOT_DIR, filename),
    fullPage,
  });
  await page.evaluate(() => {
    document.getElementById('e2e-redbox-overlay')?.remove();
  });
}

test.describe.serial('Luồng thay thế bác sĩ v2 (E2E live + red-box screenshots)', () => {
  test('toàn bộ luồng từ báo sự cố -> chọn 24h -> chặn đề xuất sớm -> đề xuất -> xem hồ sơ -> 3 bên nhận TB -> đồng thuận -> tách chat read-only', async ({
    browser,
  }) => {
    test.setTimeout(180_000);

    const apiCtx = await browser.newContext();
    const apiPage = await apiCtx.newPage();

    const familyAuth = await apiLogin(apiPage, ACCOUNTS.family);
    const oldDocAuth = await apiLogin(apiPage, ACCOUNTS.oldDoctor);
    const newDocAuth = await apiLogin(apiPage, ACCOUNTS.newDoctor);
    const facilityAuth = await apiLogin(apiPage, ACCOUNTS.facility);
    const adminAuth = await apiLogin(apiPage, ACCOUNTS.admin);

    // 1. Đảm bảo bác sĩ cũ có tin nhắn cũ trong hội thoại ban đầu
    const seedMsgRes = await apiPage.request.post(
      `${API_BASE}/api/v1/care-chat/conversations/${CONTRACT_ID}/messages?conversationId=${OLD_CONVERSATION_ID}`,
      {
        headers: { Authorization: `Bearer ${oldDocAuth.token}` },
        data: { content: 'Tin nhắn chăm sóc cũ từ bác sĩ ban đầu (E2E).' },
      },
    );
    expect(seedMsgRes.ok()).toBeTruthy();

    // 2. Bác sĩ cũ báo sự cố bất khả kháng -> AWAITING_FAMILY_CHOICE
    const reportRes = await apiPage.request.post(
      `${API_BASE}/api/v1/contracts/doctor-incidents`,
      {
        headers: { Authorization: `Bearer ${oldDocAuth.token}` },
        data: {
          contractIds: [CONTRACT_ID],
          reasonCategory: 'ILLNESS',
          reasonDetail: 'E2E test: Bác sĩ cần nghỉ điều trị dài ngày.',
        },
      },
    );
    expect(reportRes.ok(), `reportIncident failed: ${await reportRes.text()}`).toBeTruthy();
    const reportJson = await reportRes.json();
    const incident = (reportJson.data ?? reportJson).createdIncidents[0];
    expect(incident.status).toBe('AWAITING_FAMILY_CHOICE');
    expect(incident.familyChoiceDeadlineAt).toBeTruthy();
    const incidentId: string = incident.id;

    // 3. CSYT cố đề xuất sớm khi đang AWAITING_FAMILY_CHOICE -> phải bị chặn 409
    const earlyProposeRes = await apiPage.request.post(
      `${API_BASE}/api/v1/contracts/doctor-incidents/${incidentId}/propose-replacement`,
      {
        headers: { Authorization: `Bearer ${facilityAuth.token}` },
        data: { doctorId: NEW_DOCTOR_ID },
      },
    );
    expect(earlyProposeRes.status()).toBe(409);

    // 4. Screenshot 01 — Family thấy bước chọn 24h + 2 nút
    const famCtx = await browser.newContext();
    const famPage = await famCtx.newPage();
    await setPortalAuth(famPage, FAMILY_ORIGIN, familyAuth);
    await famPage.goto(`${FAMILY_ORIGIN}/family/subscription/${CONTRACT_ID}`);
    await famPage.getByTestId('family-choice-card').waitFor({ state: 'visible', timeout: 30_000 });
    await captureWithRedBoxes(famPage, '01-family-awaiting-choice.png', [
      { locator: famPage.getByTestId('family-choice-card'), label: 'Bước gia đình chọn hướng xử lý (mới)' },
      { locator: famPage.getByTestId('family-choice-countdown'), label: 'Đếm ngược 24h' },
      { locator: famPage.getByTestId('btn-family-choice-terminate'), label: 'Hủy HĐ' },
      { locator: famPage.getByTestId('btn-family-choice-wait'), label: 'Đợi CSYT đề xuất BS' },
    ]);

    // 5. Screenshot 02 — Facility bị chặn đề xuất trên UI
    const facCtx = await browser.newContext();
    const facPage = await facCtx.newPage();
    await setPortalAuth(facPage, FACILITY_ORIGIN, facilityAuth);
    await facPage.goto(`${FACILITY_ORIGIN}/facility/coordination/${CONTRACT_ID}`);
    await facPage.getByTestId('facility-awaiting-family-choice-note').waitFor({ state: 'visible', timeout: 30_000 });
    await captureWithRedBoxes(facPage, '02-facility-blocked-before-choice.png', [
      { locator: facPage.getByTestId(`facility-incident-card-${incidentId}`), label: 'Khóa đề xuất khi chờ GĐ chọn' },
      { locator: facPage.getByTestId('facility-awaiting-family-choice-note'), label: 'Cảnh báo chặn CSYT' },
    ]);

    // 6. Screenshot 03 — Admin thấy bộ lọc 'Chờ GĐ chọn'
    const adminCtx = await browser.newContext();
    const adminPage = await adminCtx.newPage();
    await setPortalAuth(adminPage, ADMIN_ORIGIN, adminAuth);
    await adminPage.goto(`${ADMIN_ORIGIN}/admin/contracts`);
    const adminFilterBtn = adminPage.locator('[data-testid="admin-incident-filter-AWAITING_FAMILY_CHOICE"]:visible').first();
    await adminFilterBtn.waitFor({ state: 'visible', timeout: 30_000 });
    await adminFilterBtn.click();
    await adminPage.waitForTimeout(800);
    await captureWithRedBoxes(adminPage, '03-admin-filter-awaiting-choice.png', [
      { locator: adminFilterBtn, label: 'Bộ lọc Chờ GĐ chọn (mới)' },
    ]);
    await adminCtx.close();

    // 7. Family bấm 'Đợi CSYT đề xuất bác sĩ khác' -> OPEN
    await famPage.getByTestId('btn-family-choice-wait').click();
    await famPage.getByTestId('btn-family-cancel-while-waiting').waitFor({ state: 'visible', timeout: 20_000 });
    await captureWithRedBoxes(famPage, '04-family-cancel-while-waiting.png', [
      { locator: famPage.getByTestId('family-incident-warning-banner'), label: 'Đã chuyển sang OPEN' },
      { locator: famPage.getByTestId('btn-family-cancel-while-waiting'), label: 'Cho phép hủy HĐ khi đang chờ' },
    ]);

    // 8. CSYT đề xuất bác sĩ mới (doctor_11) -> PENDING_DOCTOR_ACCEPT
    const proposeRes = await apiPage.request.post(
      `${API_BASE}/api/v1/contracts/doctor-incidents/${incidentId}/propose-replacement`,
      {
        headers: { Authorization: `Bearer ${facilityAuth.token}` },
        data: { doctorId: NEW_DOCTOR_ID, note: 'Đề xuất BS Phạm Nguyễn Vinh tiếp nhận.' },
      },
    );
    expect(proposeRes.ok(), `propose failed: ${await proposeRes.text()}`).toBeTruthy();

    // 9. Screenshot 05 — Bác sĩ mới xem yêu cầu nhận bàn giao + mở hồ sơ sức khỏe ban đầu
    const docCtx = await browser.newContext();
    const docPage = await docCtx.newPage();
    await setPortalAuth(docPage, DOCTOR_ORIGIN, newDocAuth);
    await docPage.goto(`${DOCTOR_ORIGIN}/doctor/contracts`);
    await docPage.getByTestId(`btn-accept-handover-${incidentId}`).waitFor({ state: 'visible', timeout: 30_000 });
    await docPage.getByRole('button', { name: /Xem hồ sơ gia đình/i }).first().click();
    await docPage.getByRole('dialog').waitFor({ state: 'visible', timeout: 15_000 });
    await docPage.waitForTimeout(1000);
    await captureWithRedBoxes(
      docPage,
      '05-doctor-handover-review.png',
      [{ locator: docPage.getByRole('dialog'), label: 'Hồ sơ sức khỏe giống duyệt tiền ký HĐ 4 bên' }],
      false,
    );
    await docPage.keyboard.press('Escape');
    await docPage.waitForTimeout(300);

    // Bác sĩ mới bấm Chấp nhận tiếp nhận -> PENDING_FAMILY_CONSENT + thông báo 3 bên
    await docPage.getByTestId(`btn-accept-handover-${incidentId}`).click();
    await docPage.waitForTimeout(1500);
    await docCtx.close();

    // 10. Screenshot 06 — Family thấy đề xuất bác sĩ thay thế & đồng ý
    await famPage.reload();
    await famPage.getByTestId('family-replacement-consent-card').waitFor({ state: 'visible', timeout: 30_000 });
    await captureWithRedBoxes(famPage, '06-family-consent-card.png', [
      { locator: famPage.getByTestId('family-replacement-consent-card'), label: 'Đề xuất BS thay thế' },
      { locator: famPage.getByTestId('btn-family-approve-replacement'), label: 'Đồng ý thay thế' },
    ]);

    await famPage.getByTestId('btn-family-approve-replacement').click();
    await famPage.getByTestId('family-replacement-addendum-card').waitFor({ state: 'visible', timeout: 25_000 });

    // 11. Kiểm tra API tách hội thoại & quyền bác sĩ cũ/mới
    const famConvsRes = await apiPage.request.get(
      `${API_BASE}/api/v1/care-chat/conversations`,
      { headers: { Authorization: `Bearer ${familyAuth.token}` } },
    );
    expect(famConvsRes.ok()).toBeTruthy();
    const famConvs = ((await famConvsRes.json()).data ?? {}).items as Array<{
      contractId: string;
      conversationId: string;
      doctorId: string;
      isReadOnly: boolean;
      canSend: boolean;
    }>;
    const contractConvs = famConvs.filter((c) => c.contractId === CONTRACT_ID);
    expect(contractConvs.length).toBe(2);
    const oldConv = contractConvs.find((c) => c.doctorId === OLD_DOCTOR_ID)!;
    const newConv = contractConvs.find((c) => c.doctorId === NEW_DOCTOR_ID)!;
    expect(oldConv.isReadOnly).toBe(true);
    expect(oldConv.canSend).toBe(false);
    expect(newConv.isReadOnly).toBe(false);
    expect(newConv.canSend).toBe(true);

    // Bác sĩ cũ gửi tin vào hội thoại cũ -> bị chặn 400
    const oldSendRes = await apiPage.request.post(
      `${API_BASE}/api/v1/care-chat/conversations/${CONTRACT_ID}/messages?conversationId=${oldConv.conversationId}`,
      {
        headers: { Authorization: `Bearer ${oldDocAuth.token}` },
        data: { content: 'Thử gửi sau khi bị thay' },
      },
    );
    expect(oldSendRes.status()).toBe(400);

    // Bác sĩ mới đọc hội thoại cũ -> bị chặn 403
    const newReadOldRes = await apiPage.request.get(
      `${API_BASE}/api/v1/care-chat/conversations/${CONTRACT_ID}/messages?conversationId=${oldConv.conversationId}`,
      { headers: { Authorization: `Bearer ${newDocAuth.token}` } },
    );
    expect(newReadOldRes.status()).toBe(403);

    // 12. Screenshot 07 — Family mở /family/messages thấy cả 2 cuộc hội thoại (cũ read-only + mới active)
    await famPage.goto(`${FAMILY_ORIGIN}/family/messages?contractId=${CONTRACT_ID}`);
    await famPage.getByTestId('chat-readonly-badge').waitFor({ state: 'visible', timeout: 30_000 });
    await famPage.locator(`[data-conversation-id="${oldConv.conversationId}"]`).click();
    await famPage.waitForTimeout(800);
    await captureWithRedBoxes(famPage, '07-family-split-chat-readonly.png', [
      { locator: famPage.locator(`[data-conversation-id="${newConv.conversationId}"]`), label: 'Hội thoại mới (BS thay thế)' },
      { locator: famPage.locator(`[data-conversation-id="${oldConv.conversationId}"]`), label: 'Hội thoại cũ (Chỉ đọc)' },
      { locator: famPage.getByTestId('chat-readonly-badge'), label: 'Nhãn Chỉ đọc (BS cũ)' },
    ]);

    await facCtx.close();
    await famCtx.close();
    await apiCtx.close();
  });
});
