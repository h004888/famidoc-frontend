'use client';

import React from 'react';
import { describe, it, expect } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { DoctorContractsInboundView } from '../doctor-contracts-inbound-view';
import type { FourPartyContract } from '@/features/four-party-contract';

const MOCK_DOCTOR_CONTRACTS: FourPartyContract[] = [
  {
    id: 'ct-doc-001',
    contractNumber: 'HĐ-4B-2026-0088',
    status: 'FACILITY_ASSIGNED',
    packageId: 'pkg-tam-dai',
    packageName: 'Gói Chăm Sóc Sức Khỏe Tam Đại',
    packagePrice: 12500000,
    durationMonths: 12,
    familyId: 'fam-102',
    familyRepresentativeName: 'Trần Văn Mạnh',
    familyRepresentativePhone: '0987654321',
    familyRepresentativeEmail: 'manh.tran@example.com',
    familyAddress: '456 Lê Văn Sỹ, Phường 14, Quận 3, TP.HCM',
    membersCount: 5,
    facilityId: 'fac-01',
    facilityName: 'Bệnh viện Đại học Y Dược TP.HCM',
    assignedDoctorId: 'doc-current',
    assignedDoctorName: 'BS. CKII Lê Hoàng Nam',
    createdAt: '2026-11-09T09:00:00.000Z',
    signatures: {
      family: {
        signedBy: 'Trần Văn Mạnh',
        signerRole: 'FAMILY',
        signedAt: '2026-11-09T09:15:00.000Z',
        sha256Hash: 'a1b2c3d4e5f6',
      },
      platform: {
        signedBy: 'FamiDoc Admin',
        signerRole: 'PLATFORM',
        signedAt: '2026-11-09T09:30:00.000Z',
        sha256Hash: 'b2c3d4e5f6a1',
      },
      facility: {
        signedBy: 'Đại diện Bệnh viện',
        signerRole: 'FACILITY',
        signedAt: '2026-11-09T09:45:00.000Z',
        sha256Hash: 'c3d4e5f6a1b2',
      },
    },
  },
  {
    id: 'ct-doc-002',
    contractNumber: 'HĐ-4B-2026-0099',
    status: 'ACTIVE',
    packageId: 'pkg-cao-tuoi',
    packageName: 'Gói Quản Lý Bệnh Mạn Tính Người Cao Tuổi',
    packagePrice: 8500000,
    durationMonths: 12,
    familyId: 'fam-105',
    familyRepresentativeName: 'Lê Thị Thu',
    familyRepresentativePhone: '0901234567',
    familyRepresentativeEmail: 'thu.le@example.com',
    familyAddress: '789 Nguyễn Đình Chiểu, Quận 3, TP.HCM',
    membersCount: 2,
    facilityId: 'fac-01',
    facilityName: 'Bệnh viện Đại học Y Dược TP.HCM',
    assignedDoctorId: 'doc-current',
    assignedDoctorName: 'BS. CKII Lê Hoàng Nam',
    createdAt: '2026-11-01T08:00:00.000Z',
    signatures: {
      family: {
        signedBy: 'Lê Thị Thu',
        signerRole: 'FAMILY',
        signedAt: '2026-11-01T08:15:00.000Z',
        sha256Hash: 'd4e5f6a1b2c3',
      },
      platform: {
        signedBy: 'FamiDoc Admin',
        signerRole: 'PLATFORM',
        signedAt: '2026-11-01T08:30:00.000Z',
        sha256Hash: 'e5f6a1b2c3d4',
      },
      facility: {
        signedBy: 'Đại diện Bệnh viện',
        signerRole: 'FACILITY',
        signedAt: '2026-11-01T08:45:00.000Z',
        sha256Hash: 'f6a1b2c3d4e5',
      },
      doctor: {
        signedBy: 'BS. CKII Lê Hoàng Nam',
        signerRole: 'DOCTOR',
        signedAt: '2026-11-01T09:00:00.000Z',
        sha256Hash: '1a2b3c4d5e6f',
      },
    },
  },
];

describe('Màn hình Bác sĩ: DoctorContractsInboundView (/doctor/contracts)', () => {
  it('renders assigned contracts list with proper metadata and contract number', () => {
    render(<DoctorContractsInboundView initialContracts={MOCK_DOCTOR_CONTRACTS} />);
    expect(screen.queryByText('HĐ-4B-2026-0088')).not.toBeInTheDocument();
    expect(screen.getByText('Trần Văn Mạnh')).toBeInTheDocument();
    expect(screen.getAllByText('Gói Chăm Sóc Sức Khỏe Tam Đại').length).toBeGreaterThan(0);

    expect(screen.queryByText('HĐ-4B-2026-0099')).not.toBeInTheDocument();
    expect(screen.getByText('Lê Thị Thu')).toBeInTheDocument();
  });

  it('renders status badges distinguishing pending medical review vs active care', () => {
    render(<DoctorContractsInboundView initialContracts={MOCK_DOCTOR_CONTRACTS} />);
    expect(screen.getAllByText(/Chờ bác sĩ ký/i).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/Đang phụ trách/i).length).toBeGreaterThan(0);
  });

  it('provides action link directing to contract detail and signing screen', () => {
    render(<DoctorContractsInboundView initialContracts={MOCK_DOCTOR_CONTRACTS} />);
    const reviewLink = screen.getByRole('link', { name: /Ký xác nhận/i });
    expect(reviewLink).toHaveAttribute('href', '/doctor/contracts/ct-doc-001');
  });

  it('renders an empty state container when no contracts are assigned to doctor', () => {
    render(<DoctorContractsInboundView initialContracts={[]} />);
    expect(screen.getByText(/Không có hợp đồng phù hợp/i)).toBeInTheDocument();
  });

  it('renders standard header and responsive container layout', () => {
    const { container } = render(<DoctorContractsInboundView initialContracts={MOCK_DOCTOR_CONTRACTS} />);

    expect(screen.getByRole('heading', { name: 'Quản lý Hợp đồng Phụ trách' })).toBeInTheDocument();

    // Main container
    const mainEl = container.querySelector('main');
    expect(mainEl).toHaveClass('max-w-7xl', 'mx-auto', 'space-y-4');

    // KPI filter strip & table
    expect(screen.getByRole('region', { name: 'Thống kê hợp đồng phụ trách' })).toBeInTheDocument();
    expect(screen.getByRole('table')).toBeInTheDocument();
  });

  it('shows "Chờ các bên còn lại ký (2/4)" instead of "Đang phụ trách" when doctor signed (2/4) on PENDING_APPROVAL', () => {
    const twoOfFourContract: FourPartyContract = {
      ...MOCK_DOCTOR_CONTRACTS[1],
      id: 'ct-doc-2of4',
      contractNumber: 'HĐ-4B-2026-0204',
      status: 'FAMILY_SIGNED',
      rawContractStatus: 'PENDING_APPROVAL',
      signatures: {
        family: MOCK_DOCTOR_CONTRACTS[1].signatures.family,
        doctor: MOCK_DOCTOR_CONTRACTS[1].signatures.doctor,
      },
    };

    render(<DoctorContractsInboundView initialContracts={[twoOfFourContract]} />);

    expect(screen.getByText('Chờ các bên còn lại ký (2/4)')).toBeInTheDocument();
    expect(screen.queryByText('Đang phụ trách')).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Xem hồ sơ/i })).toHaveAttribute(
      'href',
      '/doctor/contracts/ct-doc-2of4'
    );
  });

  it('shows "Chờ các bên còn lại ký (3/4)" when 3 parties have signed on PENDING_APPROVAL', () => {
    const threeOfFourContract: FourPartyContract = {
      ...MOCK_DOCTOR_CONTRACTS[1],
      id: 'ct-doc-3of4',
      contractNumber: 'HĐ-4B-2026-0304',
      status: 'FAMILY_SIGNED',
      rawContractStatus: 'PENDING_APPROVAL',
      signatures: {
        family: MOCK_DOCTOR_CONTRACTS[1].signatures.family,
        doctor: MOCK_DOCTOR_CONTRACTS[1].signatures.doctor,
        facility: MOCK_DOCTOR_CONTRACTS[1].signatures.facility,
      },
    };

    render(<DoctorContractsInboundView initialContracts={[threeOfFourContract]} />);

    expect(screen.getByText('Chờ các bên còn lại ký (3/4)')).toBeInTheDocument();
    expect(screen.queryByText('Đang phụ trách')).not.toBeInTheDocument();
  });

  it('shows "Đã thanh toán – chờ hiệu lực" when rawContractStatus is PENDING_ACTIVATION', () => {
    const pendingActivationContract: FourPartyContract = {
      ...MOCK_DOCTOR_CONTRACTS[1],
      id: 'ct-doc-pending-act',
      contractNumber: 'HĐ-4B-2026-0401',
      status: 'ACTIVE',
      rawContractStatus: 'PENDING_ACTIVATION',
    };

    render(<DoctorContractsInboundView initialContracts={[pendingActivationContract]} />);

    expect(screen.getByText('Đã thanh toán – chờ hiệu lực')).toBeInTheDocument();
    expect(screen.queryByText('Đang phụ trách')).not.toBeInTheDocument();
  });

  it('shows "Chờ gia đình ký" for DRAFT without family signature and does not count it in "Chờ bác sĩ ký" KPI', () => {
    const draftContract: FourPartyContract = {
      ...MOCK_DOCTOR_CONTRACTS[0],
      id: 'ct-doc-draft',
      contractNumber: 'HĐ-4B-2026-0500',
      status: 'DRAFT',
      rawContractStatus: 'DRAFT',
      signatures: {},
    };

    render(<DoctorContractsInboundView initialContracts={[draftContract]} />);

    expect(screen.getByText('Chờ gia đình ký')).toBeInTheDocument();
    const pendingKpiBtn = screen.getByRole('button', { name: /Chờ bác sĩ ký/i });
    expect(pendingKpiBtn).toHaveTextContent('0');
  });

  it('still shows "Đang phụ trách" for truly ACTIVE contracts with 4 signatures', () => {
    const activeContract: FourPartyContract = {
      ...MOCK_DOCTOR_CONTRACTS[1],
      id: 'ct-doc-active',
      status: 'ACTIVE',
      rawContractStatus: 'ACTIVE',
    };

    render(<DoctorContractsInboundView initialContracts={[activeContract]} />);

    expect(screen.getByText('Đang phụ trách')).toBeInTheDocument();
  });

  it('tách riêng KPI, bộ lọc và nút "Thẩm định hồ sơ" cho PENDING_DOCTOR_REVIEW khỏi "Chờ bác sĩ ký"', () => {
    const reviewContract: FourPartyContract = {
      ...MOCK_DOCTOR_CONTRACTS[0],
      id: 'ct-doc-review',
      contractNumber: 'HĐ-4B-2026-0601',
      status: 'DRAFT',
      rawContractStatus: 'PENDING_DOCTOR_REVIEW',
      familyRepresentativeName: 'Phạm Hoàng Long',
      signatures: {},
    };
    const rejectedContract: FourPartyContract = {
      ...MOCK_DOCTOR_CONTRACTS[0],
      id: 'ct-doc-rejected',
      contractNumber: 'HĐ-4B-2026-0602',
      status: 'CANCELLED',
      rawContractStatus: 'APPROVAL_REJECTED',
      familyRepresentativeName: 'Đỗ Minh Khoa',
      signatures: {},
    };

    render(
      <DoctorContractsInboundView
        initialContracts={[reviewContract, MOCK_DOCTOR_CONTRACTS[0], rejectedContract]}
      />
    );

    const reviewKpi = screen.getByRole('button', { name: /Chờ thẩm định sức khỏe/i });
    const signKpi = screen.getByRole('button', { name: /Chờ bác sĩ ký/i });
    expect(reviewKpi).toHaveTextContent('1');
    expect(signKpi).toHaveTextContent('1');
    expect(screen.getByText('Đã từ chối tiếp nhận')).toBeInTheDocument();

    const reviewActionLink = screen.getByRole('link', { name: /Thẩm định hồ sơ/i });
    expect(reviewActionLink).toHaveAttribute('href', '/doctor/contracts/ct-doc-review');

    // Lọc chỉ còn hợp đồng chờ thẩm định sức khỏe
    fireEvent.click(reviewKpi);
    expect(screen.getByText('Phạm Hoàng Long')).toBeInTheDocument();
    expect(screen.queryByText('Trần Văn Mạnh')).not.toBeInTheDocument();
    expect(screen.queryByText('Đỗ Minh Khoa')).not.toBeInTheDocument();
  });

  it('hiển thị DoctorContinuityPanel với nút Báo sự cố bất khả kháng ngay trên /doctor/contracts', () => {
    render(<DoctorContractsInboundView initialContracts={MOCK_DOCTOR_CONTRACTS} />);
    expect(screen.getByTestId('doctor-continuity-panel')).toBeInTheDocument();
    expect(screen.getByTestId('btn-open-report-incident')).toHaveTextContent(
      /Báo sự cố bất khả kháng/i,
    );
  });
});
