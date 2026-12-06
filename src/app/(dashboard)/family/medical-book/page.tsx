import { Suspense } from 'react';
import type { Metadata } from 'next';
import { MedicalBookView } from '@/features/prescriptions/components/medical-book-view';

export const metadata: Metadata = { title: 'Sổ khám gia đình | FamiDoc' };

type PageProps = {
  searchParams: Promise<{
    patientId?: string | string[];
    encounterId?: string | string[];
  }>;
};

async function MedicalBookContent({ searchParams }: PageProps) {
  const { patientId, encounterId } = await searchParams;
  const initialPatientId =
    typeof patientId === 'string' ? patientId : undefined;
  const initialVisitId =
    typeof encounterId === 'string' ? encounterId : undefined;
  return (
    <MedicalBookView
      key={`${initialPatientId ?? ''}:${initialVisitId ?? ''}`}
      initialPatientId={initialPatientId}
      initialVisitId={initialVisitId}
    />
  );
}

export default function FamilyMedicalBookPage(props: PageProps) {
  return (
    <Suspense
      fallback={
        <p role="status" className="p-6 text-sm">
          Đang tải sổ khám…
        </p>
      }
    >
      <MedicalBookContent {...props} />
    </Suspense>
  );
}
