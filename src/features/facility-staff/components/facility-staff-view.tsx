'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { toast } from 'sonner';
import {
  doctorsApi,
  type CreateFacilityDoctorPayload,
  type DoctorCredentialDto,
  type DoctorProfileDto,
  type DoctorQuotaProposalDto,
} from '@/lib/api/doctors.api';

type RawFacilityDoctor = DoctorProfileDto & {
  fullName?: string;
  cchnNumber?: string;
  cchnIssueDate?: string;
  onboardingStatus?: DoctorStaff['onboardingStatus'];
};

interface CreatedDoctorRecord {
  id?: string;
  mailSent?: boolean;
  mailWarning?: string;
  email?: string;
  phone?: string;
}
import { extractErrorMessage } from '@/lib/api';
import { FacilityDoctorIncidentsPanel } from '@/features/facility-coordination/components/facility-doctor-incidents-panel';
import { DOCTOR_ACADEMIC_TITLE_OPTIONS } from '@/lib/constants/doctor-academic-titles';
import {
  catalogsApi,
  FALLBACK_PUBLIC_CATALOGS,
  type PublicCatalogsResponse,
} from '@/lib/api/catalogs.api';
import {
  isValidVietnameseMobilePhone,
  normalizeVietnameseMobilePhone,
} from '@/lib/phone-vn';
import { ConfirmDialog } from '@/components/shared';
import { useFacilityVerificationGateState } from '@/components/layout/facility-verification-gate';
import { FacilityDoctorExcelImportModal } from './facility-doctor-excel-import-modal';

const DEFAULT_SPECIALTY_OPTIONS = [
  'Y học gia đình',
  'Khoa Nội Tổng quát',
  'Khoa Nhi',
  'Khoa Nội tiết',
  'Khoa Cấp cứu & Y tế Gia đình',
];

export interface DoctorStaff {
  id: string;
  name: string;
  title: string;
  department: string;
  cchnNumber: string;
  issueDate: string;
  credentialsCount?: number;
  rejectionReason?: string | null;
  panelCap: number;
  maxCap: number;
  rating: number | null;
  totalReviews: number;
  status: 'active' | 'on_leave' | 'pending_approval';
  onboardingStatus?:
  | 'PENDING_SUBMISSION'
  | 'PENDING_FACILITY_REVIEW'
  | 'FACILITY_VERIFIED'
  | 'ACTIVE'
  | 'SUSPENDED';
  email?: string;
  phone?: string;
  experienceYears?: number;
  academicTitle?: string;
}

export function FacilityStaffView() {
  const { facilityProfile } = useFacilityVerificationGateState();
  const hasExplicitNoActiveB2b =
    facilityProfile !== null && facilityProfile.hasActiveStaffingContract === false;

  const [staffList, setStaffList] = useState<DoctorStaff[]>([]);
  const [catalogs, setCatalogs] = useState<PublicCatalogsResponse>(FALLBACK_PUBLIC_CATALOGS);
  const [fetchError, setFetchError] = useState<string | null>(null);
  const [filterDepartment, setFilterDepartment] = useState<string>('all');
  const [filterStatus, setFilterStatus] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');

  // Modal Thêm Bác sĩ (tối giản) & Modal Import Excel
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isImportModalOpen, setIsImportModalOpen] = useState(false);
  const [newDoctorName, setNewDoctorName] = useState('');
  const [newDoctorEmail, setNewDoctorEmail] = useState('');
  const [newDoctorPhone, setNewDoctorPhone] = useState('');
  const [newDoctorExp, setNewDoctorExp] = useState('');
  const [newDoctorDept, setNewDoctorDept] = useState('Y học gia đình');
  const [customDoctorDept, setCustomDoctorDept] = useState('');
  const [newDoctorTitle, setNewDoctorTitle] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);
  const [confirmApproveDoctor, setConfirmApproveDoctor] = useState<DoctorStaff | null>(null);
  const [isApprovingDoctor, setIsApprovingDoctor] = useState(false);

  // Modal Thông báo cấp tài khoản thành công (không hiển thị mật khẩu cứng)
  const [createdDoctorInfo, setCreatedDoctorInfo] = useState<{
    name: string;
    email: string;
    specialty: string;
    mailSent: boolean;
    mailWarning?: string;
  } | null>(null);

  // Đề xuất điều chỉnh Quota bác sĩ (Task 5.3)
  const [quotaProposals, setQuotaProposals] = useState<DoctorQuotaProposalDto[]>([]);
  const [quotaTargetDoctor, setQuotaTargetDoctor] = useState<DoctorStaff | null>(null);
  const [requestedMaxPanel, setRequestedMaxPanel] = useState<string>('5');
  const [quotaReason, setQuotaReason] = useState<string>('');
  const [isSubmittingQuota, setIsSubmittingQuota] = useState(false);

  // Tải danh sách bác sĩ trực tiếp từ Backend API
  const fetchDoctors = async () => {
    setFetchError(null);
    try {
      const docs = (await doctorsApi.getFacilityDoctors()) as RawFacilityDoctor[];
      if (Array.isArray(docs)) {
        const mapped: DoctorStaff[] = docs.map((d: RawFacilityDoctor, idx: number) => {
          const creds: DoctorCredentialDto[] = Array.isArray(d.credentials) ? d.credentials : [];
          const cred =
            creds.find((c) => c.credentialType === 'PRACTICE_LICENSE_CCHN') ||
            (creds.length > 0 ? creds[0] : null);
          const cchnNumber =
            cred?.certificateNumber ||
            d.cchnNumber ||
            (d.onboardingStatus === 'PENDING_SUBMISSION' && !cred ? 'Chờ BS nộp hồ sơ' : 'Chưa có');
          const issueDate = cred?.issueDate
            ? new Date(cred.issueDate).toLocaleDateString('vi-VN')
            : d.cchnIssueDate || 'Chưa có';
          return {
            id: d.id || `DOC-00${idx + 1}`,
            name: d.doctorName || d.fullName || 'Bác sĩ',
            title: d.academicTitle ? `${d.academicTitle} • ${d.specialty || 'Y học Gia đình'}` : d.specialty ? `Bác sĩ ${d.specialty}` : 'Bác sĩ Gia đình',
            department: d.specialty || 'Khoa Y học Gia đình',
            cchnNumber,
            issueDate,
            credentialsCount: creds.length,
            rejectionReason: d.rejectionReason || null,
            panelCap: d.activeAndHeldCount ?? d.activePanelCount ?? 0,
            maxCap: d.maxPanelCapacity ?? 5,
            rating: d.ratingAvg ?? null,
            totalReviews: d.totalReviews ?? 0,
            status: d.onboardingStatus === 'ACTIVE' ? 'active' : 'pending_approval',
            onboardingStatus: d.onboardingStatus || 'PENDING_SUBMISSION',
            email: d.email,
            phone: d.phone,
          };
        });
        setStaffList(mapped);
      } else {
        setStaffList([]);
      }
    } catch (err) {
      const msg = extractErrorMessage(err, 'Không thể tải danh sách bác sĩ trực thuộc từ máy chủ.');
      setFetchError(msg);
      setStaffList([]);
    }
  };

  const fetchQuotaProposals = async () => {
    if (typeof doctorsApi.getFacilityQuotaProposals !== 'function') return;
    try {
      const list = await doctorsApi.getFacilityQuotaProposals({ limit: 20 });
      setQuotaProposals(Array.isArray(list) ? list : []);
    } catch {
      setQuotaProposals([]);
    }
  };

  useEffect(() => {
    // Dọn sạch mọi dữ liệu ảo cũ trong LocalStorage của trình duyệt
    if (typeof window !== 'undefined') {
      try {
        localStorage.removeItem('famidoc_facility_doctors');
      } catch {
        // Ignore
      }
    }
    void fetchDoctors();
    void fetchQuotaProposals();
    catalogsApi
      .getCatalogs()
      .then((cat) => {
        if (cat) setCatalogs(cat);
      })
      .catch(() => undefined);
  }, []);

  const handleOpenQuotaModal = (doc: DoctorStaff) => {
    setQuotaTargetDoctor(doc);
    const suggested =
      doc.maxCap < 5 ? Math.min(5, doc.maxCap + 1) : Math.max(1, doc.maxCap - 1);
    setRequestedMaxPanel(String(suggested));
    setQuotaReason('');
  };

  const handleSubmitQuotaProposal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!quotaTargetDoctor || typeof doctorsApi.createQuotaProposal !== 'function') return;
    const parsedMax = Number(requestedMaxPanel);
    if (!Number.isInteger(parsedMax) || parsedMax < 1 || parsedMax > 5) {
      toast.error('Hạn mức đề xuất phải là số nguyên từ 1 đến 5.');
      return;
    }
    setIsSubmittingQuota(true);
    try {
      await doctorsApi.createQuotaProposal(quotaTargetDoctor.id, {
        requestedMaxPanel: parsedMax,
        reason: quotaReason.trim(),
      });
      toast.success(
        `Đã gửi đề xuất điều chỉnh Hạn mức hộ cho ${quotaTargetDoctor.name} lên ${parsedMax} hộ.`
      );
      setQuotaTargetDoctor(null);
      setQuotaReason('');
      await fetchQuotaProposals();
    } catch (err) {
      toast.error(
        extractErrorMessage(err, 'Không thể gửi đề xuất điều chỉnh quota.')
      );
    } finally {
      setIsSubmittingQuota(false);
    }
  };

  const departmentOptions = React.useMemo(() => {
    const seen = new Map<string, string>();
    for (const spec of catalogs.medicalSpecialties) {
      if (spec.nameVi?.trim()) {
        seen.set(spec.nameVi.trim().toLowerCase(), spec.nameVi.trim());
      }
    }
    for (const spec of DEFAULT_SPECIALTY_OPTIONS) {
      const key = spec.trim().toLowerCase();
      if (!seen.has(key)) seen.set(key, spec);
    }
    for (const doc of staffList) {
      const dept = doc.department?.trim();
      if (!dept) continue;
      const key = dept.toLowerCase();
      if (!seen.has(key)) {
        seen.set(key, dept);
      }
    }
    return Array.from(seen.values());
  }, [catalogs.medicalSpecialties, staffList]);

  const filteredStaff = staffList.filter((doc) => {
    const matchesDept =
      filterDepartment === 'all' ||
      doc.department.trim().toLowerCase() === filterDepartment.trim().toLowerCase() ||
      (filterDepartment.toLowerCase() === 'y học gia đình' &&
        doc.department.trim().toLowerCase() === 'khoa y học gia đình');
    const matchesStatus =
      filterStatus === 'all' ||
      doc.status === filterStatus ||
      doc.onboardingStatus === filterStatus;
    const matchesSearch =
      doc.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      doc.cchnNumber.toLowerCase().includes(searchQuery.toLowerCase()) ||
      doc.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
      (doc.email && doc.email.toLowerCase().includes(searchQuery.toLowerCase())) ||
      (doc.phone && doc.phone.includes(searchQuery));
    return matchesDept && matchesStatus && matchesSearch;
  });

  // Thẩm định Cấp 1 hồ sơ chuyên môn của Bác sĩ
  const handleApprove = async (docId: string) => {
    setIsApprovingDoctor(true);
    try {
      await doctorsApi.facilityApproveCredentials(docId, {
        approved: true,
        verificationNotes: 'Cơ sở y tế đã thẩm định và phê duyệt Cấp 1 hồ sơ chuyên môn',
      });
      setStaffList((prev) =>
        prev.map((d) =>
          d.id === docId ? { ...d, onboardingStatus: 'FACILITY_VERIFIED', rejectionReason: null } : d
        )
      );
      toast.success(`Đã duyệt Cấp 1 cho Bác sĩ. Hồ sơ đã chuyển sang Admin để đối soát CSDL Quốc gia.`);
      await fetchDoctors();
    } catch (err) {
      console.warn('Lỗi thẩm định Cấp 1:', err);
      toast.error(extractErrorMessage(err, 'Không thể thẩm định Cấp 1 trên máy chủ.'));
    } finally {
      setIsApprovingDoctor(false);
    }
  };

  const openCreateDoctorModal = () => {
    setCreateError(null);
    setIsModalOpen(true);
  };

  const closeCreateDoctorModal = () => {
    setCreateError(null);
    setIsModalOpen(false);
  };

  // Khởi tạo Bác sĩ mới trực thuộc (thông tin tối giản, mật khẩu sinh ngẫu nhiên gửi email)
  const handleCreateDoctor = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = newDoctorName.trim();
    const cleanEmail = newDoctorEmail.trim();
    const normalizedPhone = normalizeVietnameseMobilePhone(newDoctorPhone);

    if (!cleanName || cleanName.length < 2 || cleanName.length > 100) {
      setCreateError('Họ và tên bác sĩ phải từ 2 đến 100 ký tự.');
      return;
    }
    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setCreateError('Định dạng email đăng nhập không hợp lệ.');
      return;
    }
    if (!newDoctorPhone.trim() || !isValidVietnameseMobilePhone(newDoctorPhone)) {
      setCreateError('Số điện thoại không đúng định dạng di động Việt Nam.');
      return;
    }

    const parsedExp = newDoctorExp.trim() !== '' ? Number(newDoctorExp) : undefined;
    if (
      parsedExp !== undefined &&
      (!Number.isInteger(parsedExp) || parsedExp < 0 || parsedExp > 60)
    ) {
      setCreateError('Số năm kinh nghiệm phải là số nguyên từ 0 đến 60.');
      return;
    }

    setIsSubmitting(true);
    setCreateError(null);

    const resolvedDept =
      newDoctorDept === '__CUSTOM__' ? customDoctorDept.trim() : newDoctorDept.trim();
    if (!resolvedDept || resolvedDept.length < 2 || resolvedDept.length > 100) {
      setIsSubmitting(false);
      setCreateError('Chuyên khoa chuyên môn phải từ 2 đến 100 ký tự.');
      return;
    }

    const matchedSpec = catalogs.medicalSpecialties.find(
      (s) => s.nameVi.trim().toLowerCase() === resolvedDept.toLowerCase(),
    );
    const trimmedTitle = newDoctorTitle.trim();
    const matchedDegree = trimmedTitle
      ? catalogs.doctorDegrees.find(
          (d) =>
            (d.shortName && d.shortName.toLowerCase() === trimmedTitle.toLowerCase()) ||
            d.code.toLowerCase() === trimmedTitle.toLowerCase(),
        )
      : undefined;
    const matchedAcademicTitle = trimmedTitle
      ? catalogs.doctorAcademicTitles.find(
          (a) =>
            (a.shortName && trimmedTitle.toLowerCase().startsWith(a.shortName.toLowerCase())) ||
            a.code.toLowerCase() === trimmedTitle.toLowerCase(),
        )
      : undefined;

    const payload: CreateFacilityDoctorPayload = {
      doctorName: cleanName,
      email: cleanEmail,
      phone: normalizedPhone,
      specialty: resolvedDept,
      ...(matchedSpec ? { specialtyIds: [matchedSpec.id] } : {}),
      ...(matchedDegree ? { degreeId: matchedDegree.id } : {}),
      ...(matchedAcademicTitle ? { academicTitleId: matchedAcademicTitle.id } : {}),
      ...(parsedExp !== undefined ? { experienceYears: parsedExp } : {}),
      ...(trimmedTitle ? { academicTitle: trimmedTitle } : {}),
    };

    try {
      const res = (await doctorsApi.createFacilityDoctor(payload)) as
        | { data?: CreatedDoctorRecord }
        | CreatedDoctorRecord;
      const createdRecord: CreatedDoctorRecord =
        res && typeof res === 'object' && 'data' in res && res.data ? res.data : (res as CreatedDoctorRecord);
      const createdId = createdRecord?.id || 'doc-new';
      const mailSent = createdRecord?.mailSent !== false;
      const mailWarning =
        typeof createdRecord?.mailWarning === 'string' && createdRecord.mailWarning.trim()
          ? createdRecord.mailWarning.trim()
          : undefined;

      const newDoc: DoctorStaff = {
        id: createdId,
        name: cleanName,
        title: newDoctorTitle.trim() ? `${newDoctorTitle.trim()} • ${resolvedDept}` : `Bác sĩ ${resolvedDept}`,
        department: resolvedDept,
        cchnNumber: 'Chờ BS nộp hồ sơ',
        issueDate: 'Chưa nộp',
        credentialsCount: 0,
        panelCap: 0,
        maxCap: 30,
        rating: null,
        totalReviews: 0,
        status: 'pending_approval',
        onboardingStatus: 'PENDING_SUBMISSION',
        email: createdRecord?.email || cleanEmail,
        phone: createdRecord?.phone || normalizedPhone,
        experienceYears: parsedExp ?? 0,
        academicTitle: newDoctorTitle.trim() || undefined,
      };

      setStaffList((prev) => [newDoc, ...prev]);
      fetchDoctors().catch(() => { });

      setIsModalOpen(false);
      setCreateError(null);
      setCreatedDoctorInfo({
        name: cleanName,
        email: createdRecord?.email || cleanEmail,
        specialty: resolvedDept,
        mailSent,
        ...(mailWarning ? { mailWarning } : {}),
      });

      setNewDoctorName('');
      setNewDoctorEmail('');
      setNewDoctorPhone('');
      setNewDoctorExp('');
      setNewDoctorDept('Y học gia đình');
      setCustomDoctorDept('');
      setNewDoctorTitle('');
      if (mailSent) {
        toast.success(`Đã khởi tạo tài khoản Bác sĩ và gửi email thông tin đăng nhập!`);
      } else {
        toast.warning(
          mailWarning || 'Tài khoản đã được tạo nhưng gửi email thông tin đăng nhập thất bại.'
        );
      }
    } catch (err: unknown) {
      const errMsg = err instanceof Error ? err.message : String(err);
      console.warn('Lỗi khi gọi API khởi tạo Bác sĩ:', errMsg);
      const errorMsg = extractErrorMessage(
        err,
        'Không thể khởi tạo Bác sĩ trên máy chủ. Vui lòng kiểm tra trạng thái kích hoạt CSYT và Hợp đồng B2B.'
      );
      setCreateError(errorMsg);
      toast.error(errorMsg);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleRefreshList = () => {
    void fetchDoctors();
    toast.info('Đã đồng bộ lại danh sách bác sĩ từ cơ sở dữ liệu.');
  };

  return (
    <div className="min-h-full bg-[#f5f6f8] text-[#0f172a] font-sans antialiased">
      <div className="max-w-7xl mx-auto py-6 sm:py-8 px-4 sm:px-6 lg:px-8 space-y-6">
        {/* Top Header */}
        <div className="flex flex-col justify-between gap-4 border-b border-slate-200 pb-4 lg:flex-row lg:items-center">
          <div className="min-w-0">
            <div className="mb-1 flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-primary">
              <span className="material-symbols-outlined text-[17px]">badge</span>
              <span>Cơ sở y tế • Nhân sự trực thuộc</span>
            </div>
            <h1 className="text-xl font-bold tracking-tight text-slate-900 sm:text-2xl">
              Quản lý Đội ngũ Bác sĩ Trực thuộc
            </h1>
            <p className="mt-1 text-xs text-slate-500 sm:text-sm">
              Khởi tạo tài khoản Bác sĩ trực thuộc, theo dõi tiến trình nộp CCHN và thẩm định Cấp 1 nội bộ.
            </p>
          </div>

          <div className="grid w-full grid-cols-1 gap-2.5 sm:grid-cols-3 lg:w-auto lg:shrink-0">
            <button
              type="button"
              onClick={handleRefreshList}
              className="inline-flex h-10 w-full items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 text-xs font-semibold text-slate-700 shadow-2xs transition-colors hover:bg-slate-50 sm:text-sm cursor-pointer whitespace-nowrap"
              title="Làm mới danh sách bác sĩ"
            >
              <span className="material-symbols-outlined text-[18px] text-slate-500">refresh</span>
              <span>Làm mới</span>
            </button>
            <button
              type="button"
              disabled={hasExplicitNoActiveB2b}
              onClick={() => setIsImportModalOpen(true)}
              className="inline-flex h-10 w-full items-center justify-center gap-1.5 rounded-xl border border-primary/20 bg-accent px-4 text-xs font-semibold text-primary transition-colors hover:bg-primary/15 sm:text-sm cursor-pointer whitespace-nowrap disabled:cursor-not-allowed disabled:border-slate-200 disabled:bg-slate-100 disabled:text-slate-400"
            >
              <span className="material-symbols-outlined text-[18px]">upload_file</span>
              <span>Import Excel</span>
            </button>
            <button
              type="button"
              disabled={hasExplicitNoActiveB2b}
              onClick={openCreateDoctorModal}
              className="inline-flex h-10 w-full items-center justify-center gap-1.5 rounded-xl bg-primary px-4 text-xs font-semibold text-white shadow-md shadow-primary/20 transition-all hover:bg-primary/90 sm:text-sm cursor-pointer whitespace-nowrap disabled:cursor-not-allowed disabled:bg-slate-300 disabled:shadow-none"
            >
              <span className="material-symbols-outlined text-[18px]">person_add</span>
              <span>Thêm Bác Sĩ Mới</span>
            </button>
          </div>
        </div>

        {hasExplicitNoActiveB2b && (
          <div
            role="status"
            className="p-4 rounded-2xl border border-amber-200 bg-amber-50 text-amber-950 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs sm:text-sm"
          >
            <div>
              <strong className="font-bold">Chưa có Hợp đồng Hợp tác B2B đang hiệu lực:</strong>{' '}
              Cơ sở y tế cần có Hợp đồng B2B trạng thái ACTIVE trước khi khởi tạo thêm tài khoản bác sĩ mới.
            </div>
            <Link
              href="/facility/contracts?type=B2B"
              className="inline-flex items-center justify-center px-3.5 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold shrink-0"
            >
              Xem Hợp đồng B2B
            </Link>
          </div>
        )}

        {fetchError && (
          <div
            role="alert"
            className="p-4 rounded-2xl border border-rose-200 bg-rose-50 text-rose-900 flex flex-wrap items-center justify-between gap-3 text-xs sm:text-sm"
          >
            <span>{fetchError}</span>
            <button
              type="button"
              onClick={() => void fetchDoctors()}
              className="px-3.5 py-1.5 rounded-lg bg-rose-600 text-white text-xs font-semibold hover:bg-rose-700 cursor-pointer"
            >
              Thử lại
            </button>
          </div>
        )}

        {/* Filter Toolbar */}
        <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs flex flex-col md:flex-row gap-3 items-stretch md:items-center justify-between">
          <div className="relative flex-1">
            <span className="material-symbols-outlined absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 text-[18px]">
              search
            </span>
            <input
              type="text"
              placeholder="Tìm theo tên bác sĩ, email, số CCHN, chuyên khoa..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-10 pr-4 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs sm:text-sm focus:outline-hidden focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Lọc theo chuyên khoa"
              value={filterDepartment}
              onChange={(e) => setFilterDepartment(e.target.value)}
              className="h-9 px-3 bg-slate-50 border border-input rounded-xl text-xs sm:text-sm font-medium text-slate-700 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring"
            >
              <option value="all">Tất cả chuyên khoa</option>
              {departmentOptions.map((dept) => (
                <option key={dept} value={dept}>
                  {dept}
                </option>
              ))}
            </select>

            <select
              value={filterStatus}
              onChange={(e) => setFilterStatus(e.target.value)}
              className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs sm:text-sm font-medium text-slate-700 focus:outline-hidden focus:ring-2 focus:ring-blue-500/20"
            >
              <option value="all">Tất cả trạng thái</option>
              <option value="ACTIVE">Đã kích hoạt (ACTIVE)</option>
              <option value="PENDING_SUBMISSION">Chờ BS nộp CCHN</option>
              <option value="PENDING_FACILITY_REVIEW">Chờ CSYT thẩm định Cấp 1</option>
              <option value="FACILITY_VERIFIED">Đã duyệt Cấp 1 (Chờ Admin)</option>
            </select>
          </div>
        </div>

        {/* Staff Table (Fit-to-width, consistent typography, no horizontal scroll) */}
        <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden">
          <div className="hidden md:block">
            <table className="w-full table-auto border-collapse text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50/80 text-xs font-semibold text-slate-600">
                <tr>
                  <th className="px-3.5 py-3 text-left">Bác sĩ &amp; Chuyên khoa</th>
                  <th className="px-3.5 py-3 text-left">Liên hệ</th>
                  <th className="px-3.5 py-3 text-left">Chứng chỉ CCHN</th>
                  <th className="px-3.5 py-3 text-left">Hạn mức hộ</th>
                  <th className="px-3.5 py-3 text-left">Trạng thái</th>
                  <th className="px-3.5 py-3 text-left">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredStaff.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-12 text-center text-xs text-slate-500">
                      Không tìm thấy bác sĩ nào phù hợp với điều kiện lọc.
                    </td>
                  </tr>
                ) : (
                  filteredStaff.map((doc) => {
                    const capPercent = doc.maxCap > 0 ? Math.round((doc.panelCap / doc.maxCap) * 100) : 0;
                    return (
                      <tr key={doc.id} className="transition-colors hover:bg-slate-50/70">
                        <td className="px-3.5 py-3 text-left align-middle">
                          <div className="text-xs font-bold text-slate-900">{doc.name}</div>
                          <div className="mt-0.5 text-[11px] text-slate-500">{doc.title}</div>
                        </td>

                        <td className="px-3.5 py-3 text-left align-middle">
                          <div className="max-w-[180px] truncate text-xs font-medium text-slate-800" title={doc.email || ''}>
                            {doc.email || '—'}
                          </div>
                          <div className="mt-0.5 text-[11px] text-slate-500 tabular-nums">
                            {doc.phone || '—'}
                          </div>
                        </td>

                        <td className="px-3.5 py-3 text-left align-middle">
                          <div className="text-xs font-semibold text-slate-800 tabular-nums">
                            {doc.cchnNumber}
                          </div>
                          <div className="mt-0.5 text-[11px] text-slate-500 tabular-nums">
                            Cấp ngày: {doc.issueDate}
                          </div>
                        </td>

                        <td className="px-3.5 py-3 text-left align-middle">
                          <div className="text-xs font-semibold text-slate-800 tabular-nums whitespace-nowrap">
                            {doc.panelCap} / {doc.maxCap} hộ
                          </div>
                          <div className="mt-1.5 h-1.5 w-16 rounded-full bg-slate-100">
                            <div
                              className={`h-1.5 rounded-full ${capPercent > 90
                                ? 'bg-rose-500'
                                : capPercent > 70
                                  ? 'bg-amber-500'
                                  : 'bg-emerald-500'
                                }`}
                              style={{ width: `${capPercent}%` }}
                            ></div>
                          </div>
                        </td>

                        <td className="px-3.5 py-3 text-left align-middle">
                          {doc.onboardingStatus === 'ACTIVE' || doc.status === 'active' ? (
                            <span className="inline-flex items-center rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-700 whitespace-nowrap">
                              ✓ Đang hoạt động
                            </span>
                          ) : doc.onboardingStatus === 'FACILITY_VERIFIED' ? (
                            <span className="inline-flex items-center rounded-full border border-blue-200 bg-blue-50 px-2.5 py-1 text-[11px] font-semibold text-blue-700 whitespace-nowrap">
                              ● Đã duyệt Cấp 1
                            </span>
                          ) : doc.onboardingStatus === 'PENDING_FACILITY_REVIEW' ? (
                            <span className="inline-flex items-center animate-pulse rounded-full border border-amber-200 bg-amber-50 px-2.5 py-1 text-[11px] font-semibold text-amber-700 whitespace-nowrap">
                              ● Chờ duyệt Cấp 1
                            </span>
                          ) : (
                            <span className="inline-flex items-center rounded-full border border-slate-200 bg-slate-100 px-2.5 py-1 text-[11px] font-semibold text-slate-600 whitespace-nowrap">
                              {doc.rejectionReason ? 'Yêu cầu bổ sung' : 'Chờ BS nộp hồ sơ'}
                            </span>
                          )}
                        </td>

                        <td className="px-3.5 py-3 text-left align-middle">
                          <div className="flex flex-wrap items-center justify-start gap-1.5">
                            <Link
                              href={`/facility/doctors/${doc.id}`}
                              className="rounded-lg border border-slate-200 bg-slate-100 px-2.5 py-1.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-200 whitespace-nowrap"
                            >
                              Hồ sơ
                            </Link>
                            {doc.onboardingStatus === 'ACTIVE' && (
                              <button
                                type="button"
                                onClick={() => handleOpenQuotaModal(doc)}
                                className="rounded-lg border border-primary/20 bg-accent px-2.5 py-1.5 text-xs font-semibold text-primary hover:bg-primary/15 cursor-pointer whitespace-nowrap"
                              >
                                Đề xuất hạn mức
                              </button>
                            )}
                            {doc.onboardingStatus === 'PENDING_FACILITY_REVIEW' && (
                              <button
                                type="button"
                                onClick={() => setConfirmApproveDoctor(doc)}
                                className="rounded-lg bg-primary px-2.5 py-1.5 text-xs font-semibold text-white shadow-xs hover:bg-primary/90 cursor-pointer whitespace-nowrap"
                              >
                                Duyệt Cấp 1
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
          <div className="divide-y divide-slate-100 md:hidden">
            {filteredStaff.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-500">Không tìm thấy bác sĩ phù hợp.</div>
            ) : (
              filteredStaff.map((doc) => (
                <div key={doc.id} className="space-y-2.5 p-4 text-xs">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="font-bold text-slate-900">{doc.name}</div>
                      <div className="text-[11px] text-slate-500">{doc.title}</div>
                    </div>
                    {doc.onboardingStatus === 'ACTIVE' || doc.status === 'active' ? (
                      <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                        Đang hoạt động
                      </span>
                    ) : doc.onboardingStatus === 'FACILITY_VERIFIED' ? (
                      <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-blue-50 text-blue-700 border border-blue-200">
                        Đã duyệt Cấp 1
                      </span>
                    ) : doc.onboardingStatus === 'PENDING_FACILITY_REVIEW' ? (
                      <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-amber-50 text-amber-700 border border-amber-200">
                        Chờ CSYT duyệt Cấp 1
                      </span>
                    ) : (
                      <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-slate-100 text-slate-700 border border-slate-200">
                        {doc.rejectionReason ? 'Yêu cầu bổ sung' : 'Chờ BS nộp hồ sơ'}
                      </span>
                    )}
                  </div>
                  {doc.rejectionReason && (
                    <div className="rounded-lg bg-rose-50 border border-rose-200 p-2 text-[11px] text-rose-800">
                      <strong>Lý do từ chối:</strong> {doc.rejectionReason}
                    </div>
                  )}
                  <div className="rounded-xl bg-slate-50 p-2.5 text-slate-600 tabular-nums">
                    Panel: {doc.panelCap}/{doc.maxCap} hộ • CCHN: {doc.cchnNumber}
                  </div>
                  <div className="flex items-center justify-end gap-2">
                    <Link
                      href={`/facility/doctors/${doc.id}`}
                      className="rounded-lg bg-primary/10 px-3 py-1.5 text-xs font-semibold text-primary"
                    >
                      Quản lý hồ sơ
                    </Link>
                    {doc.onboardingStatus === 'PENDING_FACILITY_REVIEW' && (
                      <button
                        type="button"
                        onClick={() => setConfirmApproveDoctor(doc)}
                        className="rounded-lg bg-primary hover:bg-primary/90 px-3 py-1.5 text-xs font-bold text-white cursor-pointer"
                      >
                        Duyệt Cấp 1
                      </button>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Bảng theo dõi đề xuất điều chỉnh Quota đã gửi */}
        {quotaProposals.length > 0 && (
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xs p-5 space-y-3">
            <h2 className="text-sm font-bold text-slate-900">
              Lịch sử Đề xuất Điều chỉnh Hạn mức ({quotaProposals.length})
            </h2>
            <div className="space-y-2">
              {quotaProposals.map((prop) => (
                <div
                  key={prop.id}
                  className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 rounded-xl border border-slate-100 bg-slate-50/60 p-3 text-xs"
                >
                  <div>
                    <span className="font-bold text-slate-900">
                      {prop.doctor?.doctorName ?? 'Bác sĩ'}
                    </span>{' '}
                    <span className="text-slate-600 tabular-nums">
                      ({prop.currentMaxPanel} → {prop.requestedMaxPanel} hộ)
                    </span>
                    <p className="text-[11px] text-slate-500 mt-0.5">{prop.reason}</p>
                    {prop.reviewNote && (
                      <p className="text-[11px] text-slate-600 mt-0.5">
                        <strong>Admin:</strong> {prop.reviewNote}
                      </p>
                    )}
                  </div>
                  <span
                    className={`px-2.5 py-1 rounded-full text-[11px] font-semibold shrink-0 self-start sm:self-center ${prop.status === 'APPROVED'
                      ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                      : prop.status === 'REJECTED'
                        ? 'bg-rose-50 text-rose-700 border border-rose-200'
                        : 'bg-amber-50 text-amber-800 border border-amber-200'
                      }`}
                  >
                    {prop.status === 'APPROVED'
                      ? 'Đã duyệt'
                      : prop.status === 'REJECTED'
                        ? 'Từ chối'
                        : 'Chờ Admin duyệt'}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Điều phối sự cố bất khả kháng & Thay thế Bác sĩ (Điều 5.2.a) */}
        <FacilityDoctorIncidentsPanel />

        {/* Modal: Đề xuất điều chỉnh Quota */}
        {quotaTargetDoctor && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs">
            <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-xl border border-slate-200 space-y-4">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <div>
                  <h3 className="font-bold text-slate-900 text-base">
                    Đề xuất điều chỉnh hạn mức hộ gia đình
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    {quotaTargetDoctor.name} • Đang giữ {quotaTargetDoctor.panelCap}/{quotaTargetDoctor.maxCap} hộ
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setQuotaTargetDoctor(null)}
                  className="text-slate-400 hover:text-slate-600 font-bold p-1 cursor-pointer"
                >
                  ✕
                </button>
              </div>

              <form onSubmit={handleSubmitQuotaProposal} className="space-y-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Hạn mức tối đa đề xuất mới (từ 1 đến 5 hộ gia đình)
                  </label>
                  <input
                    type="number"
                    min={Math.max(1, quotaTargetDoctor.panelCap)}
                    max={5}
                    required
                    value={requestedMaxPanel}
                    onChange={(e) => setRequestedMaxPanel(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm tabular-nums focus:outline-hidden focus:ring-2 focus:ring-blue-500/20"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Lý do đề xuất điều chỉnh
                  </label>
                  <textarea
                    required
                    minLength={5}
                    rows={3}
                    placeholder="VD: Bổ sung điều dưỡng hỗ trợ theo dõi tại nhà..."
                    value={quotaReason}
                    onChange={(e) => setQuotaReason(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-200 rounded-xl text-xs focus:outline-hidden focus:ring-2 focus:ring-blue-500/20"
                  />
                </div>
                <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => setQuotaTargetDoctor(null)}
                    className="px-4 py-2 border border-slate-200 rounded-xl text-xs font-semibold text-slate-600 hover:bg-slate-50"
                  >
                    Hủy
                  </button>
                  <button
                    type="submit"
                    disabled={isSubmittingQuota}
                    className="px-4 py-2 bg-primary hover:bg-primary/90 text-white rounded-xl text-xs font-semibold cursor-pointer disabled:opacity-60"
                  >
                    {isSubmittingQuota ? 'Đang gửi...' : 'Gửi đề xuất lên Admin'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* Modal: Thêm Bác sĩ Mới (Flow 2.1 - API 14) */}
        {isModalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs animate-in fade-in duration-150">
            <div className="bg-white rounded-3xl max-w-lg w-full p-6 shadow-2xl border border-slate-200 space-y-4">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <div>
                  <h3 className="font-bold text-slate-900 text-base">Khởi tạo Tài khoản Bác sĩ Trực thuộc</h3>
                  <p className="text-xs text-slate-500 mt-0.5">Cấp tài khoản tối giản • Bác sĩ tự hoàn thiện hồ sơ chuyên môn và nộp 3 chứng chỉ bắt buộc</p>
                </div>
                <button
                  type="button"
                  onClick={closeCreateDoctorModal}
                  className="text-slate-400 hover:text-slate-600 font-bold p-1 cursor-pointer"
                >
                  ✕
                </button>
              </div>

              <form onSubmit={handleCreateDoctor} noValidate className="space-y-3.5">
                {createError && (
                  <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-rose-700 text-xs flex items-start gap-2 animate-in fade-in">
                    <span className="material-symbols-outlined text-[18px] text-rose-600 shrink-0">error</span>
                    <div className="space-y-0.5">
                      <p className="font-semibold text-rose-800">Không thể khởi tạo bác sĩ:</p>
                      <p className="leading-relaxed">{createError}</p>
                    </div>
                  </div>
                )}
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Họ và tên Bác sĩ <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="VD: ThS.BS Phan Văn Minh"
                    value={newDoctorName}
                    onChange={(e) => setNewDoctorName(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-200 rounded-xl text-xs sm:text-sm focus:outline-hidden focus:ring-2 focus:ring-blue-500/20"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Email đăng nhập <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="email"
                      required
                      placeholder="minh.phan@ansinhhospital.vn"
                      value={newDoctorEmail}
                      onChange={(e) => setNewDoctorEmail(e.target.value)}
                      className="w-full px-3 py-2 border border-slate-200 rounded-xl text-xs sm:text-sm focus:outline-hidden focus:ring-2 focus:ring-blue-500/20"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Số điện thoại <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="tel"
                      required
                      placeholder="0988123456"
                      value={newDoctorPhone}
                      onChange={(e) => setNewDoctorPhone(e.target.value)}
                      className="w-full px-3 py-2 border border-slate-200 rounded-xl text-xs sm:text-sm focus:outline-hidden focus:ring-2 focus:ring-blue-500/20"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Học vị / Học hàm (tùy chọn)
                    </label>
                    <select
                      value={newDoctorTitle}
                      onChange={(e) => setNewDoctorTitle(e.target.value)}
                      className="w-full px-3 py-2 border border-slate-200 rounded-xl text-xs sm:text-sm focus:outline-hidden focus:ring-2 focus:ring-blue-500/20 bg-white"
                    >
                      <option value="">-- Để bác sĩ tự cập nhật --</option>
                      {DOCTOR_ACADEMIC_TITLE_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Số năm kinh nghiệm (tùy chọn)
                    </label>
                    <input
                      type="number"
                      min={0}
                      max={60}
                      placeholder="Bác sĩ có thể cập nhật sau"
                      value={newDoctorExp}
                      onChange={(e) => setNewDoctorExp(e.target.value)}
                      className="w-full px-3 py-2 border border-slate-200 rounded-xl text-xs sm:text-sm tabular-nums focus:outline-hidden focus:ring-2 focus:ring-blue-500/20"
                    />
                  </div>
                </div>

                <div className="space-y-2">
                  <label htmlFor="create-doctor-dept" className="block text-xs font-semibold text-slate-700 mb-1">
                    Khoa phòng chuyên môn
                  </label>
                  <select
                    id="create-doctor-dept"
                    value={newDoctorDept}
                    onChange={(e) => setNewDoctorDept(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-200 rounded-xl text-xs sm:text-sm focus:outline-hidden focus:ring-2 focus:ring-blue-500/20 bg-white"
                  >
                    {departmentOptions.map((dept) => (
                      <option key={dept} value={dept}>
                        {dept}
                      </option>
                    ))}
                    <option value="__CUSTOM__">Khác (nhập chuyên khoa...)</option>
                  </select>
                  {newDoctorDept === '__CUSTOM__' && (
                    <input
                      type="text"
                      aria-label="Nhập chuyên khoa"
                      placeholder="VD: Nhi khoa, Tim mạch can thiệp..."
                      value={customDoctorDept}
                      onChange={(e) => setCustomDoctorDept(e.target.value)}
                      className="w-full px-3 py-2 border border-slate-200 rounded-xl text-xs sm:text-sm focus:outline-hidden focus:ring-2 focus:ring-blue-500/20"
                    />
                  )}
                </div>

                <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={closeCreateDoctorModal}
                    className="px-4 py-2 border border-slate-200 rounded-xl text-xs font-semibold text-slate-600 hover:bg-slate-50 transition-colors cursor-pointer"
                  >
                    Hủy bỏ
                  </button>
                  <button
                    type="submit"
                    disabled={isSubmitting}
                    className="px-5 py-2 bg-primary hover:bg-primary/90 text-white rounded-xl text-xs font-bold shadow-md shadow-primary/20 transition-colors cursor-pointer disabled:opacity-60"
                  >
                    {isSubmitting ? 'Đang tạo...' : 'Khởi tạo Bác sĩ'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* Modal: Thông Báo Cấp Tài Khoản Bác Sĩ Thành Công */}
        {createdDoctorInfo && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs animate-in fade-in duration-150">
            <div className="bg-white rounded-3xl max-w-md w-full p-6 shadow-2xl border border-slate-200 space-y-4">
              <div
                className={`w-12 h-12 rounded-2xl flex items-center justify-center text-2xl font-bold ${createdDoctorInfo.mailSent
                  ? 'bg-emerald-50 text-emerald-600'
                  : 'bg-amber-50 text-amber-600'
                  }`}
              >
                {createdDoctorInfo.mailSent ? '✓' : '!'}
              </div>

              <div>
                <h3 className="text-base font-bold text-slate-900">Khởi Tạo Bác Sĩ Thành Công!</h3>
                {createdDoctorInfo.mailSent ? (
                  <p className="text-xs text-slate-500 mt-1">
                    Tài khoản đã được tạo cho <strong>{createdDoctorInfo.name}</strong> và thông tin đăng nhập kèm mật khẩu ngẫu nhiên an toàn đã được gửi qua email.
                  </p>
                ) : (
                  <div className="mt-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
                    <p className="font-semibold">
                      {createdDoctorInfo.mailWarning ||
                        'Tài khoản đã được tạo nhưng gửi email thông tin đăng nhập thất bại.'}
                    </p>
                    <p className="mt-1 text-[11px] text-amber-800">
                      Vui lòng kiểm tra cấu hình gửi mail hoặc hướng dẫn bác sĩ sử dụng chức năng Quên mật khẩu để đặt lại mật khẩu.
                    </p>
                  </div>
                )}
              </div>

              <div className="bg-slate-50 p-3.5 rounded-2xl border border-slate-100 space-y-2 text-xs">
                <div className="flex justify-between items-center">
                  <span className="text-slate-500">Email nhận thông báo:</span>
                  <span className="font-semibold text-slate-900 tracking-wide">{createdDoctorInfo.email}</span>
                </div>
                <div className="flex justify-between items-center">
                  <span className="text-slate-500">Mật khẩu khởi tạo:</span>
                  {createdDoctorInfo.mailSent ? (
                    <span className="font-semibold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded">
                      Đã gửi qua email bác sĩ
                    </span>
                  ) : (
                    <span className="font-semibold text-amber-800 bg-amber-50 px-2 py-0.5 rounded">
                      Gửi email thất bại
                    </span>
                  )}
                </div>
                <div className="flex justify-between items-center">
                  <span className="text-slate-500">Chuyên khoa:</span>
                  <span className="font-semibold text-slate-800">{createdDoctorInfo.specialty}</span>
                </div>
                <div className="flex justify-between items-center">
                  <span className="text-slate-500">Trạng thái:</span>
                  <span className="font-bold text-amber-700">PENDING_SUBMISSION (Chờ nộp hồ sơ)</span>
                </div>
              </div>

              <p className="text-[11px] text-slate-500 italic">
                * Bác sĩ cần đăng nhập vào Portal Bác sĩ, cập nhật thông tin cá nhân và tải lên đủ 3 chứng chỉ bắt buộc để CSYT thẩm định Cấp 1.
              </p>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setCreatedDoctorInfo(null)}
                  className="px-5 py-2 bg-primary hover:bg-primary/90 text-white rounded-xl text-xs font-bold shadow-md shadow-primary/20 transition-colors cursor-pointer"
                >
                  Đã hiểu &amp; Đóng
                </button>
              </div>
            </div>
          </div>
        )}

        <ConfirmDialog
          open={Boolean(confirmApproveDoctor)}
          onOpenChange={(open) => {
            if (!open && !isApprovingDoctor) setConfirmApproveDoctor(null);
          }}
          title="Xác nhận duyệt Cấp 1 hồ sơ bác sĩ"
          description={
            confirmApproveDoctor
              ? `Bạn xác nhận đã kiểm tra đủ 3 chứng chỉ bắt buộc và phê duyệt Cấp 1 cho Bác sĩ ${confirmApproveDoctor.name}? Hồ sơ sẽ được chuyển lên Quản trị viên FamiDoc thẩm định Cấp 2.`
              : ''
          }
          confirmLabel="Xác nhận duyệt Cấp 1"
          cancelLabel="Kiểm tra lại"
          isLoading={isApprovingDoctor}
          onConfirm={async () => {
            if (!confirmApproveDoctor) return;
            const targetId = confirmApproveDoctor.id;
            await handleApprove(targetId);
            setConfirmApproveDoctor(null);
          }}
        />

        <FacilityDoctorExcelImportModal
          isOpen={isImportModalOpen}
          onClose={() => setIsImportModalOpen(false)}
          onImported={fetchDoctors}
        />
      </div>
    </div>
  );
}
