'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { ArrowRight, Star } from 'lucide-react';
import type { LandingDoctorItem } from '../types';

export interface LandingDoctorsProps {
  doctors?: LandingDoctorItem[];
  totalDoctors?: number;
}

function getDoctorInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'BS';
  if (parts.length === 1) return parts[0]!.slice(0, 2).toUpperCase();
  return `${parts[parts.length - 2]![0] ?? ''}${parts[parts.length - 1]![0] ?? ''}`.toUpperCase();
}

export function LandingDoctors({ doctors = [], totalDoctors }: LandingDoctorsProps = {}) {
  const [brokenAvatarIds, setBrokenAvatarIds] = useState<Record<string, boolean>>({});
  const featuredDoctors = doctors.slice(0, 3);
  const totalCount = totalDoctors && totalDoctors > 0 ? totalDoctors : featuredDoctors.length;

  return (
    <section className="py-20 bg-canvas border-b border-border">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-10">
        {/* Section Header */}
        <div className="flex flex-col md:flex-row justify-between items-start md:items-end gap-4">
          <div className="space-y-1">
            <h2 className="text-2xl sm:text-3xl font-bold text-foreground tracking-tight text-balance">
              Bác Sĩ Tiêu Biểu &amp; Chuyên Gia Đầu Ngành
            </h2>
            <p className="text-sm text-muted-foreground text-pretty">
              Đội ngũ bác sĩ giàu y đức, chứng chỉ hành nghề chính quy và tận tâm đồng hành dài lâu cùng gia đình.
            </p>
          </div>

          <Link
            href="/doctors"
            className="min-h-[44px] text-xs sm:text-sm font-semibold text-primary hover:text-primary-hover inline-flex items-center gap-1.5 py-2 group focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 rounded-md"
          >
            <span>
              {totalCount > 0
                ? `Xem toàn bộ ${totalCount.toLocaleString('vi-VN')} bác sĩ`
                : 'Xem toàn bộ bác sĩ'}
            </span>
            <ArrowRight className="size-4 transition-transform group-hover:translate-x-1" strokeWidth={2} aria-hidden="true" />
          </Link>
        </div>

        {featuredDoctors.length === 0 ? (
          <div className="bg-background rounded-xl border border-border p-8 text-center space-y-3">
            <p className="text-sm text-muted-foreground">
              Danh sách bác sĩ tiêu biểu đang được cập nhật từ hệ thống.
            </p>
            <Link
              href="/doctors"
              className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-md bg-primary hover:bg-primary-hover text-on-primary text-xs font-semibold transition-colors"
            >
              <span>Khám phá danh bạ bác sĩ</span>
              <ArrowRight className="size-4" strokeWidth={2} aria-hidden="true" />
            </Link>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {featuredDoctors.map((doc) => {
              const showImage = Boolean(doc.avatarUrl) && !brokenAvatarIds[doc.id];
              const ratingLabel =
                doc.ratingAvg && doc.ratingAvg > 0 && (doc.totalReviews ?? 0) > 0
                  ? `${doc.ratingAvg.toFixed(1)} (${doc.totalReviews} đánh giá)`
                  : 'Bác sĩ đã xác thực';
              const expLabel =
                doc.experienceYears && doc.experienceYears > 0
                  ? ` • ${doc.experienceYears} năm KN`
                  : '';

              return (
                <div
                  key={doc.id}
                  className="bg-background rounded-xl overflow-hidden border border-border hover:border-primary/40 hover:shadow-xl hover:-translate-y-1.5 transition-all duration-300 ease-out flex flex-col justify-between group cursor-default"
                >
                  <div className="relative aspect-[4/3] bg-muted overflow-hidden">
                    {showImage ? (
                      <img
                        src={doc.avatarUrl!}
                        alt={doc.doctorName}
                        onError={() =>
                          setBrokenAvatarIds((prev) => ({ ...prev, [doc.id]: true }))
                        }
                        className="w-full h-full object-cover object-top group-hover:scale-105 transition-transform duration-500 ease-out"
                      />
                    ) : (
                      <div
                        aria-label={doc.doctorName}
                        className="w-full h-full bg-primary-soft text-primary flex items-center justify-center text-3xl font-bold tracking-tight"
                      >
                        {getDoctorInitials(doc.doctorName)}
                      </div>
                    )}
                    <div className="absolute top-3 left-3">
                      <span className="px-2.5 py-1 rounded-sm bg-background/95 text-foreground-secondary text-xs font-medium border border-border shadow-xs flex items-center gap-1">
                        <span
                          className={`w-1.5 h-1.5 rounded-full ${
                            doc.isAvailable !== false
                              ? 'bg-success'
                              : 'bg-placeholder'
                          }`}
                        />
                        {doc.isAvailable !== false ? 'Sẵn sàng tiếp nhận' : 'Đang kín lịch'}
                      </span>
                    </div>
                  </div>

                  <div className="p-5 space-y-3 flex-1 flex flex-col justify-between">
                    <div className="space-y-1">
                      <div className="text-xs font-medium text-muted-foreground uppercase tracking-wide">
                        {doc.facility?.facilityName || doc.academicTitle || 'Bác sĩ Gia đình'}
                      </div>
                      <h3 className="text-base font-bold text-foreground group-hover:text-primary transition-colors">
                        {doc.doctorName}
                      </h3>
                      <div className="text-xs font-semibold text-primary">
                        {doc.specialty}
                      </div>
                      <p className="text-xs text-muted-foreground line-clamp-3 leading-relaxed pt-1 font-normal">
                        {doc.bio || ''}
                      </p>
                    </div>

                    <div className="space-y-3 pt-3 border-t border-border">
                      <div className="flex items-center text-xs text-muted-foreground">
                        <span className="flex items-center gap-1">
                          <Star className="size-3.5 text-warning-text fill-warning-text shrink-0" strokeWidth={2} aria-hidden="true" />
                          <span>
                            {ratingLabel}
                            {expLabel}
                          </span>
                        </span>
                      </div>

                      <div>
                        <Link
                          href={`/doctors/${doc.id}`}
                          className="w-full py-2.5 rounded-md bg-muted hover:bg-primary hover:text-on-primary text-foreground-secondary text-xs font-semibold transition-all duration-200 flex items-center justify-center gap-1.5 cursor-pointer shadow-xs focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
                        >
                          <span>Xem hồ sơ chi tiết</span>
                          <ArrowRight className="size-4" strokeWidth={2} aria-hidden="true" />
                        </Link>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}
