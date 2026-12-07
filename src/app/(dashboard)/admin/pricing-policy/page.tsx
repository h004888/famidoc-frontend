import React, { Suspense } from 'react';
import { AdminPricingPolicyView } from '@/features/admin-pricing-policy';

export const metadata = {
  title: 'Giá theo hạng CSYT và bác sĩ | FamiDoc Admin',
  description: 'Phụ thu mỗi lượt khám theo hạng cơ sở y tế và trình độ bác sĩ',
};

export default function AdminPricingPolicyPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-[400px] flex items-center justify-center">
          <div className="w-8 h-8 border-3 border-primary/20 border-t-primary rounded-full animate-spin" />
        </div>
      }
    >
      <AdminPricingPolicyView />
    </Suspense>
  );
}
