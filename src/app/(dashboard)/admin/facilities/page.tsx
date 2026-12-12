import React from 'react';
import type { Metadata } from 'next';
import { AdminFacilitiesView } from '@/features/admin-facilities';
import { RevisionReviewTabs } from '@/features/profile-revision/components/revision-review-tabs';

export const metadata: Metadata = {
  title: 'Quản trị & Thẩm định Cơ sở Y tế | Admin FamiDoc',
  description: 'Trung tâm xét duyệt và kích hoạt cơ sở y tế đối tác nền tảng FamiDoc (Duyệt Cấp 1 & Cấp 2)',
};

export default function AdminFacilitiesPage() {
  return (
    <RevisionReviewTabs listLabel="Cơ sở y tế" scope={{ reviewer: 'admin', subjectType: 'FACILITY' }}>
      <AdminFacilitiesView />
    </RevisionReviewTabs>
  );
}
