import { expect, test, type Page } from "@playwright/test";

const ADMIN_USER = {
  id: "admin-1",
  name: "Quản trị viên FamiDoc",
  phone: "0901234567",
  email: "admin@famidoc.vn",
  role: "ADMIN",
  avatarText: "AD",
};

// Unexpired unsigned JWT payload for client-side expiry check (isJwtExpired)
const MOCK_JWT =
  "eyJhbGciOiJub25lIiwidHlwIjoiSldUIn0.eyJzdWIiOiJhZG1pbi0xIiwicm9sZSI6IkFETUlOIiwiZXhwIjo0MTAyNDQ0ODAwfQ.";

const DEFAULT_LIVE_SETTINGS = {
  environment: "LIVE",
  activeEnvironment: "LIVE",
  revision: 3,
  persisted: true,
  accountNumber: "00123456789",
  gateway: "MBBank",
  bankAccountId: "11111111-1111-4111-8111-111111111111",
  authMethod: "hmac",
  ttlMinutes: 15,
  hasApiToken: true,
  hasWebhookSecret: true,
  hasWebhookApiKey: false,
  webhookUrl: "/api/v1/payments/webhook/vietqr",
  webhookFullUrl: "https://api.famidoc.online/api/v1/payments/webhook/vietqr",
  lastVerifiedAt: "2026-12-07T07:30:00Z",
  simulation: false,
};

const DEFAULT_TEST_SETTINGS = {
  ...DEFAULT_LIVE_SETTINGS,
  environment: "TEST",
  activeEnvironment: "LIVE",
  revision: 1,
  accountNumber: "00999888777",
  gateway: "ACB",
  hasWebhookApiKey: true,
  simulation: true,
};

const ADMIN_ORIGIN = "http://admin.localhost:3000";

async function authenticateAsAdmin(page: Page) {
  await page.context().addCookies([
    {
      name: "famidoc_role",
      value: "ADMIN",
      domain: "admin.localhost",
      path: "/",
    },
    {
      name: "famidoc_token",
      value: MOCK_JWT,
      domain: "admin.localhost",
      path: "/",
    },
    {
      name: "famidoc_user",
      value: encodeURIComponent(JSON.stringify(ADMIN_USER)),
      domain: "admin.localhost",
      path: "/",
    },
  ]);

  await page.addInitScript(
    ({ user, token }) => {
      window.localStorage.setItem("famidoc_role", "ADMIN");
      window.localStorage.setItem("famidoc_token", token);
      window.localStorage.setItem("famidoc_user", JSON.stringify(user));
    },
    { user: ADMIN_USER, token: MOCK_JWT },
  );
}

async function mockPaymentSettingsApi(
  page: Page,
  options?: {
    live?: typeof DEFAULT_LIVE_SETTINGS;
    test?: typeof DEFAULT_TEST_SETTINGS;
    onPatch?: (body: Record<string, unknown>) => { status: number; body: unknown };
  },
) {
  await page.route("**/api/v1/**", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ success: true, data: { items: [], unreadCount: 0 } }),
    });
  });

  await page.route("**/api/v1/payments/admin/settings**", async (route) => {
    const req = route.request();
    const url = new URL(req.url());
    const pathname = url.pathname;

    if (pathname.endsWith("/history") && req.method() === "GET") {
      const env = url.searchParams.get("environment") ?? "LIVE";
      const cursor = url.searchParams.get("cursor");
      const body = cursor
        ? {
            items: [
              {
                id: "rev-0",
                environment: env,
                createdAt: "2026-11-25T10:00:00Z",
                actorEmail: "ops@famidoc.vn",
                changeSummary: "Khởi tạo cấu hình thanh toán",
              },
            ],
            hasMore: false,
            nextCursor: null,
          }
        : {
            items: [
              {
                id: "rev-1",
                environment: env,
                createdAt: "2026-12-07T07:30:00Z",
                actorEmail: "admin@famidoc.vn",
                changeSummary: "Đổi tài khoản: MBBank ••••6789",
              },
            ],
            hasMore: true,
            nextCursor: "rev-1",
          };
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ success: true, data: body }),
      });
      return;
    }

    if (pathname.endsWith("/check") && req.method() === "POST") {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          success: true,
          data: {
            draftFingerprint: "fp-1",
            checks: [
              { code: "REQUIRED_FIELDS", status: "PASS", message: "Dữ liệu hợp lệ." },
              { code: "SEPAY_API_ACCESS", status: "PASS", message: "Đọc API SePay thành công." },
              { code: "ACCOUNT_MATCH", status: "PASS", message: "ID SePay khớp ngân hàng và số tài khoản." },
              { code: "WEBHOOK_RECEIPT", status: "UNVERIFIED", message: "Cần test giao dịch để xác nhận nhận webhook." },
            ],
          },
        }),
      });
      return;
    }

    if (pathname.endsWith("/test-sessions") && req.method() === "POST") {
      const payload = req.postDataJSON() as Record<string, unknown>;
      const isLive = payload.environment === "LIVE";
      await route.fulfill({
        status: 201,
        contentType: "application/json",
        body: JSON.stringify({
          success: true,
          data: {
            id: "sess-1",
            environment: payload.environment,
            revisionId: "rev-1",
            amountVnd: payload.amountVnd,
            code: "PTC" + "A".repeat(24),
            account: { gateway: "MBBank", accountNumber: "00123456789" },
            createdAt: new Date().toISOString(),
            expiresAt: new Date(Date.now() + 15 * 60_000).toISOString(),
            finalizeAt: new Date(Date.now() + 30 * 60_000).toISOString(),
            status: "PENDING",
            observation: null,
            qrUrl: isLive ? "https://vietqr.app/img" : null,
            webhookMatchedAt: null,
            apiSeenAt: null,
          },
        }),
      });
      return;
    }

    if (pathname.includes("/test-sessions/") && req.method() === "GET") {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          success: true,
          data: {
            id: "sess-1",
            environment: "LIVE",
            revisionId: "rev-1",
            amountVnd: 2000,
            code: "PTC" + "A".repeat(24),
            account: { gateway: "MBBank", accountNumber: "00123456789" },
            createdAt: new Date().toISOString(),
            expiresAt: new Date(Date.now() + 15 * 60_000).toISOString(),
            finalizeAt: new Date(Date.now() + 30 * 60_000).toISOString(),
            status: "SUCCEEDED",
            observation: null,
            qrUrl: null,
            webhookMatchedAt: "2026-12-07T09:01:00Z",
            apiSeenAt: "2026-12-07T09:00:45Z",
          },
        }),
      });
      return;
    }

    if (req.method() === "GET") {
      const env = url.searchParams.get("environment") ?? "LIVE";
      const data =
        env === "TEST"
          ? (options?.test ?? DEFAULT_TEST_SETTINGS)
          : (options?.live ?? DEFAULT_LIVE_SETTINGS);
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ success: true, data }),
      });
      return;
    }

    if (req.method() === "PATCH") {
      const payload = req.postDataJSON() as Record<string, unknown>;
      if (options?.onPatch) {
        const custom = options.onPatch(payload);
        await route.fulfill({
          status: custom.status,
          contentType: "application/json",
          body: JSON.stringify(custom.body),
        });
        return;
      }
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          success: true,
          data: {
            ...(options?.live ?? DEFAULT_LIVE_SETTINGS),
            ...payload,
            revision: 4,
          },
        }),
      });
    }
  });
}

test.describe("Mục 1 - Tài khoản nhận tiền & Focusable Error Summary", () => {
  test.beforeEach(async ({ page }) => {
    await authenticateAsAdmin(page);
    await mockPaymentSettingsApi(page);
    await page.goto(`${ADMIN_ORIGIN}/admin/payment-settings`);
  });

  test("[VAL-ACC-FE-01..04][ERR-GLOBAL-01] validates accountNumber boundaries, leading zeros, LIVE rules, and focuses Error Summary", async ({
    page,
  }) => {
    const accountInput = page.getByLabel(/Số tài khoản/);
    await expect(accountInput).toHaveValue("00123456789");

    // Below min (4 digits) + LIVE test gateway
    await accountInput.fill("1234");
    await page.getByLabel(/Ngân hàng/).fill("TestBank");
    await page.getByRole("button", { name: "Lưu cấu hình" }).click();

    const summary = page.getByRole("alert", { name: /Có 2 mục cần sửa/ });
    await expect(summary).toBeVisible();
    await expect(summary).toContainText("Có 2 mục cần sửa");
    await expect(page.locator("#payment-accountNumber-hint")).toContainText(/Nhập đúng 5–19 chữ số/);
    await expect(page.locator("#payment-gateway-hint")).toContainText(/không chấp nhận ngân hàng thử nghiệm/);

    // All zeros on LIVE
    await page.getByLabel(/Ngân hàng/).fill("MBBank");
    await accountInput.fill("000000");
    await page.getByRole("button", { name: "Lưu cấu hình" }).click();
    await expect(page.locator("#payment-accountNumber-hint")).toContainText(/Môi trường THẬT \(LIVE\) cần số tài khoản thật/);
  });
});

test.describe("Mục 2 - Kết nối SePay, Secret Rotation & Payload Guard", () => {
  test.beforeEach(async ({ page }) => {
    await authenticateAsAdmin(page);
    await mockPaymentSettingsApi(page);
    await page.goto(`${ADMIN_ORIGIN}/admin/payment-settings`);
  });

  test("[ST-SEPAY-01][SEC-TOK-BE-01][VAL-WK-FE-01..03] omits unchanged secrets in PATCH and switches authMethod radio", async ({
    page,
  }) => {
    // Verify masked secret & badge
    await expect(page.getByText("Đã cài đặt").first()).toBeVisible();
    await expect(page.getByLabel(/API Token/)).toBeDisabled();

    // Switch authMethod to API Key (hasWebhookApiKey=false -> opens required input)
    await page.getByRole("radio", { name: "API Key" }).check();
    const apiKeyInput = page.getByLabel(/Webhook API Key/);
    await expect(apiKeyInput).toBeEnabled();
    await apiKeyInput.fill("short");
    await page.getByRole("button", { name: "Lưu cấu hình" }).click();
    await expect(page.locator("#payment-webhookApiKey-hint")).toContainText(/cần từ 32 đến 4096 ký tự/);

    // Switch back to HMAC-SHA256, edit accountNumber only -> PATCH must omit apiToken & webhookSecret
    await page.getByRole("radio", { name: "HMAC-SHA256" }).check();
    await page.getByLabel(/Số tài khoản/).fill("00098765432");
    await page.getByRole("button", { name: "Lưu cấu hình" }).click();

    const patchPromise = page.waitForRequest(
      (req) => req.url().includes("/api/v1/payments/admin/settings") && req.method() === "PATCH",
    );
    await page.getByRole("button", { name: "Xác nhận lưu" }).click();
    const patchReq = await patchPromise;
    const payload = patchReq.postDataJSON() as Record<string, unknown>;
    expect(payload.accountNumber).toBe("00098765432");
    expect(payload).not.toHaveProperty("apiToken");
    expect(payload).not.toHaveProperty("webhookSecret");
  });

  test("[VAL-WURL-FE-01] displays full webhook URL and copies on click", async ({
    page,
    context,
  }) => {
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
    const urlInput = page.getByLabel(/Đường dẫn Webhook hoàn chỉnh/);
    await expect(urlInput).toHaveValue(
      "https://api.famidoc.online/api/v1/payments/webhook/vietqr",
    );
    await page.getByRole("button", { name: "Sao chép" }).click();
    await expect(page.getByRole("button", { name: "Đã chép" })).toBeVisible();
  });
});

test.describe("Sticky Action Bar, Locking & Modal Xác nhận lưu", () => {
  test("[ST-GLOBAL-01][ST-HEADER-01][BR-CONF-01] locks environment dropdown when dirty and resets on cancel", async ({
    page,
  }) => {
    await authenticateAsAdmin(page);
    await mockPaymentSettingsApi(page);
    await page.goto(`${ADMIN_ORIGIN}/admin/payment-settings`);

    const envSelect = page.getByLabel("Môi trường cấu hình");
    await expect(envSelect).toBeEnabled();
    await page.getByLabel(/Số tài khoản/).fill("00098765432");

    await expect(envSelect).toBeDisabled();
    await expect(page.getByText("Khóa khi đang có nháp")).toBeVisible();
    await expect(page.getByRole("region", { name: "Thanh lưu thay đổi" })).toBeVisible();

    await page.getByRole("button", { name: "Hủy thay đổi" }).click();
    await expect(page.getByLabel(/Số tài khoản/)).toHaveValue("00123456789");
    await expect(envSelect).toBeEnabled();
  });

  test("[ERR-REV-FE-01] preserves draft on HTTP 409 conflict and shows reload button", async ({
    page,
  }) => {
    await authenticateAsAdmin(page);
    await mockPaymentSettingsApi(page, {
      onPatch: () => ({
        status: 409,
        body: { errorCode: "SETTINGS_REVISION_CONFLICT", message: "Conflict" },
      }),
    });
    await page.goto(`${ADMIN_ORIGIN}/admin/payment-settings`);

    await page.getByLabel(/Số tài khoản/).fill("00098765432");
    await page.getByRole("button", { name: "Lưu cấu hình" }).click();
    await page.getByRole("button", { name: "Xác nhận lưu" }).click();

    await expect(page.getByRole("button", { name: "Tải bản mới" })).toBeVisible();
    await expect(page.getByLabel(/Số tài khoản/)).toHaveValue("00098765432");
  });
});

test.describe("Modal Kiểm thử QR & Drawer Lịch sử", () => {
  test("[VAL-AMT-FE-01..03][VAL-CFM-FE-01][ST-TST-01] validates test amount, LIVE confirmation, and transitions to Step 2", async ({
    page,
  }) => {
    await authenticateAsAdmin(page);
    await mockPaymentSettingsApi(page);
    await page.goto(`${ADMIN_ORIGIN}/admin/payment-settings`);

    await page.getByRole("button", { name: /Mở kiểm thử QR/ }).click();
    const dialog = page.getByRole("dialog");
    await expect(dialog).toBeVisible();

    const createBtn = dialog.getByRole("button", { name: "Tạo mã test" });
    await expect(createBtn).toBeDisabled();

    await dialog.getByLabel(/Số tiền test/).fill("999");
    await dialog.getByLabel(/Tôi xác nhận chuyển tiền thật/).check();
    await expect(createBtn).toBeDisabled();

    await dialog.getByLabel(/Số tiền test/).fill("2000");
    await expect(createBtn).toBeEnabled();
    await createBtn.click();

    await expect(dialog.getByAltText("Mã QR test giao dịch")).toBeVisible();
    await dialog.getByRole("button", { name: "Kiểm tra lại" }).click();
    await expect(dialog.getByText(/Đã nhận webhook và khớp giao dịch/)).toBeVisible();
  });

  test("[BR-HIST-01][ST-HST-01] opens History Drawer and loads more items", async ({
    page,
  }) => {
    await authenticateAsAdmin(page);
    await mockPaymentSettingsApi(page);
    await page.goto(`${ADMIN_ORIGIN}/admin/payment-settings`);

    await page.getByRole("button", { name: "Lịch sử" }).click();
    await expect(page.getByText("Lịch sử cập nhật gần nhất")).toBeVisible();
    await expect(page.getByText("admin@famidoc.vn")).toBeVisible();

    await page.getByRole("button", { name: "Tải thêm" }).click();
    await expect(page.getByText("ops@famidoc.vn")).toBeVisible();
  });
});

test.describe("Mobile viewport", () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test("[BR-MOB-01] renders P0 status first and allows editing & saving on mobile", async ({
    page,
  }) => {
    await authenticateAsAdmin(page);
    await mockPaymentSettingsApi(page);
    await page.goto(`${ADMIN_ORIGIN}/admin/payment-settings`);

    await expect(page.getByText("ĐANG NHẬN TIỀN")).toBeVisible();
    await expect(page.getByLabel(/Số tài khoản/)).toBeVisible();
    await page.getByLabel(/Số tài khoản/).fill("00098765432");
    await expect(page.getByRole("button", { name: "Lưu cấu hình" })).toBeVisible();
  });
});
