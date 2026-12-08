"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Circle,
  Copy,
  History,
  Info,
  XCircle,
} from "lucide-react";
import { useAuth } from "@/features/auth/context/auth-context";
import {
  paymentSettingsApi,
  type PaymentSettings,
  type PaymentSettingsDraft,
  type PaymentSettingsCheck,
  type PaymentEnvironment,
} from "@/lib/api/payment-settings.api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card } from "@/components/ui/card";
import { PageHeader } from "@/components/shared/page-header";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  maskPaymentAccount,
  resolveWebhookFullUrl,
  settingsDraft,
  settingsPayload,
  summarizeChanges,
  validateSettings,
} from "../payment-settings-form";
import { PaymentTestDialog } from "./payment-test-dialog";
import { PaymentHistorySheet } from "./payment-history-sheet";

const checkLabels: Record<string, string> = {
  REQUIRED_FIELDS: "Đủ dữ liệu",
  SEPAY_API_ACCESS: "Truy cập API SePay",
  ACCOUNT_MATCH: "Khớp tài khoản SePay",
  WEBHOOK_RECEIPT: "Nhận webhook",
};

const statusLabels: Record<string, string> = {
  PASS: "Đạt",
  FAIL: "Không đạt",
  UNVERIFIED: "Chưa xác minh",
  SKIPPED: "Chưa kiểm tra",
};

const fieldLabels: Partial<Record<keyof PaymentSettingsDraft, string>> = {
  gateway: "Ngân hàng (theo chuẩn SePay)",
  accountNumber: "Số tài khoản",
  bankAccountId: "Mã tài khoản SePay (UUID)",
  apiToken: "API Token",
  webhookSecret: "Khóa bí mật HMAC",
  webhookApiKey: "Webhook API Key",
};

function formatVerifiedAt(iso?: string | null): string {
  if (!iso) return "Chưa có xác minh";
  return new Date(iso).toLocaleString("vi-VN", {
    timeZone: "Asia/Ho_Chi_Minh",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function CheckStatusIcon({ status }: { status: string }) {
  if (status === "PASS") {
    return <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-green-700" aria-hidden="true" />;
  }
  if (status === "FAIL") {
    return <XCircle className="mt-0.5 size-4 shrink-0 text-red-700" aria-hidden="true" />;
  }
  return <Circle className="mt-0.5 size-4 shrink-0 text-slate-400" aria-hidden="true" />;
}

function SettingsField({
  field,
  label,
  hint,
  value,
  error,
  required = true,
  onChange,
}: {
  field: string;
  label: string;
  hint: string;
  value: string;
  error?: string;
  required?: boolean;
  onChange: (value: string) => void;
}) {
  return (
    <div className="space-y-2">
      <label htmlFor={`payment-${field}`} className="block text-sm font-medium text-foreground">
        {label} {required && <span className="text-red-700">*</span>}
      </label>
      <Input
        id={`payment-${field}`}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        inputMode={field === "accountNumber" ? "numeric" : undefined}
        autoComplete="off"
        aria-invalid={Boolean(error)}
        aria-describedby={`payment-${field}-hint`}
        className={`border-slate-300 bg-white ${field === "accountNumber" ? "font-medium tabular-nums" : ""}`}
      />
      <p
        id={`payment-${field}-hint`}
        className={error ? "text-sm text-red-700" : "text-sm text-slate-500"}
      >
        {error ?? hint}
      </p>
    </div>
  );
}

function SettingsSecret({
  field,
  label,
  hasSecret,
  replacing,
  value,
  error,
  onChange,
  onToggle,
}: {
  field: string;
  label: string;
  hasSecret: boolean;
  replacing: boolean;
  value: string;
  error?: string;
  onChange: (value: string) => void;
  onToggle: () => void;
}) {
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <label htmlFor={`payment-${field}`} className="text-sm font-medium text-foreground">
            {label} <span className="text-red-700">*</span>
          </label>
          {hasSecret && (
            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-xs font-medium text-emerald-800">
              <span className="size-1.5 rounded-full bg-emerald-600" aria-hidden="true" />
              Đã cài đặt
            </span>
          )}
        </div>
        {hasSecret && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="min-h-9"
            onClick={onToggle}
          >
            {replacing ? "Giữ khóa cũ" : "Thay khóa"}
          </Button>
        )}
      </div>
      <Input
        id={`payment-${field}`}
        type="password"
        value={hasSecret && !replacing ? "••••••••••••••••••••••••" : value}
        disabled={hasSecret && !replacing}
        autoComplete="new-password"
        onChange={(event) => onChange(event.target.value)}
        aria-invalid={Boolean(error)}
        aria-describedby={`payment-${field}-hint`}
        className={
          hasSecret && !replacing
            ? "border-slate-200 bg-slate-100 text-slate-500"
            : "border-slate-300 bg-white"
        }
      />
      <p
        id={`payment-${field}-hint`}
        className={error ? "text-sm text-red-700" : "text-sm text-slate-500"}
      >
        {error ??
          (hasSecret
            ? replacing
              ? "Nhập khóa mới hoặc bấm Giữ khóa cũ để hủy thay đổi khóa."
              : "Đã cấu hình. Bấm Thay khóa nếu cần cập nhật khóa mới."
            : "Chưa cấu hình. Nhập khóa mới.")}
      </p>
    </div>
  );
}

export function AdminPaymentSettingsView() {
  const { role } = useAuth();
  const [environment, setEnvironment] = useState<PaymentEnvironment>("LIVE");
  const [saved, setSaved] = useState<PaymentSettings | null>(null);
  const [draft, setDraft] = useState<PaymentSettingsDraft | null>(null);
  const [retry, setRetry] = useState(0);
  const [loadError, setLoadError] = useState(false);
  const [notice, setNotice] = useState("");
  const [errors, setErrors] = useState<
    Partial<Record<keyof PaymentSettingsDraft, string>>
  >({});
  const [replacing, setReplacing] = useState<Record<string, boolean>>({});
  const [confirm, setConfirm] = useState(false);
  const [saving, setSaving] = useState(false);
  const [checking, setChecking] = useState(false);
  const [check, setCheck] = useState<PaymentSettingsCheck | null>(null);
  const [testOpen, setTestOpen] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [copiedWebhook, setCopiedWebhook] = useState(false);
  const [copyWebhookNote, setCopyWebhookNote] = useState("");

  const generation = useRef(0);
  const mounted = useRef(true);
  const busyCheck = useRef(false);
  const busySave = useRef(false);
  const errorSummaryRef = useRef<HTMLDivElement | null>(null);
  const webhookInputRef = useRef<HTMLInputElement | null>(null);

  const changes = useMemo(
    () => (saved && draft ? summarizeChanges(draft, saved) : { count: 0, items: [] }),
    [draft, saved],
  );
  const dirty = changes.count > 0;

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  useEffect(() => {
    if (role !== "ADMIN") return;
    let active = true;
    generation.current++;
    setSaved(null);
    setDraft(null);
    setLoadError(false);
    setNotice("");
    setCheck(null);
    setErrors({});
    setReplacing({});
    void paymentSettingsApi
      .get(environment)
      .then((data) => {
        if (active) {
          setSaved(data);
          setDraft(settingsDraft(data));
        }
      })
      .catch(() => {
        if (active) setLoadError(true);
      });
    return () => {
      active = false;
    };
  }, [environment, retry, role]);

  useEffect(() => {
    if (!dirty) return;
    const handleBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };
    const handleDocumentClick = (event: MouseEvent) => {
      const target = event.target as HTMLElement | null;
      const anchor = target?.closest("a[href]") as HTMLAnchorElement | null;
      if (!anchor) return;
      const href = anchor.getAttribute("href") ?? "";
      if (!href || href.startsWith("#")) return;
      if (
        !window.confirm(
          "Bạn có thay đổi chưa lưu. Rời trang sẽ mất toàn bộ thay đổi?",
        )
      ) {
        event.preventDefault();
        event.stopPropagation();
      }
    };
    window.addEventListener("beforeunload", handleBeforeUnload);
    document.addEventListener("click", handleDocumentClick, true);
    return () => {
      window.removeEventListener("beforeunload", handleBeforeUnload);
      document.removeEventListener("click", handleDocumentClick, true);
    };
  }, [dirty]);

  function edit<K extends keyof PaymentSettingsDraft>(
    key: K,
    value: PaymentSettingsDraft[K],
  ) {
    generation.current++;
    setCheck(null);
    setNotice("");
    setErrors((prev) => {
      if (!prev[key]) return prev;
      const next = { ...prev };
      delete next[key];
      return next;
    });
    setDraft((previous) =>
      previous ? { ...previous, [key]: value } : previous,
    );
  }

  function cancel() {
    if (!saved) return;
    generation.current++;
    setDraft(settingsDraft(saved));
    setCheck(null);
    setErrors({});
    setReplacing({});
    setNotice("");
  }

  function validate() {
    if (!draft || !saved) return false;
    const next = validateSettings(draft, saved);
    setErrors(next);
    const keys = Object.keys(next);
    if (keys.length > 0) {
      setTimeout(() => {
        errorSummaryRef.current?.focus();
      }, 0);
      return false;
    }
    return true;
  }

  async function save() {
    if (!draft || busySave.current || !validate()) return;
    busySave.current = true;
    setSaving(true);
    setNotice("");
    try {
      const result = await paymentSettingsApi.save(settingsPayload(draft));
      if (!mounted.current) return;
      generation.current++;
      setSaved(result);
      setDraft(settingsDraft(result));
      setReplacing({});
      setCheck(null);
      setConfirm(false);
      setNotice("Đã lưu cấu hình thanh toán thành công.");
    } catch (error) {
      if (mounted.current) {
        setConfirm(false);
        setNotice(
          typeof error === "object" &&
            error &&
            "status" in error &&
            error.status === 409
            ? "Cấu hình đã thay đổi bởi người khác. Bản nháp được giữ lại; tải bản mới trước khi nhập lại."
            : "Không lưu được cấu hình. Bản nháp được giữ lại, vui lòng thử lại.",
        );
      }
    } finally {
      busySave.current = false;
      if (mounted.current) setSaving(false);
    }
  }

  async function runCheck() {
    if (!draft || busyCheck.current || !validate()) return;
    busyCheck.current = true;
    setChecking(true);
    setCheck(null);
    setNotice("");
    const version = generation.current;
    try {
      const result = await paymentSettingsApi.check(settingsPayload(draft));
      if (mounted.current && version === generation.current) setCheck(result);
    } catch {
      if (mounted.current && version === generation.current)
        setNotice("Không kiểm tra được cấu hình. Vui lòng thử lại.");
    } finally {
      busyCheck.current = false;
      if (mounted.current) setChecking(false);
    }
  }

  async function copyWebhookUrl(fullUrl: string) {
    setCopyWebhookNote("");
    try {
      await navigator.clipboard.writeText(fullUrl);
      setCopiedWebhook(true);
      setTimeout(() => {
        if (mounted.current) setCopiedWebhook(false);
      }, 2000);
    } catch {
      webhookInputRef.current?.focus();
      webhookInputRef.current?.select();
      setCopyWebhookNote("Không thể tự sao chép — nhấn Ctrl+C để chép.");
    }
  }

  if (role !== "ADMIN") {
    return (
      <p role="alert" className="p-6">
        Chỉ quản trị viên được truy cập cấu hình thanh toán.
      </p>
    );
  }
  if (loadError) {
    return (
      <Card className="m-4 space-y-4 p-6">
        <p role="alert">Không tải được cấu hình thanh toán.</p>
        <Button onClick={() => setRetry((value) => value + 1)}>Thử lại</Button>
      </Card>
    );
  }
  if (!saved || !draft) {
    return (
      <div
        role="status"
        className="m-6 animate-pulse rounded-xl bg-slate-200 p-12"
      >
        Đang tải cấu hình…
      </div>
    );
  }

  const webhookFullUrl = resolveWebhookFullUrl(saved);
  const errorEntries = Object.entries(errors).filter(
    ([, msg]) => Boolean(msg),
  ) as [keyof PaymentSettingsDraft, string][];
  const testDisabledReason = dirty
    ? "Lưu cấu hình trước khi mở kiểm thử."
    : environment !== saved.activeEnvironment
      ? "Chỉ mở kiểm thử trên môi trường đang vận hành."
      : !saved.persisted || saved.revision < 1
        ? "Cần lưu cấu hình ít nhất một lần trước khi kiểm thử."
        : "";
  const isLiveRunning = saved.activeEnvironment === "LIVE";

  return (
    <main
      className={`mx-auto max-w-6xl space-y-6 px-4 py-6 sm:px-6 lg:px-8 ${
        dirty ? "pb-28 scroll-pb-28" : "pb-10"
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
        <PageHeader
          title="Cài đặt thanh toán"
          description="Thiết lập tài khoản VietQR, kết nối SePay và xác minh nhận giao dịch tự động."
        />
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex flex-col items-start gap-1 sm:items-end">
            <label className="flex items-center gap-2 text-sm font-medium text-slate-700">
              <span>Môi trường</span>
              <select
                aria-label="Môi trường cấu hình"
                className="min-h-10 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium text-slate-900 shadow-2xs disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-500"
                value={environment}
                disabled={dirty || saving || checking}
                onChange={(event) =>
                  setEnvironment(event.target.value as PaymentEnvironment)
                }
              >
                <option value="LIVE">THẬT (LIVE)</option>
                <option value="TEST">THỬ (TEST)</option>
              </select>
            </label>
            {(dirty || saving || checking) && (
              <p className="text-xs font-medium text-amber-800">
                Khóa khi đang có nháp
              </p>
            )}
          </div>
          <Button
            type="button"
            variant="outline"
            className="min-h-10 gap-2 border-slate-300 bg-white"
            disabled={saving}
            onClick={() => setHistoryOpen(true)}
          >
            <History className="size-4 text-slate-600" aria-hidden="true" />
            Lịch sử
          </Button>
        </div>
      </div>

      {notice && (
        <div
          role="status"
          aria-live="polite"
          className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 bg-slate-50 p-3.5 text-sm"
        >
          <span>{notice}</span>
          {notice.includes("tải bản mới") && (
            <Button
              variant="link"
              className="h-auto p-0"
              onClick={() => setRetry((value) => value + 1)}
            >
              Tải bản mới
            </Button>
          )}
        </div>
      )}

      {errorEntries.length > 0 && (
        <div
          ref={errorSummaryRef}
          role="alert"
          tabIndex={-1}
          aria-labelledby="payment-error-summary-title"
          className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-900 focus:outline-2 focus:outline-red-700"
        >
          <div className="flex items-center gap-2 font-semibold">
            <AlertCircle className="size-4 shrink-0" aria-hidden="true" />
            <h2 id="payment-error-summary-title">
              Có {errorEntries.length} mục cần sửa trước khi tiếp tục:
            </h2>
          </div>
          <ul className="mt-2 list-disc space-y-1 pl-6">
            {errorEntries.map(([field, message]) => (
              <li key={field}>
                <a
                  href={`#payment-${field}`}
                  className="underline hover:no-underline"
                  onClick={(e) => {
                    e.preventDefault();
                    document.getElementById(`payment-${field}`)?.focus();
                  }}
                >
                  {fieldLabels[field] ?? field}: {message}
                </a>
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-[1fr_340px] lg:items-start">
        <fieldset disabled={saving} className="min-w-0 space-y-6">
          <Card className="space-y-5 border-slate-200 bg-white p-5 shadow-xs sm:p-6">
            <div className="flex items-center gap-2.5 border-b border-slate-100 pb-3">
              <span className="inline-flex size-6 items-center justify-center rounded-full bg-blue-50 text-xs font-semibold text-primary">
                1
              </span>
              <h2 className="text-base font-semibold text-foreground">
                Tài khoản nhận tiền
              </h2>
            </div>
            <div className="grid gap-5 sm:grid-cols-2">
              <SettingsField
                field="gateway"
                label="Ngân hàng (theo chuẩn SePay)"
                hint="VD: MBBank, Vietcombank, ACB"
                value={draft.gateway}
                error={errors.gateway}
                onChange={(value) => edit("gateway", value)}
              />
              <SettingsField
                field="accountNumber"
                label="Số tài khoản"
                hint="Giữ nguyên chữ số 0 ở đầu (5–19 chữ số)."
                value={draft.accountNumber}
                error={errors.accountNumber}
                onChange={(value) => edit("accountNumber", value)}
              />
            </div>
            <div className="flex items-start gap-3 rounded-lg border border-blue-200 bg-blue-50/70 p-4 text-sm text-slate-800">
              <Info className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden="true" />
              <p>
                Chỉ áp dụng cho hóa đơn tạo mới. Hóa đơn và mã QR đã phát hành vẫn
                giữ nguyên tài khoản cũ.
              </p>
            </div>
          </Card>

          <Card className="space-y-5 border-slate-200 bg-white p-5 shadow-xs sm:p-6">
            <div className="flex items-center gap-2.5 border-b border-slate-100 pb-3">
              <span className="inline-flex size-6 items-center justify-center rounded-full bg-blue-50 text-xs font-semibold text-primary">
                2
              </span>
              <h2 className="text-base font-semibold text-foreground">
                Kết nối SePay &amp; Webhook
              </h2>
            </div>

            <SettingsField
              field="bankAccountId"
              label="Mã tài khoản SePay (UUID)"
              hint="Lấy tại: SePay > Tài khoản ngân hàng > Chi tiết."
              value={draft.bankAccountId}
              error={errors.bankAccountId}
              onChange={(value) => edit("bankAccountId", value)}
            />

            <SettingsSecret
              field="apiToken"
              label="API Token"
              hasSecret={saved.hasApiToken}
              replacing={Boolean(replacing.apiToken)}
              value={draft.apiToken ?? ""}
              error={errors.apiToken}
              onChange={(value) => edit("apiToken", value)}
              onToggle={() => {
                setReplacing((previous) => ({
                  ...previous,
                  apiToken: !previous.apiToken,
                }));
                edit("apiToken", "");
              }}
            />

            <div className="space-y-2">
              <span className="block text-sm font-medium text-foreground">
                Phương thức xác thực Webhook
              </span>
              <div
                role="radiogroup"
                aria-label="Phương thức xác thực Webhook"
                className="grid gap-3 sm:grid-cols-2"
              >
                {(
                  [
                    { value: "hmac", label: "HMAC-SHA256" },
                    { value: "apikey", label: "API Key" },
                  ] as const
                ).map((option) => {
                  const selected = draft.authMethod === option.value;
                  return (
                    <label
                      key={option.value}
                      className={`flex min-h-11 cursor-pointer items-center gap-2.5 rounded-md border px-3.5 py-2 text-sm font-medium transition-colors ${
                        selected
                          ? "border-primary bg-blue-50/60 text-primary"
                          : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                      }`}
                    >
                      <input
                        type="radio"
                        name="payment-auth-method"
                        value={option.value}
                        checked={selected}
                        onChange={() => edit("authMethod", option.value)}
                      />
                      <span>{option.label}</span>
                    </label>
                  );
                })}
              </div>
            </div>

            {draft.authMethod === "hmac" ? (
              <SettingsSecret
                field="webhookSecret"
                label="Khóa bí mật HMAC"
                hasSecret={saved.hasWebhookSecret}
                replacing={Boolean(replacing.webhookSecret)}
                value={draft.webhookSecret ?? ""}
                error={errors.webhookSecret}
                onChange={(value) => edit("webhookSecret", value)}
                onToggle={() => {
                  setReplacing((previous) => ({
                    ...previous,
                    webhookSecret: !previous.webhookSecret,
                  }));
                  edit("webhookSecret", "");
                }}
              />
            ) : (
              <SettingsSecret
                field="webhookApiKey"
                label="Webhook API Key"
                hasSecret={saved.hasWebhookApiKey}
                replacing={Boolean(replacing.webhookApiKey)}
                value={draft.webhookApiKey ?? ""}
                error={errors.webhookApiKey}
                onChange={(value) => edit("webhookApiKey", value)}
                onToggle={() => {
                  setReplacing((previous) => ({
                    ...previous,
                    webhookApiKey: !previous.webhookApiKey,
                  }));
                  edit("webhookApiKey", "");
                }}
              />
            )}

            <div className="space-y-2">
              <label
                htmlFor="payment-webhook-url"
                className="block text-sm font-medium text-foreground"
              >
                Đường dẫn Webhook hoàn chỉnh (dán trực tiếp vào SePay)
              </label>
              <div className="flex flex-wrap gap-2">
                <Input
                  ref={webhookInputRef}
                  id="payment-webhook-url"
                  readOnly
                  value={webhookFullUrl}
                  className="min-w-0 flex-1 bg-slate-50 font-mono text-xs sm:text-sm"
                />
                <Button
                  type="button"
                  variant="outline"
                  className="min-h-11 gap-2"
                  onClick={() => void copyWebhookUrl(webhookFullUrl)}
                >
                  {copiedWebhook ? (
                    <>
                      <Check className="size-4" aria-hidden="true" />
                      Đã chép
                    </>
                  ) : (
                    <>
                      <Copy className="size-4" aria-hidden="true" />
                      Sao chép
                    </>
                  )}
                </Button>
              </div>
              {copyWebhookNote && (
                <p role="status" aria-live="polite" className="text-xs text-amber-800">
                  {copyWebhookNote}
                </p>
              )}
            </div>
          </Card>
        </fieldset>

        <aside className="order-first space-y-5 lg:order-none lg:sticky lg:top-6">
          <Card className="space-y-3 border-slate-200 bg-white p-5 shadow-xs">
            <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-600">
              Trạng thái hoạt động
            </h2>
            <div
              className={`rounded-lg p-3.5 text-sm ${
                saved.persisted
                  ? "bg-emerald-50 text-emerald-950"
                  : "bg-amber-50 text-amber-950"
              }`}
            >
              <p className="flex items-center gap-2 font-semibold">
                <span
                  className={`size-2 rounded-full ${
                    saved.persisted ? "bg-emerald-600" : "bg-amber-600"
                  }`}
                  aria-hidden="true"
                />
                {saved.persisted ? "ĐANG NHẬN TIỀN" : "CHƯA LƯU CẤU HÌNH"}
              </p>
              <dl className="mt-3 space-y-1.5 text-xs sm:text-sm">
                <div className="flex justify-between gap-2">
                  <dt className="text-slate-600">Đang vận hành:</dt>
                  <dd className="font-medium">
                    {isLiveRunning ? "THẬT (LIVE)" : "THỬ (TEST)"}
                  </dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-slate-600">Tài khoản:</dt>
                  <dd className="font-medium tabular-nums">
                    {saved.gateway || "Chưa có"} {maskPaymentAccount(saved.accountNumber)}
                  </dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-slate-600">Xác minh:</dt>
                  <dd className="font-medium tabular-nums">
                    {formatVerifiedAt(saved.lastVerifiedAt)}
                  </dd>
                </div>
              </dl>
            </div>
          </Card>

          <Card className="space-y-4 border-slate-200 bg-white p-5 shadow-xs">
            <div>
              <h2 className="text-base font-semibold text-foreground">
                Kiểm tra bản nháp
              </h2>
              <p className="mt-1 text-xs text-slate-500">
                {draft.gateway || "Ngân hàng"} /{" "}
                {maskPaymentAccount(draft.accountNumber)} · Không đổi cấu hình đang chạy
              </p>
            </div>
            <ul aria-live="polite" className="space-y-2.5 text-sm">
              {(
                check?.checks ??
                Object.keys(checkLabels).map((code) => ({
                  code,
                  status: "SKIPPED",
                  message: "Chưa kiểm tra.",
                }))
              ).map((item) => (
                <li
                  key={item.code}
                  className="flex items-start gap-2.5 rounded-md border border-slate-200 p-3"
                >
                  <CheckStatusIcon status={item.status} />
                  <div className="min-w-0">
                    <p className="font-medium text-slate-900">
                      {checkLabels[item.code] ?? item.code} —{" "}
                      {statusLabels[item.status] ?? "Chưa xác minh"}
                    </p>
                    <p className="mt-0.5 text-xs text-slate-500">{item.message}</p>
                  </div>
                </li>
              ))}
            </ul>
            <Button
              type="button"
              variant="outline"
              className="min-h-11 w-full"
              disabled={checking || saving}
              onClick={() => void runCheck()}
            >
              {checking ? "Đang kiểm tra…" : "Kiểm tra bản nháp"}
            </Button>
          </Card>

          <Card className="space-y-3 border-slate-200 bg-white p-5 shadow-xs">
            <h2 className="text-base font-semibold text-foreground">
              Chạy thử nhận giao dịch
            </h2>
            <p className="text-sm text-slate-600">
              Chuyển thử 1.000–100.000 ₫ để kiểm chứng webhook. Khoản test không
              ghi doanh thu và không tự hoàn tiền.
            </p>
            <Button
              type="button"
              className="min-h-11 w-full"
              disabled={Boolean(testDisabledReason) || checking || saving}
              onClick={() => setTestOpen(true)}
            >
              Mở kiểm thử QR…
            </Button>
            {testDisabledReason && (
              <p className="text-xs text-amber-800">{testDisabledReason}</p>
            )}
          </Card>
        </aside>
      </div>

      {dirty && (
        <div
          role="region"
          aria-label="Thanh lưu thay đổi"
          className="fixed inset-x-0 bottom-0 z-40 border-t border-slate-200 bg-white/95 shadow-lg backdrop-blur"
        >
          <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6 lg:px-8">
            <p className="text-sm font-medium text-slate-800">
              Có {changes.count} thay đổi chưa lưu{" "}
              <span className="hidden text-slate-500 sm:inline">
                · Đổi môi trường tạm khóa
              </span>
            </p>
            <div className="flex items-center gap-2.5">
              <Button
                type="button"
                variant="outline"
                className="min-h-11"
                disabled={saving}
                onClick={cancel}
              >
                <span className="sm:hidden">Hủy</span>
                <span className="hidden sm:inline">Hủy thay đổi</span>
              </Button>
              <Button
                type="button"
                className="min-h-11"
                disabled={saving || checking}
                onClick={() => {
                  if (validate()) setConfirm(true);
                }}
              >
                Lưu cấu hình
              </Button>
            </div>
          </div>
        </div>
      )}

      <Dialog
        open={confirm}
        onOpenChange={(value) => {
          if (!saving) setConfirm(value);
        }}
      >
        <DialogContent className="max-h-[90dvh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>
              Xác nhận lưu cấu hình (
              {environment === "LIVE" ? "Môi trường THẬT" : "Môi trường THỬ"})
            </DialogTitle>
            <DialogDescription>
              Hóa đơn mới sẽ dùng cấu hình mới. Tiếp tục theo dõi tài khoản cũ
              cho các giao dịch chuyển về muộn.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2 rounded-lg border border-slate-200 bg-slate-50 p-4 text-sm">
            <p className="font-medium text-slate-900">Tóm tắt thay đổi:</p>
            <ul className="space-y-1.5 text-slate-700">
              {changes.items.map((item) => (
                <li key={item.label}>
                  <span className="font-medium">{item.label}:</span>{" "}
                  <span className="tabular-nums">{item.detail}</span>
                </li>
              ))}
            </ul>
          </div>
          <DialogFooter>
            <Button
              variant="outline"
              className="min-h-11"
              disabled={saving}
              onClick={() => setConfirm(false)}
            >
              Quay lại
            </Button>
            <Button
              className="min-h-11"
              disabled={saving}
              onClick={() => void save()}
            >
              {saving ? "Đang lưu…" : "Xác nhận lưu"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {testOpen && (
        <PaymentTestDialog
          settings={saved}
          onClose={() => setTestOpen(false)}
          onVerified={() => setRetry((value) => value + 1)}
        />
      )}

      <PaymentHistorySheet
        open={historyOpen}
        environment={environment}
        onOpenChange={setHistoryOpen}
      />
    </main>
  );
}
