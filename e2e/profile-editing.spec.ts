import { expect, test, type Browser, type Page } from '@playwright/test';
import { deflateSync } from 'node:zlib';

/**
 * Luồng thật (không mock): xem playwright.profile.config.ts để biết cách dựng môi trường.
 * Ba kịch bản chạy nối tiếp trên cùng bộ dữ liệu seed.
 */
const API = process.env.E2E_API_URL || 'http://localhost:4100';
const PORT = process.env.E2E_WEB_PORT || '3100';
const PASSWORD = process.env.E2E_PASSWORD || '';
const PUBLIC = `http://localhost:${PORT}`;
const ORIGINS = {
  admin: `http://admin.localhost:${PORT}`,
  facility: `http://csyt.localhost:${PORT}`,
  doctor: `http://bacsi.localhost:${PORT}`,
  family: PUBLIC,
} as const;
const IDS = {
  doctor: 'e2e00000-0000-4000-8000-000000000013',
  contract: 'e2e00000-0000-4000-8000-000000000021',
  settlement: 'e2e00000-0000-4000-8000-000000000022',
};
const DOCTOR_NAME = 'E2E Bác sĩ Minh An';

test.skip(!PASSWORD, 'Đặt E2E_PASSWORD để chạy E2E hồ sơ');
test.describe.configure({ mode: 'serial' });

/** PNG đặc một màu, đủ lớn để imgproxy resize. */
function png(red: number, green: number, blue: number) {
  const size = 64;
  const crcTable = Array.from({ length: 256 }, (_, n) => {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    return c >>> 0;
  });
  const chunk = (type: string, data: Buffer) => {
    const body = Buffer.concat([Buffer.from(type), data]);
    let crc = 0xffffffff;
    for (const byte of body) crc = crcTable[(crc ^ byte) & 0xff]! ^ (crc >>> 8);
    const out = Buffer.alloc(body.length + 8);
    out.writeUInt32BE(data.length, 0);
    body.copy(out, 4);
    out.writeUInt32BE((crc ^ 0xffffffff) >>> 0, out.length - 4);
    return out;
  };
  const header = Buffer.alloc(13);
  header.writeUInt32BE(size, 0);
  header.writeUInt32BE(size, 4);
  header.set([8, 2, 0, 0, 0], 8);
  const row = Buffer.concat([
    Buffer.from([0]),
    Buffer.from(Array.from({ length: size }, () => [red, green, blue]).flat()),
  ]);
  return {
    name: 'anh.png',
    mimeType: 'image/png',
    buffer: Buffer.concat([
      Buffer.from('89504e470d0a1a0a', 'hex'),
      chunk('IHDR', header),
      chunk('IDAT', deflateSync(Buffer.concat(Array.from({ length: size }, () => row)))),
      chunk('IEND', Buffer.alloc(0)),
    ]),
  };
}

const pdf = (name: string) => ({
  name,
  mimeType: 'application/pdf',
  buffer: Buffer.from(`%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF ${name}`),
});

async function apiLogin(page: Page, role: keyof typeof ORIGINS) {
  const res = await page.request.post(`${API}/api/v1/auth/login`, {
    data: { email: `${role}@e2e.famidoc.invalid`, password: PASSWORD },
  });
  expect(res.ok(), `đăng nhập ${role}: ${res.status()}`).toBeTruthy();
  const json = await res.json();
  return json.data ?? json;
}

/** Mở một phiên trình duyệt riêng đã đăng nhập cho từng vai trò. */
async function session(browser: Browser, role: keyof typeof ORIGINS) {
  const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
  const page = await context.newPage();
  const auth = await apiLogin(page, role);
  const token: string = auth.accessToken ?? auth.token;
  const roleName: string = auth.user.role;
  const values: Record<string, string> = {
    famidoc_role: roleName,
    famidoc_token: token,
    famidoc_user: JSON.stringify(auth.user),
    ...(auth.refreshToken ? { famidoc_refresh_token: auth.refreshToken } : {}),
  };
  await context.addCookies(
    Object.entries(values).map(([name, value]) => ({
      name,
      value: encodeURIComponent(value),
      url: ORIGINS[role],
    })),
  );
  await context.addInitScript((entries) => {
    if (window.localStorage.getItem('famidoc_token')) return;
    for (const [key, value] of Object.entries(entries)) window.localStorage.setItem(key, value);
  }, values);
  const get = async <T = any>(path: string): Promise<T> => {
    const res = await page.request.get(`${API}${path}`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    expect(res.ok(), `GET ${path}: ${res.status()}`).toBeTruthy();
    const json = await res.json();
    return (json.data ?? json) as T;
  };
  return { page, context, get, goto: (path: string) => page.goto(`${ORIGINS[role]}${path}`) };
}

const publicDoctor = async (page: Page) => {
  const res = await page.request.get(`${API}/api/v1/public/doctors/${IDS.doctor}`);
  const json = await res.json().catch(() => ({}));
  return { status: res.status(), data: json.data ?? json };
};

async function fillCredential(page: Page, type: string, number: string) {
  const id = (field: string) => page.locator(`#doctor-verification-${type}-${field}`);
  await id('certificateNumber').fill(number);
  await id('issuingAuthority').fill('Sở Y tế Hà Nội');
  await id('issueDate').fill('15/01/2020');
}

test('10.1 onboarding kèm ảnh → duyệt 2 cấp → public thấy ảnh → đổi ảnh, giới thiệu có hiệu lực ngay', async ({
  browser,
}) => {
  const doctor = await session(browser, 'doctor');
  const page = doctor.page;
  await doctor.goto('/doctor/verification');

  await page.getByLabel(/^Ảnh đại diện/).setInputFiles(png(30, 90, 200));
  await page.locator('#doctor-verification-academicTitle').selectOption({ index: 1 });
  await page.locator('#doctor-verification-experienceYears').fill('6');
  await page.locator('#doctor-verification-primarySpecialty').selectOption({ index: 1 });
  for (const [type, number] of [
    ['PRACTICE_LICENSE_CCHN', 'E2E-CCHN-001'],
    ['DEGREE', 'E2E-DEG-001'],
    ['FAMILY_MEDICINE_CERT', 'E2E-FM-001'],
  ] as const) {
    await fillCredential(page, type, number);
  }
  const scans = page.locator('input[type="file"][aria-label^="Tệp scan"]');
  await expect(scans).toHaveCount(3);
  for (let i = 0; i < 3; i++) await scans.nth(i).setInputFiles(pdf(`scan-${i}.pdf`));
  await page.getByRole('button', { name: 'Gửi Thẩm Định' }).click();
  await expect
    .poll(async () => (await doctor.get('/api/v1/doctors/me')).onboardingStatus)
    .toBe('PENDING_FACILITY_REVIEW');
  expect((await publicDoctor(page)).status).toBe(404);

  const facility = await session(browser, 'facility');
  await facility.goto(`/facility/doctors/${IDS.doctor}`);
  await expect(facility.page.getByRole('img', { name: `Ảnh đại diện ${DOCTOR_NAME}` })).toBeVisible();
  await facility.page.getByRole('button', { name: /Duyệt Cấp 1/ }).click();
  await expect
    .poll(async () => (await doctor.get('/api/v1/doctors/me')).onboardingStatus)
    .toBe('FACILITY_VERIFIED');

  const admin = await session(browser, 'admin');
  await admin.goto(`/admin/doctors/${IDS.doctor}`);
  await expect(admin.page.getByRole('img', { name: `Ảnh đại diện ${DOCTOR_NAME}` })).toBeVisible();
  await admin.page.getByRole('button', { name: /Phê duyệt & Kích hoạt/ }).first().click();
  const dialog = admin.page.getByRole('dialog');
  await dialog.getByRole('checkbox').check();
  await dialog.getByRole('button', { name: 'Xác nhận kích hoạt' }).click();
  await expect
    .poll(async () => (await doctor.get('/api/v1/doctors/me')).onboardingStatus)
    .toBe('ACTIVE');

  const family = await session(browser, 'family');
  const firstAvatar: string = (await doctor.get('/api/v1/doctors/me')).avatarUrl;
  expect(firstAvatar).toBeTruthy();
  const loaded = (name: string) =>
    family.page
      .getByRole('img', { name })
      .first()
      .evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth > 0 && img.src);
  await family.goto('/doctors');
  await expect(family.page.getByRole('img', { name: DOCTOR_NAME }).first()).toBeVisible();
  await expect.poll(() => loaded(DOCTOR_NAME)).toContain('avatars');
  await family.goto(`/doctors/${IDS.doctor}`);
  await expect.poll(() => loaded(DOCTOR_NAME)).toContain('avatars');

  await doctor.goto('/doctor/profile');
  await page.getByLabel(/^Ảnh đại diện/).setInputFiles(png(200, 60, 40));
  await expect.poll(async () => (await doctor.get('/api/v1/doctors/me')).avatarUrl).not.toBe(firstAvatar);
  await page.locator('#basic-bio').fill('Giới thiệu mới từ E2E: chăm sóc gia đình.');
  await page.getByRole('button', { name: 'Lưu thông tin cơ bản' }).click();
  await expect.poll(async () => (await publicDoctor(page)).data.bio).toContain('Giới thiệu mới từ E2E');
  expect((await doctor.get('/api/v1/doctors/me')).onboardingStatus).toBe('ACTIVE');
  await family.goto(`/doctors/${IDS.doctor}`);
  await expect(family.page.getByText('Giới thiệu mới từ E2E').first()).toBeVisible();

  await Promise.all([doctor, facility, admin, family].map((s) => s.context.close()));
});

test('10.2 bác sĩ có hợp đồng gửi bản chỉnh sửa CCHN → vẫn hoạt động → duyệt 2 cấp → hợp đồng không đổi', async ({
  browser,
}) => {
  const doctor = await session(browser, 'doctor');
  const facility = await session(browser, 'facility');
  const admin = await session(browser, 'admin');
  const contractBefore = await admin.get(`/api/v1/contracts/medical/${IDS.contract}`);
  const cchn = async () =>
    (await doctor.get('/api/v1/doctors/me')).credentials.find(
      (c: any) => c.credentialType === 'PRACTICE_LICENSE_CCHN',
    ).certificateNumber;

  const page = doctor.page;
  await doctor.goto('/doctor/profile');
  await page.getByRole('button', { name: 'Yêu cầu chỉnh sửa' }).click();
  const number = page.locator('#doctor-verification-PRACTICE_LICENSE_CCHN-certificateNumber');
  await expect(number).toHaveValue('E2E-CCHN-001');
  await number.fill('E2E-CCHN-002');
  await page.getByRole('button', { name: 'Gửi yêu cầu duyệt' }).click();
  await expect(page.getByRole('button', { name: 'Rút lại' })).toBeVisible();

  // Trong lúc chờ: thông tin cũ còn hiệu lực, tài khoản và trang public vẫn hoạt động.
  expect(await cchn()).toBe('E2E-CCHN-001');
  expect((await doctor.get('/api/v1/doctors/me')).onboardingStatus).toBe('ACTIVE');
  expect((await publicDoctor(page)).status).toBe(200);

  const approve = async (actor: typeof facility, path: string) => {
    await actor.goto(path);
    await actor.page.getByRole('button', { name: 'Bản chỉnh sửa hồ sơ' }).click();
    const card = actor.page.getByRole('article').filter({ hasText: 'E2E-CCHN-002' });
    await expect(card).toContainText('E2E-CCHN-001');
    await card.getByRole('button', { name: 'Duyệt', exact: true }).click();
    await expect(card).toHaveCount(0);
  };
  await approve(facility, '/facility/doctors');
  expect(await cchn()).toBe('E2E-CCHN-001');
  await approve(admin, '/admin/doctors');

  await expect.poll(cchn).toBe('E2E-CCHN-002');
  await doctor.goto('/doctor/profile');
  await expect(page.getByText('E2E-CCHN-002').first()).toBeVisible();
  const contractAfter = await admin.get(`/api/v1/contracts/medical/${IDS.contract}`);
  for (const key of ['contractNumber', 'contractStatus', 'doctorId', 'totalAmount', 'endDate']) {
    expect(contractAfter[key], key).toEqual(contractBefore[key]);
  }

  await Promise.all([doctor, facility, admin].map((s) => s.context.close()));
});

test('10.3 CSYT đổi tài khoản ngân hàng → vẫn vào portal → Admin duyệt → không có B2B mới, kỳ cũ giữ tài khoản cũ', async ({
  browser,
}) => {
  const facility = await session(browser, 'facility');
  const admin = await session(browser, 'admin');
  const me = () => facility.get('/api/v1/facilities/me');
  const b2bCount = async () => {
    const list = await admin.get('/api/v1/contracts/staffing');
    return (Array.isArray(list) ? list : (list.items ?? list.data)).length as number;
  };
  const settlementAccount = async () => {
    const list = await admin.get('/api/v1/finance/analytics?year=2026&month=10');
    const rows = list.settlements;
    return rows.find((row: any) => row.id === IDS.settlement)?.bankDestination?.accountNumber;
  };
  const b2bBefore = await b2bCount();
  expect(await settlementAccount()).toBe('1111111111');

  const page = facility.page;
  await facility.goto('/facility/legal-profile');
  await page.getByRole('button', { name: 'Yêu cầu chỉnh sửa' }).click();
  await page.locator('#revision-bankAccountNumber').fill('2222222222');
  await page.getByRole('button', { name: 'Gửi yêu cầu duyệt' }).click();
  await expect(page.getByRole('button', { name: 'Rút lại' })).toBeVisible();

  await facility.goto('/facility/doctors');
  await expect(page).toHaveURL(/\/facility\/doctors/);
  await expect(page.getByRole('button', { name: 'Bản chỉnh sửa hồ sơ' })).toBeVisible();
  expect((await me()).bankAccountNumber).toBe('1111111111');

  await admin.goto('/admin/facilities');
  await admin.page.getByRole('button', { name: 'Bản chỉnh sửa hồ sơ' }).click();
  const card = admin.page.getByRole('article').filter({ hasText: '2222222222' });
  await expect(card).toContainText('1111111111');
  await card.getByRole('button', { name: 'Duyệt', exact: true }).click();
  await expect(card).toHaveCount(0);

  await expect.poll(async () => (await me()).bankAccountNumber).toBe('2222222222');
  expect((await me()).verificationStatus).toBe('ACTIVE');
  expect(await b2bCount()).toBe(b2bBefore);
  expect(await settlementAccount()).toBe('1111111111');

  await Promise.all([facility, admin].map((s) => s.context.close()));
});
