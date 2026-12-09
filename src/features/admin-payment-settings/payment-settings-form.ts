import type {
  PaymentSettings,
  PaymentSettingsDraft,
} from "@/lib/api/payment-settings.api";

const GATEWAY_REGEX = /^[A-Za-z0-9 -]{1,100}$/;
const ACCOUNT_NUMBER_REGEX = /^[0-9]{5,19}$/;
const UUID_REGEX = /^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i;
const SECRET_CONTROL_CHAR_REGEX = /[\r\n\t\0]/;
const MASKED_VALUE_REGEX = /[•*]{4,}/;

export function settingsDraft(saved: PaymentSettings): PaymentSettingsDraft {
  return {
    environment: saved.environment,
    expectedRevision: saved.revision,
    accountNumber: saved.accountNumber,
    gateway: saved.gateway,
    bankAccountId: saved.bankAccountId,
    authMethod: saved.authMethod,
    apiToken: "",
    webhookSecret: "",
    webhookApiKey: "",
  };
}

export function settingsPayload(
  draft: PaymentSettingsDraft,
): PaymentSettingsDraft {
  const { apiToken, webhookSecret, webhookApiKey, ...fields } = draft;
  const trimmedToken = apiToken?.trim();
  const trimmedSecret = webhookSecret?.trim();
  const trimmedApiKey = webhookApiKey?.trim();
  return {
    ...fields,
    gateway: fields.gateway.replace(/[\u0000-\u001F\u200B\uFEFF]/g, "").trim(),
    bankAccountId: fields.bankAccountId.trim().toLowerCase(),
    ...(trimmedToken ? { apiToken: trimmedToken } : {}),
    ...(draft.authMethod === "hmac" && trimmedSecret
      ? { webhookSecret: trimmedSecret }
      : {}),
    ...(draft.authMethod === "apikey" && trimmedApiKey
      ? { webhookApiKey: trimmedApiKey }
      : {}),
  };
}

export function validateSettings(
  draft: PaymentSettingsDraft,
  saved: PaymentSettings,
) {
  const errors: Partial<Record<keyof PaymentSettingsDraft, string>> = {};
  const trimmedGateway = draft.gateway
    .replace(/[\u0000-\u001F\u200B\uFEFF]/g, "")
    .trim();

  if (!trimmedGateway || !GATEWAY_REGEX.test(trimmedGateway)) {
    errors.gateway =
      "Nhập tên ngân hàng chuẩn SePay (1–100 ký tự, chỉ chữ, số, khoảng trắng, gạch ngang).";
  } else if (draft.environment === "LIVE" && /test/i.test(trimmedGateway)) {
    errors.gateway = "Môi trường THẬT (LIVE) không chấp nhận ngân hàng thử nghiệm.";
  }

  if (!ACCOUNT_NUMBER_REGEX.test(draft.accountNumber)) {
    errors.accountNumber =
      "Nhập đúng 5–19 chữ số (0–9), giữ số 0 ở đầu, không chứa khoảng trắng hoặc ký tự đặc biệt.";
  } else if (draft.environment === "LIVE" && /^0+$/.test(draft.accountNumber)) {
    errors.accountNumber = "Môi trường THẬT (LIVE) cần số tài khoản thật.";
  }

  if (!UUID_REGEX.test(draft.bankAccountId.trim())) {
    errors.bankAccountId =
      "Nhập đúng mã UUID tài khoản do SePay cung cấp (VD: 8f9c2a1b-4d5e-4c7a-9b12-001122334455).";
  }

  const rawToken = draft.apiToken ?? "";
  const trimmedToken = rawToken.trim();
  if (rawToken && SECRET_CONTROL_CHAR_REGEX.test(rawToken)) {
    errors.apiToken =
      "API Token phải từ 1 đến 4096 ký tự, không chứa ký tự xuống dòng.";
  } else if (trimmedToken && MASKED_VALUE_REGEX.test(trimmedToken)) {
    errors.apiToken = "Không nhập chuỗi đã che làm khóa mới.";
  } else if (!trimmedToken && !saved.hasApiToken) {
    errors.apiToken = "Cần nhập API Token từ SePay.";
  } else if (trimmedToken.length > 4096) {
    errors.apiToken =
      "API Token phải từ 1 đến 4096 ký tự, không chứa ký tự xuống dòng.";
  }

  const secretField =
    draft.authMethod === "hmac" ? "webhookSecret" : "webhookApiKey";
  const hasSecret =
    draft.authMethod === "hmac"
      ? saved.hasWebhookSecret
      : saved.hasWebhookApiKey;
  const rawSecret = draft[secretField] ?? "";
  const trimmedSecret = rawSecret.trim();
  if (rawSecret && SECRET_CONTROL_CHAR_REGEX.test(rawSecret)) {
    errors[secretField] =
      "Khóa xác thực webhook cần từ 32 đến 4096 ký tự, không chứa ký tự xuống dòng.";
  } else if (trimmedSecret && MASKED_VALUE_REGEX.test(trimmedSecret)) {
    errors[secretField] = "Không nhập chuỗi đã che làm khóa mới.";
  } else if (
    (!trimmedSecret && !hasSecret) ||
    (trimmedSecret && (trimmedSecret.length < 32 || trimmedSecret.length > 4096))
  ) {
    errors[secretField] =
      "Khóa xác thực webhook cần từ 32 đến 4096 ký tự, không chứa ký tự xuống dòng.";
  }

  return errors;
}

export const maskPaymentAccount = (account: string) =>
  account ? `••••${account.slice(-4)}` : "Chưa cấu hình";

export function resolveWebhookFullUrl(saved: PaymentSettings): string {
  if (saved.webhookFullUrl && /^https?:\/\//i.test(saved.webhookFullUrl)) {
    return saved.webhookFullUrl;
  }
  const base = (process.env.NEXT_PUBLIC_API_URL ?? "")
    .trim()
    .replace(/\/+$/, "");
  if (!base) return saved.webhookFullUrl || saved.webhookUrl;
  return `${base}${saved.webhookUrl.startsWith("/") ? "" : "/"}${saved.webhookUrl}`;
}

export function summarizeChanges(
  draft: PaymentSettingsDraft,
  saved: PaymentSettings,
): { count: number; items: { label: string; detail: string }[] } {
  const items: { label: string; detail: string }[] = [];
  const trimmedGateway = draft.gateway.trim();
  if (
    trimmedGateway !== saved.gateway ||
    draft.accountNumber !== saved.accountNumber
  ) {
    items.push({
      label: "Tài khoản nhận tiền",
      detail: `${saved.gateway || "Chưa có"} ${maskPaymentAccount(saved.accountNumber)} → ${trimmedGateway} ${maskPaymentAccount(draft.accountNumber)}`,
    });
  }
  if (draft.bankAccountId.trim().toLowerCase() !== saved.bankAccountId.toLowerCase()) {
    items.push({
      label: "Mã tài khoản SePay",
      detail: draft.bankAccountId.trim().toLowerCase(),
    });
  }
  if (draft.apiToken?.trim()) {
    items.push({
      label: "API Token",
      detail: "Thay khóa mới",
    });
  }
  const activeSecretChanged =
    draft.authMethod === "hmac"
      ? Boolean(draft.webhookSecret?.trim())
      : Boolean(draft.webhookApiKey?.trim());
  if (draft.authMethod !== saved.authMethod || activeSecretChanged) {
    const methodLabel =
      draft.authMethod === "hmac" ? "HMAC-SHA256" : "API Key";
    items.push({
      label: "Xác thực Webhook",
      detail: `${methodLabel} (${activeSecretChanged ? "thay khóa mới" : "giữ nguyên khóa"})`,
    });
  }
  return { count: items.length, items };
}
