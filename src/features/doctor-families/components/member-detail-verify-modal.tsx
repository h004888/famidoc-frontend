'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Download,
  Droplets,
  FileHeart,
  FileText,
  Loader2,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import type { DoctorFamilyMemberDto } from '@/lib/api/doctors.api';
import { medicalBooksApi, type BookDocument } from '@/lib/api/medical-books.api';
import { cn } from '@/lib/utils';
import { downloadBookDocument } from '@/features/prescriptions/components/download-book-document';
import { ageFrom, formatDate, GENDER_LABEL } from '../lib/family-format';

const RELATIONSHIP_LABEL: Record<string, string> = {
  SELF: 'Chủ hộ',
  SPOUSE: 'Vợ / Chồng',
  CHILD: 'Con',
  PARENT: 'Cha / Mẹ',
  SIBLING: 'Anh / Chị / Em',
  GRANDPARENT: 'Ông / Bà',
  OTHER: 'Thành viên khác',
};

function formatRelationship(raw?: string | null): string {
  if (!raw) return 'Thành viên';
  return RELATIONSHIP_LABEL[raw.toUpperCase()] ?? raw;
}

const DOC_TYPE_LABEL: Record<string, string> = {
  LAB_RESULT: 'Kết quả xét nghiệm',
  IMAGING_XRAY_CT: 'Chẩn đoán hình ảnh',
  DISCHARGE_SUMMARY: 'Giấy ra viện',
  PRESCRIPTION: 'Đơn thuốc',
  OTHER: 'Tài liệu khác',
};

function getInitials(name: string): string {
  return (
    name
      .trim()
      .split(/\s+/)
      .filter(Boolean)
      .slice(-2)
      .map((part) => part[0]?.toUpperCase() ?? '')
      .join('') || 'TV'
  );
}

function formatDateTimeVn(iso?: string | null): string | null {
  if (!iso) return null;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  return new Intl.DateTimeFormat('vi-VN', {
    dateStyle: 'short',
    timeStyle: 'short',
    timeZone: 'Asia/Ho_Chi_Minh',
  }).format(d);
}

export function MemberDetailVerifyModal({
  familyId,
  member,
  canVerifyContract,
  verifying,
  onClose,
  onVerify,
  onRequestCorrection,
}: {
  familyId: string;
  member: DoctorFamilyMemberDto | null;
  canVerifyContract: boolean;
  verifying: boolean;
  onClose: () => void;
  onVerify: (member: DoctorFamilyMemberDto) => Promise<void>;
  onRequestCorrection: (member: DoctorFamilyMemberDto, note: string) => Promise<boolean>;
}) {
  const [showCorrectionForm, setShowCorrectionForm] = useState(false);
  const [correctionNote, setCorrectionNote] = useState('');
  const [noteError, setNoteError] = useState('');
  const [documents, setDocuments] = useState<BookDocument[]>([]);
  const [loadingDocs, setLoadingDocs] = useState(false);
  const [downloadingDocId, setDownloadingDocId] = useState('');

  useEffect(() => {
    setShowCorrectionForm(false);
    setCorrectionNote(member?.verificationNote ?? '');
    setNoteError('');
  }, [member?.id, member?.verificationNote]);

  useEffect(() => {
    if (!member) {
      setDocuments([]);
      return;
    }
    const controller = new AbortController();
    setLoadingDocs(true);
    medicalBooksApi
      .documents(familyId, member.id, controller.signal)
      .then((docs) => {
        if (!controller.signal.aborted) setDocuments(docs ?? []);
      })
      .catch(() => {
        if (!controller.signal.aborted) setDocuments([]);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoadingDocs(false);
      });
    return () => controller.abort();
  }, [familyId, member]);

  if (!member) return null;

  const age = ageFrom(member.dateOfBirth);
  const inactive = member.status === 'INACTIVE';
  const isCovered = member.isCoveredByContract !== false && !inactive;
  const isComplete =
    member.profileCompleteness?.isComplete ??
    Boolean(member.dateOfBirth && member.gender);
  const status = member.verificationStatus ?? 'UNVERIFIED';
  const isVerified = status === 'VERIFIED';
  const verifiedAtText = formatDateTimeVn(member.verifiedAt);

  const handleSubmitCorrection = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = correctionNote.trim();
    if (!trimmed) {
      setNoteError('Vui lòng nhập nội dung cần gia đình chỉnh sửa.');
      return;
    }
    setNoteError('');
    const ok = await onRequestCorrection(member, trimmed);
    if (ok) {
      setShowCorrectionForm(false);
    }
  };

  const handleDownloadDoc = async (doc: BookDocument) => {
    if (downloadingDocId) return;
    setDownloadingDocId(doc.id);
    try {
      await downloadBookDocument(familyId, member.id, doc.id, doc.documentName);
    } finally {
      setDownloadingDocId('');
    }
  };

  return (
    <Dialog open={Boolean(member)} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader className="border-b border-slate-100 pb-3">
          <div className="flex items-center gap-3 pr-6">
            <div
              className={cn(
                'flex size-11 shrink-0 items-center justify-center rounded-full border text-sm font-bold',
                inactive
                  ? 'border-slate-200 bg-slate-100 text-slate-500'
                  : 'border-blue-100 bg-blue-50 text-primary',
              )}
            >
              {getInitials(member.fullName)}
            </div>
            <div className="min-w-0">
              <DialogTitle className="text-base font-bold text-slate-900">
                {member.fullName}
              </DialogTitle>
              <DialogDescription className="mt-0.5 flex flex-wrap items-center gap-2 text-xs">
                <span>{formatRelationship(member.relationshipToHead)}</span>
                <span>·</span>
                <span
                  className={cn(
                    'inline-flex items-center gap-1 font-medium',
                    isCovered ? 'text-emerald-700' : 'text-slate-500',
                  )}
                >
                  <span
                    aria-hidden
                    className={cn(
                      'size-1.5 rounded-full',
                      isCovered ? 'bg-emerald-500' : 'bg-slate-400',
                    )}
                  />
                  {inactive
                    ? 'Ngừng theo dõi'
                    : isCovered
                      ? 'Trong hợp đồng'
                      : 'Ngoài hợp đồng'}
                </span>
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        <div className="space-y-4 py-1 text-sm">
          {/* Trạng thái xác minh hiện tại */}
          <div
            className={cn(
              'rounded-xl border px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2',
              status === 'VERIFIED'
                ? 'border-emerald-200 bg-emerald-50/70'
                : status === 'NEEDS_CORRECTION'
                  ? 'border-rose-200 bg-rose-50/70'
                  : 'border-amber-200 bg-amber-50/70',
            )}
          >
            <div className="flex items-center gap-2 text-xs font-semibold">
              {status === 'VERIFIED' ? (
                <>
                  <CheckCircle2 className="size-4 text-emerald-600" aria-hidden />
                  <span className="text-emerald-800">Đã xác minh thông tin thành viên</span>
                </>
              ) : status === 'NEEDS_CORRECTION' ? (
                <>
                  <XCircle className="size-4 text-rose-600" aria-hidden />
                  <span className="text-rose-800">Đang yêu cầu gia đình chỉnh sửa</span>
                </>
              ) : (
                <>
                  <Clock className="size-4 text-amber-600" aria-hidden />
                  <span className="text-amber-800">Chưa xác minh thông tin</span>
                </>
              )}
            </div>
            {verifiedAtText && status === 'VERIFIED' && (
              <span className="text-[11px] text-emerald-700 tabular-nums">
                Lúc {verifiedAtText}
              </span>
            )}
          </div>

          {status === 'NEEDS_CORRECTION' && member.verificationNote && (
            <div className="rounded-lg border border-rose-200 bg-rose-50/40 px-3 py-2 text-xs text-rose-800">
              <span className="font-semibold">Ghi chú yêu cầu chỉnh sửa: </span>
              {member.verificationNote}
            </div>
          )}

          {!inactive && !isComplete && (
            <div className="flex items-center gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
              <AlertTriangle className="size-4 shrink-0 text-amber-600" aria-hidden />
              <span>
                Hồ sơ thành viên còn thiếu <strong>ngày sinh</strong> hoặc{' '}
                <strong>giới tính</strong>. Gia đình cần bổ sung đầy đủ trước khi bác sĩ xác minh.
              </span>
            </div>
          )}

          {/* Thông tin hành chính */}
          <section className="space-y-2">
            <h3 className="text-xs font-bold uppercase tracking-wide text-slate-500">
              Thông tin hành chính
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div className="rounded-lg border border-slate-200/80 bg-slate-50/70 px-3 py-2">
                <p className="text-[11px] text-slate-500">Họ và tên</p>
                <p className="mt-0.5 text-xs font-semibold text-slate-900">
                  {member.fullName}
                </p>
              </div>
              <div className="rounded-lg border border-slate-200/80 bg-slate-50/70 px-3 py-2">
                <p className="text-[11px] text-slate-500">Quan hệ với chủ hộ</p>
                <p className="mt-0.5 text-xs font-semibold text-slate-900">
                  {formatRelationship(member.relationshipToHead)}
                </p>
              </div>
              <div className="rounded-lg border border-slate-200/80 bg-slate-50/70 px-3 py-2">
                <p className="text-[11px] text-slate-500">Giới tính</p>
                <p className="mt-0.5 text-xs font-semibold text-slate-900">
                  {member.gender ? (
                    GENDER_LABEL[member.gender] ?? '—'
                  ) : (
                    <span className="italic font-normal text-amber-700">Chưa cập nhật</span>
                  )}
                </p>
              </div>
              <div className="rounded-lg border border-slate-200/80 bg-slate-50/70 px-3 py-2">
                <p className="text-[11px] text-slate-500">Ngày sinh / Tuổi</p>
                <p className="mt-0.5 text-xs font-semibold text-slate-900 tabular-nums">
                  {member.dateOfBirth ? (
                    <>
                      {formatDate(member.dateOfBirth)}
                      {age != null ? ` (${age} tuổi)` : ''}
                    </>
                  ) : (
                    <span className="italic font-normal text-amber-700">Chưa cập nhật</span>
                  )}
                </p>
              </div>
              <div className="rounded-lg border border-slate-200/80 bg-slate-50/70 px-3 py-2">
                <p className="text-[11px] text-slate-500 flex items-center gap-1">
                  <Droplets className="size-3 text-rose-500" aria-hidden />
                  Nhóm máu
                </p>
                <p className="mt-0.5 text-xs font-semibold text-slate-900">
                  {member.bloodType || 'Chưa cập nhật'}
                </p>
              </div>
              <div className="rounded-lg border border-slate-200/80 bg-slate-50/70 px-3 py-2">
                <p className="text-[11px] text-slate-500">Trạng thái theo dõi</p>
                <p className="mt-0.5 text-xs font-semibold text-slate-900">
                  {inactive ? 'Ngừng theo dõi' : 'Đang theo dõi'}
                </p>
              </div>
            </div>
          </section>

          {/* Bệnh mạn tính */}
          <section className="space-y-1.5">
            <h3 className="text-xs font-bold uppercase tracking-wide text-slate-500">
              Bệnh nền / Bệnh mạn tính
            </h3>
            <div className="rounded-lg border border-slate-200/80 bg-white px-3 py-2.5 text-xs text-slate-800 whitespace-pre-wrap">
              {member.chronicDiseases || 'Chưa ghi nhận bệnh mạn tính.'}
            </div>
          </section>

          {/* Tài liệu y tế đính kèm */}
          <section className="space-y-1.5">
            <h3 className="text-xs font-bold uppercase tracking-wide text-slate-500 flex items-center gap-1.5">
              <FileText className="size-3.5 text-slate-400" aria-hidden />
              Tài liệu y tế đính kèm ({documents.length})
            </h3>
            {loadingDocs ? (
              <p className="flex items-center gap-1.5 text-xs text-slate-500 py-1">
                <Loader2 className="size-3.5 animate-spin" aria-hidden />
                Đang tải tài liệu…
              </p>
            ) : documents.length === 0 ? (
              <p className="text-xs italic text-slate-500">Chưa có tài liệu đính kèm.</p>
            ) : (
              <ul className="space-y-1.5">
                {documents.map((doc) => (
                  <li
                    key={doc.id}
                    className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs"
                  >
                    <div className="min-w-0">
                      <p className="font-medium text-slate-900 truncate">{doc.documentName}</p>
                      <p className="text-[11px] text-slate-500">
                        {DOC_TYPE_LABEL[doc.documentType] ?? doc.documentType} ·{' '}
                        {formatDate(doc.recordedDate)}
                      </p>
                    </div>
                    {doc.downloadAvailable && (
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={downloadingDocId === doc.id}
                        onClick={() => void handleDownloadDoc(doc)}
                        className="h-7 shrink-0 px-2 text-[11px]"
                      >
                        <Download className="size-3 mr-1" aria-hidden />
                        {downloadingDocId === doc.id ? 'Đang tải…' : 'Tải'}
                      </Button>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </section>

          {/* Form yêu cầu gia đình chỉnh sửa ngay trong modal */}
          {showCorrectionForm && (
            <form
              onSubmit={handleSubmitCorrection}
              className="rounded-xl border border-rose-200 bg-rose-50/70 p-3.5 space-y-2.5"
            >
              <p className="text-xs font-semibold text-rose-900">
                Nhập nội dung cần gia đình chỉnh sửa
              </p>
              <Input
                type="text"
                maxLength={500}
                value={correctionNote}
                onChange={(e) => {
                  setCorrectionNote(e.target.value);
                  if (noteError) setNoteError('');
                }}
                placeholder="VD: Vui lòng bổ sung ngày sinh chính xác và kiểm tra lại giới tính..."
                className="bg-white text-xs"
              />
              {noteError && <p className="text-xs text-rose-700">{noteError}</p>}
              <div className="flex items-center justify-end gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    setShowCorrectionForm(false);
                    setNoteError('');
                  }}
                  className="h-8 rounded-lg bg-white text-xs"
                >
                  Hủy
                </Button>
                <Button
                  type="submit"
                  size="sm"
                  disabled={verifying}
                  className="h-8 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs"
                >
                  {verifying ? 'Đang gửi…' : 'Gửi yêu cầu chỉnh sửa'}
                </Button>
              </div>
            </form>
          )}
        </div>

        <DialogFooter className="border-t border-slate-100 pt-3 flex-wrap gap-2 sm:justify-between">
          <Button asChild size="sm" variant="outline" className="rounded-lg text-xs">
            <Link href={`/doctor/families/${familyId}/members/${member.id}`}>
              <FileHeart className="size-3.5 mr-1 text-primary" aria-hidden />
              Mở hồ sơ EHR
            </Link>
          </Button>

          <div className="flex flex-wrap items-center gap-2">
            {canVerifyContract && isCovered && !showCorrectionForm && (
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={verifying}
                onClick={() => setShowCorrectionForm(true)}
                className="rounded-lg text-xs font-medium"
              >
                Yêu cầu sửa
              </Button>
            )}
            {canVerifyContract && isCovered && !isVerified && (
              <Button
                type="button"
                size="sm"
                disabled={!isComplete || verifying}
                title={
                  !isComplete
                    ? 'Cần đầy đủ ngày sinh và giới tính trước khi xác minh'
                    : 'Xác minh thông tin thành viên'
                }
                onClick={() => void onVerify(member)}
                className="rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-medium"
              >
                <ShieldCheck className="size-3.5 mr-1" aria-hidden />
                {verifying ? 'Đang lưu…' : 'Xác minh'}
              </Button>
            )}
            <Button
              type="button"
              size="sm"
              variant="ghost"
              onClick={onClose}
              className="rounded-lg text-xs"
            >
              Đóng
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
