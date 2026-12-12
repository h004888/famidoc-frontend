import { Suspense } from 'react';
import { FamilyMessagesView } from '@/features/care-chat/components/family-messages-view';

export const instant = false;

export const metadata = {
  title: 'Nhắn tin bác sĩ | FamiDoc',
};

export default function FamilyMessagesPage() {
  return (
    <Suspense fallback={null}>
      <FamilyMessagesView />
    </Suspense>
  );
}
