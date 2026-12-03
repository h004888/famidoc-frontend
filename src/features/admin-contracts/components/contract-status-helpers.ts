import { type FourPartyContract } from '@/features/four-party-contract';
import type { StaffingContractItem } from '@/lib/api';

export type AdminStatusFilter =
  | 'ALL'
  | 'READY_FOR_ADMIN'
  | 'WAITING_FAMILY'
  | 'PENDING_PAYMENT'
  | 'ACTIVE'
  | 'CANCELLED';

export type StaffingStatusFilter =
  | 'ALL'
  | 'DRAFT'
  | 'READY_FOR_ADMIN'
  | 'ACTIVE'
  | 'TERMINATED';

export interface PartySignatureState {
  key: 'A' | 'B' | 'C' | 'D';
  roleLabel: string;
  signed: boolean;
  isAdminTurn: boolean;
  signedAt?: string;
}

export function hasDocumensoSigningEnvelope(contract: FourPartyContract): boolean {
  return contract.documensoEnvelopeId !== null && contract.documensoEnvelopeId !== '';
}

export function isContractReadyForAdminSign(contract: FourPartyContract): boolean {
  const familySigned = Boolean(contract.signatures?.family);
  const adminSigned = Boolean(contract.signatures?.platform);
  return (
    hasDocumensoSigningEnvelope(contract) &&
    familySigned &&
    !adminSigned &&
    contract.status !== 'ACTIVE' &&
    contract.status !== 'CANCELLED'
  );
}

export function getPartySignatureMatrix(contract: FourPartyContract): PartySignatureState[] {
  const sigs = contract.signatures ?? {};
  const familySigned = Boolean(sigs.family);
  const readyForAdmin = isContractReadyForAdminSign(contract);

  return [
    {
      key: 'A',
      roleLabel: 'Bên A (Gia đình)',
      signed: familySigned,
      isAdminTurn: false,
      signedAt: sigs.family?.signedAt,
    },
    {
      key: 'B',
      roleLabel: 'Bên B (CSYT)',
      signed: Boolean(sigs.facility),
      isAdminTurn: false,
      signedAt: sigs.facility?.signedAt,
    },
    {
      key: 'C',
      roleLabel: 'Bên C (Bác sĩ)',
      signed: Boolean(sigs.doctor),
      isAdminTurn: false,
      signedAt: sigs.doctor?.signedAt,
    },
    {
      key: 'D',
      roleLabel: 'Bên D (Admin nền tảng)',
      signed: Boolean(sigs.platform),
      isAdminTurn: readyForAdmin,
      signedAt: sigs.platform?.signedAt,
    },
  ];
}

export function matchesStaffingStatusFilter(
  item: StaffingContractItem,
  filter: StaffingStatusFilter
): boolean {
  if (filter === 'ALL') return true;
  if (filter === 'READY_FOR_ADMIN') {
    return isStaffingReadyForAdminSign(item);
  }
  return item.status === filter;
}

export function isStaffingReadyForAdminSign(item: StaffingContractItem): boolean {
  return (
    item.rawStatus === 'PENDING_ADMIN_SIGNATURE' ||
    (item.status === 'DRAFT' && item.facilitySigned && !item.adminSigned)
  );
}

export function formatShortDate(dateStr?: string): string {
  if (!dateStr) return '—';
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('vi-VN');
}
