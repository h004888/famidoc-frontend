'use client';

import { useState } from 'react';
import { toast } from 'sonner';
import {
  extractErrorMessage,
  patientsApi,
  type PatientDocumentDto,
  type PatientDocumentType,
} from '@/lib/api';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import * as MP from '../utils/member-profile.util';

/* ═══════════════════════════════════════════════════
   Documents — modern compact card
   ═══════════════════════════════════════════════════ */

interface DocItem {
  id?: string;
  documentName: string;
  documentType: string;
  fileUrl?: string;
  notes?: string | null;
  recordedDate?: string | null;
  fileSizeKb?: number;
}

const DOC_TYPE_OPTIONS: Array<{ value: PatientDocumentType; label: string }> = [
  { value: 'LAB_RESULT', label: 'Kết quả xét nghiệm' },
  { value: 'PRESCRIPTION', label: 'Đơn thuốc' },
  { value: 'IMAGING_XRAY_CT', label: 'Chẩn đoán hình ảnh (X-quang / CT / Siêu âm)' },
  { value: 'DISCHARGE_SUMMARY', label: 'Giấy ra viện / Tóm tắt bệnh án' },
  { value: 'OTHER', label: 'Tài liệu y khoa khác' },
];

function todayIsoDate(): string {
  return new Date(Date.now() + 7 * 3600000).toISOString().slice(0, 10);
}

function DocumentIcon({ type }: { type: string }) {
  const meta = MP.documentTypeMeta(type);
  const colorMap: Record<string, string> = {
    PRESCRIPTION: '#059669', LAB_RESULT: '#2563eb', IMAGING_XRAY_CT: '#7c3aed',
    DISCHARGE_SUMMARY: '#d97706', OTHER: '#64748b',
  };
  const bgColors: Record<string, string> = {
    PRESCRIPTION: 'bg-emerald-50', LAB_RESULT: 'bg-blue-50', IMAGING_XRAY_CT: 'bg-purple-50',
    DISCHARGE_SUMMARY: 'bg-amber-50', OTHER: 'bg-slate-50',
  };

  return (
    <div className={`size-9 rounded-xl flex items-center justify-center shrink-0 ${bgColors[type] || bgColors.OTHER}`}>
      <span className="material-symbols-outlined text-[18px]" aria-hidden="true" style={{ color: colorMap[type] || '#64748b' }}>
        {meta.icon}
      </span>
    </div>
  );
}

export function MemberDocumentsSidebar({
  memberId,
  documents,
  onDocumentAdded,
  onDocumentDeleted,
}: {
  memberId: string;
  documents: readonly DocItem[];
  onDocumentAdded?: (doc: PatientDocumentDto) => void;
  onDocumentDeleted?: (documentId: string) => void;
}) {
  const [uploadOpen, setUploadOpen] = useState(false);
  const [showAll, setShowAll] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [documentName, setDocumentName] = useState('');
  const [documentType, setDocumentType] = useState<PatientDocumentType>('LAB_RESULT');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState('');
  const [openingId, setOpeningId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const resetForm = () => {
    setFile(null);
    setDocumentName('');
    setDocumentType('LAB_RESULT');
    setNotes('');
    setFormError('');
  };

  const handleUploadSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!file) {
      setFormError('Vui lòng chọn tệp tài liệu (PDF hoặc hình ảnh).');
      return;
    }
    if (!documentName.trim()) {
      setFormError('Vui lòng nhập tên tài liệu.');
      return;
    }
    setSubmitting(true);
    setFormError('');
    try {
      const created = await patientsApi.uploadMemberDocument(memberId, {
        file,
        documentName: documentName.trim(),
        documentType,
        recordedDate: todayIsoDate(),
        notes: notes.trim() || undefined,
      });
      toast.success('Đã tải lên tài liệu');
      onDocumentAdded?.(created);
      resetForm();
      setUploadOpen(false);
    } catch (err) {
      setFormError(
        extractErrorMessage(err, 'Không tải lên được tài liệu. Vui lòng thử lại.'),
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleOpenDocument = async (doc: DocItem) => {
    if (!doc.id) {
      if (doc.fileUrl) {
        window.open(doc.fileUrl, '_blank', 'noopener,noreferrer');
      }
      return;
    }
    setOpeningId(doc.id);
    try {
      const blob = await patientsApi.fetchMemberDocumentBlob(memberId, doc.id);
      const url = URL.createObjectURL(blob);
      const opened = window.open(url, '_blank', 'noopener,noreferrer');
      if (!opened) {
        const link = document.createElement('a');
        link.href = url;
        link.download = doc.documentName || 'tai-lieu';
        link.click();
      }
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
    } catch (err) {
      toast.error(
        extractErrorMessage(err, 'Không mở được tài liệu. Vui lòng thử lại.'),
      );
    } finally {
      setOpeningId(null);
    }
  };

  const handleDeleteDocument = async (doc: DocItem) => {
    if (!doc.id) return;
    setDeletingId(doc.id);
    try {
      await patientsApi.deleteMemberDocument(memberId, doc.id);
      toast.success('Đã xóa tài liệu');
      onDocumentDeleted?.(doc.id);
    } catch (err) {
      toast.error(
        extractErrorMessage(err, 'Không xóa được tài liệu. Vui lòng thử lại.'),
      );
    } finally {
      setDeletingId(null);
    }
  };

  const visibleDocuments = showAll ? documents : documents.slice(0, 4);

  return (
    <>
      <Card className="border-slate-200 bg-white shadow-sm">
        <CardHeader className="pb-4 bg-gradient-to-r from-slate-50/80 to-transparent">
          <CardTitle className="text-base flex flex-wrap items-center justify-between gap-2">
            <span className="flex items-center gap-2">
              <span className="material-symbols-outlined text-[20px] text-blue-600" aria-hidden="true">folder_open</span>
              Tài liệu &amp; Đơn thuốc
              {documents.length > 0 && (
                <Badge variant="secondary" className="text-xs font-semibold bg-slate-100 text-slate-600">
                  {documents.length}
                </Badge>
              )}
            </span>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => {
                resetForm();
                setUploadOpen(true);
              }}
              className="h-8 gap-1.5 text-xs font-semibold text-primary border-blue-200 bg-blue-50/50 hover:bg-blue-100/70"
            >
              <span className="material-symbols-outlined text-[16px]" aria-hidden="true">upload_file</span>
              Tải tài liệu lên
            </Button>
          </CardTitle>
        </CardHeader>

        {documents.length === 0 ? (
          <CardContent className="py-10">
            <div className="flex flex-col items-center justify-center gap-3 text-center">
              <span className="material-symbols-outlined text-[40px] text-slate-300" aria-hidden="true">cloud_upload</span>
              <p className="text-base font-semibold text-slate-700">Chưa có tài liệu</p>
              <p className="text-sm text-slate-500 max-w-[260px]">
                Tải lên đơn thuốc, kết quả xét nghiệm hoặc giấy ra viện
              </p>
              <Button
                type="button"
                size="sm"
                onClick={() => {
                  resetForm();
                  setUploadOpen(true);
                }}
                className="mt-1 gap-1.5"
              >
                <span className="material-symbols-outlined text-[16px]" aria-hidden="true">upload_file</span>
                Tải tài liệu lên
              </Button>
            </div>
          </CardContent>
        ) : (
          <CardContent className="space-y-2">
            <ul className="divide-y divide-slate-100">
              {visibleDocuments.map((doc) => {
                const meta = MP.documentTypeMeta(doc.documentType);
                const isOpening = Boolean(doc.id && openingId === doc.id);
                const isDeleting = Boolean(doc.id && deletingId === doc.id);
                return (
                  <li
                    key={doc.id || doc.documentName}
                    className="flex flex-wrap items-center justify-between gap-3 py-3"
                  >
                    <div className="flex min-w-0 flex-1 items-center gap-3">
                      <DocumentIcon type={doc.documentType} />
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-semibold text-slate-800 truncate">
                          {doc.documentName}
                        </p>
                        <p className="text-xs text-slate-500 mt-0.5">
                          {meta.label}
                          {doc.recordedDate ? ` • ${MP.formatDateDisplay(doc.recordedDate)}` : ''}
                          {doc.fileSizeKb != null ? ` • ${MP.formatFileSize(doc.fileSizeKb)}` : ''}
                        </p>
                        {doc.notes && (
                          <p className="text-xs text-slate-500 mt-0.5 line-clamp-1">
                            {doc.notes}
                          </p>
                        )}
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={isOpening || isDeleting}
                        onClick={() => handleOpenDocument(doc)}
                        className="h-8 gap-1 text-xs"
                      >
                        <span className="material-symbols-outlined text-[15px]" aria-hidden="true">open_in_new</span>
                        {isOpening ? 'Đang mở…' : 'Xem / Tải'}
                      </Button>
                      {doc.id && (
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          disabled={isOpening || isDeleting}
                          onClick={() => handleDeleteDocument(doc)}
                          aria-label={`Xóa tài liệu ${doc.documentName}`}
                          className="h-8 px-2 text-xs text-rose-600 hover:bg-rose-50 hover:text-rose-700"
                        >
                          {isDeleting ? 'Đang xóa…' : 'Xóa'}
                        </Button>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>

            {documents.length > 4 && (
              <div className="pt-2 border-t border-slate-100">
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => setShowAll((prev) => !prev)}
                  className="w-full text-xs text-slate-600 hover:text-primary"
                >
                  {showAll
                    ? 'Thu gọn danh sách'
                    : `Xem tất cả ${documents.length} tài liệu`}
                </Button>
              </div>
            )}
          </CardContent>
        )}
      </Card>

      <Dialog
        open={uploadOpen}
        onOpenChange={(open) => {
          setUploadOpen(open);
          if (!open) resetForm();
        }}
      >
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Tải tài liệu y khoa lên</DialogTitle>
            <DialogDescription>
              Lưu trữ đơn thuốc, kết quả xét nghiệm hoặc giấy ra viện cho thành viên này.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleUploadSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="member-doc-file">Chọn tệp (PDF, JPG, PNG)</Label>
              <Input
                id="member-doc-file"
                type="file"
                accept=".pdf,.jpg,.jpeg,.png,.webp,application/pdf,image/*"
                disabled={submitting}
                onChange={(e) => {
                  const picked = e.target.files?.[0] ?? null;
                  setFile(picked);
                  if (picked && !documentName.trim()) {
                    setDocumentName(picked.name.replace(/\.[^.]+$/, ''));
                  }
                }}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="member-doc-name">Tên tài liệu</Label>
              <Input
                id="member-doc-name"
                value={documentName}
                disabled={submitting}
                placeholder="Ví dụ: Kết quả xét nghiệm máu"
                onChange={(e) => setDocumentName(e.target.value)}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="member-doc-type">Loại tài liệu</Label>
              <select
                id="member-doc-type"
                value={documentType}
                disabled={submitting}
                onChange={(e) =>
                  setDocumentType(e.target.value as PatientDocumentType)
                }
                className="flex h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-xs outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                {DOC_TYPE_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="member-doc-notes">Ghi chú (tùy chọn)</Label>
              <Input
                id="member-doc-notes"
                value={notes}
                disabled={submitting}
                placeholder="Ví dụ: Khám tại Bệnh viện Bạch Mai"
                onChange={(e) => setNotes(e.target.value)}
              />
            </div>

            {formError && (
              <p role="alert" className="text-sm text-rose-600">
                {formError}
              </p>
            )}

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                disabled={submitting}
                onClick={() => setUploadOpen(false)}
              >
                Hủy
              </Button>
              <Button type="submit" disabled={submitting}>
                {submitting ? 'Đang tải lên…' : 'Tải lên'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}
