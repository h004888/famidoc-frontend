import { Suspense } from 'react';
import { DoctorMessagesView } from '@/features/care-chat/components/doctor-messages-view';

export const instant = false;

export const metadata = {
  title: 'Tin nhắn gia đình | FamiDoc',
};

export default function DoctorMessagesPage() {
  return (
    <Suspense fallback={null}>
      <DoctorMessagesView />
    </Suspense>
  );
}
