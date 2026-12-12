'use client';

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { MessageCircle } from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '@/features/auth/context/auth-context';
import { careChatApi, type CareChatSseEvent } from '@/lib/api/care-chat.api';

type SseListener = (event: CareChatSseEvent) => void;

export interface CareChatUnreadContextValue {
  hasProvider: boolean;
  isSseConnected: boolean;
  totalUnread: number;
  unreadByContractId: Record<string, number>;
  refreshUnreadSummary: () => Promise<void>;
  markContractRead: (contractId: string, lastReadMessageId?: string) => Promise<void>;
  subscribeEvents: (listener: SseListener) => () => void;
}

const DEFAULT_CONTEXT: CareChatUnreadContextValue = {
  hasProvider: false,
  isSseConnected: false,
  totalUnread: 0,
  unreadByContractId: {},
  refreshUnreadSummary: async () => {},
  markContractRead: async () => {},
  subscribeEvents: () => () => {},
};

const CareChatUnreadContext = createContext<CareChatUnreadContextValue>(DEFAULT_CONTEXT);

export function CareChatUnreadProvider({ children }: { children: React.ReactNode }) {
  const { isAuthenticated, role, user } = useAuth();
  const pathname = usePathname() || '';
  const router = useRouter();
  const pathnameRef = useRef(pathname);
  useEffect(() => {
    pathnameRef.current = pathname;
  }, [pathname]);
  const [unreadByContractId, setUnreadByContractId] = useState<Record<string, number>>({});
  const [isSseConnected, setIsSseConnected] = useState(false);
  const listenersRef = useRef<Set<SseListener>>(new Set());

  const isChatEligible =
    isAuthenticated && (role === 'FAMILY' || role === 'PATIENT' || role === 'DOCTOR');

  const refreshUnreadSummary = useCallback(async () => {
    if (!isChatEligible) {
      setUnreadByContractId({});
      return;
    }
    try {
      const summary = await careChatApi.getUnreadSummary();
      setUnreadByContractId(summary.unreadByContractId ?? {});
    } catch {
      // Giữ nguyên state hiện tại nếu tạm mất kết nối
    }
  }, [isChatEligible]);

  const markContractRead = useCallback(
    async (contractId: string, lastReadMessageId?: string) => {
      setUnreadByContractId((prev) => {
        if (!prev[contractId]) return prev;
        const next = { ...prev };
        delete next[contractId];
        return next;
      });
      try {
        await careChatApi.markAsRead(contractId, lastReadMessageId);
      } catch {
        // Sẽ đồng bộ lại qua refreshUnreadSummary
      }
    },
    [],
  );

  const subscribeEvents = useCallback((listener: SseListener) => {
    listenersRef.current.add(listener);
    return () => {
      listenersRef.current.delete(listener);
    };
  }, []);

  useEffect(() => {
    if (!isChatEligible) {
      setUnreadByContractId({});
      setIsSseConnected(false);
      return;
    }

    void refreshUnreadSummary();

    const unsubscribe = careChatApi.subscribeStream(
      (event) => {
        if (event.type === 'care_message_created' || event.type === 'care_system_event') {
          const isOwnMessage =
            event.data.message.senderUserId &&
            user?.id &&
            event.data.message.senderUserId === user.id;
          if (!isOwnMessage) {
            setUnreadByContractId((prev) => ({
              ...prev,
              [event.data.contractId]: (prev[event.data.contractId] ?? 0) + 1,
            }));

            const currentPath = pathnameRef.current;
            const isOnMessagesPage =
              currentPath.startsWith('/family/messages') ||
              currentPath.startsWith('/doctor/messages');
            if (event.type === 'care_message_created' && !isOnMessagesPage) {
              const targetBase = role === 'DOCTOR' ? '/doctor/messages' : '/family/messages';
              const targetHref = `${targetBase}?contractId=${encodeURIComponent(event.data.contractId)}`;
              const previewText =
                event.data.message.content ||
                event.data.message.attachmentName ||
                'Đã gửi một tệp đính kèm';
              toast.custom((toastId) => (
                <div className="flex w-[360px] max-w-[calc(100vw-2rem)] items-center gap-3 rounded-xl border border-primary/20 bg-white p-3.5 shadow-lg">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary">
                    <MessageCircle className="h-4 w-4" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold text-slate-900">
                      Tin nhắn mới từ {event.data.message.senderName}
                    </p>
                    <p className="mt-0.5 line-clamp-2 text-xs text-slate-600">
                      {previewText}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      toast.dismiss(toastId);
                      router.push(targetHref);
                    }}
                    className="shrink-0 cursor-pointer rounded-lg bg-primary px-3 py-1.5 text-xs font-semibold text-primary-foreground transition-colors hover:bg-primary/90"
                  >
                    Xem
                  </button>
                </div>
              ));
            }
          }
        } else if (event.type === 'care_conversation_read') {
          setUnreadByContractId((prev) => {
            if (!prev[event.data.contractId]) return prev;
            const next = { ...prev };
            delete next[event.data.contractId];
            return next;
          });
        }

        for (const listener of listenersRef.current) {
          listener(event);
        }
      },
      {
        onReconnect: () => {
          void refreshUnreadSummary();
        },
        onStatusChange: (connected) => {
          setIsSseConnected(connected);
        },
      },
    );

    return unsubscribe;
  }, [isChatEligible, refreshUnreadSummary, role, router, user?.id]);

  // Fallback nhẹ cho badge unread nếu proxy/mạng tạm làm gián đoạn SSE
  useEffect(() => {
    if (!isChatEligible || isSseConnected) return;
    const timer = setInterval(() => {
      void refreshUnreadSummary();
    }, 10_000);
    return () => clearInterval(timer);
  }, [isChatEligible, isSseConnected, refreshUnreadSummary]);

  const totalUnread = useMemo(
    () => Object.values(unreadByContractId).reduce((sum, n) => sum + n, 0),
    [unreadByContractId],
  );

  const value = useMemo<CareChatUnreadContextValue>(
    () => ({
      hasProvider: true,
      isSseConnected,
      totalUnread,
      unreadByContractId,
      refreshUnreadSummary,
      markContractRead,
      subscribeEvents,
    }),
    [
      isSseConnected,
      totalUnread,
      unreadByContractId,
      refreshUnreadSummary,
      markContractRead,
      subscribeEvents,
    ],
  );

  return (
    <CareChatUnreadContext.Provider value={value}>
      {children}
    </CareChatUnreadContext.Provider>
  );
}

export function useOptionalCareChatUnread(): CareChatUnreadContextValue {
  return useContext(CareChatUnreadContext);
}
