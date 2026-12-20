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

  it('báo lỗi khi họ tên ngắn hơn 5 ký tự hoặc chứa số trong form thành viên', async () => {
    const onChange = vi.fn();
    render(
      <PreContractHealthIntakeSection
        requiredMemberCount={1}
        onChange={onChange}
      />
    );

    await screen.findByText('Nguyễn Văn An');
    fireEvent.click(screen.getByTestId('add-intake-member-btn'));
    const editor = await screen.findByTestId('intake-member-editor');
    const nameInput = editor.querySelector('input[placeholder="VD: Nguyễn Thị B"]') as HTMLInputElement;
    expect(nameInput).toBeTruthy();

    fireEvent.change(nameInput, { target: { value: 'An B' } });
    fireEvent.blur(nameInput);
    expect(screen.getByText('Họ và tên phải có ít nhất 5 ký tự.')).toBeInTheDocument();

    fireEvent.change(nameInput, { target: { value: 'Nguyen Van 2' } });
    fireEvent.blur(nameInput);
    expect(screen.getByText('Họ và tên chỉ được chứa chữ cái và khoảng trắng.')).toBeInTheDocument();
  });

  it('mở calendar cho trường Ngày sinh * và điền đúng định dạng dd/mm/yyyy khi chọn ngày', async () => {
    const onChange = vi.fn();
    render(
      <PreContractHealthIntakeSection
        requiredMemberCount={1}
        onChange={onChange}
      />
    );

    await screen.findByText('Nguyễn Văn An');
    fireEvent.click(screen.getByTestId('add-intake-member-btn'));
    const editor = await screen.findByTestId('intake-member-editor');
    const dobInput = editor.querySelector('input[placeholder="dd/mm/yyyy"]') as HTMLInputElement;
    expect(dobInput).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Chọn ngày sinh trên lịch' }));
    fireEvent.click(screen.getByRole('button', { name: /^1$/ }));
    expect(dobInput.value).toMatch(/^01\/\d{2}\/\d{4}$/);
  });

  it('chặn dấu "-" ở Chiều cao/Cân nặng, hỗ trợ Nhóm máu Khác, validate Bệnh nền và Dị ứng từng dòng khi blur', async () => {
    const onChange = vi.fn();
    render(
      <PreContractHealthIntakeSection
        requiredMemberCount={1}
        onChange={onChange}
      />
    );

    await screen.findByText('Nguyễn Văn An');
    fireEvent.click(screen.getByTestId('add-intake-member-btn'));
    const editor = await screen.findByTestId('intake-member-editor');

    // 1. Chiều cao nhập "-"
    const heightInput = editor.querySelector('input[placeholder="165"]') as HTMLInputElement;
    fireEvent.change(heightInput, { target: { value: '-' } });
    fireEvent.blur(heightInput);
    expect(screen.getByText(/Chiều cao phải là số từ 30 đến 250 cm/i)).toBeInTheDocument();

    // 2. Nhóm máu chọn "Khác" -> hiện ô nhập tay
    const bloodSelect = editor.querySelectorAll('select')[2] as HTMLSelectElement;
    fireEvent.change(bloodSelect, { target: { value: 'OTHER' } });
    const customBloodInput = await screen.findByPlaceholderText(/Nhập nhóm máu/i);
    fireEvent.change(customBloodInput, { target: { value: '-' } });
    fireEvent.blur(customBloodInput);
    expect(screen.getByText(/Nhóm máu tùy chỉnh/i)).toBeInTheDocument();
    fireEvent.change(customBloodInput, { target: { value: 'Rh null' } });
    fireEvent.blur(customBloodInput);
    expect(screen.queryByText(/Nhóm máu tùy chỉnh/i)).toBeNull();

    // 3. Bệnh nền nhập "-" và trùng lặp
    const chronicInput = editor.querySelector('input[placeholder*="Tăng huyết áp"]') as HTMLInputElement;
    fireEvent.change(chronicInput, { target: { value: '-' } });
    fireEvent.blur(chronicInput);
    expect(screen.getByText(/Mỗi tên bệnh nền/i)).toBeInTheDocument();

    fireEvent.change(chronicInput, { target: { value: 'Tăng huyết áp, Tăng huyết áp' } });
    fireEvent.blur(chronicInput);
    expect(screen.getByText(/bị trùng lặp/i)).toBeInTheDocument();

    // 4. Dị ứng validate từng dòng khi blur
    fireEvent.click(screen.getByRole('button', { name: /\+ Thêm dị ứng/i }));
    const allergenInput = screen.getByLabelText('Chất hoặc thuốc gây dị ứng 1');
    fireEvent.change(allergenInput, { target: { value: '-' } });
    fireEvent.blur(allergenInput);
    expect(screen.getByText(/Tên dị nguyên phải có ít nhất 2 ký tự/i)).toBeInTheDocument();

    const symptomInput = screen.getByLabelText('Triệu chứng gặp phải 1');
    fireEvent.change(symptomInput, { target: { value: '-' } });
    fireEvent.blur(symptomInput);
    expect(screen.getByText(/Triệu chứng dị ứng/i)).toBeInTheDocument();
  });
});
