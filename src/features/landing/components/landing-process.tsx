'use client';

import React from 'react';
import Link from 'next/link';
import { ArrowRight, ClipboardList, HeartPulse, Home, Video } from 'lucide-react';
import { Button } from '@/components/ui/button';

const PILLARS = [
  {
    num: 'Bước 01',
    icon: Home,
    title: 'Bác Sĩ Gia Đình Riêng',
    highlight: 'Hiện Diện Y Tế Tận Gia Kín Đáo',
    description:
      'Khám định kỳ tận nhà hàng tháng cho cả gia đình. Bác sĩ nắm rõ tiền sử bệnh lý, cơ địa và theo dõi sát sao tình trạng sức khỏe.',
    badge: 'Thăm khám tại gia',
    href: '/blog/bac-si-gia-dinh-rieng',
  },
  {
    num: 'Bước 02',
    icon: Video,
    title: 'Tư Vấn Telehealth',
    highlight: 'Hội Đồng Chuyên Gia Đầu Ngành',
    description:
      'Kết nối video HD trực tiếp với bác sĩ phụ trách mọi lúc, giải đáp triệu chứng và hướng dẫn điều trị kịp thời mà không cần chờ đợi.',
    badge: 'Hỗ trợ 24/7',
    href: '/blog/tu-van-telehealth',
  },
  {
    num: 'Bước 03',
    icon: HeartPulse,
    title: 'Phác Đồ Dinh Dưỡng Cá Nhân',
    highlight: 'Cá Nhân Hóa Toàn Diện',
    description:
      'Xây dựng thực đơn dinh dưỡng và lối sống lành mạnh cho từng thành viên, tối ưu phòng ngừa các bệnh tim mạch và chuyển hóa.',
    badge: 'Cá nhân hóa',
    href: '/blog/phac-do-dinh-duong-ca-nhan',
  },
  {
    num: 'Bước 04',
    icon: ClipboardList,
    title: 'Hồ Sơ Sức Khỏe Gia Đình',
    highlight: 'Biên Niên Sử Y Bạ Gia Tộc',
    description:
      'Lưu trữ tập trung và bảo mật toàn bộ lịch sử khám chữa bệnh, đơn thuốc và chỉ số sức khỏe của cả gia đình trên một hệ thống thống nhất.',
    badge: 'Bảo mật y tế',
    href: '/blog/ho-so-benh-an-dien-tu-ehr',
  },
];

export function LandingProcess() {
  return (
    <section className="py-20 bg-background border-b border-border">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-12">
        {/* Section Header */}
        <div className="text-center max-w-3xl mx-auto space-y-2">
          <h2 className="text-2xl sm:text-3xl font-bold text-foreground tracking-tight text-balance">
            4 Trụ Cột Chăm Sóc Sức Khỏe Gia Đình Toàn Diện
          </h2>

          <p className="text-base text-muted-foreground text-pretty">
            Chuyển dịch từ y tế thụ động sang mô hình y học dự phòng chủ động, chăm sóc cá nhân hóa
            với sự tận tâm của đội ngũ Bác sĩ Gia đình và nền tảng tư vấn trực tuyến hiện đại.
          </p>
        </div>

        {/* 4 Pillars Grid Cards - Nhấn vào sẽ chuyển sang bài blog hướng dẫn đào tạo tương ứng */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
          {PILLARS.map((pillar) => {
            const Icon = pillar.icon;
            return (
              <Link
                key={pillar.title}
                href={pillar.href}
                className="bg-background rounded-xl p-5 border border-border hover:border-primary hover:shadow-lg hover:-translate-y-1.5 transition-all duration-300 ease-out flex flex-col justify-between group cursor-pointer focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:border-ring"
              >
                <div className="space-y-3">
                  <div className="w-11 h-11 rounded-md bg-primary-soft text-primary group-hover:bg-primary group-hover:text-on-primary flex items-center justify-center transition-colors duration-300 shadow-xs">
                    <Icon className="size-6" strokeWidth={2} aria-hidden="true" />
                  </div>

                  <div className="space-y-1">
                    <span className="text-xs font-semibold text-primary tabular-nums tracking-wide">
                      {pillar.num}
                    </span>
                    <h3 className="text-base font-bold text-foreground group-hover:text-primary transition-colors">
                      {pillar.title}
                    </h3>
                  </div>

                  <div className="space-y-1">
                    <div className="text-xs font-semibold text-foreground-secondary">{pillar.highlight}</div>
                    <p className="text-xs text-muted-foreground leading-relaxed font-normal text-pretty">{pillar.description}</p>
                  </div>
                </div>

                <div className="pt-3 mt-4 border-t border-border flex items-center justify-between text-xs font-semibold text-primary">
                  <span className="px-2 py-0.5 rounded-sm bg-surface-subtle border border-border text-xs text-muted-foreground font-medium">
                    {pillar.badge}
                  </span>
                  <span className="inline-flex items-center gap-1 group-hover:translate-x-1 transition-transform">
                    <span>Xem hướng dẫn</span>
                    <ArrowRight className="size-4" strokeWidth={2} aria-hidden="true" />
                  </span>
                </div>
              </Link>
            );
          })}
        </div>

        {/* Cam kết Hợp đồng 4 bên, Bác sĩ thay thế & Lối vào Cơ sở y tế đối tác */}
        <div className="rounded-xl border border-primary/20 bg-primary-soft p-6 sm:p-8 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-6">
          <div className="space-y-2 max-w-3xl">
            <h3 className="text-lg sm:text-xl font-bold text-foreground text-balance">
              Cam Kết Không Gián Đoạn Với Hợp Đồng 4 Bên &amp; Bác Sĩ Thay Thế
            </h3>
            <p className="text-sm text-foreground-secondary leading-relaxed max-w-xl text-pretty">
              Mỗi gia đình được bảo vệ bởi hợp đồng 4 bên giữa{' '}
              <strong className="font-semibold text-foreground">
                Hộ gia đình – Bác sĩ phụ trách – Cơ sở y tế đối tác – FamiDoc
              </strong>
              . Khi bác sĩ phụ trách nghỉ phép hoặc có việc đột xuất, cơ sở y tế đối tác sẽ điều phối{' '}
              <strong className="font-semibold text-foreground">bác sĩ thay thế tương đương</strong>{' '}
              để việc theo dõi sức khỏe luôn liên tục.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <Button asChild size="lg" className="bg-primary hover:bg-primary-hover text-on-primary">
              <Link href="/facilities">
                <span>Dành cho Cơ sở y tế đối tác</span>
                <ArrowRight className="size-4" strokeWidth={2} aria-hidden="true" />
              </Link>
            </Button>
            <Button
              asChild
              variant="outline"
              size="lg"
              className="bg-background hover:bg-surface-subtle border-border-strong text-foreground-secondary hover:text-foreground"
            >
              <Link href="/doctor/register">Dành cho Bác sĩ gia đình</Link>
            </Button>
          </div>
        </div>
      </div>
    </section>
  );
}
