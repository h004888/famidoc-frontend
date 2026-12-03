'use client';

import React from 'react';
import Link from 'next/link';
import { Search, X } from 'lucide-react';
import { EmptyState } from '@/components/shared';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Pagination } from '@/components/ui/pagination';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { cn } from '@/lib/utils';

export type DoctorStatusFilter =
  | 'ALL'
  | 'FACILITY_VERIFIED'
  | 'PENDING_FACILITY_REVIEW'
  | 'PENDING_SUBMISSION';

export interface DoctorVerificationItem {
  id: string;
  doctorName: string;
  facilityName: string;
  specialty: string;
  cchnNumber: string;
  issueDate: string;
  issuingAuthority: string;
  onboardingStatus: string;
}

interface AdminFacilityDoctorVerifyTabProps {
  doctorsCount: number;
  countDoctorsReady: number;
  countDoctorsFacilityPending: number;
  countDoctorsPendingSubmission: number;
  doctorFilter: DoctorStatusFilter;
  onFilterChange: (filter: DoctorStatusFilter) => void;
  doctorSearchQuery: string;
  onSearchChange: (query: string) => void;
  doctorsError: string | null;
  onRetry: () => void;
  isDoctorsLoading: boolean;
  filteredDoctors: DoctorVerificationItem[];
  paginatedDoctors: DoctorVerificationItem[];
  safeDoctorPage: number;
  doctorTotalPages: number;
  itemsPerPage: number;
  onPageChange: (page: number) => void;
  approvingDoctorId: string | null;
  onRequestApprove: (target: { id: string; doctorName: string }) => void;
}

function getDoctorStatusMeta(onboardingStatus: string) {
  if (onboardingStatus === 'FACILITY_VERIFIED') {
    return {
      label: 'CSYT đã duyệt Cấp 1',
      className: 'border-blue-200 bg-blue-50 text-blue-800',
    };
  }
  if (onboardingStatus === 'PENDING_FACILITY_REVIEW') {
    return {
      label: 'Chờ CSYT duyệt Cấp 1',
      className: 'border-amber-200 bg-amber-50 text-amber-800',
    };
  }
  return {
    label: 'Chờ BS nộp hồ sơ',
    className: 'border-slate-200 bg-slate-100 text-slate-700',
  };
}

export function AdminFacilityDoctorVerifyTab({
  doctorsCount,
  countDoctorsReady,
  countDoctorsFacilityPending,
  countDoctorsPendingSubmission,
  doctorFilter,
  onFilterChange,
  doctorSearchQuery,
  onSearchChange,
  doctorsError,
  onRetry,
  isDoctorsLoading,
  filteredDoctors,
  paginatedDoctors,
  safeDoctorPage,
  doctorTotalPages,
  itemsPerPage,
  onPageChange,
  approvingDoctorId,
  onRequestApprove,
}: AdminFacilityDoctorVerifyTabProps) {
  const filterOptions = [
    { key: 'ALL', label: 'Tất cả', count: doctorsCount },
    { key: 'FACILITY_VERIFIED', label: 'Sẵn sàng duyệt Cấp 2', count: countDoctorsReady },
    {
      key: 'PENDING_FACILITY_REVIEW',
      label: 'Chờ CSYT duyệt Cấp 1',
      count: countDoctorsFacilityPending,
    },
    {
      key: 'PENDING_SUBMISSION',
      label: 'Chờ BS nộp hồ sơ',
      count: countDoctorsPendingSubmission,
    },
  ] as const;

  return (
    <div className="space-y-4">
      <Card className="rounded-2xl border-slate-200/90 py-3.5 shadow-xs">
        <CardContent className="flex flex-col gap-3 px-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap items-center gap-1.5">
            {filterOptions.map((item) => {
              const active = doctorFilter === item.key;
              return (
                <button
                  key={item.key}
                  type="button"
                  aria-pressed={active}
                  onClick={() => onFilterChange(item.key)}
                  className={cn(
                    'inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap outline-hidden focus-visible:ring-2 focus-visible:ring-primary/40',
                    active
                      ? 'bg-primary text-white shadow-xs'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200/80 hover:text-slate-900'
                  )}
                >
                  <span>{item.label}</span>
                  <span
                    className={cn(
                      'rounded-full px-1.5 py-0.5 text-[10px] font-bold tabular-nums',
                      active ? 'bg-white/20 text-white' : 'bg-white text-slate-600'
                    )}
                  >
                    {item.count}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="relative w-full lg:w-80 shrink-0">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
              aria-hidden="true"
            />
            <Input
              type="text"
              value={doctorSearchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              aria-label="Tìm kiếm bác sĩ chờ thẩm định"
              placeholder="Tìm tên bác sĩ, CSYT, số CCHN..."
              className="h-9 rounded-xl bg-slate-50/70 pl-9 pr-8 text-xs focus-visible:bg-white"
            />
            {doctorSearchQuery && (
              <button
                type="button"
                onClick={() => onSearchChange('')}
                aria-label="Xóa từ khóa tìm kiếm bác sĩ"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-full p-0.5 text-slate-400 hover:bg-slate-200 hover:text-slate-700 cursor-pointer"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            )}
          </div>
        </CardContent>
      </Card>

      {doctorsError && (
        <Alert variant="destructive" className="rounded-2xl border-rose-200 bg-rose-50 text-rose-900">
          <AlertDescription className="flex flex-wrap items-center justify-between gap-3 text-xs sm:text-sm">
            <span>{doctorsError}</span>
            <Button
              type="button"
              size="xs"
              variant="destructive"
              onClick={onRetry}
              className="cursor-pointer rounded-lg text-xs font-semibold"
            >
              Thử lại
            </Button>
          </AlertDescription>
        </Alert>
      )}

      <Card className="overflow-hidden rounded-2xl border-slate-200/90 py-0 gap-0 shadow-xs">
        <div className="flex flex-col justify-between gap-2 border-b border-slate-100 p-4 sm:flex-row sm:items-center sm:p-5">
          <div>
            <h2 className="text-sm font-bold text-slate-900 sm:text-base">
              Danh sách Bác sĩ chờ Hậu kiểm CSDL Quốc gia (Duyệt Cấp 2)
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Các bác sĩ đã được Cơ sở y tế thẩm định nội bộ Cấp 1. Quản trị viên tra cứu số CCHN trên Cổng dịch vụ công để kích hoạt khám bệnh.
            </p>
          </div>
          <Badge
            variant="outline"
            className="shrink-0 rounded-full border-indigo-200 bg-indigo-50 px-3 py-1 text-xs font-semibold text-indigo-800 tabular-nums"
          >
            {filteredDoctors.length} bác sĩ chờ xử lý
          </Badge>
        </div>

        {isDoctorsLoading ? (
          <div className="flex flex-col items-center justify-center gap-3 py-14 text-slate-500" role="status">
            <div className="h-7 w-7 animate-spin rounded-full border-3 border-primary/20 border-t-primary" />
            <span className="text-xs sm:text-sm font-medium">Đang tải danh sách bác sĩ...</span>
          </div>
        ) : paginatedDoctors.length === 0 ? (
          <div className="p-6">
            <EmptyState
              icon="stethoscope"
              title="Không có bác sĩ nào đang chờ thẩm định"
              description={
                doctorSearchQuery || doctorFilter !== 'ALL'
                  ? 'Thử xóa bộ lọc hoặc đổi từ khóa tìm kiếm để xem các bác sĩ khác.'
                  : 'Tất cả bác sĩ đủ điều kiện đã được xử lý.'
              }
              className="border-0 shadow-none"
            />
          </div>
        ) : (
          <>
            {/* Desktop Doctors Table */}
            <div className="hidden md:block">
              <Table className="text-xs sm:text-sm">
                <TableHeader>
                  <TableRow className="border-b border-slate-200 bg-slate-50/90 text-[11px] font-semibold tracking-wider text-slate-600 uppercase hover:bg-slate-50/90">
                    <TableHead className="px-4 py-3.5 text-slate-600">Bác sĩ &amp; Chuyên khoa</TableHead>
                    <TableHead className="px-4 py-3.5 text-slate-600">Cơ sở y tế trực thuộc</TableHead>
                    <TableHead className="px-4 py-3.5 text-slate-600">Số CCHN &amp; Cơ quan cấp</TableHead>
                    <TableHead className="px-4 py-3.5 text-slate-600">Trạng thái</TableHead>
                    <TableHead className="px-4 py-3.5 text-right text-slate-600">Hành động</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody className="divide-y divide-slate-100 text-slate-700">
                  {paginatedDoctors.map((doc) => {
                    const isReady = doc.onboardingStatus === 'FACILITY_VERIFIED';
                    const isApproving = approvingDoctorId === doc.id;
                    const statusMeta = getDoctorStatusMeta(doc.onboardingStatus);
                    return (
                      <TableRow key={doc.id} className="hover:bg-slate-50/70 transition-colors">
                        <TableCell className="px-4 py-3.5 whitespace-normal">
                          <div className="font-bold text-slate-900">{doc.doctorName}</div>
                          <div className="text-[11px] text-slate-500">{doc.specialty}</div>
                        </TableCell>
                        <TableCell className="px-4 py-3.5 whitespace-normal">
                          <span className="font-medium text-slate-800">{doc.facilityName}</span>
                        </TableCell>
                        <TableCell className="px-4 py-3.5 whitespace-normal">
                          <div className="font-semibold text-primary tabular-nums">{doc.cchnNumber}</div>
                          <div className="text-[11px] text-slate-500">
                            {doc.issuingAuthority} • {doc.issueDate}
                          </div>
                        </TableCell>
                        <TableCell className="px-4 py-3.5 whitespace-nowrap">
                          <Badge
                            variant="outline"
                            className={cn(
                              'rounded-full px-2.5 py-0.5 text-[11px] font-semibold',
                              statusMeta.className
                            )}
                          >
                            {statusMeta.label}
                          </Badge>
                        </TableCell>
                        <TableCell className="px-4 py-3.5 text-right whitespace-nowrap">
                          <div className="flex items-center justify-end gap-2">
                            <Button
                              asChild
                              variant="outline"
                              size="xs"
                              className="h-8 rounded-lg px-2.5 text-xs font-semibold"
                            >
                              <Link href={`/admin/doctors/${doc.id}`}>Hồ sơ BS</Link>
                            </Button>
                            {isReady ? (
                              <Button
                                type="button"
                                size="xs"
                                disabled={isApproving}
                                onClick={() =>
                                  onRequestApprove({ id: doc.id, doctorName: doc.doctorName })
                                }
                                className="h-8 cursor-pointer rounded-lg bg-emerald-600 px-3 text-xs font-semibold text-white hover:bg-emerald-700"
                              >
                                {isApproving ? 'Đang kích hoạt...' : 'Duyệt Cấp 2 (Kích hoạt ACTIVE)'}
                              </Button>
                            ) : (
                              <span className="text-[11px] italic text-slate-400">
                                {doc.onboardingStatus === 'PENDING_FACILITY_REVIEW'
                                  ? 'Chờ CSYT thẩm định trước'
                                  : 'Chờ bác sĩ nộp đủ 3 file'}
                              </span>
                            )}
                          </div>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>

            {/* Mobile Doctors Cards */}
            <div className="divide-y divide-slate-100 md:hidden">
              {paginatedDoctors.map((doc) => {
                const isReady = doc.onboardingStatus === 'FACILITY_VERIFIED';
                const isApproving = approvingDoctorId === doc.id;
                const statusMeta = getDoctorStatusMeta(doc.onboardingStatus);
                return (
                  <div key={doc.id} className="space-y-2.5 p-4">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="text-sm font-bold text-slate-900">{doc.doctorName}</div>
                        <div className="text-xs text-slate-500">{doc.specialty}</div>
                      </div>
                      <Badge
                        variant="outline"
                        className={cn(
                          'shrink-0 rounded-full text-[10px] font-semibold',
                          statusMeta.className
                        )}
                      >
                        {statusMeta.label}
                      </Badge>
                    </div>
                    <div className="rounded-xl bg-slate-50 p-2.5 text-xs text-slate-600 space-y-1">
                      <div>
                        <span className="font-semibold text-slate-700">CSYT:</span> {doc.facilityName}
                      </div>
                      <div>
                        <span className="font-semibold text-slate-700">CCHN:</span>{' '}
                        <span className="font-semibold text-primary tabular-nums">{doc.cchnNumber}</span> ({doc.issuingAuthority})
                      </div>
                    </div>
                    <div className="flex items-center justify-end gap-2 pt-1">
                      <Button asChild variant="outline" size="sm" className="h-9 rounded-lg text-xs font-semibold">
                        <Link href={`/admin/doctors/${doc.id}`}>Hồ sơ BS</Link>
                      </Button>
                      {isReady && (
                        <Button
                          type="button"
                          size="sm"
                          disabled={isApproving}
                          onClick={() =>
                            onRequestApprove({ id: doc.id, doctorName: doc.doctorName })
                          }
                          className="h-9 cursor-pointer rounded-lg bg-emerald-600 text-xs font-semibold text-white hover:bg-emerald-700"
                        >
                          {isApproving ? 'Đang kích hoạt...' : 'Duyệt Cấp 2'}
                        </Button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            {doctorTotalPages > 1 && (
              <div className="flex flex-col items-center justify-between gap-3 border-t border-slate-100 px-4 py-3.5 sm:flex-row">
                <div className="text-xs text-slate-500 tabular-nums">
                  Hiển thị {(safeDoctorPage - 1) * itemsPerPage + 1} –{' '}
                  {Math.min(safeDoctorPage * itemsPerPage, filteredDoctors.length)} trên tổng số{' '}
                  {filteredDoctors.length} bác sĩ
                </div>
                <Pagination
                  currentPage={safeDoctorPage}
                  totalPages={doctorTotalPages}
                  onPageChange={onPageChange}
                />
              </div>
            )}
          </>
        )}
      </Card>
    </div>
  );
}
