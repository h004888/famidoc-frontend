'use client';

import React, { Fragment, useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { Download, ExternalLink, FileText, Image as ImageIcon, X } from 'lucide-react';
import { BankSelectorCombobox } from '@/components/shared/bank-selector-combobox';
import { FacilityAreaFields } from '@/components/shared/facility-area-fields';
import { SubmissionConfirmDialog } from '@/components/shared/submission-confirm-dialog';
import { VietQrPreviewCard } from '@/components/shared/vietqr-preview-card';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { VnDateCalendarPicker } from '@/components/ui/vn-date-calendar-picker';
import {
  normalizeLegalProfile,
  validateLegalProfile,
  type LegalProfileFormValues,
} from '@/features/facility-legal/utils/legal-profile-validation';
import { useVietQrBanks } from '@/hooks/use-vietqr-banks';
import { extractErrorMessage, extractInvalidParams } from '@/lib/api/error-handler';
import type { AdminFacilityItem, FacilityLegalDocumentItem } from '@/lib/api/facilities.api';
import { profileApi } from '@/lib/api/profile.api';
import { formatIsoToVnDate, getTodayInVietnamYmd, parseVnDateInputToIso } from '@/lib/date-vn';
import { composeFacilityAddress, facilityStreetAddress, validateFacilityArea } from '@/lib/utils/facility-address';
import {
  buildVietQrQuickLinkUrl,
  formatFacilityBankName,
  hasNonAsciiCharacters,
  normalizeVietQrAccountHolder,
  resolveBankByInput,
  resolveVietQrBankId,
} from '@/lib/vietqr';

const TEXT_FIELDS = [
  ['facilityName', 'Tên cơ sở y tế'],
  ['representativeName', 'Người đại diện pháp luật'],
  ['licenseNumber', 'Số giấy phép hoạt động'],
  ['licenseIssuer', 'Cơ quan cấp giấy phép'],
  ['licenseDate', 'Ngày cấp giấy phép (dd/mm/yyyy)'],
  ['address', 'Địa chỉ cụ thể (Số nhà, tên đường)'],
  ['bankAccountNumber', 'Số tài khoản ngân hàng'],
  ['bankAccountHolder', 'Chủ tài khoản'],
] as const;

type FieldKey = (typeof TEXT_FIELDS)[number][0] | 'bankName' | 'provinceName' | 'wardName';
const ADDRESS_KEYS: FieldKey[] = ['address', 'provinceName', 'wardName'];
type Values = Record<FieldKey, string>;

const MAX_FILES = 5;
const MAX_FILE_BYTES = 10 * 1024 * 1024;
const ALLOWED_EXT_REGEX = /\.(pdf|png|jpe?g)$/i;

const formatFileSize = (bytes: number) => {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
};

const fileKey = (f: File) => `${f.name}-${f.size}-${f.lastModified}`;

const FIELD_LABELS: Record<FieldKey, string> = {
  ...Object.fromEntries(TEXT_FIELDS),
  bankName: 'Ngân hàng thụ hưởng',
  provinceName: 'Tỉnh / Thành phố',
  wardName: 'Phường / Xã',
} as Record<FieldKey, string>;

const formatVnDateMask = (raw: string) => {
  const digits = raw.replace(/\D/g, '').slice(0, 8);
  if (digits.length <= 2) return digits;
  if (digits.length <= 4) return `${digits.slice(0, 2)}/${digits.slice(2)}`;
  return `${digits.slice(0, 2)}/${digits.slice(2, 4)}/${digits.slice(4)}`;
};

const toValues = (facility: AdminFacilityItem): Values => ({
  facilityName: facility.facilityName || '',
  representativeName: facility.representativeName || '',
  licenseNumber: facility.operatingLicense || '',
  licenseIssuer: facility.licenseIssuer || '',
  licenseDate: facility.licenseDate ? formatIsoToVnDate(facility.licenseDate) : '',
  address: facilityStreetAddress(facility),
  provinceName: facility.provinceName || '',
  wardName: facility.wardName || '',
  bankName: facility.bankName || '',
  bankAccountNumber: facility.bankAccount || '',
  bankAccountHolder: facility.bankAccountHolder || '',
});

/** Form chỉnh sửa pháp lý & ngân hàng: chỉ gửi trường đã đổi và tệp thay thế. */
export function FacilityRevisionForm({
  facility,
  onSubmitted,
  onCancel,
  onDirtyChange,
  existingOperatingDocs,
  existingBusinessDocs,
}: {
  facility: AdminFacilityItem;
  onSubmitted: () => void;
  onCancel?: () => void;
  onDirtyChange?: (dirty: boolean) => void;
  existingOperatingDocs?: FacilityLegalDocumentItem[];
  existingBusinessDocs?: FacilityLegalDocumentItem[];
}) {
  const [initial] = useState(() => toValues(facility));
  const [values, setValues] = useState(initial);
  const [bank, setBank] = useState({ bin: facility.bankBin || '', code: facility.bankCode || '' });
  const [operatingFiles, setOperatingFiles] = useState<File[]>([]);
  const [businessFiles, setBusinessFiles] = useState<File[]>([]);
  const [previewFile, setPreviewFile] = useState<{
    title: string;
    fileName: string;
    url: string;
    isImage: boolean;
  } | null>(null);
  const previewUrlRef = useRef<string | null>(null);
  useEffect(() => {
    return () => {
      if (previewUrlRef.current) {
        URL.revokeObjectURL(previewUrlRef.current);
        previewUrlRef.current = null;
      }
    };
  }, []);
  const openLocalPreview = (file: File, title: string) => {
    if (previewUrlRef.current) URL.revokeObjectURL(previewUrlRef.current);
    const url = URL.createObjectURL(file);
    previewUrlRef.current = url;
    const isImage = file.type.startsWith('image/') || /\.(png|jpe?g)$/i.test(file.name);
    setPreviewFile({ title, fileName: file.name, url, isImage });
  };
  const closeLocalPreview = () => {
    if (previewUrlRef.current) {
      URL.revokeObjectURL(previewUrlRef.current);
      previewUrlRef.current = null;
    }
    setPreviewFile(null);
  };
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [pendingConfirm, setPendingConfirm] = useState<{
    form: FormData;
    summaryItems: Array<{ label: string; value: string }>;
  } | null>(null);
  const { banks, isLoading } = useVietQrBanks();

  const set = (key: FieldKey, value: string) => setValues((prev) => ({ ...prev, [key]: value }));
  const selectedBank = resolveBankByInput(banks, {
    bankBin: bank.bin,
    bankCode: bank.code,
    bankName: values.bankName,
  });
  const previewBankId = resolveVietQrBankId(banks, {
    bankBin: selectedBank?.bin || bank.bin,
    bankCode: selectedBank?.code || bank.code,
    bankName: values.bankName,
  });
  const [debouncedQr, setDebouncedQr] = useState({
    bankId: previewBankId,
    accountNumber: values.bankAccountNumber,
    accountName: values.bankAccountHolder,
  });
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedQr({
        bankId: previewBankId,
        accountNumber: values.bankAccountNumber,
        accountName: values.bankAccountHolder,
      });
    }, 500);
    return () => clearTimeout(timer);
  }, [previewBankId, values.bankAccountNumber, values.bankAccountHolder]);
  const previewQrUrl = buildVietQrQuickLinkUrl({
    bankId: debouncedQr.bankId,
    accountNumber: debouncedQr.accountNumber,
    accountName: debouncedQr.accountName,
    template: 'compact2',
  });

  const isDirty =
    (Object.keys(values) as FieldKey[]).some((key) => values[key] !== initial[key]) ||
    operatingFiles.length > 0 ||
    businessFiles.length > 0;
  useEffect(() => {
    onDirtyChange?.(isDirty);
  }, [isDirty, onDirtyChange]);

  const focusFirstInvalid = (nextErrors: Record<string, string>) => {
    const firstKey = Object.keys(nextErrors)[0];
    if (!firstKey) return;
    const el = document.getElementById(`revision-${firstKey}`);
    if (el) {
      el.scrollIntoView?.({ behavior: 'smooth', block: 'center' });
      el.focus();
    }
  };

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    const formValues: LegalProfileFormValues = {
      ...values,
      taxCode: facility.taxCode || '',
      licenseDateIso: parseVnDateInputToIso(values.licenseDate),
      licenseDateRaw: values.licenseDate,
      todayIso: getTodayInVietnamYmd(),
      hotline: facility.phone || '',
      // Tệp là tùy chọn khi chỉnh sửa; số lượng giả để bỏ quy tắc bắt buộc tệp.
      operatingFileCount: 1,
      businessFileCount: 1,
    };
    const normalized = normalizeLegalProfile(formValues);
    const allErrors = validateLegalProfile(formValues) as Record<string, string>;
    const changed = (Object.keys(values) as FieldKey[]).filter((key) => values[key] !== initial[key]);
    const addressChanged = changed.some((key) => ADDRESS_KEYS.includes(key));
    const nextErrors: Record<string, string> = {
      ...Object.fromEntries(changed.filter((key) => allErrors[key]).map((key) => [key, allErrors[key]])),
      ...(addressChanged ? validateFacilityArea(values, true) : {}),
    };
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) {
      toast.error('Vui lòng kiểm tra các trường có thông báo lỗi.');
      focusFirstInvalid(nextErrors);
      return;
    }
    if (changed.length === 0 && !operatingFiles.length && !businessFiles.length) {
      toast.error('Không có thay đổi nào để gửi duyệt.');
      return;
    }

    const form = new FormData();
    for (const key of changed) {
      if (!ADDRESS_KEYS.includes(key)) form.append(key, normalized[key as keyof typeof normalized] as string);
    }
    // Địa chỉ, Tỉnh/Thành, Phường/Xã luôn được gửi cùng nhau.
    if (addressChanged) {
      form.append('address', normalized.address);
      form.append('provinceName', values.provinceName);
      form.append('wardName', values.wardName);
    }
    if (changed.includes('bankName')) {
      if (bank.bin) form.append('bankBin', bank.bin);
      if (bank.code) form.append('bankCode', bank.code);
    }
    operatingFiles.forEach((file) => form.append('operatingLicenseFiles', file));
    businessFiles.forEach((file) => form.append('businessLicenseFiles', file));

    const summaryItems: Array<{ label: string; value: string }> = changed.map((key) => ({
      label: FIELD_LABELS[key] ?? key,
      value:
        key === 'provinceName' || key === 'wardName'
          ? values[key]
          : String((normalized as unknown as Record<string, unknown>)[key] ?? values[key]),
    }));
    if (operatingFiles.length) {
      summaryItems.push({
        label: 'Giấy phép hoạt động thay thế',
        value: `${operatingFiles.length} tệp`,
      });
    }
    if (businessFiles.length) {
      summaryItems.push({
        label: 'Giấy phép kinh doanh thay thế',
        value: `${businessFiles.length} tệp`,
      });
    }

    setPendingConfirm({
      form,
      summaryItems,
    });
  };

  const executeConfirmSubmit = async () => {
    if (!pendingConfirm) return;
    setSaving(true);
    try {
      await profileApi.submitRevision('facilities', pendingConfirm.form);
      setPendingConfirm(null);
      toast.success('Đã gửi bản chỉnh sửa, đang chờ Admin duyệt.');
      onSubmitted();
    } catch (err) {
      setPendingConfirm(null);
      setErrors(extractInvalidParams(err));
      toast.error(extractErrorMessage(err, 'Không thể gửi bản chỉnh sửa.'));
    } finally {
      setSaving(false);
    }
  };

  const fileInput = (
    id: string,
    label: string,
    files: File[],
    onChange: (next: File[]) => void,
    existingDocs?: FacilityLegalDocumentItem[],
  ) => {
    const isFull = files.length >= MAX_FILES;
    return (
      <div className="md:col-span-2 space-y-2 rounded-lg border border-border bg-surface-subtle p-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <label htmlFor={id} className="text-xs font-semibold text-foreground">{label}</label>
          <span className="rounded-full border border-border bg-background px-2 py-0.5 text-xs font-semibold text-muted-foreground tabular-nums">
            {files.length}/{MAX_FILES} tệp
          </span>
        </div>
        <input
          id={id}
          type="file"
          multiple
          disabled={isFull}
          accept=".pdf,.png,.jpg,.jpeg"
          className="sr-only peer"
          onChange={(e) => {
            const picked = Array.from(e.target.files ?? []);
            e.target.value = '';
            if (!picked.length) return;
            const seen = new Set(files.map(fileKey));
            const valid: File[] = [];
            let badExt = 0;
            let oversized = 0;
            let duplicated = 0;
            for (const f of picked) {
              if (!ALLOWED_EXT_REGEX.test(f.name)) {
                badExt += 1;
                continue;
              }
              if (f.size > MAX_FILE_BYTES) {
                oversized += 1;
                continue;
              }
              const k = fileKey(f);
              if (seen.has(k)) {
                duplicated += 1;
                continue;
              }
              seen.add(k);
              valid.push(f);
            }
            if (badExt > 0) toast.error(`Bỏ qua ${badExt} tệp sai định dạng (chỉ nhận PDF, PNG, JPG/JPEG).`);
            if (oversized > 0) toast.error(`Bỏ qua ${oversized} tệp vượt quá 10MB.`);
            if (duplicated > 0) toast.info(`Đã bỏ qua ${duplicated} tệp trùng lặp.`);
            const combined = [...files, ...valid];
            if (combined.length > MAX_FILES) {
              toast.error(`Chỉ giữ lại tối đa ${MAX_FILES} tệp cho mỗi loại giấy phép.`);
              onChange(combined.slice(0, MAX_FILES));
              return;
            }
            onChange(combined);
          }}
        />
        <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-md border border-dashed border-border bg-background px-3 py-2.5 peer-focus-visible:ring-[3px] peer-focus-visible:ring-ring/50">
          <div className="flex flex-wrap items-center gap-2.5">
            <label
              htmlFor={id}
              aria-disabled={isFull}
              className={`inline-flex items-center rounded-md border border-border bg-background px-3 py-1.5 text-xs font-semibold transition-colors ${
                isFull
                  ? 'cursor-not-allowed opacity-50 text-muted-foreground'
                  : 'cursor-pointer text-primary hover:bg-muted'
              }`}
            >
              Chọn tệp
            </label>
            <span className="text-xs text-muted-foreground">
              {isFull
                ? `Đã đủ ${MAX_FILES}/${MAX_FILES} tệp — xóa bớt để thêm tệp mới`
                : 'PDF, PNG, JPG/JPEG · tối đa 10MB/tệp'}
            </span>
          </div>
          {files.length > 0 && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="h-auto px-2 py-1 text-xs font-semibold text-destructive hover:text-destructive"
              onClick={() => onChange([])}
            >
              Bỏ chọn tất cả
            </Button>
          )}
        </div>
        <p className="text-xs text-muted-foreground">
          {files.length
            ? existingDocs?.length
              ? `${files.length} tệp mới sẽ thay thế cho: ${existingDocs.map((d) => d.fileName).join(', ')}`
              : `${files.length} tệp sẽ thay thế bộ tệp hiện tại khi Admin duyệt.`
            : 'Bỏ trống nếu không thay đổi.'}
        </p>
        {files.length > 0 && (
          <ul className="space-y-2 pt-1" aria-label={`Danh sách tệp đã chọn cho ${label}`}>
            {files.map((file, index) => {
              const isImage = file.type.startsWith('image/') || /\.(png|jpe?g)$/i.test(file.name);
              return (
                <li
                  key={fileKey(file)}
                  className="flex items-center justify-between gap-2 rounded-md border border-border bg-background px-3 py-2 text-xs"
                >
                  <div className="flex min-w-0 items-center gap-2">
                    {isImage ? (
                      <ImageIcon className="size-4 shrink-0 text-primary" />
                    ) : (
                      <FileText className="size-4 shrink-0 text-primary" />
                    )}
                    <span className="truncate font-medium text-foreground" title={file.name}>
                      {file.name}
                    </span>
                    <span className="shrink-0 text-muted-foreground tabular-nums">
                      ({formatFileSize(file.size)})
                    </span>
                  </div>
                  <div className="flex shrink-0 items-center gap-1">
                    <button
                      type="button"
                      onClick={() => openLocalPreview(file, label)}
                      className="min-h-11 sm:min-h-0 px-2 text-xs font-semibold text-primary hover:underline cursor-pointer"
                    >
                      Xem
                    </button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      onClick={() => onChange(files.filter((_, idx) => idx !== index))}
                      className="size-11 sm:size-8 text-muted-foreground hover:text-destructive"
                      aria-label={`Bỏ tệp ${file.name}`}
                      title={`Bỏ tệp ${file.name}`}
                    >
                      <X className="size-4" />
                    </Button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    );
  };

  return (
    <form onSubmit={submit} noValidate className="space-y-4 border-t border-border pt-4">
      <div className="rounded-md border border-border bg-surface-subtle px-3.5 py-2.5 text-xs text-muted-foreground space-y-1">
        <p>
          <strong className="text-foreground">Mã số thuế (bất biến theo hợp đồng):</strong>{' '}
          <span className="tabular-nums font-semibold text-foreground">{facility.taxCode || '—'}</span>
        </p>
        <p>
          Hotline và Email liên hệ sửa trực tiếp ở mục Thông tin liên hệ &amp; nhận diện.
        </p>
      </div>
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {TEXT_FIELDS.map(([key, label]) => (
          <Fragment key={key}>
          {key === 'address' && (
            <FacilityAreaFields
              idPrefix="revision"
              provinceName={values.provinceName}
              wardName={values.wardName}
              errors={errors}
              onChange={(area) => setValues((prev) => ({ ...prev, ...area }))}
            />
          )}
          <div className={`space-y-1.5 ${key === 'address' ? 'md:col-span-2' : ''}`}>
            <label htmlFor={`revision-${key}`} className="flex items-center gap-2 text-xs font-semibold text-foreground">
              <span>{label}</span>
              {values[key] !== initial[key] && (
                <span className="rounded-full bg-primary-soft px-2 py-0.5 text-xs font-semibold text-primary">
                  Đã thay đổi
                </span>
              )}
            </label>
            {key === 'licenseDate' ? (
              <div className="relative">
                <input
                  id={`revision-${key}`}
                  value={values[key]}
                  inputMode="numeric"
                  maxLength={10}
                  placeholder="dd/mm/yyyy"
                  aria-invalid={Boolean(errors[key])}
                  aria-describedby={errors[key] ? `revision-${key}-error` : undefined}
                  onChange={(e) => set(key, formatVnDateMask(e.target.value))}
                  className={`w-full rounded-md border bg-background pl-3.5 pr-10 py-2.5 text-sm text-foreground tabular-nums focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:border-ring ${errors[key] ? 'border-destructive' : 'border-border'}`}
                />
                <VnDateCalendarPicker
                  valueIso={parseVnDateInputToIso(values.licenseDate)}
                  maxIso={getTodayInVietnamYmd()}
                  ariaLabel="Chọn ngày cấp trên lịch"
                  onSelectDate={(dmy) => set('licenseDate', dmy)}
                />
              </div>
            ) : (
              <input
                id={`revision-${key}`}
                value={values[key]}
                inputMode={key === 'bankAccountNumber' ? 'numeric' : undefined}
                maxLength={key === 'bankAccountNumber' ? 19 : undefined}
                aria-invalid={Boolean(errors[key])}
                aria-describedby={errors[key] ? `revision-${key}-error` : undefined}
                onBlur={() => {
                  if (key === 'bankAccountHolder') {
                    set(key, normalizeVietQrAccountHolder(values[key]));
                  }
                }}
                onChange={(e) => {
                  const raw = e.target.value;
                  if (key === 'bankAccountNumber') {
                    set(key, raw.replace(/\D/g, '').slice(0, 19));
                  } else if (key === 'bankAccountHolder') {
                    set(key, raw.toUpperCase());
                  } else if (key === 'licenseNumber') {
                    set(key, raw.toLocaleUpperCase('vi-VN'));
                  } else {
                    set(key, raw);
                  }
                }}
                className={`w-full rounded-md border bg-background px-3.5 py-2.5 text-sm text-foreground focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:border-ring ${key === 'bankAccountHolder' ? 'uppercase' : ''} ${key === 'bankAccountNumber' ? 'tabular-nums tracking-wide' : ''} ${errors[key] ? 'border-destructive' : 'border-border'}`}
              />
            )}
            {key === 'bankAccountHolder' && hasNonAsciiCharacters(values.bankAccountHolder) && (
              <p className="text-xs text-warning-text">
                Tên chủ tài khoản nên viết IN HOA KHÔNG DẤU để đồng bộ với VietQR (sẽ tự chuẩn hóa khi rời ô).
              </p>
            )}
            {key === 'address' && values.wardName && values.provinceName && (
              <p className="text-xs text-muted-foreground">
                Địa chỉ đầy đủ: {composeFacilityAddress(values.address, values.wardName, values.provinceName)}
              </p>
            )}
            {errors[key] && (
              <p id={`revision-${key}-error`} role="alert" className="text-xs font-medium text-destructive">
                {errors[key]}
              </p>
            )}
          </div>
          </Fragment>
        ))}
        <div className="md:col-span-2 space-y-1.5" id="revision-bankName">
          <label htmlFor="revision-bankName-trigger" className="block text-xs font-semibold text-foreground">
            Ngân hàng thụ hưởng
          </label>
          <BankSelectorCombobox
            banks={banks}
            selectedBank={selectedBank ?? null}
            fallbackBankName={values.bankName}
            loading={isLoading}
            hasError={Boolean(errors.bankName)}
            onSelect={(item) => {
              set('bankName', formatFacilityBankName(item));
              setBank({ bin: item.bin, code: item.code });
            }}
          />
          {errors.bankName && (
            <p id="revision-bankName-error" role="alert" className="text-xs font-medium text-destructive">
              {errors.bankName}
            </p>
          )}
        </div>
        {selectedBank && (selectedBank.transferSupported === 0 || selectedBank.lookupSupported === 0) && (
          <div
            role="alert"
            className="md:col-span-2 rounded-md border border-warning/30 bg-warning-subtle px-3.5 py-2.5 text-xs text-warning-text"
          >
            Ngân hàng <strong>{selectedBank.shortName}</strong> hiện hạn chế chuyển khoản nhanh hoặc tra cứu qua VietQR. Vui lòng kiểm tra kỹ số tài khoản.
          </div>
        )}
        <div className="md:col-span-2">
          <VietQrPreviewCard
            qrUrl={previewQrUrl}
            title="Xem trước mã VietQR"
            subtitle="Quét thử bằng ứng dụng ngân hàng để đối chiếu chính xác người nhận trước khi gửi duyệt."
            bankLabel={selectedBank ? `${selectedBank.shortName} (${selectedBank.name})` : values.bankName}
            bankBin={selectedBank?.bin || bank.bin || null}
            bankCode={selectedBank?.code || bank.code || null}
            accountNumber={values.bankAccountNumber}
            accountHolder={values.bankAccountHolder}
          />
        </div>
        {fileInput(
          'revision-operating',
          'Giấy phép hoạt động (tệp mới)',
          operatingFiles,
          setOperatingFiles,
          existingOperatingDocs,
        )}
        {fileInput(
          'revision-business',
          'Giấy phép kinh doanh (tệp mới)',
          businessFiles,
          setBusinessFiles,
          existingBusinessDocs,
        )}
      </div>
      <div className="flex justify-end gap-2">
        {onCancel && (
          <Button type="button" variant="outline" disabled={saving} onClick={onCancel} className="rounded-md text-xs font-semibold">
            Hủy
          </Button>
        )}
        <Button type="submit" disabled={saving} className="rounded-md text-xs font-bold">
          {saving ? 'Đang gửi...' : 'Gửi yêu cầu duyệt'}
        </Button>
      </div>
      <SubmissionConfirmDialog
        open={pendingConfirm !== null}
        onOpenChange={(open) => {
          if (!open && !saving) setPendingConfirm(null);
        }}
        title="Xác nhận gửi yêu cầu chỉnh sửa hồ sơ"
        description="Vui lòng kiểm tra các thông tin và tệp giấy phép thay thế trước khi gửi Admin duyệt."
        summaryItems={pendingConfirm ? pendingConfirm.summaryItems : []}
        warningText="Yêu cầu chỉnh sửa sẽ được gửi tới Admin để thẩm định trước khi áp dụng lên hồ sơ chính thức."
        attestationLabel="Tôi xác nhận thông tin chỉnh sửa và tài liệu đính kèm là chính xác và đồng ý gửi duyệt."
        confirmLabel="Xác nhận gửi duyệt"
        isSubmitting={saving}
        onConfirm={() => void executeConfirmSubmit()}
      />
      <Dialog
        open={previewFile !== null}
        onOpenChange={(open) => {
          if (!open) closeLocalPreview();
        }}
      >
        <DialogContent
          showCloseButton={false}
          className="flex w-full max-w-4xl sm:max-w-4xl flex-col gap-0 overflow-hidden rounded-xl border border-border bg-background p-0 shadow-2xl"
        >
          {previewFile && (
            <>
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-5 py-3.5">
                <div className="min-w-0">
                  <DialogTitle className="truncate text-sm font-bold text-foreground">
                    {previewFile.title}
                  </DialogTitle>
                  <p className="truncate text-xs text-muted-foreground">{previewFile.fileName}</p>
                </div>
                <div className="flex items-center gap-2">
                  <Button asChild variant="outline" size="sm" className="gap-1">
                    <a href={previewFile.url} target="_blank" rel="noopener noreferrer">
                      <ExternalLink className="size-3.5" />
                      <span>Mở tab mới</span>
                    </a>
                  </Button>
                  <Button asChild variant="outline" size="sm" className="gap-1">
                    <a href={previewFile.url} download={previewFile.fileName}>
                      <Download className="size-3.5" />
                      <span>Tải xuống</span>
                    </a>
                  </Button>
                  <Button type="button" size="sm" onClick={closeLocalPreview}>
                    Đóng
                  </Button>
                </div>
              </div>
              <div className="bg-muted p-4">
                {previewFile.isImage ? (
                  <div className="flex max-h-[75vh] items-center justify-center overflow-auto">
                    <img
                      src={previewFile.url}
                      alt={previewFile.title}
                      className="max-h-[72vh] w-auto rounded-lg object-contain shadow-xs"
                    />
                  </div>
                ) : (
                  <iframe
                    src={previewFile.url}
                    title={previewFile.title}
                    className="h-[75vh] w-full rounded-xl border border-border bg-background"
                  />
                )}
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>
    </form>
  );
}
