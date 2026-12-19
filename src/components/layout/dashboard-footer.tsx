'use client';

import type { ReactNode } from 'react';
import Link from 'next/link';
import { usePathname, useSearchParams } from 'next/navigation';
import { SidebarInset } from '@/components/ui/sidebar';

function useIsActiveTelemedicineRoom() {
  const pathname = usePathname() || '';
  const searchParams = useSearchParams();
  return (
    (pathname === '/doctor/telemedicine' || pathname === '/family/telemedicine') &&
    Boolean(searchParams?.get('encounterId'))
  );
}

/**
 * Wrapper cho SidebarInset — bỏ `pb-16` thừa trên mobile khi bottom-nav đã ẩn trong phòng khám.
 */
export function DashboardSidebarInset({ children }: { children: ReactNode }) {
  const isActiveTelemedicineRoom = useIsActiveTelemedicineRoom();
  return (
    <SidebarInset
      className={`flex min-w-0 w-full flex-1 flex-col bg-slate-100 ${
        isActiveTelemedicineRoom ? 'pb-0' : 'pb-16 lg:pb-0'
      }`}
    >
      {children}
    </SidebarInset>
  );
}

/**
 * Footer dùng chung của Dashboard — tự ẩn trên mobile khi đang ở phòng khám video
 * để giữ tối đa diện tích cho khung video và bệnh án.
 */
export function DashboardFooter() {
  const isActiveTelemedicineRoom = useIsActiveTelemedicineRoom();

  return (
    <footer
      className={`${
        isActiveTelemedicineRoom ? 'hidden' : 'flex'
      } flex-col items-center justify-between gap-2 border-t border-slate-200/90 bg-white px-4 py-3 text-center text-xs text-slate-600 sm:px-6 sm:text-left lg:px-8 xl:flex-row`}
    >
      <div className="flex flex-wrap items-center justify-center gap-2 sm:justify-start">
        <span className="font-semibold text-slate-800">FamiDoc</span>
        <span className="text-slate-600" aria-hidden="true">
          -
        </span>
        <span>Nền tảng quản lý bác sĩ gia đình và chăm sóc sức khỏe </span>
      </div>
      <div className="flex flex-wrap items-center justify-center gap-1 font-medium text-slate-600 sm:gap-2">
        <Link
          href="/contact"
          className="inline-flex min-h-8 items-center whitespace-nowrap rounded-lg px-2.5 text-slate-600 transition-colors hover:bg-accent hover:text-primary outline-hidden"
        >
          Hỗ trợ &amp; Liên hệ
        </Link>
        <Link
          href="/privacy"
          className="inline-flex min-h-8 items-center whitespace-nowrap rounded-lg px-2.5 text-slate-600 transition-colors hover:bg-accent hover:text-primary outline-hidden"
        >
          Chính sách bảo mật
        </Link>
        <Link
          href="/terms"
          className="inline-flex min-h-8 items-center whitespace-nowrap rounded-lg px-2.5 text-slate-600 transition-colors hover:bg-accent hover:text-primary outline-hidden"
        >
          Điều khoản sử dụng
        </Link>
      </div>
    </footer>
  );
}
