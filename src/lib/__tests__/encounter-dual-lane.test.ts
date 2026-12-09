import { describe, expect, it } from 'vitest';
import {
  canFamilyConfirmAttendance,
  canFamilyReportDoctorAbsent,
  canFamilyReviewEncounter,
  deriveDualLaneState,
  formatEncounterTime,
  formatRemainingRecordDeadline,
} from '@/lib/encounter-dual-lane';
import type { EncounterItem } from '@/lib/api/encounters.api';

function makeEncounter(overrides: Partial<EncounterItem> = {}): EncounterItem {
  return {
    id: 'enc-1',
    contractId: 'con-1',
    doctorId: 'doc-1',
    encounterType: 'HOME_VISIT',
    category: 'PERIODIC_ROUTINE',
    scheduledDate: '2026-11-25',
    scheduledTime: '09:00:00',
    slotWindow: 'MORNING',
    encounterStatus: 'CONFIRMED',
    familyConfirmedArrivalAt: null,
    doctorCompletedAt: null,
    recordOverdueAt: null,
    clinicalEmrs: [],
    ...overrides,
  } as EncounterItem;
}

describe('encounter-dual-lane (2-tier Home Visit & 2-session SLA)', () => {
  it('không trả COMPLETED khi chỉ có 1 clinicalEmr finalized lẻ mà doctorCompletedAt == null', () => {
    const enc = makeEncounter({
      familyConfirmedArrivalAt: '2026-11-25T02:05:00.000Z',
      doctorCompletedAt: null,
      clinicalEmrs: [{ id: 'emr-1', patientId: 'pat-1', isFinalized: true }],
    });

    const state = deriveDualLaneState(enc, new Date('2026-11-25T11:35:00+07:00'));

    expect(state.reconciledStatus).toBe('PENDING_RECORD');
    expect(state.reconciledStatus).not.toBe('COMPLETED');
  });

  it('trả COMPLETED khi doctorCompletedAt != null và familyConfirmedArrivalAt != null', () => {
    const enc = makeEncounter({
      encounterStatus: 'COMPLETED',
      familyConfirmedArrivalAt: '2026-11-25T02:05:00.000Z',
      doctorCompletedAt: '2026-11-25T04:15:00.000Z',
      clinicalEmrs: [{ id: 'emr-1', patientId: 'pat-1', isFinalized: true }],
    });

    const state = deriveDualLaneState(enc, new Date('2026-11-25T11:35:00+07:00'));

    expect(state.reconciledStatus).toBe('COMPLETED');
    expect(state.allowReview).toBe(true);
  });

  it('đánh dấu isOverdue = true khi recordOverdueAt != null hoặc quá 23:59 ngày khám mà doctorCompletedAt == null', () => {
    const encPastMidnight = makeEncounter({
      doctorCompletedAt: null,
      recordOverdueAt: null,
    });
    const statePastMidnight = deriveDualLaneState(
      encPastMidnight,
      new Date('2026-11-26T00:05:00+07:00'),
    );
    expect((statePastMidnight as any).isOverdue).toBe(true);

    const encWithFlag = makeEncounter({
      doctorCompletedAt: null,
      recordOverdueAt: '2026-11-26T00:01:00+07:00',
    });
    const stateWithFlag = deriveDualLaneState(
      encWithFlag,
      new Date('2026-11-25T22:00:00+07:00'),
    );
    expect((stateWithFlag as any).isOverdue).toBe(true);
  });

  it('tính remainingRecordHours tới 23:59 cùng ngày (~13h lúc 11:35 cho ca Sáng), không dùng +90p + 24h', () => {
    const enc = makeEncounter({
      scheduledDate: '2026-11-25',
      scheduledTime: '09:00:00',
      slotWindow: 'MORNING',
      familyConfirmedArrivalAt: '2026-11-25T02:05:00.000Z',
      doctorCompletedAt: null,
    });

    const state = deriveDualLaneState(enc, new Date('2026-11-25T11:35:00+07:00'));

    expect(state.remainingRecordHours).toBe(13);
  });

  it('canFamilyReviewEncounter chỉ trả true khi allowReview=true, có doctorId và chưa có doctorReview', () => {
    const completedEnc = makeEncounter({
      encounterStatus: 'COMPLETED',
      familyConfirmedArrivalAt: '2026-11-25T02:05:00.000Z',
      doctorCompletedAt: '2026-11-25T04:15:00.000Z',
      doctorReview: null,
    });
    const completedLane = deriveDualLaneState(completedEnc, new Date('2026-11-25T11:35:00+07:00'));
    expect(canFamilyReviewEncounter(completedEnc, completedLane)).toBe(true);

    const reviewedEnc = makeEncounter({
      ...completedEnc,
      doctorReview: { id: 'rev-1', ratingStars: 5 },
    });
    expect(canFamilyReviewEncounter(reviewedEnc, completedLane)).toBe(false);

    const noShowEnc = makeEncounter({ encounterStatus: 'NO_SHOW', doctorReview: null });
    const noShowLane = deriveDualLaneState(noShowEnc, new Date('2026-11-25T11:35:00+07:00'));
    expect(canFamilyReviewEncounter(noShowEnc, noShowLane)).toBe(false);
  });

  it('TELEHEALTH hoàn tất (COMPLETED) hoặc đang WRAP_UP chuyển trạng thái chính xác mà không cần familyConfirmedArrivalAt', () => {
    const wrapUpVideo = makeEncounter({
      encounterType: 'TELEHEALTH',
      encounterStatus: 'WRAP_UP',
      familyConfirmedArrivalAt: null,
      clinicalEmrs: [],
    });
    const wrapUpLane = deriveDualLaneState(wrapUpVideo, new Date('2026-11-25T15:00:00+07:00'));
    expect(wrapUpLane.reconciledStatus).toBe('PENDING_RECORD');
    expect(wrapUpLane.familyStatusLabel).toBe('Chờ bác sĩ gửi lời dặn');

    const doneVideo = makeEncounter({
      encounterType: 'TELEHEALTH',
      encounterStatus: 'COMPLETED',
      familyConfirmedArrivalAt: null,
      doctorCompletedAt: '2026-11-25T08:30:00.000Z',
      clinicalEmrs: [],
      doctorReview: null,
    });
    const doneLane = deriveDualLaneState(doneVideo, new Date('2026-11-25T15:35:00+07:00'));
    expect(doneLane.reconciledStatus).toBe('COMPLETED');
    expect(doneLane.hasFinalizedRecord).toBe(true);
    expect(doneLane.allowReview).toBe(true);
    expect(canFamilyReviewEncounter(doneVideo, doneLane)).toBe(true);
  });

  it('formatEncounterTime xử lý ISO 1970, HH:mm, HH:mm:ss và null/rỗng', () => {
    expect(formatEncounterTime('1970-01-01T08:00:00.000Z')).toBe('08:00');
    expect(formatEncounterTime('08:00')).toBe('08:00');
    expect(formatEncounterTime('08:00:00')).toBe('08:00');
    expect(formatEncounterTime(null)).toBe('—');
    expect(formatEncounterTime('')).toBe('—');
  });

  it('canFamilyReportDoctorAbsent chỉ trả true khi đã quá giờ kết thúc khung ca (11:30 Sáng / 17:30 Chiều)', () => {
    const morningEnc = makeEncounter({
      scheduledDate: '2026-11-25T00:00:00.000Z',
      scheduledTime: '1970-01-01T08:00:00.000Z',
      slotWindow: 'MORNING',
      encounterStatus: 'CONFIRMED',
      familyConfirmedArrivalAt: null,
    });
    expect(canFamilyConfirmAttendance(morningEnc, new Date('2026-11-25T09:00:00+07:00'))).toBe(true);
    expect(canFamilyReportDoctorAbsent(morningEnc, new Date('2026-11-25T09:00:00+07:00'))).toBe(false);
    expect(canFamilyReportDoctorAbsent(morningEnc, new Date('2026-11-25T11:30:00+07:00'))).toBe(false);
    expect(canFamilyReportDoctorAbsent(morningEnc, new Date('2026-11-25T11:31:00+07:00'))).toBe(true);

    const afternoonEnc = makeEncounter({
      scheduledDate: '2026-11-25T00:00:00.000Z',
      scheduledTime: '1970-01-01T13:30:00.000Z',
      slotWindow: 'AFTERNOON',
      encounterStatus: 'CONFIRMED',
      familyConfirmedArrivalAt: null,
    });
    expect(canFamilyReportDoctorAbsent(afternoonEnc, new Date('2026-11-25T17:30:00+07:00'))).toBe(false);
    expect(canFamilyReportDoctorAbsent(afternoonEnc, new Date('2026-11-25T17:31:00+07:00'))).toBe(true);
  });

  it('R5: canFamilyConfirmAttendance chỉ trả true khi encounterStatus === CONFIRMED (loại trừ REQUESTED và PENDING_RECORD)', () => {
    const requestedEnc = makeEncounter({
      encounterStatus: 'REQUESTED',
      scheduledDate: '2026-11-25',
      scheduledTime: '08:00:00',
      familyConfirmedArrivalAt: null,
    });
    const pendingRecordEnc = makeEncounter({
      encounterStatus: 'PENDING_RECORD',
      scheduledDate: '2026-11-25',
      scheduledTime: '08:00:00',
      familyConfirmedArrivalAt: null,
    });
    const confirmedEnc = makeEncounter({
      encounterStatus: 'CONFIRMED',
      scheduledDate: '2026-11-25',
      scheduledTime: '08:00:00',
      familyConfirmedArrivalAt: null,
    });
    const now = new Date('2026-11-25T09:00:00+07:00');
    expect(canFamilyConfirmAttendance(requestedEnc, now)).toBe(false);
    expect(canFamilyConfirmAttendance(pendingRecordEnc, now)).toBe(false);
    expect(canFamilyConfirmAttendance(confirmedEnc, now)).toBe(true);
    expect(canFamilyReportDoctorAbsent(requestedEnc, new Date('2026-11-25T12:00:00+07:00'))).toBe(false);
  });

  it('R5: không cho phép đánh giá (allowReview=false) khi ca đang ở PENDING_RECORD chưa hoàn tất', () => {
    const pendingEnc = makeEncounter({
      encounterStatus: 'PENDING_RECORD',
      familyConfirmedArrivalAt: '2026-11-25T02:05:00.000Z',
      doctorCompletedAt: null,
      doctorReview: null,
    });
    const state = deriveDualLaneState(pendingEnc, new Date('2026-11-25T10:00:00+07:00'));
    expect(state.reconciledStatus).toBe('PENDING_RECORD');
    expect(state.allowReview).toBe(false);
    expect(canFamilyReviewEncounter(pendingEnc, state)).toBe(false);
  });

  it('R13: không tự động đóng autoClosedByTimeout sau 48h khi gia đình chưa xác nhận và formatRemainingRecordDeadline dùng 23:59 ngày khám', () => {
    const unconfirmedPast72h = makeEncounter({
      encounterStatus: 'CONFIRMED',
      scheduledDate: '2026-11-25',
      scheduledTime: '08:00:00',
      familyConfirmedArrivalAt: null,
      doctorCompletedAt: '2026-11-25T04:00:00.000Z',
    });
    const state = deriveDualLaneState(unconfirmedPast72h, new Date('2026-11-28T12:00:00+07:00'));
    expect(state.autoClosedByTimeout).toBe(false);
    expect(state.reconciledStatus).not.toBe('COMPLETED');

    const unconfirmedPastSession = makeEncounter({
      encounterStatus: 'CONFIRMED',
      scheduledDate: '2026-11-25',
      scheduledTime: '08:00:00',
      familyConfirmedArrivalAt: null,
      doctorCompletedAt: null,
    });
    const pastSessionState = deriveDualLaneState(
      unconfirmedPastSession,
      new Date('2026-11-25T12:00:00+07:00'),
    );
    expect(pastSessionState.reconciledStatus).toBe('ACTIVE');

    expect(formatRemainingRecordDeadline(5)).toBe('Còn 5 giờ (hạn 23:59 ngày khám)');
    expect(formatRemainingRecordDeadline(0)).toBe('Đã quá hạn 23:59 ngày khám');
  });

  it('B8: tách NO_SHOW khỏi DISPUTED và tôn trọng PENDING_RECORD / COMPLETED dù familyConfirmedArrivalAt == null', () => {
    const resolvedNoShow = makeEncounter({
      encounterStatus: 'NO_SHOW',
      familyConfirmedArrivalAt: null,
    });
    const noShowState = deriveDualLaneState(
      resolvedNoShow,
      new Date('2026-11-25T15:00:00+07:00'),
    );
    expect(noShowState.reconciledStatus).toBe('NO_SHOW');
    expect(noShowState.allowReview).toBe(false);

    const disputedEnc = makeEncounter({
      encounterStatus: 'DISPUTED',
      familyConfirmedArrivalAt: null,
    });
    expect(
      deriveDualLaneState(disputedEnc, new Date('2026-11-25T15:00:00+07:00')).reconciledStatus,
    ).toBe('DISPUTED');

    const releasedPending = makeEncounter({
      encounterStatus: 'PENDING_RECORD',
      familyConfirmedArrivalAt: null,
      doctorCompletedAt: null,
    });
    expect(
      deriveDualLaneState(releasedPending, new Date('2026-11-25T15:00:00+07:00')).reconciledStatus,
    ).toBe('PENDING_RECORD');

    const releasedCompleted = makeEncounter({
      encounterStatus: 'COMPLETED',
      familyConfirmedArrivalAt: null,
      doctorCompletedAt: '2026-11-25T04:15:00.000Z',
    });
    const completedState = deriveDualLaneState(
      releasedCompleted,
      new Date('2026-11-25T15:00:00+07:00'),
    );
    expect(completedState.reconciledStatus).toBe('COMPLETED');
    expect(completedState.allowReview).toBe(true);
  });
});
