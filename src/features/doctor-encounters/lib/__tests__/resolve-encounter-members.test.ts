import { describe, expect, it } from 'vitest';
import type { EncounterItem } from '@/lib/api/encounters.api';
import { resolveEncounterMembers } from '../resolve-encounter-members';

function makeEncounter(overrides: Partial<EncounterItem> = {}): EncounterItem {
  return {
    id: 'enc-1',
    contractId: 'con-1',
    doctorId: 'doc-1',
    scheduledDate: '2026-11-30',
    scheduledTime: '12:00:00',
    encounterType: 'HOME_VISIT',
    category: 'PERIODIC_ROUTINE',
    encounterStatus: 'PENDING_RECORD',
    ...overrides,
  };
}

describe('resolveEncounterMembers', () => {
  it('returns empty array for null or undefined encounter', () => {
    expect(resolveEncounterMembers(null)).toEqual([]);
    expect(resolveEncounterMembers(undefined)).toEqual([]);
  });

  it('unions partial contract.members with participants so household head is never shadowed', () => {
    const encounter = makeEncounter({
      contract: {
        id: 'con-1',
        members: [
          {
            id: 'cm-child',
            patientId: 'pat-child',
            relationship: 'CHILD',
            patient: {
              id: 'pat-child',
              fullName: 'Nguyễn Minh Hiếu',
              relationshipToHead: 'CHILD',
            },
          },
        ],
      },
      participants: [
        {
          id: 'part-head',
          patientId: 'pat-head',
          attendanceStatus: 'PLANNED',
          patient: {
            id: 'pat-head',
            fullName: 'Nguyễn Hoài Nam',
            relationshipToHead: 'SELF',
          },
        },
        {
          id: 'part-child',
          patientId: 'pat-child',
          attendanceStatus: 'EXAMINED',
          patient: {
            id: 'pat-child',
            fullName: 'Nguyễn Minh Hiếu',
            relationshipToHead: 'CHILD',
          },
        },
      ],
    });

    const result = resolveEncounterMembers(encounter);
    expect(result.map((p) => p.id)).toEqual(['pat-head', 'pat-child']);
    expect(result.map((p) => p.fullName)).toEqual(['Nguyễn Hoài Nam', 'Nguyễn Minh Hiếu']);
  });

  it('orders SELF member first when relationship is only specified on contract.members', () => {
    const encounter = makeEncounter({
      contract: {
        id: 'con-1',
        members: [
          {
            id: 'cm-1',
            patientId: 'pat-2',
            relationship: 'SPOUSE',
            patient: { id: 'pat-2', fullName: 'Trần Thị B' },
          },
          {
            id: 'cm-2',
            patientId: 'pat-1',
            relationship: 'SELF',
            patient: { id: 'pat-1', fullName: 'Nguyễn Văn A' },
          },
        ],
      },
    });

    const result = resolveEncounterMembers(encounter);
    expect(result.map((p) => p.id)).toEqual(['pat-1', 'pat-2']);
  });

  it('deduplicates by patient.id and merges richer fields across sources', () => {
    const encounter = makeEncounter({
      contract: {
        id: 'con-1',
        members: [
          {
            id: 'cm-1',
            patientId: 'pat-1',
            patient: {
              id: 'pat-1',
              fullName: 'Nguyễn Văn A',
              allergies: [],
            },
          },
        ],
      },
      participants: [
        {
          id: 'part-1',
          patientId: 'pat-1',
          patient: {
            id: 'pat-1',
            fullName: 'Nguyễn Văn A',
            dateOfBirth: '1985-05-20',
            allergies: ['Penicillin'],
            chronicDiseases: ['Tăng huyết áp'],
          },
        },
      ],
      patient: {
        id: 'pat-1',
        fullName: 'Nguyễn Văn A',
        phone: '0901234567',
      },
    });

    const result = resolveEncounterMembers(encounter);
    expect(result).toHaveLength(1);
    expect(result[0]).toMatchObject({
      id: 'pat-1',
      fullName: 'Nguyễn Văn A',
      dateOfBirth: '1985-05-20',
      phone: '0901234567',
      allergies: ['Penicillin'],
      chronicDiseases: ['Tăng huyết áp'],
    });
  });

  it('includes encounter.patient fallback even when contract.members and participants are present or empty', () => {
    const fallbackOnly = makeEncounter({
      patient: { id: 'pat-solo', fullName: 'Lê Thị C' },
    });
    expect(resolveEncounterMembers(fallbackOnly).map((p) => p.id)).toEqual(['pat-solo']);

    const combined = makeEncounter({
      contract: {
        id: 'con-1',
        members: [
          {
            id: 'cm-1',
            patientId: 'pat-1',
            patient: { id: 'pat-1', fullName: 'Thành viên 1' },
          },
        ],
      },
      patient: { id: 'pat-2', fullName: 'Thành viên 2' },
    });
    expect(resolveEncounterMembers(combined).map((p) => p.id)).toEqual(['pat-1', 'pat-2']);
  });

  it('ignores entries without patient or without patient.id and preserves insertion order without SELF', () => {
    const encounter = makeEncounter({
      contract: {
        id: 'con-1',
        members: [
          { id: 'cm-missing', patientId: 'pat-missing' },
          { id: 'cm-1', patientId: 'pat-1', patient: { id: 'pat-1', fullName: 'A' } },
        ],
      },
      participants: [
        { id: 'part-no-patient', patientId: 'pat-x' },
        { id: 'part-2', patientId: 'pat-2', patient: { id: 'pat-2', fullName: 'B' } },
      ],
    });

    expect(resolveEncounterMembers(encounter).map((p) => p.id)).toEqual(['pat-1', 'pat-2']);
  });
});
