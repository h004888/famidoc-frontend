'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Upload, X } from 'lucide-react';
import { toast } from 'sonner';
import { ComplaintPageShell } from '@/components/shared';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import {
  contractsApi,
  extractErrorMessage,
  reviewsApi,
  type FourPartyContract,
} from '@/lib/api';
import {
  DOCTOR_COMPLAINT_CATEGORIES,
  type ComplaintCategory,
} from '@/lib/complaint-labels';
import { cn } from '@/lib/utils';

const BACK_HREF = '/doctor/complaints';
const MAX_FILES = 5;

function isAllowedEvidenceFile(file: File): boolean {
  const mime = file.type.toLowerCase();
  const name = file.name.toLowerCase();
  return (
    mime === 'application/pdf' ||
    mime === 'image/png' ||
    mime === 'image/jpeg' ||
    mime === 'image/jpg' ||
    name.endsWith('.pdf') ||
    name.endsWith('.png') ||
    name.endsWith('.jpg') ||
    name.endsWith('.jpeg')
  );
}

/** Trang riêng để Bác sĩ gửi phản ánh hộ gia đình lên Ban quản trị (thay cho popup). */
export function DoctorCreateComplaintView() {
  const router = useRouter();
  const [contracts, setContracts] = useState<FourPartyContract[]>([]);
  const [contractId, setContractId] = useState('');
  const [category, setCategory] = useState<ComplaintCategory>(
    'FAMILY_UNCOOPERATIVE',
  );
  const [description, setDescription] = useState('');
  const [files, setFiles] = useState<File[]>([]);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    let mounted = true;
    if (typeof contractsApi?.getMedicalContracts !== 'function') return;
    contractsApi
      .getMedicalContracts()
      .then((res) => {
        if (!mounted) return;
        const list: FourPartyContract[] = Array.isArray(res)
          ? res
          : ((res as { items?: FourPartyContract[] })?.items ?? []);
        const activeOnly = list.filter(
          (c) => (c.rawContractStatus || c.status || '').toUpperCase() === 'ACTIVE',
        );
        setContracts(activeOnly);
        if (activeOnly[0]) setContractId((prev) => prev || activeOnly[0].id);
      })
      .catch(() => undefined);
    return () => {
      mounted = false;
    };
  }, []);

  const chosen = contracts.find((c) => c.id === contractId);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setError('');

    if (!contractId) {
      setError('Vui lòng chọn hợp đồng / hộ gia đình liên quan.');
      return;
    }
    const trimmed = description.trim();
    if (trimmed.length < 10 || trimmed.length > 4000) {
      setError('Mô tả sự việc phải từ 10 đến 4.000 ký tự.');
      return;
    }

    setSubmitting(true);
    try {
      let evidenceKeys: string[] | undefined;
      if (files.length > 0) {
        const uploaded = await Promise.all(
          files.map((file) => reviewsApi.uploadComplaintEvidence(file)),
        );
        evidenceKeys = uploaded.map((u) => u.evidenceKey);
      }
      await reviewsApi.submitComplaint({
        contractId,
        category,
        description: trimmed,
        ...(evidenceKeys ? { evidenceKeys } : {}),
      });
      toast.success(
        'Đã gửi phản ánh hộ gia đình thẳng tới Ban quản trị FamiDoc (Cơ sở y tế cũng được thông báo để nắm bắt).',
      );
      router.push(BACK_HREF);
    } catch (cause) {
      setError(
        extractErrorMessage(cause, 'Không gửi được phản ánh. Vui lòng thử lại.'),
      );
      setSubmitting(false);
    }
  };

  const pickFiles = (picked: File[]) => {
    setError('');
    if (!picked.length) return;
    if (files.length + picked.length > MAX_FILES) {
      setError(`Chỉ được đính kèm tối đa ${MAX_FILES} ảnh/tệp bằng chứng.`);
      return;
    }
    if (picked.some((f) => !isAllowedEvidenceFile(f))) {
      setError('Chỉ chấp nhận tệp định dạng PDF, PNG hoặc JPEG.');
      return;
    }
    if (picked.some((f) => f.size === 0 || f.size > 5 * 1024 * 1024)) {
      setError('Mỗi tệp phải có dung lượng từ 1 byte đến 5 MB.');
      return;
    }
    setFiles([...files, ...picked]);
  };

  return (
    <ComplaintPageShell
      backHref={BACK_HREF}
      title="Gửi phản ánh hộ gia đình lên Ban quản trị"
      subtitle="Phản ánh được gửi thẳng tới Ban quản trị FamiDoc để xử lý trực tiếp (Cơ sở y tế chỉ nắm bắt thông tin để đồng hành cùng bác sĩ)."
    >
      <form noValidate onSubmit={handleSubmit} className="space-y-5">
        <div className="space-y-1.5">
          <Label
            htmlFor="doctor-complaint-contract"
            className="text-xs font-semibold text-slate-800"
          >
            Hợp đồng / Hộ gia đình liên quan <span className="text-rose-500">*</span>
          </Label>
          <select
            id="doctor-complaint-contract"
            disabled={submitting || contracts.length === 0}
            value={contractId}
            onChange={(e) => setContractId(e.target.value)}
            className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm font-medium text-slate-800"
          >
            {contracts.length === 0 ? (
              <option value="">Chưa có hộ gia đình đang quản lý (hợp đồng hiệu lực)</option>
            ) : (
              contracts.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.familyRepresentativeName || 'Hộ gia đình'}
                  {c.careGroupName ? ` (${c.careGroupName})` : ''}
                  {c.contractNumber ? ` — HĐ ${c.contractNumber}` : ''}
                </option>
              ))
            )}
          </select>
        </div>

        {chosen && (
          <div className="grid grid-cols-1 gap-2.5 rounded-xl border border-slate-200/90 bg-slate-50/80 p-3 text-xs sm:grid-cols-2">
            <div>
              <div className="text-[11px] font-medium text-slate-500">
                Gia đình bị phản ánh
              </div>
              <div className="mt-0.5 font-semibold text-slate-900">
                {chosen.familyRepresentativeName ||
                  chosen.careGroupName ||
                  'Đại diện hộ gia đình'}
              </div>
            </div>
            <div>
              <div className="text-[11px] font-medium text-slate-500">
                Bác sĩ gửi phản ánh (thuộc CSYT)
              </div>
              <div className="mt-0.5 font-semibold text-slate-900">
                {chosen.assignedDoctorName || chosen.doctorName || 'Bác sĩ phụ trách'}
              </div>
              <div className="text-[11px] text-slate-600">
                Thuộc: {chosen.facilityName || 'Cơ sở y tế quản lý'}
              </div>
            </div>
          </div>
        )}

        <div className="space-y-1.5">
          <Label
            htmlFor="doctor-complaint-category"
            className="text-xs font-semibold text-slate-800"
          >
            Loại sự cố <span className="text-rose-500">*</span>
          </Label>
          <select
            id="doctor-complaint-category"
            disabled={submitting}
            value={category}
            onChange={(e) => setCategory(e.target.value as ComplaintCategory)}
            className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm font-medium text-slate-800"
          >
            {DOCTOR_COMPLAINT_CATEGORIES.map((cat) => (
              <option key={cat.value} value={cat.value}>
                {cat.label}
              </option>
            ))}
          </select>
        </div>

        <div className="space-y-1.5">
          <Label
            htmlFor="doctor-complaint-description"
            className="text-xs font-semibold text-slate-800"
          >
            Mô tả chi tiết sự việc <span className="text-rose-500">*</span>
          </Label>
          <Textarea
            id="doctor-complaint-description"
            rows={10}
            maxLength={4000}
            disabled={submitting}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Nêu rõ thời gian hẹn khám, tình huống gia đình không phối hợp / không mở cửa / ứng xử chưa phù hợp để Ban quản trị làm việc với gia đình..."
            className="rounded-xl text-sm"
          />
          <div className="flex justify-between text-[11px] text-slate-500">
            <span>Tối thiểu 10 ký tự</span>
            <span className="tabular-nums">{description.trim().length}/4000</span>
          </div>
        </div>

        <div className="space-y-2">
          <div className="flex items-center justify-between text-xs">
            <span className="font-semibold text-slate-800">
              Ảnh / tài liệu bằng chứng (tối đa {MAX_FILES} tệp, mỗi tệp tối đa 5 MB)
            </span>
            <span className="text-[11px] font-semibold text-slate-500 tabular-nums">
              {files.length}/{MAX_FILES}
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <input
              id="doctor-create-complaint-files"
              type="file"
              multiple
              accept=".pdf,.png,.jpg,.jpeg"
              disabled={submitting || files.length >= MAX_FILES}
              className="hidden"
              onChange={(e) => {
                const picked = Array.from(e.currentTarget.files ?? []);
                e.currentTarget.value = '';
                pickFiles(picked);
              }}
            />
            <label
              htmlFor="doctor-create-complaint-files"
              className={cn(
                'inline-flex items-center gap-1.5 rounded-xl bg-slate-100 px-3.5 py-2 text-xs font-medium text-slate-700',
                submitting || files.length >= MAX_FILES
                  ? 'cursor-not-allowed opacity-50'
                  : 'cursor-pointer hover:bg-slate-200',
              )}
            >
              <Upload className="size-3.5" aria-hidden="true" />
              <span>Chọn ảnh / tài liệu bằng chứng</span>
            </label>
          </div>
          {files.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {files.map((file, index) => (
                <span
                  key={`${file.name}:${file.size}:${index}`}
                  className="inline-flex max-w-52 items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 px-2.5 py-1 text-xs font-medium text-blue-900"
                >
                  <span className="truncate">{file.name}</span>
                  <button
                    type="button"
                    disabled={submitting}
                    aria-label={`Xóa tệp phản ánh ${file.name}`}
                    onClick={() => setFiles(files.filter((_, pos) => pos !== index))}
                    className="text-blue-700 hover:text-blue-950 cursor-pointer"
                  >
                    <X className="size-3.5" />
                  </button>
                </span>
              ))}
            </div>
          )}
        </div>

        {error && (
          <div
            role="alert"
            className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800"
          >
            {error}
          </div>
        )}

        <div className="flex flex-wrap items-center justify-end gap-2 border-t border-slate-200 pt-4">
          <Button
            type="button"
            variant="outline"
            disabled={submitting}
            onClick={() => router.push(BACK_HREF)}
          >
            Hủy bỏ
          </Button>
          <Button
            type="submit"
            disabled={submitting || contracts.length === 0}
            className="bg-rose-600 hover:bg-rose-700 text-white"
          >
            {submitting ? 'Đang gửi phản ánh…' : 'Gửi phản ánh'}
          </Button>
        </div>
      </form>
    </ComplaintPageShell>
  );
}
