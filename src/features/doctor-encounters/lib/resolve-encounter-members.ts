import type { EncounterItem, EncounterPatient } from '@/lib/api/encounters.api';

function hasNonEmptyValue(value: string | string[] | null | undefined): boolean {
  if (value == null) return false;
  if (Array.isArray(value)) return value.length > 0;
  return value.trim().length > 0;
}

function mergePatient(
  existing: EncounterPatient,
  incoming: EncounterPatient,
): EncounterPatient {
  return {
    ...incoming,
    ...existing,
    fullName: existing.fullName?.trim() ? existing.fullName : incoming.fullName,
    dateOfBirth: existing.dateOfBirth ?? incoming.dateOfBirth,
    gender: existing.gender ?? incoming.gender,
    relationshipToHead: existing.relationshipToHead ?? incoming.relationshipToHead,
    phone: existing.phone ?? incoming.phone,
    address: existing.address ?? incoming.address,
    allergies:
      existing.allergies && existing.allergies.length > 0
        ? existing.allergies
        : incoming.allergies ?? existing.allergies,
    chronicDiseases: hasNonEmptyValue(existing.chronicDiseases)
      ? existing.chronicDiseases
      : incoming.chronicDiseases ?? existing.chronicDiseases,
  };
}

function isHouseholdHead(
  patient: EncounterPatient,
  contractRelationship?: string | null,
): boolean {
  const rel = patient.relationshipToHead ?? contractRelationship;
  return typeof rel === 'string' && rel.trim().toUpperCase() === 'SELF';
}

/**
 * Resolves all unique members associated with an encounter by unioning:
 * 1. `encounter.contract?.members`
 * 2. `encounter.participants`
 * 3. `encounter.patient` (fallback)
 *
 * Deduplicates by `patient.id`, merges richer fields across sources, and
 * orders household heads (`SELF`) first while preserving deterministic order.
 */
export function resolveEncounterMembers(
  encounter: EncounterItem | null | undefined,
): EncounterPatient[] {
  if (!encounter) return [];

  const byId = new Map<string, { patient: EncounterPatient; isHead: boolean }>();

  const upsert = (
    patient: EncounterPatient | null | undefined,
    contractRelationship?: string | null,
  ) => {
    if (!patient?.id) return;
    const headFlag = isHouseholdHead(patient, contractRelationship);
    const existing = byId.get(patient.id);
    if (!existing) {
      byId.set(patient.id, { patient, isHead: headFlag });
      return;
    }
    byId.set(patient.id, {
      patient: mergePatient(existing.patient, patient),
      isHead: existing.isHead || headFlag,
    });
  };

  for (const member of encounter.contract?.members ?? []) {
    upsert(member.patient, member.relationship);
  }

  for (const participant of encounter.participants ?? []) {
    upsert(participant.patient);
  }

  upsert(encounter.patient);

  const heads: EncounterPatient[] = [];
  const others: EncounterPatient[] = [];
  for (const entry of byId.values()) {
    if (entry.isHead) {
      heads.push(entry.patient);
    } else {
      others.push(entry.patient);
    }
  }

  return [...heads, ...others];
}
