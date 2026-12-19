'use client';

import { useEffect, useState, type ChangeEvent, type FormEvent } from 'react';
import { Building2, FileText, Paperclip, Send, X } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { adminApi } from '@/lib/api/admin.api';
import { contractsApi, type StaffingContractItem } from '@/lib/api/contracts.api';
import { extractErrorMessage } from '@/lib/api/error-handler';
import {
  FACILITY_B2B_COMPLAINT_CATEGORIES,
  type ComplaintCategory,
} from '@/lib/complaint-labels';

const MAX_FILES = 5;
const MAX_FILE_BYTES = 5 * 1024 * 1024;
const ALLOWED_EXT = /\.(pdf|png|jpe?g)$/i;

function formatShortDate(raw?: string): string {
  if (!raw) return '';
  const ymdMatch = /^(\d{4})-(\d{2})-(\d{2})/.exec(raw.trim());
  if (ymdMatch) {
    return `${ymdMatch[3]}/${ymdMatch[2]}/${ymdMatch[1]}`;
  }
  const parsed = new Date(raw);
  if (Number.isNaN(parsed.getTime())) return '';
  const [year, month, day] = parsed.toISOString().slice(0, 10).split('-');
  return `${day}/${month}/${year}`;
}

function formatB2bContractOptionLabel(contract: StaffingContractItem): string {
  const from = formatShortDate(contract.validFrom);
  const to = formatShortDate(contract.validTo);
  const period = from && to ? ` (${from} – ${to})` : '';
  return `Hợp đồng hợp tác B2B${period} — ${b2bStatusLabel(contract.rawStatus)}`;
}

function b2bStatusLabel(status?: string): string {
  switch (status) {
    case 'REVISION_REQUESTED':
      return 'Nền tảng yêu cầu sửa đổi';
    case 'PENDING_FACILITY_SIGNATURE':
      return 'Chờ CSYT ký';
    case 'PENDING_ADMIN_SIGNATURE':
      return 'Chờ Admin ký';
    case 'ACTIVE':
      return 'Đang hiệu lực';
    case 'TERMINATED':
      return 'Đã chấm dứt';
    default:
      return status || 'Hợp đồng 2 bên';
  }
}

export function FacilityB2bComplaintModal({
  open,
  onOpenChange,
  defaultB2bContractId,
  onSubmitted,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  defaultB2bContractId?: string;
  onSubmitted: () => void;
}) {
  const [contracts, setContracts] = useState<StaffingContractItem[]>([]);
  const [loadingContracts, setLoadingContracts] = useState(false);
  const [b2bContractId, setB2bContractId] = useState(defaultB2bContractId || '');
  const [category, setCategory] = useState<ComplaintCategory>('FACILITY_TIER_DISPUTE');
  const [description, setDescription] = useState('');
  const [files, setFiles] = useState<File[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    if (!open) return;
    let active = true;
    setLoadingContracts(true);
    setErrorMsg('');
    void contractsApi
      .getStaffingContracts({ limit: 50 })
      .then((res) => {
        if (!active) return;
        const list = res.data ?? [];
        setContracts(list);
        if (defaultB2bContractId && list.some((c) => c.id === defaultB2bContractId)) {
          setB2bContractId(defaultB2bContractId);
        } else if (list.length > 0 && !b2bContractId) {
          const revisionFirst = list.find((c) => c.rawStatus === 'REVISION_REQUESTED');
          setB2bContractId(revisionFirst?.id ?? list[0].id);
        }
      })
      .catch((err) => {
        if (!active) return;
        setErrorMsg(
          extractErrorMessage(err, 'Không tải được danh sách hợp đồng 2 bên của cơ sở.'),
        );
      })
      .finally(() => {
        if (active) setLoadingContracts(false);
      });
    return () => {
      active = false;
    };
  }, [open, defaultB2bContractId]);

  const selectedContract = contracts.find((c) => c.id === b2bContractId);

  const handleFileChange = (event: ChangeEvent<HTMLInputElement>) => {
    const incoming = Array.from(event.target.files ?? []);
    event.target.value = '';
    if (incoming.length === 0) return;

    const valid: File[] = [];
    for (const file of incoming) {
      if (!ALLOWED_EXT.test(file.name)) {
        setErrorMsg('Chỉ chấp nhận tệp bằng chứng định dạng PDF, PNG hoặc JPEG.');
        return;
      }
      if (file.size === 0 || file.size > MAX_FILE_BYTES) {
        setErrorMsg('Mỗi tệp đính kèm phải có dung lượng tối đa 5 MB.');
        return;
      }
      valid.push(file);
    }

    setFiles((prev) => {
      const merged = [...prev, ...valid].slice(0, MAX_FILES);
      return merged;
    });
    setErrorMsg('');
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (submitting) return;
    setErrorMsg('');

    if (!b2bContractId) {
      setErrorMsg('Vui lòng chọn hợp đồng 2 bên (B2B) cần phản ánh hoặc thương lượng.');
      return;
    }
    const cleanDescription = description.trim();
    if (cleanDescription.length < 10) {
      setErrorMsg('Vui lòng mô tả chi tiết tối thiểu 10 ký tự để nền tảng dễ xem xét.');
      return;
    }

    setSubmitting(true);
    try {
      const uploadedKeys: string[] = [];
      for (const file of files) {
        const res = await adminApi.uploadComplaintEvidence(file);
        uploadedKeys.push(res.evidenceKey);
      }

      await adminApi.submitB2bComplaint({
        b2bContractId,
        category,
        description: cleanDescription,
        ...(uploadedKeys.length > 0 ? { evidenceKeys: uploadedKeys } : {}),
      });

      toast.success('Đã gửi phản ánh & đề nghị thương lượng hợp đồng 2 bên tới Admin FamiDoc.');
      setDescription('');
      setFiles([]);
      onOpenChange(false);
      onSubmitted();
    } catch (err) {
      setErrorMsg(
        extractErrorMessage(err, 'Không thể gửi phản ánh lúc này. Vui lòng thử lại.'),
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(next) => !submitting && onOpenChange(next)}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto rounded-2xl p-0 sm:max-w-xl">
        <form onSubmit={handleSubmit}>
          <DialogHeader className="border-b border-slate-100 bg-slate-50/70 px-6 py-4 text-left">
            <div className="flex items-center gap-2 text-primary">
              <Building2 className="h-5 w-5" aria-hidden="true" />
              <DialogTitle className="text-base font-bold text-slate-900">
                Gửi phản ánh &amp; Thương lượng Hợp đồng 2 bên
              </DialogTitle>
            </div>
            {/* <DialogDescription className="text-xs text-slate-600">
              Trao đổi trực tiếp với Admin FamiDoc khi có yêu cầu sửa đổi hợp đồng 2 bên,
              cần điều chỉnh phân hạng CSYT hoặc thống nhất lại mức giá &amp; phụ thu gói dịch vụ.
            </DialogDescription> */}
          </DialogHeader>

          <div className="space-y-4 px-6 py-5">
            <div className="space-y-1.5">
              <Label htmlFor="b2b-contract-select" className="text-xs font-bold text-slate-800">
                Hợp đồng 2 bên (B2B) liên quan <span className="text-rose-500">*</span>
              </Label>
              {loadingContracts ? (
                <div className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs text-slate-500">
                  Đang tải danh sách hợp đồng 2 bên...
                </div>
              ) : contracts.length === 0 ? (
                <div className="rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-800">
                  Cơ sở của bạn chưa có hợp đồng hợp tác 2 bên (B2B) nào để gửi phản ánh.
                </div>
              ) : (
                <select
                  id="b2b-contract-select"
                  value={b2bContractId}
                  onChange={(e) => setB2bContractId(e.target.value)}
                  className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm font-medium text-slate-900 outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
                >
                  {contracts.map((c) => (
                    <option key={c.id} value={c.id}>
                      {formatB2bContractOptionLabel(c)}
                    </option>
                  ))}
                </select>
              )}
              {selectedContract?.revisionReason && (
                <div className="rounded-xl border border-amber-200 bg-amber-50/70 px-3 py-2 text-xs text-amber-900">
                  <span className="font-bold">Lý do nền tảng yêu cầu sửa đổi: </span>
                  {selectedContract.revisionReason}
                </div>
              )}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="b2b-category-select" className="text-xs font-bold text-slate-800">
                Loại phản ánh <span className="text-rose-500">*</span>
              </Label>
              <select
                id="b2b-category-select"
                value={category}
                onChange={(e) => setCategory(e.target.value as ComplaintCategory)}
                className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm font-medium text-slate-900 outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
              >
                {FACILITY_B2B_COMPLAINT_CATEGORIES.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="b2b-complaint-desc" className="text-xs font-bold text-slate-800">
                Nội dung đề xuất / phản ánh chi tiết <span className="text-rose-500">*</span>
              </Label>
              <Textarea
                id="b2b-complaint-desc"
                rows={4}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Nêu rõ hạng cơ sở y tế theo quyết định xếp hạng, mức giá/phụ thu đề xuất hoặc điều khoản hợp đồng 2 bên cần điều chỉnh..."
                className="rounded-xl border-slate-200 text-sm focus:border-primary"
                maxLength={4000}
              />
              <div className="flex items-center justify-between text-[11px] text-slate-400">
                <span>Tối thiểu 10 ký tự</span>
                <span className="tabular-nums">{description.length}/4000</span>
              </div>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <Label className="text-xs font-bold text-slate-800">
                  Tài liệu chứng minh / bảng giá đề xuất (tối đa 5 tệp, mỗi tệp ≤ 5 MB)
                </Label>
                <span className="text-[11px] text-slate-500 tabular-nums">
                  {files.length}/{MAX_FILES}
                </span>
              </div>
              <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-100">
                <Paperclip className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
                <span>Chọn tệp đính kèm (PDF, PNG, JPG)</span>
                <input
                  type="file"
                  accept=".pdf,.png,.jpg,.jpeg,application/pdf,image/png,image/jpeg"
                  multiple
                  disabled={submitting || files.length >= MAX_FILES}
                  onChange={handleFileChange}
                  className="sr-only"
                />
              </label>
              {files.length > 0 && (
                <ul className="space-y-1.5">
                  {files.map((file, idx) => (
                    <li
                      key={`${file.name}-${idx}`}
                      className="flex items-center justify-between rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-700"
                    >
                      <span className="flex items-center gap-1.5 truncate">
                        <FileText className="h-3.5 w-3.5 shrink-0 text-primary" aria-hidden="true" />
                        <span className="truncate">{file.name}</span>
                      </span>
                      <button
                        type="button"
                        onClick={() => setFiles((prev) => prev.filter((_, i) => i !== idx))}
                        className="ml-2 rounded p-0.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                        aria-label={`Gỡ ${file.name}`}
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            {errorMsg && (
              <div
                role="alert"
                className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700"
              >
                {errorMsg}
              </div>
            )}
          </div>

          <DialogFooter className="border-t border-slate-100 bg-slate-50/70 px-6 py-3.5">
            <Button
              type="button"
              variant="outline"
              disabled={submitting}
              onClick={() => onOpenChange(false)}
              className="rounded-xl bg-white"
            >
              Hủy bỏ
            </Button>
            <Button
              type="submit"
              disabled={submitting || contracts.length === 0}
              className="rounded-xl font-bold"
            >
              <Send className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
              {submitting ? 'Đang gửi...' : 'Gửi phản ánh tới Nền tảng'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
