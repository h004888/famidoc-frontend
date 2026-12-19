'use client';

import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  HeartPulse,
  Home,
  Phone,
  RefreshCw,
  ShieldAlert,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { doctorsApi, type DoctorFamilyDetailDto } from '@/lib/api/doctors.api';
import { telehealthApi, type FamilyClinicalSnapshotMember } from '@/lib/api/telehealth.api';
import { cn } from '@/lib/utils';

const GENDER_LABEL: Record<string, string> = {
  MALE: 'Nam',
  FEMALE: 'Nữ',
  OTHER: 'Khác',
};

const RELATIONSHIP_LABEL: Record<string, string> = {
  SELF: 'Chủ hộ',
  HEAD: 'Chủ hộ',
  SPOUSE: 'Vợ / Chồng',
  CHILD: 'Con',
  PARENT: 'Cha / Mẹ',
  OTHER: 'Thành viên khác',
};

const ALLERGY_SEVERITY_LABEL: Record<string, string> = {
  MILD: 'Nhẹ',
  MODERATE: 'Trung bình',
  SEVERE: 'Nặng',
  LIFE_THREATENING_ANAPHYLAXIS: 'Nguy kịch / Sốc phản vệ',
};

const CHRONIC_STATUS_LABEL: Record<string, string> = {
  ACTIVE: 'Đang theo dõi',
  CONTROLLED: 'Đã kiểm soát',
  REMISSION: 'Thuyên giảm',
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

/** Hồ sơ sức khỏe của từng thành viên gia đình cạnh màn hình Video. */
export function FamilyClinicalSnapshotPanel({
  encounterId,
  contractId: contractIdProp,
  initialSnapshotMembers,
  selectedPatientId: controlledPatientId,
  onPatientChange,
  hideMemberSelector = false,
}: {
  encounterId: string;
  familyId?: string;
  contractId?: string;
  initialSnapshotMembers?: FamilyClinicalSnapshotMember[];
  selectedPatientId?: string;
  onPatientChange?: (patientId: string) => void;
  hideMemberSelector?: boolean;
}) {
  const [members, setMembers] = useState<FamilyClinicalSnapshotMember[] | null>(
    initialSnapshotMembers && initialSnapshotMembers.length > 0
      ? initialSnapshotMembers
      : null,
  );
  const [family, setFamily] = useState<DoctorFamilyDetailDto | null>(null);
  const [internalPatientId, setInternalPatientId] = useState<string>('');
  const selectedPatientId = controlledPatientId ?? internalPatientId;
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    if (initialSnapshotMembers && initialSnapshotMembers.length > 0) {
      setMembers(initialSnapshotMembers);
    }
  }, [initialSnapshotMembers]);

  useEffect(() => {
    let cancelled = false;
    setError(null);
    const hasInitial = Boolean(
      initialSnapshotMembers && initialSnapshotMembers.length > 0 && reloadKey === 0,
    );
    if (!hasInitial) setMembers(null);

    const loadSnapshot = hasInitial
      ? Promise.resolve({ members: initialSnapshotMembers as FamilyClinicalSnapshotMember[] })
      : telehealthApi.getClinicalSnapshot(encounterId);
    const loadFamily = contractIdProp
      ? doctorsApi.getMyFamilyDetail(contractIdProp).catch(() => null)
      : Promise.resolve(null);

    Promise.all([loadSnapshot, loadFamily])
      .then(([snapshotRes, familyRes]) => {
        if (cancelled) return;
        const list = snapshotRes?.members ?? [];
        setMembers(list);
        setFamily(familyRes);
        setInternalPatientId((prev) => {
          if (prev && list.some((m) => m.patientId === prev)) return prev;
          return list.find((m) => m.isParticipant)?.patientId ?? list[0]?.patientId ?? '';
        });
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Không tải được hồ sơ.');
        }
      });

    return () => {
      cancelled = true;
    };
  }, [encounterId, contractIdProp, reloadKey]);

  const selectedMember = useMemo(
    () => members?.find((m) => m.patientId === selectedPatientId) ?? members?.[0] ?? null,
    [members, selectedPatientId],
  );

  const familyMemberDetail = useMemo(
    () =>
      family?.members.find((m) => m.id === selectedMember?.patientId) ?? null,
    [family, selectedMember?.patientId],
  );

  if (error) {
    return (
      <div role="alert" className="space-y-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700">
        <p>{error}</p>
        <Button type="button" size="sm" variant="outline" onClick={() => setReloadKey((k) => k + 1)}>
          <RefreshCw className="mr-1.5 h-3.5 w-3.5" />
          Thử lại
        </Button>
      </div>
    );
  }
  if (!members) {
    return <p className="text-xs text-muted-foreground">Đang tải hồ sơ sức khỏe...</p>;
  }
  if (members.length === 0 || !selectedMember) {
    return <p className="text-xs text-muted-foreground">Chưa có thành viên nào trong hợp đồng.</p>;
  }

  const dob = familyMemberDetail?.dateOfBirth ?? selectedMember.dateOfBirth;
  const age = calcAge(dob);
  const genderRaw = familyMemberDetail?.gender ?? selectedMember.gender;
  const genderText = genderRaw ? (GENDER_LABEL[genderRaw] ?? genderRaw) : '—';
  const relationshipRaw =
    familyMemberDetail?.relationshipToHead ?? selectedMember.relationshipToHead;
  const relationshipText = RELATIONSHIP_LABEL[relationshipRaw] ?? relationshipRaw ?? '—';
  const bloodType = familyMemberDetail?.bloodType ?? selectedMember.bloodType;
  const heightCm = familyMemberDetail?.heightCm ?? selectedMember.heightCm;
  const weightKg = familyMemberDetail?.weightKg ?? selectedMember.weightKg;

  return (
    <div className="flex h-full flex-col gap-3 overflow-y-auto pr-1 text-xs">
      {/* Chọn thành viên gia đình */}
      {!hideMemberSelector && (
      <div className="space-y-1.5 rounded-xl border border-slate-200 bg-slate-50/70 p-2.5">
        <p className="text-xs font-semibold uppercase tracking-wide text-slate-600">
          Thành viên gia đình ({members.length})
        </p>
        <div
          role="tablist"
          aria-label="Chọn thành viên gia đình"
          className="flex flex-wrap gap-1.5"
        >
          {members.map((m) => {
            const active = m.patientId === selectedMember.patientId;
            return (
              <button
                key={m.patientId}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => {
                  setInternalPatientId(m.patientId);
                  onPatientChange?.(m.patientId);
                }}
                className={cn(
                  'inline-flex min-h-10 items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring cursor-pointer sm:min-h-8',
                  active
                    ? 'border-primary bg-primary text-primary-foreground'
                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-100',
                )}
              >
                <span>{m.fullName}</span>
                {m.isParticipant && (
                  <span
                    className={cn(
                      'rounded-full px-1.5 py-0.5 text-xs font-medium',
                      active
                        ? 'bg-white/20 text-white'
                        : 'bg-primary/10 text-primary',
                    )}
                  >
                    Tham gia
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>
      )}

      {/* Hồ sơ thành viên & gia đình */}
      <div className="space-y-3">
          {/* Tóm tắt lâm sàng nhanh */}
          <section className="space-y-2 rounded-xl border border-slate-200 bg-white p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-sm font-bold text-slate-900">
                {selectedMember.fullName}
              </p>
              {selectedMember.isParticipant && (
                <Badge
                  variant="outline"
                  className="border-teal-200 bg-teal-50 text-teal-800 text-[10px]"
                >
                  Tham gia ca này
                </Badge>
              )}
            </div>

            <div className="grid grid-cols-2 gap-2 rounded-lg bg-slate-50 p-2.5">
              <div>
                <span className="text-xs text-slate-600">Ngày sinh / Tuổi</span>
                <p className="font-semibold text-slate-900 tabular-nums">
                  {dob ? `${formatDateVn(dob)}${age !== null ? ` (${age}t)` : ''}` : '—'}
                </p>
              </div>
              <div>
                <span className="text-xs text-slate-600">Giới tính · Quan hệ</span>
                <p className="font-semibold text-slate-900">
                  {genderText} · {relationshipText}
                </p>
              </div>
              <div>
                <span className="text-xs text-slate-600">Nhóm máu</span>
                <p className="font-semibold text-slate-900">
                  {bloodType || 'Chưa cập nhật'}
                </p>
              </div>
              <div>
                <span className="text-xs text-slate-600">Chiều cao / Cân nặng</span>
                <p className="font-semibold text-slate-900 tabular-nums">
                  {heightCm || weightKg
                    ? `${heightCm ?? '—'} cm · ${weightKg ?? '—'} kg`
                    : '—'}
                </p>
              </div>
            </div>

            {selectedMember.latestVitals && (
              <p className="flex items-start gap-1.5 rounded-lg border border-sky-200/80 bg-sky-50/60 px-2.5 py-2 text-xs text-slate-800">
                <HeartPulse className="mt-0.5 h-3.5 w-3.5 shrink-0 text-sky-700" aria-hidden="true" />
                <span>
                  <strong>Sinh hiệu gần nhất:</strong>{' '}
                  {[
                    selectedMember.latestVitals.systolicBp
                      ? `HA ${selectedMember.latestVitals.systolicBp}/${selectedMember.latestVitals.diastolicBp ?? '--'}`
                      : null,
                    selectedMember.latestVitals.heartRate
                      ? `Mạch ${selectedMember.latestVitals.heartRate}`
                      : null,
                    selectedMember.latestVitals.spo2
                      ? `SpO2 ${selectedMember.latestVitals.spo2}%`
                      : null,
                    selectedMember.latestVitals.temperature
                      ? `${selectedMember.latestVitals.temperature}°C`
                      : null,
                    selectedMember.latestVitals.bloodGlucose
                      ? `ĐH ${selectedMember.latestVitals.bloodGlucose}`
                      : null,
                  ]
                    .filter(Boolean)
                    .join(' · ') || 'Chưa có chỉ số'}
                </span>
              </p>
            )}
          </section>

          {/* Dị ứng & Bệnh nền */}
          <section className="space-y-2 rounded-xl border border-slate-200 bg-white p-3">
            <h3 className="flex items-center gap-1.5 font-bold text-slate-900">
              <ShieldAlert className="h-3.5 w-3.5 text-rose-600" aria-hidden="true" />
              Dị ứng &amp; Tiền sử bệnh
            </h3>
            {selectedMember.allergies.length > 0 ? (
              <div className="space-y-1 rounded-lg border border-rose-200 bg-rose-50/70 p-2.5 text-rose-800">
                <p className="flex items-center gap-1 font-semibold">
                  <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  Dị ứng:
                </p>
                <p>
                  {selectedMember.allergies
                    .map(
                      (a) =>
                        `${a.allergenName} (${ALLERGY_SEVERITY_LABEL[a.severity] ?? a.severity})`,
                    )
                    .join(', ')}
                </p>
              </div>
            ) : (
              <p className="text-slate-500">Dị ứng: Chưa ghi nhận</p>
            )}

            {selectedMember.chronicConditions.length > 0 ? (
              <div className="space-y-1">
                <p className="font-semibold text-slate-700">Bệnh nền:</p>
                <ul className="space-y-1 text-slate-800">
                  {selectedMember.chronicConditions.map((c, idx) => (
                    <li key={`${c.conditionName}-${idx}`}>
                      • {c.conditionName}
                      {c.icd10Code ? ` (${c.icd10Code})` : ''} —{' '}
                      {CHRONIC_STATUS_LABEL[c.clinicalStatus] ?? c.clinicalStatus}
                    </li>
                  ))}
                </ul>
              </div>
            ) : familyMemberDetail?.chronicDiseases?.trim() ? (
              <p className="text-slate-800">
                <strong>Bệnh nền:</strong> {familyMemberDetail.chronicDiseases}
              </p>
            ) : (
              <p className="text-slate-500">Bệnh nền: Chưa ghi nhận</p>
            )}

            {familyMemberDetail?.currentMedications?.trim() && (
              <p className="text-slate-800">
                <strong>Thuốc đang dùng:</strong> {familyMemberDetail.currentMedications}
              </p>
            )}
            {familyMemberDetail?.surgicalAndHospitalHistory?.trim() && (
              <p className="text-slate-800">
                <strong>Phẫu thuật / Nhập viện:</strong>{' '}
                {familyMemberDetail.surgicalAndHospitalHistory}
              </p>
            )}
          </section>

          {/* Thông tin gia đình & liên hệ */}
          {family && (
            <section className="space-y-1.5 rounded-xl border border-slate-200 bg-white p-3">
              <h3 className="flex items-center gap-1.5 font-bold text-slate-900">
                <Home className="h-3.5 w-3.5 text-teal-700" aria-hidden="true" />
                Thông tin gia đình &amp; liên hệ
              </h3>
              <p className="text-slate-700">
                Chủ hộ:{' '}
                <strong className="text-slate-900">
                  {family.representativeName || '—'}
                </strong>
              </p>
              <p className="flex items-center gap-1.5 text-slate-700">
                <Phone className="h-3 w-3 text-slate-400" aria-hidden="true" />
                SĐT: <strong className="tabular-nums">{family.representativePhone || '—'}</strong>
                {family.emergencyPhone ? (
                  <span className="text-rose-700 tabular-nums">
                    · Khẩn cấp: <strong>{family.emergencyPhone}</strong>
                  </span>
                ) : null}
              </p>
              <p className="text-slate-700">Địa chỉ: {family.homeAddress || '—'}</p>
            </section>
          )}
      </div>
    </div>
  );
}
