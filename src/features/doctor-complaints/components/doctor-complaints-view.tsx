'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  ClipboardList,
  Paperclip,
  Plus,
  RefreshCw,
  Stethoscope,
  UsersRound,
} from 'lucide-react';
import { toast } from 'sonner';
import { PageHeader } from '@/components/shared';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import {
  extractErrorMessage,
  reviewsApi,
  type ComplaintItem,
  type ComplaintStatus,
} from '@/lib/api';
import {
  COMPLAINT_STATUS_LABELS,
  getComplaintCategoryLabel,
  getComplaintStatusVisual,
  resolveComplaintParties,
} from '@/lib/complaint-labels';
import { cn } from '@/lib/utils';

const dateFormat = new Intl.DateTimeFormat('vi-VN', {
  dateStyle: 'medium',
  timeStyle: 'short',
  timeZone: 'Asia/Ho_Chi_Minh',
});

function getDoctorComplaintTone(item: ComplaintItem) {
  return getComplaintStatusVisual(item.status);
}

export function DoctorComplaintsView() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const requestedComplaintId = searchParams?.get('complaintId')?.trim() || '';

  const [activeTab, setActiveTab] = useState<'family_reports' | 'doctor_filed'>(
    'doctor_filed',
  );
  const [statusFilter, setStatusFilter] = useState<ComplaintStatus | ''>('');
  const [items, setItems] = useState<ComplaintItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadList = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await reviewsApi.listComplaints({
        status: statusFilter || undefined,
        page: 1,
        limit: 50,
      });
      setItems(res.items ?? []);
    } catch (cause) {
      setError(
        extractErrorMessage(
          cause,
          'Không tải được danh sách phản ánh liên quan đến bác sĩ.',
        ),
      );
    } finally {
      setLoading(false);
    }
  }, [statusFilter]);

  useEffect(() => {
    void loadList();
  }, [loadList]);

  // Link cũ dạng /doctor/complaints?complaintId=... chuyển sang trang chi tiết riêng.
  useEffect(() => {
    if (requestedComplaintId) {
      router.replace(`/doctor/complaints/${encodeURIComponent(requestedComplaintId)}`);
    }
  }, [requestedComplaintId, router]);

  const handleOpenDetail = (item: ComplaintItem) => {
    router.push(`/doctor/complaints/${encodeURIComponent(item.id)}`);
  };

  const familyReports = items.filter(
    (item) => item.complainantUser?.role !== 'DOCTOR',
  );
  const doctorFiledItems = items.filter(
    (item) => item.complainantUser?.role === 'DOCTOR',
  );
  const pendingExplanationItems = familyReports.filter(
    (item) => item.status === 'INVESTIGATING' && !item.doctorRespondedAt,
  );
  const pendingConfirmItems = doctorFiledItems.filter(
    (item) => item.status === 'RESOLVED',
  );
  const firstPendingExplanation = pendingExplanationItems[0] ?? null;
  const isFamilyReportsTab = activeTab === 'family_reports';
  const visibleItems = isFamilyReportsTab ? familyReports : doctorFiledItems;

  return (
    <div className="mx-auto max-w-6xl space-y-6 px-4 py-6 sm:px-6 lg:px-8 font-sans antialiased text-slate-900">
      <div className="space-y-4">
        <PageHeader
          title="Phản ánh & Giải trình chuyên môn"
          // description="Theo dõi phản ánh từ hộ gia đình để gửi giải trình kèm bằng chứng, hoặc gửi phản ánh hộ gia đình thẳng lên Ban quản trị."
        />

        {/* Thanh chuyển tab đối xứng với trang Gia đình */}
        <div className="flex flex-wrap items-center gap-4 border-b border-slate-200 pt-1">
          <button
            type="button"
            onClick={() => setActiveTab('doctor_filed')}
            className={cn(
              'pb-3 px-1 text-sm font-semibold transition-all border-b-2 flex items-center gap-2 cursor-pointer',
              !isFamilyReportsTab
                ? 'border-[#2E37A4] text-[#2E37A4]'
                : 'border-transparent text-slate-500 hover:text-slate-800',
            )}
          >
            <UsersRound className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>Phản Ánh Của Bác Sĩ ({doctorFiledItems.length})</span>
            {pendingConfirmItems.length > 0 && (
              <span className="inline-flex items-center rounded-full bg-emerald-600 px-2 py-0.5 text-[11px] font-bold text-white">
                {pendingConfirmItems.length} chờ xác nhận
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('family_reports')}
            className={cn(
              'pb-3 px-1 text-sm font-semibold transition-all border-b-2 flex items-center gap-2 cursor-pointer',
              isFamilyReportsTab
                ? 'border-rose-600 text-rose-700'
                : 'border-transparent text-slate-500 hover:text-slate-800',
            )}
          >
            <Stethoscope className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>Gia Đình Phản Ánh &amp; Giải Trình ({familyReports.length})</span>
            {pendingExplanationItems.length > 0 && (
              <span className="inline-flex items-center rounded-full bg-rose-600 px-2 py-0.5 text-[11px] font-bold text-white">
                {pendingExplanationItems.length} cần giải trình
              </span>
            )}
          </button>
        </div>
      </div>

      {/* Thanh lọc trạng thái + Làm mới + Nút thao tác gọn 1 hàng */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white px-4 py-3 shadow-2xs">
        <select
          aria-label="Lọc trạng thái phản ánh"
          value={statusFilter}
          onChange={(e) =>
            setStatusFilter(e.target.value as ComplaintStatus | '')
          }
          className="h-9 w-full sm:w-52 rounded-xl border border-slate-200 bg-white px-3 text-sm font-medium text-slate-700 cursor-pointer"
        >
          <option value="">Tất cả trạng thái</option>
          <option value="SUBMITTED">Chờ Admin xác nhận</option>
          <option value="INVESTIGATING">Đang xác minh</option>
          <option value="RESOLVED">Đã giải quyết</option>
          <option value="CLOSED">Đã đóng</option>
        </select>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={loading}
            onClick={() => void loadList()}
            className="rounded-xl bg-white text-xs font-semibold cursor-pointer"
          >
            <RefreshCw
              className={cn(
                'h-3.5 w-3.5 text-slate-500',
                loading && 'animate-spin',
              )}
              aria-hidden="true"
            />
            <span>Làm mới</span>
          </Button>

          {isFamilyReportsTab ? (
            <Button
              type="button"
              size="sm"
              className="rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold cursor-pointer"
              onClick={() => {
                if (firstPendingExplanation) {
                  handleOpenDetail(firstPendingExplanation);
                } else if (familyReports.length > 0) {
                  handleOpenDetail(familyReports[0]);
                } else {
                  toast.info(
                    'Hiện chưa có phản ánh nào từ Gia đình đang chờ bác sĩ gửi giải trình.',
                  );
                }
              }}
            >
              Gửi giải trình
            </Button>
          ) : (
            <Button
              type="button"
              size="sm"
              onClick={() => router.push('/doctor/complaints/new')}
              className="rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5 mr-1" aria-hidden="true" />
              <span>Gửi phản ánh</span>
            </Button>
          )}
        </div>
      </div>

      {loading && (
        <div className="flex items-center justify-center gap-2 py-12 text-sm text-slate-500">
          <RefreshCw className="h-4 w-4 animate-spin text-primary" aria-hidden="true" />
          <span>Đang tải danh sách phản ánh…</span>
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700"
        >
          {error}
        </div>
      )}

      {!loading && !error && visibleItems.length === 0 && (
        <div className="flex flex-col items-center justify-center gap-2 rounded-2xl border border-dashed border-slate-200 bg-white px-6 py-14 text-center">
          <ClipboardList className="h-10 w-10 text-slate-300" aria-hidden="true" />
          <p className="text-sm font-semibold text-slate-700">
            {isFamilyReportsTab
              ? 'Hiện chưa có phản ánh nào từ Hộ gia đình gửi liên quan đến bác sĩ.'
              : 'Bạn chưa gửi phản ánh hộ gia đình nào lên Ban quản trị.'}
          </p>
          <p className="max-w-xl text-xs text-slate-500">
            {isFamilyReportsTab
              ? 'Khi hộ gia đình gửi phản ánh và Admin xác nhận chuyển tiếp, hồ sơ sẽ hiển thị ngay tại đây để bác sĩ xem và bấm Gửi giải trình kèm ảnh bằng chứng.'
              : 'Khi hộ gia đình chưa phối hợp theo lịch hẹn hoặc có sự cố phát sinh, bấm Gửi phản ánh hộ gia đình ở thanh phía trên để báo trực tiếp tới Ban quản trị.'}
          </p>
        </div>
      )}

      {!loading && !error && visibleItems.length > 0 && (
        <div className="space-y-3">
          {visibleItems.map((item) => {
            const itemParties = resolveComplaintParties(item);
            const isDoctorFiled = itemParties.isDoctorFiled;
            const visual = getDoctorComplaintTone(item);
            const needsExplanation =
              !isDoctorFiled &&
              item.status === 'INVESTIGATING' &&
              !item.doctorRespondedAt;
            const doctorDone =
              !isDoctorFiled &&
              item.status === 'INVESTIGATING' &&
              Boolean(item.doctorRespondedAt);
            const familyExplained =
              isDoctorFiled && Boolean(item.familyRespondedAt);
            const needsDoctorConfirm =
              isDoctorFiled && item.status === 'RESOLVED';
            const evidenceCount = Array.isArray(item.evidenceAttachments)
              ? item.evidenceAttachments.length
              : 0;

            return (
              <Card
                key={item.id}
                className={cn(
                  'rounded-2xl shadow-xs transition-all',
                  visual.cardClass,
                )}
              >
                <CardContent className="flex flex-col justify-between gap-3 p-4 sm:flex-row sm:items-start sm:p-5">
                  <div className="min-w-0 flex-1 space-y-2 text-sm">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className={cn('font-bold', visual.titleClass)}>
                        {getComplaintCategoryLabel(item.complaintCategory)}
                      </h3>
                      <Badge
                        variant="outline"
                        className={cn('text-xs font-semibold', visual.badgeClass)}
                      >
                        {COMPLAINT_STATUS_LABELS[item.status]}
                      </Badge>
                      <Badge
                        variant="outline"
                        className={cn(
                          'text-[11px] font-semibold',
                          isDoctorFiled
                            ? 'border-indigo-200 bg-indigo-50 text-indigo-800'
                            : 'border-amber-200 bg-amber-50 text-amber-800',
                        )}
                      >
                        {isDoctorFiled ? 'Phản ánh bạn đã gửi' : 'Gia đình phản ánh'}
                      </Badge>
                      {needsExplanation && (
                        <Badge className="bg-rose-600 text-white border-0 text-[11px] font-bold rounded-full px-2.5 py-0.5">
                          Cần bác sĩ giải trình
                        </Badge>
                      )}
                      {doctorDone && (
                        <Badge className="bg-emerald-600 text-white border-0 text-[11px] font-bold rounded-full px-2.5 py-0.5">
                          Đã gửi giải trình
                        </Badge>
                      )}
                      {familyExplained && (
                        <Badge className="bg-emerald-600 text-white border-0 text-[11px] font-bold rounded-full px-2.5 py-0.5">
                          Gia đình đã giải trình
                        </Badge>
                      )}
                      {needsDoctorConfirm && (
                        <Badge className="bg-emerald-600 text-white border-0 text-[11px] font-bold rounded-full px-2.5 py-0.5">
                          Đã có kết quả giải quyết · Chờ xác nhận đóng
                        </Badge>
                      )}
                      {evidenceCount > 0 && (
                        <Badge
                          variant="outline"
                          className="border-blue-200 bg-white/90 text-blue-800 text-[11px] font-semibold gap-1"
                        >
                          <Paperclip className="h-3 w-3" aria-hidden="true" />
                          <span>{evidenceCount} bằng chứng</span>
                        </Badge>
                      )}
                    </div>

                    <p
                      className={cn(
                        'line-clamp-2 text-xs sm:text-sm leading-relaxed',
                        visual.descClass,
                      )}
                    >
                      {item.description}
                    </p>

                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
                      <span className="font-medium text-slate-700">
                        {isDoctorFiled ? 'Gia đình bị phản ánh' : 'Gia đình phản ánh'}:{' '}
                        {itemParties.familyName}
                      </span>
                      <span>
                        Bác sĩ: {itemParties.doctorName} (thuộc {itemParties.facilityName})
                      </span>
                      <span>
                        Gửi lúc: {dateFormat.format(new Date(item.createdAt))}
                      </span>
                    </div>
                  </div>

                  <Button
                    type="button"
                    size="sm"
                    variant={
                      needsExplanation || needsDoctorConfirm ? 'default' : 'outline'
                    }
                    onClick={() => handleOpenDetail(item)}
                    className={cn(
                      'shrink-0 self-start rounded-xl text-xs font-semibold cursor-pointer',
                      needsExplanation
                        ? 'bg-rose-600 hover:bg-rose-700 text-white'
                        : needsDoctorConfirm
                          ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
                          : 'bg-white',
                    )}
                  >
                    {needsExplanation
                      ? 'Gửi giải trình ngay'
                      : needsDoctorConfirm
                        ? 'Xem kết quả & Xác nhận'
                        : 'Xem chi tiết'}
                  </Button>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
