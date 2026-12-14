'use client';

import React from 'react';
import Link from 'next/link';
import { BadgeCheck, Check, Package, UserPlus } from 'lucide-react';
import { Button } from '@/components/ui/button';

export function LandingHero() {
  return (
    <section className="relative bg-gradient-to-b from-primary-soft via-surface-subtle to-background pt-14 pb-24 sm:pt-18 sm:pb-28 lg:pt-20 lg:pb-32 text-foreground overflow-hidden">
      <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-14 items-center">
          {/* Left: Headline, Value Proposition & Primary CTAs */}
          <div className="lg:col-span-6 space-y-6">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-background border border-primary/20 text-primary text-xs font-semibold uppercase tracking-wide">
              <BadgeCheck className="size-4 text-success shrink-0" strokeWidth={2} aria-hidden="true" />
              <span>CƠ SỞ Y TẾ ĐƯỢC BỘ Y TẾ CẤP PHÉP • BÁC SĨ GIA ĐÌNH</span>
            </div>

            <h1 className="text-3xl sm:text-4xl lg:text-5xl font-bold text-foreground tracking-tight leading-tight text-balance">
              Chăm Sóc Y Học Gia Đình Tận Tâm, <br className="hidden sm:block" />
              Chuẩn Y Khoa Toàn Diện
            </h1>

            <p className="text-base sm:text-lg text-muted-foreground leading-relaxed max-w-xl font-normal text-pretty">
              Gắn kết trực tiếp mỗi gia đình với một Bác sĩ Chuyên khoa gia đình riêng. Khám bệnh chu
              đáo tận nhà, tư vấn trực tuyến 24/7 và đồng hành chăm sóc sức khỏe dài lâu.
            </p>

            {/* Primary Action Buttons */}
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 sm:gap-4 pt-2">
              <Button
                asChild
                size="xl"
                className="w-full sm:w-auto bg-primary hover:bg-primary-hover text-on-primary shadow-glow-cobalt"
              >
                <Link href="/register">
                  <UserPlus className="size-5" strokeWidth={2} aria-hidden="true" />
                  <span>Đăng ký Bác sĩ Riêng</span>
                </Link>
              </Button>

              <Button
                asChild
                variant="outline"
                size="xl"
                className="w-full sm:w-auto bg-background hover:bg-surface-subtle border-border-strong text-foreground-secondary hover:text-foreground"
              >
                <Link href="/packages">
                  <Package className="size-5" strokeWidth={2} aria-hidden="true" />
                  <span>Xem Gói Chăm Sóc</span>
                </Link>
              </Button>
            </div>

            <div className="pt-2 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs font-medium text-foreground-secondary">
              <span className="inline-flex items-center gap-1.5">
                <Check className="size-4 text-success shrink-0" strokeWidth={2} aria-hidden="true" />
                Khám định kỳ tại nhà
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Check className="size-4 text-success shrink-0" strokeWidth={2} aria-hidden="true" />
                Hợp đồng 4 bên minh bạch
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Check className="size-4 text-success shrink-0" strokeWidth={2} aria-hidden="true" />
                Có bác sĩ thay thế khi vắng mặt
              </span>
            </div>
          </div>

          {/* Right: Clean Editorial Family Photo */}
          <div className="lg:col-span-6">
            <div className="rounded-xl overflow-hidden aspect-[16/10] shadow-xl border border-border bg-muted">
              <img
                src="/images/famidoc_family_hero.jpg"
                alt="Bác sĩ gia đình đối thoại chuyên môn tại tư gia"
                className="w-full h-full object-cover"
              />
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
