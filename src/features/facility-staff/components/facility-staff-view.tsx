'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { toast } from 'sonner';
import {
  AlertCircle,
  AlertTriangle,
  BadgeCheck,
  CheckCircle2,
  RefreshCw,
  Search,
  Upload,
  UserPlus,
  X,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from '@/components/ui/dialog';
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
import { doctorContinuityApi, extractErrorMessage, extractInvalidParams } from '@/lib/api';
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
  acceptingNewContracts?: boolean;
  unavailableReason?: string | null;
}

const formatDateDdMmYyyy = (raw?: string): string => {
  if (!raw) return 'Chưa có';
  const ymd = /^(\d{4})-(\d{2})-(\d{2})/.exec(raw.trim());
  if (ymd) return `${ymd[3]}/${ymd[2]}/${ymd[1]}`;
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) return raw;
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  return `${dd}/${mm}/${d.getFullYear()}`;
};

const OPEN_INCIDENT_STATUSES = new Set([
  'AWAITING_FAMILY_CHOICE',
  'OPEN',
  'PENDING_DOCTOR_ACCEPT',
  'PENDING_FAMILY_CONSENT',
  'ESCALATED_NO_REPLACEMENT',
]);

export function FacilityStaffView({ hidePageTitle = false }: { hidePageTitle?: boolean } = {}) {
  const { facilityProfile } = useFacilityVerificationGateState();
  const hasExplicitNoActiveB2b =
    facilityProfile !== null && facilityProfile.hasActiveStaffingContract === false;

  const [staffList, setStaffList] = useState<DoctorStaff[]>([]);
  const [openIncidentDoctorIds, setOpenIncidentDoctorIds] = useState<Set<string>>(
    () => new Set(),
  );
  const [reopeningDoctorId, setReopeningDoctorId] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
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
    setIsLoading(true);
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
            ? formatDateDdMmYyyy(cred.issueDate)
            : d.cchnIssueDate
              ? formatDateDdMmYyyy(d.cchnIssueDate)
              : 'Chưa có';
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
            acceptingNewContracts: d.acceptingNewContracts,
            unavailableReason: d.unavailableReason ?? null,
          };
        });
        setStaffList(mapped);
        if (typeof doctorContinuityApi?.listIncidents === 'function') {
          doctorContinuityApi
            .listIncidents({ limit: 50 })
            .then((res) => {
              const ids = new Set<string>(
                (res.items ?? [])
                  .filter((inc) => OPEN_INCIDENT_STATUSES.has(inc.status))
                  .map((inc) => inc.originalDoctorId),
              );
              setOpenIncidentDoctorIds(ids);
            })
            .catch(() => setOpenIncidentDoctorIds(new Set()));
        }
      } else {
        setStaffList([]);
      }
    } catch (err) {
      const msg = extractErrorMessage(err, 'Không thể tải danh sách bác sĩ trực thuộc từ máy chủ.');
      setFetchError(msg);
      setStaffList([]);
    } finally {
      setIsLoading(false);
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
        extractErrorMessage(err, 'Không thể gửi đề xuất điều chỉnh hạn mức.')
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
      (filterStatus === 'PAUSED_CONTRACTS'
        ? (doc.onboardingStatus === 'ACTIVE' || doc.status === 'active') &&
          doc.acceptingNewContracts === false
        : doc.status === filterStatus || doc.onboardingStatus === filterStatus);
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

  const handleReopenAvailability = async (doctorId: string) => {
    setReopeningDoctorId(doctorId);
    try {
      await doctorContinuityApi.updateDoctorAvailability(doctorId, {
        acceptingNewContracts: true,
        reason: 'Cơ sở y tế mở lại quyền nhận hợp đồng mới',
      });
      toast.success('Đã mở lại quyền nhận hợp đồng mới cho bác sĩ.');
      await fetchDoctors();
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Không thể mở lại quyền nhận hợp đồng mới.'));
    } finally {
      setReopeningDoctorId(null);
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
        maxCap: 5,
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

  const handleRefreshList = async () => {
    await fetchDoctors();
    toast.info('Đã đồng bộ lại danh sách bác sĩ từ cơ sở dữ liệu.');
  };

  return (
    <div className="min-h-full bg-canvas text-foreground font-sans antialiased">
      <div className="max-w-7xl mx-auto py-6 sm:py-8 px-4 sm:px-6 lg:px-8 space-y-6">
        {/* Top Header */}
        <div className="flex flex-col justify-between gap-4 border-b border-border pb-4 lg:flex-row lg:items-center">
          {!hidePageTitle ? (
            <div className="min-w-0">
              <div className="mb-1 flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-primary">
                <BadgeCheck className="size-4 shrink-0" />
                <span>Cơ sở y tế • Nhân sự trực thuộc</span>
              </div>
              <h1 className="text-xl font-bold tracking-tight text-foreground sm:text-2xl">
                Quản lý Đội ngũ Bác sĩ Trực thuộc
              </h1>
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">
              Quản lý tài khoản, chứng chỉ hành nghề và hạn mức hộ gia đình cho bác sĩ trực thuộc.
            </p>
          )}

          <div className="grid w-full grid-cols-1 gap-2.5 sm:grid-cols-3 lg:w-auto lg:shrink-0">
            <Button
              type="button"
              variant="outline"
              onClick={() => void handleRefreshList()}
              className="h-10 w-full gap-1.5 text-xs font-semibold sm:text-sm whitespace-nowrap"
              title="Làm mới danh sách bác sĩ"
            >
              <RefreshCw className="size-4 text-muted-foreground" />
              <span>Làm mới</span>
            </Button>
            <Button
              type="button"
              variant="outline"
              disabled={hasExplicitNoActiveB2b}
              onClick={() => setIsImportModalOpen(true)}
              className="h-10 w-full gap-1.5 border-primary/20 bg-primary-soft text-xs font-semibold text-primary hover:bg-primary/15 sm:text-sm whitespace-nowrap"
            >
              <Upload className="size-4" />
              <span>Import Excel</span>
            </Button>
            <Button
              type="button"
              disabled={hasExplicitNoActiveB2b}
              onClick={openCreateDoctorModal}
              className="h-10 w-full gap-1.5 text-xs font-semibold sm:text-sm whitespace-nowrap"
            >
              <UserPlus className="size-4" />
              <span>Thêm Bác Sĩ Mới</span>
            </Button>
          </div>
        </div>

        {hasExplicitNoActiveB2b && (
          <div
            role="status"
            className="p-4 rounded-xl border border-warning/30 bg-warning-subtle text-warning-text flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-sm"
          >
            <div>
              <strong className="font-bold">Chưa có Hợp đồng Hợp tác B2B đang hiệu lực:</strong>{' '}
              Cơ sở y tế cần có Hợp đồng B2B trạng thái hoạt động trước khi khởi tạo thêm tài khoản bác sĩ mới.
            </div>
            <Link
              href="/facility/contracts?type=B2B"
              className="inline-flex items-center justify-center px-3.5 py-2 rounded-md bg-warning-text text-background hover:opacity-90 text-xs font-semibold shrink-0"
            >
              Xem Hợp đồng B2B
            </Link>
          </div>
        )}

        {fetchError && (
          <div
            role="alert"
            className="p-4 rounded-xl border border-destructive/20 bg-destructive-subtle text-destructive flex flex-wrap items-center justify-between gap-3 text-sm"
          >
            <span>{fetchError}</span>
            <Button
              type="button"
              variant="destructive"
              size="sm"
              onClick={() => void fetchDoctors()}
            >
              Thử lại
            </Button>
          </div>
        )}

        {/* Filter Toolbar */}
        <div className="bg-background p-4 rounded-xl border border-border shadow-xs flex flex-col md:flex-row gap-3 items-stretch md:items-center justify-between">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-muted-foreground size-4" />
            <input
              type="text"
              aria-label="Tìm kiếm bác sĩ"
              placeholder="Tìm tên bác sĩ, email, số CCHN..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="h-10 w-full pl-10 pr-4 bg-surface-subtle border border-border rounded-md text-sm text-foreground focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:border-ring"
            />
          </div>

          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 md:flex md:items-center">
            <select
              aria-label="Lọc theo chuyên khoa"
              value={filterDepartment}
              onChange={(e) => setFilterDepartment(e.target.value)}
              className="h-10 w-full md:w-auto px-3 bg-surface-subtle border border-border rounded-md text-sm font-medium text-foreground focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:border-ring"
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
              className="h-10 w-full md:w-auto px-3 bg-surface-subtle border border-border rounded-md text-sm font-medium text-foreground focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:border-ring"
            >
              <option value="all">Tất cả trạng thái</option>
              <option value="ACTIVE">Đang hoạt động</option>
              <option value="PAUSED_CONTRACTS">Tạm ngưng nhận HĐ</option>
              <option value="PENDING_SUBMISSION">Chờ bác sĩ nộp hồ sơ</option>
              <option value="PENDING_FACILITY_REVIEW">Chờ thẩm định Cấp 1</option>
              <option value="FACILITY_VERIFIED">Đã duyệt Cấp 1 (Chờ Admin)</option>
              <option value="SUSPENDED">Ngừng công tác</option>
            </select>
          </div>
        </div>

        {/* Staff Table */}
        <div className="bg-background rounded-xl border border-border shadow-xs overflow-hidden">
          {isLoading ? (
            <div className="p-4 space-y-3" role="status" aria-busy="true" aria-label="Đang tải danh sách bác sĩ">
              <div className="h-10 w-full rounded-md bg-muted animate-pulse" />
              <div className="h-14 w-full rounded-md bg-muted animate-pulse" />
              <div className="h-14 w-full rounded-md bg-muted animate-pulse" />
              <div className="h-14 w-full rounded-md bg-muted animate-pulse" />
            </div>
          ) : (
          <>
          <div className="hidden md:block">
            <table className="w-full table-auto border-collapse text-left text-xs">
              <thead className="border-b border-border bg-surface-subtle text-xs font-semibold text-muted-foreground">
                <tr>
                  <th className="px-3.5 py-3 text-left">Bác sĩ &amp; Chuyên khoa</th>
                  <th className="px-3.5 py-3 text-left">Liên hệ</th>
                  <th className="px-3.5 py-3 text-left">Chứng chỉ CCHN</th>
                  <th className="px-3.5 py-3 text-left">Hạn mức hộ</th>
                  <th className="px-3.5 py-3 text-left">Trạng thái</th>
                  <th className="px-3.5 py-3 text-left">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {filteredStaff.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-12 text-center">
                      {staffList.length === 0 ? (
                        <div className="mx-auto max-w-md space-y-3">
                          <div className="mx-auto flex size-11 items-center justify-center rounded-full bg-primary-soft text-primary">
                            <UserPlus className="size-5" />
                          </div>
                          <div className="space-y-1">
                            <p className="text-sm font-semibold text-foreground">Chưa có bác sĩ trực thuộc nào</p>
                            <p className="text-xs text-muted-foreground">
                              Khởi tạo tài khoản bác sĩ mới hoặc import hàng loạt từ file Excel để bắt đầu.
                            </p>
                          </div>
                          {!hasExplicitNoActiveB2b && (
                            <div className="flex flex-wrap items-center justify-center gap-2">
                              <Button type="button" size="sm" onClick={openCreateDoctorModal}>
                                Thêm Bác Sĩ Mới
                              </Button>
                              <Button type="button" size="sm" variant="outline" onClick={() => setIsImportModalOpen(true)}>
                                Import Excel
                              </Button>
                            </div>
                          )}
                        </div>
                      ) : (
                        <div className="space-y-2">
                          <p className="text-sm font-medium text-muted-foreground">
                            Không tìm thấy bác sĩ nào phù hợp với điều kiện lọc.
                          </p>
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={() => {
                              setSearchQuery('');
                              setFilterDepartment('all');
                              setFilterStatus('all');
                            }}
                          >
                            Xóa bộ lọc
                          </Button>
                        </div>
                      )}
                    </td>
                  </tr>
                ) : (
                  filteredStaff.map((doc) => {
                    const capPercent = doc.maxCap > 0 ? Math.round((doc.panelCap / doc.maxCap) * 100) : 0;
                    return (
                      <tr key={doc.id} className="transition-colors hover:bg-surface-subtle">
                        <td className="px-3.5 py-3 text-left align-middle">
                          <div className="text-xs font-bold text-foreground">{doc.name}</div>
                          <div className="mt-0.5 text-xs text-muted-foreground">{doc.title}</div>
                        </td>

                        <td className="px-3.5 py-3 text-left align-middle">
                          <div className="max-w-[180px] truncate text-xs font-medium text-foreground" title={doc.email || ''}>
                            {doc.email || '—'}
                          </div>
                          <div className="mt-0.5 text-xs text-muted-foreground tabular-nums">
                            {doc.phone || '—'}
                          </div>
                        </td>

                        <td className="px-3.5 py-3 text-left align-middle">
                          <div className="text-xs font-semibold text-foreground tabular-nums whitespace-nowrap">
                            {doc.cchnNumber}
                          </div>
                          <div className="mt-0.5 text-xs text-muted-foreground tabular-nums whitespace-nowrap">
                            Cấp ngày: {doc.issueDate}
                          </div>
                        </td>

                        <td className="px-3.5 py-3 text-left align-middle">
                          <div className="text-xs font-semibold text-foreground tabular-nums whitespace-nowrap">
                            {doc.panelCap} / {doc.maxCap} hộ
                          </div>
                          <div className="mt-1.5 h-1.5 w-16 rounded-full bg-muted">
                            <div
                              className={`h-1.5 rounded-full ${capPercent > 90
                                ? 'bg-destructive'
                                : capPercent > 70
                                  ? 'bg-warning-text'
                                  : 'bg-success'
                                }`}
                              style={{ width: `${capPercent}%` }}
                            />
                          </div>
                        </td>

                        <td className="px-3.5 py-3 text-left align-middle">
                          {doc.onboardingStatus === 'ACTIVE' || doc.status === 'active' ? (
                            <div className="space-y-1">
                              {doc.acceptingNewContracts === false ? (
                                <>
                                  <span className="inline-flex items-center rounded-full border border-warning/30 bg-warning-subtle px-2.5 py-1 text-xs font-semibold text-warning-text whitespace-nowrap">
                                    Tạm ngưng nhận HĐ
                                  </span>
                                  {doc.unavailableReason && (
                                    <div className="text-[11px] text-muted-foreground line-clamp-2">
                                      Lý do: {doc.unavailableReason}
                                    </div>
                                  )}
                                </>
                              ) : (
                                <span className="inline-flex items-center rounded-full border border-success/20 bg-success-subtle px-2.5 py-1 text-xs font-semibold text-success whitespace-nowrap">
                                  ✓ Đang hoạt động
                                </span>
                              )}
                            </div>
                          ) : doc.onboardingStatus === 'FACILITY_VERIFIED' ? (
                            <span className="inline-flex items-center rounded-full border border-primary/20 bg-primary-soft px-2.5 py-1 text-xs font-semibold text-primary whitespace-nowrap">
                              ● Đã duyệt Cấp 1
                            </span>
                          ) : doc.onboardingStatus === 'PENDING_FACILITY_REVIEW' ? (
                            <span className="inline-flex items-center rounded-full border border-warning/30 bg-warning-subtle px-2.5 py-1 text-xs font-semibold text-warning-text whitespace-nowrap">
                              ● Chờ duyệt Cấp 1
                            </span>
                          ) : doc.onboardingStatus === 'SUSPENDED' ? (
                            <span className="inline-flex items-center rounded-full border border-destructive/20 bg-destructive-subtle px-2.5 py-1 text-xs font-semibold text-destructive whitespace-nowrap">
                              Ngừng công tác
                            </span>
                          ) : (
                            <span className="inline-flex items-center rounded-full border border-border bg-muted px-2.5 py-1 text-xs font-semibold text-muted-foreground whitespace-nowrap">
                              {doc.rejectionReason ? 'Yêu cầu bổ sung' : 'Chờ BS nộp hồ sơ'}
                            </span>
                          )}
                        </td>

                        <td className="px-3.5 py-3 text-left align-middle">
                          <div className="flex flex-wrap items-center justify-start gap-1.5">
                            <Link
                              href={`/facility/doctors/${doc.id}`}
                              className="rounded-md border border-border bg-muted px-2.5 py-1.5 text-xs font-semibold text-foreground transition-colors hover:bg-muted/80 whitespace-nowrap"
                            >
                              Hồ sơ
                            </Link>
                            {doc.onboardingStatus === 'ACTIVE' && (
                              <>
                                {doc.acceptingNewContracts === false && (
                                  <button
                                    type="button"
                                    disabled={
                                      reopeningDoctorId === doc.id ||
                                      openIncidentDoctorIds.has(doc.id)
                                    }
                                    title={
                                      openIncidentDoctorIds.has(doc.id)
                                        ? 'Bác sĩ đang có sự cố hợp đồng chưa xử lý xong'
                                        : 'Mở lại quyền nhận hợp đồng mới'
                                    }
                                    onClick={() => handleReopenAvailability(doc.id)}
                                    data-testid={`btn-reopen-availability-${doc.id}`}
                                    className="rounded-md border border-success/30 bg-success-subtle px-2.5 py-1.5 text-xs font-semibold text-success hover:opacity-90 cursor-pointer whitespace-nowrap disabled:cursor-not-allowed disabled:opacity-50"
                                  >
                                    Mở nhận HĐ
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={() => handleOpenQuotaModal(doc)}
                                  className="rounded-md border border-primary/20 bg-primary-soft px-2.5 py-1.5 text-xs font-semibold text-primary hover:bg-primary/15 cursor-pointer whitespace-nowrap"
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
                                  className="rounded-md border border-warning/30 bg-warning-subtle px-2.5 py-1.5 text-xs font-semibold text-warning-text transition-colors hover:opacity-90 cursor-pointer whitespace-nowrap disabled:cursor-not-allowed disabled:border-border disabled:bg-muted disabled:text-muted-foreground"
                                >
                                  Ngừng công tác
                                </button>
                              </>
                            )}
                            {doc.onboardingStatus === 'PENDING_FACILITY_REVIEW' && (
                              <button
                                type="button"
                                onClick={() => setConfirmApproveDoctor(doc)}
                                className="rounded-md bg-primary px-2.5 py-1.5 text-xs font-semibold text-primary-foreground shadow-xs hover:bg-primary/90 cursor-pointer whitespace-nowrap"
                              >
                                Duyệt Cấp 1
                              </button>
                            )}
                            {(doc.onboardingStatus === 'PENDING_SUBMISSION' ||
                              doc.onboardingStatus === 'REJECTED') && (
                              <button
                                type="button"
                                onClick={() => openDeleteDoctorModal(doc)}
                                className="rounded-md border border-destructive/20 bg-destructive-subtle px-2.5 py-1.5 text-xs font-semibold text-destructive transition-colors hover:opacity-90 cursor-pointer whitespace-nowrap"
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
          <div className="divide-y divide-border md:hidden">
            {filteredStaff.length === 0 ? (
              <div className="p-8 text-center space-y-2">
                <p className="text-xs text-muted-foreground">
                  {staffList.length === 0
                    ? 'Chưa có bác sĩ trực thuộc nào.'
                    : 'Không tìm thấy bác sĩ phù hợp.'}
                </p>
                {staffList.length > 0 && (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      setSearchQuery('');
                      setFilterDepartment('all');
                      setFilterStatus('all');
                    }}
                  >
                    Xóa bộ lọc
                  </Button>
                )}
              </div>
            ) : (
              filteredStaff.map((doc) => (
                <div key={doc.id} className="space-y-2.5 p-4 text-xs">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="font-bold text-foreground">{doc.name}</div>
                      <div className="text-xs text-muted-foreground">{doc.title}</div>
                    </div>
                    {doc.onboardingStatus === 'ACTIVE' || doc.status === 'active' ? (
                      doc.acceptingNewContracts === false ? (
                        <span className="shrink-0 whitespace-nowrap px-2.5 py-0.5 rounded-full text-xs font-semibold bg-warning-subtle text-warning-text border border-warning/30">
                          Tạm ngưng nhận HĐ
                        </span>
                      ) : (
                        <span className="shrink-0 whitespace-nowrap px-2.5 py-0.5 rounded-full text-xs font-semibold bg-success-subtle text-success border border-success/20">
                          Đang hoạt động
                        </span>
                      )
                    ) : doc.onboardingStatus === 'FACILITY_VERIFIED' ? (
                      <span className="shrink-0 whitespace-nowrap px-2.5 py-0.5 rounded-full text-xs font-semibold bg-primary-soft text-primary border border-primary/20">
                        Đã duyệt Cấp 1
                      </span>
                    ) : doc.onboardingStatus === 'PENDING_FACILITY_REVIEW' ? (
                      <span className="shrink-0 whitespace-nowrap px-2.5 py-0.5 rounded-full text-xs font-semibold bg-warning-subtle text-warning-text border border-warning/30">
                        Chờ duyệt Cấp 1
                      </span>
                    ) : doc.onboardingStatus === 'SUSPENDED' ? (
                      <span className="shrink-0 whitespace-nowrap px-2.5 py-0.5 rounded-full text-xs font-semibold bg-destructive-subtle text-destructive border border-destructive/20">
                        Ngừng công tác
                      </span>
                    ) : (
                      <span className="shrink-0 whitespace-nowrap px-2.5 py-0.5 rounded-full text-xs font-semibold bg-muted text-muted-foreground border border-border">
                        {doc.rejectionReason ? 'Yêu cầu bổ sung' : 'Chờ BS nộp hồ sơ'}
                      </span>
                    )}
                  </div>
                  {doc.rejectionReason && (
                    <div className="rounded-md bg-destructive-subtle border border-destructive/20 p-2 text-xs text-destructive">
                      <strong>Lý do từ chối:</strong> {doc.rejectionReason}
                    </div>
                  )}
                  <div className="rounded-lg bg-surface-subtle p-2.5 text-muted-foreground tabular-nums space-y-1">
                    <div>Hạn mức: {doc.panelCap}/{doc.maxCap} hộ • CCHN: {doc.cchnNumber}</div>
                    <div>Cấp ngày: {doc.issueDate} • {doc.phone || '—'}</div>
                    {doc.email && <div className="truncate">{doc.email}</div>}
                  </div>
                  <div className="flex flex-wrap items-center justify-end gap-2">
                    <Link
                      href={`/facility/doctors/${doc.id}`}
                      className="inline-flex min-h-11 items-center rounded-md bg-primary-soft px-3 py-1.5 text-xs font-semibold text-primary"
                    >
                      Hồ sơ
                    </Link>
                    {doc.onboardingStatus === 'PENDING_FACILITY_REVIEW' && (
                      <button
                        type="button"
                        onClick={() => setConfirmApproveDoctor(doc)}
                        className="min-h-11 rounded-md bg-primary hover:bg-primary/90 px-3 py-1.5 text-xs font-bold text-primary-foreground cursor-pointer"
                      >
                        Duyệt Cấp 1
                      </button>
                    )}
                    {doc.onboardingStatus === 'ACTIVE' && (
                      <>
                        {doc.acceptingNewContracts === false && (
                          <button
                            type="button"
                            disabled={
                              reopeningDoctorId === doc.id ||
                              openIncidentDoctorIds.has(doc.id)
                            }
                            title={
                              openIncidentDoctorIds.has(doc.id)
                                ? 'Bác sĩ đang có sự cố hợp đồng chưa xử lý xong'
                                : 'Mở lại quyền nhận hợp đồng mới'
                            }
                            onClick={() => handleReopenAvailability(doc.id)}
                            data-testid={`btn-reopen-availability-mobile-${doc.id}`}
                            className="min-h-11 rounded-md border border-success/30 bg-success-subtle px-3 py-1.5 text-xs font-semibold text-success hover:opacity-90 cursor-pointer disabled:cursor-not-allowed disabled:opacity-50"
                          >
                            Mở nhận HĐ
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => handleOpenQuotaModal(doc)}
                          className="min-h-11 rounded-md border border-primary/20 bg-primary-soft px-3 py-1.5 text-xs font-semibold text-primary hover:bg-primary/15 cursor-pointer"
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
                          className="min-h-11 rounded-md border border-warning/30 bg-warning-subtle px-3 py-1.5 text-xs font-semibold text-warning-text hover:opacity-90 cursor-pointer disabled:cursor-not-allowed disabled:border-border disabled:bg-muted disabled:text-muted-foreground"
                        >
                          Ngừng công tác
                        </button>
                      </>
                    )}
                    {(doc.onboardingStatus === 'PENDING_SUBMISSION' ||
                      doc.onboardingStatus === 'REJECTED') && (
                      <button
                        type="button"
                        onClick={() => openDeleteDoctorModal(doc)}
                        className="min-h-11 rounded-md border border-destructive/20 bg-destructive-subtle px-3 py-1.5 text-xs font-semibold text-destructive hover:opacity-90 cursor-pointer"
                      >
                        Xóa
                      </button>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
          </>
          )}
        </div>

        {/* Bảng theo dõi đề xuất điều chỉnh Quota đã gửi */}
        {quotaProposals.length > 0 && (
          <div className="bg-background rounded-xl border border-border shadow-xs p-5 space-y-3">
            <h2 className="text-sm font-bold text-foreground">
              Lịch sử Đề xuất Điều chỉnh Hạn mức ({quotaProposals.length})
            </h2>
            <div className="space-y-2">
              {quotaProposals.map((prop) => (
                <div
                  key={prop.id}
                  className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 rounded-lg border border-border bg-surface-subtle p-3 text-xs"
                >
                  <div>
                    <span className="font-bold text-foreground">
                      {prop.doctor?.doctorName ?? 'Bác sĩ'}
                    </span>{' '}
                    <span className="text-muted-foreground tabular-nums">
                      ({prop.currentMaxPanel} → {prop.requestedMaxPanel} hộ)
                    </span>
                    <p className="text-xs text-muted-foreground mt-0.5">{prop.reason}</p>
                    {prop.reviewNote && (
                      <p className="text-xs text-foreground mt-0.5">
                        <strong>Admin:</strong> {prop.reviewNote}
                      </p>
                    )}
                  </div>
                  <span
                    className={`px-2.5 py-1 rounded-full text-xs font-semibold shrink-0 self-start sm:self-center ${prop.status === 'APPROVED'
                      ? 'bg-success-subtle text-success border border-success/20'
                      : prop.status === 'REJECTED'
                        ? 'bg-destructive-subtle text-destructive border border-destructive/20'
                        : 'bg-warning-subtle text-warning-text border border-warning/20'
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
        <Dialog
          open={Boolean(quotaTargetDoctor)}
          onOpenChange={(open) => {
            if (!open && !isSubmittingQuota) setQuotaTargetDoctor(null);
          }}
        >
          <DialogContent
            showCloseButton={false}
            className="max-w-md w-full p-6 rounded-xl border border-border bg-background space-y-4"
          >
            <div className="flex items-start justify-between gap-3 border-b border-border pb-3">
              <div>
                <DialogTitle className="font-bold text-foreground text-base">
                  Đề xuất điều chỉnh hạn mức hộ gia đình
                </DialogTitle>
                <DialogDescription className="text-xs text-muted-foreground mt-0.5 tabular-nums">
                  {quotaTargetDoctor?.name} • Đang giữ {quotaTargetDoctor?.panelCap}/
                  {quotaTargetDoctor?.maxCap} hộ
                </DialogDescription>
              </div>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                onClick={() => setQuotaTargetDoctor(null)}
                disabled={isSubmittingQuota}
                aria-label="Đóng hộp thoại đề xuất hạn mức"
                className="size-9 text-muted-foreground hover:text-foreground shrink-0"
              >
                <X className="size-4" />
              </Button>
            </div>

            {quotaTargetDoctor && (
              <form onSubmit={handleSubmitQuotaProposal} className="space-y-3">
                <div>
                  <label
                    htmlFor="quota-requested-max-panel"
                    className="block text-xs font-semibold text-foreground mb-1"
                  >
                    Hạn mức tối đa đề xuất mới (từ 1 đến 5 hộ gia đình)
                  </label>
                  <input
                    id="quota-requested-max-panel"
                    type="number"
                    min={Math.max(1, quotaTargetDoctor.panelCap)}
                    max={5}
                    required
                    value={requestedMaxPanel}
                    onChange={(e) => setRequestedMaxPanel(e.target.value)}
                    className="w-full px-3 py-2 border border-border bg-background text-foreground rounded-md text-sm tabular-nums focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/20"
                  />
                </div>
                <div>
                  <label
                    htmlFor="quota-proposal-reason"
                    className="block text-xs font-semibold text-foreground mb-1"
                  >
                    Lý do đề xuất điều chỉnh
                  </label>
                  <textarea
                    id="quota-proposal-reason"
                    required
                    minLength={5}
                    rows={3}
                    placeholder="VD: Bổ sung điều dưỡng hỗ trợ theo dõi tại nhà..."
                    value={quotaReason}
                    onChange={(e) => setQuotaReason(e.target.value)}
                    className="w-full px-3 py-2 border border-border bg-background text-foreground rounded-md text-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/20"
                  />
                </div>
                <div className="flex items-center justify-end gap-2 pt-2 border-t border-border">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setQuotaTargetDoctor(null)}
                    disabled={isSubmittingQuota}
                  >
                    Hủy
                  </Button>
                  <Button type="submit" size="sm" disabled={isSubmittingQuota}>
                    {isSubmittingQuota ? 'Đang gửi...' : 'Gửi đề xuất lên Admin'}
                  </Button>
                </div>
              </form>
            )}
          </DialogContent>
        </Dialog>

        {/* Modal: Thêm Bác sĩ Mới (Flow 2.1 - API 14) */}
        <Dialog
          open={isModalOpen}
          onOpenChange={(open) => {
            if (!open && !isSubmitting) closeCreateDoctorModal();
          }}
        >
          <DialogContent
            showCloseButton={false}
            className="max-w-xl w-full p-6 rounded-xl border border-border bg-background space-y-4"
          >
            <div className="flex items-start justify-between gap-3 border-b border-border pb-3">
              <div>
                <DialogTitle className="font-bold text-foreground text-base">
                  Khởi tạo Tài khoản Bác sĩ Trực thuộc
                </DialogTitle>
                <DialogDescription className="text-xs text-muted-foreground mt-0.5">
                  Chuyên khoa mặc định: Y học gia đình (bác sĩ cập nhật thêm chứng chỉ khi kích hoạt tài khoản).
                </DialogDescription>
              </div>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                onClick={closeCreateDoctorModal}
                disabled={isSubmitting}
                aria-label="Đóng hộp thoại thêm bác sĩ"
                className="size-9 text-muted-foreground hover:text-foreground shrink-0"
              >
                <X className="size-4" />
              </Button>
            </div>

            <form onSubmit={handleCreateDoctor} noValidate className="space-y-3.5">
              {createError && (
                <div
                  role="alert"
                  className="p-3 bg-destructive-subtle border border-destructive/20 rounded-lg text-destructive text-xs flex items-start gap-2"
                >
                  <AlertCircle className="size-4 text-destructive shrink-0 mt-0.5" />
                  <div className="space-y-0.5">
                    <p className="font-semibold">Không thể khởi tạo bác sĩ:</p>
                    <p className="leading-relaxed">{createError}</p>
                  </div>
                </div>
              )}
              <div>
                <label
                  htmlFor={createDoctorFieldId('doctorName')}
                  className="block text-xs font-semibold text-foreground mb-1"
                >
                  Họ và tên Bác sĩ <span className="text-destructive">*</span>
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
                  aria-describedby={
                    createFieldErrors.doctorName ? 'create-doctor-doctorName-error' : undefined
                  }
                  onChange={(e) => {
                    setNewDoctorName(e.target.value.replace(/\s{2,}/g, ' '));
                    clearCreateFieldError('doctorName');
                  }}
                  onBlur={() => {
                    const cleaned = cleanDoctorName(newDoctorName);
                    setNewDoctorName(cleaned);
                    validateCreateFieldOnBlur('doctorName', { doctorName: cleaned });
                  }}
                  className={`w-full px-3 py-2 border rounded-md bg-background text-foreground text-xs sm:text-sm focus-visible:outline-none focus-visible:ring-2 ${
                    createFieldErrors.doctorName
                      ? 'border-destructive focus-visible:ring-destructive/20'
                      : 'border-border focus-visible:ring-ring/20'
                  }`}
                />
                <p className="mt-1 text-xs text-muted-foreground">
                  Chỉ ghi họ tên, không kèm học hàm / học vị.
                </p>
                {createFieldErrors.doctorName && (
                  <p
                    id="create-doctor-doctorName-error"
                    role="alert"
                    className="mt-1 text-xs leading-snug text-destructive"
                  >
                    {createFieldErrors.doctorName}
                  </p>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor={createDoctorFieldId('email')}
                    className="block text-xs font-semibold text-foreground mb-1"
                  >
                    Email đăng nhập <span className="text-destructive">*</span>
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
                    aria-describedby={
                      createFieldErrors.email ? 'create-doctor-email-error' : undefined
                    }
                    onChange={(e) => {
                      setNewDoctorEmail(e.target.value.replace(/\s/g, ''));
                      clearCreateFieldError('email');
                    }}
                    onBlur={() => {
                      const normalized = normalizeDoctorEmail(newDoctorEmail);
                      setNewDoctorEmail(normalized);
                      validateCreateFieldOnBlur('email', { email: normalized });
                    }}
                    className={`w-full px-3 py-2 border rounded-md bg-background text-foreground text-xs sm:text-sm focus-visible:outline-none focus-visible:ring-2 ${
                      createFieldErrors.email
                        ? 'border-destructive focus-visible:ring-destructive/20'
                        : 'border-border focus-visible:ring-ring/20'
                    }`}
                  />
                  {createFieldErrors.email && (
                    <p
                      id="create-doctor-email-error"
                      role="alert"
                      className="mt-1 text-xs leading-snug text-destructive"
                    >
                      {createFieldErrors.email}
                    </p>
                  )}
                </div>
                <div>
                  <label
                    htmlFor={createDoctorFieldId('phone')}
                    className="block text-xs font-semibold text-foreground mb-1"
                  >
                    Số điện thoại <span className="text-destructive">*</span>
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
                    aria-describedby={
                      createFieldErrors.phone ? 'create-doctor-phone-error' : undefined
                    }
                    onChange={(e) => {
                      setNewDoctorPhone(e.target.value.replace(/[^\d+\s.()-]/g, ''));
                      clearCreateFieldError('phone');
                    }}
                    onBlur={() => validateCreateFieldOnBlur('phone')}
                    className={`w-full px-3 py-2 border rounded-md bg-background text-foreground text-xs sm:text-sm tabular-nums focus-visible:outline-none focus-visible:ring-2 ${
                      createFieldErrors.phone
                        ? 'border-destructive focus-visible:ring-destructive/20'
                        : 'border-border focus-visible:ring-ring/20'
                    }`}
                  />
                  {createFieldErrors.phone && (
                    <p
                      id="create-doctor-phone-error"
                      role="alert"
                      className="mt-1 text-xs leading-snug text-destructive"
                    >
                      {createFieldErrors.phone}
                    </p>
                  )}
                </div>
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-border">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={closeCreateDoctorModal}
                  disabled={isSubmitting}
                >
                  Hủy bỏ
                </Button>
                <Button type="submit" size="sm" disabled={isSubmitting}>
                  {isSubmitting ? 'Đang tạo...' : 'Khởi tạo Bác sĩ'}
                </Button>
              </div>
            </form>
          </DialogContent>
        </Dialog>

        {/* Modal: Thông Báo Cấp Tài Khoản Bác Sĩ Thành Công */}
        <Dialog
          open={Boolean(createdDoctorInfo)}
          onOpenChange={(open) => {
            if (!open) setCreatedDoctorInfo(null);
          }}
        >
          <DialogContent
            showCloseButton={false}
            className="max-w-md w-full p-6 rounded-xl border border-border bg-background space-y-4"
          >
            {createdDoctorInfo && (
              <>
                <div
                  className={`size-11 rounded-xl flex items-center justify-center ${
                    createdDoctorInfo.mailSent
                      ? 'bg-success-subtle text-success'
                      : 'bg-warning-subtle text-warning-text'
                  }`}
                >
                  {createdDoctorInfo.mailSent ? (
                    <CheckCircle2 className="size-6" />
                  ) : (
                    <AlertTriangle className="size-6" />
                  )}
                </div>

                <div>
                  <DialogTitle className="text-base font-bold text-foreground">
                    Khởi Tạo Bác Sĩ Thành Công!
                  </DialogTitle>
                  {createdDoctorInfo.mailSent ? (
                    <DialogDescription className="text-xs text-muted-foreground mt-1">
                      Tài khoản đã được tạo cho <strong>{createdDoctorInfo.name}</strong> và thông tin đăng nhập kèm mật khẩu ngẫu nhiên an toàn đã được gửi qua email.
                    </DialogDescription>
                  ) : (
                    <div className="mt-2 rounded-lg border border-warning/20 bg-warning-subtle p-3 text-xs text-warning-text">
                      <DialogDescription className="sr-only">
                        Tài khoản bác sĩ đã được tạo nhưng gửi email thông tin đăng nhập thất bại.
                      </DialogDescription>
                      <p className="font-semibold">
                        {createdDoctorInfo.mailWarning ||
                          'Tài khoản đã được tạo nhưng gửi email thông tin đăng nhập thất bại.'}
                      </p>
                      <p className="mt-1 text-xs">
                        Vui lòng kiểm tra cấu hình gửi mail hoặc hướng dẫn bác sĩ sử dụng chức năng Quên mật khẩu để đặt lại mật khẩu.
                      </p>
                    </div>
                  )}
                </div>

                <div className="bg-surface-subtle p-3.5 rounded-xl border border-border space-y-2 text-xs">
                  <div className="flex justify-between items-center gap-2">
                    <span className="text-muted-foreground">Email nhận thông báo:</span>
                    <span className="font-semibold text-foreground break-all">
                      {createdDoctorInfo.email}
                    </span>
                  </div>
                  <div className="flex justify-between items-center gap-2">
                    <span className="text-muted-foreground">Mật khẩu khởi tạo:</span>
                    {createdDoctorInfo.mailSent ? (
                      <span className="font-semibold text-success bg-success-subtle px-2 py-0.5 rounded">
                        Đã gửi qua email bác sĩ
                      </span>
                    ) : (
                      <span className="font-semibold text-warning-text bg-warning-subtle px-2 py-0.5 rounded">
                        Gửi email thất bại
                      </span>
                    )}
                  </div>
                  <div className="flex justify-between items-center gap-2">
                    <span className="text-muted-foreground">Chuyên khoa:</span>
                    <span className="font-semibold text-foreground">{createdDoctorInfo.specialty}</span>
                  </div>
                  <div className="flex justify-between items-center gap-2">
                    <span className="text-muted-foreground">Trạng thái:</span>
                    <span className="font-bold text-warning-text">Chờ nộp hồ sơ</span>
                  </div>
                </div>

                <div className="flex items-center justify-end gap-2 pt-2">
                  <Button type="button" size="sm" onClick={() => setCreatedDoctorInfo(null)}>
                    Đã hiểu &amp; Đóng
                  </Button>
                </div>
              </>
            )}
          </DialogContent>
        </Dialog>

        <ConfirmDialog
          open={Boolean(confirmApproveDoctor)}
          onOpenChange={(open) => {
            if (!open && !isApprovingDoctor) setConfirmApproveDoctor(null);
          }}
          title="Xác nhận duyệt Cấp 1 hồ sơ bác sĩ"
          description={
            confirmApproveDoctor
              ? `Bạn xác nhận đã kiểm tra đủ ${confirmApproveDoctor.credentialsCount ?? 0}/3 chứng chỉ bắt buộc và phê duyệt Cấp 1 cho Bác sĩ ${confirmApproveDoctor.name}? Hồ sơ sẽ được chuyển lên Admin FamiDoc thẩm định Cấp 2.`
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
        <Dialog
          open={Boolean(deleteTargetDoctor)}
          onOpenChange={(open) => {
            if (!open && !isDeletingDoctor) closeDeleteDoctorModal();
          }}
        >
          <DialogContent
            showCloseButton={false}
            className="max-w-md w-full p-6 rounded-xl border border-destructive/30 bg-background space-y-4"
          >
            <div className="flex items-start justify-between gap-3 border-b border-border pb-3">
              <div>
                <DialogTitle className="font-bold text-destructive text-base">
                  Xóa vĩnh viễn tài khoản bác sĩ
                </DialogTitle>
                <DialogDescription className="text-xs text-muted-foreground mt-0.5">
                  Hành động này không thể hoàn tác. Email và số điện thoại sẽ được giải phóng để cấp lại.
                </DialogDescription>
              </div>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                onClick={closeDeleteDoctorModal}
                disabled={isDeletingDoctor}
                aria-label="Đóng hộp thoại xóa bác sĩ"
                className="size-9 text-muted-foreground hover:text-foreground shrink-0"
              >
                <X className="size-4" />
              </Button>
            </div>

            {deleteTargetDoctor && (
              <>
                <div className="rounded-lg border border-destructive/20 bg-destructive-subtle p-3 text-xs text-foreground space-y-1">
                  <div>
                    <span className="text-destructive font-medium">Bác sĩ:</span>{' '}
                    <strong className="font-bold">{deleteTargetDoctor.name}</strong>
                  </div>
                  <div>
                    <span className="text-destructive font-medium">Email:</span>{' '}
                    <span className="font-medium">{deleteTargetDoctor.email || '—'}</span>
                  </div>
                  <div>
                    <span className="text-destructive font-medium">Số điện thoại:</span>{' '}
                    <span className="font-medium tabular-nums">
                      {deleteTargetDoctor.phone || '—'}
                    </span>
                  </div>
                </div>

                <form onSubmit={handleConfirmDeleteDoctor} noValidate className="space-y-3">
                  {deleteError && (
                    <div
                      role="alert"
                      className="rounded-lg border border-destructive/20 bg-destructive-subtle p-3 text-xs text-destructive"
                    >
                      {deleteError}
                    </div>
                  )}

                  <div>
                    <label
                      htmlFor="delete-doctor-reason"
                      className="block text-xs font-semibold text-foreground mb-1"
                    >
                      Lý do xóa tài khoản <span className="text-destructive">*</span>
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
                      className="w-full px-3 py-2 border border-border bg-background text-foreground rounded-md text-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-destructive/20 focus-visible:border-destructive"
                    />
                    <p className="mt-1 text-xs text-muted-foreground">
                      Tối thiểu 5 ký tự, tối đa 500 ký tự.
                    </p>
                  </div>

                  <div className="flex items-center justify-end gap-2 pt-2 border-t border-border">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={closeDeleteDoctorModal}
                      disabled={isDeletingDoctor}
                    >
                      Hủy
                    </Button>
                    <Button
                      type="submit"
                      variant="destructive"
                      size="sm"
                      disabled={isDeletingDoctor}
                    >
                      {isDeletingDoctor ? 'Đang xóa...' : 'Xác nhận xóa vĩnh viễn'}
                    </Button>
                  </div>
                </form>
              </>
            )}
          </DialogContent>
        </Dialog>

        {/* Modal: Ngừng công tác bác sĩ (ACTIVE, panelCap === 0) */}
        <Dialog
          open={Boolean(suspendTargetDoctor)}
          onOpenChange={(open) => {
            if (!open && !isSuspendingDoctor) closeSuspendDoctorModal();
          }}
        >
          <DialogContent
            showCloseButton={false}
            className="max-w-md w-full p-6 rounded-xl border border-warning/30 bg-background space-y-4"
          >
            <div className="flex items-start justify-between gap-3 border-b border-border pb-3">
              <div>
                <DialogTitle className="font-bold text-warning-text text-base">
                  Ngừng công tác bác sĩ
                </DialogTitle>
                <DialogDescription className="text-xs text-muted-foreground mt-0.5">
                  Bác sĩ <strong>{suspendTargetDoctor?.name}</strong> sẽ bị khóa đăng nhập và ngừng nhận hợp đồng mới.
                </DialogDescription>
              </div>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                onClick={closeSuspendDoctorModal}
                disabled={isSuspendingDoctor}
                aria-label="Đóng hộp thoại ngừng công tác"
                className="size-9 text-muted-foreground hover:text-foreground shrink-0"
              >
                <X className="size-4" />
              </Button>
            </div>

            {suspendTargetDoctor && (
              <>
                <div className="rounded-lg border border-warning/20 bg-warning-subtle p-3 text-xs text-warning-text space-y-1">
                  <p className="font-semibold">Lưu ý khi ngừng công tác:</p>
                  <p>
                    Toàn bộ lịch sử khám, hợp đồng cũ và nhật ký kiểm toán vẫn được giữ nguyên. Phiên đăng nhập hiện tại của bác sĩ sẽ bị thu hồi ngay lập tức.
                  </p>
                </div>

                <form onSubmit={handleConfirmSuspendDoctor} noValidate className="space-y-3">
                  {suspendError && (
                    <div
                      role="alert"
                      className="rounded-lg border border-destructive/20 bg-destructive-subtle p-3 text-xs text-destructive"
                    >
                      {suspendError}
                    </div>
                  )}

                  <div>
                    <label
                      htmlFor="suspend-doctor-reason"
                      className="block text-xs font-semibold text-foreground mb-1"
                    >
                      Lý do ngừng công tác <span className="text-destructive">*</span>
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
                      className="w-full px-3 py-2 border border-border bg-background text-foreground rounded-md text-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-warning/20 focus-visible:border-warning"
                    />
                    <p className="mt-1 text-xs text-muted-foreground">
                      Tối thiểu 5 ký tự, tối đa 500 ký tự.
                    </p>
                  </div>

                  <div className="flex items-center justify-end gap-2 pt-2 border-t border-border">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={closeSuspendDoctorModal}
                      disabled={isSuspendingDoctor}
                    >
                      Hủy
                    </Button>
                    <Button
                      type="submit"
                      size="sm"
                      disabled={isSuspendingDoctor}
                      className="bg-warning hover:bg-warning/90 text-white"
                    >
                      {isSuspendingDoctor ? 'Đang xử lý...' : 'Xác nhận ngừng công tác'}
                    </Button>
                  </div>
                </form>
              </>
            )}
          </DialogContent>
        </Dialog>

        <FacilityDoctorExcelImportModal
          isOpen={isImportModalOpen}
          onClose={() => setIsImportModalOpen(false)}
          onImported={fetchDoctors}
        />
      </div>
    </div>
  );
}
