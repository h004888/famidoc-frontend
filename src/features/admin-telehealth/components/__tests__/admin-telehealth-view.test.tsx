import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import { AdminTelehealthView } from '../admin-telehealth-view';
import { httpClient } from '@/lib/api/http-client';
import { telehealthApi, MOCK_TELEHEALTH_ENCOUNTERS } from '@/lib/api/telehealth.api';

vi.mock('@/lib/api/telehealth.api', async () => {
  const actual = await vi.importActual<typeof import('@/lib/api/telehealth.api')>('@/lib/api/telehealth.api');
  return {
    ...actual,
    telehealthApi: {
      getEncounters: vi.fn(),
      getEncounterDetail: vi.fn(),
      getAdminEncounterDetail: vi.fn(),
    },
  };
});

describe('AdminTelehealthView - Giám sát lịch khám', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(telehealthApi.getEncounters).mockResolvedValue({
      data: MOCK_TELEHEALTH_ENCOUNTERS,
      pagination: {
        page: 1,
        pageSize: 20,
        totalItems: MOCK_TELEHEALTH_ENCOUNTERS.length,
        totalPages: 1,
      },
    });
    vi.mocked(telehealthApi.getAdminEncounterDetail).mockImplementation(async (id) => {
      const base = MOCK_TELEHEALTH_ENCOUNTERS.find((e) => e.id === id) ?? MOCK_TELEHEALTH_ENCOUNTERS[0];
      return {
        ...base,
        contract: {
          ...base.contract,
          contractStatus: 'ACTIVE',
          startDate: '2026-06-01T00:00:00.000Z',
          endDate: '2027-06-01T00:00:00.000Z',
          memberCount: 3,
          remainingHomeVisits: 4,
          remainingTelehealth: 8,
        },
        clinicalEmrs: [],
        consultNotes: [],
        adminSummary: {
          hasHomeEnvironment: false,
          hasClinicalEmr: false,
          emrCount: 0,
          finalizedEmrCount: 0,
          hasConsultNotes: false,
          consultNoteCount: 0,
          hasPrescription: false,
          prescriptionCount: 0,
          activePrescriptionCount: 0,
          hasReferralOrder: false,
          referralOrderCount: 0,
          hasVitalSigns: false,
          hasHomeMedications: false,
          telehealthMessageCount: 0,
          examinedItems: [],
        },
      };
    });
  });

  it('groups online and direct visits into 1 row per family and shows Online/Direct sections, doctor, facility, and remaining quota in details', async () => {
    const online = {
      ...MOCK_TELEHEALTH_ENCOUNTERS[0],
      scheduledDate: '2026-11-23T00:00:00.000Z',
      scheduledTime: '1970-01-01T15:30:00.000Z',
      contract: {
        ...MOCK_TELEHEALTH_ENCOUNTERS[0].contract,
        remainingHomeVisits: 4,
        remainingTelehealth: 8,
        servicePackage: {
          ...MOCK_TELEHEALTH_ENCOUNTERS[0].contract?.servicePackage,
          packageName: 'Gói Chăm Sóc Toàn Diện Diamond',
          periodicVisitsQuota: 6,
          telehealthQuota: 12,
          videoQuotaPolicy: 'FIXED',
        },
      },
    };
    const home = {
      ...online,
      id: 'home-visit-1',
      scheduledTime: '09:10:00',
      encounterType: 'HOME_VISIT' as const,
      encounterStatus: 'ARRIVED' as const,
    };
    const pagination = { page: 1, pageSize: 100, totalItems: 2, totalPages: 2 };
    vi.mocked(telehealthApi.getEncounters)
      .mockResolvedValueOnce({ data: [online], pagination })
      .mockResolvedValueOnce({ data: [home], pagination: { ...pagination, page: 2 } });
    vi.mocked(telehealthApi.getAdminEncounterDetail).mockResolvedValueOnce({
      ...home,
      contract: {
        ...home.contract,
        startDate: '2026-06-01T00:00:00.000Z',
        endDate: '2027-06-01T00:00:00.000Z',
      },
      clinicalEmrs: [],
      consultNotes: [],
      adminSummary: {
        hasHomeEnvironment: false,
        hasClinicalEmr: false,
        emrCount: 0,
        finalizedEmrCount: 0,
        hasConsultNotes: false,
        consultNoteCount: 0,
        hasPrescription: false,
        prescriptionCount: 0,
        activePrescriptionCount: 0,
        hasReferralOrder: false,
        referralOrderCount: 0,
        hasVitalSigns: false,
        hasHomeMedications: false,
        telehealthMessageCount: 0,
        examinedItems: [],
      },
    });

    render(<AdminTelehealthView />);

    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Giám sát lịch khám');
    const table = within(
      await screen.findByRole('table', { name: 'Danh sách lịch khám theo hộ gia đình' }),
    );
    expect(table.getAllByRole('columnheader').map((header) => header.textContent)).toEqual([
      'Hộ gia đình',
      'Bác sĩ phụ trách & CSYT',
      'Gói đã mua & Lượt còn lại',
      'Lịch khám (Online / Trực tiếp)',
      'Thao tác',
    ]);

    // 2 ca khám của cùng 1 gia đình -> chỉ hiển thị 1 dòng duy nhất trong bảng
    const bodyRows = table.getAllByRole('row').slice(1);
    expect(bodyRows).toHaveLength(1);
    const cells = within(bodyRows[0]).getAllByRole('cell');
    expect(cells[0]).toHaveTextContent('Trần Thị Mai');
    expect(cells[1]).toHaveTextContent('BS.CKII Nguyễn Hoàng Long');
    expect(cells[1]).toHaveTextContent('Thuộc: Bệnh viện Đa khoa Quốc tế Bạch Mai');
    expect(cells[2]).toHaveTextContent('Trực tiếp: còn 4/6 lượt');
    expect(cells[2]).toHaveTextContent('Online: còn 8/12 lượt');
    expect(cells[3]).toHaveTextContent('Online: 1');
    expect(cells[3]).toHaveTextContent('Trực tiếp: 1');
    expect(telehealthApi.getEncounters).toHaveBeenNthCalledWith(2, { page: 2, pageSize: 100 });

    // Mở chi tiết hộ gia đình -> chia rõ phần Khám Online & Khám trực tiếp + số lượt còn lại
    fireEvent.click(within(cells[4]).getByRole('button', { name: 'Xem chi tiết' }));
    const familyDialog = within(await screen.findByRole('dialog'));
    expect(familyDialog.getByText('Lịch khám Online (1 ca)')).toBeInTheDocument();
    expect(familyDialog.getByText('Lịch khám trực tiếp (1 ca)')).toBeInTheDocument();
    expect(familyDialog.getByText(/Còn 4 lượt/)).toBeInTheDocument();
    expect(familyDialog.getByText(/Còn 8 lượt/)).toBeInTheDocument();

    const directSection = within(familyDialog.getByLabelText('Lịch khám trực tiếp'));
    expect(directSection.getByText(/23\/11\/2026 · 09:10/)).toBeInTheDocument();
    fireEvent.click(directSection.getByRole('button', { name: 'Hồ sơ ca khám' }));

    await waitFor(() => {
      expect(telehealthApi.getAdminEncounterDetail).toHaveBeenCalledWith('home-visit-1');
    });
    const dialogs = await screen.findAllByRole('dialog');
    const encounterDialog = within(dialogs[dialogs.length - 1]);
    expect(encounterDialog.getByText(/23\/11\/2026 lúc 09:10 · Tại nhà/)).toBeInTheDocument();
    expect(encounterDialog.queryByRole('link', { name: /WebRTC/ })).not.toBeInTheDocument();
  });

  it('requests timetable data without an online-only filter and preserves an empty response', async () => {
    const { telehealthApi: realApi } =
      await vi.importActual<typeof import('@/lib/api/telehealth.api')>('@/lib/api/telehealth.api');
    const data = { data: [], pagination: { page: 1, pageSize: 100, totalItems: 0, totalPages: 0 } };
    const get = vi.spyOn(httpClient, 'get').mockResolvedValue({ success: true, data });
    try {
      await expect(realApi.getEncounters({ page: 1, pageSize: 100 })).resolves.toEqual(data);
      expect(get).toHaveBeenCalledWith(
        '/api/v1/encounters/timetable/family',
        expect.objectContaining({ page: 1, pageSize: 100 }),
        { cache: 'no-store' },
      );
      expect(get.mock.calls[0][1]).not.toHaveProperty('encounterType');
    } finally {
      get.mockRestore();
    }
  });

  it('filters families when clicking on status filter buttons', async () => {
    render(<AdminTelehealthView />);

    await screen.findByRole('table', { name: 'Danh sách lịch khám theo hộ gia đình' });

    const liveFilterBtn = screen.getByRole('button', { name: /^Đang diễn ra/ });
    fireEvent.click(liveFilterBtn);

    // Live encounter's family/doctor should be visible
    expect(screen.getAllByText(/BS.CKII Nguyễn Hoàng Long/i).length).toBeGreaterThan(0);
  });

  it('filters families using search input and clears search', async () => {
    render(<AdminTelehealthView />);

    await screen.findByRole('table', { name: 'Danh sách lịch khám theo hộ gia đình' });

    const searchInput = screen.getByLabelText('Tìm kiếm lịch khám');
    fireEvent.change(searchInput, { target: { value: 'Lê Hồng Nhung' } });

    // Matching doctor should appear
    expect(screen.getAllByText(/ThS.BS Lê Hồng Nhung/i).length).toBeGreaterThan(0);

    // Clear search
    const clearBtn = screen.getByLabelText(/Xóa tìm kiếm/i);
    fireEvent.click(clearBtn);

    expect(searchInput).toHaveValue('');
  });

  it('opens the detail and video room link from the Xem chi tiết button and renders package period, clinical items and prescriptions', async () => {
    vi.mocked(telehealthApi.getAdminEncounterDetail).mockResolvedValueOnce({
      ...MOCK_TELEHEALTH_ENCOUNTERS[0],
      encounterType: 'HOME_VISIT',
      encounterStatus: 'COMPLETED',
      contract: {
        ...MOCK_TELEHEALTH_ENCOUNTERS[0].contract,
        contractStatus: 'ACTIVE',
        startDate: '2026-06-01T00:00:00.000Z',
        endDate: '2027-06-01T00:00:00.000Z',
        memberCount: 4,
        servicePackage: {
          packageCode: 'PKG-DIAMOND-01',
          packageName: 'Gói Gia Đình Diamond 12 Tháng',
          durationMonths: 12,
        },
      },
      homeEnvironment: {
        id: 'env-1',
        visitAddress: 'Times City, Hà Nội',
        primaryInformantName: 'Trần Thị Mai',
        fallRisk: true,
        waterSource: 'Nước máy',
        smokingInHouse: false,
      },
      clinicalEmrs: [
        {
          id: 'emr-1',
          patientId: 'PAT-001',
          chiefComplaint: 'Đo huyết áp định kỳ',
          clinicalFindings: 'Tim đều, phổi trong',
          icd10Code: 'I10',
          icd10Diagnosis: 'Tăng huyết áp nguyên phát',
          treatmentPlan: 'Duy trì Amlodipine 5mg buổi sáng',
          isFinalized: true,
          hasDoctorSignature: true,
          patient: {
            id: 'PAT-001',
            fullName: 'Trần Văn Hùng',
            relationshipToHead: 'Bố đẻ',
          },
          vitalSigns: [
            {
              id: 'vs-1',
              systolicBp: 130,
              diastolicBp: 80,
              heartRate: 76,
              temperature: 36.8,
              spo2: 98,
            },
          ],
          prescriptions: [
            {
              id: 'rx-1',
              prescriptionCode: 'RX-2026-0099',
              status: 'ISSUED',
              prescribedDate: '2026-12-01T00:00:00.000Z',
              hasDoctorSignature: true,
              instructions: 'Uống sau ăn sáng',
              details: [
                {
                  id: 'rxd-1',
                  medicationName: 'Amlodipine 5mg',
                  activeIngredient: 'Amlodipine',
                  strength: '5mg',
                  administrationRoute: 'Uống',
                  dosage: '1 viên',
                  frequency: '1 lần/ngày',
                  durationDays: 30,
                  quantity: 30,
                  unit: 'viên',
                },
              ],
            },
          ],
        },
      ],
      consultNotes: [],
      adminSummary: {
        hasHomeEnvironment: true,
        hasClinicalEmr: true,
        emrCount: 1,
        finalizedEmrCount: 1,
        hasConsultNotes: false,
        consultNoteCount: 0,
        hasPrescription: true,
        prescriptionCount: 1,
        activePrescriptionCount: 1,
        hasReferralOrder: false,
        referralOrderCount: 0,
        hasVitalSigns: true,
        hasHomeMedications: false,
        telehealthMessageCount: 0,
        examinedItems: ['Đánh giá môi trường sống tại nhà', 'Đơn thuốc (1 đơn)'],
      },
    });

    render(<AdminTelehealthView />);

    await screen.findByRole('table', { name: 'Danh sách lịch khám theo hộ gia đình' });

    const detailButtons = screen.getAllByRole('button', { name: 'Xem chi tiết' });
    fireEvent.click(detailButtons[0]);

    const familyDialog = within(await screen.findByRole('dialog'));
    fireEvent.click(familyDialog.getAllByRole('button', { name: 'Hồ sơ ca khám' })[0]);

    const dialogs = await screen.findAllByRole('dialog');
    const dialog = within(dialogs[dialogs.length - 1]);
    expect(dialog.getByText('Hồ sơ ca khám')).toBeInTheDocument();
    expect(await dialog.findByText(/Từ 01\/06\/2026 đến 01\/06\/2027/)).toBeInTheDocument();
    expect(dialog.getByText(/Gói Gia Đình Diamond 12 Tháng/)).toBeInTheDocument();
    expect(dialog.getByText('RX-2026-0099')).toBeInTheDocument();
    expect(dialog.getByText('Amlodipine 5mg')).toBeInTheDocument();
    expect(dialog.getAllByText(/Có đơn thuốc \(1 đơn\)/).length).toBeGreaterThan(0);

    const closeBtn = dialog.getByRole('button', { name: /Đóng cửa sổ/i });
    fireEvent.click(closeBtn);

    await waitFor(() => {
      expect(screen.getAllByRole('dialog')).toHaveLength(1);
    });
  });

  it('shows online consult notes and explicit Không có đơn thuốc state for TELEHEALTH visits without prescriptions', async () => {
    vi.mocked(telehealthApi.getAdminEncounterDetail).mockResolvedValueOnce({
      ...MOCK_TELEHEALTH_ENCOUNTERS[0],
      encounterType: 'TELEHEALTH',
      encounterStatus: 'COMPLETED',
      contract: {
        ...MOCK_TELEHEALTH_ENCOUNTERS[0].contract,
        startDate: '2026-06-01T00:00:00.000Z',
        endDate: '2026-12-01T00:00:00.000Z',
      },
      telehealthSession: {
        id: 'sess-1',
        encounterId: MOCK_TELEHEALTH_ENCOUNTERS[0].id,
        roomSid: 'room-01',
        startedAt: '2026-12-01T08:00:00.000Z',
        endedAt: '2026-12-01T08:20:00.000Z',
        durationSeconds: 1200,
        networkQualityScore: 'GOOD',
        isFallbackChat: false,
        messageCount: 5,
      },
      consultNotes: [
        {
          id: 'note-1',
          patientId: 'PAT-001',
          conditionSummary: 'Ho nhẹ, không sốt, ăn uống bình thường',
          medicationAdvice: 'Súc họng nước muối sinh lý, không cần dùng kháng sinh',
          dietAdvice: 'Uống nhiều nước ấm',
          sharedAt: '2026-12-01T08:22:00.000Z',
          patient: {
            id: 'PAT-001',
            fullName: 'Trần Văn Hùng',
            relationshipToHead: 'Bố đẻ',
          },
        },
      ],
      clinicalEmrs: [],
      adminSummary: {
        hasHomeEnvironment: false,
        hasClinicalEmr: false,
        emrCount: 0,
        finalizedEmrCount: 0,
        hasConsultNotes: true,
        consultNoteCount: 1,
        hasPrescription: false,
        prescriptionCount: 0,
        activePrescriptionCount: 0,
        hasReferralOrder: false,
        referralOrderCount: 0,
        hasVitalSigns: false,
        hasHomeMedications: false,
        telehealthMessageCount: 5,
        examinedItems: ['Phiên tư vấn trực tuyến (Video/Chat)', 'Ghi chú tư vấn trực tuyến (1 thành viên)'],
      },
    });

    render(<AdminTelehealthView />);

    await screen.findByRole('table', { name: 'Danh sách lịch khám theo hộ gia đình' });
    fireEvent.click(screen.getAllByRole('button', { name: 'Xem chi tiết' })[0]);

    const familyDialog = within(await screen.findByRole('dialog'));
    fireEvent.click(familyDialog.getAllByRole('button', { name: 'Hồ sơ ca khám' })[0]);

    const dialogs = await screen.findAllByRole('dialog');
    const dialog = within(dialogs[dialogs.length - 1]);
    expect(await dialog.findByText(/Ho nhẹ, không sốt, ăn uống bình thường/)).toBeInTheDocument();
    expect(dialog.getByText(/20 phút/)).toBeInTheDocument();
    expect(dialog.getByText(/5 tin nhắn/)).toBeInTheDocument();
    expect(dialog.getAllByText('Không có đơn thuốc').length).toBeGreaterThan(0);
    expect(dialog.getByRole('link', { name: 'Tham gia phòng WebRTC' })).toHaveAttribute(
      'href',
      MOCK_TELEHEALTH_ENCOUNTERS[0].telehealthRoomUrl,
    );
  });

  it('shows error alert and retries fetching when API fails', async () => {
    vi.mocked(telehealthApi.getEncounters).mockRejectedValueOnce(new Error('Lỗi kết nối máy chủ'));

    render(<AdminTelehealthView />);

    expect(await screen.findByText(/Lỗi kết nối máy chủ/i)).toBeInTheDocument();

    const retryBtn = screen.getByRole('button', { name: /Thử lại/i });
    vi.mocked(telehealthApi.getEncounters).mockResolvedValueOnce({
      data: MOCK_TELEHEALTH_ENCOUNTERS,
      pagination: {
        page: 1,
        pageSize: 20,
        totalItems: MOCK_TELEHEALTH_ENCOUNTERS.length,
        totalPages: 1,
      },
    });

    fireEvent.click(retryBtn);

    await waitFor(() => {
      expect(screen.queryByText(/Lỗi kết nối máy chủ/i)).not.toBeInTheDocument();
    });
  });
});
