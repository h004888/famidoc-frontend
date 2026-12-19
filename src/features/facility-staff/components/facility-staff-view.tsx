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
import { extractErrorMessage, extractInvalidParams } from '@/lib/api';
import { FacilityDoctorIncidentsPanel } from '@/features/facility-coordination/components/facility-doctor-incidents-panel';
import {
  catalogsApi,
  FALLBACK_PUBLIC_CATALOGS,
  type PublicCatalogsResponse,
} from '@/lib/api/catalogs.api';
import {
  buildCreateDoctorPayload,
  cleanDoctorName,
  DOCTOR_FORM_LIMITS,
  firstDoctorFormErrorField,
  mapDoctorApiFieldErrors,
  normalizeDoctorEmail,
  validateDoctorForm,
  type DoctorFormErrors,
  type DoctorFormField,
  type DoctorFormValues,
} from '../utils/doctor-provision-validation';
import { ConfirmDialog } from '@/components/shared';
import { useFacilityVerificationGateState } from '@/components/layout/facility-verification-gate';
import { FacilityDoctorExcelImportModal } from './facility-doctor-excel-import-modal';

const DEFAULT_CREATE_SPECIALTY = 'Y học gia đình';

const createDoctorFieldId = (field: DoctorFormField) => `create-doctor-${field}`;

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
  | 'REJECTED'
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
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);
  const [createFieldErrors, setCreateFieldErrors] = useState<DoctorFormErrors>({});
  const [confirmApproveDoctor, setConfirmApproveDoctor] = useState<DoctorStaff | null>(null);
  const [isApprovingDoctor, setIsApprovingDoctor] = useState(false);

  // Modal Xóa tài khoản bác sĩ (PENDING_SUBMISSION / REJECTED) & Ngừng công tác (ACTIVE, panelCap === 0)
  const [deleteTargetDoctor, setDeleteTargetDoctor] = useState<DoctorStaff | null>(null);
  const [deleteReason, setDeleteReason] = useState('');
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [isDeletingDoctor, setIsDeletingDoctor] = useState(false);

  const [suspendTargetDoctor, setSuspendTargetDoctor] = useState<DoctorStaff | null>(null);
  const [suspendReason, setSuspendReason] = useState('');
  const [suspendError, setSuspendError] = useState<string | null>(null);
  const [isSuspendingDoctor, setIsSuspendingDoctor] = useState(false);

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
            status:
              d.onboardingStatus === 'ACTIVE'
                ? 'active'
                : d.onboardingStatus === 'SUSPENDED'
                  ? 'on_leave'
                  : 'pending_approval',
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

  const openDeleteDoctorModal = (doc: DoctorStaff) => {
    setDeleteTargetDoctor(doc);
    setDeleteReason('');
    setDeleteError(null);
  };

  const closeDeleteDoctorModal = () => {
    if (isDeletingDoctor) return;
    setDeleteTargetDoctor(null);
    setDeleteReason('');
    setDeleteError(null);
  };

  const handleConfirmDeleteDoctor = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!deleteTargetDoctor || isDeletingDoctor) return;
    const trimmed = deleteReason.trim();
    if (trimmed.length < 5 || trimmed.length > 500) {
      setDeleteError('Vui lòng nhập lý do xóa từ 5 đến 500 ký tự.');
      return;
    }

    setIsDeletingDoctor(true);
    setDeleteError(null);
    const target = deleteTargetDoctor;
    try {
      await doctorsApi.deleteFacilityDoctor(target.id, trimmed);
      setStaffList((prev) => prev.filter((d) => d.id !== target.id));
      setDeleteTargetDoctor(null);
      setDeleteReason('');
      toast.success(`Đã xóa vĩnh viễn tài khoản bác sĩ ${target.name}.`);
      void fetchDoctors();
    } catch (err: unknown) {
      const msg = extractErrorMessage(err, 'Không thể xóa tài khoản bác sĩ.');
      setDeleteError(msg);
      if ((err as { status?: number })?.status === 409) {
        void fetchDoctors();
      }
    } finally {
      setIsDeletingDoctor(false);
    }
  };

  const openSuspendDoctorModal = (doc: DoctorStaff) => {
    setSuspendTargetDoctor(doc);
    setSuspendReason('');
    setSuspendError(null);
  };

  const closeSuspendDoctorModal = () => {
    if (isSuspendingDoctor) return;
    setSuspendTargetDoctor(null);
    setSuspendReason('');
    setSuspendError(null);
  };

  const handleConfirmSuspendDoctor = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!suspendTargetDoctor || isSuspendingDoctor) return;
    const trimmed = suspendReason.trim();
    if (trimmed.length < 5 || trimmed.length > 500) {
      setSuspendError('Vui lòng nhập lý do ngừng công tác từ 5 đến 500 ký tự.');
      return;
    }

    setIsSuspendingDoctor(true);
    setSuspendError(null);
    const target = suspendTargetDoctor;
    try {
      await doctorsApi.suspendFacilityDoctor(target.id, trimmed);
      setStaffList((prev) =>
        prev.map((d) =>
          d.id === target.id
            ? { ...d, onboardingStatus: 'SUSPENDED', status: 'on_leave' }
            : d
        )
      );
      setSuspendTargetDoctor(null);
      setSuspendReason('');
      toast.success(`Đã chuyển bác sĩ ${target.name} sang trạng thái Ngừng công tác.`);
      void fetchDoctors();
    } catch (err: unknown) {
      const msg = extractErrorMessage(err, 'Không thể ngừng công tác bác sĩ.');
      setSuspendError(msg);
      if ((err as { status?: number })?.status === 409) {
        void fetchDoctors();
      }
    } finally {
      setIsSuspendingDoctor(false);
    }
  };

  const openCreateDoctorModal = () => {
    setCreateError(null);
    setCreateFieldErrors({});
    setIsModalOpen(true);
  };

  const closeCreateDoctorModal = () => {
    setCreateError(null);
    setCreateFieldErrors({});
    setIsModalOpen(false);
  };

  const buildCreateFormValues = (
    overrides: Partial<DoctorFormValues> = {},
  ): DoctorFormValues => ({
    doctorName: newDoctorName,
    email: newDoctorEmail,
    phone: newDoctorPhone,
    ...overrides,
  });

  const clearCreateFieldError = (field: DoctorFormField) => {
    setCreateFieldErrors((prev) => {
      if (!prev[field]) return prev;
      const next = { ...prev };
      delete next[field];
      return next;
    });
  };

  /** Validate đúng 1 ô khi rời khỏi ô (cùng bộ quy tắc với lúc bấm "Khởi tạo Bác sĩ"). */
  const validateCreateFieldOnBlur = (
    field: DoctorFormField,
    overrides: Partial<DoctorFormValues> = {},
  ) => {
    const message = validateDoctorForm(buildCreateFormValues(overrides))[field];
    setCreateFieldErrors((prev) => {
      if (message) return prev[field] === message ? prev : { ...prev, [field]: message };
      if (!prev[field]) return prev;
      const next = { ...prev };
      delete next[field];
      return next;
    });
  };

  const focusCreateField = (field: DoctorFormField | null) => {
    if (!field || typeof window === 'undefined') return;
    window.requestAnimationFrame(() => {
      const el = document.getElementById(createDoctorFieldId(field));
      if (el && typeof (el as HTMLElement).focus === 'function') (el as HTMLElement).focus();
    });
  };

  // Khởi tạo Bác sĩ mới trực thuộc (thông tin tối giản, mật khẩu sinh ngẫu nhiên gửi email)
  const handleCreateDoctor = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;

    const values = buildCreateFormValues();
    const errors = validateDoctorForm(values);
    // Chuẩn hoá lại giá trị hiển thị (gộp khoảng trắng, email chữ thường)
    setNewDoctorName(cleanDoctorName(values.doctorName));
    setNewDoctorEmail(normalizeDoctorEmail(values.email));
    if (Object.keys(errors).length > 0) {
      setCreateFieldErrors(errors);
      setCreateError(null);
      focusCreateField(firstDoctorFormErrorField(errors));
      return;
    }

    const payload: CreateFacilityDoctorPayload = buildCreateDoctorPayload(values);
    const cleanName = payload.doctorName ?? cleanDoctorName(values.doctorName);
    const resolvedDept = payload.specialty || DEFAULT_CREATE_SPECIALTY;
    const primaryDept = payload.specialty || DEFAULT_CREATE_SPECIALTY;
    const parsedExp = payload.experienceYears;

    setIsSubmitting(true);
    setCreateError(null);
    setCreateFieldErrors({});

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
        title: `Bác sĩ ${primaryDept}`,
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
        email: createdRecord?.email || payload.email,
        phone: createdRecord?.phone || payload.phone,
        experienceYears: parsedExp ?? 0,
      };

      setStaffList((prev) => [newDoc, ...prev]);
      fetchDoctors().catch(() => { });

      setIsModalOpen(false);
      setCreateError(null);
      setCreateFieldErrors({});
      setCreatedDoctorInfo({
        name: cleanName,
        email: createdRecord?.email || payload.email,
        specialty: resolvedDept,
        mailSent,
        ...(mailWarning ? { mailWarning } : {}),
      });

      setNewDoctorName('');
      setNewDoctorEmail('');
      setNewDoctorPhone('');
      if (mailSent) {
        toast.success(`Đã khởi tạo tài khoản Bác sĩ và gửi email thông tin đăng nhập!`);
      } else {
        toast.warning(
          mailWarning || 'Tài khoản đã được tạo nhưng gửi email thông tin đăng nhập thất bại.'
        );
      }
    } catch (err: unknown) {
      const errorMsg = extractErrorMessage(
        err,
        'Không thể khởi tạo Bác sĩ trên máy chủ. Vui lòng kiểm tra trạng thái kích hoạt CSYT và Hợp đồng B2B.'
      );
      const serverFieldErrors = mapDoctorApiFieldErrors(extractInvalidParams(err));
      if (Object.keys(serverFieldErrors).length > 0) {
        // Lỗi gắn với ô cụ thể (VD: email/SĐT đã tồn tại, chuyên khoa ngừng sử dụng)
        setCreateFieldErrors(serverFieldErrors);
        setCreateError(null);
        focusCreateField(firstDoctorFormErrorField(serverFieldErrors));
      } else {
        setCreateError(errorMsg);
      }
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
              aria-label="Lọc theo trạng thái"
              value={filterStatus}
              onChange={(e) => setFilterStatus(e.target.value)}
              className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs sm:text-sm font-medium text-slate-700 focus:outline-hidden focus:ring-2 focus:ring-blue-500/20"
            >
              <option value="all">Tất cả trạng thái</option>
              <option value="ACTIVE">Đã kích hoạt (ACTIVE)</option>
              <option value="PENDING_SUBMISSION">Chờ BS nộp CCHN</option>
              <option value="PENDING_FACILITY_REVIEW">Chờ CSYT thẩm định Cấp 1</option>
              <option value="FACILITY_VERIFIED">Đã duyệt Cấp 1 (Chờ Admin)</option>
              <option value="REJECTED">Đã từ chối (REJECTED)</option>
              <option value="SUSPENDED">Ngừng công tác (SUSPENDED)</option>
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
                          ) : doc.onboardingStatus === 'SUSPENDED' ? (
                            <span className="inline-flex items-center rounded-full border border-rose-200 bg-rose-50 px-2.5 py-1 text-[11px] font-semibold text-rose-700 whitespace-nowrap">
                              Ngừng công tác
                            </span>
                          ) : doc.onboardingStatus === 'REJECTED' ? (
                            <span className="inline-flex items-center rounded-full border border-rose-200 bg-rose-50 px-2.5 py-1 text-[11px] font-semibold text-rose-700 whitespace-nowrap">
                              Đã từ chối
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
                              <>
                                <button
                                  type="button"
                                  onClick={() => handleOpenQuotaModal(doc)}
                                  className="rounded-lg border border-primary/20 bg-accent px-2.5 py-1.5 text-xs font-semibold text-primary hover:bg-primary/15 cursor-pointer whitespace-nowrap"
                                >
                                  Đề xuất hạn mức
                                </button>
                                <button
                                  type="button"
                                  disabled={doc.panelCap > 0}
                                  title={
                                    doc.panelCap > 0
                                      ? 'Bác sĩ đang phụ trách hợp đồng. Vui lòng thay thế bác sĩ phụ trách trước khi ngừng công tác.'
                                      : 'Ngừng công tác bác sĩ'
                                  }
                                  onClick={() => openSuspendDoctorModal(doc)}
                                  className="rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1.5 text-xs font-semibold text-amber-800 transition-colors hover:bg-amber-100 cursor-pointer whitespace-nowrap disabled:cursor-not-allowed disabled:border-slate-200 disabled:bg-slate-100 disabled:text-slate-400"
                                >
                                  Ngừng công tác
                                </button>
                              </>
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
                            {(doc.onboardingStatus === 'PENDING_SUBMISSION' ||
                              doc.onboardingStatus === 'REJECTED') && (
                              <button
                                type="button"
                                onClick={() => openDeleteDoctorModal(doc)}
                                className="rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-xs font-semibold text-rose-700 transition-colors hover:bg-rose-100 cursor-pointer whitespace-nowrap"
                              >
                                Xóa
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
                    ) : doc.onboardingStatus === 'SUSPENDED' ? (
                      <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-rose-50 text-rose-700 border border-rose-200">
                        Ngừng công tác
                      </span>
                    ) : doc.onboardingStatus === 'REJECTED' ? (
                      <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-rose-50 text-rose-700 border border-rose-200">
                        Đã từ chối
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
                  <div className="flex flex-wrap items-center justify-end gap-2">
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
                    {doc.onboardingStatus === 'ACTIVE' && (
                      <button
                        type="button"
                        disabled={doc.panelCap > 0}
                        title={
                          doc.panelCap > 0
                            ? 'Bác sĩ đang phụ trách hợp đồng. Vui lòng thay thế bác sĩ phụ trách trước khi ngừng công tác.'
                            : 'Ngừng công tác bác sĩ'
                        }
                        onClick={() => openSuspendDoctorModal(doc)}
                        className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-1.5 text-xs font-semibold text-amber-800 hover:bg-amber-100 cursor-pointer disabled:cursor-not-allowed disabled:border-slate-200 disabled:bg-slate-100 disabled:text-slate-400"
                      >
                        Ngừng công tác
                      </button>
                    )}
                    {(doc.onboardingStatus === 'PENDING_SUBMISSION' ||
                      doc.onboardingStatus === 'REJECTED') && (
                      <button
                        type="button"
                        onClick={() => openDeleteDoctorModal(doc)}
                        className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-100 cursor-pointer"
                      >
                        Xóa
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
                  <label htmlFor={createDoctorFieldId('doctorName')} className="block text-xs font-semibold text-slate-700 mb-1">
                    Họ và tên Bác sĩ <span className="text-rose-500">*</span>
                  </label>
                  <input
                    id={createDoctorFieldId('doctorName')}
                    type="text"
                    required
                    autoComplete="off"
                    maxLength={DOCTOR_FORM_LIMITS.nameMax}
                    placeholder="VD: Phan Văn Minh"
                    value={newDoctorName}
                    aria-invalid={Boolean(createFieldErrors.doctorName)}
                    aria-describedby={createFieldErrors.doctorName ? 'create-doctor-doctorName-error' : undefined}
                    onChange={(e) => {
                      setNewDoctorName(e.target.value.replace(/\s{2,}/g, ' '));
                      clearCreateFieldError('doctorName');
                    }}
                    onBlur={() => {
                      const cleaned = cleanDoctorName(newDoctorName);
                      setNewDoctorName(cleaned);
                      validateCreateFieldOnBlur('doctorName', { doctorName: cleaned });
                    }}
                    className={`w-full px-3 py-2 border rounded-xl text-xs sm:text-sm focus:outline-hidden focus:ring-2 ${createFieldErrors.doctorName ? 'border-rose-400 focus:ring-rose-500/20' : 'border-slate-200 focus:ring-blue-500/20'}`}
                  />
                  <p className="mt-1 text-[11px] text-slate-400">Chỉ ghi họ tên, không kèm học hàm / học vị.</p>
                  {createFieldErrors.doctorName && (
                      <p id="create-doctor-doctorName-error" role="alert" className="mt-1 text-[11px] leading-snug text-rose-600">
                        {createFieldErrors.doctorName}
                      </p>
                    )}
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label htmlFor={createDoctorFieldId('email')} className="block text-xs font-semibold text-slate-700 mb-1">
                      Email đăng nhập <span className="text-rose-500">*</span>
                    </label>
                    <input
                      id={createDoctorFieldId('email')}
                      type="email"
                      required
                      autoComplete="off"
                      inputMode="email"
                      maxLength={DOCTOR_FORM_LIMITS.emailMax}
                      placeholder="minh.phan@ansinhhospital.vn"
                      value={newDoctorEmail}
                      aria-invalid={Boolean(createFieldErrors.email)}
                      aria-describedby={createFieldErrors.email ? 'create-doctor-email-error' : undefined}
                      onChange={(e) => {
                        setNewDoctorEmail(e.target.value.replace(/\s/g, ''));
                        clearCreateFieldError('email');
                      }}
                      onBlur={() => {
                        const normalized = normalizeDoctorEmail(newDoctorEmail);
                        setNewDoctorEmail(normalized);
                        validateCreateFieldOnBlur('email', { email: normalized });
                      }}
                      className={`w-full px-3 py-2 border rounded-xl text-xs sm:text-sm focus:outline-hidden focus:ring-2 ${createFieldErrors.email ? 'border-rose-400 focus:ring-rose-500/20' : 'border-slate-200 focus:ring-blue-500/20'}`}
                    />
                    {createFieldErrors.email && (
                      <p id="create-doctor-email-error" role="alert" className="mt-1 text-[11px] leading-snug text-rose-600">
                        {createFieldErrors.email}
                      </p>
                    )}
                  </div>
                  <div>
                    <label htmlFor={createDoctorFieldId('phone')} className="block text-xs font-semibold text-slate-700 mb-1">
                      Số điện thoại <span className="text-rose-500">*</span>
                    </label>
                    <input
                      id={createDoctorFieldId('phone')}
                      type="tel"
                      required
                      autoComplete="off"
                      inputMode="tel"
                      maxLength={DOCTOR_FORM_LIMITS.phoneMax}
                      placeholder="0988123456"
                      value={newDoctorPhone}
                      aria-invalid={Boolean(createFieldErrors.phone)}
                      aria-describedby={createFieldErrors.phone ? 'create-doctor-phone-error' : undefined}
                      onChange={(e) => {
                        setNewDoctorPhone(e.target.value.replace(/[^\d+\s.()-]/g, ''));
                        clearCreateFieldError('phone');
                      }}
                      onBlur={() => validateCreateFieldOnBlur('phone')}
                      className={`w-full px-3 py-2 border rounded-xl text-xs sm:text-sm focus:outline-hidden focus:ring-2 ${createFieldErrors.phone ? 'border-rose-400 focus:ring-rose-500/20' : 'border-slate-200 focus:ring-blue-500/20'}`}
                    />
                    {createFieldErrors.phone && (
                      <p id="create-doctor-phone-error" role="alert" className="mt-1 text-[11px] leading-snug text-rose-600">
                        {createFieldErrors.phone}
                      </p>
                    )}
                  </div>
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
                  <span className="font-bold text-amber-700">Chờ nộp hồ sơ</span>
                </div>
              </div>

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

        {/* Modal: Xóa tài khoản bác sĩ (PENDING_SUBMISSION / REJECTED) */}
        {deleteTargetDoctor && (
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="delete-doctor-modal-title"
            className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs"
          >
            <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-xl border border-rose-200 space-y-4">
              <div className="flex items-start justify-between gap-3 border-b border-rose-100 pb-3">
                <div>
                  <h3 id="delete-doctor-modal-title" className="font-bold text-rose-900 text-base">
                    Xóa vĩnh viễn tài khoản bác sĩ
                  </h3>
                  <p className="text-xs text-slate-600 mt-0.5">
                    Hành động này không thể hoàn tác. Email và số điện thoại sẽ được giải phóng để cấp lại.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={closeDeleteDoctorModal}
                  disabled={isDeletingDoctor}
                  aria-label="Đóng hộp thoại xóa bác sĩ"
                  className="text-slate-400 hover:text-slate-600 font-bold p-1 cursor-pointer disabled:opacity-50"
                >
                  ✕
                </button>
              </div>

              <div className="rounded-xl border border-rose-200 bg-rose-50/70 p-3 text-xs text-rose-950 space-y-1">
                <div>
                  <span className="text-rose-700">Bác sĩ:</span>{' '}
                  <strong className="font-bold">{deleteTargetDoctor.name}</strong>
                </div>
                <div>
                  <span className="text-rose-700">Email:</span>{' '}
                  <span className="font-medium">{deleteTargetDoctor.email || '—'}</span>
                </div>
                <div>
                  <span className="text-rose-700">Số điện thoại:</span>{' '}
                  <span className="font-medium tabular-nums">{deleteTargetDoctor.phone || '—'}</span>
                </div>
              </div>

              <form onSubmit={handleConfirmDeleteDoctor} noValidate className="space-y-3">
                {deleteError && (
                  <div
                    role="alert"
                    className="rounded-xl border border-rose-300 bg-rose-50 p-3 text-xs text-rose-800"
                  >
                    {deleteError}
                  </div>
                )}

                <div>
                  <label
                    htmlFor="delete-doctor-reason"
                    className="block text-xs font-semibold text-slate-700 mb-1"
                  >
                    Lý do xóa tài khoản <span className="text-rose-500">*</span>
                  </label>
                  <textarea
                    id="delete-doctor-reason"
                    rows={3}
                    maxLength={500}
                    placeholder="VD: Nhập nhầm email khi tạo tài khoản bác sĩ..."
                    value={deleteReason}
                    onChange={(e) => {
                      setDeleteReason(e.target.value);
                      if (deleteError) setDeleteError(null);
                    }}
                    className="w-full px-3 py-2 border border-slate-200 rounded-xl text-xs focus:outline-hidden focus:ring-2 focus:ring-rose-500/20 focus:border-rose-400"
                  />
                  <p className="mt-1 text-[11px] text-slate-400">Tối thiểu 5 ký tự, tối đa 500 ký tự.</p>
                </div>

                <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={closeDeleteDoctorModal}
                    disabled={isDeletingDoctor}
                    className="px-4 py-2 border border-slate-200 rounded-xl text-xs font-semibold text-slate-600 hover:bg-slate-50 cursor-pointer disabled:opacity-50"
                  >
                    Hủy
                  </button>
                  <button
                    type="submit"
                    disabled={isDeletingDoctor}
                    className="px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white rounded-xl text-xs font-semibold cursor-pointer disabled:opacity-60"
                  >
                    {isDeletingDoctor ? 'Đang xóa...' : 'Xác nhận xóa vĩnh viễn'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* Modal: Ngừng công tác bác sĩ (ACTIVE, panelCap === 0) */}
        {suspendTargetDoctor && (
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="suspend-doctor-modal-title"
            className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs"
          >
            <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-xl border border-amber-200 space-y-4">
              <div className="flex items-start justify-between gap-3 border-b border-amber-100 pb-3">
                <div>
                  <h3 id="suspend-doctor-modal-title" className="font-bold text-amber-950 text-base">
                    Ngừng công tác bác sĩ
                  </h3>
                  <p className="text-xs text-slate-600 mt-0.5">
                    Bác sĩ <strong>{suspendTargetDoctor.name}</strong> sẽ bị khóa đăng nhập và ngừng nhận hợp đồng mới.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={closeSuspendDoctorModal}
                  disabled={isSuspendingDoctor}
                  aria-label="Đóng hộp thoại ngừng công tác"
                  className="text-slate-400 hover:text-slate-600 font-bold p-1 cursor-pointer disabled:opacity-50"
                >
                  ✕
                </button>
              </div>

              <div className="rounded-xl border border-amber-200 bg-amber-50/80 p-3 text-xs text-amber-950 space-y-1">
                <p className="font-semibold">Lưu ý khi ngừng công tác:</p>
                <p>
                  Toàn bộ lịch sử khám, hợp đồng cũ và nhật ký kiểm toán vẫn được giữ nguyên. Phiên đăng nhập hiện tại của bác sĩ sẽ bị thu hồi ngay lập tức.
                </p>
              </div>

              <form onSubmit={handleConfirmSuspendDoctor} noValidate className="space-y-3">
                {suspendError && (
                  <div
                    role="alert"
                    className="rounded-xl border border-rose-300 bg-rose-50 p-3 text-xs text-rose-800"
                  >
                    {suspendError}
                  </div>
                )}

                <div>
                  <label
                    htmlFor="suspend-doctor-reason"
                    className="block text-xs font-semibold text-slate-700 mb-1"
                  >
                    Lý do ngừng công tác <span className="text-rose-500">*</span>
                  </label>
                  <textarea
                    id="suspend-doctor-reason"
                    rows={3}
                    maxLength={500}
                    placeholder="VD: Bác sĩ nghỉ việc theo quyết định số..."
                    value={suspendReason}
                    onChange={(e) => {
                      setSuspendReason(e.target.value);
                      if (suspendError) setSuspendError(null);
                    }}
                    className="w-full px-3 py-2 border border-slate-200 rounded-xl text-xs focus:outline-hidden focus:ring-2 focus:ring-amber-500/20 focus:border-amber-400"
                  />
                  <p className="mt-1 text-[11px] text-slate-400">Tối thiểu 5 ký tự, tối đa 500 ký tự.</p>
                </div>

                <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={closeSuspendDoctorModal}
                    disabled={isSuspendingDoctor}
                    className="px-4 py-2 border border-slate-200 rounded-xl text-xs font-semibold text-slate-600 hover:bg-slate-50 cursor-pointer disabled:opacity-50"
                  >
                    Hủy
                  </button>
                  <button
                    type="submit"
                    disabled={isSuspendingDoctor}
                    className="px-4 py-2 bg-amber-600 hover:bg-amber-700 text-white rounded-xl text-xs font-semibold cursor-pointer disabled:opacity-60"
                  >
                    {isSuspendingDoctor ? 'Đang xử lý...' : 'Xác nhận ngừng công tác'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        <FacilityDoctorExcelImportModal
          isOpen={isImportModalOpen}
          onClose={() => setIsImportModalOpen(false)}
          onImported={fetchDoctors}
        />
      </div>
    </div>
  );
}
