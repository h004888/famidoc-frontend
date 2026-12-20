'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { Calendar, Search, Users, Video } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useFamilySubscriptionGateState } from '@/components/layout/family-subscription-gate';
import {
  careChatApi,
  type CareConversationFilter,
  type CareConversationSummaryDto,
  type CareMessageDto,
} from '@/lib/api/care-chat.api';
import { useOptionalCareChatUnread } from '../context/care-chat-unread-context';
import { CareChatThread } from './care-chat-thread';

const FILTER_TABS: Array<{ key: CareConversationFilter; label: string }> = [
  { key: 'ALL', label: 'Tất cả' },
  { key: 'UNREAD', label: 'Chưa đọc' },
  { key: 'ACTIVE', label: 'Hiệu lực' },
  { key: 'EXPIRED', label: 'Hết hạn' },
];

function formatShortTime(iso: string | null): string {
  if (!iso) return '';
  try {
    return new Date(iso).toLocaleDateString('vi-VN', {
      day: '2-digit',
      month: '2-digit',
    });
  } catch {
    return '';
  }
}

function getEndedStatusLabel(status: string): string {
  if (status === 'EXPIRED') return 'Hết hạn';
  if (status === 'TERMINATED') return 'Đã chấm dứt';
  if (status === 'CANCELLED') return 'Đã hủy';
  return 'Chờ kích hoạt';
}

function sortFamilyConversations(
  items: CareConversationSummaryDto[],
  unreadMap: Record<string, number>,
  activeContractId: string | null,
): CareConversationSummaryDto[] {
  return [...items].sort((a, b) => {
    const aUnread =
      (a.contractId === activeContractId
        ? 0
        : (unreadMap[a.contractId] ?? a.unreadCount)) > 0
        ? 1
        : 0;
    const bUnread =
      (b.contractId === activeContractId
        ? 0
        : (unreadMap[b.contractId] ?? b.unreadCount)) > 0
        ? 1
        : 0;
    if (aUnread !== bUnread) return bUnread - aUnread;

    const aActive = a.contractStatus === 'ACTIVE' ? 1 : 0;
    const bActive = b.contractStatus === 'ACTIVE' ? 1 : 0;
    if (aActive !== bActive) return bActive - aActive;

    const aTime = a.lastMessageAt ? new Date(a.lastMessageAt).getTime() : 0;
    const bTime = b.lastMessageAt ? new Date(b.lastMessageAt).getTime() : 0;
    if (aTime !== bTime) return bTime - aTime;

    return new Date(b.startDate).getTime() - new Date(a.startDate).getTime();
  });
}

export function FamilyMessagesView() {
  const searchParams = useSearchParams();
  const { hasProvider, isLoadingGate, selectedContractId } =
    useFamilySubscriptionGateState();
  const { isSseConnected, unreadByContractId, markContractRead, subscribeEvents } =
    useOptionalCareChatUnread();
  const markContractReadRef = useRef(markContractRead);
  useEffect(() => {
    markContractReadRef.current = markContractRead;
  }, [markContractRead]);

  const urlContractId = searchParams?.get('contractId') ?? null;

  const [conversations, setConversations] = useState<CareConversationSummaryDto[]>([]);
  const [localContractId, setLocalContractId] = useState<string | null>(
    urlContractId ?? selectedContractId ?? null,
  );
  const [localConversationId, setLocalConversationId] = useState<string | null>(
    null,
  );
  const [filter, setFilter] = useState<CareConversationFilter>('ALL');
  const [search, setSearch] = useState('');
  const [activeConversation, setActiveConversation] =
    useState<CareConversationSummaryDto | null>(null);
  const [messages, setMessages] = useState<CareMessageDto[]>([]);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [hasMore, setHasMore] = useState(false);
  const [isLoadingList, setIsLoadingList] = useState(true);
  const [isLoadingMessages, setIsLoadingMessages] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [mobileShowThread, setMobileShowThread] = useState(
    Boolean(urlContractId),
  );

  useEffect(() => {
    if (urlContractId) {
      setLocalContractId(urlContractId);
      setMobileShowThread(true);
    }
  }, [urlContractId]);

  useEffect(() => {
    if (!urlContractId && selectedContractId) {
      setLocalContractId(selectedContractId);
    }
  }, [urlContractId, selectedContractId]);

  useEffect(() => {
    let active = true;
    setIsLoadingList(true);
    careChatApi
      .listConversations()
      .then((items) => {
        if (!active) return;
        setConversations(items);
        const firstVisible = items.find(
          (c) => !(c.contractStatus === 'CANCELLED' && !c.lastMessageAt),
        );
        const target =
          (urlContractId &&
            items.find((c) => c.contractId === urlContractId && !c.isReadOnly)) ||
          (selectedContractId &&
            items.find((c) => c.contractId === selectedContractId && !c.isReadOnly)) ||
          firstVisible ||
          items[0] ||
          null;
        setLocalContractId((prev) => {
          if (prev && items.some((c) => c.contractId === prev)) return prev;
          return target?.contractId ?? null;
        });
        setLocalConversationId((prev) => {
          if (prev && items.some((c) => c.conversationId === prev)) return prev;
          return target?.conversationId ?? null;
        });
        setLoadError(null);
      })
      .catch((err: unknown) => {
        if (!active) return;
        setLoadError(
          err instanceof Error ? err.message : 'Không thể tải danh sách cuộc hội thoại.',
        );
      })
      .finally(() => {
        if (active) setIsLoadingList(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const effectiveContractId = useMemo(() => {
    if (localContractId) return localContractId;
    if (urlContractId) return urlContractId;
    if (selectedContractId) return selectedContractId;
    return conversations[0]?.contractId ?? null;
  }, [localContractId, urlContractId, selectedContractId, conversations]);

  useEffect(() => {
    if (hasProvider && isLoadingGate) return;
    if (!effectiveContractId) {
      setActiveConversation(null);
      setMessages([]);
      return;
    }

    let active = true;
    setMessages([]);
    setNextCursor(null);
    setHasMore(false);
    setIsLoadingMessages(true);

    careChatApi
      .listMessages(
        effectiveContractId,
        localConversationId ? { conversationId: localConversationId } : undefined,
      )
      .then((page) => {
        if (!active) return;
        setActiveConversation(page.conversation);
        setMessages(page.items);
        setNextCursor(page.nextCursor);
        setHasMore(page.hasMore);
        setLoadError(null);
        const latestId = page.items[page.items.length - 1]?.id;
        void markContractReadRef.current(effectiveContractId, latestId);
        setConversations((prev) =>
          prev.map((c) =>
            (localConversationId
              ? c.conversationId === localConversationId
              : c.contractId === effectiveContractId)
              ? { ...c, unreadCount: 0 }
              : c,
          ),
        );
      })
      .catch((err: unknown) => {
        if (!active) return;
        setLoadError(
          err instanceof Error ? err.message : 'Không thể tải nội dung trò chuyện.',
        );
      })
      .finally(() => {
        if (active) setIsLoadingMessages(false);
      });

    return () => {
      active = false;
    };
  }, [effectiveContractId, localConversationId, hasProvider, isLoadingGate]);

  useEffect(() => {
    return subscribeEvents((event) => {
      if (event.type !== 'care_message_created' && event.type !== 'care_system_event') {
        return;
      }
      const { contractId, message } = event.data;
      const preview =
        message.content ||
        (message.attachmentName ? `[Tệp] ${message.attachmentName}` : 'Tin nhắn mới');

      setConversations((prev) => {
        const updated = prev.map((c) =>
          c.contractId === contractId
            ? {
                ...c,
                lastMessageAt: message.createdAt,
                lastMessagePreview: preview,
                unreadCount:
                  contractId === effectiveContractId ? 0 : c.unreadCount + 1,
              }
            : c,
        );
        return [...updated].sort((a, b) => {
          const aTime = a.lastMessageAt ? new Date(a.lastMessageAt).getTime() : 0;
          const bTime = b.lastMessageAt ? new Date(b.lastMessageAt).getTime() : 0;
          return bTime - aTime;
        });
      });

      if (contractId === effectiveContractId) {
        setMessages((prev) => {
          if (prev.some((m) => m.id === message.id)) return prev;
          return [...prev, message];
        });
        void markContractReadRef.current(effectiveContractId, message.id);
      }
    });
  }, [effectiveContractId, subscribeEvents]);

  // Fallback polling nhẹ 4s chỉ khi SSE chưa kết nối ổn định
  useEffect(() => {
    if (!effectiveContractId || isSseConnected) return;
    const timer = setInterval(() => {
      void careChatApi
        .listMessages(effectiveContractId)
        .then((page) => {
          setMessages((prev) => {
            if (page.items.length === 0) return prev;
            const existingIds = new Set(prev.map((m) => m.id));
            const newOnes = page.items.filter((m) => !existingIds.has(m.id));
            return newOnes.length > 0 ? [...prev, ...newOnes] : prev;
          });
        })
        .catch(() => {});
    }, 4_000);
    return () => clearInterval(timer);
  }, [effectiveContractId, isSseConnected]);

  const filteredConversations = useMemo(() => {
    const q = search.trim().toLowerCase();
    const matched = conversations.filter((c) => {
      const liveUnread = unreadByContractId[c.contractId] ?? c.unreadCount;
      if (filter === 'UNREAD' && liveUnread <= 0) return false;
      if (filter === 'ACTIVE' && c.contractStatus !== 'ACTIVE') return false;
      if (
        filter === 'EXPIRED' &&
        !['EXPIRED', 'TERMINATED', 'CANCELLED'].includes(c.contractStatus)
      ) {
        return false;
      }
      if (filter === 'ALL' && c.contractStatus === 'CANCELLED' && !c.lastMessageAt) {
        return false;
      }
      if (!q) return true;
      return [
        c.careGroupName,
        c.doctorName,
        c.packageName,
        ...c.members.map((m) => m.fullName),
      ]
        .filter(Boolean)
        .some((v) => String(v).toLowerCase().includes(q));
    });
    return sortFamilyConversations(matched, unreadByContractId, effectiveContractId);
  }, [conversations, filter, search, unreadByContractId, effectiveContractId]);

  const handleLoadMore = useCallback(async () => {
    if (!effectiveContractId || !nextCursor || loadingMore) return;
    setLoadingMore(true);
    try {
      const page = await careChatApi.listMessages(effectiveContractId, {
        cursor: nextCursor,
      });
      setMessages((prev) => {
        const existingIds = new Set(prev.map((m) => m.id));
        const older = page.items.filter((m) => !existingIds.has(m.id));
        return [...older, ...prev];
      });
      setNextCursor(page.nextCursor);
      setHasMore(page.hasMore);
    } finally {
      setLoadingMore(false);
    }
  }, [effectiveContractId, nextCursor, loadingMore]);

  const handleSendMessage = useCallback(
    async (content: string) => {
      if (!effectiveContractId) return;
      const created = await careChatApi.sendMessage(
        effectiveContractId,
        content,
        localConversationId ?? undefined,
      );
      setMessages((prev) =>
        prev.some((m) => m.id === created.id) ? prev : [...prev, created],
      );
    },
    [effectiveContractId, localConversationId],
  );

  const handleUploadAttachment = useCallback(
    async (file: File, caption?: string) => {
      if (!effectiveContractId) return;
      const created = await careChatApi.uploadAttachment(
        effectiveContractId,
        file,
        caption,
        localConversationId ?? undefined,
      );
      setMessages((prev) =>
        prev.some((m) => m.id === created.id) ? prev : [...prev, created],
      );
    },
    [effectiveContractId, localConversationId],
  );

  return (
    <div className="mx-auto w-full max-w-7xl space-y-4 px-4 py-6 sm:px-6 lg:px-8">
      <header>
        <h1 className="text-xl font-bold tracking-tight text-slate-900 sm:text-2xl">
          Nhắn tin bác sĩ
        </h1>
        <p className="text-xs text-slate-500 sm:text-sm">
          Trao đổi trực tiếp với bác sĩ phụ trách và xem lại lịch sử theo từng gói chăm sóc.
        </p>
      </header>

      {loadError && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {loadError}
        </div>
      )}

      {!isLoadingList && conversations.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center">
          <p className="text-sm font-medium text-slate-800">
            Chưa có gói chăm sóc nào để nhắn tin.
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Khi gia đình đăng ký gói chăm sóc, kênh trao đổi riêng với bác sĩ của gói sẽ xuất hiện tại đây.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-[340px_1fr]">
          {/* Cột trái: Danh sách hội thoại theo từng gói */}
          <aside
            className={`flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xs lg:h-[calc(100dvh-13.5rem)] lg:min-h-[480px] lg:max-h-[760px] ${
              mobileShowThread ? 'hidden lg:flex' : 'flex'
            }`}
          >
            <div className="space-y-2.5 border-b border-slate-100 p-3">
              <div className="relative">
                <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-slate-400" />
                <Input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Tìm bác sĩ, gói chăm sóc..."
                  aria-label="Tìm bác sĩ, gói chăm sóc"
                  className="pl-8 text-xs"
                />
              </div>
              <div className="flex items-center gap-1 overflow-x-auto">
                {FILTER_TABS.map((tab) => (
                  <button
                    key={tab.key}
                    type="button"
                    data-testid={`family-chat-filter-${tab.key}`}
                    onClick={() => setFilter(tab.key)}
                    className={`whitespace-nowrap rounded-lg px-2 py-1 text-[11px] font-medium transition-colors ${
                      filter === tab.key
                        ? 'bg-primary text-primary-foreground'
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200/70'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="min-h-0 flex-1 divide-y divide-slate-100 overflow-y-auto">
              {isLoadingList ? (
                <p className="p-6 text-center text-xs text-slate-500">Đang tải danh sách...</p>
              ) : filteredConversations.length === 0 ? (
                <p className="p-6 text-center text-xs text-slate-500">
                  Không có cuộc hội thoại phù hợp.
                </p>
              ) : (
                filteredConversations.map((conv) => {
                  const convKey = `${conv.contractId}-${conv.conversationId ?? 'default'}`;
                  const isSelected = localConversationId
                    ? conv.conversationId === localConversationId &&
                      conv.contractId === effectiveContractId
                    : conv.contractId === effectiveContractId;
                  const unread = isSelected
                    ? 0
                    : (unreadByContractId[conv.contractId] ?? conv.unreadCount);
                  return (
                    <button
                      key={convKey}
                      type="button"
                      data-testid={`family-chat-item-${conv.contractId}`}
                      data-conversation-id={conv.conversationId ?? undefined}
                      onClick={() => {
                        setLocalContractId(conv.contractId);
                        setLocalConversationId(conv.conversationId ?? null);
                        setMobileShowThread(true);
                      }}
                      className={`flex w-full flex-col gap-1 px-3.5 py-3 text-left transition-colors ${
                        isSelected ? 'bg-primary/5' : 'hover:bg-slate-50'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="truncate text-sm font-semibold text-slate-900">
                          {conv.careGroupName?.trim() || conv.packageName}
                        </span>
                        <span className="shrink-0 text-[11px] text-slate-400">
                          {formatShortTime(conv.lastMessageAt)}
                        </span>
                      </div>
                      <p className="truncate text-[11px] font-medium text-slate-600">
                        {conv.doctorName?.trim() || 'Đang điều phối bác sĩ'} · {conv.packageName}
                      </p>
                      <div className="flex items-center justify-between gap-2">
                        <span className="truncate text-xs text-slate-500">
                          {conv.lastMessagePreview || 'Chưa có tin nhắn'}
                        </span>
                        <div className="flex shrink-0 items-center gap-1">
                          {conv.isReadOnly && (
                            <span
                              className="rounded-full bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800"
                              data-testid="chat-readonly-badge"
                            >
                              Chỉ đọc (BS cũ)
                            </span>
                          )}
                          {conv.contractStatus !== 'ACTIVE' && (
                            <span className="rounded-full bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-600">
                              {getEndedStatusLabel(conv.contractStatus)}
                            </span>
                          )}
                          {unread > 0 && (
                            <span className="rounded-full bg-rose-600 px-1.5 py-0.5 text-[10px] font-bold text-white">
                              {unread > 99 ? '99+' : unread}
                            </span>
                          )}
                        </div>
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          </aside>

          {/* Cột phải: Khung chat chi tiết */}
          <section className={mobileShowThread ? 'block' : 'hidden lg:block'}>
            {activeConversation ? (
              <CareChatThread
                key={activeConversation.conversationId ?? activeConversation.contractId}
                contractId={activeConversation.contractId}
                currentRole="FAMILY_REP"
                conversation={activeConversation}
                messages={messages}
                isLoading={isLoadingMessages}
                hasMore={hasMore}
                loadingMore={loadingMore}
                onLoadMore={handleLoadMore}
                onSendMessage={handleSendMessage}
                onUploadAttachment={handleUploadAttachment}
                onBack={() => setMobileShowThread(false)}
                headerActions={
                  <>
                    <Button asChild variant="outline" size="sm" className="h-8 text-xs">
                      <Link href={`/family/members?contractId=${encodeURIComponent(activeConversation.contractId)}`}>
                        <Users className="mr-1.5 h-3.5 w-3.5" />
                        Thành viên
                      </Link>
                    </Button>
                    <Button asChild variant="outline" size="sm" className="h-8 text-xs">
                      <Link href={`/family/appointments?contractId=${encodeURIComponent(activeConversation.contractId)}`}>
                        <Calendar className="mr-1.5 h-3.5 w-3.5" />
                        Đặt lịch
                      </Link>
                    </Button>
                    <Button asChild variant="outline" size="sm" className="h-8 text-xs">
                      <Link href={`/family/telemedicine?contractId=${encodeURIComponent(activeConversation.contractId)}`}>
                        <Video className="mr-1.5 h-3.5 w-3.5" />
                        Khám Video
                      </Link>
                    </Button>
                  </>
                }
              />
            ) : (
              <div className="flex min-h-[520px] items-center justify-center rounded-2xl border border-slate-200 bg-white p-8 text-sm text-slate-500">
                {isLoadingMessages
                  ? 'Đang tải cuộc hội thoại...'
                  : 'Chọn một gói chăm sóc bên trái để xem và nhắn tin với bác sĩ.'}
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
