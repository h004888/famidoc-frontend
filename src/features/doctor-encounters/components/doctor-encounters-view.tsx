'use client';

import { useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { encountersApi } from '@/lib/api/encounters.api';
import { medicalBooksApi } from '@/lib/api/medical-books.api';
import { resolveVisitStep, type VisitStep } from '../lib/visit-flow';
import { DoctorVisitWorkspace } from './doctor-visit-workspace';
import { StartVisitStep } from './start-visit-step';
import { TodayBooksView } from './today-books-view';

export function DoctorEncountersView({
  encounterId,
  patientId,
  step,
}: {
  encounterId?: string;
  patientId?: string;
  step?: string;
} = {}) {
  const searchParams = useSearchParams();
  const resolvedStep = step ?? searchParams?.get('step') ?? undefined;
  const [autoStep, setAutoStep] = useState<VisitStep | null>(null);

  useEffect(() => {
    if (!encounterId || resolvedStep) {
      setAutoStep(null);
      return;
    }
    let active = true;
    (async () => {
      try {
        const detail = await encountersApi.getEncounterDetail(encounterId);
        if (!active) return;
        const encounterType = String(detail.encounterType || '').toUpperCase();
        if (encounterType === 'TELEHEALTH' || encounterType === 'TELEMEDICINE') {
          setAutoStep('exam');
          return;
        }
        const isWaitingFamilyArrival =
          encounterType === 'HOME_VISIT' &&
          !detail.familyConfirmedArrivalAt;
        if (isWaitingFamilyArrival) {
          setAutoStep('exam');
          return;
        }
        const homeEnv = await medicalBooksApi
          .homeEnvironment(encounterId)
          .catch(() => null);
        if (!active) return;
        const participants = detail.participants ?? [];
        const presentCount = participants.filter((p) => p.attendanceStatus !== 'ABSENT').length;
        const finalizedCount = (detail.clinicalEmrs ?? []).filter((e) => e.isFinalized).length;
        const nextStep = resolveVisitStep({
          encounterStatus: String(detail.encounterStatus ?? ''),
          hasHomeEnvironment: Boolean(homeEnv),
          finalizedCount,
          presentCount,
          hasPrescriptionPending: false,
          doctorCompletedAt: detail.doctorCompletedAt ?? null,
        });
        setAutoStep(nextStep);
      } catch {
        if (active) setAutoStep('exam');
      }
    })();
    return () => {
      active = false;
    };
  }, [encounterId, resolvedStep]);

  if (!encounterId) {
    return <TodayBooksView />;
  }

  if (resolvedStep === 'start') {
    return <StartVisitStep key={encounterId} encounterId={encounterId} />;
  }

  if (!resolvedStep && autoStep === null) {
    return (
      <div className="mx-auto max-w-4xl p-6 text-sm text-slate-600">
        Đang tải buổi khám...
      </div>
    );
  }

  if (!resolvedStep && autoStep === 'start') {
    return <StartVisitStep key={encounterId} encounterId={encounterId} />;
  }

  return (
    <DoctorVisitWorkspace
      key={encounterId}
      encounterId={encounterId}
      initialPatientId={patientId}
    />
  );
}
