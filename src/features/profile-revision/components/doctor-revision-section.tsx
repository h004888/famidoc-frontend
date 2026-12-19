'use client';

import React from 'react';
import { DoctorVerificationView } from '@/features/doctor-verification/components/doctor-verification-view';
import { OwnRevisionSection } from './own-revision-section';

export function DoctorRevisionSection() {
  return (
    <OwnRevisionSection
      owner="doctors"
      description="Chuyên khoa, học hàm/học vị và chứng chỉ cần CSYT rồi Admin duyệt. Hồ sơ hiện tại vẫn hiệu lực trong lúc chờ."
      renderForm={(onSubmitted) => (
        <DoctorVerificationView
          mode="revision"
          hideDegreeDescription
          onSubmitted={onSubmitted}
        />
      )}
    />
  );
}
