import React from 'react';
import Link from 'next/link';
import { Globe, Headset, Mail, Phone } from 'lucide-react';

export function LandingFooter() {
  return (
    <footer className="bg-background border-t border-border text-muted-foreground text-sm pt-14 pb-8">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-10">
        <h2 className="sr-only">Liên kết và thông tin liên hệ</h2>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-8">
          {/* Brand Col */}
          <div className="lg:col-span-2 space-y-4">
            <Link href="/" className="inline-block">
              <img
                alt="FamiDoc Logo"
                className="h-10 w-auto object-contain"
                src="/images/FamiDoc Healthcare Logo.png"
              />
            </Link>

            <p className="text-sm text-muted-foreground leading-relaxed max-w-md">
              FamiDoc là cầu nối tin cậy giữa gia đình bạn và các cơ sở y tế được cấp phép, mang đến
              dịch vụ bác sĩ gia đình chăm sóc sức khỏe xuyên suốt tại nhà và tư vấn trực tuyến. Bác sĩ
              phụ trách được cơ sở y tế xác thực và phân công riêng cho từng hộ gia đình.
            </p>

            <div className="flex items-center gap-3 pt-1">
              <Link
                href="/facilities"
                className="w-11 h-11 rounded-full bg-primary-soft text-primary hover:bg-primary hover:text-on-primary flex items-center justify-center transition-colors"
                aria-label="Mạng lưới cơ sở y tế"
              >
                <Globe className="size-4" strokeWidth={2} aria-hidden="true" />
              </Link>
              <Link
                href="mailto:hotro@famidoc.vn"
                className="w-11 h-11 rounded-full bg-primary-soft text-primary hover:bg-primary hover:text-on-primary flex items-center justify-center transition-colors"
                aria-label="Gửi email"
              >
                <Mail className="size-4" strokeWidth={2} aria-hidden="true" />
              </Link>
              <Link
                href="/contact"
                className="w-11 h-11 rounded-full bg-primary-soft text-primary hover:bg-primary hover:text-on-primary flex items-center justify-center transition-colors"
                aria-label="Liên hệ tư vấn"
              >
                <Headset className="size-4" strokeWidth={2} aria-hidden="true" />
              </Link>
            </div>
          </div>

          {/* Links Col 1: Dịch Vụ Y Tế */}
          <div className="space-y-3">
            <h3 className="font-bold text-foreground text-base">Dịch Vụ Y Tế</h3>
            <ul className="space-y-2">
              <li>
                <Link href="/doctors" className="min-h-[44px] sm:min-h-0 inline-flex items-center hover:text-primary transition-colors">
                  Bác sĩ thăm khám tại nhà
                </Link>
              </li>
              <li>
                <Link href="/facilities" className="min-h-[44px] sm:min-h-0 inline-flex items-center hover:text-primary transition-colors">
                  Mạng lưới cơ sở y tế đối tác
                </Link>
              </li>
              <li>
                <Link href="/doctor/register" className="min-h-[44px] sm:min-h-0 inline-flex items-center hover:text-primary transition-colors">
                  Dành cho Bác sĩ gia đình
                </Link>
              </li>
              <li>
                <Link href="/packages" className="min-h-[44px] sm:min-h-0 inline-flex items-center hover:text-primary transition-colors">
                  Quản lý bệnh mạn tính gia đình
                </Link>
              </li>
              <li>
                <Link href="/doctors" className="min-h-[44px] sm:min-h-0 inline-flex items-center hover:text-primary transition-colors">
                  Tư vấn Telehealth trực tuyến 24/7
                </Link>
              </li>
              <li>
                <Link href="/packages" className="min-h-[44px] sm:min-h-0 inline-flex items-center hover:text-primary transition-colors">
                  Lập phác đồ dinh dưỡng &amp; lối sống
                </Link>
              </li>
            </ul>
          </div>

          {/* Links Col 2: Chuyên Khoa & Gói Khám */}
          <div className="space-y-3">
            <h3 className="font-bold text-foreground text-base">Chuyên Khoa &amp; Gói Khám</h3>
            <ul className="space-y-2">
              <li>
                <Link href="/packages?focus=gia-dinh" className="min-h-[44px] sm:min-h-0 inline-flex items-center hover:text-primary transition-colors">
                  Gói Gia Đình Toàn Diện
                </Link>
              </li>
              <li>
                <Link href="/packages?focus=nguoi-cao-tuoi" className="min-h-[44px] sm:min-h-0 inline-flex items-center hover:text-primary transition-colors">
                  Gói Chăm Sóc Người Cao Tuổi
                </Link>
              </li>
              <li>
                <Link href="/doctors?specialty=nhi-khoa" className="min-h-[44px] sm:min-h-0 inline-flex items-center hover:text-primary transition-colors">
                  Nhi khoa &amp; Tiêm chủng
                </Link>
              </li>
              <li>
                <Link href="/doctors?specialty=tim-mach" className="min-h-[44px] sm:min-h-0 inline-flex items-center hover:text-primary transition-colors">
                  Tim mạch &amp; Huyết áp
                </Link>
              </li>
              <li>
                <Link href="/doctors?specialty=noi-tiet" className="min-h-[44px] sm:min-h-0 inline-flex items-center hover:text-primary transition-colors">
                  Nội tiết &amp; Đái tháo đường
                </Link>
              </li>
            </ul>
          </div>

          {/* Links Col 3: Liên Hệ & Trực Ban */}
          <div className="space-y-3">
            <h3 className="font-bold text-foreground text-base">Liên Hệ &amp; Trực Ban</h3>
            <ul className="space-y-2">
              <li className="flex items-center gap-1.5">
                <Phone className="size-4 text-primary shrink-0" strokeWidth={2} aria-hidden="true" />
                <span>
                  <strong>1900 8821</strong> (Hotline 24/7)
                </span>
              </li>
              <li className="flex items-center gap-1.5">
                <Mail className="size-4 text-primary shrink-0" strokeWidth={2} aria-hidden="true" />
                <a
                  href="mailto:hotro@famidoc.vn"
                  className="min-h-[44px] sm:min-h-0 inline-flex items-center hover:text-primary hover:underline transition-colors"
                >
                  hotro@famidoc.vn
                </a>
              </li>
            </ul>
          </div>
        </div>

        {/* Bottom Copyright & Policy Strip */}
        <div className="pt-8 border-t border-border flex flex-col lg:flex-row justify-between items-center gap-4 text-xs">
          <div className="text-muted-foreground text-center lg:text-left lg:whitespace-nowrap lg:shrink-0">
            FamiDoc — Nền tảng quản lý bác sĩ gia đình và chăm sóc sức khỏe
          </div>

          <div className="flex flex-wrap items-center justify-center lg:justify-end gap-x-2.5 gap-y-2">
            <Link href="/contact?topic=privacy" className="hover:text-primary hover:underline whitespace-nowrap min-h-[44px] sm:min-h-0 inline-flex items-center">
              Chính sách bảo mật
            </Link>
            <span className="text-border-strong" aria-hidden="true">•</span>
            <Link href="/contact?topic=moh-standard" className="hover:text-primary hover:underline whitespace-nowrap min-h-[44px] sm:min-h-0 inline-flex items-center">
              Quy chuẩn Bộ Y Tế
            </Link>
            <span className="text-border-strong" aria-hidden="true">•</span>
            <Link href="/contact?topic=terms" className="hover:text-primary hover:underline whitespace-nowrap min-h-[44px] sm:min-h-0 inline-flex items-center">
              Điều khoản dịch vụ
            </Link>
            <span className="text-border-strong" aria-hidden="true">•</span>
            <a
              href="tel:19008821"
              className="hover:text-primary hover:underline font-semibold text-primary whitespace-nowrap min-h-[44px] sm:min-h-0 inline-flex items-center"
            >
              Hotline: 1900 8821
            </a>
          </div>
        </div>
      </div>
    </footer>
  );
}
