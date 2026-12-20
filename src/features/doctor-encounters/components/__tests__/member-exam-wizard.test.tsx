import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { toast } from 'sonner';
import { ApiError } from '@/lib/http/errors';
import { MemberExamWizard } from '../member-exam-wizard';

vi.mock('sonner', () => ({
  toast: {
    success: vi.fn(),
    error: vi.fn(),
    info: vi.fn(),
  },
}));
import { medicalBooksApi, type BookVisitDetail } from '@/lib/api/medical-books.api';
import { patientsApi } from '@/lib/api/patients.api';
import { icd10Api } from '@/lib/api/icd10.api';
import { publicApi } from '@/lib/api/public.api';
import type { EncounterItem, EncounterPatient } from '@/lib/api/encounters.api';

vi.mock('@/lib/api/public.api', () => ({
  publicApi: {
    getFacilities: vi.fn().mockResolvedValue([
      {
        id: 'fac-bm',
        facilityName: 'Bệnh viện Bạch Mai',
        address: '78 Giải Phóng, Hà Nội',
      },
      {
        id: 'fac-cr',
        facilityName: 'Bệnh viện Chợ Rẫy',
        address: '201B Nguyễn Chí Thanh, TP.HCM',
      },
    ]),
  },
}));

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

async function fillExamFieldsAndIcd(icd = 'J06.9', nameVi = 'Viêm họng cấp', longTermEligible = false) {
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
    target: { value: 'Ho khan kéo dài 3 ngày' },
  });
  fireEvent.change(screen.getByLabelText(/Kết quả thăm khám/i), {
    target: { value: 'Phổi trong, họng đỏ nhẹ' },
  });
  fireEvent.change(screen.getByLabelText(/Kế hoạch điều trị/i), {
    target: { value: 'Theo dõi tại nhà và nghỉ ngơi' },
  });

  const primaryInput = screen.getByLabelText(/Bệnh chính \(ICD-10\)/i);
  fireEvent.change(primaryInput, { target: { value: icd } });
  const option = await screen.findByRole('option', { name: new RegExp(icd, 'i') });
  fireEvent.click(option);
}

function fillRequiredVitals() {
  const defaults: Array<[RegExp, string]> = [
    [/Huyết áp tâm thu/i, '120'],
    [/Huyết áp tâm trương/i, '80'],
    [/Nhịp tim/i, '75'],
    [/Nhiệt độ/i, '36.8'],
  ];
  for (const [label, value] of defaults) {
    const input = screen.getByLabelText(label) as HTMLInputElement;
    if (!input.value) fireEvent.change(input, { target: { value } });
  }
}

async function fillExamAndSelectPrimaryIcd(icd = 'J06.9', nameVi = 'Viêm họng cấp', longTermEligible = false) {
  await fillExamFieldsAndIcd(icd, nameVi, longTermEligible);
  fillRequiredVitals();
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

    expect(await screen.findByText(/Lưu lỗi/)).toBeInTheDocument();
    expect(toast.error).toHaveBeenCalled();
    expect(screen.getByLabelText(/Lý do khám/i)).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /Thử lại/i }));
    await waitFor(() => {
      expect(screen.getByText(/Đã lưu lúc/)).toBeInTheDocument();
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

    await waitFor(() => {
      expect(medicalBooksApi.saveDraft).toHaveBeenCalled();
    });
    const draftWithBadSpo2 = vi.mocked(medicalBooksApi.saveDraft).mock.calls[0]?.[1];
    expect(draftWithBadSpo2?.vitals?.spo2).toBeUndefined();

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

    expect(toast.error).toHaveBeenCalledWith(expect.stringContaining('Dòng 1: thiếu'));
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
    fireEvent.click(screen.getByRole('button', { name: 'Sáng' }));
    fireEvent.click(screen.getByRole('button', { name: 'Trưa' }));
    fireEvent.click(screen.getByRole('button', { name: 'Tối' }));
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
    expect(toast.error).toHaveBeenCalledWith(
      expect.stringContaining('Vui lòng nhập nơi cư trú của người bệnh.'),
    );

    fireEvent.change(screen.getByLabelText(/Nơi cư trú/i), {
      target: { value: '12 Lê Lợi' },
    });
    fireEvent.change(screen.getByLabelText(/Số điện thoại/i), {
      target: { value: '0901234567' },
    });
    fillRequiredVitals();

    fireEvent.change(screen.getByLabelText(/Kết luận/i), {
      target: { value: 'Viêm họng cấp, theo dõi sát' },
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
              conclusion: 'Viêm họng cấp, theo dõi sát',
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
                frequency: '3 lần/ngày (Sáng, Trưa, Tối)',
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
    fireEvent.click(screen.getByRole('button', { name: 'Sáng' }));
    fireEvent.click(screen.getByRole('button', { name: 'Tối' }));
    fireEvent.change(screen.getByPlaceholderText(/Số ngày/i), { target: { value: '3' } });
    fireEvent.change(screen.getByPlaceholderText(/Tổng số lượng/i), { target: { value: '6' } });
    fireEvent.change(screen.getByPlaceholderText(/Đơn vị/i), { target: { value: 'viên' } });
    fireEvent.change(screen.getByLabelText(/Nơi cư trú/i), { target: { value: '12 Lê Lợi' } });
    fireEvent.change(screen.getByLabelText(/Số điện thoại/i), { target: { value: '0901234567' } });
    fireEvent.change(screen.getByLabelText(/Kết luận/i), { target: { value: 'Sốt nhẹ, theo dõi thêm' } });
    fillRequiredVitals();

    fireEvent.click(screen.getByRole('button', { name: /Xác nhận trang khám/i }));

    expect(toast.error).toHaveBeenCalledWith(
      expect.stringContaining('Hộ gia đình chưa có người đại diện nhận đơn'),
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
    fireEvent.click(screen.getByRole('button', { name: 'Sáng' }));
    fireEvent.click(screen.getByRole('button', { name: 'Tối' }));
    fireEvent.change(screen.getByPlaceholderText(/Số ngày/i), { target: { value: '5' } });
    fireEvent.change(screen.getByPlaceholderText(/Tổng số lượng/i), { target: { value: '10' } });
    fireEvent.change(screen.getByPlaceholderText(/Đơn vị/i), { target: { value: 'gói' } });
    fireEvent.change(screen.getByLabelText(/Nơi cư trú/i), { target: { value: '12 Lê Lợi' } });
    fireEvent.change(screen.getByLabelText(/Số điện thoại/i), { target: { value: '0901234567' } });
    fireEvent.change(screen.getByLabelText(/Kết luận/i), { target: { value: 'Viêm họng cấp ở trẻ nhỏ' } });

    expect((screen.getAllByLabelText(/Cân nặng \(kg\)/i)[1] as HTMLInputElement).value).toBe('14');

    // Thiếu hoạt chất
    fireEvent.click(screen.getByRole('button', { name: /Xác nhận trang khám/i }));
    expect(toast.error).toHaveBeenCalledWith(
      expect.stringContaining('Thuốc 1: vui lòng nhập tên hoạt chất (INN).'),
    );

    fireEvent.change(screen.getByPlaceholderText(/Hoạt chất/i), { target: { value: 'Amoxicillin' } });
    // Xóa cân nặng -> chặn trẻ < 72 tháng
    fireEvent.change(screen.getAllByLabelText(/Cân nặng \(kg\)/i)[1], { target: { value: '' } });
    fireEvent.click(screen.getByRole('button', { name: /Xác nhận trang khám/i }));
    expect(toast.error).toHaveBeenCalledWith(
      expect.stringContaining('Trẻ dưới 72 tháng tuổi cần có cân nặng.'),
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
    fireEvent.click(screen.getByRole('button', { name: 'Sáng' }));
    fireEvent.click(screen.getByRole('button', { name: 'Tối' }));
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

  it('shows Thiếu thông tin cơ bản block, blocks prescription until DOB and gender are filled, and saves both', async () => {
    vi.mocked(medicalBooksApi.saveDraft).mockResolvedValue({} as any);
    vi.mocked(medicalBooksApi.updateVisitPatientProfile).mockResolvedValue({
      id: 'pat-1',
      dateOfBirth: '2022-05-01T00:00:00.000Z',
      gender: 'MALE',
      profileCompleteness: { isComplete: true, missing: [] },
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

    expect(screen.getByText(/Thiếu thông tin cơ bản của người bệnh/i)).toBeInTheDocument();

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
    fireEvent.click(screen.getByRole('button', { name: 'Sáng' }));
    fireEvent.click(screen.getByRole('button', { name: 'Trưa' }));
    fireEvent.click(screen.getByRole('button', { name: 'Tối' }));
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
    fireEvent.change(screen.getByLabelText(/Kết luận/i), {
      target: { value: 'Sốt xuất tiết nhẹ, theo dõi tại nhà' },
    });
    fillRequiredVitals();

    fireEvent.click(screen.getByRole('button', { name: /Xác nhận trang khám/i }));
    expect(toast.error).toHaveBeenCalledWith(
      expect.stringContaining('Cần bổ sung ngày sinh trước khi kê đơn.'),
    );

    fireEvent.change(screen.getByLabelText(/Ngày sinh bổ sung/i), {
      target: { value: '2022-05-01' },
    });
    fireEvent.change(screen.getByLabelText(/Giới tính bổ sung/i), {
      target: { value: 'MALE' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Lưu hồ sơ/i }));

    await waitFor(() => {
      expect(medicalBooksApi.updateVisitPatientProfile).toHaveBeenCalledWith(
        'enc-1',
        {
          patientId: 'pat-1',
          dateOfBirth: '2022-05-01',
          gender: 'MALE',
        },
      );
    });

    await waitFor(() => {
      expect(screen.queryByText(/Thiếu thông tin cơ bản của người bệnh/i)).not.toBeInTheDocument();
    });

    fireEvent.change(screen.getAllByLabelText(/Cân nặng \(kg\) \*/i)[0], { target: { value: '15' } });
    fireEvent.click(screen.getByRole('button', { name: /Xác nhận trang khám/i }));
    await waitFor(() => {
      expect(medicalBooksApi.confirm).toHaveBeenCalledTimes(1);
    });
  });

  it('Task 10(a)(b): hiện đủ 5 mục MS 15/BV1, chặn thiếu thông tin bắt buộc và cho phép chốt không cần bệnh chính ICD-10', async () => {
    const onFinalized = vi.fn();
    vi.mocked(medicalBooksApi.confirm).mockResolvedValue({
      encounterId: 'enc-1',
      finalizedAt: '2026-12-08T10:00:00.000Z',
    } as any);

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

    expect(screen.queryByText('Mẫu MS 15/BV1')).not.toBeInTheDocument();
    expect(screen.getByText('I. Hỏi bệnh')).toBeInTheDocument();
    expect(screen.getByText('II. Khám')).toBeInTheDocument();
    expect(screen.getByText('III. Chẩn đoán')).toBeInTheDocument();
    expect(screen.queryByText('IV. Tủ thuốc ở nhà')).not.toBeInTheDocument();
    expect(screen.getByText('IV. Xử trí')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Xác nhận trang khám/i }));
    expect(
      screen.queryByText('Vui lòng chọn bệnh chính từ danh mục ICD-10.'),
    ).not.toBeInTheDocument();
    expect(screen.getByText('Vui lòng nhập lý do khám.')).toBeInTheDocument();
    expect(medicalBooksApi.confirm).not.toHaveBeenCalled();

    fireEvent.change(screen.getByLabelText(/Lý do khám/i), {
      target: { value: 'Khám sức khỏe định kỳ' },
    });
    fireEvent.change(screen.getByLabelText(/Kết quả thăm khám/i), {
      target: { value: 'Các cơ quan bình thường' },
    });
    fireEvent.change(screen.getByLabelText(/Kế hoạch điều trị/i), {
      target: { value: 'Tiếp tục duy trì chế độ sinh hoạt lành mạnh' },
    });
    fireEvent.change(screen.getByLabelText(/Huyết áp tâm thu/i), {
      target: { value: '120' },
    });
    fireEvent.change(screen.getByLabelText(/Huyết áp tâm trương/i), {
      target: { value: '80' },
    });
    fireEvent.change(screen.getByLabelText(/Nhịp tim/i), {
      target: { value: '75' },
    });
    fireEvent.change(screen.getByLabelText(/Nhiệt độ/i), {
      target: { value: '36.7' },
    });
    fireEvent.change(screen.getByLabelText(/Cân nặng/i), {
      target: { value: '62' },
    });

    fireEvent.click(screen.getByRole('button', { name: /Xác nhận trang khám/i }));
    await waitFor(() => {
      expect(medicalBooksApi.confirm).toHaveBeenCalledWith(
        'enc-1',
        expect.objectContaining({
          patientId: 'pat-1',
          confirmed: true,
          exam: expect.objectContaining({
            chiefComplaint: 'Khám sức khỏe định kỳ',
            clinicalFindings: 'Các cơ quan bình thường',
            treatmentPlan: 'Tiếp tục duy trì chế độ sinh hoạt lành mạnh',
            diagnoses: [],
          }),
        }),
      );
    });
    const sentExam = vi.mocked(medicalBooksApi.confirm).mock.calls[0][1].exam;
    expect(sentExam?.icd10Code).toBeUndefined();
    expect(sentExam?.icd10Diagnosis).toBeUndefined();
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

    fireEvent.change(screen.getByLabelText(/Lý do khám/i), { target: { value: 'Ho khan kéo dài 3 ngày' } });
    fireEvent.change(screen.getByLabelText(/Kết quả thăm khám/i), { target: { value: 'Họng đỏ nhẹ, không ran phổi' } });
    fireEvent.change(screen.getByLabelText(/Kế hoạch điều trị/i), { target: { value: 'Uống thuốc và theo dõi sát' } });

    const primaryInput = screen.getByLabelText(/Bệnh chính \(ICD-10\)/i);
    fireEvent.change(primaryInput, { target: { value: 'J06.9' } });
    fireEvent.click(await screen.findByRole('option', { name: /J06\.9/i }));

    fireEvent.click(screen.getByLabelText(/Kê đơn thuốc/i));
    fireEvent.change(screen.getByPlaceholderText(/Tên thuốc/i), { target: { value: 'Paracetamol' } });
    fireEvent.change(screen.getByPlaceholderText(/Hoạt chất/i), { target: { value: 'Paracetamol' } });
    fireEvent.change(screen.getByPlaceholderText(/Hàm lượng/i), { target: { value: '500mg' } });
    fireEvent.change(screen.getByLabelText(/Đường dùng/i), { target: { value: 'Uống' } });
    fireEvent.change(screen.getByPlaceholderText(/Liều dùng/i), { target: { value: '1 viên' } });
    fireEvent.click(screen.getByRole('button', { name: 'Sáng' }));
    fireEvent.click(screen.getByRole('button', { name: 'Tối' }));
    fireEvent.change(screen.getByPlaceholderText(/Số ngày/i), { target: { value: '60' } });
    fireEvent.change(screen.getByPlaceholderText(/Tổng số lượng/i), { target: { value: '120' } });
    fireEvent.change(screen.getByPlaceholderText(/Đơn vị/i), { target: { value: 'viên' } });
    fireEvent.change(screen.getByLabelText(/Nơi cư trú/i), { target: { value: '12 Lê Lợi' } });
    fireEvent.change(screen.getByLabelText(/Số điện thoại/i), { target: { value: '0901234567' } });
    fireEvent.change(screen.getByLabelText(/Kết luận/i), { target: { value: 'Nhiễm khuẩn hô hấp trên' } });
    fillRequiredVitals();

    fireEvent.click(screen.getByRole('button', { name: /Xác nhận trang khám/i }));
    expect(toast.error).toHaveBeenCalledWith(
      expect.stringContaining('Kê trên 30 ngày cần chẩn đoán thuộc Phụ lục VII.'),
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
      fireEvent.change(screen.getByLabelText(/Kết luận/i), {
        target: { value: 'Tăng huyết áp ổn định, tiếp tục điều trị' },
      });
    }

    it('hiện đơn đang dùng và chặn xác nhận khi chưa chọn Giữ nguyên/Đổi liều/Ngừng cho từng thuốc', async () => {
      renderWithOngoing();
      await fillExamAndSelectPrimaryIcd('I10', 'Tăng huyết áp vô căn', true);
      openPrescriptionSection();

      expect(screen.getByText('Đơn đang dùng')).toBeTruthy();
      expect(screen.queryByText(/#RX-PREV/)).toBeNull();
      fireEvent.click(screen.getByRole('button', { name: 'Giữ nguyên Amlodipine (Amlor)' }));
      fillContext();
      fireEvent.click(screen.getByRole('button', { name: /Xác nhận trang khám/i }));

      expect(toast.error).toHaveBeenCalledWith(
        expect.stringContaining('Vui lòng chọn Giữ nguyên, Đổi liều hoặc Ngừng cho thuốc Paracetamol 500mg.'),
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
      expect(toast.error).toHaveBeenCalledWith(
        expect.stringContaining('Vui lòng ghi lý do ngừng thuốc.'),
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

    it('Đổi liều -> khóa thông tin thuốc (Tên/Hoạt chất/Hàm lượng/Đường dùng/Đơn vị), chỉ cho sửa liều/số lượng và gửi changeType DOSE_CHANGED', async () => {
      renderWithOngoing();
      await fillExamAndSelectPrimaryIcd('I10', 'Tăng huyết áp vô căn', true);
      openPrescriptionSection();

      fireEvent.click(screen.getByRole('button', { name: 'Đổi liều Amlodipine (Amlor)' }));
      fireEvent.click(screen.getByRole('button', { name: 'Giữ nguyên Paracetamol 500mg' }));
      expect((screen.getAllByLabelText('Tên thuốc')[0] as HTMLInputElement)).toBeDisabled();
      expect((screen.getAllByLabelText('Hoạt chất')[0] as HTMLInputElement)).toBeDisabled();
      expect((screen.getAllByLabelText('Hàm lượng')[0] as HTMLInputElement)).toBeDisabled();
      expect((screen.getAllByLabelText('Đường dùng')[0] as HTMLSelectElement)).toBeDisabled();
      expect((screen.getAllByLabelText('Đơn vị')[0] as HTMLInputElement)).toBeDisabled();
      const doseInputs = screen.getAllByPlaceholderText(/Liều dùng/i) as HTMLInputElement[];
      expect(doseInputs[0]).not.toBeDisabled();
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

    it('ẩn BHYT/CCCD/Dân tộc/Mã định danh/Người đưa trẻ và ẩn IV. Tủ thuốc ở nhà trên phiếu khám', async () => {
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

      expect(screen.queryByText('IV. Tủ thuốc ở nhà')).not.toBeInTheDocument();
      openPrescriptionSection();
      fireEvent.change(screen.getByLabelText('Tên thuốc'), {
        target: { value: 'Paracetamol' },
      });
      expect(screen.queryByLabelText(/Mã số BHYT/i)).not.toBeInTheDocument();
      expect(screen.queryByLabelText(/CMT\/CCCD/i)).not.toBeInTheDocument();
      expect(screen.queryByLabelText(/Dân tộc/i)).not.toBeInTheDocument();
      expect(screen.queryByLabelText(/Mã định danh công dân/i)).not.toBeInTheDocument();
      expect(screen.queryByLabelText(/Tên bố, mẹ hoặc người đưa trẻ đến khám/i)).not.toBeInTheDocument();
      expect(screen.getByLabelText(/Kết luận/i)).toBeInTheDocument();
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
        target: { value: 'Tái khám định kỳ huyết áp' },
      });
      fireEvent.change(screen.getByLabelText(/Kết quả thăm khám/i), {
        target: { value: 'Tình trạng ổn định, tim đều' },
      });
      fireEvent.change(screen.getByLabelText(/Kế hoạch điều trị/i), {
        target: { value: 'Theo dõi huyết áp tại nhà hàng ngày' },
      });
      expect(screen.queryByLabelText(/Hẹn tái khám/i)).not.toBeInTheDocument();
      expect(screen.queryByRole('button', { name: /\+7 ngày/i })).not.toBeInTheDocument();

      const primaryInput = screen.getByLabelText(/Bệnh chính \(ICD-10\)/i);
      fireEvent.change(primaryInput, { target: { value: 'I10' } });
      fireEvent.click(
        await screen.findByRole('option', { name: /I10 — Tăng huyết áp vô căn/i }),
      );
      fillRequiredVitals();

      fireEvent.click(screen.getByRole('button', { name: /Xác nhận trang khám/i }));

      await waitFor(() => {
        expect(onFinalized).toHaveBeenCalledWith(
          expect.objectContaining({
            patientId: 'pat-1',
          }),
        );
      });
      const confirmPayload = vi.mocked(medicalBooksApi.confirm).mock.calls[0]?.[1];
      expect(confirmPayload?.exam).not.toHaveProperty('followUpDate');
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

  describe('Task 7 & Task 8: validate dưới ô, toast thay banner, nhãn thuốc cố định, tự tính tổng, ngày dd/mm/yyyy', () => {
    it('(a)-(e) nhãn *, blur ô trống, submit hiện tất cả lỗi + toast thay banner, lỗi API invalidParams, và toast.success khi chốt', async () => {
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

      // (b) chưa chạm ô thì không hiện lỗi; blur Lý do khám trống -> hiện lỗi + aria-invalid
      expect(screen.queryByText('Vui lòng nhập lý do khám.')).not.toBeInTheDocument();
      const chiefInput = screen.getByLabelText(/Lý do khám/i);
      fireEvent.focus(chiefInput);
      fireEvent.blur(chiefInput);
      expect(screen.getByText('Vui lòng nhập lý do khám.')).toBeInTheDocument();
      expect(chiefInput).toHaveAttribute('aria-invalid', 'true');

      // (c) bấm xác nhận khi thiếu nhiều ô -> hiện cùng lúc, toast.error('Còn N ô cần sửa'), không có banner role=alert
      fireEvent.click(screen.getByRole('button', { name: /Xác nhận trang khám/i }));
      expect(screen.getByText('Vui lòng nhập lý do khám.')).toBeInTheDocument();
      expect(screen.getByText('Vui lòng nhập kết quả thăm khám.')).toBeInTheDocument();
      expect(screen.getByText('Vui lòng nhập kế hoạch điều trị.')).toBeInTheDocument();
      expect(toast.error).toHaveBeenCalledWith(expect.stringMatching(/Còn \d+ ô cần sửa/));
      expect(screen.queryByRole('alert')).not.toBeInTheDocument();

      // (d) API confirm trả invalidParams -> hiện dưới ô + toast.error(detail)
      await fillExamAndSelectPrimaryIcd();
      vi.mocked(medicalBooksApi.confirm).mockRejectedValueOnce(
        new ApiError('Unprocessable Content', 422, {
          error: {
            detail: 'Kế hoạch điều trị chưa đạt.',
            invalidParams: [
              { field: 'treatmentPlan', message: 'Kế hoạch quá ngắn.' },
            ],
          },
        }),
      );
      fireEvent.click(screen.getByRole('button', { name: /Xác nhận trang khám/i }));
      await waitFor(() => {
        expect(screen.getByText('Kế hoạch quá ngắn.')).toBeInTheDocument();
      });
      expect(toast.error).toHaveBeenCalledWith('Kế hoạch điều trị chưa đạt.');

      // (e) confirm thành công -> toast.success
      vi.mocked(medicalBooksApi.confirm).mockResolvedValueOnce({
        encounterId: 'enc-1',
        finalizedAt: '2026-11-26T09:05:00.000Z',
      });
      fireEvent.click(screen.getByRole('button', { name: /Xác nhận trang khám/i }));
      await waitFor(() => {
        expect(toast.success).toHaveBeenCalled();
      });
    });

    it('Task 8: nhãn cố định, chip Sáng+Tối tự tính tổng 14, sửa tay giữ số mới và tự tính lại khi sửa công thức, và hẹn tái khám dd/mm/yyyy', async () => {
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

      expect(screen.getByLabelText('Tên thuốc')).toBeInTheDocument();
      expect(screen.getByLabelText('Liều mỗi lần')).toBeInTheDocument();
      expect(screen.getByLabelText('Tổng số lượng')).toBeInTheDocument();

      fireEvent.change(screen.getByLabelText('Liều mỗi lần'), {
        target: { value: '1 viên' },
      });
      fireEvent.click(screen.getByRole('button', { name: 'Sáng' }));
      fireEvent.click(screen.getByRole('button', { name: 'Tối' }));

      const qtyInput = screen.getByLabelText('Tổng số lượng') as HTMLInputElement;
      expect(qtyInput.value).toBe('14');

      fireEvent.change(qtyInput, { target: { value: '99' } });
      expect(qtyInput.value).toBe('99');
      fireEvent.change(screen.getByLabelText('Số ngày'), { target: { value: '5' } });
      expect(qtyInput.value).toBe('10');

      expect(screen.queryByLabelText(/Hẹn tái khám/i)).not.toBeInTheDocument();
    });

    it('Task 11: bấm Kê lại đơn lần trước điền thuốc từ đơn trước; không có đơn trước -> toast.info', async () => {
      const { unmount } = render(
        <MemberExamWizard
          encounterId="enc-1"
          encounter={baseEncounter}
          member={baseMember}
          initialVisitDetail={makeVisitDetail({ activePrescription: null })}
          onBackToOverview={vi.fn()}
          onFinalized={vi.fn()}
        />,
      );

      openPrescriptionSection();
      fireEvent.click(screen.getByRole('button', { name: /Kê lại đơn lần trước/i }));
      expect(toast.info).toHaveBeenCalledWith('Chưa có đơn thuốc trước để kê lại.');
      unmount();

      render(
        <MemberExamWizard
          encounterId="enc-1"
          encounter={baseEncounter}
          member={baseMember}
          initialVisitDetail={makeVisitDetail({
            activePrescription: {
              id: 'rx-old',
              prescriptionCode: 'RX-OLD',
              status: 'ISSUED',
              prescribedDate: '2026-10-01',
              validUntil: '2026-10-31',
              details: [
                {
                  id: 'd-1',
                  medicationType: 'SINGLE_INGREDIENT',
                  activeIngredient: 'Paracetamol',
                  medicationName: 'Paracetamol 500mg',
                  strength: '500mg',
                  administrationRoute: 'Uống',
                  dosage: '1 viên',
                  frequency: '2 lần/ngày',
                  durationDays: 5,
                  quantity: 10,
                  unit: 'Viên',
                },
                {
                  id: 'd-2',
                  medicationType: 'SINGLE_INGREDIENT',
                  activeIngredient: 'Vitamin C',
                  medicationName: 'Vitamin C 500mg',
                  strength: '500mg',
                  administrationRoute: 'Uống',
                  dosage: '1 viên',
                  frequency: '1 lần/ngày',
                  durationDays: 7,
                  quantity: 7,
                  unit: 'Viên',
                },
              ],
            },
          })}
          onBackToOverview={vi.fn()}
          onFinalized={vi.fn()}
        />,
      );

      openPrescriptionSection();
      fireEvent.click(screen.getByRole('button', { name: /Kê lại đơn lần trước/i }));
      expect(screen.getByDisplayValue('Paracetamol 500mg')).toBeInTheDocument();
      expect(screen.getByDisplayValue('Vitamin C 500mg')).toBeInTheDocument();
    });

    it('Task 13: tự lưu sau 3s, bỏ trường sinh hiệu sai khi lưu nháp, và lưu ngay khi chuyển sang mục II', async () => {
      vi.useFakeTimers({ shouldAdvanceTime: true });
      try {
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
          target: { value: 'Ho nhiều' },
        });
        expect(medicalBooksApi.saveDraft).not.toHaveBeenCalled();

        await vi.advanceTimersByTimeAsync(3000);
        expect(medicalBooksApi.saveDraft).toHaveBeenCalledTimes(1);
        expect(await screen.findByText(/Đã lưu lúc/)).toBeInTheDocument();

        fireEvent.change(screen.getByLabelText(/Nhiệt độ/i), {
          target: { value: '45' },
        });
        fireEvent.click(screen.getByRole('button', { name: /Lưu nháp/i }));
        await waitFor(() => {
          expect(medicalBooksApi.saveDraft).toHaveBeenCalledTimes(2);
        });
        expect(
          vi.mocked(medicalBooksApi.saveDraft).mock.calls[1]?.[1]?.vitals?.temperature,
        ).toBeUndefined();
        expect(toast.success).toHaveBeenCalledWith(expect.stringMatching(/Đã lưu nháp lúc/));

        fireEvent.change(screen.getByLabelText(/Lý do khám/i), {
          target: { value: 'Ho nhiều kèm sốt' },
        });
        fireEvent.focus(screen.getByLabelText(/Nhịp tim/i));
        await waitFor(() => {
          expect(medicalBooksApi.saveDraft).toHaveBeenCalledTimes(3);
        });
      } finally {
        vi.useRealTimers();
      }
    });

    it('không hiển thị Hẹn tái khám và không gửi followUpDate khi lưu nháp', async () => {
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

      expect(screen.queryByLabelText(/Hẹn tái khám/i)).not.toBeInTheDocument();

      fireEvent.click(screen.getByRole('button', { name: /Lưu nháp/i }));
      await waitFor(() => {
        expect(medicalBooksApi.saveDraft).toHaveBeenCalledTimes(1);
      });
      const draftPayload = vi.mocked(medicalBooksApi.saveDraft).mock.calls[0]?.[1];
      expect(draftPayload?.exam).not.toHaveProperty('followUpDate');
    });
  });
});


function daysAgoIso(days: number): string {
  return new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

function labelHasStar(pattern: RegExp): boolean {
  return Boolean(
    screen.queryByText((_, el) => el?.tagName === 'LABEL' && pattern.test(el.textContent ?? '')),
  );
}

describe('MemberExamWizard — sinh hiệu bắt buộc theo độ tuổi (Task 3)', () => {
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

  it('(a) người ≥ 6 tuổi: 4 sinh hiệu cốt lõi có dấu *, blur Nhiệt độ trống báo lỗi + aria-invalid', () => {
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

    expect(labelHasStar(/Huyết áp tâm thu\s*\*/)).toBe(true);
    expect(labelHasStar(/Huyết áp tâm trương\s*\*/)).toBe(true);
    expect(labelHasStar(/Nhịp tim \(lần\/phút\)\s*\*/)).toBe(true);
    expect(labelHasStar(/Nhiệt độ \(°C\)\s*\*/)).toBe(true);
    expect(labelHasStar(/SpO2 \(%\)\s*\*/)).toBe(false);

    const tempInput = screen.getByLabelText(/Nhiệt độ/i);
    fireEvent.focus(tempInput);
    fireEvent.blur(tempInput);
    expect(screen.getByText('Vui lòng nhập nhiệt độ.')).toBeInTheDocument();
    expect(tempInput).toHaveAttribute('aria-invalid', 'true');
  });

  it('(c) người ≥ 6 tuổi: chốt hồ sơ khi bỏ trống 4 sinh hiệu -> chặn, hiện 4 lỗi + toast "Còn 4 ô cần sửa."', async () => {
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

    await fillExamFieldsAndIcd();
    fireEvent.click(screen.getByRole('button', { name: /Xác nhận trang khám/i }));

    expect(toast.error).toHaveBeenCalledWith('Còn 4 ô cần sửa.');
    expect(screen.getByText('Vui lòng nhập huyết áp tâm thu.')).toBeInTheDocument();
    expect(screen.getByText('Vui lòng nhập huyết áp tâm trương.')).toBeInTheDocument();
    expect(screen.getByText('Vui lòng nhập nhịp tim.')).toBeInTheDocument();
    expect(screen.getByText('Vui lòng nhập nhiệt độ.')).toBeInTheDocument();
    expect(medicalBooksApi.confirm).not.toHaveBeenCalled();
  });

  it('(b) trẻ < 72 tháng: bắt buộc Nhịp tim, Nhiệt độ, Cân nặng; Huyết áp tùy chọn và vẫn chốt được', async () => {
    const dob = daysAgoIso(90);
    render(
      <MemberExamWizard
        encounterId="enc-1"
        encounter={baseEncounter}
        member={{ ...baseMember, dateOfBirth: dob }}
        initialVisitDetail={makeVisitDetail({
          patient: {
            id: 'pat-1',
            fullName: 'Nguyễn Văn An',
            dateOfBirth: dob,
            relationshipToHead: 'CHILD',
            familyId: 'fam-1',
            gender: 'MALE',
          },
        })}
        onBackToOverview={vi.fn()}
        onFinalized={vi.fn()}
      />,
    );

    expect(labelHasStar(/Nhịp tim \(lần\/phút\)\s*\*/)).toBe(true);
    expect(labelHasStar(/Nhiệt độ \(°C\)\s*\*/)).toBe(true);
    expect(labelHasStar(/Cân nặng \(kg\)\s*\*/)).toBe(true);
    expect(labelHasStar(/Huyết áp tâm thu\s*\*/)).toBe(false);
    expect(labelHasStar(/Huyết áp tâm trương\s*\*/)).toBe(false);

    await fillExamFieldsAndIcd();
    fireEvent.click(screen.getByRole('button', { name: /Xác nhận trang khám/i }));
    expect(toast.error).toHaveBeenCalledWith('Còn 3 ô cần sửa.');
    expect(medicalBooksApi.confirm).not.toHaveBeenCalled();

    fireEvent.change(screen.getByLabelText(/Nhịp tim/i), { target: { value: '120' } });
    fireEvent.change(screen.getByLabelText(/Nhiệt độ/i), { target: { value: '36.8' } });
    fireEvent.change(screen.getByLabelText(/Cân nặng/i), { target: { value: '5.5' } });
    fireEvent.click(screen.getByRole('button', { name: /Xác nhận trang khám/i }));

    await waitFor(() => {
      expect(medicalBooksApi.confirm).toHaveBeenCalledTimes(1);
    });
  });

  it('(d) Lưu nháp khi bỏ trống sinh hiệu vẫn gọi saveDraft', async () => {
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
    fireEvent.click(screen.getByRole('button', { name: /Lưu nháp/i }));
    await waitFor(() => {
      expect(medicalBooksApi.saveDraft).toHaveBeenCalled();
    });
  });

  it('hiển thị lỗi bắt buộc ngay khi blur khỏi Cơ sở y tế / Chuyên khoa gợi ý và Lý do & nội dung cần kiểm tra mà chưa nhập', async () => {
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

    fireEvent.click(
      screen.getByLabelText(/Chỉ định khám chuyên khoa \/ xét nghiệm thêm/i),
    );

    const facilityInput = screen.getByLabelText(/Cơ sở y tế \/ Chuyên khoa gợi ý/i);
    const reasonTextarea = screen.getByLabelText(/Lý do & nội dung cần kiểm tra/i);

    expect(
      screen.queryByText(/Vui lòng nhập cơ sở y tế hoặc chuyên khoa gợi ý\./i),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByText(/Vui lòng nhập lý do & nội dung cần kiểm tra\./i),
    ).not.toBeInTheDocument();

    fireEvent.focus(facilityInput);
    fireEvent.blur(facilityInput);
    expect(facilityInput).toHaveAttribute('aria-invalid', 'true');
    expect(
      screen.getByText(/Vui lòng nhập cơ sở y tế hoặc chuyên khoa gợi ý\./i),
    ).toBeInTheDocument();

    fireEvent.focus(reasonTextarea);
    fireEvent.blur(reasonTextarea);
    expect(reasonTextarea).toHaveAttribute('aria-invalid', 'true');
    expect(
      screen.getByText(/Vui lòng nhập lý do & nội dung cần kiểm tra\./i),
    ).toBeInTheDocument();

    fireEvent.change(facilityInput, { target: { value: 'BV A' } });
    expect(facilityInput).toHaveAttribute('aria-invalid', 'true');
    expect(
      screen.getByText(/Cơ sở y tế \/ chuyên khoa gợi ý phải có ít nhất 5 ký tự\./i),
    ).toBeInTheDocument();

    fireEvent.change(reasonTextarea, { target: { value: 'Đau' } });
    expect(reasonTextarea).toHaveAttribute('aria-invalid', 'true');
    expect(
      screen.getByText(/Lý do & nội dung cần kiểm tra phải có ít nhất 5 ký tự\./i),
    ).toBeInTheDocument();

    fireEvent.change(facilityInput, { target: { value: 'BV Bạch Mai' } });
    fireEvent.change(reasonTextarea, { target: { value: 'Siêu âm tim' } });
    expect(facilityInput).toHaveAttribute('aria-invalid', 'false');
    expect(reasonTextarea).toHaveAttribute('aria-invalid', 'false');

    // Gợi ý bệnh viện từ danh sách CSYT -> click chọn điền nhanh vào ô
    expect(vi.mocked(publicApi.getFacilities)).toHaveBeenCalled();
    fireEvent.change(facilityInput, { target: { value: 'cho ray' } });
    const suggestionBtn = await screen.findByRole('option', {
      name: /Bệnh viện Chợ Rẫy/i,
    });
    fireEvent.mouseDown(suggestionBtn);
    expect((facilityInput as HTMLInputElement).value).toBe('Bệnh viện Chợ Rẫy');
  });

  it('bỏ dấu sao ở Kết luận / Số điện thoại / Nơi cư trú và cho phép kê đơn khi bỏ trống Kết luận', async () => {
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

    await fillExamFieldsAndIcd();
    openPrescriptionSection();

    fireEvent.change(screen.getByPlaceholderText(/Tên thuốc/i), {
      target: { value: 'Paracetamol' },
    });

    expect(screen.getByLabelText('Số điện thoại')).toBeInTheDocument();
    expect(screen.getByLabelText('Nơi cư trú')).toBeInTheDocument();
    expect(screen.getByLabelText('Kết luận')).toBeInTheDocument();
    expect(screen.getByLabelText('Kết luận')).not.toBeRequired();
    expect(labelHasStar(/Số điện thoại\s*\*/)).toBe(false);
    expect(labelHasStar(/Nơi cư trú\s*\*/)).toBe(false);
    expect(labelHasStar(/Kết luận\s*\*/)).toBe(false);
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
    fireEvent.click(screen.getByRole('button', { name: 'Sáng' }));
    fireEvent.change(screen.getByPlaceholderText(/Số ngày/i), {
      target: { value: '3' },
    });
    fireEvent.change(screen.getByPlaceholderText(/Tổng số lượng/i), {
      target: { value: '3' },
    });
    fireEvent.change(screen.getByPlaceholderText(/Đơn vị/i), {
      target: { value: 'viên' },
    });
    fireEvent.change(screen.getByLabelText('Nơi cư trú'), {
      target: { value: '12 Lê Lợi' },
    });
    fireEvent.change(screen.getByLabelText('Số điện thoại'), {
      target: { value: '0901234567' },
    });
    fillRequiredVitals();

    fireEvent.click(screen.getByRole('button', { name: /Xác nhận trang khám/i }));
    await waitFor(() => {
      expect(medicalBooksApi.confirm).toHaveBeenCalledTimes(1);
    });
  });

  it('hiển thị dấu * cho các trường bắt buộc của dòng thuốc và validate realtime khi blur / sửa ô', async () => {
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

    openPrescriptionSection();

    for (const label of ['Tên thuốc', 'Hàm lượng', 'Đường dùng', 'Đơn vị', 'Liều mỗi lần', 'Số ngày', 'Tổng số lượng', 'Số lần/ngày']) {
      expect(screen.getByText(label).parentElement).toHaveTextContent('*');
    }

    const strengthInput = screen.getByLabelText('Hàm lượng');
    fireEvent.blur(strengthInput);
    expect(screen.getByText('Vui lòng nhập hàm lượng.')).toBeInTheDocument();

    fireEvent.change(strengthInput, { target: { value: '500mg' } });
    expect(screen.queryByText('Vui lòng nhập hàm lượng.')).not.toBeInTheDocument();

    const unitInput = screen.getByLabelText('Đơn vị');
    fireEvent.blur(unitInput);
    expect(screen.getByText('Vui lòng nhập đơn vị.')).toBeInTheDocument();
  });
});
