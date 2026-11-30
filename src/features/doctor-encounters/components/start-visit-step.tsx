'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { notifyApiError } from '@/lib/api/error-handler';
import {
  encountersApi,
  type EncounterItem,
  type EncounterPatient,
} from '@/lib/api/encounters.api';
import {
  medicalBooksApi,
  type HomeEnvironment,
  type HomeEnvironmentEnvelope,
  type SaveHomeEnvironmentBody,
} from '@/lib/api/medical-books.api';
import { formatEncounterTime } from '@/lib/encounter-dual-lane';
import { validateStartVisit } from '../lib/start-visit-validation';
import { VisitStepper } from './visit-stepper';

type AttendanceState = {
  attendanceStatus: 'PRESENT' | 'ABSENT' | 'EXAMINED';
  absenceReason: string;
};

function resolveMembers(encounter: EncounterItem | null): EncounterPatient[] {
  if (!encounter) return [];
  const fromContract =
    encounter.contract?.members
      ?.map((m) => m.patient)
      .filter((p): p is EncounterPatient => Boolean(p)) ?? [];
  const source =
    fromContract.length > 0
      ? fromContract
      : encounter.participants
          ?.map((p) => p.patient)
          .filter((p): p is EncounterPatient => Boolean(p)) ?? [];
  const resolved = source.length > 0 ? source : encounter.patient ? [encounter.patient] : [];
  const seen = new Set<string>();
  return resolved.filter((patient) => {
    if (!patient.id || seen.has(patient.id)) return false;
    seen.add(patient.id);
    return true;
  });
}

function formatIsoDateVi(isoDate?: string | null): string {
  if (!isoDate) return '';
  const datePart = isoDate.slice(0, 10);
  const [y, m, d] = datePart.split('-');
  if (!y || !m || !d) return datePart;
  return `${d}/${m}/${y}`;
}

function HomeEnvironmentFields({
  saving,
  disabled = false,
  housingNotes,
  waterSource,
  pets,
  notes,
  fallRisk,
  smokingInHouse,
  onChangeHousingNotes,
  onChangeWaterSource,
  onChangePets,
  onChangeNotes,
  onChangeFallRisk,
  onChangeSmokingInHouse,
  onCopyPrevious,
}: {
  saving: boolean;
  disabled?: boolean;
  housingNotes: string;
  waterSource: string;
  pets: string;
  notes: string;
  fallRisk: boolean;
  smokingInHouse: boolean;
  onChangeHousingNotes: (v: string) => void;
  onChangeWaterSource: (v: string) => void;
  onChangePets: (v: string) => void;
  onChangeNotes: (v: string) => void;
  onChangeFallRisk: (v: boolean) => void;
  onChangeSmokingInHouse: (v: boolean) => void;
  onCopyPrevious: () => void;
}) {
  const isDisabled = saving || disabled;
  return (
    <section className="space-y-4 rounded-lg border border-slate-200 bg-white p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-sm font-semibold text-slate-900">Môi trường sống tại nhà</h2>
        <Button type="button" variant="outline" disabled={isDisabled} onClick={onCopyPrevious}>
          Lấy lại từ lần khám trước
        </Button>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <label className="block space-y-1 text-sm">
          <span className="font-medium text-slate-900">Điều kiện nhà ở</span>
          <input
            type="text"
            value={housingNotes}
            disabled={isDisabled}
            onChange={(e) => onChangeHousingNotes(e.target.value)}
            className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 disabled:bg-slate-100 disabled:text-slate-500"
          />
        </label>
        <label className="block space-y-1 text-sm">
          <span className="font-medium text-slate-900">Nguồn nước</span>
          <input
            type="text"
            value={waterSource}
            disabled={isDisabled}
            onChange={(e) => onChangeWaterSource(e.target.value)}
            className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 disabled:bg-slate-100 disabled:text-slate-500"
          />
        </label>
        <label className="block space-y-1 text-sm">
          <span className="font-medium text-slate-900">Vật nuôi</span>
          <input
            type="text"
            value={pets}
            disabled={isDisabled}
            onChange={(e) => onChangePets(e.target.value)}
            className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 disabled:bg-slate-100 disabled:text-slate-500"
          />
        </label>
        <label className="block space-y-1 text-sm">
          <span className="font-medium text-slate-900">Ghi chú thêm</span>
          <input
            type="text"
            value={notes}
            disabled={isDisabled}
            onChange={(e) => onChangeNotes(e.target.value)}
            className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 disabled:bg-slate-100 disabled:text-slate-500"
          />
        </label>
      </div>

      <div className="flex flex-wrap gap-6 text-sm text-slate-900">
        <label className="inline-flex items-center gap-2">
          <input
            type="checkbox"
            checked={fallRisk}
            disabled={isDisabled}
            onChange={(e) => onChangeFallRisk(e.target.checked)}
          />
          <span>Nguy cơ té ngã</span>
        </label>
        <label className="inline-flex items-center gap-2">
          <input
            type="checkbox"
            checked={smokingInHouse}
            disabled={isDisabled}
            onChange={(e) => onChangeSmokingInHouse(e.target.checked)}
          />
          <span>Có người hút thuốc trong nhà</span>
        </label>
      </div>
    </section>
  );
}

const LOCKED_STATUSES = new Set(['DISPUTED', 'NO_SHOW', 'CANCELLED', 'COMPLETED']);

export function StartVisitStep({ encounterId }: { encounterId: string }) {
  const router = useRouter();
  const [encounter, setEncounter] = useState<EncounterItem | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const [visitAddress, setVisitAddress] = useState('');
  const [arrivalTime, setArrivalTime] = useState('');
  const [primaryInformant, setPrimaryInformant] = useState('');
  const [otherInformantName, setOtherInformantName] = useState('');
  const [otherInformantRelation, setOtherInformantRelation] = useState('');
  const [housingNotes, setHousingNotes] = useState('');
  const [waterSource, setWaterSource] = useState('');
  const [pets, setPets] = useState('');
  const [fallRisk, setFallRisk] = useState(false);
  const [smokingInHouse, setSmokingInHouse] = useState(false);
  const [notes, setNotes] = useState('');
  const [attendanceMap, setAttendanceMap] = useState<Record<string, AttendanceState>>({});
  const [touched, setTouched] = useState<Record<string, boolean>>({});
  const [apiErrors, setApiErrors] = useState<Record<string, string>>({});

  const visitAddressRef = useRef<HTMLInputElement | null>(null);
  const primaryInformantRef = useRef<HTMLSelectElement | null>(null);
  const otherNameRef = useRef<HTMLInputElement | null>(null);
  const otherRelationRef = useRef<HTMLInputElement | null>(null);

  const members = useMemo(() => resolveMembers(encounter), [encounter]);

  const hydrateInformant = (rawName: string, membersList: EncounterPatient[]) => {
    const trimmed = rawName.trim();
    if (!trimmed) {
      setPrimaryInformant('');
      setOtherInformantName('');
      setOtherInformantRelation('');
      return;
    }
    const matched = membersList.find(
      (m) => m.fullName.trim().toLowerCase() === trimmed.toLowerCase(),
    );
    if (matched) {
      setPrimaryInformant(matched.fullName);
      setOtherInformantName('');
      setOtherInformantRelation('');
      return;
    }
    const otherMatch = trimmed.match(/^(.+?)\s*\((.+)\)$/);
    if (otherMatch) {
      setPrimaryInformant('OTHER');
      setOtherInformantName(otherMatch[1].trim());
      setOtherInformantRelation(otherMatch[2].trim());
      return;
    }
    // Không khớp thành viên và không đúng dạng "Tên (Quan hệ)": để trống để bác sĩ tự chọn.
    setPrimaryInformant('');
    setOtherInformantName('');
    setOtherInformantRelation('');
  };

  const applyEnvironment = (
    rawEnv: HomeEnvironment | HomeEnvironmentEnvelope | null | undefined,
    membersList: EncounterPatient[],
  ) => {
    if (!rawEnv) return;
    const env: HomeEnvironment | null =
      'homeEnvironment' in rawEnv
        ? rawEnv.homeEnvironment
          ? {
              ...rawEnv.homeEnvironment,
              ...(rawEnv.participants ? { participants: rawEnv.participants } : {}),
            }
          : rawEnv.participants?.length
            ? { participants: rawEnv.participants }
            : null
        : rawEnv;
    if (!env) return;
    if (env.visitAddress != null) setVisitAddress(env.visitAddress);
    if (env.primaryInformantName != null) {
      hydrateInformant(env.primaryInformantName, membersList);
    }
    if (env.housingNotes != null) setHousingNotes(env.housingNotes);
    if (env.waterSource != null) setWaterSource(env.waterSource);
    if (env.pets != null) setPets(env.pets);
    if (typeof env.fallRisk === 'boolean') setFallRisk(env.fallRisk);
    if (typeof env.smokingInHouse === 'boolean') setSmokingInHouse(env.smokingInHouse);
    if (env.notes != null) setNotes(env.notes);
    if (Array.isArray(env.participants) && env.participants.length > 0) {
      setAttendanceMap((prev) => {
        const next = { ...prev };
        for (const p of env.participants ?? []) {
          next[p.patientId] = {
            attendanceStatus:
              p.attendanceStatus === 'ABSENT'
                ? 'ABSENT'
                : p.attendanceStatus === 'EXAMINED'
                  ? 'EXAMINED'
                  : 'PRESENT',
            absenceReason: p.absenceReason ?? '',
          };
        }
        return next;
      });
    }
  };

  useEffect(() => {
    const controller = new AbortController();
    let active = true;

    async function load() {
      setLoading(true);
      setError('');
      try {
        const [detail, homeEnv] = await Promise.all([
          encountersApi.getEncounterDetail(encounterId),
          medicalBooksApi.homeEnvironment(encounterId, controller.signal).catch(() => null),
        ]);
        if (!active) return;
        setEncounter(detail);

        const membersList = resolveMembers(detail);
        const initialAttendance: Record<string, AttendanceState> = {};
        for (const member of membersList) {
          const existing = detail.participants?.find((p) => p.patientId === member.id);
          initialAttendance[member.id] = {
            attendanceStatus:
              existing?.attendanceStatus === 'ABSENT'
                ? 'ABSENT'
                : existing?.attendanceStatus === 'EXAMINED'
                  ? 'EXAMINED'
                  : 'PRESENT',
            absenceReason: existing?.absenceReason ?? '',
          };
        }
        setAttendanceMap(initialAttendance);
        setVisitAddress(
          detail.contract?.familyUnit?.homeAddress || detail.contract?.familyUnit?.address || '',
        );
        const formattedTime = formatEncounterTime(detail.scheduledTime);
        setArrivalTime(formattedTime === '—' ? '' : formattedTime);
        hydrateInformant(detail.contract?.familyRepresentativeName || '', membersList);

        if (homeEnv) {
          applyEnvironment(homeEnv, membersList);
        }
      } catch (err) {
        if (!active) return;
        setError(err instanceof Error ? err.message : 'Không thể tải thông tin buổi khám.');
      } finally {
        if (active) setLoading(false);
      }
    }

    void load();
    return () => {
      active = false;
      controller.abort();
    };
  }, [encounterId]);

  const validationErrors = useMemo(
    () =>
      validateStartVisit({
        visitAddress,
        primaryInformant,
        otherInformantName,
        otherInformantRelation,
        members,
        attendanceMap,
      }),
    [
      visitAddress,
      primaryInformant,
      otherInformantName,
      otherInformantRelation,
      members,
      attendanceMap,
    ],
  );

  const fieldErrors = useMemo(() => {
    const merged = { ...validationErrors };
    for (const [k, v] of Object.entries(apiErrors)) {
      if (v) merged[k] = v;
    }
    return merged;
  }, [validationErrors, apiErrors]);

  const getFieldError = (field: string) =>
    touched[field] || apiErrors[field] ? fieldErrors[field] : undefined;

  const markTouched = (field: string) => {
    setTouched((prev) => ({ ...prev, [field]: true }));
  };

  const resolvedInformantName =
    primaryInformant === 'OTHER'
      ? `${otherInformantName.trim()} (${otherInformantRelation.trim()})`
      : primaryInformant.trim();

  const buildPayload = (): SaveHomeEnvironmentBody => ({
    visitAddress: visitAddress.trim() || undefined,
    primaryInformantName: resolvedInformantName || undefined,
    housingNotes: housingNotes.trim() || undefined,
    waterSource: waterSource.trim() || undefined,
    pets: pets.trim() || undefined,
    fallRisk,
    smokingInHouse,
    notes: notes.trim() || undefined,
    participants: members
      .filter((m) => attendanceMap[m.id]?.attendanceStatus !== 'EXAMINED')
      .map((m) => {
        const state = attendanceMap[m.id] ?? { attendanceStatus: 'PRESENT', absenceReason: '' };
        const status: 'PRESENT' | 'ABSENT' =
          state.attendanceStatus === 'ABSENT' ? 'ABSENT' : 'PRESENT';
        return {
          patientId: m.id,
          attendanceStatus: status,
          ...(status === 'ABSENT' ? { absenceReason: state.absenceReason.trim() } : {}),
        };
      }),
  });

  const isLockedStatus = encounter
    ? LOCKED_STATUSES.has(String(encounter.encounterStatus || '').toUpperCase())
    : false;
  const isWaitingFamilyArrival = Boolean(
    encounter &&
      !isLockedStatus &&
      String(encounter.encounterType || '').toUpperCase() === 'HOME_VISIT' &&
      !encounter.familyConfirmedArrivalAt,
  );
  const isFormLocked = isLockedStatus || isWaitingFamilyArrival;

  const handleCopyPrevious = async () => {
    if (isFormLocked) return;
    setSaving(true);
    setError('');
    try {
      const prev = await medicalBooksApi.previousHomeEnvironment(encounterId);
      if (!prev) {
        toast.info('Chưa có dữ liệu lần khám trước để lấy lại.');
        return;
      }
      setHousingNotes(prev.housingNotes ?? '');
      setWaterSource(prev.waterSource ?? '');
      setPets(prev.pets ?? '');
      setFallRisk(Boolean(prev.fallRisk));
      setSmokingInHouse(Boolean(prev.smokingInHouse));
      setNotes(prev.notes ?? '');
      toast.success(`Đã lấy dữ liệu từ buổi khám ${formatIsoDateVi(prev.sourceDate)}.`);
    } catch (err) {
      notifyApiError(err, 'Không thể lấy dữ liệu từ lần khám trước.');
    } finally {
      setSaving(false);
    }
  };

  const handleStartVisit = async () => {
    if (isFormLocked) return;
    setError('');
    setApiErrors({});

    const allTouched: Record<string, boolean> = {
      visitAddress: true,
      primaryInformant: true,
      otherInformantName: true,
      otherInformantRelation: true,
      participants: true,
    };
    for (const m of members) {
      allTouched[`absenceReason.${m.id}`] = true;
    }
    setTouched(allTouched);

    if (Object.keys(validationErrors).length > 0) {
      toast.error('Vui lòng kiểm tra các ô được đánh dấu đỏ.');
      if (validationErrors.visitAddress) visitAddressRef.current?.focus();
      else if (validationErrors.primaryInformant) primaryInformantRef.current?.focus();
      else if (validationErrors.otherInformantName) otherNameRef.current?.focus();
      else if (validationErrors.otherInformantRelation) otherRelationRef.current?.focus();
      return;
    }

    setSaving(true);
    try {
      await medicalBooksApi.saveHomeEnvironment(encounterId, buildPayload());
      router.push(`/doctor/encounters?encounterId=${encodeURIComponent(encounterId)}`);
    } catch (err) {
      const mapped = notifyApiError(err, 'Không thể lưu thông tin bắt đầu buổi khám.');
      if (Object.keys(mapped).length > 0) setApiErrors(mapped);
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="mx-auto max-w-4xl bg-white p-6 text-sm text-slate-900">
        Đang tải thông tin buổi khám...
      </div>
    );
  }

  const visitAddressErr = getFieldError('visitAddress');
  const informantErr = getFieldError('primaryInformant');
  const otherNameErr = getFieldError('otherInformantName');
  const otherRelationErr = getFieldError('otherInformantRelation');
  const participantsErr = getFieldError('participants');

  return (
    <div className="mx-auto max-w-4xl space-y-6 bg-white p-6 text-slate-900">
      <VisitStepper current="start" />
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Bắt đầu buổi khám</h1>
          <p className="mt-1 text-sm text-slate-700">
            Xác nhận địa điểm, thành viên có mặt và môi trường sống tại nhà trước khi khám.
          </p>
        </div>
        <Link
          href="/doctor/encounters"
          className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-900 hover:bg-slate-50"
        >
          Quay lại danh sách
        </Link>
      </div>

      {isLockedStatus && (
        <div
          role="alert"
          className="rounded-xl border border-amber-300 bg-amber-50 px-4 py-2.5 text-xs font-semibold text-amber-900"
        >
          Ca khám đang bị khóa — chỉ xem.
        </div>
      )}

      {isWaitingFamilyArrival && (
        <div
          role="alert"
          className="rounded-xl border border-sky-300 bg-sky-50 px-4 py-2.5 text-xs font-semibold text-sky-900"
        >
          Sổ khám đang khóa: Vui lòng yêu cầu gia đình xác nhận bác sĩ đã đến thăm khám để mở khóa Sổ khám.
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="rounded-md border border-red-300 bg-white p-3 text-sm font-medium text-red-700"
        >
          {error}
        </div>
      )}

      <section className="space-y-4 rounded-lg border border-slate-200 bg-white p-4">
        <h2 className="text-sm font-semibold text-slate-900">Thông tin tiếp cận</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="block space-y-1 text-sm">
            <span className="font-medium text-slate-900">
              Địa điểm khám <span className="text-red-600">*</span>
            </span>
            <input
              ref={visitAddressRef}
              type="text"
              value={visitAddress}
              disabled={saving || isFormLocked}
              aria-invalid={Boolean(visitAddressErr)}
              onChange={(e) => {
                setVisitAddress(e.target.value);
                setApiErrors((prev) => ({ ...prev, visitAddress: '' }));
              }}
              onBlur={() => markTouched('visitAddress')}
              className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 disabled:bg-slate-100 disabled:text-slate-500 aria-[invalid=true]:border-red-500"
            />
            {visitAddressErr && (
              <p className="text-xs font-medium text-red-600">{visitAddressErr}</p>
            )}
          </label>
          <label className="block space-y-1 text-sm">
            <span className="font-medium text-slate-900">Giờ đến</span>
            <input
              type="time"
              value={arrivalTime}
              disabled={saving || isFormLocked}
              onChange={(e) => setArrivalTime(e.target.value)}
              className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 disabled:bg-slate-100 disabled:text-slate-500"
            />
          </label>
        </div>

        <div className="space-y-3">
          <label className="block space-y-1 text-sm">
            <span className="font-medium text-slate-900">
              Người cung cấp thông tin chính <span className="text-red-600">*</span>
            </span>
            <select
              ref={primaryInformantRef}
              value={primaryInformant}
              disabled={saving || isFormLocked}
              aria-invalid={Boolean(informantErr)}
              onChange={(e) => {
                setPrimaryInformant(e.target.value);
                setApiErrors((prev) => ({ ...prev, primaryInformant: '' }));
              }}
              onBlur={() => markTouched('primaryInformant')}
              className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 disabled:bg-slate-100 disabled:text-slate-500 aria-[invalid=true]:border-red-500"
            >
              <option value="">-- Chọn người cung cấp thông tin --</option>
              {members.map((member) => (
                <option key={member.id} value={member.fullName}>
                  {member.fullName}
                </option>
              ))}
              <option value="OTHER">Người khác</option>
            </select>
            {informantErr && <p className="text-xs font-medium text-red-600">{informantErr}</p>}
          </label>

          {primaryInformant === 'OTHER' && (
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="block space-y-1 text-sm">
                <span className="font-medium text-slate-900">
                  Họ tên <span className="text-red-600">*</span>
                </span>
                <input
                  ref={otherNameRef}
                  type="text"
                  value={otherInformantName}
                  disabled={saving || isFormLocked}
                  aria-invalid={Boolean(otherNameErr)}
                  onChange={(e) => setOtherInformantName(e.target.value)}
                  onBlur={() => markTouched('otherInformantName')}
                  className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 disabled:bg-slate-100 disabled:text-slate-500 aria-[invalid=true]:border-red-500"
                />
                {otherNameErr && (
                  <p className="text-xs font-medium text-red-600">{otherNameErr}</p>
                )}
              </label>
              <label className="block space-y-1 text-sm">
                <span className="font-medium text-slate-900">
                  Quan hệ <span className="text-red-600">*</span>
                </span>
                <input
                  ref={otherRelationRef}
                  type="text"
                  value={otherInformantRelation}
                  disabled={saving || isFormLocked}
                  aria-invalid={Boolean(otherRelationErr)}
                  onChange={(e) => setOtherInformantRelation(e.target.value)}
                  onBlur={() => markTouched('otherInformantRelation')}
                  className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 disabled:bg-slate-100 disabled:text-slate-500 aria-[invalid=true]:border-red-500"
                />
                {otherRelationErr && (
                  <p className="text-xs font-medium text-red-600">{otherRelationErr}</p>
                )}
              </label>
            </div>
          )}
        </div>
      </section>

      <section className="space-y-3 rounded-lg border border-slate-200 bg-white p-4">
        <h2 className="text-sm font-semibold text-slate-900">Thành viên gia đình</h2>
        {participantsErr && (
          <p className="text-xs font-medium text-red-600">{participantsErr}</p>
        )}
        <div className="divide-y divide-slate-200">
          {members.map((member) => {
            const state = attendanceMap[member.id] ?? {
              attendanceStatus: 'PRESENT',
              absenceReason: '',
            };
            const isExamined = state.attendanceStatus === 'EXAMINED';
            const reasonErr = getFieldError(`absenceReason.${member.id}`);
            return (
              <div key={member.id} className="space-y-2 py-3 first:pt-0 last:pb-0">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <span className="text-sm font-medium text-slate-900">{member.fullName}</span>
                  {isExamined ? (
                    <span className="inline-flex items-center rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-700">
                      Đã chốt hồ sơ
                    </span>
                  ) : (
                    <div className="flex items-center gap-4 text-sm">
                      <label className="inline-flex items-center gap-1.5 text-slate-900">
                        <input
                          type="radio"
                          name={`attendance-${member.id}`}
                          checked={state.attendanceStatus === 'PRESENT'}
                          disabled={saving || isFormLocked}
                          onChange={() =>
                            setAttendanceMap((prev) => ({
                              ...prev,
                              [member.id]: { attendanceStatus: 'PRESENT', absenceReason: '' },
                            }))
                          }
                        />
                        <span>Có mặt</span>
                      </label>
                      <label className="inline-flex items-center gap-1.5 text-slate-900">
                        <input
                          type="radio"
                          name={`attendance-${member.id}`}
                          checked={state.attendanceStatus === 'ABSENT'}
                          disabled={saving || isFormLocked}
                          onChange={() =>
                            setAttendanceMap((prev) => ({
                              ...prev,
                              [member.id]: {
                                attendanceStatus: 'ABSENT',
                                absenceReason: prev[member.id]?.absenceReason ?? '',
                              },
                            }))
                          }
                        />
                        <span>Vắng</span>
                      </label>
                    </div>
                  )}
                </div>
                {state.attendanceStatus === 'ABSENT' && (
                  <div className="space-y-1">
                    <input
                      type="text"
                      value={state.absenceReason}
                      disabled={saving || isFormLocked}
                      maxLength={255}
                      aria-invalid={Boolean(reasonErr)}
                      onChange={(e) =>
                        setAttendanceMap((prev) => ({
                          ...prev,
                          [member.id]: {
                            attendanceStatus: 'ABSENT',
                            absenceReason: e.target.value,
                          },
                        }))
                      }
                      onBlur={() => markTouched(`absenceReason.${member.id}`)}
                      placeholder="Lý do vắng mặt (bắt buộc)"
                      className="w-full rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-900 disabled:bg-slate-100 disabled:text-slate-500 aria-[invalid=true]:border-red-500"
                    />
                    {reasonErr && <p className="text-xs font-medium text-red-600">{reasonErr}</p>}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>

      <HomeEnvironmentFields
        saving={saving}
        disabled={isFormLocked}
        housingNotes={housingNotes}
        waterSource={waterSource}
        pets={pets}
        notes={notes}
        fallRisk={fallRisk}
        smokingInHouse={smokingInHouse}
        onChangeHousingNotes={setHousingNotes}
        onChangeWaterSource={setWaterSource}
        onChangePets={setPets}
        onChangeNotes={setNotes}
        onChangeFallRisk={setFallRisk}
        onChangeSmokingInHouse={setSmokingInHouse}
        onCopyPrevious={() => void handleCopyPrevious()}
      />

      <div className="flex justify-end">
        <Button
          type="button"
          disabled={saving || isFormLocked}
          onClick={() => void handleStartVisit()}
        >
          Bắt đầu khám
        </Button>
      </div>
    </div>
  );
}
