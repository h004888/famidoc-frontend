'use client';

import React, { FormEvent, useEffect, useRef, useState } from 'react';
import { ArrowLeft, Lock, Paperclip, Send } from 'lucide-react';
import { ChatAttachmentPreview } from '@/components/shared/chat-image-attachment';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  careChatApi,
  type CareConversationSummaryDto,
  type CareMessageDto,
} from '@/lib/api/care-chat.api';

export interface CareChatThreadProps {
  contractId: string;
  currentRole: 'FAMILY_REP' | 'DOCTOR';
  conversation: CareConversationSummaryDto;
  messages: CareMessageDto[];
  isLoading?: boolean;
  hasMore?: boolean;
  loadingMore?: boolean;
  onLoadMore?: () => Promise<void>;
  onSendMessage: (content: string) => Promise<void>;
  onUploadAttachment: (file: File, caption?: string) => Promise<void>;
  onBack?: () => void;
  headerActions?: React.ReactNode;
}

function formatMessageTime(iso: string): string {
  try {
    return new Date(iso).toLocaleTimeString('vi-VN', {
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '';
  }
}

export function CareChatThread({
  contractId,
  currentRole,
  conversation,
  messages,
  isLoading = false,
  hasMore = false,
  loadingMore = false,
  onLoadMore,
  onSendMessage,
  onUploadAttachment,
  onBack,
  headerActions,
}: CareChatThreadProps) {
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const bottomRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, contractId]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const trimmed = text.trim();
    if (!trimmed || sending || !conversation.canSend) return;
    setSending(true);
    setError(null);
    try {
      await onSendMessage(trimmed);
      setText('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể gửi tin nhắn.');
    } finally {
      setSending(false);
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !conversation.canSend) return;
    setSending(true);
    setError(null);
    try {
      await onUploadAttachment(file);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể tải tệp đính kèm.');
    } finally {
      setSending(false);
    }
  };

  const handleOpenAttachment = async (msg: CareMessageDto) => {
    try {
      const blob = await careChatApi.fetchAttachmentBlob(
        contractId,
        msg.id,
        conversation.conversationId ?? undefined,
      );
      const url = URL.createObjectURL(blob);
      window.open(url, '_blank', 'noopener,noreferrer');
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
    } catch {
      setError('Không thể tải tệp đính kèm.');
    }
  };

  const primaryTitle =
    currentRole === 'DOCTOR'
      ? conversation.careGroupName?.trim() || conversation.representativeName
      : conversation.doctorName?.trim() || 'Đang điều phối bác sĩ';

  const statusBadge =
    conversation.contractStatus === 'ACTIVE'
      ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
      : 'bg-slate-100 text-slate-600 border-slate-200';

  const readOnlyNotice =
    conversation.readOnlyReason === 'DOCTOR_REPLACED'
      ? 'Cuộc trò chuyện với bác sĩ cũ chỉ ở chế độ xem lại — không thể gửi tin nhắn mới.'
      : conversation.readOnlyReason === 'CONTRACT_ENDED'
        ? 'Gói chăm sóc đã kết thúc — bạn chỉ có thể xem lại lịch sử tin nhắn.'
        : conversation.readOnlyReason === 'AWAITING_DOCTOR'
          ? 'Gói chăm sóc đang chờ điều phối bác sĩ phụ trách.'
          : 'Gói chăm sóc chưa kích hoạt để gửi tin nhắn.';

  return (
    <div className="flex h-[calc(100dvh-13.5rem)] min-h-[480px] max-h-[760px] flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xs">
      {/* Header ngữ cảnh gói */}
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 bg-slate-50/70 px-4 py-3">
        <div className="flex min-w-0 items-start gap-2.5">
          {onBack && (
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={onBack}
              aria-label="Quay lại danh sách"
              className="mt-0.5 shrink-0 lg:hidden"
            >
              <ArrowLeft className="h-4 w-4" />
            </Button>
          )}
          <div className="flex min-w-0 items-center gap-3">
            {currentRole === 'FAMILY_REP' && (
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-primary/10 text-xs font-bold text-primary">
                BS
              </div>
            )}
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="truncate text-sm font-bold text-slate-900 sm:text-base">
                  {primaryTitle}
                </h2>
                {currentRole === 'DOCTOR' && conversation.contractStatus !== 'ACTIVE' && (
                  <span
                    className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-semibold ${statusBadge}`}
                  >
                    {conversation.contractStatus}
                  </span>
                )}
              </div>
              {currentRole === 'FAMILY_REP' ? (
                <p className="mt-0.5 truncate text-xs text-slate-500">
                  {[conversation.doctorSpecialty, conversation.packageName]
                    .filter(Boolean)
                    .join(' · ')}
                </p>
              ) : (
                <>
                  <p className="mt-0.5 text-xs text-slate-600">
                    Gói: <span className="font-medium text-slate-800">{conversation.packageName}</span>
                    {conversation.careGroupName && (
                      <>
                        {' · '}
                        Đại diện: <span className="font-medium">{conversation.representativeName}</span>
                      </>
                    )}
                  </p>
                  {conversation.members.length > 0 && (
                    <div className="mt-1.5 flex flex-wrap items-center gap-1">
                      <span className="text-[11px] text-slate-500">Thành viên gói:</span>
                      {conversation.members.map((m) => (
                        <span
                          key={m.id}
                          className="rounded-md bg-white px-1.5 py-0.5 text-[11px] font-medium text-slate-700 ring-1 ring-slate-200/80"
                        >
                          {m.fullName}
                        </span>
                      ))}
                    </div>
                  )}
                </>
              )}
            </div>
          </div>
        </div>
        {headerActions && <div className="flex shrink-0 flex-wrap items-center gap-2">{headerActions}</div>}
      </div>

      {/* Luồng tin nhắn */}
      <div className="min-h-0 flex-1 space-y-3 overflow-y-auto p-4">
        {hasMore && onLoadMore && (
          <div className="flex justify-center">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={loadingMore}
              onClick={() => void onLoadMore()}
              className="text-xs"
            >
              {loadingMore ? 'Đang tải...' : 'Xem tin nhắn cũ hơn'}
            </Button>
          </div>
        )}

        {isLoading ? (
          <p className="py-12 text-center text-sm text-slate-500">Đang tải cuộc hội thoại...</p>
        ) : messages.length === 0 ? (
          <p className="py-12 text-center text-xs text-slate-500">
            Chưa có tin nhắn nào trong gói này. Hãy bắt đầu trao đổi với{' '}
            {currentRole === 'DOCTOR' ? 'gia đình' : 'bác sĩ phụ trách'}.
          </p>
        ) : (
          messages.map((msg) => {
            if (msg.senderRole === 'SYSTEM') {
              return (
                <div key={msg.id} className="flex justify-center py-1">
                  <span className="rounded-full bg-slate-100 px-3 py-1 text-center text-[11px] font-medium text-slate-600">
                    {msg.content}
                  </span>
                </div>
              );
            }

            const isOwn = msg.senderRole === currentRole;
            return (
              <div
                key={msg.id}
                className={`flex flex-col ${isOwn ? 'items-end' : 'items-start'}`}
              >
                <span className="mb-1 text-[11px] text-slate-500">
                  {msg.senderName} · {formatMessageTime(msg.createdAt)}
                </span>
                <div
                  className={`max-w-[82%] rounded-2xl px-3.5 py-2 text-sm ${
                    isOwn
                      ? 'bg-primary text-primary-foreground'
                      : 'bg-slate-100 text-slate-900'
                  }`}
                >
                  {msg.content && <p className="whitespace-pre-wrap break-words">{msg.content}</p>}
                  {msg.attachmentName && (
                    <ChatAttachmentPreview
                      cacheKey={msg.id}
                      fileName={msg.attachmentName}
                      mimeType={msg.attachmentMimeType}
                      fetchBlob={() => careChatApi.fetchAttachmentBlob(contractId, msg.id)}
                      onOpenFallback={() => void handleOpenAttachment(msg)}
                    />
                  )}
                </div>
              </div>
            );
          })
        )}
        <div ref={bottomRef} />
      </div>

      {error && <p className="px-4 py-1 text-xs text-destructive">{error}</p>}

      {!conversation.canSend ? (
        <div className="flex items-center justify-center gap-2 border-t border-slate-100 bg-slate-50 px-4 py-3 text-xs font-medium text-slate-600">
          <Lock className="h-3.5 w-3.5 shrink-0 text-slate-500" />
          <span>{readOnlyNotice}</span>
        </div>
      ) : (
        <form onSubmit={(e) => void handleSubmit(e)} className="flex items-center gap-2 border-t p-3">
          <input
            ref={fileInputRef}
            type="file"
            accept="image/jpeg,image/png,application/pdf"
            className="hidden"
            onChange={(e) => void handleFileChange(e)}
          />
          <Button
            type="button"
            variant="outline"
            size="icon"
            disabled={sending}
            onClick={() => fileInputRef.current?.click()}
            aria-label="Đính kèm ảnh hoặc tài liệu"
          >
            <Paperclip className="h-4 w-4" />
          </Button>
          <Input
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder={
              currentRole === 'DOCTOR'
                ? 'Nhập tin nhắn tư vấn cho gia đình...'
                : 'Nhập tin nhắn cho bác sĩ...'
            }
            disabled={sending}
          />
          <Button type="submit" size="icon" disabled={sending || !text.trim()} aria-label="Gửi">
            <Send className="h-4 w-4" />
          </Button>
        </form>
      )}
    </div>
  );
}
