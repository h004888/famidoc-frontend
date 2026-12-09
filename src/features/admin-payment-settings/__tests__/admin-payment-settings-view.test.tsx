import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { ApiError } from "@/lib/http/errors";
import { AdminPaymentSettingsView } from "../components/admin-payment-settings-view";
import { paymentSettingsApi } from "@/lib/api/payment-settings.api";

vi.mock("@/features/auth/context/auth-context", () => ({
  useAuth: () => ({ role: "ADMIN" }),
}));

vi.mock("@/lib/api/payment-settings.api", () => ({
  paymentSettingsApi: {
    get: vi.fn(),
    getHistory: vi.fn(),
    save: vi.fn(),
    check: vi.fn(),
    createSession: vi.fn(),
    getSession: vi.fn(),
  },
}));

const saved = {
  environment: "LIVE",
  activeEnvironment: "LIVE",
  revision: 1,
  persisted: true,
  accountNumber: "00123456789",
  gateway: "MBBank",
  bankAccountId: "11111111-1111-4111-8111-111111111111",
  authMethod: "hmac",
  hasApiToken: true,
  hasWebhookSecret: true,
  hasWebhookApiKey: false,
  ttlMinutes: 15,
  webhookUrl: "/api/v1/payments/webhook/vietqr",
  webhookFullUrl: "https://api.famidoc.online/api/v1/payments/webhook/vietqr",
  lastVerifiedAt: "2026-12-07T07:30:00Z",
  simulation: false,
} as const;

describe("Admin payment settings form (2-column layout)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(paymentSettingsApi.get).mockResolvedValue(saved);
    vi.mocked(paymentSettingsApi.getHistory).mockResolvedValue({
      items: [
        {
          id: "rev-1",
          environment: "LIVE",
          createdAt: "2026-12-07T07:30:00Z",
          actorEmail: "admin@famidoc.vn",
          changeSummary: "Đổi tài khoản: MBBank ••••6789",
        },
      ],
      hasMore: true,
      nextCursor: "rev-1",
    });
  });

  it("renders 2-column view without tabs or revenue share card and cancels dirty edits", async () => {
    render(<AdminPaymentSettingsView />);
    const input = await screen.findByLabelText(/Số tài khoản/);
    expect(input).toHaveValue("00123456789");
    expect(screen.queryByRole("tab")).not.toBeInTheDocument();
    expect(screen.queryByText(/Tỷ lệ chia sẻ doanh thu/)).not.toBeInTheDocument();
    expect(screen.getByText("ĐANG NHẬN TIỀN")).toBeInTheDocument();
    expect(screen.queryByRole("region", { name: "Thanh lưu thay đổi" })).not.toBeInTheDocument();

    fireEvent.change(input, { target: { value: "00098765432" } });
    expect(screen.getByRole("region", { name: "Thanh lưu thay đổi" })).toBeInTheDocument();
    expect(screen.getByLabelText("Môi trường cấu hình")).toBeDisabled();

    fireEvent.click(screen.getByRole("button", { name: /Hủy thay đổi|Hủy/ }));
    expect(screen.getByLabelText(/Số tài khoản/)).toHaveValue("00123456789");
    expect(screen.queryByRole("region", { name: "Thanh lưu thay đổi" })).not.toBeInTheDocument();
    expect(screen.getByLabelText("Môi trường cấu hình")).not.toBeDisabled();
  });

  it("shows Focusable Error Summary on invalid submit", async () => {
    render(<AdminPaymentSettingsView />);
    const input = await screen.findByLabelText(/Số tài khoản/);
    fireEvent.change(input, { target: { value: "1234" } });
    fireEvent.click(screen.getByRole("button", { name: "Lưu cấu hình" }));
    const summary = await screen.findByRole("alert");
    expect(summary).toHaveTextContent(/Có 1 mục cần sửa/);
    expect(summary).toHaveTextContent(/Số tài khoản/);
  });

  it("shows full diff in confirm dialog (account + API Token) and updates after save", async () => {
    vi.mocked(paymentSettingsApi.save).mockResolvedValue({
      ...saved,
      accountNumber: "00098765432",
      revision: 2,
    });
    render(<AdminPaymentSettingsView />);
    fireEvent.change(await screen.findByLabelText(/Số tài khoản/), {
      target: { value: "00098765432" },
    });
    const replaceButtons = screen.getAllByRole("button", { name: "Thay khóa" });
    fireEvent.click(replaceButtons[0]);
    fireEvent.change(screen.getByLabelText(/API Token/), {
      target: { value: "new-secret-token-123" },
    });

    fireEvent.click(screen.getByRole("button", { name: "Lưu cấu hình" }));
    const dialog = await screen.findByRole("dialog");
    expect(dialog).toHaveTextContent("6789");
    expect(dialog).toHaveTextContent("5432");
    expect(dialog).toHaveTextContent("Thay khóa mới");

    fireEvent.click(screen.getByRole("button", { name: "Xác nhận lưu" }));
    await waitFor(() =>
      expect(paymentSettingsApi.save).toHaveBeenCalledWith(
        expect.objectContaining({
          accountNumber: "00098765432",
          apiToken: "new-secret-token-123",
          expectedRevision: 1,
        }),
      ),
    );
    expect(
      await screen.findByText(/Đã lưu cấu hình thanh toán thành công/),
    ).toBeInTheDocument();
  });

  it("blocks saving after load failure and provides retry", async () => {
    vi.mocked(paymentSettingsApi.get).mockRejectedValue(
      new Error("unavailable"),
    );
    render(<AdminPaymentSettingsView />);
    expect(
      await screen.findByRole("button", { name: "Thử lại" }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Lưu cấu hình" }),
    ).not.toBeInTheDocument();
  });

  it("keeps stale revision draft for recovery after 409", async () => {
    vi.mocked(paymentSettingsApi.save).mockRejectedValueOnce(
      new ApiError("conflict", 409),
    );
    render(<AdminPaymentSettingsView />);
    fireEvent.change(await screen.findByLabelText(/Số tài khoản/), {
      target: { value: "00098765432" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Lưu cấu hình" }));
    fireEvent.click(
      await screen.findByRole("button", { name: "Xác nhận lưu" }),
    );
    expect(
      await screen.findByRole("button", { name: "Tải bản mới" }),
    ).toBeInTheDocument();
    expect(screen.getByLabelText(/Số tài khoản/)).toHaveValue("00098765432");
  });

  it("invalidates late draft-check results on edits and blocks double check requests", async () => {
    let resolve!: (
      value: Awaited<ReturnType<typeof paymentSettingsApi.check>>,
    ) => void;
    vi.mocked(paymentSettingsApi.check).mockReturnValueOnce(
      new Promise((done) => {
        resolve = done;
      }),
    );
    render(<AdminPaymentSettingsView />);
    await screen.findByLabelText(/Số tài khoản/);
    fireEvent.click(screen.getByRole("button", { name: "Kiểm tra bản nháp" }));
    expect(
      screen.getByRole("button", { name: "Đang kiểm tra…" }),
    ).toBeDisabled();
    fireEvent.click(screen.getByRole("button", { name: "Đang kiểm tra…" }));
    expect(paymentSettingsApi.check).toHaveBeenCalledTimes(1);
    expect(paymentSettingsApi.check).toHaveBeenCalledWith(
      expect.not.objectContaining({ apiToken: expect.anything() }),
    );
    fireEvent.change(screen.getByLabelText(/Số tài khoản/), {
      target: { value: "00098765432" },
    });
    await act(async () => {
      resolve({
        draftFingerprint: "old-draft",
        checks: [
          { code: "SEPAY_API_ACCESS", status: "PASS", message: "OLD_RESULT" },
        ],
      });
    });
    expect(screen.queryByText("OLD_RESULT")).not.toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /Mở kiểm thử QR/ }),
    ).toBeDisabled();
  });

  it("opens history drawer and loads more revisions", async () => {
    vi.mocked(paymentSettingsApi.getHistory)
      .mockResolvedValueOnce({
        items: [
          {
            id: "rev-1",
            environment: "LIVE",
            createdAt: "2026-12-07T07:30:00Z",
            actorEmail: "admin@famidoc.vn",
            changeSummary: "Đổi tài khoản: MBBank ••••6789",
          },
        ],
        hasMore: true,
        nextCursor: "rev-1",
      })
      .mockResolvedValueOnce({
        items: [
          {
            id: "rev-0",
            environment: "LIVE",
            createdAt: "2026-11-25T10:00:00Z",
            actorEmail: "ops@famidoc.vn",
            changeSummary: "Khởi tạo cấu hình",
          },
        ],
        hasMore: false,
        nextCursor: null,
      });

    render(<AdminPaymentSettingsView />);
    await screen.findByLabelText(/Số tài khoản/);
    fireEvent.click(screen.getByRole("button", { name: "Lịch sử" }));
    expect(await screen.findByText(/admin@famidoc.vn/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Tải thêm" }));
    expect(await screen.findByText(/ops@famidoc.vn/)).toBeInTheDocument();
  });
});
