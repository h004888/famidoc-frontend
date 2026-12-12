'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Building2,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Loader2,
  MessageSquare,
  Plus,
  Search,
  Send,
  XCircle,
} from 'lucide-react';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { extractErrorMessage } from '@/lib/api/error-handler';
import {
  FACILITY_REQUEST_CATEGORY_LABELS,
  FACILITY_REQUEST_CATEGORY_OPTIONS,
  SUPPORT_CASE_STATUS_STYLES,
  getSupportCaseStatusLabel,
  supportCasesApi,
  type FacilityRequestCategory,
  type FacilityRequestDetail,
  type FacilityRequestSummary,
  type SupportCaseStatus,
} from '@/lib/api/support-cases.api';
import { cn } from '@/lib/utils';

const PAGE_SIZE = 10;

type StatusFilter = 'ALL' | SupportCaseStatus;

const STATUS_FILTER_OPTIONS: Array<{ value: StatusFilter; label: string }> = [
  { value: 'ALL', label: 'Tất cả trạng thái' },
  { value: 'OPEN', label: 'Chờ tiếp nhận' },
  { value: 'IN_REVIEW', label: 'Đang xử lý' },
  { value: 'RESOLVED', label: 'Đã giải quyết' },
  { value: 'CLOSED', label: 'Đã đóng' },
];

function formatDateTime(iso?: string | null): string {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleString('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function getCategoryLabel(category?: string | null): string {
  if (!category) return 'Yêu cầu chung';
  return (
    FACILITY_REQUEST_CATEGORY_LABELS[category as FacilityRequestCategory] ??
    'Yêu cầu chung'
  );
}

export interface FacilityRequestsWorkspaceProps {
  mode: 'admin' | 'facility';
}

export function FacilityRequestsWorkspace({
  mode,
}: FacilityRequestsWorkspaceProps) {
  const isAdmin = mode === 'admin';

  const [items, setItems] = useState<FacilityRequestSummary[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [loadingList, setLoadingList] = useState(true);

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [detail, setDetail] = useState<FacilityRequestDetail | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);

  const [draftMessage, setDraftMessage] = useState('');
  const [sendingMessage, setSendingMessage] = useState(false);
  const [updatingStatus, setUpdatingStatus] = useState(false);

  // Create request dialog (CSYT only)
  const [createOpen, setCreateOpen] = useState(false);
  const [newCategory, setNewCategory] = useState<FacilityRequestCategory>(
    'SETTLEMENT_RECONCILIATION',
  );
  const [newSubject, setNewSubject] = useState('');
  const [newMessage, setNewMessage] = useState('');
  const [creating, setCreating] = useState(false);

  const messagesEndRef = useRef<HTMLDivElement | null>(null);

  const fetchList = useCallback(async () => {
    setLoadingList(true);
    try {
      const res = await supportCasesApi.listFacilityRequests({
        status: statusFilter === 'ALL' ? undefined : statusFilter,
        page,
        limit: PAGE_SIZE,
      });
      setItems(res.items);
      setTotal(res.total);
      setSelectedId((prev) => {
        if (prev && res.items.some((item) => item.id === prev)) return prev;
        return res.items[0]?.id ?? null;
      });
    } catch (err) {
      toast.error(
        extractErrorMessage(err, 'Không tải được danh sách yêu cầu.'),
      );
    } finally {
      setLoadingList(false);
    }
  }, [page, statusFilter]);

  useEffect(() => {
    void fetchList();
  }, [fetchList]);

  const fetchDetail = useCallback(async (id: string) => {
    setLoadingDetail(true);
    try {
      const res = await supportCasesApi.detailFacilityRequest(id);
      setDetail(res);
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Không tải được nội dung trao đổi.'));
    } finally {
      setLoadingDetail(false);
    }
  }, []);

  useEffect(() => {
    if (!selectedId) {
      setDetail(null);
      return;
    }
    void fetchDetail(selectedId);
  }, [selectedId, fetchDetail]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView?.({ behavior: 'smooth' });
  }, [detail?.messages.length]);

  const visibleItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return items;
    return items.filter((item) => {
      const subject = (item.subject ?? '').toLowerCase();
      const code = item.caseCode.toLowerCase();
      const facility = (item.facility?.facilityName ?? '').toLowerCase();
      const cat = getCategoryLabel(item.category).toLowerCase();
      return (
        subject.includes(q) ||
        code.includes(q) ||
        facility.includes(q) ||
        cat.includes(q)
      );
    });
  }, [items, searchQuery]);

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  const handleSendMessage = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!detail) return;
    const body = draftMessage.trim();
    if (body.length < 2) return;

    setSendingMessage(true);
    try {
      const updated = await supportCasesApi.postMessage(detail.id, { body });
      setDetail(updated);
      setDraftMessage('');
      setItems((prev) =>
        prev.map((item) =>
          item.id === updated.id
            ? {
                ...item,
                status: updated.status,
                updatedAt: updated.updatedAt,
                messageCount: updated.messages.length,
                lastMessage: {
                  id: updated.messages[updated.messages.length - 1]?.id ?? '',
                  senderRole:
                    updated.messages[updated.messages.length - 1]?.senderRole ??
                    '',
                  body,
                  createdAt: updated.updatedAt,
                },
              }
            : item,
        ),
      );
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Không gửi được tin nhắn.'));
    } finally {
      setSendingMessage(false);
    }
  };

  const handleAdminStatusChange = async (
    nextStatus: 'IN_REVIEW' | 'RESOLVED' | 'CLOSED',
  ) => {
    if (!detail) return;
    setUpdatingStatus(true);
    try {
      const updated = await supportCasesApi.updateStatus(detail.id, {
        status: nextStatus,
      });
      setDetail(updated);
      setItems((prev) =>
        prev.map((item) =>
          item.id === updated.id
            ? { ...item, status: updated.status, updatedAt: updated.updatedAt }
            : item,
        ),
      );
      toast.success(
        `Đã chuyển trạng thái sang "${getSupportCaseStatusLabel(updated.status, 'FACILITY_REQUEST')}".`,
      );
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Không cập nhật được trạng thái.'));
    } finally {
      setUpdatingStatus(false);
    }
  };

  const handleCreateRequest = async (event: React.FormEvent) => {
    event.preventDefault();
    const subject = newSubject.trim();
    const message = newMessage.trim();
    if (subject.length < 5) {
      toast.error('Tiêu đề cần tối thiểu 5 ký tự.');
      return;
    }
    if (message.length < 5) {
      toast.error('Nội dung cần tối thiểu 5 ký tự.');
      return;
    }

    setCreating(true);
    try {
      const created = await supportCasesApi.createFacilityRequest({
        category: newCategory,
        subject,
        message,
      });
      toast.success('Đã gửi yêu cầu đến Nền tảng.');
      setCreateOpen(false);
      setNewSubject('');
      setNewMessage('');
      setNewCategory('SETTLEMENT_RECONCILIATION');
      setPage(1);
      setStatusFilter('ALL');
      await fetchList();
      setSelectedId(created.id);
      setDetail(created);
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Không gửi được yêu cầu.'));
    } finally {
      setCreating(false);
    }
  };

  const isClosed =
    detail?.status === 'RESOLVED' || detail?.status === 'CLOSED';

  return (
    <div className="mx-auto max-w-7xl space-y-4 px-4 py-5 sm:px-6 lg:px-8">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl font-bold tracking-tight text-slate-900 sm:text-2xl">
          {isAdmin ? 'Yêu cầu từ CSYT' : 'Yêu cầu gửi Nền tảng'}
        </h1>
        {!isAdmin && (
          <Button
            type="button"
            onClick={() => setCreateOpen(true)}
            className="h-9 cursor-pointer gap-1.5 rounded-xl text-sm font-semibold"
          >
            <Plus className="size-4" />
            <span>Gửi yêu cầu mới</span>
          </Button>
        )}
      </header>

      <div className="grid min-h-[620px] grid-cols-1 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs lg:grid-cols-[360px_minmax(0,1fr)]">
        {/* Cột trái: Danh sách yêu cầu */}
        <section
          aria-label="Danh sách yêu cầu"
          className="flex flex-col border-b border-slate-200 lg:border-r lg:border-b-0"
        >
          <div className="space-y-2.5 border-b border-slate-200 p-3.5">
            <div className="relative">
              <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-slate-400" />
              <Input
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Tìm mã yêu cầu, tiêu đề..."
                className="h-9 rounded-xl pl-9 text-sm"
              />
            </div>
            <select
              aria-label="Lọc trạng thái yêu cầu"
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value as StatusFilter);
                setPage(1);
              }}
              className="h-9 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-700 outline-none focus:border-primary"
            >
              {STATUS_FILTER_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          <div className="flex-1 divide-y divide-slate-100 overflow-y-auto">
            {loadingList ? (
              <div className="flex items-center justify-center py-16 text-slate-400">
                <Loader2 className="size-5 animate-spin" />
              </div>
            ) : visibleItems.length === 0 ? (
              <div className="flex flex-col items-center justify-center px-6 py-16 text-center text-slate-500">
                <MessageSquare className="mb-2 size-7 text-slate-300" />
                <p className="text-sm font-medium">Chưa có yêu cầu nào</p>
              </div>
            ) : (
              visibleItems.map((item) => {
                const active = item.id === selectedId;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setSelectedId(item.id)}
                    className={cn(
                      'w-full cursor-pointer px-4 py-3.5 text-left transition-colors',
                      active
                        ? 'bg-blue-50/70'
                        : 'bg-white hover:bg-slate-50',
                    )}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <p className="line-clamp-1 text-sm font-semibold text-slate-900">
                        {item.subject || item.caseCode}
                      </p>
                      <Badge
                        variant="outline"
                        className={cn(
                          'shrink-0 text-xs font-medium',
                          SUPPORT_CASE_STATUS_STYLES[item.status],
                        )}
                      >
                        {getSupportCaseStatusLabel(
                          item.status,
                          'FACILITY_REQUEST',
                        )}
                      </Badge>
                    </div>
                    <div className="mt-1.5 flex items-center justify-between gap-2 text-xs text-slate-500">
                      <span className="truncate">
                        {isAdmin
                          ? (item.facility?.facilityName ??
                            item.familyUser.fullName)
                          : getCategoryLabel(item.category)}
                      </span>
                      <span className="shrink-0 tabular-nums">
                        {formatDateTime(item.updatedAt)}
                      </span>
                    </div>
                  </button>
                );
              })
            )}
          </div>

          {totalPages > 1 && (
            <div className="flex items-center justify-between border-t border-slate-200 px-3.5 py-2.5">
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="h-8 rounded-lg px-2.5 text-xs"
              >
                <ChevronLeft className="size-4" />
                Trước
              </Button>
              <span className="text-xs font-medium tabular-nums text-slate-600">
                {page} / {totalPages}
              </span>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className="h-8 rounded-lg px-2.5 text-xs"
              >
                Sau
                <ChevronRight className="size-4" />
              </Button>
            </div>
          )}
        </section>

        {/* Cột phải: Hội thoại trao đổi trực tiếp */}
        <section
          aria-label="Chi tiết trao đổi"
          className="flex min-h-[520px] flex-col bg-slate-50/40"
        >
          {!selectedId ? (
            <div className="flex flex-1 flex-col items-center justify-center p-8 text-center text-slate-400">
              <MessageSquare className="mb-2 size-8" />
              <p className="text-sm font-medium text-slate-500">
                Chọn một yêu cầu để xem và trao đổi
              </p>
            </div>
          ) : loadingDetail && !detail ? (
            <div className="flex flex-1 items-center justify-center text-slate-400">
              <Loader2 className="size-6 animate-spin" />
            </div>
          ) : detail ? (
            <>
              {/* Header của cuộc trao đổi */}
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-white px-5 py-4">
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="truncate text-base font-semibold text-slate-900">
                      {detail.subject || detail.caseCode}
                    </h2>
                    <Badge
                      variant="outline"
                      className={cn(
                        'text-xs font-medium',
                        SUPPORT_CASE_STATUS_STYLES[detail.status],
                      )}
                    >
                      {getSupportCaseStatusLabel(
                        detail.status,
                        'FACILITY_REQUEST',
                      )}
                    </Badge>
                  </div>
                  <div className="flex flex-wrap items-center gap-3 text-xs text-slate-500">
                    <span className="tabular-nums">{detail.caseCode}</span>
                    {detail.facility && (
                      <span className="inline-flex items-center gap-1">
                        <Building2 className="size-3.5" />
                        {detail.facility.facilityName}
                      </span>
                    )}
                    <span>{getCategoryLabel(detail.category)}</span>
                  </div>
                </div>

                {isAdmin && detail.status !== 'CLOSED' && (
                  <div className="flex flex-wrap items-center gap-2">
                    {detail.status === 'OPEN' && (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={updatingStatus}
                        onClick={() => void handleAdminStatusChange('IN_REVIEW')}
                        className="h-8 cursor-pointer gap-1 rounded-lg text-xs"
                      >
                        <Clock className="size-3.5" />
                        Đang xử lý
                      </Button>
                    )}
                    {detail.status !== 'RESOLVED' && (
                      <Button
                        type="button"
                        size="sm"
                        disabled={updatingStatus}
                        onClick={() => void handleAdminStatusChange('RESOLVED')}
                        className="h-8 cursor-pointer gap-1 rounded-lg bg-emerald-600 text-xs text-white hover:bg-emerald-700"
                      >
                        <CheckCircle2 className="size-3.5" />
                        Đã giải quyết
                      </Button>
                    )}
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={updatingStatus}
                      onClick={() => void handleAdminStatusChange('CLOSED')}
                      className="h-8 cursor-pointer gap-1 rounded-lg text-xs text-slate-600"
                    >
                      <XCircle className="size-3.5" />
                      Đóng
                    </Button>
                  </div>
                )}
              </div>

              {/* Danh sách tin nhắn */}
              <div className="flex-1 space-y-3 overflow-y-auto px-5 py-4">
                {detail.messages.map((msg) => {
                  const isMine = isAdmin
                    ? msg.senderRole === 'ADMIN'
                    : msg.senderRole === 'HEALTHCARE_FACILITY';
                  const senderLabel =
                    msg.senderRole === 'ADMIN'
                      ? 'Nền tảng FamiDoc'
                      : detail.facility?.facilityName || msg.senderName;
                  return (
                    <div
                      key={msg.id}
                      className={cn(
                        'flex flex-col',
                        isMine ? 'items-end' : 'items-start',
                      )}
                    >
                      <span className="mb-1 px-1 text-xs font-medium text-slate-500">
                        {senderLabel} · {formatDateTime(msg.createdAt)}
                      </span>
                      <div
                        className={cn(
                          'max-w-[80%] whitespace-pre-wrap rounded-2xl px-4 py-2.5 text-sm leading-relaxed',
                          isMine
                            ? 'rounded-br-sm bg-primary text-white'
                            : 'rounded-bl-sm border border-slate-200 bg-white text-slate-800',
                        )}
                      >
                        {msg.body}
                      </div>
                    </div>
                  );
                })}
                <div ref={messagesEndRef} />
              </div>

              {/* Ô nhập tin nhắn */}
              {isClosed ? (
                <div className="border-t border-slate-200 bg-white px-5 py-3.5 text-center text-sm text-slate-500">
                  {detail.status === 'RESOLVED'
                    ? 'Yêu cầu đã được giải quyết.'
                    : 'Yêu cầu đã đóng.'}
                </div>
              ) : (
                <form
                  onSubmit={(e) => void handleSendMessage(e)}
                  className="flex items-end gap-2.5 border-t border-slate-200 bg-white px-4 py-3"
                >
                  <Textarea
                    value={draftMessage}
                    onChange={(e) => setDraftMessage(e.target.value)}
                    onKeyDown={(e) => {
                      if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
                        e.preventDefault();
                        void handleSendMessage(e);
                      }
                    }}
                    placeholder="Nhập tin nhắn trao đổi..."
                    rows={2}
                    className="min-h-[44px] flex-1 resize-none rounded-xl text-sm"
                  />
                  <Button
                    type="submit"
                    disabled={sendingMessage || draftMessage.trim().length < 2}
                    className="h-10 cursor-pointer gap-1.5 rounded-xl px-4 text-sm font-semibold"
                  >
                    {sendingMessage ? (
                      <Loader2 className="size-4 animate-spin" />
                    ) : (
                      <Send className="size-4" />
                    )}
                    <span>Gửi</span>
                  </Button>
                </form>
              )}
            </>
          ) : null}
        </section>
      </div>

      {/* Dialog tạo yêu cầu mới (chỉ dành cho CSYT) */}
      {!isAdmin && (
        <Dialog open={createOpen} onOpenChange={setCreateOpen}>
          <DialogContent className="sm:max-w-lg">
            <DialogHeader>
              <DialogTitle>Gửi yêu cầu đến Nền tảng</DialogTitle>
            </DialogHeader>
            <form
              onSubmit={(e) => void handleCreateRequest(e)}
              className="space-y-4"
            >
              <div className="space-y-1.5">
                <Label htmlFor="facility-req-category">Danh mục</Label>
                <select
                  id="facility-req-category"
                  value={newCategory}
                  onChange={(e) =>
                    setNewCategory(e.target.value as FacilityRequestCategory)
                  }
                  className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-800 outline-none focus:border-primary"
                >
                  {FACILITY_REQUEST_CATEGORY_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="facility-req-subject">Tiêu đề</Label>
                <Input
                  id="facility-req-subject"
                  value={newSubject}
                  onChange={(e) => setNewSubject(e.target.value)}
                  placeholder="VD: Đối soát doanh thu kỳ tháng 11"
                  maxLength={160}
                  required
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="facility-req-message">Nội dung</Label>
                <Textarea
                  id="facility-req-message"
                  value={newMessage}
                  onChange={(e) => setNewMessage(e.target.value)}
                  placeholder="Mô tả nội dung cần Nền tảng hỗ trợ..."
                  rows={4}
                  maxLength={2000}
                  required
                />
              </div>

              <DialogFooter>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setCreateOpen(false)}
                  disabled={creating}
                >
                  Hủy
                </Button>
                <Button type="submit" disabled={creating}>
                  {creating ? (
                    <Loader2 className="mr-1.5 size-4 animate-spin" />
                  ) : null}
                  Gửi yêu cầu
                </Button>
              </DialogFooter>
            </form>
          </DialogContent>
        </Dialog>
      )}
    </div>
  );
}
