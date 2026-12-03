'use client';

import { useCallback, useState } from 'react';
import { FileText } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { medicalBooksApi, type BookDocument } from '@/lib/api/medical-books.api';
import { prescriptionErrorMessage } from '@/lib/api/prescriptions.api';
import { BookDocumentUpload } from './book-document-upload';
import { downloadBookDocument } from './download-book-document';
import {
  dateLabel,
  paper,
  QueryStatus,
  useBookQuery,
} from './medical-book.utils';

export function MemberDocuments({
  familyId,
  patientId,
  setPending,
}: {
  familyId: string;
  patientId: string;
  setPending: (value: boolean) => void;
}) {
  const [downloading, setDownloading] = useState('');
  const [downloadError, setDownloadError] = useState('');
  const request = useCallback(
    (signal: AbortSignal) =>
      medicalBooksApi.documents(familyId, patientId, signal),
    [familyId, patientId],
  );
  const query = useBookQuery(request);

  async function download(record: BookDocument) {
    setDownloading(record.id);
    setDownloadError('');
    try {
      await downloadBookDocument(
        familyId,
        patientId,
        record.id,
        record.documentName,
      );
    } catch (error) {
      setDownloadError(
        prescriptionErrorMessage(error, 'Chưa tải được tệp. Vui lòng thử lại.'),
      );
    } finally {
      setDownloading('');
    }
  }

  return (
    <div className={`${paper} space-y-4 p-4 sm:p-5`}>
      <BookDocumentUpload
        familyId={familyId}
        patientId={patientId}
        onUploaded={query.reload}
        setPending={setPending}
      />
      {!query.data && (
        <QueryStatus
          error={query.error}
          retry={query.reload}
          label="Đang tải tài liệu…"
        />
      )}
      {query.data?.length === 0 && (
        <p className="p-2 text-sm text-slate-600">
          Chưa có tài liệu y tế do gia đình cung cấp.
        </p>
      )}
      {downloadError && (
        <p role="alert" className="text-sm text-red-800">
          {downloadError}
        </p>
      )}
      <ul className="divide-y divide-slate-100">
        {query.data?.map((document) => {
          const href =
            document.fileUrl &&
            URL.canParse(document.fileUrl) &&
            ['https:', 'http:'].includes(new URL(document.fileUrl).protocol)
              ? document.fileUrl
              : null;
          return (
            <li
              key={document.id}
              className="flex flex-wrap items-center justify-between gap-3 py-3 text-sm"
            >
              <div className="flex min-w-0 items-center gap-2">
                <FileText
                  size={18}
                  className="shrink-0 text-primary"
                  aria-hidden="true"
                />
                <span className="break-words font-medium">
                  {document.documentName}
                </span>
              </div>
              <div className="flex items-center gap-4 text-xs text-slate-600">
                {dateLabel(document.recordedDate)}
                {document.downloadAvailable && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    aria-label={`Tải tài liệu ${document.documentName}`}
                    disabled={Boolean(downloading)}
                    onClick={() => download(document)}
                  >
                    {downloading === document.id ? 'Đang tải…' : 'Tải tệp'}
                  </Button>
                )}
                {href && (
                  <a
                    href={href}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label={`Mở tài liệu ${document.documentName}`}
                    className="font-semibold text-primary underline underline-offset-4"
                  >
                    Mở tài liệu
                  </a>
                )}
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
