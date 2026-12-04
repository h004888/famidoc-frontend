'use client';

import { useEffect, useState } from 'react';
import { AlertTriangle, HeartPulse } from 'lucide-react';
import { telehealthApi, type FamilyClinicalSnapshotMember } from '@/lib/api/telehealth.api';

/** Tóm tắt sức khỏe hộ gia đình hiển thị cạnh màn hình Video cho bác sĩ. */
export function FamilyClinicalSnapshotPanel({ encounterId }: { encounterId: string }) {
  const [members, setMembers] = useState<FamilyClinicalSnapshotMember[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    telehealthApi
      .getClinicalSnapshot(encounterId)
      .then((res) => {
        if (!cancelled) setMembers(res?.members ?? []);
      })
      .catch((err) => {
        if (!cancelled) setError(err instanceof Error ? err.message : 'Không tải được hồ sơ.');
      });
    return () => {
      cancelled = true;
    };
  }, [encounterId]);

  if (error) {
    return <p className="text-xs text-rose-600">{error}</p>;
  }
  if (!members) {
    return <p className="text-xs text-muted-foreground">Đang tải hồ sơ sức khỏe...</p>;
  }
  if (members.length === 0) {
    return <p className="text-xs text-muted-foreground">Chưa có thành viên nào trong hợp đồng.</p>;
  }

  return (
    <div className="space-y-3 overflow-y-auto pr-1">
      {members.map((m) => (
        <section key={m.patientId} className="space-y-1.5 rounded-xl border border-slate-200 bg-white p-3">
          <div className="flex items-baseline justify-between gap-2">
            <p className="text-sm font-semibold text-slate-900">{m.fullName}</p>
            {m.isParticipant && (
              <span className="rounded-full bg-primary/10 px-2 py-0.5 text-[10px] font-medium text-primary">
                Tham gia ca này
              </span>
            )}
          </div>
          <p className="text-[11px] text-slate-500">
            {[
              m.relationshipToHead,
              m.dateOfBirth ? `Sinh ${new Date(m.dateOfBirth).getUTCFullYear()}` : null,
              m.bloodType ? `Nhóm máu ${m.bloodType}` : null,
              m.weightKg ? `${m.weightKg} kg` : null,
            ]
              .filter(Boolean)
              .join(' · ')}
          </p>

          {m.allergies.length > 0 && (
            <p className="flex items-start gap-1 text-xs text-rose-700">
              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              Dị ứng: {m.allergies.map((a) => `${a.allergenName} (${a.severity})`).join(', ')}
            </p>
          )}
          {m.chronicConditions.length > 0 && (
            <p className="text-xs text-slate-700">
              Bệnh nền: {m.chronicConditions.map((c) => c.conditionName).join(', ')}
            </p>
          )}
          {m.latestVitals && (
            <p className="flex items-start gap-1 text-xs text-slate-700">
              <HeartPulse className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary" />
              {[
                m.latestVitals.systolicBp
                  ? `HA ${m.latestVitals.systolicBp}/${m.latestVitals.diastolicBp ?? '--'}`
                  : null,
                m.latestVitals.heartRate ? `Mạch ${m.latestVitals.heartRate}` : null,
                m.latestVitals.spo2 ? `SpO2 ${m.latestVitals.spo2}%` : null,
                m.latestVitals.temperature ? `${m.latestVitals.temperature}°C` : null,
              ]
                .filter(Boolean)
                .join(' · ') || 'Chưa có chỉ số'}
            </p>
          )}
          {m.allergies.length === 0 && m.chronicConditions.length === 0 && !m.latestVitals && (
            <p className="text-xs text-slate-500">Chưa ghi nhận dị ứng, bệnh nền hay sinh hiệu.</p>
          )}
        </section>
      ))}
    </div>
  );
}
