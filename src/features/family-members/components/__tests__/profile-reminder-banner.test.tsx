'use client';

import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { FamilyMembersView } from '../family-members-view';
import { contractsApi, patientsApi } from '@/lib/api';

describe('ProfileReminderBanner in FamilyMembersView', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    vi.spyOn(contractsApi, 'getFamilyGateStatus').mockResolvedValue({
      hasActiveContract: true,
      activeContract: {
        id: 'ctr-1',
        contractNumber: 'MC-REAL-001',
        memberCount: 2,
        endDate: '2027-01-01T00:00:00.000Z',
        packageName: 'Gói Trải Nghiệm',
        packageDescription: 'Chăm sóc tại nhà cơ bản',
        doctor: null,
      },
      pendingContract: null,
      familyUnit: {
        id: 'fam-1',
        homeAddress: '124 Nguyễn Đình Chiểu, Q.1',
        emergencyPhone: '0912345678',
        representativeName: 'Nguyễn Chủ Hộ',
      },
      patientCount: 1,
    });
    vi.spyOn(patientsApi, 'getFamilyMembers').mockResolvedValue([
      {
        id: 'pt-1',
        familyId: 'fam-1',
        fullName: 'Nguyễn Chủ Hộ',
        dateOfBirth: null as never,
        gender: null as never,
        relationshipToHead: 'SELF',
        status: 'ACTIVE',
        createdAt: '2026-11-14T00:00:00.000Z',
        updatedAt: '2026-11-14T00:00:00.000Z',
        profileCompleteness: {
          isComplete: false,
          missing: ['dateOfBirth', 'gender'],
        },
      } as never,
    ]);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('shows reminder banner and hides it for 7 days when dismissed with "Để sau"', async () => {
    const { unmount } = render(<FamilyMembersView />);

    await waitFor(() => {
      expect(screen.getByText(/Bổ sung ngày sinh, giới tính/i)).toBeInTheDocument();
    });

    await userEvent.click(screen.getByRole('button', { name: 'Để sau' }));

    expect(screen.queryByText(/Bổ sung ngày sinh, giới tính/i)).not.toBeInTheDocument();
    expect(localStorage.getItem('famidoc:profile-reminder-dismissed:fam-1')).not.toBeNull();

    unmount();

    render(<FamilyMembersView />);
    await waitFor(() => {
      expect(screen.getAllByText('Nguyễn Chủ Hộ').length).toBeGreaterThan(0);
    });
    expect(screen.queryByText(/Bổ sung ngày sinh, giới tính/i)).not.toBeInTheDocument();
  });
});
