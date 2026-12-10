'use client';

import { DoctorVisitWorkspace } from './doctor-visit-workspace';
import { TodayBooksView } from './today-books-view';

export function DoctorEncountersView({
  encounterId,
  patientId,
}: {
  encounterId?: string;
  patientId?: string;
  step?: string;
} = {}) {
  if (!encounterId) {
    return <TodayBooksView />;
  }

  return (
    <DoctorVisitWorkspace
      key={encounterId}
      encounterId={encounterId}
      initialPatientId={patientId}
    />
  );
}
