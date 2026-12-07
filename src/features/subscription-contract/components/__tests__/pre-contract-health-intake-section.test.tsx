import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { PreContractHealthIntakeSection } from '../pre-contract-health-intake-section';
import { patientsApi } from '@/lib/api';

vi.mock('@/lib/api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/api')>();
  return {
    ...actual,
    patientsApi: {
      ...actual.patientsApi,
      getFamilyMembers: vi.fn(),
      createFamilyMember: vi.fn(),
      updateFamilyMember: vi.fn(),
      addMemberAllergy: vi.fn(),
      deleteMemberAllergy: vi.fn(),
      uploadMemberDocument: vi.fn(),
      deleteMemberDocument: vi.fn(),
    },
  };
});

const existingMember = {
  id: 'pat-self-1',
  fullName: 'Nguyễn Văn An',
  dateOfBirth: '1985-05-10',
  gender: 'MALE' as const,
  relationshipToHead: 'SELF',
  bloodType: 'O+',
  heightCm: 170,
  weightKg: 65,
  chronicDiseases: '',
  currentMedications: '',
  surgicalAndHospitalHistory: '',
  allergies: [],
  documents: [],
  status: 'ACTIVE' as const,
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
};

describe('PreContractHealthIntakeSection (inline validation, bloodType clear, editorError reset)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.sessionStorage.clear();
    vi.mocked(patientsApi.getFamilyMembers).mockResolvedValue([existingMember] as never);
    vi.mocked(patientsApi.updateFamilyMember).mockResolvedValue({
      ...existingMember,
      bloodType: null,
    } as never);
  });

  it('chặn lưu khi thiếu họ tên hoặc chiều cao ngoài ngưỡng và xóa editorError khi bấm "Đóng" / "Hủy"', async () => {
    const onChange = vi.fn();
    render(
      <PreContractHealthIntakeSection
        requiredMemberCount={2}
        onChange={onChange}
      />
    );

    await screen.findByText('Nguyễn Văn An');

    // Mở biểu mẫu thêm mới thành viên
    fireEvent.click(screen.getByTestId('add-intake-member-btn'));
    expect(screen.getByTestId('intake-member-editor')).toBeInTheDocument();

    // Bấm lưu khi chưa điền họ tên -> hiện lỗi inline và không gọi API
    fireEvent.click(screen.getByRole('button', { name: /Lưu hồ sơ thành viên/i }));
    expect(screen.getByRole('alert')).toBeInTheDocument();
    expect(patientsApi.createFamilyMember).not.toHaveBeenCalled();

    // Bấm "Đóng" -> đóng editor và xóa editorError cũ
    fireEvent.click(screen.getByRole('button', { name: /^Đóng$/i }));
    expect(screen.queryByTestId('intake-member-editor')).toBeNull();

    // Mở lại editor -> không còn lỗi cũ
    fireEvent.click(screen.getByTestId('add-intake-member-btn'));
    expect(screen.queryByRole('alert')).toBeNull();

    // Gây lỗi lại rồi bấm "Hủy" -> cũng xóa editorError
    fireEvent.click(screen.getByRole('button', { name: /Lưu hồ sơ thành viên/i }));
    expect(screen.getByRole('alert')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /^Hủy$/i }));
    expect(screen.queryByTestId('intake-member-editor')).toBeNull();

    fireEvent.click(screen.getByTestId('add-intake-member-btn'));
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('gửi bloodType rỗng ("") khi người dùng xóa nhóm máu về "Chưa rõ" ở chế độ chỉnh sửa', async () => {
    const onChange = vi.fn();
    render(
      <PreContractHealthIntakeSection
        requiredMemberCount={1}
        onChange={onChange}
      />
    );

    await screen.findByText('Nguyễn Văn An');

    fireEvent.click(
      screen.getByRole('button', { name: /Cập nhật hồ sơ|Chỉnh sửa/i })
    );

    const editor = await screen.findByTestId('intake-member-editor');
    const bloodSelect = Array.from(editor.querySelectorAll('select')).find((sel) =>
      Array.from(sel.options).some((opt) => opt.value === 'O+')
    ) as HTMLSelectElement | undefined;
    expect(bloodSelect).toBeDefined();
    expect(bloodSelect!.value).toBe('O+');

    fireEvent.change(bloodSelect!, { target: { value: '' } });
    fireEvent.click(screen.getByRole('button', { name: /Lưu hồ sơ thành viên/i }));

    await waitFor(() => {
      expect(patientsApi.updateFamilyMember).toHaveBeenCalledWith(
        'pat-self-1',
        expect.objectContaining({
          bloodType: '',
        })
      );
    });
  });

  it('tách thành viên đang thuộc gói khác vào mục thu gọn bị khóa và không tự chọn SELF ở chế độ đăng ký hộ (PROXY)', async () => {
    const onChange = vi.fn();
    vi.mocked(patientsApi.getFamilyMembers).mockResolvedValueOnce([
      {
        ...existingMember,
        id: 'pat-self-1',
        fullName: 'Nguyễn Văn An',
        relationshipToHead: 'SELF',
        membershipStatus: 'LOCKED_ACTIVE',
        lockedContract: {
          id: 'ctr-1',
          contractNumber: 'FD-001',
          careGroupName: 'Gia đình nhỏ Q.7',
          status: 'ACTIVE',
          doctorName: 'BS. A',
        },
      },
      {
        ...existingMember,
        id: 'pat-parent-1',
        fullName: 'Ông Nguyễn Văn Hùng',
        relationshipToHead: 'PARENT',
        chronicDiseases: 'Tăng huyết áp',
        allergies: [{ id: 'al-1', allergenName: 'Không', allergenType: 'DRUG', severity: 'MILD' }],
        membershipStatus: 'AVAILABLE',
        lockedContract: null,
      },
    ] as never);

    render(
      <PreContractHealthIntakeSection
        requiredMemberCount={1}
        registrationMode="PROXY"
        onChange={onChange}
      />
    );

    await screen.findByText('Ông Nguyễn Văn Hùng');
    expect(screen.getByTestId('intake-locked-members-section')).toBeInTheDocument();

    const lastCall = onChange.mock.calls[onChange.mock.calls.length - 1]?.[0];
    expect(lastCall.selectedPatientIds).toEqual(['pat-parent-1']);
    expect(lastCall.selfLockedByOtherContract).toEqual(
      expect.objectContaining({
        contractId: 'ctr-1',
        careGroupName: 'Gia đình nhỏ Q.7',
      })
    );

    // Mở rộng danh sách thành viên bị khóa
    fireEvent.click(screen.getByRole('button', { name: /Đang thuộc gói chăm sóc khác/i }));
    const lockedCard = screen.getByTestId('intake-locked-member-card-pat-self-1');
    expect(lockedCard).toHaveTextContent('Gia đình nhỏ Q.7');
    expect(lockedCard.querySelector('input[type="checkbox"]')).toBeDisabled();
  });
});
