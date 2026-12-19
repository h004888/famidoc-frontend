'use client';

import React, { Fragment, useState } from 'react';
import { toast } from 'sonner';
import { BankSelectorCombobox } from '@/components/shared/bank-selector-combobox';
import { FacilityAreaFields } from '@/components/shared/facility-area-fields';
import { SubmissionConfirmDialog } from '@/components/shared/submission-confirm-dialog';
import { Button } from '@/components/ui/button';
import {
  normalizeLegalProfile,
  validateLegalProfile,
  type LegalProfileFormValues,
} from '@/features/facility-legal/utils/legal-profile-validation';
import { useVietQrBanks } from '@/hooks/use-vietqr-banks';
import { extractErrorMessage, extractInvalidParams } from '@/lib/api/error-handler';
import type { AdminFacilityItem } from '@/lib/api/facilities.api';
import { profileApi } from '@/lib/api/profile.api';
import { formatIsoToVnDate, getTodayInVietnamYmd, parseVnDateInputToIso } from '@/lib/date-vn';
import { composeFacilityAddress, facilityStreetAddress, validateFacilityArea } from '@/lib/utils/facility-address';
import { formatFacilityBankName, resolveBankByInput } from '@/lib/vietqr';

const TEXT_FIELDS = [
  ['facilityName', 'Tên cơ sở y tế'],
  ['representativeName', 'Người đại diện pháp luật'],
  ['licenseNumber', 'Số giấy phép hoạt động'],
  ['licenseIssuer', 'Cơ quan cấp giấy phép'],
  ['licenseDate', 'Ngày cấp giấy phép (dd/mm/yyyy)'],
  ['taxCode', 'Mã số thuế'],
  ['address', 'Địa chỉ cụ thể (Số nhà, tên đường)'],
  ['bankAccountNumber', 'Số tài khoản ngân hàng'],
  ['bankAccountHolder', 'Chủ tài khoản'],
] as const;

type FieldKey = (typeof TEXT_FIELDS)[number][0] | 'bankName' | 'provinceName' | 'wardName';
const ADDRESS_KEYS: FieldKey[] = ['address', 'provinceName', 'wardName'];
type Values = Record<FieldKey, string>;

const MAX_FILES = 5;
const MAX_FILE_BYTES = 10 * 1024 * 1024;

const toValues = (facility: AdminFacilityItem): Values => ({
  facilityName: facility.facilityName || '',
  representativeName: facility.representativeName || '',
  licenseNumber: facility.operatingLicense || '',
  licenseIssuer: facility.licenseIssuer || '',
  licenseDate: facility.licenseDate ? formatIsoToVnDate(facility.licenseDate) : '',
  taxCode: facility.taxCode || '',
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
}: {
  facility: AdminFacilityItem;
  onSubmitted: () => void;
}) {
  const [initial] = useState(() => toValues(facility));
  const [values, setValues] = useState(initial);
  const [bank, setBank] = useState({ bin: facility.bankBin || '', code: facility.bankCode || '' });
  const [operatingFiles, setOperatingFiles] = useState<File[]>([]);
  const [businessFiles, setBusinessFiles] = useState<File[]>([]);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [pendingConfirm, setPendingConfirm] = useState<{
    form: FormData;
    changedCount: number;
    operatingCount: number;
    businessCount: number;
  } | null>(null);
  const { banks, isLoading } = useVietQrBanks();

  const set = (key: FieldKey, value: string) => setValues((prev) => ({ ...prev, [key]: value }));
  const selectedBank = resolveBankByInput(banks, {
    bankBin: bank.bin,
    bankCode: bank.code,
    bankName: values.bankName,
  });

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    const formValues: LegalProfileFormValues = {
      ...values,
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
      toast.error('Vui lòng kiểm tra các ô được tô đỏ.');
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

    setPendingConfirm({
      form,
      changedCount: changed.length,
      operatingCount: operatingFiles.length,
      businessCount: businessFiles.length,
    });
  };

  const executeConfirmSubmit = async () => {
    if (!pendingConfirm) return;
    setSaving(true);
    try {
      await profileApi.submitRevision('facilities', pendingConfirm.form);
      setPendingConfirm(null);
      toast.success('Đã gửi bản chỉnh sửa, đang chờ Quản trị viên duyệt.');
      onSubmitted();
    } catch (err) {
      setPendingConfirm(null);
      setErrors(extractInvalidParams(err));
      toast.error(extractErrorMessage(err, 'Không thể gửi bản chỉnh sửa.'));
    } finally {
      setSaving(false);
    }
  };

  const fileInput = (id: string, label: string, files: File[], onChange: (next: File[]) => void) => (
    <div className="space-y-1.5">
      <label htmlFor={id} className="block text-xs font-semibold text-slate-700">{label}</label>
      <input
        id={id}
        type="file"
        multiple
        accept=".pdf,.png,.jpg,.jpeg"
        className="block text-xs text-slate-600"
        onChange={(e) => {
          const picked = Array.from(e.target.files ?? []);
          if (picked.length > MAX_FILES || picked.some((f) => f.size > MAX_FILE_BYTES)) {
            toast.error(`Tối đa ${MAX_FILES} tệp, mỗi tệp không quá 10MB.`);
            e.target.value = '';
            onChange([]);
            return;
          }
          onChange(picked);
        }}
      />
      <p className="text-[11px] text-slate-500">
        {files.length ? `${files.length} tệp sẽ thay thế bộ tệp hiện tại.` : 'Bỏ trống nếu không thay đổi.'}
      </p>
    </div>
  );

  return (
    <form onSubmit={submit} noValidate className="space-y-4 border-t border-slate-100 pt-4">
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
            <label htmlFor={`revision-${key}`} className="block text-xs font-semibold text-slate-700">
              {label}
            </label>
            <input
              id={`revision-${key}`}
              value={values[key]}
              aria-invalid={Boolean(errors[key])}
              onChange={(e) => set(key, e.target.value)}
              className={`w-full rounded-xl border px-3.5 py-2.5 text-xs sm:text-sm ${errors[key] ? 'border-rose-400' : 'border-slate-200'}`}
            />
            {key === 'address' && values.wardName && values.provinceName && (
              <p className="text-[11px] text-slate-500">
                Địa chỉ đầy đủ: {composeFacilityAddress(values.address, values.wardName, values.provinceName)}
              </p>
            )}
            {errors[key] && <p role="alert" className="text-xs font-medium text-rose-600">{errors[key]}</p>}
          </div>
          </Fragment>
        ))}
        <div className="space-y-1.5">
          <span className="block text-xs font-semibold text-slate-700">Ngân hàng thụ hưởng</span>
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
          {errors.bankName && <p role="alert" className="text-xs font-medium text-rose-600">{errors.bankName}</p>}
        </div>
        {fileInput('revision-operating', 'Giấy phép hoạt động (tệp mới)', operatingFiles, setOperatingFiles)}
        {fileInput('revision-business', 'Giấy phép kinh doanh (tệp mới)', businessFiles, setBusinessFiles)}
      </div>
      <div className="flex justify-end">
        <Button type="submit" disabled={saving} className="rounded-xl text-xs font-bold">
          {saving ? 'Đang gửi...' : 'Gửi yêu cầu duyệt'}
        </Button>
      </div>
      <SubmissionConfirmDialog
        open={pendingConfirm !== null}
        onOpenChange={(open) => {
          if (!open && !saving) setPendingConfirm(null);
        }}
        title="Xác nhận gửi yêu cầu chỉnh sửa hồ sơ"
        description="Vui lòng kiểm tra các thông tin và tệp giấy phép thay thế trước khi gửi Quản trị viên duyệt."
        summaryItems={
          pendingConfirm
            ? [
                { label: 'Cơ sở y tế', value: values.facilityName || facility.facilityName },
                { label: 'Số trường thông tin thay đổi', value: `${pendingConfirm.changedCount} trường` },
                { label: 'Giấy phép hoạt động thay thế', value: `${pendingConfirm.operatingCount} tệp` },
                { label: 'Giấy phép kinh doanh thay thế', value: `${pendingConfirm.businessCount} tệp` },
              ]
            : []
        }
        warningText="Yêu cầu chỉnh sửa sẽ được gửi tới Quản trị viên để thẩm định trước khi áp dụng lên hồ sơ chính thức."
        attestationLabel="Tôi xác nhận thông tin chỉnh sửa và tài liệu đính kèm là chính xác và đồng ý gửi duyệt."
        confirmLabel="Xác nhận gửi duyệt"
        isSubmitting={saving}
        onConfirm={() => void executeConfirmSubmit()}
      />
    </form>
  );
}
