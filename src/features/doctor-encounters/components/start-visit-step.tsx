'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/button';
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

export function StartVisitStep({ encounterId }: { encounterId: string }) {
  const router = useRouter();
  const [encounter, setEncounter] = useState<EncounterItem | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const [visitAddress, setVisitAddress] = useState('');
  const [arrivalTime, setArrivalTime] = useState('');
  const [primaryInformantName, setPrimaryInformantName] = useState('');
  const [housingNotes, setHousingNotes] = useState('');
  const [waterSource, setWaterSource] = useState('');
  const [pets, setPets] = useState('');
  const [fallRisk, setFallRisk] = useState(false);
  const [smokingInHouse, setSmokingInHouse] = useState(false);
  const [notes, setNotes] = useState('');
  const [attendanceMap, setAttendanceMap] = useState<Record<string, AttendanceState>>({});

  const applyEnvironment = (
    rawEnv: HomeEnvironment | HomeEnvironmentEnvelope | null | undefined,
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
    if (env.primaryInformantName != null) setPrimaryInformantName(env.primaryInformantName);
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
        setArrivalTime(formatEncounterTime(detail.scheduledTime) || '');
        setPrimaryInformantName(detail.contract?.familyRepresentativeName || '');

        if (homeEnv) {
          applyEnvironment(homeEnv);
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

  const members = useMemo(() => resolveMembers(encounter), [encounter]);

  const buildPayload = (copyFromPreviousVisit?: boolean): SaveHomeEnvironmentBody => ({
    visitAddress: visitAddress.trim() || undefined,
    primaryInformantName: primaryInformantName.trim() || undefined,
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
          ...(status === 'ABSENT'
            ? { absenceReason: state.absenceReason.trim() }
            : {}),
        };
      }),
    ...(copyFromPreviousVisit ? { copyFromPreviousVisit: true } : {}),
  });

  const handleCopyPrevious = async () => {
    setSaving(true);
    setError('');
    try {
      const saved = await medicalBooksApi.saveHomeEnvironment(encounterId, buildPayload(true));
      applyEnvironment(saved);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể lấy dữ liệu từ lần khám trước.');
    } finally {
      setSaving(false);
    }
  };

  const handleStartVisit = async () => {
    setError('');
    for (const member of members) {
      const state = attendanceMap[member.id];
      if (state?.attendanceStatus === 'ABSENT' && !state.absenceReason.trim()) {
        setError('Vui lòng ghi lý do vắng mặt.');
        return;
      }
    }

    setSaving(true);
    try {
      await medicalBooksApi.saveHomeEnvironment(encounterId, buildPayload(false));
      router.push(`/doctor/encounters?encounterId=${encodeURIComponent(encounterId)}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể lưu thông tin bắt đầu buổi khám.');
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

  return (
    <div className="mx-auto max-w-4xl space-y-6 bg-white p-6 text-slate-900">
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
            <span className="font-medium text-slate-900">Địa điểm khám</span>
            <input
              type="text"
              value={visitAddress}
              onChange={(e) => setVisitAddress(e.target.value)}
              className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
            />
          </label>
          <label className="block space-y-1 text-sm">
            <span className="font-medium text-slate-900">Giờ đến</span>
            <input
              type="text"
              value={arrivalTime}
              onChange={(e) => setArrivalTime(e.target.value)}
              placeholder="08:30"
              className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
            />
          </label>
        </div>
        <label className="block space-y-1 text-sm">
          <span className="font-medium text-slate-900">Người cung cấp thông tin chính</span>
          <input
            type="text"
            value={primaryInformantName}
            onChange={(e) => setPrimaryInformantName(e.target.value)}
            className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
          />
        </label>
      </section>

      <section className="space-y-3 rounded-lg border border-slate-200 bg-white p-4">
        <h2 className="text-sm font-semibold text-slate-900">Thành viên gia đình</h2>
        <div className="divide-y divide-slate-200">
          {members.map((member) => {
            const state = attendanceMap[member.id] ?? {
              attendanceStatus: 'PRESENT',
              absenceReason: '',
            };
            const isExamined = state.attendanceStatus === 'EXAMINED';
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
                  <input
                    type="text"
                    value={state.absenceReason}
                    onChange={(e) =>
                      setAttendanceMap((prev) => ({
                        ...prev,
                        [member.id]: {
                          attendanceStatus: 'ABSENT',
                          absenceReason: e.target.value,
                        },
                      }))
                    }
                    placeholder="Lý do vắng mặt (bắt buộc)"
                    className="w-full rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-900"
                  />
                )}
              </div>
            );
          })}
        </div>
      </section>

      <section className="space-y-4 rounded-lg border border-slate-200 bg-white p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-slate-900">Môi trường sống tại nhà</h2>
          <Button
            type="button"
            variant="outline"
            disabled={saving}
            onClick={() => void handleCopyPrevious()}
          >
            Lấy lại từ lần khám trước
          </Button>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <label className="block space-y-1 text-sm">
            <span className="font-medium text-slate-900">Điều kiện nhà ở</span>
            <input
              type="text"
              value={housingNotes}
              onChange={(e) => setHousingNotes(e.target.value)}
              className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
            />
          </label>
          <label className="block space-y-1 text-sm">
            <span className="font-medium text-slate-900">Nguồn nước</span>
            <input
              type="text"
              value={waterSource}
              onChange={(e) => setWaterSource(e.target.value)}
              className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
            />
          </label>
          <label className="block space-y-1 text-sm">
            <span className="font-medium text-slate-900">Vật nuôi</span>
            <input
              type="text"
              value={pets}
              onChange={(e) => setPets(e.target.value)}
              className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
            />
          </label>
          <label className="block space-y-1 text-sm">
            <span className="font-medium text-slate-900">Ghi chú thêm</span>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
            />
          </label>
        </div>

        <div className="flex flex-wrap gap-6 text-sm text-slate-900">
          <label className="inline-flex items-center gap-2">
            <input
              type="checkbox"
              checked={fallRisk}
              onChange={(e) => setFallRisk(e.target.checked)}
            />
            <span>Nguy cơ té ngã</span>
          </label>
          <label className="inline-flex items-center gap-2">
            <input
              type="checkbox"
              checked={smokingInHouse}
              onChange={(e) => setSmokingInHouse(e.target.checked)}
            />
            <span>Có người hút thuốc trong nhà</span>
          </label>
        </div>
      </section>

      <div className="flex justify-end">
        <Button type="button" disabled={saving} onClick={() => void handleStartVisit()}>
          Bắt đầu khám
        </Button>
      </div>
    </div>
  );
}
