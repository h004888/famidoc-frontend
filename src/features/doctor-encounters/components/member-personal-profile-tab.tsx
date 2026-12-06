'use client';

import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  Download,
  Droplets,
  FileText,
  Home,
  Loader2,
  Phone,
  ShieldAlert,
  User,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { doctorsApi, type DoctorFamilyDetailDto } from '@/lib/api/doctors.api';
import type { EncounterPatient } from '@/lib/api/encounters.api';
import {
  medicalBooksApi,
  type BookDocument,
  type BookVisitDetail,
} from '@/lib/api/medical-books.api';
import { downloadBookDocument } from '@/features/prescriptions/components/download-book-document';

const GENDER_LABEL: Record<string, string> = {
  MALE: 'Nam',
  FEMALE: 'Nữ',
  OTHER: 'Khác',
};

const RELATIONSHIP_LABEL: Record<string, string> = {
  SELF: 'Chủ hộ',
  SPOUSE: 'Vợ / Chồng',
  CHILD: 'Con',
  PARENT: 'Cha / Mẹ',
  OTHER: 'Thành viên khác',
};

const DOC_TYPE_LABEL: Record<string, string> = {
  LAB_RESULT: 'Kết quả xét nghiệm',
  IMAGING_XRAY_CT: 'Chẩn đoán hình ảnh',
  DISCHARGE_SUMMARY: 'Giấy ra viện',
  PRESCRIPTION: 'Đơn thuốc',
  OTHER: 'Tài liệu khác',
};

function formatDateVn(iso?: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return new Intl.DateTimeFormat('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    timeZone: 'Asia/Ho_Chi_Minh',
  }).format(d);
}

function calcAge(dob?: string | null): number | null {
  if (!dob) return null;
  const d = new Date(dob);
  if (Number.isNaN(d.getTime())) return null;
  const now = new Date();
  let age = now.getFullYear() - d.getFullYear();
  const m = now.getMonth() - d.getMonth();
  if (m < 0 || (m === 0 && now.getDate() < d.getDate())) age -= 1;
  return age >= 0 ? age : null;
}

function formatRelationship(raw?: string | null): string {
  if (!raw) return '—';
  return RELATIONSHIP_LABEL[raw] ?? raw;
}

function formatAllergies(allergies?: EncounterPatient['allergies']): string[] {
  if (!allergies || allergies.length === 0) return [];
  return allergies
    .map((a) => (typeof a === 'string' ? a : a.allergen))
    .map((s) => s.trim())
    .filter(Boolean);
}

export function MemberPersonalProfileTab({
  detail,
  familyId: familyIdProp,
  member,
}: {
  detail: BookVisitDetail;
  familyId?: string;
  member?: EncounterPatient | null;
}) {
  const familyId = familyIdProp || detail.patient.familyId || '';
  const patientId = detail.patient.id;

  const [family, setFamily] = useState<DoctorFamilyDetailDto | null>(null);
  const [documents, setDocuments] = useState<BookDocument[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [downloadingDocId, setDownloadingDocId] = useState('');

  useEffect(() => {
    if (!familyId || !patientId) {
      setLoading(false);
      return;
    }
    const controller = new AbortController();
    setLoading(true);
    setError('');

    Promise.allSettled([
      doctorsApi.getMyFamilyDetail(familyId),
      medicalBooksApi.documents(familyId, patientId, controller.signal),
    ])
      .then(([familyRes, docsRes]) => {
        if (controller.signal.aborted) return;
        if (familyRes.status === 'fulfilled') {
          setFamily(familyRes.value);
        }
        if (docsRes.status === 'fulfilled') {
          setDocuments(docsRes.value);
        }
        if (familyRes.status === 'rejected' && docsRes.status === 'rejected') {
          setError('Chưa tải được đầy đủ hồ sơ cá nhân. Đang hiển thị thông tin có sẵn.');
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });

    return () => controller.abort();
  }, [familyId, patientId]);

  const familyMember = family?.members.find((m) => m.id === patientId) ?? null;

  const fullName = familyMember?.fullName ?? member?.fullName ?? detail.patient.fullName;
  const dob = familyMember?.dateOfBirth ?? member?.dateOfBirth ?? detail.patient.dateOfBirth;
  const age = calcAge(dob);
  const genderRaw = familyMember?.gender ?? member?.gender ?? detail.patient.gender ?? null;
  const genderText = genderRaw ? (GENDER_LABEL[genderRaw] ?? genderRaw) : '—';
  const relationship = formatRelationship(
    familyMember?.relationshipToHead ??
      member?.relationshipToHead ??
      detail.patient.relationshipToHead,
  );
  const bloodType = familyMember?.bloodType ?? null;
  const chronicRaw = familyMember?.chronicDiseases ?? member?.chronicDiseases ?? null;
  const chronicText = Array.isArray(chronicRaw)
    ? chronicRaw.filter(Boolean).join(', ')
    : chronicRaw;
  const allergies = formatAllergies(member?.allergies);

  const handleDownloadDoc = async (doc: BookDocument) => {
    if (downloadingDocId) return;
    setDownloadingDocId(doc.id);
    try {
      await downloadBookDocument(familyId, patientId, doc.id, doc.documentName);
    } finally {
      setDownloadingDocId('');
    }
  };

  return (
    <div className="space-y-5">
      {loading && (
        <div className="flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-600">
          <Loader2 className="h-3.5 w-3.5 animate-spin text-teal-700" aria-hidden="true" />
          Đang tải đầy đủ hồ sơ cá nhân bệnh nhân…
        </div>
      )}

      {error && (
        <div className="flex items-center gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
          <AlertCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          {error}
        </div>
      )}

      {/* 1. Thông tin hành chính */}
      <section className="space-y-2.5">
        <h3 className="flex items-center gap-1.5 text-sm font-bold text-teal-900 border-b border-slate-100 pb-1.5">
          <User className="h-4 w-4 text-teal-700" aria-hidden="true" />
          Thông tin hành chính
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          <div className="rounded-lg border border-slate-200/80 bg-slate-50/70 px-3 py-2.5">
            <p className="text-[11px] font-medium text-slate-500">Họ và tên</p>
            <p className="mt-0.5 text-xs font-semibold text-slate-900">{fullName}</p>
          </div>
          <div className="rounded-lg border border-slate-200/80 bg-slate-50/70 px-3 py-2.5">
            <p className="text-[11px] font-medium text-slate-500">Ngày sinh / Tuổi</p>
            <p className="mt-0.5 text-xs font-semibold text-slate-900 tabular-nums">
              {dob ? `${formatDateVn(dob)}${age !== null ? ` (${age} tuổi)` : ''}` : '—'}
            </p>
          </div>
          <div className="rounded-lg border border-slate-200/80 bg-slate-50/70 px-3 py-2.5">
            <p className="text-[11px] font-medium text-slate-500">Giới tính</p>
            <p className="mt-0.5 text-xs font-semibold text-slate-900">{genderText}</p>
          </div>
          <div className="rounded-lg border border-slate-200/80 bg-slate-50/70 px-3 py-2.5">
            <p className="text-[11px] font-medium text-slate-500">Quan hệ với chủ hộ</p>
            <p className="mt-0.5 text-xs font-semibold text-slate-900">{relationship}</p>
          </div>
          <div className="rounded-lg border border-slate-200/80 bg-slate-50/70 px-3 py-2.5">
            <p className="text-[11px] font-medium text-slate-500 flex items-center gap-1">
              <Droplets className="h-3 w-3 text-rose-500" aria-hidden="true" />
              Nhóm máu
            </p>
            <p className="mt-0.5 text-xs font-semibold text-slate-900">
              {bloodType || 'Chưa cập nhật'}
            </p>
          </div>
          <div className="rounded-lg border border-slate-200/80 bg-slate-50/70 px-3 py-2.5">
            <p className="text-[11px] font-medium text-slate-500">Trạng thái theo dõi</p>
            <div className="mt-1">
              <Badge
                variant="outline"
                className={
                  familyMember?.status === 'INACTIVE'
                    ? 'border-slate-300 bg-slate-100 text-slate-700 text-[11px]'
                    : 'border-emerald-200 bg-emerald-50 text-emerald-800 text-[11px]'
                }
              >
                {familyMember?.status === 'INACTIVE' ? 'Ngưng theo dõi' : 'Đang theo dõi'}
              </Badge>
            </div>
          </div>
        </div>
      </section>

      {/* 2. Thông tin hộ gia đình & liên hệ */}
      {family && (
        <section className="space-y-2.5">
          <h3 className="flex items-center gap-1.5 text-sm font-bold text-teal-900 border-b border-slate-100 pb-1.5">
            <Home className="h-4 w-4 text-teal-700" aria-hidden="true" />
            Thông tin hộ gia đình &amp; liên hệ
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-2 rounded-lg border border-slate-200/80 bg-white p-3.5 text-xs">
            <p>
              <span className="text-slate-500">Chủ hộ: </span>
              <strong className="text-slate-900">{family.representativeName || '—'}</strong>
            </p>
            <p className="flex items-center gap-1.5">
              <Phone className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
              <span className="text-slate-500">SĐT chủ hộ: </span>
              <span className="font-semibold text-slate-900 tabular-nums">
                {family.representativePhone || '—'}
              </span>
            </p>
            <p className="flex items-center gap-1.5">
              <Phone className="h-3.5 w-3.5 text-rose-500" aria-hidden="true" />
              <span className="text-slate-500">SĐT khẩn cấp: </span>
              <span className="font-semibold text-slate-900 tabular-nums">
                {family.emergencyPhone || '—'}
              </span>
            </p>
            <p className="sm:col-span-2">
              <span className="text-slate-500">Địa chỉ: </span>
              <span className="text-slate-900">{family.homeAddress || '—'}</span>
            </p>
          </div>
        </section>
      )}

      {/* 3. Tiền sử bệnh & Dị ứng */}
      <section className="space-y-2.5">
        <h3 className="flex items-center gap-1.5 text-sm font-bold text-teal-900 border-b border-slate-100 pb-1.5">
          <ShieldAlert className="h-4 w-4 text-rose-600" aria-hidden="true" />
          Tiền sử bệnh &amp; Dị ứng
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="rounded-lg border border-slate-200/80 bg-white p-3 space-y-1">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
              Bệnh nền / Bệnh mạn tính
            </p>
            <p className="text-xs text-slate-800 whitespace-pre-wrap">
              {chronicText || 'Chưa ghi nhận bệnh nền.'}
            </p>
          </div>
          <div className="rounded-lg border border-rose-200/70 bg-rose-50/40 p-3 space-y-1.5">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-rose-700">
              Tiền sử dị ứng
            </p>
            {allergies.length > 0 ? (
              <div className="flex flex-wrap gap-1.5">
                {allergies.map((item, idx) => (
                  <span
                    key={`${item}-${idx}`}
                    className="inline-flex items-center rounded-full border border-rose-200 bg-white px-2.5 py-0.5 text-[11px] font-semibold text-rose-800"
                  >
                    {item}
                  </span>
                ))}
              </div>
            ) : (
              <p className="text-xs text-slate-700">Chưa ghi nhận dị ứng.</p>
            )}
          </div>
          {(detail.exam?.personalHistory || detail.exam?.familyHistory) && (
            <div className="sm:col-span-2 rounded-lg border border-slate-200/80 bg-slate-50/60 p-3 grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <p className="text-[11px] font-semibold text-slate-500">
                  Tiền sử bản thân (ghi nhận gần nhất)
                </p>
                <p className="mt-0.5 text-xs text-slate-800">
                  {detail.exam?.personalHistory || '—'}
                </p>
              </div>
              <div>
                <p className="text-[11px] font-semibold text-slate-500">
                  Tiền sử gia đình (ghi nhận gần nhất)
                </p>
                <p className="mt-0.5 text-xs text-slate-800">
                  {detail.exam?.familyHistory || '—'}
                </p>
              </div>
            </div>
          )}
        </div>
      </section>

      {/* 4. Tài liệu y tế đính kèm */}
      <section className="space-y-2.5">
        <h3 className="flex items-center gap-1.5 text-sm font-bold text-teal-900 border-b border-slate-100 pb-1.5">
          <FileText className="h-4 w-4 text-teal-700" aria-hidden="true" />
          Tài liệu y tế đính kèm ({documents.length})
        </h3>
        {documents.length === 0 ? (
          <p className="text-xs text-slate-500 italic">
            Chưa có tài liệu xét nghiệm hoặc hồ sơ đính kèm nào.
          </p>
        ) : (
          <ul className="space-y-2">
            {documents.map((doc) => (
              <li
                key={doc.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2"
              >
                <div className="min-w-0">
                  <p className="font-semibold text-slate-900 truncate">{doc.documentName}</p>
                  <p className="text-[11px] text-slate-500">
                    {DOC_TYPE_LABEL[doc.documentType] ?? doc.documentType} •{' '}
                    {formatDateVn(doc.recordedDate)}
                  </p>
                </div>
                {doc.downloadAvailable && (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={downloadingDocId === doc.id}
                    onClick={() => void handleDownloadDoc(doc)}
                    className="h-7 px-2.5 text-[11px]"
                  >
                    <Download className="h-3 w-3 mr-1" aria-hidden="true" />
                    {downloadingDocId === doc.id ? 'Đang tải…' : 'Tải xuống'}
                  </Button>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
