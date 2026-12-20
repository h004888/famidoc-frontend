'use client';

import { useCallback, useMemo, useState } from 'react';
import { BookOpen, CalendarDays, Users } from 'lucide-react';
import { DashboardPageShell } from '@/components/shared';
import { useFamilySubscriptionGate } from '@/components/layout/family-subscription-gate';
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
  medicalBooksApi,
  type BookFamily,
  type BookMember,
  type BookVisit,
  type TimelineEvent,
} from '@/lib/api/medical-books.api';
import { downloadBookDocument } from './download-book-document';
import { SharedEhrDetailModal } from './shared-ehr-detail-modal';
import { HealthTimeline } from './health-timeline';
import { VisitPage } from './medical-book-visit-detail';
import {
  choice,
  dateLabel,
  Pager,
  paper,
  QueryStatus,
  relations,
  useBookQuery,
  visitLabel,
  visitTypes,
} from './medical-book.utils';

export function MedicalBookView({
  initialPatientId,
  initialVisitId,
}: {
  initialPatientId?: string;
  initialVisitId?: string;
}) {
  const { hasProvider: hasGateProvider, isLoadingGate, selectedContractId } =
    useFamilySubscriptionGate();
  const request = useCallback(
    (signal: AbortSignal) =>
      medicalBooksApi.families(1, signal, selectedContractId ?? undefined),
    [selectedContractId],
  );
  const query = useBookQuery(hasGateProvider && isLoadingGate ? null : request);
  const families = query.data?.items ?? [];
  const family = families[0];

  return (
    <DashboardPageShell
      className="bg-[#f5f6f8]"
      containerClassName="w-full max-w-7xl px-4 sm:px-6"
    >
      {family ? (
        <FamilyBook
          key={`${family.id}-${selectedContractId ?? 'default'}`}
          family={family}
          contractId={selectedContractId ?? undefined}
          initialPatientId={initialPatientId}
          initialVisitId={initialVisitId}
        />
      ) : (
        <div className="space-y-4">
          <header
            className={`${paper} flex items-center gap-3 px-4 py-3.5 sm:px-5`}
          >
            <div className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
              <BookOpen size={18} aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <h1 className="text-lg font-bold tracking-tight text-slate-900 sm:text-xl">
                Sổ khám gia đình
              </h1>
              <p className="truncate text-xs text-slate-500">
                Theo dõi lịch sử khám bệnh, đơn thuốc điện tử và tài liệu y
                khoa.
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
} as const;

function FamilyBook({
  family,
  contractId,
  initialPatientId,
  initialVisitId,
}: {
  family: BookFamily;
  contractId?: string;
  initialPatientId?: string;
  initialVisitId?: string;
}) {
  const [patientId, setPatientId] = useState(initialPatientId ?? '');
  const [tab, setTab] = useState<keyof typeof MEMBER_TABS>('visits');
  const [timelineModal, setTimelineModal] = useState<{
    visitId: string;
    initialSubTab: 'clinical' | 'prescription' | 'referral';
  } | null>(null);
  const [visitPage, setVisitPage] = useState(1);
  const [visitId, setVisitId] = useState(initialVisitId ?? '');
  const [encounterFilter, setEncounterFilter] = useState<string>('ALL');

  const sortedMembers = useMemo(
    () =>
      [...family.members].sort((a, b) => {
        const aSelf = a.relationshipToHead === 'SELF' ? 0 : 1;
        const bSelf = b.relationshipToHead === 'SELF' ? 0 : 1;
        return aSelf - bSelf;
      }),
    [family.members],
  );

  const effectivePatientId = patientId || (sortedMembers[0]?.id ?? '');
  const member = sortedMembers.find((item) => item.id === effectivePatientId);

  const visitsRequest = useCallback(
    (signal: AbortSignal) =>
      effectivePatientId
        ? medicalBooksApi.visits(
            family.id,
            effectivePatientId,
            visitPage,
            signal,
            contractId,
          )
        : Promise.resolve({ items: [], hasNextPage: false }),
    [family.id, effectivePatientId, visitPage, contractId],
  );
  const visitsQuery = useBookQuery(visitsRequest);
  const allVisits = visitsQuery.data?.items ?? [];
  const filteredVisits =
    encounterFilter === 'ALL'
      ? allVisits
      : encounterFilter === 'TELEHEALTH'
        ? allVisits.filter(
            (item) =>
              item.encounterType === 'TELEHEALTH' ||
              item.encounterType === 'TELEMEDICINE',
          )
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
              Đại diện: {family.representativeName} · {family.members.length}{' '}
              thành viên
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

      <div className="grid items-start gap-5 lg:grid-cols-[296px_minmax(0,1fr)]">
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

            {sortedMembers.length > 0 ? (
              <ul className="flex flex-wrap gap-1.5 lg:flex-col lg:gap-1">
                {sortedMembers.map((item) => {
                  const isSelected = item.id === member?.id;
                  return (
                    <li key={item.id} className="min-w-0 lg:w-full">
                      <button
                        type="button"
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
            />
          )}
        </aside>

        <div className="min-w-0">
          {member ? (
            <MemberBook
              key={member.id}
              familyId={family.id}
              contractId={contractId}
              member={member}
              tab={tab}
              timelineModal={timelineModal}
              setTimelineModal={setTimelineModal}
              selectedVisit={selectedVisit}
              visitsLoaded={Boolean(visitsQuery.data)}
              visitsError={visitsQuery.error}
              retryVisits={visitsQuery.reload}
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
  contractId,
  member,
  tab,
  timelineModal,
  setTimelineModal,
  selectedVisit,
  visitsLoaded,
  visitsError,
  retryVisits,
}: {
  familyId: string;
  contractId?: string;
  member: BookMember;
  tab: keyof typeof MEMBER_TABS;
  timelineModal: {
    visitId: string;
    initialSubTab: 'clinical' | 'prescription' | 'referral';
  } | null;
  setTimelineModal: (
    value: {
      visitId: string;
      initialSubTab: 'clinical' | 'prescription' | 'referral';
    } | null,
  ) => void;
  selectedVisit?: BookVisit;
  visitsLoaded: boolean;
  visitsError?: string;
  retryVisits: () => void;
}) {
  const [selectedTimelineEvent, setSelectedTimelineEvent] =
    useState<TimelineEvent | null>(null);
  const [downloadingDocId, setDownloadingDocId] = useState('');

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
            contractId={contractId}
            onOpenVisit={(visitId, defaultSubTab = 'clinical') =>
              setTimelineModal({ visitId, initialSubTab: defaultSubTab })
            }
            onSelectEvent={(event) => {
              if (event.canOpenDetail && event.link.encounterId) {
                const subTab =
                  event.type === 'PRESCRIPTION'
                    ? 'prescription'
                    : event.type === 'REFERRAL'
                      ? 'referral'
                      : 'clinical';
                setTimelineModal({
                  visitId: event.link.encounterId,
                  initialSubTab: subTab,
                });
                return;
              }
              setSelectedTimelineEvent(event);
            }}
          />
          <SharedEhrDetailModal
            event={selectedTimelineEvent}
            patientId={member.id}
            viewerRole="FAMILY_REP"
            busyId={downloadingDocId}
            onClose={() => setSelectedTimelineEvent(null)}
            onDownload={(docId, name) => {
              setDownloadingDocId(docId);
              void downloadBookDocument(familyId, member.id, docId, name).finally(
                () => setDownloadingDocId(''),
              );
            }}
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
                  Thông tin khám lâm sàng và đơn thuốc điện tử từ dòng thời gian
                  sức khỏe.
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
            onChange={(e) => setEncounterFilter(e.target.value)}
            className="h-7 rounded-lg border border-slate-200 bg-slate-50 px-2 text-[11px] font-medium text-slate-700 outline-none focus-visible:ring-2 focus-visible:ring-primary/30"
          >
            <option value="ALL">Tất cả</option>
            <option value="HOME_VISIT">Tại nhà</option>
            <option value="TELEHEALTH">Từ xa</option>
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
              onClick={() => setVisitId(item.id)}
            >
              <span className="block text-sm font-semibold tabular-nums">
                {visitLabel(item)}
              </span>
              <span className="mt-0.5 block truncate text-xs text-slate-600">
                {visitTypes[item.encounterType] ?? 'Buổi khám'}
                {item.diagnosis
                  ? ` · ${item.diagnosis}`
                  : item.encounterType === 'TELEHEALTH' ||
                      item.encounterType === 'TELEMEDICINE'
                    ? ' · Tư vấn Video'
                    : ''}
              </span>
            </button>
          </li>
        ))}
      </ul>
      <Pager
        page={page}
        next={hasNextPage}
        disabled={false}
        change={setPage}
        label="Phân trang lịch sử khám"
      />
    </section>
  );
}
