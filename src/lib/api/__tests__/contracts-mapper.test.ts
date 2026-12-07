import { describe, it, expect } from 'vitest';
import {
  mapMedicalContractToFourParty,
  type MedicalContractDetailDto,
} from '../contracts.api';

describe('mapMedicalContractToFourParty (multi-contract care groups)', () => {
  it('ưu tiên homeVisitAddress của hợp đồng thay vì familyUnit.homeAddress và map đủ careGroupName, isProxyRegistration, onSiteContact*', () => {
    const dto: MedicalContractDetailDto = {
      id: 'ctr-2',
      contractNumber: 'MC-PARENTS-02',
      contractStatus: 'ACTIVE',
      totalAmount: 12000000,
      startDate: '2026-12-01',
      endDate: '2027-12-01',
      createdAt: '2026-12-01T00:00:00.000Z',
      memberCount: 2,
      careGroupName: 'Bố mẹ Q.3',
      isProxyRegistration: true,
      homeVisitAddress: '45 Nguyễn Đình Chiểu, Q.3, TP.HCM',
      onSiteContactName: 'Nguyễn Văn Bố',
      onSiteContactPhone: '0912345678',
      onSiteContactRelation: 'Bố',
      familyUnit: {
        id: 'fam-1',
        homeAddress: '10 Nguyễn Thị Thập, Q.7, TP.HCM',
        emergencyPhone: '0909111222',
        representativeUser: {
          fullName: 'Nguyễn Minh',
          email: 'minh@example.com',
          phoneNumber: '0909111222',
        },
      },
      servicePackage: {
        id: 'pkg-1',
        packageName: 'Gói Lão Khoa',
        durationMonths: 12,
      },
    };

    const mapped = mapMedicalContractToFourParty(dto);

    expect(mapped.familyAddress).toBe('45 Nguyễn Đình Chiểu, Q.3, TP.HCM');
    expect(mapped.homeVisitAddress).toBe('45 Nguyễn Đình Chiểu, Q.3, TP.HCM');
    expect(mapped.careGroupName).toBe('Bố mẹ Q.3');
    expect(mapped.isProxyRegistration).toBe(true);
    expect(mapped.onSiteContactName).toBe('Nguyễn Văn Bố');
    expect(mapped.onSiteContactPhone).toBe('0912345678');
    expect(mapped.onSiteContactRelation).toBe('Bố');
  });
});
