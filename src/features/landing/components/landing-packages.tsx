'use client';

import React, { useRef, useState } from 'react';
import Link from 'next/link';
import { ArrowRight, BadgeCheck, Check, MoveHorizontal } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { useAuth } from '@/features/auth/context/auth-context';
import { isFamilyPortalRole } from '@/lib/portal-routing';
import type { LandingPackageItem } from '../types';

export interface LandingPackagesProps {
  packages?: LandingPackageItem[];
}

function formatVnd(amount: number): string {
  return `${new Intl.NumberFormat('vi-VN').format(amount)}đ`;
}

export function LandingPackages({ packages = [] }: LandingPackagesProps = {}) {
  const { isAuthenticated, isLoading, role } = useAuth();
  const isCustomerAuthenticated = isAuthenticated && isFamilyPortalRole(role);
  const displayPackages = packages.slice(0, 4);
  const carouselRef = useRef<HTMLDivElement>(null);
  const [activePackageIdx, setActivePackageIdx] = useState(0);

  const handleCarouselScroll = () => {
    const el = carouselRef.current;
    if (!el || el.clientWidth === 0) return;
    const cardWidth = el.scrollWidth / Math.max(displayPackages.length, 1);
    const idx = Math.round(el.scrollLeft / Math.max(cardWidth, 1));
    setActivePackageIdx(Math.min(Math.max(idx, 0), Math.max(displayPackages.length - 1, 0)));
  };

  const scrollToPackage = (idx: number) => {
    const el = carouselRef.current;
    if (!el) return;
    const cardWidth = el.scrollWidth / Math.max(displayPackages.length, 1);
    el.scrollTo({ left: idx * cardWidth, behavior: 'smooth' });
    setActivePackageIdx(idx);
  };

  return (
    <section className="py-20 bg-background border-b border-border">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-12">
        {/* Section Header */}
        <div className="text-center max-w-3xl mx-auto space-y-4">
          <h2 className="text-2xl sm:text-3xl font-bold text-foreground tracking-tight text-balance">
            Gói Chăm Sóc Sức Khỏe Gia Đình &amp; Bảng Giá
          </h2>

          <p className="text-base text-muted-foreground text-pretty">
            Giá niêm yết đã bao gồm khám định kỳ tại nhà, tư vấn video và nhắn tin; chỉ cộng thêm phí khi bạn thêm thành viên hoặc chọn bác sĩ và cơ sở y tế hạng cao hơn.
          </p>
        </div>

        {displayPackages.length === 0 ? (
          <div className="bg-surface-subtle rounded-xl border border-border p-8 text-center space-y-3">
            <p className="text-sm text-muted-foreground">
              Danh mục gói chăm sóc đang được cập nhật. Vui lòng xem bảng giá đầy đủ tại trang gói dịch vụ.
            </p>
            <Button asChild className="bg-primary hover:bg-primary-hover text-on-primary">
              <Link href="/packages">Xem tất cả gói dịch vụ</Link>
            </Button>
          </div>
        ) : (
          <>
            {/* Pricing Cards */}
            <div
              ref={carouselRef}
              onScroll={handleCarouselScroll}
              className="flex md:grid overflow-x-auto md:overflow-visible pb-4 md:pb-0 snap-x snap-mandatory md:snap-none -mx-4 px-4 sm:mx-0 sm:px-0 grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-6"
            >
              {displayPackages.map((pkg) => {
                const isPopular =
                  pkg.packageCode.toUpperCase().includes('FAMILY') ||
                  pkg.packageName.toLowerCase().includes('đồng hành');
                const includedCount = pkg.includedMembers ?? pkg.maxMembers;
                const features = [
                  {
                    text: `Quy mô: ${includedCount} người (tối đa ${pkg.maxMembers} người)`,
                    strong: true,
                  },
                  {
                    text: `${pkg.periodicVisitsQuota} lần bác sĩ khám tận nhà / kỳ`,
                  },
                  {
                    text: `${pkg.telehealthQuota} lượt video tư vấn cùng bác sĩ`,
                  },
                  {
                    text: 'Nhắn tin miễn phí với bác sĩ trong kỳ',
                  },
                  {
                    text: 'Hồ sơ bệnh án điện tử (EHR) & theo dõi chỉ số',
                  },
                ];

                if (pkg.additionalMemberMonthlyPrice && pkg.additionalMemberMonthlyPrice > 0) {
                  features.push({
                    text: `Phụ phí thêm người: ${formatVnd(pkg.additionalMemberMonthlyPrice)}/người/tháng`,
                  });
                }

                return (
                  <Card
                    key={pkg.id}
                    className={`w-[85vw] sm:w-[320px] md:w-auto shrink-0 md:shrink snap-center rounded-xl p-6 flex flex-col justify-between relative bg-background hover:-translate-y-2 hover:shadow-xl transition-all duration-300 ease-out group cursor-default gap-0 ${
                      isPopular
                        ? 'border-2 border-primary shadow-md ring-4 ring-primary/10'
                        : 'border border-border hover:border-primary/40'
                    }`}
                  >
                    {isPopular && (
                      <Badge className="absolute -top-3.5 left-1/2 -translate-x-1/2 bg-primary text-on-primary text-xs font-bold px-3.5 py-1 rounded-full uppercase tracking-wider shadow-sm gap-1 border-none">
                        <BadgeCheck className="size-3.5 shrink-0" strokeWidth={2} aria-hidden="true" />
                        <span>Phổ biến nhất</span>
                      </Badge>
                    )}

                    <div className="space-y-4">
                      <div className="space-y-1">
                        <div className="text-xs font-semibold text-primary">
                          Kỳ hạn {pkg.durationMonths} Tháng
                        </div>
                        <h3 className="text-lg font-bold text-foreground group-hover:text-primary transition-colors">
                          {pkg.packageName}
                        </h3>
                        <div className="text-xs text-muted-foreground line-clamp-2">{pkg.description}</div>
                      </div>

                      <div className="pt-2 border-t border-border">
                        <div className="flex items-baseline gap-1">
                          <span className="text-2xl font-bold text-foreground tabular-nums tracking-tight animate-fade-in">
                            {formatVnd(pkg.basePrice)}
                          </span>
                          <span className="text-xs text-muted-foreground font-medium">/kỳ</span>
                        </div>
                        <div className="text-xs text-muted-foreground mt-0.5">
                          Trọn gói {pkg.durationMonths} tháng • {pkg.periodicVisitsQuota} lần khám tại nhà
                        </div>
                      </div>

                      <ul className="space-y-2.5 pt-3 border-t border-border text-xs leading-relaxed text-foreground-secondary">
                        {features.map((f, fIdx) => (
                          <li key={fIdx} className="flex items-start gap-2">
                            <Check className="size-4 text-success shrink-0 mt-0.5" strokeWidth={2} aria-hidden="true" />
                            <span className={f.strong ? 'font-semibold text-foreground' : 'text-muted-foreground'}>
                              {f.text}
                            </span>
                          </li>
                        ))}
                      </ul>
                    </div>

                    <div className="pt-6 mt-6 border-t border-border">
                      {isLoading ? (
                        <div
                          aria-hidden="true"
                          className="w-full h-10 rounded-md bg-muted animate-pulse"
                        />
                      ) : (
                        <Button
                          asChild
                          variant={isPopular ? 'default' : 'outline'}
                          className={`w-full py-2.5 h-auto rounded-md font-medium text-xs sm:text-sm gap-1.5 shadow-xs ${
                            isPopular
                              ? 'bg-primary hover:bg-primary-hover text-on-primary hover:shadow-md'
                              : 'bg-surface-subtle hover:bg-muted text-foreground-secondary border-border-strong'
                          }`}
                        >
                          <Link
                            href={
                              isCustomerAuthenticated
                                ? `/doctors?packageId=${pkg.id}`
                                : `/register?packageId=${pkg.id}`
                            }
                          >
                            <span>{isCustomerAuthenticated ? 'Chọn gói này' : 'Đăng ký ngay'}</span>
                            <ArrowRight className="size-4 transition-transform group-hover:translate-x-1" strokeWidth={2} aria-hidden="true" />
                          </Link>
                        </Button>
                      )}
                    </div>
                  </Card>
                );
              })}
            </div>

            {displayPackages.length > 1 && (
              <div
                className="md:hidden flex items-center justify-center gap-2 -mt-6"
                aria-label="Chọn gói chăm sóc"
              >
                {displayPackages.map((pkg, idx) => (
                  <button
                    key={pkg.id}
                    type="button"
                    onClick={() => scrollToPackage(idx)}
                    aria-label={`Xem ${pkg.packageName}`}
                    aria-pressed={activePackageIdx === idx}
                    className="w-11 h-11 flex items-center justify-center cursor-pointer"
                  >
                    <span
                      className={`h-2 rounded-full transition-all ${
                        activePackageIdx === idx
                          ? 'w-5 bg-primary'
                          : 'w-2 bg-border-strong'
                      }`}
                    />
                  </button>
                ))}
              </div>
            )}
            <p className="md:hidden text-center text-xs text-muted-foreground flex items-center justify-center gap-1.5 -mt-3">
              <MoveHorizontal className="size-4 text-primary shrink-0" strokeWidth={2} aria-hidden="true" />
              <span>Vuốt ngang để so sánh {displayPackages.length} gói dịch vụ</span>
            </p>
          </>
        )}

        {/* Additional Transparent Terms & Policy */}
        <div className="bg-surface-subtle border border-border rounded-xl p-5 text-xs text-muted-foreground space-y-3">
          <div className="font-semibold text-foreground-secondary flex items-center gap-1.5 text-sm">
            <BadgeCheck className="size-5 text-primary shrink-0" strokeWidth={2} aria-hidden="true" />
            <span>Quy chuẩn &amp; Quyền lợi chung đã bao gồm trong bảng giá</span>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 text-xs">
            <div className="space-y-1">
              <div className="font-semibold text-foreground-secondary">Lịch Khám Linh Hoạt</div>
              <p className="text-muted-foreground leading-relaxed text-pretty">
                Gia đình và bác sĩ chủ động thống nhất thời điểm khám trong kỳ, không khóa cứng 1 lần/tháng.
              </p>
            </div>
            <div className="space-y-1">
              <div className="font-semibold text-foreground-secondary">Phụ Thu Theo Hạng Cơ Sở Y Tế &amp; Bằng Cấp Bác Sĩ</div>
              <p className="text-muted-foreground leading-relaxed text-pretty">
                Mức phụ thu tính theo bảng giá hiện hành của hạng cơ sở y tế và trình độ bác sĩ, nhân với
                số lượt khám tại nhà và lượt tư vấn video trong gói. Số tiền chính xác hiển thị khi bạn
                chọn bác sĩ và tính giá.
              </p>
            </div>
            <div className="space-y-1">
              <div className="font-semibold text-foreground-secondary">Thêm Thành Viên</div>
              <p className="text-muted-foreground leading-relaxed text-pretty">
                Phụ phí thêm người theo giá niêm yết của từng gói (xem trên thẻ gói). Sử dụng chung số
                lượt khám &amp; video của gói.
              </p>
            </div>
            <div className="space-y-1">
              <div className="font-semibold text-foreground-secondary">Minh Bạch Chi Phí</div>
              <p className="text-muted-foreground leading-relaxed text-pretty">
                Nhắn tin miễn phí trong kỳ. Không bao gồm chi phí thuốc và xét nghiệm chuyên sâu.
              </p>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
