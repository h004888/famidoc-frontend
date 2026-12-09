'use client';

import React, { useEffect, useState } from 'react';
import { Eye } from 'lucide-react';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  extractErrorMessage,
  matchingApi,
  publicApi,
  type MatchingQueueItemDto,
  type PublicDoctorDto,
} from '@/lib/api';

const QUEUE_LONG_TEXT_THRESHOLD = 140;

const QUEUE_STATUS_LABELS: Record<string, string> = {
  QUEUED: 'Chờ phân công',
  ASSIGNED: 'Đã gán BS',
  CONFIRMED: 'Đã tạo HĐ',
  EXPIRED: 'Đã hết hạn',
  CANCELLED: 'Đã hủy',
};

export function AdminMatchingQueuePanel() {
  const [items, setItems] = useState<MatchingQueueItemDto[]>([]);
  const [doctors, setDoctors] = useState<PublicDoctorDto[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState<
    'QUEUED' | 'ASSIGNED' | 'CONFIRMED' | 'ALL'
  >('QUEUED');
  const [selectedDoctorByQueue, setSelectedDoctorByQueue] = useState<
    Record<string, string>
  >({});
  const [noteByQueue, setNoteByQueue] = useState<Record<string, string>>({});
  const [assigningId, setAssigningId] = useState<string | null>(null);
  const [detailQueueItem, setDetailQueueItem] = useState<MatchingQueueItemDto | null>(null);

  const loadData = async () => {
    if (typeof matchingApi.getAdminQueueRequests !== 'function') {
      setIsLoading(false);
      return;
    }
    setIsLoading(true);
    try {
      const [queueRes, doctorsRes] = await Promise.all([
        matchingApi.getAdminQueueRequests({
          status: statusFilter === 'ALL' ? undefined : statusFilter,
          limit: 20,
        }),
        typeof publicApi.getDoctors === 'function'
          ? publicApi
              .getDoctors({ onlyAvailable: true, limit: 50 })
              .catch(() => ({ items: [] as PublicDoctorDto[] }))
          : Promise.resolve({ items: [] as PublicDoctorDto[] }),
      ]);
      setItems(queueRes.items ?? []);
      setDoctors(doctorsRes.items ?? []);
    } catch {
      setItems([]);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    void loadData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [statusFilter]);

  const handleAssign = async (queueId: string) => {
    const doctorId = selectedDoctorByQueue[queueId];
    if (!doctorId) {
      toast.error('Vui lòng chọn bác sĩ còn slot trống trước khi gán.');
      return;
    }
    setAssigningId(queueId);
    try {
      await matchingApi.assignAdminQueueDoctor(queueId, {
        doctorId,
        ...(noteByQueue[queueId]?.trim()
          ? { adminNote: noteByQueue[queueId].trim() }
          : {}),
      });
      toast.success(
        'Đã gán bác sĩ thành công và gửi thông báo mời gia đình xác nhận.'
      );
      await loadData();
    } catch (err) {
      toast.error(
        extractErrorMessage(err, 'Không thể gán bác sĩ cho yêu cầu hàng chờ.')
      );
    } finally {
      setAssigningId(null);
    }
  };

  return (
    <Card
      data-testid="admin-matching-queue-panel"
      className="rounded-2xl border-slate-200/80 bg-white shadow-xs"
    >
      <CardHeader className="flex flex-col gap-3 pb-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="min-w-0">
          <CardTitle className="flex items-center gap-2 text-base font-bold text-slate-900">
            <span className="material-symbols-outlined text-[20px] text-[#0037c1]">
              assignment_ind
            </span>
            <span>Hàng Chờ Điều Phối Bác Sĩ (Track B Fallback)</span>
          </CardTitle>
          <p className="text-xs text-slate-500 mt-0.5">
            Phân công bác sĩ còn slot trống cho các yêu cầu chưa khớp tự động; hệ thống tự suy ra CSYT và gửi email mời gia đình xác nhận.
          </p>
        </div>

        <div className="flex min-w-0 max-w-full flex-nowrap items-center gap-1 overflow-x-auto text-[11px] sm:text-xs lg:shrink-0">
          {(['QUEUED', 'ASSIGNED', 'CONFIRMED', 'ALL'] as const).map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={`shrink-0 whitespace-nowrap rounded-lg px-1.5 py-1 font-semibold transition-colors cursor-pointer ${
                statusFilter === st
                  ? 'bg-[#0037c1] text-white'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              {st === 'QUEUED'
                ? 'Chờ phân công'
                : st === 'ASSIGNED'
                  ? 'Đã gán BS'
                  : st === 'CONFIRMED'
                    ? 'Đã tạo HĐ'
                    : 'Tất cả'}
            </button>
          ))}
        </div>
      </CardHeader>

      <CardContent className="space-y-3">
        {isLoading ? (
          <div className="py-6 text-center text-xs text-slate-500">
            Đang tải hàng chờ điều phối...
          </div>
        ) : items.length === 0 ? (
          <div className="py-6 text-center text-xs text-slate-500 rounded-xl bg-slate-50 border border-slate-100">
            Hiện không có yêu cầu nào trong hàng chờ điều phối.
          </div>
        ) : (
          <div className="space-y-3">
            {items.map((item) => {
              const fallbackText = item.fallbackReason?.trim() ?? '';
              const descText = item.sanitizedDescription?.trim() ?? '';
              const isLongFallback = fallbackText.length > QUEUE_LONG_TEXT_THRESHOLD;
              const isLongDesc = descText.length > QUEUE_LONG_TEXT_THRESHOLD;

              return (
                <div
                  key={item.id}
                  data-testid={`admin-queue-row-${item.id}`}
                  className="rounded-xl border border-slate-200 p-4 space-y-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2 min-w-0">
                      <span className="font-bold text-sm text-slate-900 break-words">
                        {item.user?.fullName ?? 'Hộ gia đình'}
                      </span>
                      <span className="text-xs text-slate-500 break-words">
                        • {item.servicePackage?.packageName ?? 'Gói chăm sóc'} (
                        <span className="tabular-nums">{item.memberCount}</span> thành viên)
                      </span>
                      <Badge
                        variant="outline"
                        className={
                          item.status === 'QUEUED'
                            ? 'bg-amber-50 text-amber-800 border-amber-200 text-[11px]'
                            : item.status === 'ASSIGNED'
                              ? 'bg-blue-50 text-[#0037c1] border-blue-200 text-[11px]'
                              : 'bg-emerald-50 text-emerald-700 border-emerald-200 text-[11px]'
                        }
                      >
                        {QUEUE_STATUS_LABELS[item.status] ?? item.status}
                      </Badge>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="text-[11px] text-slate-500 tabular-nums">
                        SLA: {new Date(item.slaExpiresAt).toLocaleString('vi-VN')}
                      </span>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => setDetailQueueItem(item)}
                        className="h-7 gap-1 px-2.5 text-xs font-semibold cursor-pointer"
                      >
                        <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Xem chi tiết</span>
                      </Button>
                    </div>
                  </div>

                  <div className="text-xs text-slate-600 space-y-1">
                    {isLongFallback ? (
                      <p className="italic text-slate-500">
                        <strong className="not-italic text-slate-700">Lý do vào hàng chờ:</strong> Nội dung dài ({fallbackText.length} ký tự) — bấm &ldquo;Xem chi tiết&rdquo; để đọc đầy đủ.
                      </p>
                    ) : (
                      <p className="whitespace-pre-wrap break-words">
                        <strong>Lý do vào hàng chờ:</strong> {fallbackText}
                        {item.districtArea ? ` • Khu vực: ${item.districtArea}` : ''}
                        {item.requestedTier ? ` • Hạng BS: ${item.requestedTier}` : ''}
                      </p>
                    )}
                    {descText && (
                      isLongDesc ? (
                        <p className="text-slate-500 italic">
                          Mô tả yêu cầu dài ({descText.length} ký tự) — bấm &ldquo;Xem chi tiết&rdquo; để xem toàn bộ.
                        </p>
                      ) : (
                        <p className="text-slate-500 whitespace-pre-wrap break-words">{descText}</p>
                      )
                    )}
                    {item.assignedDoctor && (
                      <p className="text-[#0037c1] font-medium break-words">
                        Đã gán: {item.assignedDoctor.doctorName}
                        {item.assignedFacility
                          ? ` (${item.assignedFacility.facilityName})`
                          : ''}
                      </p>
                    )}
                  </div>

                  {item.status === 'QUEUED' && (
                    <div className="pt-2 border-t border-slate-100 flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                      <select
                        aria-label={`Chọn bác sĩ cho yêu cầu ${item.id}`}
                        value={selectedDoctorByQueue[item.id] ?? ''}
                        onChange={(e) =>
                          setSelectedDoctorByQueue((prev) => ({
                            ...prev,
                            [item.id]: e.target.value,
                          }))
                        }
                        className="flex-1 h-9 px-3 rounded-lg border border-slate-300 text-xs bg-white text-slate-900"
                      >
                        <option value="">-- Chọn bác sĩ còn slot trống --</option>
                        {doctors.map((doc) => (
                          <option key={doc.id} value={doc.id}>
                            {doc.doctorName} · {doc.specialty} (Còn{' '}
                            {doc.remainingSlots ??
                              Math.max(
                                0,
                                (doc.maxPanelCapacity ?? 5) -
                                  (doc.activePanelCount ?? 0)
                              )}{' '}
                            slot · {doc.facility?.facilityName ?? 'CSYT'})
                          </option>
                        ))}
                      </select>
                      <input
                        type="text"
                        placeholder="Ghi chú gửi gia đình (tùy chọn)"
                        value={noteByQueue[item.id] ?? ''}
                        onChange={(e) =>
                          setNoteByQueue((prev) => ({
                            ...prev,
                            [item.id]: e.target.value,
                          }))
                        }
                        className="sm:w-56 h-9 px-3 rounded-lg border border-slate-300 text-xs bg-white"
                      />
                      <Button
                        type="button"
                        size="sm"
                        disabled={
                          assigningId === item.id || !selectedDoctorByQueue[item.id]
                        }
                        onClick={() => void handleAssign(item.id)}
                        className="bg-[#0037c1] hover:bg-[#002c9a] text-white text-xs font-semibold cursor-pointer"
                      >
                        {assigningId === item.id ? 'Đang gán...' : 'Gán bác sĩ'}
                      </Button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </CardContent>

      <Dialog
        open={detailQueueItem !== null}
        onOpenChange={(open) => {
          if (!open) setDetailQueueItem(null);
        }}
      >
        <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Chi tiết yêu cầu hàng chờ điều phối</DialogTitle>
            <DialogDescription>
              {detailQueueItem?.user?.fullName ?? 'Hộ gia đình'} · {detailQueueItem?.servicePackage?.packageName ?? 'Gói chăm sóc'}
            </DialogDescription>
          </DialogHeader>
          {detailQueueItem && (
            <div className="space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-2.5 rounded-xl border border-slate-200 bg-slate-50 p-3">
                <div>
                  <span className="block text-slate-500">Trạng thái</span>
                  <span className="font-semibold text-slate-900">
                    {QUEUE_STATUS_LABELS[detailQueueItem.status] ?? detailQueueItem.status}
                  </span>
                </div>
                <div>
                  <span className="block text-slate-500">Số thành viên</span>
                  <span className="font-semibold tabular-nums text-slate-900">{detailQueueItem.memberCount} thành viên</span>
                </div>
                <div>
                  <span className="block text-slate-500">Hạn SLA</span>
                  <span className="font-semibold tabular-nums text-slate-900">
                    {new Date(detailQueueItem.slaExpiresAt).toLocaleString('vi-VN')}
                  </span>
                </div>
                {detailQueueItem.districtArea && (
                  <div className="break-words">
                    <span className="block text-slate-500">Khu vực</span>
                    <span className="font-semibold text-slate-900">{detailQueueItem.districtArea}</span>
                  </div>
                )}
                {detailQueueItem.requestedTier && (
                  <div className="break-words">
                    <span className="block text-slate-500">Hạng bác sĩ yêu cầu</span>
                    <span className="font-semibold text-slate-900">{detailQueueItem.requestedTier}</span>
                  </div>
                )}
                {detailQueueItem.assignedDoctor && (
                  <div className="col-span-2 break-words">
                    <span className="block text-slate-500">Bác sĩ đã gán</span>
                    <span className="font-semibold text-[#0037c1]">
                      {detailQueueItem.assignedDoctor.doctorName}
                      {detailQueueItem.assignedFacility ? ` (${detailQueueItem.assignedFacility.facilityName})` : ''}
                    </span>
                  </div>
                )}
              </div>

              <div className="space-y-1">
                <span className="block font-semibold text-slate-700">Lý do vào hàng chờ</span>
                <p className="rounded-xl border border-slate-200 bg-white p-3 whitespace-pre-wrap break-words text-slate-800 leading-relaxed">
                  {detailQueueItem.fallbackReason}
                </p>
              </div>

              {detailQueueItem.sanitizedDescription && (
                <div className="space-y-1">
                  <span className="block font-semibold text-slate-700">Mô tả nhu cầu gia đình</span>
                  <p className="rounded-xl border border-slate-200 bg-white p-3 whitespace-pre-wrap break-words text-slate-800 leading-relaxed">
                    {detailQueueItem.sanitizedDescription}
                  </p>
                </div>
              )}
            </div>
          )}
        </DialogContent>
      </Dialog>
    </Card>
  );
}
