'use client';

import { FileText, ImageIcon, Paperclip, Stethoscope } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import type { TimelineEvent } from '@/lib/api/medical-books.api';
import {
  VisitPage,
  type VisitDetailSubTab,
  type VisitViewerRole,
} from './medical-book-visit-detail';

export function eventTypeToSubTab(type: TimelineEvent['type']): VisitDetailSubTab {
  if (type === 'PRESCRIPTION') return 'prescription';
  if (type === 'REFERRAL') return 'referral';
  return 'clinical';
}

function formatVnDateTime(iso: string): string {
  try {
    return new Intl.DateTimeFormat('vi-VN', {
      timeZone: 'Asia/Ho_Chi_Minh',
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

export function SharedEhrDetailModal({
  event,
  patientId,
  viewerRole = 'FAMILY_REP',
  hidePrescriptionCodes = false,
  busyId = '',
  onClose,
  onDownload,
  onDownloadAll,
  onViewImages,
}: {
  event: TimelineEvent | null;
  patientId: string;
  viewerRole?: VisitViewerRole;
  hidePrescriptionCodes?: boolean;
  busyId?: string;
  onClose: () => void;
  onDownload?: (id: string, name: string) => void;
  onDownloadAll?: (event: TimelineEvent) => void;
  onViewImages?: (event: TimelineEvent) => void;
}) {
  const encounterId = event?.link?.encounterId;
  const subTab = event ? eventTypeToSubTab(event.type) : 'clinical';
  const files = event ? event.attachments.filter((a) => a.downloadAvailable) : [];
  const hasImages = files.some((a) => a.isImage);

  return (
    <Dialog open={Boolean(event)} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[90vh] flex flex-col gap-0 overflow-hidden p-0 sm:max-w-4xl">
        {event && (
          <>
            <DialogHeader className="border-b border-slate-100 px-5 py-4">
              <DialogTitle className="flex items-center gap-2 text-base font-bold text-slate-900">
                <Stethoscope className="size-4 text-[#2E37A4]" aria-hidden />
                <span>{event.title}</span>
              </DialogTitle>
              <DialogDescription className="text-xs text-slate-600">
                {formatVnDateTime(event.occurredAt)}
                {event.actorName ? ` · Bác sĩ phụ trách: ${event.actorName}` : ''}
                {event.source === 'FAMILY_UPLOAD' ? ' · Gia đình tự thêm' : ''}
              </DialogDescription>
            </DialogHeader>

            <div className="flex-1 space-y-4 overflow-y-auto p-4 sm:p-6">
              {encounterId ? (
                <VisitPage
                  key={`${encounterId}-${subTab}`}
                  id={encounterId}
                  patientId={patientId}
                  initialSubTab={subTab}
                  viewerRole={viewerRole}
                  hidePrescriptionCodes={hidePrescriptionCodes}
                  inModal
                />
              ) : (
                event.summary && (
                  <p className="text-sm leading-relaxed text-slate-700">{event.summary}</p>
                )
              )}

              {files.length > 0 && (
                <div className="space-y-2 border-t border-slate-100 pt-3">
                  <p className="flex items-center gap-1.5 text-xs font-semibold text-slate-700">
                    <Paperclip className="size-3.5" aria-hidden />
                    <span>Tệp đính kèm ({files.length})</span>
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {files.map((file) => {
                      const FileIcon = file.isImage ? ImageIcon : FileText;
                      return (
                        <Button
                          key={file.id}
                          type="button"
                          size="sm"
                          variant="outline"
                          disabled={busyId === file.id}
                          onClick={() => onDownload?.(file.id, file.name)}
                          className="h-8 gap-1.5 text-xs"
                        >
                          <FileIcon className="size-3.5" aria-hidden />
                          <span className="max-w-[12rem] truncate">{file.name}</span>
                        </Button>
                      );
                    })}
                  </div>
                  {(onDownloadAll || (hasImages && onViewImages)) && (
                    <div className="flex flex-wrap gap-3 text-xs">
                      {onDownloadAll && (
                        <button
                          type="button"
                          disabled={busyId === `all-${event.id}`}
                          onClick={() => onDownloadAll(event)}
                          className="text-[#2E37A4] hover:underline disabled:opacity-50"
                        >
                          Tải tất cả tệp
                        </button>
                      )}
                      {hasImages && onViewImages && (
                        <button
                          type="button"
                          disabled={busyId === `img-${event.id}`}
                          onClick={() => onViewImages(event)}
                          className="text-[#2E37A4] hover:underline disabled:opacity-50"
                        >
                          Xem tất cả ảnh
                        </button>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>

            <DialogFooter className="border-t border-slate-100 bg-slate-50/70 px-5 py-3">
              <Button type="button" variant="outline" onClick={onClose}>
                Đóng
              </Button>
            </DialogFooter>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
