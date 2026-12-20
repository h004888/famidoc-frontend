'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { ExternalLink, Search, Video } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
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

function sortDoctorConversations(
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

export function DoctorMessagesView() {
  const searchParams = useSearchParams();
  const { isSseConnected, unreadByContractId, markContractRead, subscribeEvents } =
    useOptionalCareChatUnread();
  const markContractReadRef = useRef(markContractRead);
  useEffect(() => {
    markContractReadRef.current = markContractRead;
  }, [markContractRead]);

  const [conversations, setConversations] = useState<CareConversationSummaryDto[]>([]);
  const [selectedContractId, setSelectedContractId] = useState<string | null>(
    searchParams?.get('contractId') ?? null,
  );
  const [selectedConversationId, setSelectedConversationId] = useState<string | null>(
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
  const [mobileShowThread, setMobileShowThread] = useState(
    Boolean(searchParams?.get('contractId')),
  );

  const loadConversations = useCallback(async () => {
    setIsLoadingList(true);
    try {
      const items = await careChatApi.listConversations();
      setConversations(items);
      setSelectedContractId((prev) => {
        if (prev && items.some((c) => c.contractId === prev)) return prev;
        const firstVisible = items.find(
          (c) => !(c.contractStatus === 'CANCELLED' && !c.lastMessageAt),
        );
        return (firstVisible ?? items[0])?.contractId ?? null;
      });
    } finally {
      setIsLoadingList(false);
    }
  }, []);

  useEffect(() => {
    void loadConversations();
  }, [loadConversations]);

  useEffect(() => {
    const paramId = searchParams?.get('contractId');
    if (paramId) {
      setSelectedContractId(paramId);
      setMobileShowThread(true);
    }
  }, [searchParams]);

  useEffect(() => {
    if (!selectedContractId) {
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
        selectedContractId,
        selectedConversationId ? { conversationId: selectedConversationId } : undefined,
      )
      .then((page) => {
        if (!active) return;
        setActiveConversation(page.conversation);
        setMessages(page.items);
        setNextCursor(page.nextCursor);
        setHasMore(page.hasMore);
        const latestId = page.items[page.items.length - 1]?.id;
        void markContractReadRef.current(selectedContractId, latestId);
        setConversations((prev) =>
          prev.map((c) =>
            c.contractId === selectedContractId ? { ...c, unreadCount: 0 } : c,
          ),
        );
      })
      .finally(() => {
        if (active) setIsLoadingMessages(false);
      });

    return () => {
      active = false;
    };
  }, [selectedContractId]);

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
                  contractId === selectedContractId ? 0 : c.unreadCount + 1,
              }
            : c,
        );
        return [...updated].sort((a, b) => {
          const aTime = a.lastMessageAt ? new Date(a.lastMessageAt).getTime() : 0;
          const bTime = b.lastMessageAt ? new Date(b.lastMessageAt).getTime() : 0;
          return bTime - aTime;
        });
      });

      if (contractId === selectedContractId) {
        setMessages((prev) =>
          prev.some((m) => m.id === message.id) ? prev : [...prev, message],
        );
        void markContractReadRef.current(contractId, message.id);
      }
    });
  }, [selectedContractId, subscribeEvents]);

  // Fallback polling nhẹ 4s chỉ khi SSE chưa kết nối ổn định
  useEffect(() => {
    if (!selectedContractId || isSseConnected) return;
    const timer = setInterval(() => {
      void careChatApi
        .listMessages(selectedContractId)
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
  }, [selectedContractId, isSseConnected]);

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
      // Ở tab Tất cả, ẩn gói CANCELLED chưa từng có tin nhắn để tránh làm nhiễu hộp thư
      if (filter === 'ALL' && c.contractStatus === 'CANCELLED' && !c.lastMessageAt) {
        return false;
      }
      if (!q) return true;
      return [
        c.careGroupName,
        c.representativeName,
        c.packageName,
        c.contractNumber,
        ...c.members.map((m) => m.fullName),
      ]
        .filter(Boolean)
        .some((v) => String(v).toLowerCase().includes(q));
    });
    return sortDoctorConversations(matched, unreadByContractId, selectedContractId);
  }, [conversations, filter, search, unreadByContractId, selectedContractId]);

  const handleLoadMore = useCallback(async () => {
    if (!selectedContractId || !nextCursor || loadingMore) return;
    setLoadingMore(true);
    try {
      const page = await careChatApi.listMessages(selectedContractId, {
        cursor: nextCursor,
      });
      setMessages((prev) => {
        const ids = new Set(prev.map((m) => m.id));
        const older = page.items.filter((m) => !ids.has(m.id));
        return [...older, ...prev];
      });
      setNextCursor(page.nextCursor);
      setHasMore(page.hasMore);
    } finally {
      setLoadingMore(false);
    }
  }, [selectedContractId, nextCursor, loadingMore]);

  const handleSendMessage = useCallback(
    async (content: string) => {
      if (!selectedContractId) return;
      const created = await careChatApi.sendMessage(selectedContractId, content);
      setMessages((prev) =>
        prev.some((m) => m.id === created.id) ? prev : [...prev, created],
      );
    },
    [selectedContractId],
  );

  const handleUploadAttachment = useCallback(
    async (file: File, caption?: string) => {
      if (!selectedContractId) return;
      const created = await careChatApi.uploadAttachment(
        selectedContractId,
        file,
        caption,
      );
      setMessages((prev) =>
        prev.some((m) => m.id === created.id) ? prev : [...prev, created],
      );
    },
    [selectedContractId],
  );

  return (
    <div className="mx-auto w-full max-w-7xl space-y-4 px-4 py-6 sm:px-6 lg:px-8">
      <header>
        <h1 className="text-xl font-bold tracking-tight text-slate-900 sm:text-2xl">
          Tin nhắn gia đình
        </h1>
        <p className="text-xs text-slate-500 sm:text-sm">
          Mỗi gói chăm sóc là một luồng trao đổi độc lập, tách biệt thành viên và hồ sơ bệnh án.
        </p>
      </header>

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
                placeholder="Tìm gia đình, gói..."
                className="pl-8 text-xs"
              />
            </div>
            <div className="flex items-center gap-1 overflow-x-auto">
              {FILTER_TABS.map((tab) => (
                <button
                  key={tab.key}
                  type="button"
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
                const isSelected = selectedConversationId
                  ? conv.conversationId === selectedConversationId &&
                    conv.contractId === selectedContractId
                  : conv.contractId === selectedContractId;
                const unread = isSelected
                  ? 0
                  : (unreadByContractId[conv.contractId] ?? conv.unreadCount);
                return (
                  <button
                    key={convKey}
                    type="button"
                    data-testid={`doctor-chat-item-${conv.contractId}`}
                    onClick={() => {
                      setSelectedContractId(conv.contractId);
                      setSelectedConversationId(conv.conversationId ?? null);
                      setMobileShowThread(true);
                    }}
                    className={`flex w-full flex-col gap-1 px-3.5 py-3 text-left transition-colors ${
                      isSelected ? 'bg-primary/5' : 'hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate text-sm font-semibold text-slate-900">
                        {conv.careGroupName?.trim() || conv.representativeName}
                      </span>
                      <span className="shrink-0 text-[11px] text-slate-400">
                        {formatShortTime(conv.lastMessageAt)}
                      </span>
                    </div>
                    <p className="truncate text-[11px] font-medium text-slate-600">
                      {conv.careGroupName ? `${conv.representativeName} · ` : ''}
                      {conv.packageName}
                      {conv.members.length > 0
                        ? ` · ${conv.members.map((m) => m.fullName).join(', ')}`
                        : ''}
                    </p>
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate text-xs text-slate-500">
                        {conv.lastMessagePreview || 'Chưa có tin nhắn'}
                      </span>
                      <div className="flex shrink-0 items-center gap-1">
                        {conv.isReadOnly && (
                          <span className="rounded-full bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800">
                            Chỉ đọc (BS cũ)
                          </span>
                        )}
                        {conv.contractStatus !== 'ACTIVE' && (
                          <span className="rounded-full bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-600">
                            {conv.contractStatus}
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
              key={activeConversation.contractId}
              contractId={activeConversation.contractId}
              currentRole="DOCTOR"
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
                    <Link
                      href={`/doctor/families/${encodeURIComponent(activeConversation.contractId)}`}
                    >
                      <ExternalLink className="mr-1.5 h-3.5 w-3.5" />
                      Hồ sơ gia đình
                    </Link>
                  </Button>
                  <Button asChild variant="outline" size="sm" className="h-8 text-xs">
                    <Link href="/doctor/telemedicine">
                      <Video className="mr-1.5 h-3.5 w-3.5" />
                      Khám Video
                    </Link>
                  </Button>
                </>
              }
            />
          ) : (
            <div className="flex min-h-[520px] items-center justify-center rounded-2xl border border-slate-200 bg-white p-8 text-sm text-slate-500">
              Chọn một gói chăm sóc bên trái để xem và nhắn tin với gia đình.
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
