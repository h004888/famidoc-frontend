'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { encountersApi, type EncounterItem } from '@/lib/api/encounters.api';
import { medicalBooksApi, type BookFamily } from '@/lib/api/medical-books.api';
import { formatEncounterTime } from '@/lib/encounter-dual-lane';

function getTodayVnDateKey(): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Ho_Chi_Minh',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date());
  const y = parts.find((p) => p.type === 'year')?.value ?? '1970';
  const m = parts.find((p) => p.type === 'month')?.value ?? '01';
  const d = parts.find((p) => p.type === 'day')?.value ?? '01';
  return `${y}-${m}-${d}`;
}

function getSessionGroup(item: EncounterItem): 'MORNING' | 'AFTERNOON' {
  if (item.slotWindow === 'AFTERNOON') return 'AFTERNOON';
  if (item.slotWindow === 'MORNING') return 'MORNING';
  const hh = Number(formatEncounterTime(item.scheduledTime).split(':')[0] ?? '8');
  return hh >= 12 ? 'AFTERNOON' : 'MORNING';
}

function getFamilyTitle(item: EncounterItem): string {
  const careGroup = item.contract?.careGroupName?.trim();
  const baseName =
    item.contract?.familyUnit?.familyName ||
    item.contract?.familyRepresentativeName ||
    item.contract?.familyUnit?.representativeUser?.fullName ||
    item.contract?.familyUnit?.representativeUser?.name ||
    item.patient?.fullName ||
    'Gia đình';
  return careGroup ? `${careGroup} (${baseName})` : baseName;
}

function getFamilyAddress(item: EncounterItem): string {
  return (
    item.contract?.homeVisitAddress ||
    item.contract?.familyUnit?.homeAddress ||
    item.contract?.familyUnit?.address ||
    item.patient?.address ||
    'Chưa cập nhật địa chỉ'
  );
}

export function TodayBooksView() {
  const [encounters, setEncounters] = useState<EncounterItem[]>([]);
  const [families, setFamilies] = useState<BookFamily[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    const controller = new AbortController();
    let active = true;

    async function load() {
      setLoading(true);
      setError('');
      try {
        const [timetableRes, familiesRes] = await Promise.all([
          encountersApi.getDoctorTimetable({ page: 1, pageSize: 50 }),
          medicalBooksApi.families(1, controller.signal),
        ]);
        if (!active) return;
        setEncounters(Array.isArray(timetableRes?.data) ? timetableRes.data : []);
        setFamilies(Array.isArray(familiesRes?.items) ? familiesRes.items : []);
      } catch (err) {
        if (!active || controller.signal.aborted) return;
        setError(err instanceof Error ? err.message : 'Không thể tải danh sách sổ khám hôm nay.');
      } finally {
        if (active) setLoading(false);
      }
    }

    void load();
    return () => {
      active = false;
      controller.abort();
    };
  }, []);

  const todayKey = useMemo(() => getTodayVnDateKey(), []);

  const todayHomeVisits = useMemo(() => {
    return encounters.filter((item) => {
      const datePart = String(item.scheduledDate ?? '').slice(0, 10);
      return datePart === todayKey && item.encounterType === 'HOME_VISIT';
    });
  }, [encounters, todayKey]);

  const isDoctorDone = (item: EncounterItem) =>
    Boolean(item.doctorCompletedAt) || item.encounterStatus === 'COMPLETED';

  const pendingTodayVisits = useMemo(
    () => todayHomeVisits.filter((item) => !isDoctorDone(item)),
    [todayHomeVisits],
  );
  const completedTodayVisits = useMemo(
    () => todayHomeVisits.filter((item) => isDoctorDone(item)),
    [todayHomeVisits],
  );

  const morningVisits = useMemo(
    () => pendingTodayVisits.filter((item) => getSessionGroup(item) === 'MORNING'),
    [pendingTodayVisits],
  );
  const afternoonVisits = useMemo(
    () => pendingTodayVisits.filter((item) => getSessionGroup(item) === 'AFTERNOON'),
    [pendingTodayVisits],
  );

  const renderVisitGroup = (
    title: string,
    items: EncounterItem[],
    actionLabel = 'Mở sổ',
  ) => {
    if (items.length === 0) return null;
    return (
      <div className="space-y-2">
        <h3 className="text-sm font-semibold text-slate-900">{title}</h3>
        <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
          <table className="w-full border-collapse text-left text-sm text-slate-900">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-900">
                <th className="px-4 py-2.5">Giờ khám</th>
                <th className="px-4 py-2.5">Gia đình</th>
                <th className="px-4 py-2.5">Địa chỉ</th>
                <th className="px-4 py-2.5 text-right">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {items.map((item) => {
                const status = String(item.encounterStatus || '').toUpperCase();
                const isWaitingFamilyArrival =
                  !isDoctorDone(item) &&
                  String(item.encounterType || '').toUpperCase() === 'HOME_VISIT' &&
                  !item.familyConfirmedArrivalAt &&
                  status !== 'DISPUTED' &&
                  status !== 'NO_SHOW' &&
                  status !== 'CANCELLED';
                return (
                  <tr key={item.id} className="bg-white">
                    <td className="px-4 py-3 font-medium text-slate-900">
                      {formatEncounterTime(item.scheduledTime) || '--:--'}
                    </td>
                    <td className="px-4 py-3 font-medium text-slate-900">
                      <div>{getFamilyTitle(item)}</div>
                      {isWaitingFamilyArrival && (
                        <span className="mt-1 inline-flex items-center rounded-full border border-sky-200 bg-sky-50 px-2 py-0.5 text-[11px] font-semibold text-sky-800">
                          Đang khóa • Chờ gia đình xác nhận
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-slate-700">
                      <div>{getFamilyAddress(item)}</div>
                      {(item.contract?.onSiteContactName || item.contract?.onSiteContactPhone) && (
                        <div className="mt-0.5 text-xs text-slate-500">
                          Đầu mối:{' '}
                          {[item.contract.onSiteContactName, item.contract.onSiteContactPhone]
                            .filter(Boolean)
                            .join(' · ')}
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <Link
                        href={`/doctor/encounters?encounterId=${encodeURIComponent(item.id)}`}
                        className="inline-flex items-center rounded-md border border-slate-900 bg-white px-3 py-1.5 text-xs font-semibold text-slate-900 hover:bg-slate-100"
                      >
                        {actionLabel}
                      </Link>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    );
  };

  return (
    <div className="mx-auto max-w-5xl space-y-6 bg-white p-6 text-slate-900">
      <header className="border-b border-slate-200 pb-4">
        <h1 className="text-xl font-bold text-slate-900">Sổ khám sức khỏe gia đình</h1>
        <p className="mt-1 text-sm text-slate-700">
          Chọn buổi khám tại nhà hôm nay để bắt đầu ghi nhận hồ sơ cho từng thành viên.
        </p>
      </header>

      {error && (
        <div className="rounded-md border border-red-300 bg-white p-3 text-sm text-red-700">
          {error}
        </div>
      )}

      <section className="space-y-4">
        <h2 className="text-base font-semibold text-slate-900">Sổ cần mở hôm nay</h2>
        {loading ? (
          <p className="text-sm text-slate-700">Đang tải lịch khám hôm nay...</p>
        ) : todayHomeVisits.length === 0 ? (
          <div className="rounded-lg border border-slate-200 bg-white p-4 text-sm text-slate-900">
            Hôm nay không có lịch khám tại nhà.
          </div>
        ) : (
          <div className="space-y-4">
            {pendingTodayVisits.length === 0 && (
              <div className="rounded-lg border border-slate-200 bg-white p-4 text-sm text-slate-900">
                Đã khám xong toàn bộ các ca hôm nay.
              </div>
            )}
            {renderVisitGroup('Ca sáng', morningVisits)}
            {renderVisitGroup('Ca chiều', afternoonVisits)}
          </div>
        )}
      </section>

      {!loading && completedTodayVisits.length > 0 && (
        <section className="space-y-4">
          <h2 className="text-base font-semibold text-slate-900">Đã hoàn tất hôm nay</h2>
          {renderVisitGroup('Bác sĩ đã hoàn tất ca khám', completedTodayVisits, 'Xem tổng kết')}
        </section>
      )}

      <section className="space-y-3">
        <h2 className="text-base font-semibold text-slate-900">Tất cả gia đình</h2>
        {loading ? (
          <p className="text-sm text-slate-700">Đang tải danh sách gia đình...</p>
        ) : families.length === 0 ? (
          <div className="rounded-lg border border-slate-200 bg-white p-4 text-sm text-slate-700">
            Chưa có gia đình nào được phân công.
          </div>
        ) : (
          <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
            <table className="w-full border-collapse text-left text-sm text-slate-900">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-900">
                  <th className="px-4 py-2.5">Đại diện gia đình</th>
                  <th className="px-4 py-2.5">Thành viên</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {families.map((family) => (
                  <tr key={family.contractId || family.id} className="bg-white">
                    <td className="px-4 py-3 font-medium text-slate-900">
                      <div>{family.careGroupName || family.representativeName}</div>
                      {family.careGroupName && (
                        <div className="text-xs text-slate-500">
                          Đại diện: {family.representativeName}
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-3 text-slate-700">
                      {family.members.map((m) => m.fullName).join(', ') || '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
