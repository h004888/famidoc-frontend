import { describe, expect, it } from 'vitest';
import { isVisitDayReached, resolveVisitStep } from '../visit-flow';

describe('resolveVisitStep', () => {
  it('CONFIRMED + chưa có môi trường sống -> start', () => {
    expect(
      resolveVisitStep({
        encounterStatus: 'CONFIRMED',
        hasHomeEnvironment: false,
        finalizedCount: 0,
        presentCount: 2,
        hasPrescriptionPending: false,
      }),
    ).toBe('start');
  });

  it('CONFIRMED + có môi trường sống + finalizedCount=0 -> exam', () => {
    expect(
      resolveVisitStep({
        encounterStatus: 'CONFIRMED',
        hasHomeEnvironment: true,
        finalizedCount: 0,
        presentCount: 2,
        hasPrescriptionPending: false,
      }),
    ).toBe('exam');
  });

  it('finalizedCount === presentCount và hasPrescriptionPending=true -> prescription', () => {
    expect(
      resolveVisitStep({
        encounterStatus: 'IN_PROGRESS',
        hasHomeEnvironment: true,
        finalizedCount: 2,
        presentCount: 2,
        hasPrescriptionPending: true,
      }),
    ).toBe('prescription');
  });

  it('finalizedCount === presentCount, không còn đơn chờ, IN_PROGRESS/PENDING_RECORD -> finalize', () => {
    expect(
      resolveVisitStep({
        encounterStatus: 'IN_PROGRESS',
        hasHomeEnvironment: true,
        finalizedCount: 2,
        presentCount: 2,
        hasPrescriptionPending: false,
      }),
    ).toBe('finalize');
    expect(
      resolveVisitStep({
        encounterStatus: 'PENDING_RECORD',
        hasHomeEnvironment: true,
        finalizedCount: 1,
        presentCount: 1,
        hasPrescriptionPending: false,
      }),
    ).toBe('finalize');
  });

  it('COMPLETED/WRAP_UP -> complete', () => {
    expect(
      resolveVisitStep({
        encounterStatus: 'COMPLETED',
        hasHomeEnvironment: true,
        finalizedCount: 2,
        presentCount: 2,
        hasPrescriptionPending: false,
      }),
    ).toBe('complete');
    expect(
      resolveVisitStep({
        encounterStatus: 'WRAP_UP',
        hasHomeEnvironment: true,
        finalizedCount: 2,
        presentCount: 2,
        hasPrescriptionPending: false,
      }),
    ).toBe('complete');
  });
});

describe('resolveVisitStep với doctorCompletedAt (Task 1)', () => {
  it('CONFIRMED nhưng bác sĩ đã hoàn tất (doctorCompletedAt) -> complete', () => {
    expect(
      resolveVisitStep({
        encounterStatus: 'CONFIRMED',
        hasHomeEnvironment: true,
        finalizedCount: 1,
        presentCount: 1,
        hasPrescriptionPending: false,
        doctorCompletedAt: '2026-11-29T04:48:00Z',
      }),
    ).toBe('complete');
  });

  it('CONFIRMED, mọi thành viên có mặt đã chốt, chưa hoàn tất ca -> finalize', () => {
    expect(
      resolveVisitStep({
        encounterStatus: 'CONFIRMED',
        hasHomeEnvironment: true,
        finalizedCount: 1,
        presentCount: 1,
        hasPrescriptionPending: false,
        doctorCompletedAt: null,
      }),
    ).toBe('finalize');
  });
});

describe('isVisitDayReached', () => {
  it('trả true từ 00:00 giờ VN ngày khám và false nếu ngày khám ở tương lai', () => {
    expect(isVisitDayReached('2026-11-29', new Date('2026-11-28T17:00:00Z'))).toBe(true);
    expect(isVisitDayReached('2026-11-30', new Date('2026-11-28T17:00:00Z'))).toBe(false);
  });
});
