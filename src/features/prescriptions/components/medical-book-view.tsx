'use client';

import { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  BookOpen,
  CalendarDays,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Download,
  FileText,
  Home,
  Info,
  Lock,
  Pill,
  QrCode,
  ShieldCheck,
  Users,
} from 'lucide-react';
import { DashboardPageShell } from '@/components/shared';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  BachMaiPrescriptionSheet,
  type BachMaiPrescriptionSheetProps,
} from '@/features/doctor-encounters/components/bach-mai-prescription-sheet';
import { downloadBookDocument } from './download-book-document';
import { exportBachMaiPrescriptionPng } from './export-bach-mai-prescription-png';
import { HealthTimeline } from './health-timeline';
import {
  medicalBooksApi,
  type BookDocument,
  type BookFamily,
  type BookMember,
  type BookVisit,
  type BookVisitDetail,
} from '@/lib/api/medical-books.api';
import {
  prescriptionErrorMessage,
  prescriptionsApi,
} from '@/lib/api/prescriptions.api';
import { BookDocumentUpload } from './book-document-upload';
import { PrescriptionContextSummary } from './prescription-context-summary';
import { NationalPrescriptionDialog } from './national-prescription-dialog';
import { PrescriptionValidityNotice } from './prescription-validity-notice';
import { buildNationalPrescriptionPayload } from '@/lib/national-prescription';

const dateFormat = new Intl.DateTimeFormat('vi-VN', {
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  timeZone: 'UTC',
});
const confirmationFormat = new Intl.DateTimeFormat('vi-VN', {
  dateStyle: 'short',
  timeStyle: 'short',
  timeZone: 'Asia/Ho_Chi_Minh',
});
const visitTypes: Record<string, string> = {
  HOME_VISIT: 'Tại nhà',
  TELEHEALTH: 'Từ xa',
  FACILITY_VISIT: 'Tại cơ sở y tế',
};
const relations: Record<string, string> = {
  SELF: 'Đại diện',
  SPOUSE: 'Vợ / chồng',
  CHILD: 'Con',
  PARENT: 'Cha / mẹ',
  RELATIVE: 'Người thân',
  OTHER: 'Thành viên',
};
const progressionConfig: Record<
  string,
  { label: string; className: string }
> = {
  IMPROVED: {
    label: 'Cải thiện',
    className: 'border-emerald-200 bg-emerald-50 text-emerald-800',
  },
  STABLE: {
    label: 'Ổn định',
    className: 'border-sky-200 bg-sky-50 text-sky-800',
  },
  WORSENED: {
    label: 'Nặng hơn',
    className: 'border-rose-200 bg-rose-50 text-rose-800',
  },
};
const homeMedSources: Record<string, string> = {
  FAMIDOC_PRESCRIPTION: 'Đơn Famidoc',
  OTHER_FACILITY: 'Cơ sở khác',
  SELF_PURCHASED: 'Tự mua',
  SUPPLEMENT: 'Thực phẩm bổ sung',
};
const homeMedAssessments: Record<
  string,
  { label: string; className: string }
> = {
  CONTINUE: {
    label: 'Tiếp tục',
    className: 'border-emerald-200 bg-emerald-50 text-emerald-800',
  },
  ADJUST: {
    label: 'Điều chỉnh',
    className: 'border-amber-200 bg-amber-50 text-amber-800',
  },
  STOP: {
    label: 'Ngưng',
    className: 'border-rose-200 bg-rose-50 text-rose-800',
  },
  CHECK: {
    label: 'Kiểm tra',
    className: 'border-blue-200 bg-blue-50 text-blue-800',
  },
};
const paper = 'min-w-0 rounded-2xl border border-slate-200/80 bg-white shadow-xs';
const choice =
  'w-full rounded-xl border border-transparent px-3 py-2.5 text-left transition-colors hover:bg-slate-50 aria-pressed:border-blue-200 aria-pressed:bg-blue-50/70 aria-pressed:text-primary disabled:opacity-60';

function dateLabel(date: string | null) {
  if (!date) return 'Chưa cập nhật';
  const value = new Date(date);
  return Number.isNaN(value.getTime())
    ? 'Chưa có ngày'
    : dateFormat.format(value);
}

function visitLabel(visit: Pick<BookVisit, 'scheduledDate' | 'scheduledTime'>) {
  const time = /(?:^|T)(\d{2}:\d{2})/.exec(visit.scheduledTime)?.[1];
  return [dateLabel(visit.scheduledDate), time].filter(Boolean).join(' · ');
}

function useBookQuery<T>(request: (signal: AbortSignal) => Promise<T>) {
  const [attempt, retry] = useState(0);
  const [result, setResult] = useState<{
    request: typeof request;
    attempt: number;
    data?: T;
    error?: string;
  }>();

  useEffect(() => {
    const controller = new AbortController();
    request(controller.signal).then(
      (data) => {
        if (!controller.signal.aborted) setResult({ request, attempt, data });
      },
      (error) => {
        if (!controller.signal.aborted) {
          setResult({
            request,
            attempt,
            error: prescriptionErrorMessage(
              error,
              'Không tải được dữ liệu. Vui lòng thử lại.',
            ),
          });
        }
      },
    );
    return () => controller.abort();
  }, [request, attempt]);

  const reload = () => retry((value) => value + 1);
  return {
    ...(result?.request === request && result.attempt === attempt
      ? result
      : null),
    reload,
  };
}

function QueryStatus({
  error,
  retry,
  label,
}: {
  error?: string;
  retry: () => void;
  label: string;
}) {
  return error ? (
    <div className="space-y-3 text-sm">
      <p role="alert" className="text-red-800">
        {error}
      </p>
      <Button type="button" size="sm" variant="outline" onClick={retry}>
        Tải lại
      </Button>
    </div>
  ) : (
    <p role="status" className="text-sm text-slate-600">
      {label}
    </p>
  );
}

function Pager({
  page,
  next,
  disabled,
  change,
  label,
}: {
  page: number;
  next?: boolean;
  disabled: boolean;
  change: (page: number) => void;
  label: string;
}) {
  if (page === 1 && !next) return null;
  return (
    <nav
      aria-label={label}
      className="flex items-center justify-between gap-2 border-t border-slate-100 pt-3"
    >
      <Button
        type="button"
        size="icon"
        variant="outline"
        aria-label="Trang trước"
        disabled={disabled || page === 1}
        onClick={() => change(page - 1)}
      >
        <ChevronLeft size={16} />
      </Button>
      <span className="text-xs tabular-nums text-slate-600">Trang {page}</span>
      <Button
        type="button"
        size="icon"
        variant="outline"
        aria-label="Trang sau"
        disabled={disabled || !next}
        onClick={() => change(page + 1)}
      >
        <ChevronRight size={16} />
      </Button>
    </nav>
  );
}

export function MedicalBookView({
  initialPatientId,
}: {
  initialPatientId?: string;
}) {
  const [pending, setPending] = useState(false);
  const request = useCallback(
    (signal: AbortSignal) => medicalBooksApi.families(1, signal),
    [],
  );
  const query = useBookQuery(request);
  const families = query.data?.items ?? [];
  const family = families[0];

  return (
    <DashboardPageShell
      className="bg-[#f5f6f8]"
      containerClassName="w-full max-w-7xl px-4 sm:px-6"
    >
      {family ? (
        <FamilyBook
          key={family.id}
          family={family}
          initialPatientId={initialPatientId}
          pending={pending}
          setPending={setPending}
        />
      ) : (
        <div className="space-y-4">
          <header className={`${paper} flex items-center gap-3 px-4 py-3.5 sm:px-5`}>
            <div className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
              <BookOpen size={18} aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <h1 className="text-lg font-bold tracking-tight text-slate-900 sm:text-xl">
                Sổ khám gia đình
              </h1>
              <p className="truncate text-xs text-slate-500">
                Theo dõi lịch sử khám bệnh, đơn thuốc điện tử và tài liệu y khoa.
              </p>
            </div>
          </header>
          <section className={`${paper} p-6 sm:p-8 text-center`}>
            {!query.data ? (
              <QueryStatus
                error={query.error}
                retry={query.reload}
                label="Đang tải sổ khám…"
              />
            ) : (
              <div className="space-y-2">
                <Users className="mx-auto size-10 text-slate-300" />
                <p className="text-sm font-medium text-slate-700">
                  Chưa tìm thấy hồ sơ sổ khám gia đình.
                </p>
              </div>
            )}
          </section>
        </div>
      )}
    </DashboardPageShell>
  );
}

const MEMBER_TABS = {
  visits: 'Lần khám',
  timeline: 'Dòng thời gian',
  documents: 'Tài liệu',
} as const;

function FamilyBook({
  family,
  initialPatientId,
  pending,
  setPending,
}: {
  family: BookFamily;
  initialPatientId?: string;
  pending: boolean;
  setPending: (value: boolean) => void;
}) {
  const [patientId, setPatientId] = useState(initialPatientId ?? '');
  const [tab, setTab] = useState<keyof typeof MEMBER_TABS>('visits');
  const [timelineModal, setTimelineModal] = useState<{
    visitId: string;
    initialSubTab: 'clinical' | 'prescription';
  } | null>(null);
  const [visitPage, setVisitPage] = useState(1);
  const [visitId, setVisitId] = useState('');
  const [encounterFilter, setEncounterFilter] = useState<string>('ALL');

  const effectivePatientId = patientId || (family.members[0]?.id ?? '');
  const member = family.members.find((item) => item.id === effectivePatientId);

  const visitsRequest = useCallback(
    (signal: AbortSignal) =>
      effectivePatientId
        ? medicalBooksApi.visits(family.id, effectivePatientId, visitPage, signal)
        : Promise.resolve({ items: [], hasNextPage: false }),
    [family.id, effectivePatientId, visitPage],
  );
  const visitsQuery = useBookQuery(visitsRequest);
  const allVisits = visitsQuery.data?.items ?? [];
  const filteredVisits =
    encounterFilter === 'ALL'
      ? allVisits
      : allVisits.filter((item) => item.encounterType === encounterFilter);
  const selectedVisit =
    filteredVisits.find((item) => item.id === visitId) ?? filteredVisits[0];

  const handleSelectMember = (nextId: string) => {
    setPatientId(nextId);
    setVisitPage(1);
    setVisitId('');
    setTimelineModal(null);
    setEncounterFilter('ALL');
  };

  return (
    <div className="min-w-0 space-y-4">
      {/* Compact Clinical Top Bar */}
      <header
        className={`${paper} flex flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-5`}
      >
        <div className="flex min-w-0 items-center gap-3">
          <div className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
            <BookOpen size={18} aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-base font-bold tracking-tight text-slate-900 sm:text-lg">
                Sổ khám gia đình
              </h1>
              {member && (
                <>
                  <span className="text-slate-300" aria-hidden="true">
                    /
                  </span>
                  <span className="truncate text-sm font-semibold text-primary">
                    {member.fullName}
                  </span>
                </>
              )}
            </div>
            <p className="truncate text-xs text-slate-500">
              Đại diện: {family.representativeName} · {family.members.length} thành viên
            </p>
          </div>
        </div>

        {member && (
          <div
            className="flex flex-wrap gap-1 rounded-xl bg-slate-100 p-1"
            role="group"
            aria-label="Nội dung sổ khám"
          >
            {(Object.keys(MEMBER_TABS) as Array<keyof typeof MEMBER_TABS>).map(
              (key) => (
                <Button
                  key={key}
                  type="button"
                  size="sm"
                  variant="ghost"
                  disabled={pending}
                  aria-pressed={tab === key}
                  className="cursor-pointer rounded-lg text-xs font-semibold text-slate-600 aria-pressed:bg-primary aria-pressed:text-white aria-pressed:shadow-xs"
                  onClick={() => {
                    setTab(key);
                    setTimelineModal(null);
                  }}
                >
                  {MEMBER_TABS[key]}
                </Button>
              ),
            )}
          </div>
        )}
      </header>

      {/* Clinical 2-Rail Workspace */}
      <div className="grid items-start gap-5 lg:grid-cols-[296px_minmax(0,1fr)]">
        {/* Left Rail: Thành viên + Lịch sử khám */}
        <aside className="min-w-0 space-y-4 lg:sticky lg:top-4">
          <section
            className={`${paper} p-3.5`}
            aria-label="Thành viên trong gia đình"
          >
            <div className="flex items-center justify-between gap-2 px-1 pb-2.5">
              <h2 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-500">
                <Users size={14} className="text-primary" aria-hidden="true" />
                Thành viên gia đình
              </h2>
              <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-600 tabular-nums">
                {family.members.length}
              </span>
            </div>

            {family.members.length > 0 ? (
              <ul className="flex flex-wrap gap-1.5 lg:flex-col lg:gap-1">
                {family.members.map((item) => {
                  const isSelected = item.id === member?.id;
                  return (
                    <li key={item.id} className="min-w-0 lg:w-full">
                      <button
                        type="button"
                        disabled={pending}
                        aria-pressed={isSelected}
                        className={`flex w-full items-center gap-2.5 rounded-xl border px-3 py-2 text-left transition-all cursor-pointer ${
                          isSelected
                            ? 'border-primary/40 bg-blue-50/80 text-primary shadow-2xs ring-1 ring-primary/15'
                            : 'border-slate-200/70 bg-white text-slate-700 hover:border-blue-200 hover:bg-slate-50 lg:border-transparent'
                        }`}
                        onClick={() => handleSelectMember(item.id)}
                      >
                        <span
                          aria-hidden="true"
                          className={`flex size-7 shrink-0 items-center justify-center rounded-full text-xs font-bold ${
                            isSelected
                              ? 'bg-primary text-white'
                              : 'bg-slate-100 text-slate-600'
                          }`}
                        >
                          {item.fullName.trim().charAt(0).toUpperCase() || 'T'}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-xs sm:text-sm font-semibold">
                            {item.fullName}
                          </span>
                          <span
                            className={`block truncate text-[11px] ${
                              isSelected ? 'text-primary/80' : 'text-slate-500'
                            }`}
                          >
                            {relations[item.relationshipToHead] ??
                              item.relationshipToHead}{' '}
                            · {dateLabel(item.dateOfBirth)}
                          </span>
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <p className="px-1 py-2 text-xs text-slate-500">
                Chưa có thành viên trong sổ khám.
              </p>
            )}
          </section>

          {member && tab === 'visits' && (
            <VisitSidebar
              visits={filteredVisits}
              hasAnyVisits={allVisits.length > 0}
              selectedVisitId={selectedVisit?.id}
              loading={!visitsQuery.data}
              error={visitsQuery.error}
              retry={visitsQuery.reload}
              page={visitPage}
              hasNextPage={visitsQuery.data?.hasNextPage}
              setPage={setVisitPage}
              setVisitId={setVisitId}
              encounterFilter={encounterFilter}
              setEncounterFilter={setEncounterFilter}
              pending={pending}
            />
          )}
        </aside>

        {/* Right Main Content */}
        <div className="min-w-0">
          {member ? (
            <MemberBook
              key={member.id}
              familyId={family.id}
              member={member}
              tab={tab}
              timelineModal={timelineModal}
              setTimelineModal={setTimelineModal}
              selectedVisit={selectedVisit}
              visitsLoaded={Boolean(visitsQuery.data)}
              visitsError={visitsQuery.error}
              retryVisits={visitsQuery.reload}
              pending={pending}
              setPending={setPending}
            />
          ) : (
            <p className={`${paper} p-6 text-sm text-slate-600`}>
              {family.members.length
                ? 'Chọn thành viên ở cột bên trái để xem sổ khám.'
                : 'Chưa có thành viên trong sổ khám.'}
            </p>
          )}
        </div>
      </div>
    </div>
  );
}

function MemberBook({
  familyId,
  member,
  tab,
  timelineModal,
  setTimelineModal,
  selectedVisit,
  visitsLoaded,
  visitsError,
  retryVisits,
  setPending,
}: {
  familyId: string;
  member: BookMember;
  tab: keyof typeof MEMBER_TABS;
  timelineModal: {
    visitId: string;
    initialSubTab: 'clinical' | 'prescription';
  } | null;
  setTimelineModal: (
    value: {
      visitId: string;
      initialSubTab: 'clinical' | 'prescription';
    } | null,
  ) => void;
  selectedVisit?: BookVisit;
  visitsLoaded: boolean;
  visitsError?: string;
  retryVisits: () => void;
  pending: boolean;
  setPending: (value: boolean) => void;
}) {
  return (
    <section
      className="min-w-0 space-y-4"
      aria-label={`Sổ khám của ${member.fullName}`}
    >
      {tab === 'timeline' ? (
        <>
          <HealthTimeline
            familyId={familyId}
            patientId={member.id}
            onOpenVisit={(visitId, defaultSubTab = 'clinical') =>
              setTimelineModal({ visitId, initialSubTab: defaultSubTab })
            }
          />
          <Dialog
            open={Boolean(timelineModal)}
            onOpenChange={(open) => {
              if (!open) setTimelineModal(null);
            }}
          >
            <DialogContent className="flex max-h-[90vh] w-[calc(100vw-1rem)] flex-col gap-0 overflow-hidden p-0 sm:max-w-4xl">
              <DialogHeader className="border-b border-slate-100 bg-blue-50/40 px-5 py-4 pr-12 text-left">
                <DialogTitle className="text-base font-bold text-slate-900 sm:text-lg">
                  Chi tiết lần khám · {member.fullName}
                </DialogTitle>
                <DialogDescription className="text-xs text-slate-600">
                  Thông tin khám lâm sàng và đơn thuốc điện tử từ dòng thời gian sức khỏe.
                </DialogDescription>
              </DialogHeader>
              <div className="flex-1 overflow-y-auto p-4 sm:p-6">
                {timelineModal && (
                  <VisitPage
                    key={`${timelineModal.visitId}-${timelineModal.initialSubTab}`}
                    id={timelineModal.visitId}
                    patientId={member.id}
                    initialSubTab={timelineModal.initialSubTab}
                    inModal
                  />
                )}
              </div>
              <DialogFooter className="border-t border-slate-100 bg-slate-50/70 px-5 py-3">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setTimelineModal(null)}
                >
                  Đóng
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
        </>
      ) : tab === 'documents' ? (
        <MemberDocuments
          familyId={familyId}
          patientId={member.id}
          setPending={setPending}
        />
      ) : selectedVisit ? (
        <VisitPage
          key={selectedVisit.id}
          id={selectedVisit.id}
          patientId={member.id}
        />
      ) : (
        <section className={`${paper} p-6 sm:p-8 text-center`}>
          {!visitsLoaded ? (
            <QueryStatus
              error={visitsError}
              retry={retryVisits}
              label="Đang tải chi tiết lần khám…"
            />
          ) : (
            <div className="space-y-2">
              <CalendarDays
                className="mx-auto size-10 text-slate-300"
                aria-hidden="true"
              />
              <p className="text-sm font-medium text-slate-700">
                Chưa có lần khám phù hợp để hiển thị.
              </p>
            </div>
          )}
        </section>
      )}
    </section>
  );
}

function MemberDocuments({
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

function VisitSidebar({
  visits,
  hasAnyVisits,
  selectedVisitId,
  loading,
  error,
  retry,
  page,
  hasNextPage,
  setPage,
  setVisitId,
  encounterFilter,
  setEncounterFilter,
  pending,
}: {
  visits: BookVisit[];
  hasAnyVisits: boolean;
  selectedVisitId?: string;
  loading: boolean;
  error?: string;
  retry: () => void;
  page: number;
  hasNextPage?: boolean;
  setPage: (page: number) => void;
  setVisitId: (id: string) => void;
  encounterFilter: string;
  setEncounterFilter: (value: string) => void;
  pending: boolean;
}) {
  return (
    <section className={`${paper} space-y-3 p-3.5`} aria-label="Lịch sử khám">
      <div className="flex items-center justify-between gap-2 px-1">
        <h2 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-500">
          <CalendarDays
            size={14}
            className="text-primary"
            aria-hidden="true"
          />
          Lịch sử khám
        </h2>
        {hasAnyVisits && (
          <select
            aria-label="Lọc loại hình khám"
            value={encounterFilter}
            disabled={pending}
            onChange={(e) => setEncounterFilter(e.target.value)}
            className="h-7 rounded-lg border border-slate-200 bg-slate-50 px-2 text-[11px] font-medium text-slate-700 outline-none focus-visible:ring-2 focus-visible:ring-primary/30"
          >
            <option value="ALL">Tất cả</option>
            <option value="HOME_VISIT">Tại nhà</option>
            <option value="TELEHEALTH">Từ xa</option>
            <option value="FACILITY_VISIT">Tại cơ sở y tế</option>
          </select>
        )}
      </div>

      {loading && (
        <QueryStatus
          error={error}
          retry={retry}
          label="Đang tải lịch sử…"
        />
      )}
      {!loading && !visits.length && (
        <div className="space-y-2 px-1 py-2">
          <p className="text-xs text-slate-600">
            {hasAnyVisits
              ? 'Không có lần khám thuộc loại hình đã chọn.'
              : 'Chưa có lần khám được bác sĩ xác nhận.'}
          </p>
          {hasAnyVisits && encounterFilter !== 'ALL' && (
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => setEncounterFilter('ALL')}
            >
              Xóa bộ lọc
            </Button>
          )}
        </div>
      )}
      <ul className="space-y-1" aria-label="Các lần khám">
        {visits.map((item) => (
          <li key={item.id}>
            <button
              type="button"
              className={choice}
              aria-pressed={selectedVisitId === item.id}
              disabled={pending}
              onClick={() => setVisitId(item.id)}
            >
              <span className="block text-sm font-semibold tabular-nums">
                {visitLabel(item)}
              </span>
              <span className="mt-0.5 block truncate text-xs text-slate-600">
                {visitTypes[item.encounterType] ?? 'Buổi khám'}
                {item.diagnosis ? ` · ${item.diagnosis}` : ''}
              </span>
            </button>
          </li>
        ))}
      </ul>
      <Pager
        page={page}
        next={hasNextPage}
        disabled={pending}
        change={setPage}
        label="Phân trang lịch sử khám"
      />
    </section>
  );
}

function VisitPage({
  id,
  patientId,
  initialSubTab = 'clinical',
  inModal = false,
}: {
  id: string;
  patientId?: string;
  initialSubTab?: 'clinical' | 'prescription';
  inModal?: boolean;
}) {
  const request = useCallback(
    (signal: AbortSignal) =>
      patientId
        ? medicalBooksApi.visit(id, signal, patientId)
        : medicalBooksApi.visit(id, signal),
    [id, patientId],
  );
  const query = useBookQuery(request);
  const visit = query.data;
  if (!visit)
    return (
      <QueryStatus
        error={query.error}
        retry={query.reload}
        label="Đang mở trang khám…"
      />
    );
  if (patientId && visit.patient.id !== patientId)
    return (
      <p role="alert" className="text-sm text-red-800">
        Trang khám không thuộc thành viên đang mở.
      </p>
    );
  const progressionMeta = visit.progression
    ? progressionConfig[visit.progression]
    : null;

  return (
    <article className="min-w-0 space-y-4">
      <header
        className={`flex flex-wrap items-start justify-between gap-3 rounded-2xl border border-blue-100 bg-blue-50/50 ${
          inModal ? 'p-3.5 sm:p-4' : 'p-4 sm:p-5'
        }`}
      >
        <div className="min-w-0">
          <h3 className="text-lg font-bold text-slate-900">
            Lần khám {visitLabel(visit)}
          </h3>
          <p className="mt-1 break-words text-sm text-slate-600">
            {visit.patient.fullName} · {visit.doctorName} ·{' '}
            {visitTypes[visit.encounterType] ?? 'Buổi khám'}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {progressionMeta && (
            <span
              className={`inline-flex items-center rounded-full border px-2.5 py-1 text-xs font-semibold ${progressionMeta.className}`}
            >
              Diễn tiến: {progressionMeta.label}
            </span>
          )}
          {visit.isFinalized && (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-blue-200 bg-white px-3 py-1.5 text-xs font-semibold text-primary shadow-2xs">
              <CheckCircle2 size={15} aria-hidden="true" /> Đã xác nhận
            </span>
          )}
        </div>
      </header>
      <ReadVisit visit={visit} initialSubTab={initialSubTab} />
      {visit.prescriptionHistory?.map((previous) => (
        <details
          key={previous.id}
          className="rounded-xl border border-slate-200 bg-white p-4"
        >
          <summary className="cursor-pointer font-semibold">
            Xem bản đơn cũ · {dateLabel(previous.prescribedDate)} ·{' '}
            {previous.prescriptionCode}
          </summary>
          <div className="mt-4">
            <ReadVisit visit={{ ...visit, prescription: previous }} />
          </div>
        </details>
      ))}
    </article>
  );
}

function mergeSnapshotPatient<T extends Record<string, any>>(
  current: T,
  snapshot: Record<string, any>,
): T {
  const merged: Record<string, any> = { ...current };
  for (const [key, value] of Object.entries(snapshot)) {
    if (value !== null && value !== undefined) {
      merged[key] = value;
    }
  }
  return merged as T;
}

function ReadVisit({
  visit: currentVisit,
  initialSubTab = 'clinical',
}: {
  visit: BookVisitDetail;
  initialSubTab?: 'clinical' | 'prescription';
}) {
  const [visitSubTab, setVisitSubTab] = useState<'clinical' | 'prescription'>(
    initialSubTab,
  );
  const [nationalDialogOpen, setNationalDialogOpen] = useState(false);
  const [showSoftDeleteNotice, setShowSoftDeleteNotice] = useState(false);
  const [exportingImage, setExportingImage] = useState(false);
  const [downloadError, setDownloadError] = useState('');
  const snapshot = currentVisit.prescription?.recordSnapshot;
  const visit = snapshot
    ? {
        ...currentVisit,
        patient: mergeSnapshotPatient(currentVisit.patient, snapshot.patient),
        doctorName: snapshot.doctorName,
        facility: snapshot.facility,
        exam: currentVisit.exam
          ? { ...currentVisit.exam, ...snapshot.exam }
          : (snapshot.exam as NonNullable<BookVisitDetail['exam']>),
      }
    : currentVisit;
  const exam = visit.exam;
  const prescription = visit.prescription;
  const ctx = prescription?.clinicalContext;

  const nationalSyncData = prescription
    ? buildNationalPrescriptionPayload({
        prescriptionSeed: prescription.id || prescription.prescriptionCode,
        prescriptionStatus: prescription.status,
        prescribedAt: prescription.prescribedDate,
        validUntil: prescription.validUntil ?? undefined,
        encounterType:
          visit.encounterType === 'TELEHEALTH' ? 'TELEHEALTH' : 'HOME_VISIT',
        patientName: visit.patient.fullName,
        patientDob: visit.patient.dateOfBirth ?? undefined,
        patientGender: visit.patient.gender ?? undefined,
        weightKg: ctx?.weightKg,
        ageMonths: ctx?.ageMonths,
        citizenId: ctx?.citizenId,
        identityDocument: ctx?.identityDocument,
        insuranceNumber: ctx?.insuranceNumber,
        ethnicity: ctx?.ethnicity,
        patientAddress: ctx?.address,
        patientPhone: ctx?.phone,
        caregiverName: ctx?.caregiverName,
        conclusion: ctx?.conclusion,
        precautions: ctx?.precautions,
        treatmentMode: ctx?.treatmentMode,
        followUpDays: ctx?.followUpDays,
        doctorName: visit.doctorName,
        facilityName: visit.facility?.facilityName,
        facilityAddress: visit.facility?.address ?? undefined,
        icd10Code: exam?.icd10Code ?? '',
        diagnosis: exam?.icd10Diagnosis ?? '',
        treatmentPlan: exam?.treatmentPlan ?? '',
        instructions: prescription.instructions ?? undefined,
        drugs: (prescription.details || []).map((d) => ({
          medicationCode: d.medicationCode ?? undefined,
          activeIngredient: d.activeIngredient ?? undefined,
          medicationName: d.medicationName,
          strength: d.strength ?? undefined,
          administrationRoute: d.administrationRoute ?? undefined,
          dosage: d.dosage ?? undefined,
          frequency: d.frequency ?? undefined,
          quantity: d.quantity,
          unit: d.unit,
          durationDays: d.durationDays,
        })),
      }).syncResult
    : null;

  const bachMaiProps: BachMaiPrescriptionSheetProps | null = prescription
    ? {
        facilityName: visit.facility?.facilityName,
        facilityAddress: visit.facility?.address,
        departmentLabel:
          visitTypes[visit.encounterType] ?? 'Khám tại nhà',
        prescriptionCode: prescription.prescriptionCode,
        patientCode: visit.patient.id.slice(0, 10).toUpperCase(),
        orderCode: visit.id.slice(0, 12).toUpperCase(),
        patientName: visit.patient.fullName,
        dateOfBirth: visit.patient.dateOfBirth,
        gender: visit.patient.gender,
        identityDocument: ctx?.identityDocument ?? ctx?.citizenId,
        phone: ctx?.phone,
        insuranceNumber: ctx?.insuranceNumber,
        address: ctx?.address,
        diagnosis: exam?.icd10Code
          ? `${exam.icd10Code} — ${exam.icd10Diagnosis}`
          : exam?.icd10Diagnosis || undefined,
        weightKg: ctx?.weightKg ?? visit.vitals?.weightKg,
        caregiverName: ctx?.caregiverName,
        prescribedDate: prescription.prescribedDate || visit.scheduledDate,
        doctorName: visit.doctorName,
        instructions: prescription.instructions,
        followUpDate:
          visit.followUpDate ??
          (exam && 'followUpDate' in exam ? exam.followUpDate : null) ??
          null,
        drugs: prescription.details,
        hideInternalMeta: true,
      }
    : null;

  const handleExportPng = async () => {
    if (!bachMaiProps || exportingImage) return;
    setExportingImage(true);
    setDownloadError('');
    try {
      await exportBachMaiPrescriptionPng(bachMaiProps);
    } catch (failure) {
      setDownloadError(
        prescriptionErrorMessage(
          failure,
          'Chưa xuất được ảnh đơn thuốc. Vui lòng thử lại.',
        ),
      );
    } finally {
      setExportingImage(false);
    }
  };

  const vitals = visit.vitals;
  const vitalItems = vitals
    ? [
        {
          label: 'Huyết áp',
          value:
            vitals.systolicBp != null && vitals.diastolicBp != null
              ? `${vitals.systolicBp}/${vitals.diastolicBp} mmHg`
              : null,
        },
        {
          label: 'Nhịp tim',
          value:
            vitals.heartRate != null ? `${vitals.heartRate} lần/phút` : null,
        },
        {
          label: 'Nhiệt độ',
          value: vitals.temperature != null ? `${vitals.temperature} °C` : null,
        },
        {
          label: 'SpO₂',
          value: vitals.spo2 != null ? `${vitals.spo2} %` : null,
        },
        {
          label: 'Nhịp thở',
          value:
            vitals.respiratoryRate != null
              ? `${vitals.respiratoryRate} lần/phút`
              : null,
        },
        {
          label: 'Cân nặng',
          value: vitals.weightKg != null ? `${vitals.weightKg} kg` : null,
        },
        {
          label: 'Chiều cao',
          value: vitals.heightCm != null ? `${vitals.heightCm} cm` : null,
        },
      ].filter((item) => item.value !== null)
    : [];

  const secondaryDiagnoses = (visit.diagnoses ?? []).filter(
    (d) => !d.isPrimary && d.icd10Code !== exam?.icd10Code,
  );
  const homeMeds = visit.homeMedications ?? [];
  const homeEnv = visit.homeEnvironment;
  const informantText = [exam?.informantName, exam?.informantRelation]
    .filter(Boolean)
    .join(' · ');

  return (
    <>
      <div
        className="inline-flex flex-wrap gap-1 rounded-xl bg-slate-100 p-1"
        role="group"
        aria-label="Chi tiết lần khám"
      >
        <Button
          type="button"
          size="sm"
          variant="ghost"
          aria-pressed={visitSubTab === 'clinical'}
          className="cursor-pointer rounded-lg text-xs font-semibold text-slate-600 aria-pressed:bg-white aria-pressed:text-primary aria-pressed:shadow-xs"
          onClick={() => setVisitSubTab('clinical')}
        >
          Lâm sàng
        </Button>
        <Button
          type="button"
          size="sm"
          variant="ghost"
          aria-pressed={visitSubTab === 'prescription'}
          className="cursor-pointer rounded-lg text-xs font-semibold text-slate-600 aria-pressed:bg-white aria-pressed:text-primary aria-pressed:shadow-xs"
          onClick={() => setVisitSubTab('prescription')}
        >
          Đơn thuốc
        </Button>
      </div>

      {visitSubTab === 'clinical' && !exam && !vitalItems.length && !homeMeds.length && !homeEnv && (
        <section className={`${paper} p-6 text-center space-y-2`}>
          <Info className="mx-auto size-8 text-slate-300" aria-hidden="true" />
          <p className="text-sm font-medium text-slate-700">
            Lần khám này chưa có hồ sơ khám lâm sàng.
          </p>
        </section>
      )}

      {visitSubTab === 'clinical' && (exam || vitalItems.length > 0 || homeMeds.length > 0 || homeEnv) && (
        <div className="space-y-4">
          {/* 1. Chỉ số sinh hiệu */}
          {vitalItems.length > 0 && (
            <section className={`${paper} space-y-3 p-4 sm:p-5`}>
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2">
                <h4 className="flex items-center gap-2 text-sm font-bold text-slate-900">
                  <Activity size={16} className="text-primary" aria-hidden="true" />
                  Chỉ số sinh hiệu
                </h4>
                {vitals?.recordedAt && (
                  <span className="text-xs text-slate-500 tabular-nums">
                    Đo lúc {confirmationFormat.format(new Date(vitals.recordedAt))}
                  </span>
                )}
              </div>
              <dl className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                {vitalItems.map((item) => (
                  <div
                    key={item.label}
                    className="rounded-xl border border-slate-200/80 bg-slate-50/70 px-3 py-2.5"
                  >
                    <dt className="text-[11px] font-medium text-slate-500">
                      {item.label}
                    </dt>
                    <dd className="mt-0.5 text-sm font-bold text-slate-900 tabular-nums">
                      {item.value}
                    </dd>
                  </div>
                ))}
              </dl>
            </section>
          )}

          {/* 2. Chẩn đoán & Xử trí */}
          {exam && (
            <section className={`${paper} space-y-3 p-4 sm:p-5`}>
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2">
                <h4 className="text-sm font-bold text-slate-900">
                  Chẩn đoán &amp; Xử trí
                </h4>
                {visit.isFinalized && !prescription && (
                  <span className="inline-flex items-center gap-1 rounded-full border border-blue-200 bg-blue-50 px-2.5 py-0.5 text-xs font-semibold text-blue-800">
                    <Info size={13} aria-hidden="true" /> Đã khám · Chưa kê đơn
                  </span>
                )}
              </div>
              <dl className="space-y-3 text-sm">
                <div className="min-w-0">
                  <dt className="text-xs font-semibold text-slate-500">
                    Chẩn đoán chính
                  </dt>
                  <dd className="mt-1 flex flex-wrap items-center gap-2 font-semibold text-slate-900">
                    {[exam.icd10Code, exam.icd10Diagnosis]
                      .filter(Boolean)
                      .join(' · ') || '—'}
                  </dd>
                </div>
                {secondaryDiagnoses.length > 0 && (
                  <div className="min-w-0">
                    <dt className="text-xs font-semibold text-slate-500">
                      Chẩn đoán kèm theo
                    </dt>
                    <dd className="mt-1 flex flex-wrap gap-1.5">
                      {secondaryDiagnoses.map((diag, idx) => (
                        <span
                          key={diag.id ?? `${diag.icd10Code}-${idx}`}
                          className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-800"
                        >
                          {[diag.icd10Code, diag.nameSnapshot]
                            .filter(Boolean)
                            .join(' · ')}
                        </span>
                      ))}
                    </dd>
                  </div>
                )}
                <div className="min-w-0 border-t border-slate-100 pt-2.5">
                  <dt className="text-xs font-semibold text-slate-500">
                    Kế hoạch điều trị
                  </dt>
                  <dd className="mt-1 whitespace-pre-wrap break-words text-slate-900">
                    {exam.treatmentPlan || '—'}
                  </dd>
                </div>
              </dl>
            </section>
          )}

          {/* 3. Hỏi bệnh & Tiền sử */}
          {exam && (
            <section className={`${paper} space-y-3 p-4 sm:p-5`}>
              <h4 className="border-b border-slate-100 pb-2 text-sm font-bold text-slate-900">
                Hỏi bệnh &amp; Tiền sử
              </h4>
              <dl className="grid gap-3 text-sm sm:grid-cols-2">
                {[
                  ['Lý do khám', exam.chiefComplaint],
                  ['Bệnh sử', exam.anamnesis],
                  ['Tiền sử cá nhân', exam.personalHistory],
                  ['Tiền sử gia đình', exam.familyHistory],
                  ['Tuân thủ dùng thuốc', exam.medicationAdherence],
                  ['Người khai bệnh', informantText],
                ].map(([label, value]) => (
                  <div key={label} className="min-w-0">
                    <dt className="text-xs font-semibold text-slate-500">{label}</dt>
                    <dd className="mt-1 whitespace-pre-wrap break-words text-slate-900">
                      {value || '—'}
                    </dd>
                  </div>
                ))}
              </dl>
            </section>
          )}

          {/* 4. Khám thực thể */}
          {exam && (
            <section className={`${paper} space-y-3 p-4 sm:p-5`}>
              <h4 className="border-b border-slate-100 pb-2 text-sm font-bold text-slate-900">
                Khám thực thể
              </h4>
              <dl className="grid gap-3 text-sm sm:grid-cols-2">
                <div className="min-w-0">
                  <dt className="text-xs font-semibold text-slate-500">
                    Khám toàn thân
                  </dt>
                  <dd className="mt-1 whitespace-pre-wrap break-words text-slate-900">
                    {exam.generalExam || '—'}
                  </dd>
                </div>
                <div className="min-w-0">
                  <dt className="text-xs font-semibold text-slate-500">
                    Kết quả thăm khám
                  </dt>
                  <dd className="mt-1 whitespace-pre-wrap break-words text-slate-900">
                    {exam.clinicalFindings || '—'}
                  </dd>
                </div>
              </dl>
            </section>
          )}

          {/* 5. Tủ thuốc tại nhà & Tự chăm sóc */}
          {(homeMeds.length > 0 || exam?.selfCareNotes) && (
            <section className={`${paper} space-y-3 p-4 sm:p-5`}>
              <h4 className="border-b border-slate-100 pb-2 text-sm font-bold text-slate-900">
                Tủ thuốc tại nhà &amp; Tự chăm sóc
              </h4>
              {homeMeds.length > 0 && (
                <ul className="divide-y divide-slate-100">
                  {homeMeds.map((med, idx) => {
                    const assess = homeMedAssessments[med.assessment];
                    return (
                      <li
                        key={med.id ?? `${med.medicationName}-${idx}`}
                        className="flex flex-wrap items-start justify-between gap-2 py-2.5 text-sm"
                      >
                        <div className="min-w-0 space-y-0.5">
                          <p className="font-semibold text-slate-900">
                            {med.medicationName}
                          </p>
                          <p className="text-xs text-slate-500">
                            {homeMedSources[med.source] ?? med.source}
                            {med.notes ? ` · ${med.notes}` : ''}
                          </p>
                        </div>
                        {assess && (
                          <span
                            className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${assess.className}`}
                          >
                            {assess.label}
                          </span>
                        )}
                      </li>
                    );
                  })}
                </ul>
              )}
              {exam?.selfCareNotes && (
                <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-3 text-sm">
                  <p className="text-xs font-semibold text-slate-500">
                    Hướng dẫn tự chăm sóc
                  </p>
                  <p className="mt-1 whitespace-pre-wrap break-words text-slate-900">
                    {exam.selfCareNotes}
                  </p>
                </div>
              )}
            </section>
          )}

          {/* 6. Môi trường sống & Bối cảnh tại nhà */}
          {homeEnv && (
            <section className={`${paper} space-y-3 p-4 sm:p-5`}>
              <h4 className="flex items-center gap-2 border-b border-slate-100 pb-2 text-sm font-bold text-slate-900">
                <Home size={16} className="text-primary" aria-hidden="true" />
                Môi trường sống &amp; Bối cảnh tại nhà
              </h4>
              <dl className="grid gap-3 text-sm sm:grid-cols-2">
                {homeEnv.visitAddress && (
                  <div className="min-w-0">
                    <dt className="text-xs font-semibold text-slate-500">
                      Địa chỉ khám
                    </dt>
                    <dd className="mt-1 break-words text-slate-900">
                      {homeEnv.visitAddress}
                    </dd>
                  </div>
                )}
                {homeEnv.primaryInformantName && (
                  <div className="min-w-0">
                    <dt className="text-xs font-semibold text-slate-500">
                      Người tiếp đón / cung cấp thông tin
                    </dt>
                    <dd className="mt-1 break-words text-slate-900">
                      {homeEnv.primaryInformantName}
                    </dd>
                  </div>
                )}
                {homeEnv.waterSource && (
                  <div className="min-w-0">
                    <dt className="text-xs font-semibold text-slate-500">
                      Nguồn nước
                    </dt>
                    <dd className="mt-1 break-words text-slate-900">
                      {homeEnv.waterSource}
                    </dd>
                  </div>
                )}
                {homeEnv.pets && (
                  <div className="min-w-0">
                    <dt className="text-xs font-semibold text-slate-500">
                      Vật nuôi
                    </dt>
                    <dd className="mt-1 break-words text-slate-900">
                      {homeEnv.pets}
                    </dd>
                  </div>
                )}
                {(homeEnv.fallRisk !== null &&
                  homeEnv.fallRisk !== undefined) ||
                (homeEnv.smokingInHouse !== null &&
                  homeEnv.smokingInHouse !== undefined) ? (
                  <div className="flex flex-wrap gap-2 sm:col-span-2">
                    {homeEnv.fallRisk !== null &&
                      homeEnv.fallRisk !== undefined && (
                        <span className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-700">
                          Nguy cơ té ngã: {homeEnv.fallRisk ? 'Có' : 'Không'}
                        </span>
                      )}
                    {homeEnv.smokingInHouse !== null &&
                      homeEnv.smokingInHouse !== undefined && (
                        <span className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-700">
                          Hút thuốc trong nhà:{' '}
                          {homeEnv.smokingInHouse ? 'Có' : 'Không'}
                        </span>
                      )}
                  </div>
                ) : null}
                {homeEnv.housingNotes && (
                  <div className="min-w-0 sm:col-span-2">
                    <dt className="text-xs font-semibold text-slate-500">
                      Điều kiện nhà ở
                    </dt>
                    <dd className="mt-1 whitespace-pre-wrap break-words text-slate-900">
                      {homeEnv.housingNotes}
                    </dd>
                  </div>
                )}
                {homeEnv.notes && (
                  <div className="min-w-0 sm:col-span-2">
                    <dt className="text-xs font-semibold text-slate-500">
                      Ghi chú môi trường
                    </dt>
                    <dd className="mt-1 whitespace-pre-wrap break-words text-slate-900">
                      {homeEnv.notes}
                    </dd>
                  </div>
                )}
              </dl>
            </section>
          )}

          {prescription?.clinicalContext && (
            <section className={`${paper} space-y-3 p-4 sm:p-5`}>
              <h4 className="border-b border-slate-100 pb-2 text-sm font-bold text-slate-900">
                Thông tin bổ sung &amp; theo dõi
              </h4>
              <PrescriptionContextSummary context={prescription.clinicalContext} />
            </section>
          )}
        </div>
      )}

      {visitSubTab === 'prescription' && !prescription && (
        <section className={`${paper} p-6 text-center space-y-2`}>
          <Pill className="mx-auto size-8 text-slate-300" aria-hidden="true" />
          <p className="text-sm font-medium text-slate-700">
            Lần khám này chưa có đơn thuốc được kê.
          </p>
        </section>
      )}

      {visitSubTab === 'prescription' && prescription && bachMaiProps && (
        <section
          aria-label="Đơn thuốc điện tử đã lưu"
          className="space-y-4"
        >
          {/* Thanh công cụ đơn thuốc */}
          <div className="flex flex-wrap items-center justify-end gap-2">
            <Button
              type="button"
              size="sm"
              disabled={exportingImage}
              onClick={handleExportPng}
              className="gap-1.5 text-xs font-semibold"
            >
              <Download size={14} aria-hidden="true" />
              {exportingImage ? 'Đang xuất ảnh…' : 'Tải ảnh đơn (PNG)'}
            </Button>
          </div>

          {downloadError && (
            <p role="alert" className="text-sm text-red-700">
              {downloadError}
            </p>
          )}

          {(prescription.replaces || prescription.replacedBy) && (
            <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-950">
              <p>
                {prescription.replacedBy
                  ? `Đơn đã được thay thế bởi ${prescription.replacedBy.prescriptionCode}. Không sử dụng bản cũ này.`
                  : `Đơn này thay thế ${prescription.replaces?.prescriptionCode}.`}
              </p>
              {prescription.replacementReason && (
                <p>Lý do: {prescription.replacementReason}</p>
              )}
            </div>
          )}

          {/* Tờ Đơn thuốc chuẩn Bệnh viện Bạch Mai (giống y hệt bên bác sĩ) */}
          <BachMaiPrescriptionSheet {...bachMaiProps} />
        </section>
      )}

      {visitSubTab === 'clinical' && visit.isFinalized && (
        <footer className="rounded-xl border border-blue-100 bg-blue-50/60 px-4 py-3 text-sm text-slate-900">
          Bác sĩ xác nhận: <strong>{visit.doctorName}</strong>
          {visit.finalizedAt && (
            <span className="block text-xs text-slate-600 mt-0.5">
              Thời gian xác nhận:{' '}
              {confirmationFormat.format(new Date(visit.finalizedAt))}
            </span>
          )}
        </footer>
      )}

      {/* Modal xem mô phỏng gói dữ liệu đơn thuốc Quốc gia QĐ 808/QĐ-BYT */}
      {nationalSyncData && nationalDialogOpen && (
        <NationalPrescriptionDialog
          open={nationalDialogOpen}
          onOpenChange={setNationalDialogOpen}
          syncResult={nationalSyncData}
          prescriptionStatus={prescription!.status}
        />
      )}
    </>
  );
}
