import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { MemberExamWizard } from '../member-exam-wizard';
import { medicalBooksApi, type BookVisitDetail } from '@/lib/api/medical-books.api';
import { patientsApi } from '@/lib/api/patients.api';
import { icd10Api } from '@/lib/api/icd10.api';
import type { EncounterItem, EncounterPatient } from '@/lib/api/encounters.api';

vi.mock('@/lib/api/icd10.api', () => ({
  icd10Api: {
    search: vi.fn(),
  },
}));

vi.mock('@/lib/api/medical-books.api', () => ({
  medicalBooksApi: {
    saveDraft: vi.fn(),
    confirm: vi.fn(),
    visit: vi.fn(),
    updateVisitPatientProfile: vi.fn(),
  },
}));

vi.mock('@/lib/api/patients.api', () => ({
  patientsApi: {
    addMemberVitalSign: vi.fn(),
  },
}));

const baseEncounter: EncounterItem = {
  id: 'enc-1',
  contractId: 'con-1',
  doctorId: 'doc-1',
  scheduledDate: '2026-11-26T00:00:00.000Z',
  scheduledTime: '1970-01-01T08:30:00.000Z',
  encounterType: 'HOME_VISIT',
  category: 'PERIODIC_ROUTINE',
  encounterStatus: 'IN_PROGRESS',
  contract: {
    id: 'con-1',
    familyUnit: {
      id: 'fam-1',
      familyName: 'Gia đình A',
      representativeUser: { id: 'rep-1', name: 'Chủ hộ' },
    },
  },
};

const baseMember: EncounterPatient = {
  id: 'pat-1',
  fullName: 'Nguyễn Văn An',
  dateOfBirth: '1990-01-01',
  gender: 'MALE',
  allergies: [],
};

function makeVisitDetail(overrides: Partial<BookVisitDetail> = {}): BookVisitDetail {
  return {
    id: 'enc-1',
    encounterType: 'HOME_VISIT',
    scheduledDate: '2026-11-26T00:00:00.000Z',
    scheduledTime: '1970-01-01T08:30:00.000Z',
    doctorName: 'BS. Minh',
    isFinalized: false,
    finalizedAt: null,
    patient: {
      id: 'pat-1',
      fullName: 'Nguyễn Văn An',
      dateOfBirth: '1990-01-01',
      relationshipToHead: 'SELF',
      familyId: 'fam-1',
      gender: 'MALE',
    },
    exam: null,
    vitals: null,
    recipient: { id: 'rep-1', name: 'Chủ hộ' },
    prescription: null,
    ...overrides,
  };
}

async function fillExamAndSelectPrimaryIcd(icd = 'J06.9', nameVi = 'Viêm họng cấp', longTermEligible = false) {
  vi.mocked(icd10Api.search).mockResolvedValue([
    {
      code: icd,
      nameVi,
      nameEn: nameVi,
      chapter: 'X',
      daggerAsterisk: null,
      allowedAsPrimary: true,
      longTermEligible,
    },
  ]);

  fireEvent.change(screen.getByLabelText(/Lý do khám/i), {
    target: { value: 'Ho 3 ngày' },
  });
  fireEvent.change(screen.getByLabelText(/Kết quả thăm khám/i), {
    target: { value: 'Phổi trong' },
  });
  fireEvent.change(screen.getByLabelText(/Kế hoạch điều trị/i), {
    target: { value: 'Theo dõi tại nhà' },
  });

  const primaryInput = screen.getByLabelText(/Bệnh chính \(ICD-10\)/i);
  fireEvent.change(primaryInput, { target: { value: icd } });
  const option = await screen.findByRole('option', { name: new RegExp(icd, 'i') });
  fireEvent.click(option);
}

function openPrescriptionSection() {
  const checkbox = screen.getByLabelText(/Kê đơn thuốc/i) as HTMLInputElement;
  if (!checkbox.checked) {
    fireEvent.click(checkbox);
  }
}

describe('MemberExamWizard (Tasks 10, 13, 14, 14A, 15, 16)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(medicalBooksApi.saveDraft).mockResolvedValue({
      encounterId: 'enc-1',
      emrId: 'emr-1',
      isFinalized: false,
      savedAt: '2026-11-26T09:00:00.000Z',
    });
    vi.mocked(medicalBooksApi.confirm).mockResolvedValue({
      encounterId: 'enc-1',
      finalizedAt: '2026-11-26T09:05:00.000Z',
    });
  });

  it('Task 10: lỗi lưu nháp không bị nuốt, hiện alert và nút Thử lại', async () => {
    vi.mocked(medicalBooksApi.saveDraft)
      .mockRejectedValueOnce(new Error('Mất kết nối'))
      .mockResolvedValueOnce({
        encounterId: 'enc-1',
        emrId: 'emr-1',
        isFinalized: false,
        savedAt: '2026-11-26T09:00:00.000Z',
      });

    render(
      <MemberExamWizard
        encounterId="enc-1"
        encounter={baseEncounter}
        member={baseMember}
        initialVisitDetail={makeVisitDetail()}
        onBackToOverview={vi.fn()}
        onFinalized={vi.fn()}
      />,
    );

    fireEvent.change(screen.getByLabelText(/Lý do khám/i), {
      target: { value: 'Ho' },
    });
    fireEvent.change(screen.getByLabelText(/Kết quả thăm khám/i), {
      target: { value: 'Ổn' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Lưu nháp/i }));

    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toContain('Mất kết nối');
    expect(screen.getByLabelText(/Lý do khám/i)).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /Thử lại/i }));
    await waitFor(() => {
      expect(screen.getByText(/Đã lưu nháp/i)).toBeTruthy();
    });
  });

  it('Task 13: prefill sinh hiệu DRAFT, gửi weightKg trong saveDraft, validate SpO2, confirm gửi vitals và không gọi addMemberVitalSign', async () => {
    render(
      <MemberExamWizard
        encounterId="enc-1"
        encounter={baseEncounter}
        member={baseMember}
        initialVisitDetail={makeVisitDetail({
          vitals: {
            systolicBp: 118,
            weightKg: 61,
            recordedAt: '2026-11-26T08:00:00.000Z',
            source: 'DRAFT',
          },
        })}
        onBackToOverview={vi.fn()}
        onFinalized={vi.fn()}
      />,
    );

    expect((screen.getByLabelText(/Huyết áp tâm thu/i) as HTMLInputElement).value).toBe('118');
    expect((screen.getByLabelText(/Cân nặng/i) as HTMLInputElement).value).toBe('61');

    await fillExamAndSelectPrimaryIcd();
    fireEvent.change(screen.getByLabelText(/SpO2/i), { target: { value: '150' } });
    fireEvent.click(screen.getByRole('button', { name: /Lưu nháp/i }));

    expect((await screen.findByRole('alert')).textContent).toContain('SpO2 phải từ 50 đến 100');
    expect(medicalBooksApi.saveDraft).not.toHaveBeenCalled();

    fireEvent.change(screen.getByLabelText(/SpO2/i), { target: { value: '98' } });
    fireEvent.change(screen.getByLabelText(/Cân nặng/i), { target: { value: '62.5' } });
    fireEvent.click(screen.getByRole('button', { name: /Lưu nháp/i }));

    await waitFor(() => {
      expect(medicalBooksApi.saveDraft).toHaveBeenCalledWith(
        'enc-1',
        expect.objectContaining({
          vitals: expect.objectContaining({ weightKg: 62.5, spo2: 98, systolicBp: 118 }),
        }),
      );
    });

    fireEvent.click(screen.getByRole('button', { name: /Xác nhận trang khám/i }));

    await waitFor(() => {
      expect(medicalBooksApi.confirm).toHaveBeenCalledWith(
        'enc-1',
        expect.objectContaining({
          vitals: expect.objectContaining({ weightKg: 62.5, spo2: 98, systolicBp: 118 }),
        }),
      );
    });
    expect(patientsApi.addMemberVitalSign).not.toHaveBeenCalled();
  });

  it('Task 14 & 14A: đơn thuốc đủ trường, không default ẩn, chặn thiếu người nhận, gửi đủ clinicalContext + activeIngredient', async () => {
    render(
      <MemberExamWizard
        encounterId="enc-1"
        encounter={baseEncounter}
        member={baseMember}
        initialVisitDetail={makeVisitDetail()}
        onBackToOverview={vi.fn()}
        onFinalized={vi.fn()}
      />,
    );

    await fillExamAndSelectPrimaryIcd();
    openPrescriptionSection();

    fireEvent.change(screen.getByPlaceholderText(/Tên thuốc/i), {
      target: { value: 'Paracetamol' },
    });
    fireEvent.change(screen.getByPlaceholderText(/Liều dùng/i), {
      target: { value: '1 viên' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Xác nhận trang khám/i }));

    const alertMissing = await screen.findByRole('alert');
    expect(alertMissing.textContent).toContain('Dòng 1: thiếu');
    expect(medicalBooksApi.confirm).not.toHaveBeenCalled();

    fireEvent.change(screen.getByPlaceholderText(/Hoạt chất/i), {
      target: { value: 'Paracetamol' },
    });
    fireEvent.change(screen.getByPlaceholderText(/Hàm lượng/i), {
      target: { value: '500mg' },
    });
    fireEvent.change(screen.getByLabelText(/Đường dùng/i), {
      target: { value: 'Uống' },
    });
    fireEvent.change(screen.getByPlaceholderText(/Tần suất/i), {
      target: { value: '3 lần/ngày' },
    });
    fireEvent.change(screen.getByPlaceholderText(/Số ngày/i), {
      target: { value: '3' },
    });
    fireEvent.change(screen.getByPlaceholderText(/Tổng số lượng/i), {
      target: { value: '9' },
    });
    fireEvent.change(screen.getByPlaceholderText(/Đơn vị/i), {
      target: { value: 'viên' },
    });

    // Thiếu nơi cư trú -> chặn (Task 14A b)
    fireEvent.click(screen.getByRole('button', { name: /Xác nhận trang khám/i }));
    expect((await screen.findByRole('alert')).textContent).toContain(
      'Vui lòng nhập nơi cư trú của người bệnh.',
    );

    fireEvent.change(screen.getByLabelText(/Nơi cư trú/i), {
      target: { value: '12 Lê Lợi' },
    });
    fireEvent.change(screen.getByLabelText(/Số điện thoại/i), {
      target: { value: '0901234567' },
    });

    fireEvent.click(screen.getByRole('button', { name: /Xác nhận trang khám/i }));

    await waitFor(() => {
      expect(medicalBooksApi.confirm).toHaveBeenCalledWith(
        'enc-1',
        expect.objectContaining({
          prescription: expect.objectContaining({
            clinicalContext: {
              address: '12 Lê Lợi',
              phone: '0901234567',
              treatmentMode: 'OUTPATIENT',
            },
            details: [
              expect.objectContaining({
                medicationName: 'Paracetamol',
                medicationType: 'SINGLE_INGREDIENT',
                activeIngredient: 'Paracetamol',
                strength: '500mg',
                administrationRoute: 'Uống',
                dosage: '1 viên',
                frequency: '3 lần/ngày',
                durationDays: 3,
                quantity: 9,
                unit: 'viên',
              }),
            ],
          }),
        }),
      );
    });
  });

  it('Task 14(c): encounter thiếu representativeUser + có thuốc -> chặn confirm với thông báo người đại diện', async () => {
    const noRepEncounter: EncounterItem = {
      ...baseEncounter,
      contract: {
        id: 'con-1',
        familyUnit: { id: 'fam-1', familyName: 'Gia đình A' },
      },
    };
    render(
      <MemberExamWizard
        encounterId="enc-1"
        encounter={noRepEncounter}
        member={baseMember}
        initialVisitDetail={makeVisitDetail({ recipient: null })}
        onBackToOverview={vi.fn()}
        onFinalized={vi.fn()}
      />,
    );

    await fillExamAndSelectPrimaryIcd();
    openPrescriptionSection();

    fireEvent.change(screen.getByPlaceholderText(/Tên thuốc/i), { target: { value: 'Paracetamol' } });
    fireEvent.change(screen.getByPlaceholderText(/Hoạt chất/i), { target: { value: 'Paracetamol' } });
    fireEvent.change(screen.getByPlaceholderText(/Hàm lượng/i), { target: { value: '500mg' } });
    fireEvent.change(screen.getByLabelText(/Đường dùng/i), { target: { value: 'Uống' } });
    fireEvent.change(screen.getByPlaceholderText(/Liều dùng/i), { target: { value: '1 viên' } });
    fireEvent.change(screen.getByPlaceholderText(/Tần suất/i), { target: { value: '2 lần/ngày' } });
    fireEvent.change(screen.getByPlaceholderText(/Số ngày/i), { target: { value: '3' } });
    fireEvent.change(screen.getByPlaceholderText(/Tổng số lượng/i), { target: { value: '6' } });
    fireEvent.change(screen.getByPlaceholderText(/Đơn vị/i), { target: { value: 'viên' } });
    fireEvent.change(screen.getByLabelText(/Nơi cư trú/i), { target: { value: '12 Lê Lợi' } });
    fireEvent.change(screen.getByLabelText(/Số điện thoại/i), { target: { value: '0901234567' } });

    fireEvent.click(screen.getByRole('button', { name: /Xác nhận trang khám/i }));

    expect((await screen.findByRole('alert')).textContent).toContain(
      'Hộ gia đình chưa có người đại diện nhận đơn',
    );
    expect(medicalBooksApi.confirm).not.toHaveBeenCalled();
  });

  it('Task 14A(c)(d)(e)(f): trẻ < 72 tháng prefill cân nặng từ sinh hiệu, chặn thiếu người đưa trẻ/hoạt chất, không có thuốc thì bỏ prescription', async () => {
    const childMember: EncounterPatient = {
      ...baseMember,
      id: 'pat-child',
      fullName: 'Bé B',
      dateOfBirth: '2024-06-01',
    };
    const childVisit = makeVisitDetail({
      patient: {
        id: 'pat-child',
        fullName: 'Bé B',
        dateOfBirth: '2024-06-01',
        relationshipToHead: 'CHILD',
        familyId: 'fam-1',
        gender: 'FEMALE',
      },
      vitals: {
        weightKg: 14,
        recordedAt: '2026-11-26T08:00:00.000Z',
        source: 'DRAFT',
      },
    });

    render(
      <MemberExamWizard
        encounterId="enc-1"
        encounter={baseEncounter}
        member={childMember}
        initialVisitDetail={childVisit}
        onBackToOverview={vi.fn()}
        onFinalized={vi.fn()}
      />,
    );

    await fillExamAndSelectPrimaryIcd();
    openPrescriptionSection();

    expect(screen.queryByLabelText(/Thông tin đơn thuốc/i)).toBeNull();

    fireEvent.change(screen.getByPlaceholderText(/Tên thuốc/i), { target: { value: 'Amoxicillin' } });
    fireEvent.change(screen.getByPlaceholderText(/Hàm lượng/i), { target: { value: '250mg' } });
    fireEvent.change(screen.getByLabelText(/Đường dùng/i), { target: { value: 'Uống' } });
    fireEvent.change(screen.getByPlaceholderText(/Liều dùng/i), { target: { value: '1 gói' } });
    fireEvent.change(screen.getByPlaceholderText(/Tần suất/i), { target: { value: '2 lần/ngày' } });
    fireEvent.change(screen.getByPlaceholderText(/Số ngày/i), { target: { value: '5' } });
    fireEvent.change(screen.getByPlaceholderText(/Tổng số lượng/i), { target: { value: '10' } });
    fireEvent.change(screen.getByPlaceholderText(/Đơn vị/i), { target: { value: 'gói' } });
    fireEvent.change(screen.getByLabelText(/Nơi cư trú/i), { target: { value: '12 Lê Lợi' } });
    fireEvent.change(screen.getByLabelText(/Số điện thoại/i), { target: { value: '0901234567' } });

    expect((screen.getAllByLabelText(/Cân nặng \(kg\)/i)[1] as HTMLInputElement).value).toBe('14');

    // Thiếu hoạt chất
    fireEvent.click(screen.getByRole('button', { name: /Xác nhận trang khám/i }));
    expect((await screen.findByRole('alert')).textContent).toContain(
      'Thuốc 1: vui lòng nhập tên hoạt chất (INN).',
    );

    fireEvent.change(screen.getByPlaceholderText(/Hoạt chất/i), { target: { value: 'Amoxicillin' } });
    // Xóa cân nặng -> chặn trẻ < 72 tháng
    fireEvent.change(screen.getAllByLabelText(/Cân nặng \(kg\)/i)[1], { target: { value: '' } });
    fireEvent.click(screen.getByRole('button', { name: /Xác nhận trang khám/i }));
    expect((await screen.findByRole('alert')).textContent).toContain(
      'Trẻ dưới 72 tháng tuổi cần có cân nặng và họ tên người đưa trẻ đến khám.',
    );
  });

  it('Task 16: cảnh báo dị ứng thuốc và disable nút chốt tới khi tick xác nhận', async () => {
    const allergicMember: EncounterPatient = {
      ...baseMember,
      allergies: [{ allergen: 'Amoxicilin', severity: 'SEVERE', allergenType: 'DRUG' } as any],
    };

    render(
      <MemberExamWizard
        encounterId="enc-1"
        encounter={baseEncounter}
        member={allergicMember}
        initialVisitDetail={makeVisitDetail()}
        onBackToOverview={vi.fn()}
        onFinalized={vi.fn()}
      />,
    );

    await fillExamAndSelectPrimaryIcd();
    openPrescriptionSection();

    fireEvent.change(screen.getByPlaceholderText(/Tên thuốc/i), { target: { value: 'Amoxicillin 500mg' } });
    fireEvent.change(screen.getByPlaceholderText(/Hoạt chất/i), { target: { value: 'amoxicilin' } });
    fireEvent.change(screen.getByPlaceholderText(/Hàm lượng/i), { target: { value: '500mg' } });
    fireEvent.change(screen.getByLabelText(/Đường dùng/i), { target: { value: 'Uống' } });
    fireEvent.change(screen.getByPlaceholderText(/Liều dùng/i), { target: { value: '1 viên' } });
    fireEvent.change(screen.getByPlaceholderText(/Tần suất/i), { target: { value: '2 lần/ngày' } });
    fireEvent.change(screen.getByPlaceholderText(/Số ngày/i), { target: { value: '5' } });
    fireEvent.change(screen.getByPlaceholderText(/Tổng số lượng/i), { target: { value: '10' } });
    fireEvent.change(screen.getByPlaceholderText(/Đơn vị/i), { target: { value: 'viên' } });
    fireEvent.change(screen.getByLabelText(/Nơi cư trú/i), { target: { value: '12 Lê Lợi' } });
    fireEvent.change(screen.getByLabelText(/Số điện thoại/i), { target: { value: '0901234567' } });

    expect(screen.getByText(/Cảnh báo xung đột dị ứng/i)).toBeTruthy();

    const confirmBtn = screen.getByRole('button', { name: /Xác nhận trang khám/i });
    expect(confirmBtn).toBeDisabled();

    fireEvent.click(screen.getByLabelText(/Tôi đã kiểm tra dị ứng và vẫn kê thuốc này/i));
    expect(confirmBtn).not.toBeDisabled();
  });

  it('shows Thiếu ngày sinh block, blocks prescription until filled, and saves profile without requiring gender', async () => {
    vi.mocked(medicalBooksApi.saveDraft).mockResolvedValue({} as any);
    vi.mocked(medicalBooksApi.updateVisitPatientProfile).mockResolvedValue({
      id: 'pat-1',
      dateOfBirth: '2022-05-01T00:00:00.000Z',
      gender: null,
      profileCompleteness: { isComplete: false, missing: ['gender'] },
    } as any);

    const memberNoDob: EncounterPatient = {
      ...baseMember,
      dateOfBirth: null,
      gender: null,
    };

    render(
      <MemberExamWizard
        encounterId="enc-1"
        encounter={baseEncounter}
        member={memberNoDob}
        initialVisitDetail={makeVisitDetail({
          patient: {
            id: 'pat-1',
            fullName: 'Nguyễn Văn An',
            dateOfBirth: null,
            relationshipToHead: 'CHILD',
            familyId: 'fam-1',
            gender: null as any,
          },
        })}
        onBackToOverview={vi.fn()}
        onFinalized={vi.fn()}
      />,
    );

    await fillExamAndSelectPrimaryIcd();
    openPrescriptionSection();

    expect(screen.getByText(/Thiếu ngày sinh/i)).toBeInTheDocument();

    fireEvent.change(screen.getByPlaceholderText(/Tên thuốc/i), {
      target: { value: 'Paracetamol' },
    });
    fireEvent.change(screen.getByPlaceholderText(/Hoạt chất/i), {
      target: { value: 'Paracetamol' },
    });
    fireEvent.change(screen.getByPlaceholderText(/Hàm lượng/i), {
      target: { value: '500mg' },
    });
    fireEvent.change(screen.getByLabelText(/Đường dùng/i), {
      target: { value: 'Uống' },
    });
    fireEvent.change(screen.getByPlaceholderText(/Liều dùng/i), {
      target: { value: '1 viên' },
    });
    fireEvent.change(screen.getByPlaceholderText(/Tần suất/i), {
      target: { value: '3 lần/ngày' },
    });
    fireEvent.change(screen.getByPlaceholderText(/Số ngày/i), {
      target: { value: '3' },
    });
    fireEvent.change(screen.getByPlaceholderText(/Tổng số lượng/i), {
      target: { value: '9' },
    });
    fireEvent.change(screen.getByPlaceholderText(/Đơn vị/i), {
      target: { value: 'viên' },
    });
    fireEvent.change(screen.getByLabelText(/Nơi cư trú/i), {
      target: { value: '12 Lê Lợi' },
    });
    fireEvent.change(screen.getByLabelText(/Số điện thoại/i), {
      target: { value: '0901234567' },
    });

    fireEvent.click(screen.getByRole('button', { name: /Xác nhận trang khám/i }));
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Cần bổ sung ngày sinh trước khi kê đơn.',
    );

    fireEvent.change(screen.getByLabelText(/Ngày sinh bổ sung/i), {
      target: { value: '2022-05-01' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Lưu hồ sơ/i }));

    await waitFor(() => {
      expect(medicalBooksApi.updateVisitPatientProfile).toHaveBeenCalledWith(
        'enc-1',
        {
          patientId: 'pat-1',
          dateOfBirth: '2022-05-01',
        },
      );
    });

    await waitFor(() => {
      expect(screen.queryByText(/Thiếu ngày sinh/i)).not.toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /Xác nhận trang khám/i }));
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Trẻ dưới 72 tháng tuổi cần có cân nặng và họ tên người đưa trẻ đến khám.',
    );
  });

  it('Task 10(a)(b): hiện đủ 5 mục MS 15/BV1 và chặn xác nhận khi chưa chọn bệnh chính', async () => {
    render(
      <MemberExamWizard
        encounterId="enc-1"
        encounter={baseEncounter}
        member={baseMember}
        initialVisitDetail={makeVisitDetail()}
        onBackToOverview={vi.fn()}
        onFinalized={vi.fn()}
      />,
    );

    expect(screen.getByText('I. Hỏi bệnh')).toBeInTheDocument();
    expect(screen.getByText('II. Khám')).toBeInTheDocument();
    expect(screen.getByText('III. Chẩn đoán')).toBeInTheDocument();
    expect(screen.getByText('IV. Tủ thuốc ở nhà')).toBeInTheDocument();
    expect(screen.getByText('V. Xử trí')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Xác nhận trang khám/i }));
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Vui lòng chọn bệnh chính từ danh mục ICD-10.',
    );
    expect(medicalBooksApi.confirm).not.toHaveBeenCalled();
  });

  it('Task 10(c): chọn I10 chính + E11.9 kèm theo, nhập chiều cao 152.5 -> saveDraft gửi exam.diagnoses và vitals.heightCm', async () => {
    vi.mocked(icd10Api.search).mockImplementation(async ({ q }) => {
      if (q.toUpperCase().includes('I10')) {
        return [
          {
            code: 'I10',
            nameVi: 'Tăng huyết áp vô căn',
            nameEn: 'Essential hypertension',
            chapter: 'IX',
            daggerAsterisk: null,
            allowedAsPrimary: true,
            longTermEligible: true,
          },
        ];
      }
      return [
        {
          code: 'E11.9',
          nameVi: 'Đái tháo đường typ 2 không có biến chứng',
          nameEn: 'Type 2 diabetes',
          chapter: 'IV',
          daggerAsterisk: null,
          allowedAsPrimary: true,
          longTermEligible: true,
        },
      ];
    });

    render(
      <MemberExamWizard
        encounterId="enc-1"
        encounter={baseEncounter}
        member={baseMember}
        initialVisitDetail={makeVisitDetail()}
        onBackToOverview={vi.fn()}
        onFinalized={vi.fn()}
      />,
    );

    fireEvent.change(screen.getByLabelText(/Lý do khám/i), { target: { value: 'Khám định kỳ' } });
    fireEvent.change(screen.getByLabelText(/Kết quả thăm khám/i), { target: { value: 'Tim đều' } });
    fireEvent.change(screen.getByLabelText(/Chiều cao \(cm\)/i), { target: { value: '152.5' } });
    fireEvent.change(screen.getByLabelText(/Kế hoạch điều trị/i), { target: { value: 'Theo dõi HA' } });

    const primaryInput = screen.getByLabelText(/Bệnh chính \(ICD-10\)/i);
    fireEvent.change(primaryInput, { target: { value: 'I10' } });
    const i10Option = await screen.findByRole('option', { name: /I10 — Tăng huyết áp vô căn/i });
    fireEvent.click(i10Option);

    fireEvent.click(screen.getByRole('button', { name: /Thêm bệnh kèm theo/i }));
    const secondaryInput = screen.getByLabelText(/Bệnh kèm theo 1/i);
    fireEvent.change(secondaryInput, { target: { value: 'E11.9' } });
    const e11Option = await screen.findByRole('option', { name: /E11\.9/i });
    fireEvent.click(e11Option);

    fireEvent.click(screen.getByRole('button', { name: /Lưu nháp/i }));
    await waitFor(() => {
      expect(medicalBooksApi.saveDraft).toHaveBeenCalledWith(
        'enc-1',
        expect.objectContaining({
          vitals: expect.objectContaining({ heightCm: 152.5 }),
          exam: expect.objectContaining({
            diagnoses: [
              { icd10Code: 'I10', isPrimary: true },
              { icd10Code: 'E11.9', isPrimary: false },
            ],
          }),
        }),
      );
    });
  });

  it('Task 10(d): chỉ chọn J06.9 (không thuộc Phụ lục VII), thuốc 60 ngày -> chặn với thông báo Phụ lục VII', async () => {
    vi.mocked(icd10Api.search).mockResolvedValue([
      {
        code: 'J06.9',
        nameVi: 'Nhiễm khuẩn hô hấp trên cấp',
        nameEn: 'Acute upper respiratory infection',
        chapter: 'X',
        daggerAsterisk: null,
        allowedAsPrimary: true,
        longTermEligible: false,
      },
    ]);

    render(
      <MemberExamWizard
        encounterId="enc-1"
        encounter={baseEncounter}
        member={baseMember}
        initialVisitDetail={makeVisitDetail()}
        onBackToOverview={vi.fn()}
        onFinalized={vi.fn()}
      />,
    );

    fireEvent.change(screen.getByLabelText(/Lý do khám/i), { target: { value: 'Ho' } });
    fireEvent.change(screen.getByLabelText(/Kết quả thăm khám/i), { target: { value: 'Họng đỏ' } });
    fireEvent.change(screen.getByLabelText(/Kế hoạch điều trị/i), { target: { value: 'Uống thuốc' } });

    const primaryInput = screen.getByLabelText(/Bệnh chính \(ICD-10\)/i);
    fireEvent.change(primaryInput, { target: { value: 'J06.9' } });
    fireEvent.click(await screen.findByRole('option', { name: /J06\.9/i }));

    fireEvent.click(screen.getByLabelText(/Kê đơn thuốc/i));
    fireEvent.change(screen.getByPlaceholderText(/Tên thuốc/i), { target: { value: 'Paracetamol' } });
    fireEvent.change(screen.getByPlaceholderText(/Hoạt chất/i), { target: { value: 'Paracetamol' } });
    fireEvent.change(screen.getByPlaceholderText(/Hàm lượng/i), { target: { value: '500mg' } });
    fireEvent.change(screen.getByLabelText(/Đường dùng/i), { target: { value: 'Uống' } });
    fireEvent.change(screen.getByPlaceholderText(/Liều dùng/i), { target: { value: '1 viên' } });
    fireEvent.change(screen.getByPlaceholderText(/Tần suất/i), { target: { value: '2 lần/ngày' } });
    fireEvent.change(screen.getByPlaceholderText(/Số ngày/i), { target: { value: '60' } });
    fireEvent.change(screen.getByPlaceholderText(/Tổng số lượng/i), { target: { value: '120' } });
    fireEvent.change(screen.getByPlaceholderText(/Đơn vị/i), { target: { value: 'viên' } });
    fireEvent.change(screen.getByLabelText(/Nơi cư trú/i), { target: { value: '12 Lê Lợi' } });
    fireEvent.change(screen.getByLabelText(/Số điện thoại/i), { target: { value: '0901234567' } });

    fireEvent.click(screen.getByRole('button', { name: /Xác nhận trang khám/i }));
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Kê trên 30 ngày cần chẩn đoán thuộc Phụ lục VII.',
    );
    expect(medicalBooksApi.confirm).not.toHaveBeenCalled();
  });

  describe('Đơn nối tiếp từ lần khám trước (review lỗi 1 & 2)', () => {
    const activePrescription: NonNullable<BookVisitDetail['activePrescription']> = {
      id: 'rx-prev',
      prescriptionCode: 'RX-PREV',
      status: 'ISSUED',
      prescribedDate: '2026-10-27',
      validUntil: '2026-11-01',
      details: [
        {
          id: 'd-1',
          medicationType: 'SINGLE_INGREDIENT',
          activeIngredient: 'Amlodipine',
          medicationName: 'Amlodipine (Amlor)',
          strength: '5mg',
          administrationRoute: 'Uống',
          dosage: '1 viên',
          frequency: 'Sáng 1 viên',
          durationDays: 30,
          quantity: 30,
          unit: 'viên',
        },
        {
          id: 'd-2',
          medicationType: 'SINGLE_INGREDIENT',
          activeIngredient: 'Paracetamol',
          medicationName: 'Paracetamol 500mg',
          strength: '500mg',
          administrationRoute: 'Uống',
          dosage: '1 viên',
          frequency: 'Khi sốt',
          durationDays: 5,
          quantity: 10,
          unit: 'viên',
        },
      ],
    };

    function renderWithOngoing() {
      render(
        <MemberExamWizard
          encounterId="enc-1"
          encounter={baseEncounter}
          member={baseMember}
          initialVisitDetail={makeVisitDetail({ activePrescription })}
          onBackToOverview={vi.fn()}
          onFinalized={vi.fn()}
        />,
      );
    }

    function fillContext() {
      fireEvent.change(screen.getByLabelText(/Nơi cư trú/i), {
        target: { value: '12 Lê Lợi' },
      });
      fireEvent.change(screen.getByLabelText(/Số điện thoại/i), {
        target: { value: '0901234567' },
      });
    }

    it('hiện đơn đang dùng và chặn xác nhận khi chưa chọn Giữ nguyên/Đổi liều/Ngừng cho từng thuốc', async () => {
      renderWithOngoing();
      await fillExamAndSelectPrimaryIcd('I10', 'Tăng huyết áp vô căn', true);
      openPrescriptionSection();

      expect(screen.getByText(/Đơn đang dùng \(#RX-PREV\)/)).toBeTruthy();
      fireEvent.click(screen.getByRole('button', { name: 'Giữ nguyên Amlodipine (Amlor)' }));
      fillContext();
      fireEvent.click(screen.getByRole('button', { name: /Xác nhận trang khám/i }));

      expect((await screen.findByRole('alert')).textContent).toContain(
        'Vui lòng chọn Giữ nguyên, Đổi liều hoặc Ngừng cho thuốc Paracetamol 500mg.',
      );
      expect(medicalBooksApi.confirm).not.toHaveBeenCalled();
    });

    it('Giữ nguyên + Ngừng có lý do -> gửi replacesPrescriptionId, changeType KEEP và discontinuedMedications', async () => {
      renderWithOngoing();
      await fillExamAndSelectPrimaryIcd('I10', 'Tăng huyết áp vô căn', true);
      openPrescriptionSection();

      fireEvent.click(screen.getByRole('button', { name: 'Giữ nguyên Amlodipine (Amlor)' }));
      fireEvent.click(screen.getByRole('button', { name: 'Ngừng Paracetamol 500mg' }));
      fillContext();

      fireEvent.click(screen.getByRole('button', { name: /Xác nhận trang khám/i }));
      expect((await screen.findByRole('alert')).textContent).toContain(
        'Vui lòng ghi lý do ngừng thuốc.',
      );
      expect(medicalBooksApi.confirm).not.toHaveBeenCalled();

      fireEvent.change(screen.getByLabelText('Lý do ngừng Paracetamol 500mg'), {
        target: { value: 'Hết sốt' },
      });
      fireEvent.click(screen.getByRole('button', { name: /Xác nhận trang khám/i }));

      await waitFor(() => {
        expect(medicalBooksApi.confirm).toHaveBeenCalledWith(
          'enc-1',
          expect.objectContaining({
            prescription: expect.objectContaining({
              replacesPrescriptionId: 'rx-prev',
              discontinuedMedications: [
                { medicationName: 'Paracetamol 500mg', reason: 'Hết sốt' },
              ],
              details: [
                expect.objectContaining({
                  medicationName: 'Amlodipine (Amlor)',
                  dosage: '1 viên',
                  durationDays: 30,
                  changeType: 'KEEP',
                }),
              ],
            }),
          }),
        );
      });
    });

    it('Đổi liều -> dòng thuốc sửa được và gửi changeType DOSE_CHANGED', async () => {
      renderWithOngoing();
      await fillExamAndSelectPrimaryIcd('I10', 'Tăng huyết áp vô căn', true);
      openPrescriptionSection();

      fireEvent.click(screen.getByRole('button', { name: 'Đổi liều Amlodipine (Amlor)' }));
      fireEvent.click(screen.getByRole('button', { name: 'Giữ nguyên Paracetamol 500mg' }));
      const doseInputs = screen.getAllByPlaceholderText(/Liều dùng/i) as HTMLInputElement[];
      fireEvent.change(doseInputs[0], { target: { value: '2 viên' } });
      fillContext();
      fireEvent.click(screen.getByRole('button', { name: /Xác nhận trang khám/i }));

      await waitFor(() => {
        expect(medicalBooksApi.confirm).toHaveBeenCalledWith(
          'enc-1',
          expect.objectContaining({
            prescription: expect.objectContaining({
              replacesPrescriptionId: 'rx-prev',
              details: [
                expect.objectContaining({
                  medicationName: 'Amlodipine (Amlor)',
                  dosage: '2 viên',
                  changeType: 'DOSE_CHANGED',
                }),
                expect.objectContaining({
                  medicationName: 'Paracetamol 500mg',
                  changeType: 'KEEP',
                }),
              ],
            }),
          }),
        );
      });
    });

    it('IV. Tủ thuốc ở nhà gửi enum source/assessment hợp lệ và không gửi thừa lineNumber khi Lưu nháp', async () => {
      render(
        <MemberExamWizard
          encounterId="enc-1"
          encounter={baseEncounter}
          member={baseMember}
          initialVisitDetail={makeVisitDetail()}
          onBackToOverview={vi.fn()}
          onFinalized={vi.fn()}
        />,
      );

      fireEvent.click(screen.getByRole('button', { name: /Thêm thuốc đang tự dùng/i }));
      fireEvent.change(screen.getByLabelText('Tên thuốc ở nhà 1'), {
        target: { value: 'Omega 3' },
      });
      fireEvent.change(screen.getByLabelText('Nguồn gốc 1'), {
        target: { value: 'SUPPLEMENT' },
      });
      fireEvent.change(screen.getByLabelText('Đánh giá 1'), {
        target: { value: 'ADJUST' },
      });
      fireEvent.change(screen.getByLabelText('Ghi chú thuốc ở nhà 1'), {
        target: { value: 'Uống sáng' },
      });

      fireEvent.click(screen.getByRole('button', { name: /Lưu nháp/i }));

      await waitFor(() => {
        expect(medicalBooksApi.saveDraft).toHaveBeenCalledTimes(1);
      });

      const payload = vi.mocked(medicalBooksApi.saveDraft).mock.calls[0]?.[1];
      expect(payload?.exam?.homeMedications).toEqual([
        {
          medicationName: 'Omega 3',
          source: 'SUPPLEMENT',
          assessment: 'ADJUST',
          notes: 'Uống sáng',
        },
      ]);
      expect(payload?.exam?.homeMedications?.[0]).not.toHaveProperty('lineNumber');
    });

    it('truyền followUpDate vào onFinalized khi xác nhận trang khám có ngày hẹn tái khám', async () => {
      const onFinalized = vi.fn();
      vi.mocked(icd10Api.search).mockResolvedValue([
        {
          code: 'I10',
          nameVi: 'Tăng huyết áp vô căn',
          nameEn: 'Essential hypertension',
          chapter: 'IX',
          daggerAsterisk: null,
          allowedAsPrimary: true,
          longTermEligible: true,
        },
      ]);

      render(
        <MemberExamWizard
          encounterId="enc-1"
          encounter={baseEncounter}
          member={baseMember}
          initialVisitDetail={makeVisitDetail()}
          onBackToOverview={vi.fn()}
          onFinalized={onFinalized}
        />,
      );

      fireEvent.change(screen.getByLabelText(/Lý do khám/i), {
        target: { value: 'Tái khám' },
      });
      fireEvent.change(screen.getByLabelText(/Kết quả thăm khám/i), {
        target: { value: 'Ổn định' },
      });
      fireEvent.change(screen.getByLabelText(/Kế hoạch điều trị/i), {
        target: { value: 'Theo dõi HA' },
      });
      fireEvent.change(screen.getByLabelText(/Hẹn tái khám/i), {
        target: { value: '2026-12-28' },
      });

      const primaryInput = screen.getByLabelText(/Bệnh chính \(ICD-10\)/i);
      fireEvent.change(primaryInput, { target: { value: 'I10' } });
      fireEvent.click(
        await screen.findByRole('option', { name: /I10 — Tăng huyết áp vô căn/i }),
      );

      fireEvent.click(screen.getByRole('button', { name: /Xác nhận trang khám/i }));

      await waitFor(() => {
        expect(onFinalized).toHaveBeenCalledWith(
          expect.objectContaining({
            patientId: 'pat-1',
            followUpDate: '2026-12-28',
          }),
        );
      });
    });

    it('chọn Giữ nguyên vẫn mở Số ngày và Tổng số lượng để gia hạn 60 ngày trong khi khóa Tên thuốc/Liều dùng', async () => {
      renderWithOngoing();
      await fillExamAndSelectPrimaryIcd('I10', 'Tăng huyết áp vô căn', true);
      openPrescriptionSection();

      fireEvent.click(screen.getByRole('button', { name: 'Giữ nguyên Amlodipine (Amlor)' }));
      fireEvent.click(screen.getByRole('button', { name: 'Giữ nguyên Paracetamol 500mg' }));

      const nameInputs = screen.getAllByPlaceholderText('Tên thuốc') as HTMLInputElement[];
      const durationInputs = screen.getAllByPlaceholderText('Số ngày (1–90)') as HTMLInputElement[];
      const qtyInputs = screen.getAllByPlaceholderText('Tổng số lượng') as HTMLInputElement[];
      expect(nameInputs[0].disabled).toBe(true);
      expect(durationInputs[0].disabled).toBe(false);
      expect(qtyInputs[0].disabled).toBe(false);

      fireEvent.change(durationInputs[0], { target: { value: '60' } });
      fireEvent.change(qtyInputs[0], { target: { value: '60' } });
      fireEvent.change(screen.getByLabelText(/Lý do kê trên 30 ngày/i), {
        target: { value: 'Bệnh nhân tăng huyết áp ổn định, tiếp tục duy trì 60 ngày' },
      });
      fillContext();
      fireEvent.click(screen.getByRole('button', { name: /Xác nhận trang khám/i }));

      await waitFor(() => {
        expect(medicalBooksApi.confirm).toHaveBeenCalledWith(
          'enc-1',
          expect.objectContaining({
            prescription: expect.objectContaining({
              details: expect.arrayContaining([
                expect.objectContaining({
                  medicationName: 'Amlodipine (Amlor)',
                  changeType: 'KEEP',
                  durationDays: 60,
                  quantity: 60,
                }),
              ]),
            }),
          }),
        );
      });
    });
  });
});
