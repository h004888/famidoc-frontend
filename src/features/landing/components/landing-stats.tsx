'use client';

import React from 'react';
import { Award, Headset, RefreshCw, ShieldCheck, Users } from 'lucide-react';
import type { LandingPortalMetrics } from '../types';

export interface LandingStatsProps {
  metrics?: LandingPortalMetrics | null;
}

export function LandingStats({ metrics }: LandingStatsProps = {}) {
  const hasRealFamilies = typeof metrics?.totalFamiliesServed === 'number';
  const hasRealDoctors = typeof metrics?.totalDoctors === 'number';
  const targetFamilies = metrics?.totalFamiliesServed ?? 0;
  const targetDoctors = metrics?.totalDoctors ?? 0;
  const showFamilies = hasRealFamilies && targetFamilies >= 10;

  const formatFamilies = () => `${targetFamilies.toLocaleString('vi-VN')}+`;

  const formatDoctors = () => {
    if (!hasRealDoctors || targetDoctors <= 0) return 'Đang cập nhật';
    return `${targetDoctors.toLocaleString('vi-VN')}+`;
  };

  const formatMinutes = () => '<25 phút';

  const formatEscrow = () => '100%';

  const formatContinuity = () => '100%';

  return (
    <section
      className="relative z-20 -mt-12 sm:-mt-16 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pb-12"
    >
      <div className="bg-background rounded-xl shadow-xs border border-border p-6 sm:p-8">
        <div
          className={`grid grid-cols-2 ${
            showFamilies ? 'md:grid-cols-3 lg:grid-cols-5' : 'lg:grid-cols-4'
          } gap-4 sm:gap-6`}
        >
          {showFamilies && (
            <div className="p-3 sm:p-4 rounded-md hover:bg-surface-subtle transition-colors duration-200 group cursor-default">
              <div className="flex items-center gap-2.5 text-muted-foreground mb-2">
                <Users className="size-5 text-primary group-hover:scale-110 transition-transform shrink-0" strokeWidth={2} aria-hidden="true" />
                <span className="text-xs font-medium text-muted-foreground">Hộ gia đình tin dùng</span>
              </div>
              <div className="text-2xl lg:text-3xl font-bold text-foreground tracking-tight tabular-nums">
                {formatFamilies()}
              </div>
            </div>
          )}

          <div className="p-3 sm:p-4 rounded-md hover:bg-surface-subtle transition-colors duration-200 group cursor-default">
            <div className="flex items-center gap-2.5 text-muted-foreground mb-2">
              <Award className="size-5 text-primary group-hover:scale-110 transition-transform shrink-0" strokeWidth={2} aria-hidden="true" />
              <span className="text-xs font-medium text-muted-foreground">Bác sĩ có chứng chỉ hành nghề</span>
            </div>
            <div className="text-2xl lg:text-3xl font-bold text-foreground tracking-tight tabular-nums">
              {formatDoctors()}
            </div>
          </div>

          <div className="p-3 sm:p-4 rounded-md hover:bg-surface-subtle transition-colors duration-200 group cursor-default">
            <div className="flex items-center gap-2.5 text-muted-foreground mb-2">
              <Headset className="size-5 text-primary group-hover:scale-110 transition-transform shrink-0" strokeWidth={2} aria-hidden="true" />
              <span className="text-xs font-medium text-muted-foreground">Phản ứng khẩn cấp</span>
            </div>
            <div className="text-2xl lg:text-3xl font-bold text-foreground tracking-tight tabular-nums">
              {formatMinutes()}
            </div>
          </div>

          <div className="p-3 sm:p-4 rounded-md hover:bg-surface-subtle transition-colors duration-200 group cursor-default">
            <div className="flex items-center gap-2.5 text-muted-foreground mb-2">
              <ShieldCheck className="size-5 text-success group-hover:scale-110 transition-transform shrink-0" strokeWidth={2} aria-hidden="true" />
              <span className="text-xs font-medium text-muted-foreground">Thanh toán giữ hộ an toàn</span>
            </div>
            <div className="text-2xl lg:text-3xl font-bold text-foreground tracking-tight tabular-nums">
              {formatEscrow()}
            </div>
          </div>

          <div className={`${showFamilies ? 'col-span-2 md:col-span-1' : ''} p-3 sm:p-4 rounded-md hover:bg-surface-subtle transition-colors duration-200 group cursor-default`}>
            <div className="flex items-center gap-2.5 text-muted-foreground mb-2">
              <RefreshCw className="size-5 text-success group-hover:scale-110 transition-transform shrink-0" strokeWidth={2} aria-hidden="true" />
              <span className="text-xs font-medium text-muted-foreground">Cam kết bác sĩ thay thế</span>
            </div>
            <div className="text-2xl lg:text-3xl font-bold text-foreground tracking-tight tabular-nums">
              {formatContinuity()}
            </div>
          </div>
        </div>

        <div className="mt-4 pt-3 border-t border-border text-center">
          <p className="text-xs text-muted-foreground text-pretty">
            * Số liệu mạng lưới bác sĩ &amp; hộ gia đình cập nhật theo thời gian thực; các chỉ số còn lại là cam kết vận hành của FamiDoc Network.
          </p>
        </div>
      </div>
    </section>
  );
}
