'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { Calendar, Users, Video } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useFamilySubscriptionGateState } from '@/components/layout/family-subscription-gate';
import {
  careChatApi,
  type CareConversationSummaryDto,
  type CareMessageDto,
} from '@/lib/api/care-chat.api';
import { useOptionalCareChatUnread } from '../context/care-chat-unread-context';
import { CareChatThread } from './care-chat-thread';

export function FamilyMessagesView() {
  const searchParams = useSearchParams();
  const { hasProvider, isLoadingGate, selectedContractId } =
    useFamilySubscriptionGateState();
  const { isSseConnected, markContractRead, subscribeEvents } = useOptionalCareChatUnread();
  const markContractReadRef = useRef(markContractRead);
  useEffect(() => {
    markContractReadRef.current = markContractRead;
  }, [markContractRead]);

  const [conversations, setConversations] = useState<CareConversationSummaryDto[]>([]);
  const [activeConversation, setActiveConversation] =
    useState<CareConversationSummaryDto | null>(null);
  const [messages, setMessages] = useState<CareMessageDto[]>([]);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [hasMore, setHasMore] = useState(false);
  const [isLoadingList, setIsLoadingList] = useState(true);
  const [isLoadingMessages, setIsLoadingMessages] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  const urlContractId = searchParams?.get('contractId') ?? null;

  useEffect(() => {
    let active = true;
    setIsLoadingList(true);
    careChatApi
      .listConversations()
      .then((items) => {
        if (!active) return;
        setConversations(items);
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
    if (urlContractId) return urlContractId;
    if (selectedContractId) return selectedContractId;
    return conversations[0]?.contractId ?? null;
  }, [urlContractId, selectedContractId, conversations]);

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
      .listMessages(effectiveContractId)
      .then((page) => {
        if (!active) return;
        setActiveConversation(page.conversation);
        setMessages(page.items);
        setNextCursor(page.nextCursor);
        setHasMore(page.hasMore);
        setLoadError(null);
        const latestId = page.items[page.items.length - 1]?.id;
        void markContractReadRef.current(effectiveContractId, latestId);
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
  }, [effectiveContractId, hasProvider, isLoadingGate]);

  useEffect(() => {
    return subscribeEvents((event) => {
      if (event.type !== 'care_message_created' && event.type !== 'care_system_event') {
        return;
      }
      if (event.data.contractId !== effectiveContractId) return;
      const incoming = event.data.message;
      setMessages((prev) => {
        if (prev.some((m) => m.id === incoming.id)) return prev;
        return [...prev, incoming];
      });
      void markContractReadRef.current(effectiveContractId, incoming.id);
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
      const created = await careChatApi.sendMessage(effectiveContractId, content);
      setMessages((prev) =>
        prev.some((m) => m.id === created.id) ? prev : [...prev, created],
      );
    },
    [effectiveContractId],
  );

  const handleUploadAttachment = useCallback(
    async (file: File, caption?: string) => {
      if (!effectiveContractId) return;
      const created = await careChatApi.uploadAttachment(
        effectiveContractId,
        file,
        caption,
      );
      setMessages((prev) =>
        prev.some((m) => m.id === created.id) ? prev : [...prev, created],
      );
    },
    [effectiveContractId],
  );

  return (
    <div className="mx-auto w-full max-w-5xl space-y-4 px-4 py-6 sm:px-6 lg:px-8">
      <header>
        <h1 className="text-xl font-bold tracking-tight text-slate-900 sm:text-2xl">
          Nhắn tin bác sĩ
        </h1>
        <p className="text-xs text-slate-500 sm:text-sm">
          Trao đổi trực tiếp với bác sĩ phụ trách theo đúng gói chăm sóc đang chọn.
        </p>
      </header>

      {loadError && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {loadError}
        </div>
      )}

      {!isLoadingList && !effectiveContractId ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center">
          <p className="text-sm font-medium text-slate-800">
            Chưa có gói chăm sóc nào để nhắn tin.
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Khi gia đình đăng ký gói chăm sóc, kênh trao đổi riêng với bác sĩ của gói sẽ xuất hiện tại đây.
          </p>
        </div>
      ) : activeConversation ? (
        <CareChatThread
          key={activeConversation.contractId}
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
        <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
          Đang tải cuộc hội thoại...
        </div>
      )}
    </div>
  );
}
