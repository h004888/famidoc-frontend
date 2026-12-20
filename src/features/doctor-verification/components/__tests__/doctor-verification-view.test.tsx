import { profileApi } from '@/lib/api/profile.api';
import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { DoctorVerificationView } from '../doctor-verification-view';
import { doctorsApi } from '@/lib/api';
import { catalogsApi, FALLBACK_PUBLIC_CATALOGS } from '@/lib/api/catalogs.api';
import { DOCTOR_GATE_REFRESH_EVENT } from '@/components/layout/doctor-verification-gate';

const mockRouterReplace = vi.fn();
vi.mock('next/navigation', () => ({
  useRouter: () => ({ replace: mockRouterReplace, push: vi.fn() }),
}));

vi.mock('@/lib/api', () => ({
  extractErrorMessage: (err: any, fallback = 'Error') => err?.message ?? fallback,
  doctorsApi: {
    getDoctorMe: vi.fn(),
    submitMyCredentials: vi.fn(),
    fetchCredentialFileBlobUrl: vi.fn(),
  },
}));

vi.mock('@/lib/api/catalogs.api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/api/catalogs.api')>();
  return { ...actual, catalogsApi: { getCatalogs: vi.fn() } };
});

const SPEC_FM = '11111111-1111-4111-8111-111111111111';
const SPEC_IM = '22222222-2222-4222-8222-222222222222';
const SPEC_PED = '33333333-3333-4333-8333-333333333333';
const DEG_BS = 'd0000000-0000-4000-8000-0000000000b5';
const DEG_CKI = 'd0000000-0000-4000-8000-0000000000c1';
const DEG_TS = 'd0000000-0000-4000-8000-0000000000f5';
const TITLE_PGS = 'a0000000-0000-4000-8000-00000000009a';

const CATALOGS = {
  ...FALLBACK_PUBLIC_CATALOGS,
  medicalSpecialties: [
    { id: SPEC_FM, code: 'FAMILY_MEDICINE', nameVi: 'Y học gia đình', sortOrder: 1 },
    { id: SPEC_IM, code: 'INTERNAL_MEDICINE', nameVi: 'Nội tổng quát', sortOrder: 2 },
    { id: SPEC_PED, code: 'PEDIATRICS', nameVi: 'Nhi khoa', sortOrder: 3 },
  ],
  doctorDegrees: [
    { id: DEG_BS, code: 'BS', nameVi: 'Bác sĩ', shortName: 'BS', sortOrder: 1 },
    { id: DEG_CKI, code: 'CKI', nameVi: 'Bác sĩ Chuyên khoa I', shortName: 'BS. CKI', sortOrder: 4 },
    { id: DEG_TS, code: 'TS', nameVi: 'Tiến sĩ', shortName: 'TS. BS', sortOrder: 6 },
  ],
  doctorAcademicTitles: [
    { id: TITLE_PGS, code: 'PGS', nameVi: 'Phó Giáo sư', shortName: 'PGS', sortOrder: 1 },
  ],
};

const CCHN = 'Chứng chỉ / Giấy phép hành nghề (CCHN/GPHN)';
const DEGREE = 'Bằng chuyên môn';
const FM = 'Chứng chỉ Y học gia đình';

const baseDoctor = {
  avatarUrl: 'https://media.example/avatar.webp',
  id: 'doc-uuid-123',
  doctorName: 'BS. Phan Văn Minh',
  specialty: 'Khoa Y học Gia đình',
  experienceYears: 0,
  onboardingStatus: 'PENDING_SUBMISSION',
  facilityId: 'fac-1',
  facilityName: 'Bệnh viện An Sinh',
  credentials: [],
};

const existingCredentials = [
  {
    id: 'c1',
    credentialType: 'PRACTICE_LICENSE_CCHN',
    certificateNumber: 'CCHN-001',
    issueDate: '2022-01-01T00:00:00.000Z',
    issuingAuthority: 'Bộ Y tế',
    fileUrl: 'c1.pdf',
  },
  {
    id: 'c2',
    credentialType: 'DEGREE',
    certificateNumber: 'DEG-001',
    issueDate: '2020-01-01',
    issuingAuthority: 'ĐH Y Hà Nội',
    fileUrl: 'c2.pdf',
  },
  {
    id: 'c3',
    credentialType: 'FAMILY_MEDICINE_CERT',
    certificateNumber: 'FM-001',
    issueDate: '2023-01-01',
    issuingAuthority: 'Bộ Y tế',
    fileUrl: 'c3.pdf',
  },
];

function fillCredential(label: string, values: { number: string; issuer: string; date: string; file?: File }) {
  fireEvent.change(screen.getByLabelText(`Số hiệu ${label}`), { target: { value: values.number } });
  fireEvent.change(screen.getByLabelText(`Nơi cấp ${label}`), { target: { value: values.issuer } });
  fireEvent.change(screen.getByLabelText(`Ngày cấp ${label}`), { target: { value: values.date } });
  if (values.file) {
    fireEvent.change(screen.getByLabelText(`Tệp scan ${label}`), { target: { files: [values.file] } });
  }
}

async function confirmDoctorModal(confirmButtonName = 'Xác nhận gửi hồ sơ') {
  const dialog = await screen.findByRole('alertdialog');
  const confirmBtn = screen.getByRole('button', { name: confirmButtonName });
  expect(confirmBtn).toBeDisabled();
  const checkbox = dialog.querySelector('input[type="checkbox"]') as HTMLInputElement;
  expect(checkbox).toBeTruthy();
  fireEvent.click(checkbox);
  expect(confirmBtn).toBeEnabled();
  fireEvent.click(confirmBtn);
}

describe('DoctorVerificationView Component (Full-Page Inline Form)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(catalogsApi.getCatalogs).mockResolvedValue(CATALOGS as any);
  });

  it('renders full-page doctor profile, rejection reason, maxPanelCapacity 30, and existing credentials without popup modal', async () => {
    vi.mocked(doctorsApi.getDoctorMe).mockResolvedValue({
      ...baseDoctor,
      academicTitle: 'ThS.BS',
      experienceYears: 5,
      bio: 'Bác sĩ y học gia đình',
      activePanelCount: 2,
      maxPanelCapacity: 30,
      rejectionReason: 'Bản scan chứng chỉ Y học gia đình bị mờ ngày cấp.',
      credentials: existingCredentials.slice(0, 2),
    } as any);

    render(<DoctorVerificationView />);

    await waitFor(() => {
      expect(screen.getByText(/Hồ Sơ Y Khoa & Xác Thực Chứng Chỉ Hành Nghề/i)).toBeInTheDocument();
      expect(screen.getByDisplayValue('CCHN-001')).toBeInTheDocument();
      expect(screen.getByDisplayValue('DEG-001')).toBeInTheDocument();
      expect(screen.getByText(/Bản scan chứng chỉ Y học gia đình bị mờ ngày cấp\./i)).toBeInTheDocument();
      expect(screen.getByText(/2 \/ 30 hộ gia đình/i)).toBeInTheDocument();
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
    // Ngày cấp hiển thị dd/mm/yyyy; tên chuyên khoa cũ "Khoa Y học Gia đình" được ánh xạ về danh mục.
    expect(screen.getByLabelText(`Ngày cấp ${CCHN}`)).toHaveValue('01/01/2022');
    expect(screen.getByLabelText(/Chuyên khoa hành nghề chính/i)).toHaveValue(SPEC_FM);
    expect(screen.getByLabelText(/Học hàm \/ Học vị/i)).toHaveValue('ThS.BS');
  });

  it('edits inline profile fields and submits real files + metadata for all 3 required credentials', async () => {
    vi.mocked(doctorsApi.getDoctorMe).mockResolvedValue(baseDoctor as any);
    vi.mocked(doctorsApi.submitMyCredentials).mockResolvedValue({
      ...baseDoctor,
      academicTitle: 'PGS.TS.BS',
      onboardingStatus: 'PENDING_FACILITY_REVIEW',
    } as any);

    render(<DoctorVerificationView />);

    fireEvent.change(await screen.findByLabelText(/Học hàm \/ Học vị/i), { target: { value: 'PGS.TS.BS' } });
    fireEvent.change(screen.getByLabelText(/Chuyên khoa hành nghề chính/i), { target: { value: SPEC_IM } });
    fireEvent.click(screen.getByLabelText('Nhi khoa'));
    fireEvent.change(screen.getByLabelText(/Số năm kinh nghiệm/i), { target: { value: '7' } });
    fireEvent.change(screen.getByLabelText(/Tiểu sử/i), {
      target: { value: '  Kinh nghiệm chăm sóc sức khỏe ban đầu  ' },
    });

    const cchnFile = new File(['%PDF-1.4 cchn'], 'cchn.pdf', { type: 'application/pdf' });
    const degreeFile = new File(['png-degree'], 'degree.png', { type: 'image/png' });
    const fmFile = new File(['jpg-fm'], 'fm.jpg', { type: 'image/jpeg' });
    fillCredential(CCHN, { number: ' 004128/BYT-CCHN ', issuer: 'Bộ Y Tế', date: '15062022', file: cchnFile });
    fillCredential(DEGREE, { number: 'BYK-2018-09', issuer: 'ĐH Y Dược TP.HCM', date: '10/07/2018', file: degreeFile });
    fillCredential(FM, { number: 'YHGD-2023-55', issuer: 'Bộ Y Tế', date: '01/03/2023', file: fmFile });

    // Ô ngày tự chèn dấu "/"
    expect(screen.getByLabelText(`Ngày cấp ${CCHN}`)).toHaveValue('15/06/2022');

    fireEvent.click(screen.getByRole('button', { name: /Gửi Thẩm Định/i }));
    await confirmDoctorModal();

    await waitFor(() => {
      expect(doctorsApi.submitMyCredentials).toHaveBeenCalledWith(
        expect.objectContaining({
          academicTitle: 'PGS.TS.BS',
          degreeId: DEG_TS,
          academicTitleId: TITLE_PGS,
          specialty: 'Nội tổng quát',
          specialtyIds: [SPEC_IM, SPEC_PED],
          experienceYears: 7,
          bio: 'Kinh nghiệm chăm sóc sức khỏe ban đầu',
          cchnFiles: [cchnFile],
          degreeFiles: [degreeFile],
          familyMedicineFiles: [fmFile],
          credentials: [
            {
              credentialType: 'PRACTICE_LICENSE_CCHN',
              certificateNumber: '004128/BYT-CCHN',
              issueDate: '2022-06-15',
              issuingAuthority: 'Bộ Y Tế',
              keepFileIds: [],
            },
            {
              credentialType: 'DEGREE',
              certificateNumber: 'BYK-2018-09',
              issueDate: '2018-07-10',
              issuingAuthority: 'ĐH Y Dược TP.HCM',
              keepFileIds: [],
            },
            {
              credentialType: 'FAMILY_MEDICINE_CERT',
              certificateNumber: 'YHGD-2023-55',
              issueDate: '2023-03-01',
              issuingAuthority: 'Bộ Y Tế',
              keepFileIds: [],
            },
          ],
        }),
      );
    });
  });

  it('chặn nộp và hiện lỗi ngay dưới từng ô khi thiếu / sai dữ liệu, focus ô lỗi đầu tiên', async () => {
    vi.mocked(doctorsApi.getDoctorMe).mockResolvedValue({ ...baseDoctor, specialty: 'sdadcasa' } as any);

    render(<DoctorVerificationView />);
    await screen.findByLabelText(/Học hàm \/ Học vị/i);
    // Chuyên khoa rác trong DB → không tự chọn, có thông báo cần chọn lại
    expect(screen.getByLabelText(/Chuyên khoa hành nghề chính/i)).toHaveValue('');
    expect(screen.getByText(/Chuyên khoa hiện tại "sdadcasa" không có trong danh mục chuẩn/i)).toBeInTheDocument();

    fillCredential(CCHN, { number: 'ABC-XYZ', issuer: '12345', date: '31/02/2022' });
    fillCredential(DEGREE, { number: 'abc-xyz', issuer: 'Bộ Y tế', date: '01/01/2099' });
    fireEvent.change(screen.getByLabelText(/Số năm kinh nghiệm/i), { target: { value: '' } });

    fireEvent.click(screen.getByRole('button', { name: /Gửi Thẩm Định/i }));

    expect(doctorsApi.submitMyCredentials).not.toHaveBeenCalled();
    expect(await screen.findByText('Vui lòng chọn học hàm / học vị')).toBeInTheDocument();
    expect(screen.getByText('Vui lòng chọn chuyên khoa hành nghề chính')).toBeInTheDocument();
    expect(screen.getByText('Vui lòng nhập số năm kinh nghiệm')).toBeInTheDocument();
    expect(screen.getByText(new RegExp(`Số hiệu ${CCHN.replace(/[()/]/g, '.')} phải có chữ số`))).toBeInTheDocument();
    expect(screen.getByText(/Cơ quan cấp Chứng chỉ \/ Giấy phép hành nghề .* chỉ gồm chữ/)).toBeInTheDocument();
    expect(screen.getByText(/Ngày cấp Chứng chỉ \/ Giấy phép hành nghề .* không hợp lệ/)).toBeInTheDocument();
    expect(screen.getByText(`Ngày cấp ${DEGREE} không được ở tương lai`)).toBeInTheDocument();
    expect(screen.getByText(`Vui lòng nhập số hiệu ${FM}`)).toBeInTheDocument();
    expect(screen.getByText(`Vui lòng tải lên tệp scan (PDF/PNG/JPG) cho ${FM}`)).toBeInTheDocument();
    expect(screen.getByLabelText(/Học hàm \/ Học vị/i)).toHaveAttribute('aria-invalid', 'true');
    expect(document.activeElement).toBe(screen.getByLabelText(/Học hàm \/ Học vị/i));
  });

  it('kiểm tra khi rời ô: bắt trùng số hiệu giữa các giấy tờ, xoá lỗi khi sửa', async () => {
    vi.mocked(doctorsApi.getDoctorMe).mockResolvedValue(baseDoctor as any);
    render(<DoctorVerificationView />);
    await screen.findByLabelText(/Học hàm \/ Học vị/i);

    const cchnNumber = screen.getByLabelText(`Số hiệu ${CCHN}`);
    const degreeNumber = screen.getByLabelText(`Số hiệu ${DEGREE}`);
    fireEvent.change(cchnNumber, { target: { value: '004128/BYT-CCHN' } });
    fireEvent.blur(cchnNumber);
    fireEvent.change(degreeNumber, { target: { value: '004128 / byt-cchn'.replace(/ /g, '') } });
    fireEvent.blur(degreeNumber);

    expect(
      await screen.findByText(new RegExp(`Số hiệu ${DEGREE} đang trùng với số hiệu Chứng chỉ`)),
    ).toBeInTheDocument();
    expect(degreeNumber).toHaveAttribute('aria-invalid', 'true');

    fireEvent.change(degreeNumber, { target: { value: 'BYK-2019-88' } });
    expect(screen.queryByText(/đang trùng với số hiệu/)).not.toBeInTheDocument();

    const exp = screen.getByLabelText(/Số năm kinh nghiệm/i);
    fireEvent.change(exp, { target: { value: '7a5' } });
    expect(exp).toHaveValue('75');
    fireEvent.blur(exp);
    expect(await screen.findByText('Số năm kinh nghiệm tối đa 60 năm')).toBeInTheDocument();
  });

  it('từ chối tệp sai định dạng / quá 10MB / rỗng ngay khi chọn và hiện lỗi tại ô tệp', async () => {
    vi.mocked(doctorsApi.getDoctorMe).mockResolvedValue(baseDoctor as any);
    render(<DoctorVerificationView />);
    await screen.findByLabelText(/Học hàm \/ Học vị/i);

    const input = screen.getByLabelText(`Tệp scan ${CCHN}`);
    fireEvent.change(input, {
      target: { files: [new File(['x'], 'cchn.docx', { type: 'application/msword' })] },
    });
    expect(await screen.findByText(/chỉ chấp nhận tệp PDF, PNG hoặc JPG\/JPEG/)).toBeInTheDocument();

    const spoofed = new File(['x'], 'cchn.pdf', { type: 'text/html' });
    fireEvent.change(screen.getByLabelText(`Tệp scan ${CCHN}`), { target: { files: [spoofed] } });
    expect(await screen.findByText(/chỉ chấp nhận tệp PDF, PNG hoặc JPG\/JPEG/)).toBeInTheDocument();

    const big = new File(['x'], 'big.pdf', { type: 'application/pdf' });
    Object.defineProperty(big, 'size', { value: 10 * 1024 * 1024 + 1 });
    fireEvent.change(screen.getByLabelText(`Tệp scan ${CCHN}`), { target: { files: [big] } });
    expect(await screen.findByText(/vượt quá giới hạn 10MB/)).toBeInTheDocument();

    const empty = new File([], 'empty.pdf', { type: 'application/pdf' });
    fireEvent.change(screen.getByLabelText(`Tệp scan ${CCHN}`), { target: { files: [empty] } });
    expect(await screen.findByText(/rỗng hoặc bị lỗi/)).toBeInTheDocument();
    expect(screen.queryByText(/Tệp mới:/)).not.toBeInTheDocument();
  });

  it('ô tải tệp giống trang CSYT: chọn nhiều tệp, tối đa 5, Xem mở modal xem trước, ✕ bỏ tệp', async () => {
    const createUrl = vi.fn(() => 'blob:local-preview');
    const revokeUrl = vi.fn();
    Object.assign(URL, { createObjectURL: createUrl, revokeObjectURL: revokeUrl });
    vi.mocked(doctorsApi.getDoctorMe).mockResolvedValue(baseDoctor as any);
    render(<DoctorVerificationView />);
    await screen.findByLabelText(/Học hàm \/ Học vị/i);

    expect(screen.getByText(`Thêm tệp scan ${DEGREE}`)).toBeInTheDocument();
    const input = () => screen.getByLabelText(`Tệp scan ${DEGREE}`);
    expect(input()).toHaveAttribute('multiple');

    const page1 = new File(['png'], 'bang-trang-1.png', { type: 'image/png' });
    const page2 = new File(['pdf2'], 'bang-trang-2.pdf', { type: 'application/pdf' });
    fireEvent.change(input(), { target: { files: [page1, page2] } });
    expect(await screen.findByText('bang-trang-1.png')).toBeInTheDocument();
    expect(screen.getByText('bang-trang-2.pdf')).toBeInTheDocument();
    expect(screen.getByText('2/5')).toBeInTheDocument();

    // Chọn thêm 4 tệp → chỉ nhận 3 (đủ 5), báo bỏ qua tệp thứ 6; ẩn ô chọn khi đã đủ
    const more = [3, 4, 5, 6].map((n) => new File([`p${n}`], `trang-${n}.jpg`, { type: 'image/jpeg' }));
    fireEvent.change(input(), { target: { files: more } });
    expect(await screen.findByText('trang-5.jpg')).toBeInTheDocument();
    expect(screen.queryByText('trang-6.jpg')).not.toBeInTheDocument();
    expect(screen.getByText(/chỉ được tối đa 5 tệp scan — đã bỏ qua "trang-6.jpg"/)).toBeInTheDocument();
    expect(screen.queryByText(`Thêm tệp scan ${DEGREE}`)).not.toBeInTheDocument();

    fireEvent.click(screen.getAllByRole('button', { name: 'Xem' })[0]);
    const dialog = await screen.findByRole('dialog', { name: `Xem lại ${DEGREE}` });
    expect(dialog.querySelector('img')).toHaveAttribute('src', 'blob:local-preview');
    fireEvent.click(screen.getByRole('button', { name: 'Đóng xem trước' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(revokeUrl).toHaveBeenCalledWith('blob:local-preview');

    fireEvent.click(screen.getByRole('button', { name: `Bỏ tệp bang-trang-1.png của ${DEGREE}` }));
    expect(screen.queryByText('bang-trang-1.png')).not.toBeInTheDocument();
    expect(screen.getByText('4/5')).toBeInTheDocument();
    expect(screen.getByText(`Thêm tệp scan ${DEGREE}`)).toBeInTheDocument();
  });

  it('tệp đã nộp hiện trong danh sách, xem được từng tệp, xoá được và gửi keepFileIds', async () => {
    Object.assign(URL, { createObjectURL: vi.fn(), revokeObjectURL: vi.fn() });
    vi.mocked(doctorsApi.getDoctorMe).mockResolvedValue({
      ...baseDoctor,
      academicTitle: 'BS',
      experienceYears: 5,
      credentials: [
        {
          ...existingCredentials[0],
          files: [
            { id: 'f-1', fileName: 'cchn-mat-truoc.jpg', mimeType: 'image/jpeg', size: 377856, uploadedAt: '', fileUrl: '/x/f-1' },
            { id: 'f-2', fileName: 'cchn-mat-sau.jpg', mimeType: 'image/jpeg', size: 300000, uploadedAt: '', fileUrl: '/x/f-2' },
          ],
        },
        existingCredentials[1],
        existingCredentials[2],
      ],
    } as any);
    vi.mocked(doctorsApi.fetchCredentialFileBlobUrl).mockResolvedValue('blob:existing');
    vi.mocked(doctorsApi.submitMyCredentials).mockResolvedValue({ ...baseDoctor, onboardingStatus: 'PENDING_FACILITY_REVIEW' } as any);
    render(<DoctorVerificationView />);

    expect(await screen.findByText('cchn-mat-truoc.jpg')).toBeInTheDocument();
    expect(screen.getByText('cchn-mat-sau.jpg')).toBeInTheDocument();
    expect(screen.getByText('c2.pdf')).toBeInTheDocument(); // dữ liệu cũ chỉ có fileUrl
    expect(screen.getAllByText('Đã nộp')).toHaveLength(4);

    fireEvent.click(screen.getAllByRole('button', { name: 'Xem' })[1]);
    expect(await screen.findByRole('dialog', { name: `Xem lại ${CCHN}` })).toBeInTheDocument();
    expect(doctorsApi.fetchCredentialFileBlobUrl).toHaveBeenCalledWith('me', 'c1', 'f-2');
    fireEvent.click(screen.getByRole('button', { name: 'Đóng xem trước' }));

    fireEvent.click(screen.getByRole('button', { name: `Xoá tệp cchn-mat-truoc.jpg của ${CCHN}` }));
    expect(screen.queryByText('cchn-mat-truoc.jpg')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Gửi Thẩm Định/i }));
    await confirmDoctorModal();
    await waitFor(() => {
      expect(doctorsApi.submitMyCredentials).toHaveBeenCalledWith(
        expect.objectContaining({
          credentials: [
            expect.objectContaining({ credentialType: 'PRACTICE_LICENSE_CCHN', keepFileIds: ['f-2'] }),
            expect.objectContaining({ credentialType: 'DEGREE', keepFileIds: ['legacy'] }),
            expect.objectContaining({ credentialType: 'FAMILY_MEDICINE_CERT', keepFileIds: ['legacy'] }),
          ],
          cchnFiles: [],
        }),
      );
    });
  });

  it('xoá hết tệp của một giấy tờ → báo bắt buộc tải lên, không gửi', async () => {
    vi.mocked(doctorsApi.getDoctorMe).mockResolvedValue({
      ...baseDoctor,
      academicTitle: 'BS',
      experienceYears: 5,
      credentials: existingCredentials,
    } as any);
    render(<DoctorVerificationView />);
    fireEvent.click(await screen.findByRole('button', { name: `Xoá tệp c3.pdf của ${FM}` }));
    fireEvent.click(screen.getByRole('button', { name: /Gửi Thẩm Định/i }));
    expect(await screen.findByText(`Vui lòng tải lên tệp scan (PDF/PNG/JPG) cho ${FM}`)).toBeInTheDocument();
    expect(doctorsApi.submitMyCredentials).not.toHaveBeenCalled();
  });

  it('hiện lỗi máy chủ đúng ô (trùng số CCHN 409) và gửi giấy tờ theo đúng thứ tự', async () => {
    vi.mocked(doctorsApi.getDoctorMe).mockResolvedValue({
      ...baseDoctor,
      academicTitle: 'BS.CKI',
      experienceYears: 5,
      credentials: existingCredentials,
    } as any);
    vi.mocked(doctorsApi.submitMyCredentials).mockRejectedValue({
      message: 'Số CCHN đã được đăng ký',
      response: {
        status: 409,
        data: {
          invalidParams: [
            {
              field: 'credentials.0.certificateNumber',
              message: 'Số Chứng chỉ / Giấy phép hành nghề "CCHN-001" đã được một bác sĩ khác đăng ký trên hệ thống.',
            },
          ],
        },
      },
    });

    render(<DoctorVerificationView />);
    fireEvent.click(await screen.findByRole('button', { name: /Gửi Thẩm Định/i }));
    await confirmDoctorModal();

    expect(
      await screen.findByText(/"CCHN-001" đã được một bác sĩ khác đăng ký/),
    ).toBeInTheDocument();
    expect(screen.getByLabelText(`Số hiệu ${CCHN}`)).toHaveAttribute('aria-invalid', 'true');
    expect(doctorsApi.submitMyCredentials).toHaveBeenCalledWith(
      expect.objectContaining({
        academicTitle: 'BS.CKI',
        degreeId: DEG_CKI,
        specialtyIds: [SPEC_FM],
        credentials: expect.arrayContaining([
          expect.objectContaining({ credentialType: 'PRACTICE_LICENSE_CCHN', issueDate: '2022-01-01' }),
        ]),
      }),
    );
    expect(mockRouterReplace).not.toHaveBeenCalled();
  });

  it('không cho nộp khi không tải được danh mục chuẩn (tránh gửi ID giả)', async () => {
    vi.mocked(catalogsApi.getCatalogs).mockResolvedValue(FALLBACK_PUBLIC_CATALOGS);
    vi.mocked(doctorsApi.getDoctorMe).mockResolvedValue({
      ...baseDoctor,
      academicTitle: 'BS',
      experienceYears: 5,
      credentials: existingCredentials,
    } as any);

    render(<DoctorVerificationView />);
    expect(
      await screen.findByText(/Không tải được danh mục chuyên khoa \/ học vị chuẩn từ máy chủ\. Vui lòng tải lại trang trước/),
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Gửi Thẩm Định/i }));
    await waitFor(() => {
      expect(screen.getByText(/Vui lòng tải lại trang rồi nộp lại/)).toBeInTheDocument();
    });
    expect(doctorsApi.submitMyCredentials).not.toHaveBeenCalled();
  });

  it.each(['ACTIVE', 'FACILITY_VERIFIED', 'SUSPENDED', 'PENDING_FACILITY_REVIEW'])(
    'locks form inputs and hides submit footer when onboardingStatus is %s',
    async (status) => {
      vi.mocked(doctorsApi.getDoctorMe).mockResolvedValue({
        ...baseDoctor,
        specialty: 'Y học gia đình',
        experienceYears: 5,
        onboardingStatus: status,
      } as any);

      render(<DoctorVerificationView />);

      const specialtyInput = await screen.findByLabelText(/Chuyên khoa hành nghề chính/i);
      expect(specialtyInput).toBeDisabled();
      expect(screen.getByLabelText(/Học hàm \/ Học vị/i)).toBeDisabled();
      expect(screen.getByLabelText(`Số hiệu ${CCHN}`)).toBeDisabled();
      expect(screen.queryByRole('button', { name: /Gửi Thẩm Định/i })).not.toBeInTheDocument();
      expect(screen.queryByRole('button', { name: /Cập nhật & Gửi lại Thẩm định/i })).not.toBeInTheDocument();
    },
  );

  it('redirects to /doctor after successful submit using existing credentials', async () => {
    mockRouterReplace.mockClear();
    const refreshListener = vi.fn();
    window.addEventListener(DOCTOR_GATE_REFRESH_EVENT, refreshListener);

    try {
      vi.mocked(doctorsApi.getDoctorMe).mockResolvedValueOnce({
        ...baseDoctor,
        specialty: 'Y học gia đình',
        academicTitle: 'BS',
        experienceYears: 5,
        credentials: existingCredentials,
      } as any);
      vi.mocked(doctorsApi.submitMyCredentials).mockResolvedValueOnce({
        ...baseDoctor,
        onboardingStatus: 'PENDING_FACILITY_REVIEW',
      } as any);

      render(<DoctorVerificationView />);
      fireEvent.click(await screen.findByRole('button', { name: /Gửi Thẩm Định/i }));
      await confirmDoctorModal();

      await waitFor(() => {
        expect(doctorsApi.submitMyCredentials).toHaveBeenCalledWith(
          expect.objectContaining({ cchnFiles: [], degreeFiles: [], familyMedicineFiles: [] }),
        );
        expect(refreshListener).toHaveBeenCalled();
        expect(mockRouterReplace).toHaveBeenCalledWith('/doctor');
      });
    } finally {
      window.removeEventListener(DOCTOR_GATE_REFRESH_EVENT, refreshListener);
    }
  });
});

describe('DoctorVerificationView: ảnh đại diện bắt buộc', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(catalogsApi.getCatalogs).mockResolvedValue(CATALOGS as any);
    vi.mocked(doctorsApi.getDoctorMe).mockResolvedValue({
      ...baseDoctor,
      avatarUrl: null,
      credentials: existingCredentials,
    } as any);
  });

  const submit = async () => {
    fireEvent.click(await screen.findByRole('button', { name: /Gửi Thẩm Định|Cập nhật & Gửi lại/ }));
  };
  const pickAvatar = () =>
    fireEvent.change(screen.getByLabelText(/Ảnh đại diện/), {
      target: { files: [new File(['jpg'], 'me.jpg', { type: 'image/jpeg' })] },
    });

  it('thiếu ảnh thì chặn nộp', async () => {
    render(<DoctorVerificationView />);
    await screen.findByDisplayValue('CCHN-001');

    await submit();

    expect(await screen.findByText(/Vui lòng tải lên ảnh đại diện|Còn \d+ trường|Vui lòng/, { selector: '#avatar-input-error' })).toBeInTheDocument();
    expect(doctorsApi.submitMyCredentials).not.toHaveBeenCalled();
  });

  it('gửi ảnh đã chọn và hiện lỗi 422 của server đúng ô ảnh', async () => {
    vi.mocked(doctorsApi.submitMyCredentials).mockRejectedValue({
      details: {
        error: { invalidParams: [{ field: 'avatar', message: 'Ảnh đại diện không đúng định dạng.' }] },
      },
    });
    render(<DoctorVerificationView />);
    await screen.findByDisplayValue('CCHN-001');
    fireEvent.change(screen.getByLabelText(/Học hàm \/ Học vị/i), { target: { value: 'ThS.BS' } });
    fireEvent.change(screen.getByLabelText(/Chuyên khoa hành nghề chính/i), { target: { value: SPEC_FM } });
    pickAvatar();

    await submit();
    await confirmDoctorModal();

    expect(await screen.findByText('Ảnh đại diện không đúng định dạng.', { selector: '#avatar-input-error' })).toBeInTheDocument();
    expect(vi.mocked(doctorsApi.submitMyCredentials).mock.calls[0][0].avatarFile?.name).toBe('me.jpg');
  });
});

describe('DoctorVerificationView: chế độ bản chỉnh sửa', () => {
  it('hồ sơ ACTIVE vẫn sửa được chuyên môn, gửi vào bản chỉnh sửa chứ không nộp lại hồ sơ', async () => {
    vi.clearAllMocks();
    vi.mocked(catalogsApi.getCatalogs).mockResolvedValue(CATALOGS as any);
    vi.mocked(doctorsApi.getDoctorMe).mockResolvedValue({
      ...baseDoctor,
      onboardingStatus: 'ACTIVE',
      academicTitle: 'ThS.BS',
      bio: 'cũ',
      credentials: existingCredentials,
    } as any);
    const submit = vi.spyOn(profileApi, 'submitRevision').mockResolvedValue({} as any);
    const onSubmitted = vi.fn();

    render(<DoctorVerificationView mode="revision" hideDegreeDescription onSubmitted={onSubmitted} />);
    await screen.findByDisplayValue('CCHN-001');

    expect(
      screen.queryByText('Bằng Bác sĩ đa khoa, Thạc sĩ, Chuyên khoa I/II hoặc Tiến sĩ Y khoa.'),
    ).not.toBeInTheDocument();
    expect(screen.queryByLabelText(/Ảnh đại diện/)).not.toBeInTheDocument();
    fireEvent.change(screen.getByLabelText(/Số năm kinh nghiệm/), {
      target: { value: '8' },
    });
    fireEvent.change(screen.getByLabelText(`Số hiệu ${CCHN}`), {
      target: { value: 'CCHN-999' },
    });
    fireEvent.change(screen.getByLabelText(/Chuyên khoa hành nghề chính/i), { target: { value: SPEC_FM } });
    fireEvent.click(screen.getByRole('button', { name: 'Gửi yêu cầu duyệt' }));
    await confirmDoctorModal('Xác nhận gửi chỉnh sửa');

    await waitFor(() => expect(onSubmitted).toHaveBeenCalled());
    const [owner, form] = submit.mock.calls[0];
    expect(owner).toBe('doctors');
    expect((form as FormData).get('experienceYears')).toBe('8');
    expect((form as FormData).get('credentials')).toContain('CCHN-999');
    expect(doctorsApi.submitMyCredentials).not.toHaveBeenCalled();
  });

  it('mở modal xác nhận và giữ nguyên dữ liệu khi bấm Kiểm tra lại', async () => {
    vi.clearAllMocks();
    vi.mocked(catalogsApi.getCatalogs).mockResolvedValue(CATALOGS as any);
    vi.mocked(doctorsApi.getDoctorMe).mockResolvedValue({
      ...baseDoctor,
      academicTitle: 'BS.CKI',
      experienceYears: 5,
      credentials: existingCredentials,
    } as any);

    render(<DoctorVerificationView />);
    const cchnInput = await screen.findByDisplayValue('CCHN-001');
    fireEvent.change(cchnInput, { target: { value: 'CCHN-888' } });
    fireEvent.click(screen.getByRole('button', { name: /Gửi Thẩm Định/i }));

    const dialog = await screen.findByRole('alertdialog');
    expect(dialog).toHaveTextContent('CCHN-888');
    expect(screen.getByRole('button', { name: 'Xác nhận gửi hồ sơ' })).toBeDisabled();
    expect(doctorsApi.submitMyCredentials).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'Kiểm tra lại' }));
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
    expect(doctorsApi.submitMyCredentials).not.toHaveBeenCalled();
    expect(cchnInput).toHaveValue('CCHN-888');
  });

  it('nạp học hàm/học vị từ tên đầy đủ hoặc academicTitleId và hiển thị đúng tên bác sĩ trong modal xác nhận', async () => {
    vi.clearAllMocks();
    vi.mocked(catalogsApi.getCatalogs).mockResolvedValue({
      ...CATALOGS,
      doctorAcademicTitles: [
        { id: 'title-pgs-id', code: 'PGS', nameVi: 'Phó Giáo sư', sortOrder: 1 },
      ],
    } as any);
    vi.mocked(doctorsApi.getDoctorMe).mockResolvedValue({
      ...baseDoctor,
      doctorName: 'BS. Nguyễn Văn Minh',
      academicTitle: 'Thạc sĩ Bác sĩ',
      doctorDegree: null,
      academicTitleId: null,
      experienceYears: 5,
      credentials: existingCredentials,
    } as any);

    render(<DoctorVerificationView />);
    const titleSelect = await screen.findByLabelText(/Học hàm \/ Học vị/i);
    await waitFor(() => expect(titleSelect).toHaveValue('ThS.BS'));

    fireEvent.click(screen.getByRole('button', { name: /Gửi Thẩm Định/i }));
    const dialog = await screen.findByRole('alertdialog');
    expect(dialog).toHaveTextContent('BS. Nguyễn Văn Minh');
    expect(dialog).not.toHaveTextContent('Bác sĩ—');
  });

  it('nạp học hàm/học vị từ academicTitleId khi academicTitle và doctorDegree rỗng', async () => {
    vi.clearAllMocks();
    vi.mocked(catalogsApi.getCatalogs).mockResolvedValue({
      ...CATALOGS,
      doctorAcademicTitles: [
        { id: 'title-pgs-id', code: 'PGS', nameVi: 'Phó Giáo sư', sortOrder: 1 },
      ],
    } as any);
    vi.mocked(doctorsApi.getDoctorMe).mockResolvedValue({
      ...baseDoctor,
      academicTitle: null,
      doctorDegree: null,
      academicTitleId: 'title-pgs-id',
      experienceYears: 5,
      credentials: existingCredentials,
    } as any);

    render(<DoctorVerificationView />);
    const titleSelect = await screen.findByLabelText(/Học hàm \/ Học vị/i);
    await waitFor(() => expect(titleSelect).toHaveValue('PGS.TS.BS'));
  });
});
