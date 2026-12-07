import { Suspense } from 'react';
import { FacilityEncountersView } from '@/features/facility-oversight';

export const instant = false;

export const metadata = {
  title: 'Lịch sử khám & Kê đơn | Cơ sở Y tế FamiDoc',
  description:
    'Cơ sở y tế theo dõi lịch sử khám, tiến độ hồ sơ, đơn thuốc, đánh giá và khiếu nại của bác sĩ thuộc cơ sở.',
};

export default function FacilityEncountersPage() {
  return (
    <Suspense
      fallback={
        <div role="status" className="p-8 text-center text-sm text-slate-500">
          Đang tải lịch sử khám…
        </div>
      }
    >
      <FacilityEncountersView />
    </Suspense>
  );
}
