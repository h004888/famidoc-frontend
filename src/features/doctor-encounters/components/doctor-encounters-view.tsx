'use client';

import { useSearchParams } from 'next/navigation';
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

  if (!encounterId) {
    return <TodayBooksView />;
  }

  if (resolvedStep === 'start') {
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
