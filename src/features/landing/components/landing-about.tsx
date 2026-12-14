import React from 'react';
import Link from 'next/link';
import { ArrowRight, Check } from 'lucide-react';
import { Button } from '@/components/ui/button';

export function LandingAbout() {
  return (
    <section className="py-20 bg-canvas border-b border-border">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-16 items-center">
          {/* Left: Real Clinic Image */}
          <div className="lg:col-span-6">
            <div className="rounded-xl overflow-hidden border border-border bg-muted">
              <img
                src="/images/famidoc_register_hero.png"
                alt="Bác sĩ gia đình FamiDoc thăm khám và đồng hành cùng gia đình"
                className="w-full h-auto object-cover aspect-[4/3]"
              />
            </div>
          </div>

          {/* Right: Hospital Introduction Content */}
          <div className="lg:col-span-6 space-y-5">
            <h2 className="text-2xl sm:text-3xl font-bold text-foreground tracking-tight leading-tight text-balance">
              Mô Hình Bác Sĩ Gia Đình Toàn Diện, Đồng Hành Sức Khỏe Cho Mọi Thế Hệ
            </h2>

            <p className="text-base text-muted-foreground leading-relaxed font-normal text-pretty">
              FamiDoc gắn kết trực tiếp mỗi hộ gia đình với một Bác sĩ Chuyên khoa gia đình uy tín. Chúng tôi kết hợp giữa thăm khám trực tiếp tại gia đình, hệ thống chẩn đoán đa khoa liên thông tuyến trên và nền tảng Telemedicine hiện đại đạt chuẩn an toàn dữ liệu y tế.
            </p>

            {/* Checklist */}
            <ul className="space-y-3 pt-2 text-sm text-foreground-secondary">
              <li className="flex items-start gap-2.5">
                <Check className="size-4 text-success shrink-0 mt-0.5" strokeWidth={2} aria-hidden="true" />
                <span>Bác sĩ phụ trách định kỳ khám tận nhà, theo dõi sát sao bệnh mãn tính và tiền sử gia&nbsp;đình.</span>
              </li>
              <li className="flex items-start gap-2.5">
                <Check className="size-4 text-success shrink-0 mt-0.5" strokeWidth={2} aria-hidden="true" />
                <span>Gọi video khám bệnh trực tuyến cùng đội ngũ bác sĩ nội trú và chuyên khoa đầu ngành.</span>
              </li>
              <li className="flex items-start gap-2.5">
                <Check className="size-4 text-success shrink-0 mt-0.5" strokeWidth={2} aria-hidden="true" />
                <span>Hồ sơ sức khỏe gia đình dùng chung, đơn thuốc điện tử và giao thuốc tận nhà an toàn.</span>
              </li>
              <li className="flex items-start gap-2.5">
                <Check className="size-4 text-success shrink-0 mt-0.5" strokeWidth={2} aria-hidden="true" />
                <span>Hợp đồng 4 bên minh bạch: tự động bố trí bác sĩ thay thế tương đương nếu bác sĩ phụ trách bận đột xuất.</span>
              </li>
            </ul>

            {/* Action Buttons */}
            <div className="pt-3 flex flex-wrap items-center gap-3">
              <Button asChild size="lg" className="bg-primary hover:bg-primary-hover text-on-primary">
                <Link href="/packages">
                  <span>Xem Gói Khám Gia Đình</span>
                  <ArrowRight className="size-4" strokeWidth={2} aria-hidden="true" />
                </Link>
              </Button>

              <Button
                asChild
                variant="outline"
                size="lg"
                className="bg-background hover:bg-surface-subtle border-border-strong text-foreground-secondary hover:text-foreground"
              >
                <Link href="/doctors">Mạng Lưới Bác Sĩ</Link>
              </Button>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
