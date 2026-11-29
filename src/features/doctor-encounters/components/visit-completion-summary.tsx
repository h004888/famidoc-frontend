'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, CheckCircle2, Clock } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import type {
  EncounterItem,
  EncounterPatient,
  ParticipantAttendanceStatus,
} from '@/lib/api/encounters.api';

export interface MemberCompletionSummary {
  patientId: string;
  patientName: string;
  attendanceStatus: ParticipantAttendanceStatus;
  icd10Code?: string;
  icd10Diagnosis?: string;
  prescriptionSummary?: string;
  followUpDate?: string | null;
}

export interface VisitCompletionSummaryProps {
  encounter: EncounterItem;
  members: EncounterPatient[];
  memberSummaries: MemberCompletionSummary[];
  completing?: boolean;
  onSaveDraftAndExit?: () => void;
  onCompleteVisit?: (options?: { departureTime?: string }) => Promise<void> | void;
  onViewMember?: (patientId: string) => void;
}

function formatDateVn(raw?: string | null): string {
  if (!raw) return '—';
  const datePart = String(raw).slice(0, 10);
  const [yyyy, mm, dd] = datePart.split('-');
  if (yyyy && mm && dd) return `${dd}/${mm}/${yyyy}`;
  return datePart;
}

export function VisitCompletionSummary({
  encounter,
  members,
  memberSummaries,
  completing = false,
  onSaveDraftAndExit,
  onCompleteVisit,
  onViewMember,
}: VisitCompletionSummaryProps) {
  const [departureTime, setDepartureTime] = useState('');

  const summaryByPatient = new Map(memberSummaries.map((s) => [s.patientId, s]));
  const participants = encounter.participants ?? [];
  const emrs = encounter.clinicalEmrs ?? [];
  const isCompleted =
    encounter.encounterStatus === 'COMPLETED' || Boolean(encounter.doctorCompletedAt);

  const rows = members.map((m) => {
    const local = summaryByPatient.get(m.id);
    const participant = participants.find((p) => p.patientId === m.id);
    const emr = emrs.find((e) => e.patientId === m.id) as
      | (NonNullable<EncounterItem['clinicalEmrs']>[number] & {
          icd10Code?: string | null;
          icd10Diagnosis?: string | null;
          followUpDate?: string | null;
        })
      | undefined;

    const attendanceStatus =
      participant?.attendanceStatus ?? local?.attendanceStatus ?? 'PLANNED';
    const absenceReason = participant?.absenceReason ?? null;
    const isFinalized = Boolean(emr?.isFinalized);
    const isAbsent = attendanceStatus === 'ABSENT';
    const isConfirmed = !isAbsent && (attendanceStatus === 'EXAMINED' || isFinalized);
    const isDraft = !isAbsent && !isConfirmed;

    let statusLabel = 'Nháp';
    if (isAbsent) {
      statusLabel = absenceReason ? `Vắng — ${absenceReason}` : 'Vắng mặt';
    } else if (isConfirmed) {
      statusLabel = 'Đã chốt hồ sơ';
    }

    let prescriptionSummary = local?.prescriptionSummary;
    if (!prescriptionSummary) {
      if (isAbsent || isDraft) {
        prescriptionSummary = 'Không phát sinh đơn thuốc';
      } else if (emr?.prescriptions) {
        prescriptionSummary =
          emr.prescriptions.length > 0
            ? `${emr.prescriptions.length} đơn thuốc`
            : 'Không kê đơn thuốc';
      } else {
        prescriptionSummary = 'Không rõ';
      }
    }

    const icd10Code = local?.icd10Code ?? emr?.icd10Code ?? '';
    const icd10Diagnosis = local?.icd10Diagnosis ?? emr?.icd10Diagnosis ?? '';
    const primaryDiagnosis =
      isAbsent
        ? '—'
        : icd10Code && icd10Diagnosis
          ? `${icd10Code} — ${icd10Diagnosis}`
          : icd10Code || icd10Diagnosis || '—';

    const followUpDate = formatDateVn(local?.followUpDate ?? emr?.followUpDate ?? null);

    return {
      patientId: m.id,
      patientName: m.fullName,
      attendanceStatus,
      isConfirmed,
      isDraft,
      isAbsent,
      statusLabel,
      primaryDiagnosis,
      prescriptionSummary,
      followUpDate,
    };
  });

  const unconfirmedCount = rows.filter((r) => !r.isAbsent && !r.isConfirmed).length;

  return (
    <div className="space-y-4">
      {isCompleted ? (
        <Card className="p-5 border border-emerald-200 bg-emerald-50/50 space-y-2">
          <div className="flex items-center gap-2 text-emerald-800">
            <CheckCircle2 className="w-5 h-5" />
            <h2 className="text-lg font-bold">Đã hoàn tất ca khám tại nhà</h2>
          </div>
          <p className="text-xs text-emerald-900">
            {encounter.familyConfirmedArrivalAt
              ? 'Gia đình đã xác nhận bác sĩ có mặt. Toàn bộ hồ sơ khám đã được chuyển sang trạng thái Hoàn tất.'
              : 'Hồ sơ bệnh án đã được gửi tới gia đình. Hệ thống đã gửi thông báo nhắc gia đình xác nhận 1 chạm trong vòng 48 giờ.'}
          </p>
        </Card>
      ) : (
        <Card className="p-5 border border-slate-200 bg-white space-y-1">
          <h2 className="text-lg font-bold text-slate-900">Kết thúc buổi khám tại nhà</h2>
          <p className="text-xs text-slate-600">
            Kiểm tra lại kết quả khám của từng thành viên và ghi nhận giờ rời nhà trước khi hoàn tất.
          </p>
        </Card>
      )}

      <Card className="overflow-hidden border border-slate-200 bg-white">
        <div className="px-4 py-3 border-b border-slate-100 bg-slate-50/70">
          <h3 className="text-sm font-bold text-slate-900">
            Tổng hợp kết quả khám từng thành viên
          </h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/40 text-slate-500">
                <th className="py-2.5 px-4 font-semibold">Thành viên</th>
                <th className="py-2.5 px-4 font-semibold">Trạng thái</th>
                <th className="py-2.5 px-4 font-semibold">Bệnh chính</th>
                <th className="py-2.5 px-4 font-semibold">Đơn thuốc</th>
                <th className="py-2.5 px-4 font-semibold">Hẹn tái khám</th>
                {onViewMember && (
                  <th className="py-2.5 px-4 font-semibold text-right">Thao tác</th>
                )}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {rows.map((item) => (
                <tr key={item.patientId} className="hover:bg-slate-50/50">
                  <td className="py-3 px-4 font-bold text-slate-900">{item.patientName}</td>
                  <td className="py-3 px-4">
                    <Badge variant="outline" className="text-[10px]">
                      {item.statusLabel}
                    </Badge>
                  </td>
                  <td className="py-3 px-4 text-slate-700">{item.primaryDiagnosis}</td>
                  <td className="py-3 px-4 text-slate-700 font-medium">
                    {item.prescriptionSummary}
                  </td>
                  <td className="py-3 px-4 text-slate-700 tabular-nums">
                    {item.followUpDate}
                  </td>
                  {onViewMember && (
                    <td className="py-3 px-4 text-right">
                      {!item.isAbsent && (
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() => onViewMember(item.patientId)}
                        >
                          Xem chi tiết
                        </Button>
                      )}
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      {!isCompleted && (
        <Card className="p-4 sm:p-5 border border-slate-200 bg-white space-y-4">
          <div className="max-w-xs space-y-1.5">
            <Label htmlFor="departure-time" className="text-xs font-semibold text-slate-700 flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5 text-slate-500" />
              Giờ rời nhà
            </Label>
            <Input
              id="departure-time"
              type="time"
              value={departureTime}
              onChange={(e) => setDepartureTime(e.target.value)}
            />
          </div>

          {unconfirmedCount > 0 && (
            <p className="text-xs font-medium text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
              Còn {unconfirmedCount} trang khám chưa xác nhận.
            </p>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <Button
              type="button"
              variant="outline"
              onClick={onSaveDraftAndExit}
              className="rounded-xl"
            >
              Lưu nháp, hoàn tất sau
            </Button>
            <Button
              type="button"
              disabled={unconfirmedCount > 0 || completing}
              onClick={() => void onCompleteVisit?.({ departureTime: departureTime || undefined })}
              className="rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold"
            >
              Hoàn tất buổi khám
            </Button>
          </div>
        </Card>
      )}

      <div className="flex justify-start">
        <Button asChild variant="outline" className="rounded-xl">
          <Link href="/doctor/timetable">
            <ArrowLeft className="w-4 h-4 mr-1.5" />
            ◄ Quay về Lịch trực &amp; Ca khám
          </Link>
        </Button>
      </div>
    </div>
  );
}
