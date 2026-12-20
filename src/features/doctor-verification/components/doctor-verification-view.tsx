'use client';

import React, { useState, useEffect, useMemo, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import {
  doctorsApi,
  extractErrorMessage,
  type DoctorCredentialFileDto,
  type DoctorProfileDto,
} from '@/lib/api';
import { extractInvalidParams } from '@/lib/api/error-handler';
import { cleanDoctorName, DOCTOR_FORM_LIMITS } from '@/features/facility-staff/utils/doctor-provision-validation';
import { buildCredentialsFormData } from '@/lib/api/doctors.api';
import { profileApi } from '@/lib/api/profile.api';
import { REQUIRED_CREDENTIAL_DEFS } from '@/components/shared';
import { AvatarUploadField } from '@/components/shared/avatar-upload-field';
import { SubmissionConfirmDialog } from '@/components/shared/submission-confirm-dialog';
import {
  formatIsoToVnDate,
  formatVnDateMask,
  getTodayInVietnamYmd,
  parseVnDateInputToIso,
} from '@/lib/date-vn';
import { DOCTOR_GATE_REFRESH_EVENT } from '@/components/layout/doctor-verification-gate';
import { Button } from '@/components/ui/button';
import { VnDateCalendarPicker } from '@/components/ui/vn-date-calendar-picker';
import {
  DOCTOR_ACADEMIC_TITLE_OPTIONS,
  isCatalogUuid,
} from '@/lib/constants/doctor-academic-titles';
import {
  catalogsApi,
  FALLBACK_PUBLIC_CATALOGS,
  type PublicCatalogsResponse,
} from '@/lib/api/catalogs.api';
import {
  buildVerificationPayload,
  firstVerificationErrorKey,
  mapVerificationApiErrors,
  matchSpecialtyId,
  resolveCanonicalTitle,
  validateCredentialField,
  validateCredentialFile,
  validateProfileField,
  validateVerificationForm,
  verificationFieldDomId,
  VERIFICATION_LIMITS,
  type CredentialField,
  type CredentialType,
  type ProfileField,
  type VerificationErrorKey,
  type VerificationErrors,
  type VerificationFormValues,
} from '../utils/doctor-verification-validation';

interface CredentialFormItem {
  id?: string;
  certificateNumber: string;
  issuingAuthority: string;
  /** dd/mm/yyyy */
  issueDate: string;
  /** Tệp đã nộp trước đó (còn giữ lại) */
  existingFiles: DoctorCredentialFileDto[];
  /** Tệp mới chọn, sẽ tải lên khi nộp */
  newFiles: File[];
  facilityVerified?: boolean;
  platformApproved?: boolean;
}

const createEmptyCredentialItem = (): CredentialFormItem => ({
  certificateNumber: '',
  issuingAuthority: '',
  issueDate: '',
  existingFiles: [],
  newFiles: [],
});

const MAX_FILES_PER_CREDENTIAL = VERIFICATION_LIMITS.maxFilesPerCredential;

function isImageFile(name: string, mimeType?: string) {
  return (mimeType ?? '').startsWith('image/') || /\.(png|jpe?g)$/i.test(name);
}

function formatFileSize(bytes: number) {
  if (!bytes) return '';
  return bytes >= 1024 * 1024
    ? `${(bytes / (1024 * 1024)).toFixed(1)} MB`
    : `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

/** Danh sách tệp đã nộp; dữ liệu cũ không có `files` → coi fileUrl là 1 tệp. */
function readExistingFiles(cred: {
  credentialType: string;
  fileUrl?: string;
  files?: DoctorCredentialFileDto[];
}): DoctorCredentialFileDto[] {
  if (Array.isArray(cred.files) && cred.files.length > 0) return cred.files;
  if (!cred.fileUrl) return [];
  const name = cred.fileUrl.split('/').pop() || `${cred.credentialType.toLowerCase()}.pdf`;
  return [
    {
      id: 'legacy',
      fileName: name === 'file' ? `${cred.credentialType.toLowerCase()}.pdf` : name,
      mimeType: isImageFile(name) ? 'image/jpeg' : 'application/pdf',
      size: 0,
      uploadedAt: '',
      fileUrl: cred.fileUrl,
    },
  ];
}

const createEmptyCredentialsForm = (): Record<CredentialType, CredentialFormItem> => ({
  PRACTICE_LICENSE_CCHN: createEmptyCredentialItem(),
  DEGREE: createEmptyCredentialItem(),
  FAMILY_MEDICINE_CERT: createEmptyCredentialItem(),
});

const CREDENTIAL_PLACEHOLDERS: Record<CredentialType, { number: string; issuer: string }> = {
  PRACTICE_LICENSE_CCHN: { number: 'VD: 004128/BYT-CCHN', issuer: 'VD: Bộ Y tế / Sở Y tế Hà Nội' },
  DEGREE: { number: 'VD: QH-2019-Y/123456', issuer: 'VD: Trường Đại học Y Hà Nội' },
  FAMILY_MEDICINE_CERT: { number: 'VD: 125/2021/CC-YHGĐ', issuer: 'VD: Trường ĐH Y Dược TP.HCM' },
};

const MAX_EXTRA_SPECIALTIES = VERIFICATION_LIMITS.maxSpecialties - 1;

interface SpecialtySeed {
  ids: string[];
  text: string;
}

function inputClass(hasError: boolean, extra = '') {
  return `w-full px-3.5 py-2.5 rounded-xl border text-xs sm:text-sm text-slate-800 focus:outline-hidden focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600 disabled:bg-slate-100 disabled:cursor-not-allowed ${
    hasError ? 'border-rose-400 bg-rose-50/30' : 'border-slate-200 bg-white'
  } ${extra}`;
}

function FieldError({ errorKey, message }: { errorKey: VerificationErrorKey; message?: string }) {
  if (!message) return null;
  return (
    <p
      id={`${verificationFieldDomId(errorKey)}-error`}
      role="alert"
      className="text-xs text-rose-600 font-medium"
    >
      {message}
    </p>
  );
}

export interface DoctorVerificationViewProps {
  /**
   * `revision`: dùng lại các ô chuyên môn và chứng chỉ để bác sĩ đã ACTIVE gửi
   * bản chỉnh sửa chờ duyệt, hồ sơ hiện hành không đổi.
   */
  mode?: 'onboarding' | 'revision';
  hideDegreeDescription?: boolean;
  onSubmitted?: () => void;
}

export function DoctorVerificationView({
  mode = 'onboarding',
  hideDegreeDescription = false,
  onSubmitted,
}: DoctorVerificationViewProps = {}) {
  const isRevision = mode === 'revision';
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [profile, setProfile] = useState<DoctorProfileDto | null>(null);
  const [onboardingStatus, setOnboardingStatus] = useState<string>('PENDING_SUBMISSION');
  const [rejectionReason, setRejectionReason] = useState<string | null>(null);
  const [selectedHospital, setSelectedHospital] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [pendingPayload, setPendingPayload] = useState<ReturnType<typeof buildVerificationPayload> | null>(null);
  const [openingId, setOpeningId] = useState<string | null>(null);

  // Danh mục chuẩn từ CSDL
  const [catalogs, setCatalogs] = useState<PublicCatalogsResponse>(FALLBACK_PUBLIC_CATALOGS);
  const [catalogsLoaded, setCatalogsLoaded] = useState(false);

  // Hồ sơ cá nhân
  const [formDoctorName, setFormDoctorName] = useState('');
  const [formAcademicTitle, setFormAcademicTitle] = useState('');
  const [formPrimarySpecialtyId, setFormPrimarySpecialtyId] = useState('');
  const [formExtraSpecialtyIds, setFormExtraSpecialtyIds] = useState<string[]>([]);
  const [formExperienceYears, setFormExperienceYears] = useState('0');
  const [formBio, setFormBio] = useState('');
  const [specialtySeed, setSpecialtySeed] = useState<SpecialtySeed | null>(null);
  const [legacyNotice, setLegacyNotice] = useState<string[]>([]);

  // Bộ 3 giấy tờ bắt buộc
  const [credentialsForm, setCredentialsForm] = useState<Record<CredentialType, CredentialFormItem>>(
    createEmptyCredentialsForm,
  );
  const [fileInputKeys, setFileInputKeys] = useState<Record<CredentialType, number>>({
    PRACTICE_LICENSE_CCHN: 0,
    DEGREE: 0,
    FAMILY_MEDICINE_CERT: 0,
  });

  const [previewDoc, setPreviewDoc] = useState<{
    title: string;
    fileName: string;
    url: string;
    isImage: boolean;
  } | null>(null);
  const previewUrlRef = useRef<string | null>(null);

  const [errors, setErrors] = useState<VerificationErrors>({});
  const [serverErrors, setServerErrors] = useState<string[]>([]);
  const [avatarFile, setAvatarFile] = useState<File | null>(null);
  const [avatarError, setAvatarError] = useState<string | undefined>();
  const errorBannerRef = useRef<HTMLDivElement | null>(null);

  const credentialDefs = REQUIRED_CREDENTIAL_DEFS;
  const specialties = catalogs.medicalSpecialties;
  const catalogsAvailable =
    catalogsLoaded &&
    specialties.length > 0 &&
    specialties.every((s) => isCatalogUuid(s.id)) &&
    catalogs.doctorDegrees.length > 0 &&
    catalogs.doctorDegrees.every((d) => isCatalogUuid(d.id));

  const formValues: VerificationFormValues = useMemo(
    () => ({
      doctorName: formDoctorName,
      academicTitle: formAcademicTitle,
      primarySpecialtyId: formPrimarySpecialtyId,
      extraSpecialtyIds: formExtraSpecialtyIds,
      experienceYears: formExperienceYears,
      bio: formBio,
      credentials: credentialsForm,
    }),
    [
      formDoctorName,
      formAcademicTitle,
      formPrimarySpecialtyId,
      formExtraSpecialtyIds,
      formExperienceYears,
      formBio,
      credentialsForm,
    ],
  );

  const hydrateFromProfile = (data: DoctorProfileDto | null) => {
    if (!data) return;
    setProfile(data);
    if (data.onboardingStatus) {
      setOnboardingStatus(data.onboardingStatus);
    }
    setRejectionReason(data.rejectionReason || null);
    const hospitalName = data.facility?.facilityName || data.facilityName;
    if (hospitalName) {
      setSelectedHospital(hospitalName);
    }

    setFormDoctorName(data.doctorName || '');
    const canonicalTitle = resolveCanonicalTitle(
      data.academicTitle,
      data.doctorDegree,
      data.academicTitleId,
      catalogs.doctorAcademicTitles,
    );
    setFormAcademicTitle(canonicalTitle);
    const notices: string[] = [];
    if (!canonicalTitle && data.academicTitle) {
      notices.push(
        `Học hàm / học vị hiện tại "${data.academicTitle}" không đúng danh mục chuẩn, vui lòng chọn lại.`,
      );
    }
    setLegacyNotice(notices);

    const orderedSpecialties = Array.isArray(data.specialties)
      ? [...data.specialties].sort((a, b) => Number(Boolean(b.isPrimary)) - Number(Boolean(a.isPrimary)))
      : [];
    setSpecialtySeed({
      ids: orderedSpecialties
        .map((s) => s.id)
        .filter((id): id is string => typeof id === 'string' && id.length > 0),
      text: data.specialty || '',
    });

    const exp = Number(data.experienceYears ?? 0);
    setFormExperienceYears(
      Number.isInteger(exp) && exp >= 0 && exp <= VERIFICATION_LIMITS.experienceMax ? String(exp) : '',
    );
    setFormBio(data.bio || '');

    const nextForm = createEmptyCredentialsForm();
    if (Array.isArray(data.credentials)) {
      for (const cred of data.credentials) {
        if (!cred || !nextForm[cred.credentialType]) continue;
        nextForm[cred.credentialType] = {
          id: cred.id,
          certificateNumber: cred.certificateNumber || '',
          issuingAuthority: cred.issuingAuthority || '',
          issueDate: formatIsoToVnDate(cred.issueDate),
          existingFiles: readExistingFiles(cred),
          newFiles: [],
          facilityVerified: cred.facilityVerified,
          platformApproved: cred.platformApproved,
        };
      }
    }
    setCredentialsForm(nextForm);
  };

  useEffect(() => {
    let isMounted = true;
    const catalogsTask = catalogsApi
      .getCatalogs()
      .then((cat) => {
        if (isMounted && cat) setCatalogs(cat);
      })
      .catch(() => undefined)
      .finally(() => {
        if (isMounted) setCatalogsLoaded(true);
      });
    const profileTask = doctorsApi
      .getDoctorMe()
      .then((res: any) => {
        if (!isMounted) return;
        const data: DoctorProfileDto | null =
          res &&
          typeof res === 'object' &&
          'data' in res &&
          res.data &&
          typeof res.data === 'object' &&
          !Array.isArray(res.data)
            ? (res.data as DoctorProfileDto)
            : (res as DoctorProfileDto);
        hydrateFromProfile(data);
      })
      .catch((err) => {
        console.warn('Doctor profile fetch fallback:', err);
      });
    void Promise.allSettled([catalogsTask, profileTask]).then(() => {
      if (isMounted) setLoading(false);
    });
    return () => {
      isMounted = false;
    };
  }, []);

  // Ánh xạ học hàm/học vị từ academicTitleId khi danh mục thật đã tải xong.
  useEffect(() => {
    if (!catalogsLoaded || !profile?.academicTitleId || formAcademicTitle) return;
    const resolved = resolveCanonicalTitle(
      profile.academicTitle,
      profile.doctorDegree,
      profile.academicTitleId,
      catalogs.doctorAcademicTitles,
    );
    if (resolved) {
      setFormAcademicTitle(resolved);
    }
  }, [catalogsLoaded, catalogs.doctorAcademicTitles, profile, formAcademicTitle]);

  // Ánh xạ chuyên khoa hiện có của bác sĩ về danh mục chuẩn (chỉ khi danh mục thật đã tải).
  useEffect(() => {
    if (!specialtySeed || !catalogsLoaded) return;
    const catalogIds = new Set(specialties.map((s) => s.id));
    let ids = specialtySeed.ids.filter((id) => catalogIds.has(id));
    if (ids.length === 0 && specialtySeed.text) {
      const wholeMatch = matchSpecialtyId(specialtySeed.text, specialties);
      if (wholeMatch) {
        ids = [wholeMatch];
      } else {
        const parts = specialtySeed.text
          .split(/\s*(?:&|,|;)\s*/)
          .map((p) => p.trim())
          .filter(Boolean);
        const matchedIds: string[] = [];
        for (const part of parts) {
          const matched = matchSpecialtyId(part, specialties);
          if (matched && !matchedIds.includes(matched)) {
            matchedIds.push(matched);
          }
        }
        ids = matchedIds;
      }
    }
    setFormPrimarySpecialtyId(ids[0] ?? '');
    setFormExtraSpecialtyIds(ids.slice(1, 1 + MAX_EXTRA_SPECIALTIES));
    if (ids.length === 0 && specialtySeed.text) {
      setLegacyNotice((prev) => [
        ...prev,
        `Chuyên khoa hiện tại "${specialtySeed.text}" không có trong danh mục chuẩn, vui lòng chọn lại.`,
      ]);
    }
    setSpecialtySeed(null);
  }, [specialtySeed, catalogsLoaded, specialties]);

  /* -------------------------- Lỗi theo từng ô -------------------------- */

  const setFieldError = (key: VerificationErrorKey, message: string | null) => {
    setErrors((prev) => {
      if (!message && !prev[key]) return prev;
      const next = { ...prev };
      if (message) next[key] = message;
      else delete next[key];
      return next;
    });
  };

  const clearFieldError = (key: VerificationErrorKey) => {
    setFieldError(key, null);
    if (serverErrors.length > 0) setServerErrors([]);
  };

  const validateProfileOnBlur = (field: ProfileField, values: VerificationFormValues = formValues) => {
    setFieldError(field, validateProfileField(field, values, specialties));
  };

  const validateCredentialOnBlur = (type: CredentialType, field: CredentialField) => {
    const def = credentialDefs.find((d) => d.type === type);
    if (!def) return;
    if (field === 'certificateNumber') {
      // Số hiệu ảnh hưởng lẫn nhau (bắt trùng) → kiểm tra lại các ô số hiệu đã nhập.
      for (const other of credentialDefs) {
        const isCurrent = other.type === type;
        if (!isCurrent && !formValues.credentials[other.type].certificateNumber.trim()) continue;
        setFieldError(
          `${other.type}.certificateNumber`,
          validateCredentialField(other, 'certificateNumber', formValues, credentialDefs),
        );
      }
      return;
    }
    setFieldError(
      `${type}.${field}`,
      validateCredentialField(def, field, formValues, credentialDefs),
    );
  };

  const focusField = (key: VerificationErrorKey) => {
    if (typeof document === 'undefined') return;
    const el = document.getElementById(verificationFieldDomId(key));
    if (el) {
      el.scrollIntoView?.({ behavior: 'smooth', block: 'center' });
      (el as HTMLElement).focus?.();
    }
  };

  const fieldA11y = (key: VerificationErrorKey) => ({
    id: verificationFieldDomId(key),
    'aria-invalid': Boolean(errors[key]),
    'aria-describedby': errors[key] ? `${verificationFieldDomId(key)}-error` : undefined,
  });

  /* ----------------------------- Thao tác ------------------------------ */

  const updateCredentialField = (type: CredentialType, patch: Partial<CredentialFormItem>) => {
    setCredentialsForm((prev) => ({
      ...prev,
      [type]: {
        ...prev[type],
        ...patch,
      },
    }));
  };

  const resetFileInput = (type: CredentialType) => {
    setFileInputKeys((prev) => ({ ...prev, [type]: prev[type] + 1 }));
  };

  const handleFilesSelected = (type: CredentialType, fileList: FileList | null, label: string) => {
    const picked = fileList ? Array.from(fileList) : [];
    resetFileInput(type);
    if (picked.length === 0) return;
    const entry = credentialsForm[type];
    let capacity = MAX_FILES_PER_CREDENTIAL - entry.existingFiles.length - entry.newFiles.length;
    const accepted: File[] = [];
    const problems: string[] = [];
    for (const file of picked) {
      const error = validateCredentialFile(file, label);
      if (error) {
        problems.push(error);
      } else if (
        entry.newFiles.some((f) => f.name === file.name && f.size === file.size) ||
        accepted.some((f) => f.name === file.name && f.size === file.size)
      ) {
        problems.push(`${label}: tệp "${file.name}" đã được chọn`);
      } else if (capacity <= 0) {
        problems.push(`${label} chỉ được tối đa ${MAX_FILES_PER_CREDENTIAL} tệp scan — đã bỏ qua "${file.name}"`);
      } else {
        accepted.push(file);
        capacity -= 1;
      }
    }
    if (accepted.length > 0) {
      updateCredentialField(type, { newFiles: [...entry.newFiles, ...accepted] });
      toast.success(`Đã thêm ${accepted.length} tệp cho ${label}.`);
    }
    setFieldError(`${type}.file`, problems.length > 0 ? problems.join('. ') : null);
    if (problems.length === 0 && serverErrors.length > 0) setServerErrors([]);
  };

  const handleRemoveNewFile = (type: CredentialType, index: number) => {
    const entry = credentialsForm[type];
    updateCredentialField(type, { newFiles: entry.newFiles.filter((_, i) => i !== index) });
    setFieldError(`${type}.file`, null);
  };

  const handleRemoveExistingFile = (type: CredentialType, fileId: string) => {
    const entry = credentialsForm[type];
    updateCredentialField(type, {
      existingFiles: entry.existingFiles.filter((f) => f.id !== fileId),
    });
    setFieldError(`${type}.file`, null);
  };

  const handlePrimarySpecialtyChange = (id: string) => {
    setFormPrimarySpecialtyId(id);
    const nextExtras = formExtraSpecialtyIds.filter((x) => x !== id);
    setFormExtraSpecialtyIds(nextExtras);
    clearFieldError('primarySpecialty');
    setFieldError(
      'extraSpecialties',
      validateProfileField(
        'extraSpecialties',
        { ...formValues, primarySpecialtyId: id, extraSpecialtyIds: nextExtras },
        specialties,
      ),
    );
  };

  const toggleExtraSpecialty = (id: string) => {
    const next = formExtraSpecialtyIds.includes(id)
      ? formExtraSpecialtyIds.filter((x) => x !== id)
      : [...formExtraSpecialtyIds, id];
    setFormExtraSpecialtyIds(next);
    setFieldError(
      'extraSpecialties',
      validateProfileField('extraSpecialties', { ...formValues, extraSpecialtyIds: next }, specialties),
    );
  };

  const closePreviewModal = () => {
    if (previewUrlRef.current) {
      URL.revokeObjectURL(previewUrlRef.current);
      previewUrlRef.current = null;
    }
    setPreviewDoc(null);
  };

  useEffect(
    () => () => {
      if (previewUrlRef.current) URL.revokeObjectURL(previewUrlRef.current);
    },
    [],
  );

  useEffect(() => {
    if (!previewDoc) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') closePreviewModal();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [previewDoc]);

  const openPreview = (url: string, title: string, fileName: string, isImage: boolean) => {
    if (previewUrlRef.current && previewUrlRef.current !== url) {
      URL.revokeObjectURL(previewUrlRef.current);
    }
    previewUrlRef.current = url.startsWith('blob:') ? url : null;
    setPreviewDoc({ title, fileName, url, isImage });
  };

  const handlePreviewLocalFile = (file: File, title: string) => {
    const isImage = file.type.startsWith('image/') || /\.(png|jpe?g)$/i.test(file.name);
    openPreview(URL.createObjectURL(file), title, file.name, isImage);
  };

  const handlePreviewExistingFile = async (
    type: CredentialType,
    file: DoctorCredentialFileDto,
    title: string,
  ) => {
    const entry = credentialsForm[type];
    const targetKey = `${entry.id || type}:${file.id}`;
    setOpeningId(targetKey);
    try {
      if (entry.id) {
        const blobUrl = await doctorsApi.fetchCredentialFileBlobUrl('me', entry.id, file.id);
        openPreview(blobUrl, title, file.fileName, isImageFile(file.fileName, file.mimeType));
      } else if (file.fileUrl.startsWith('http')) {
        openPreview(file.fileUrl, title, file.fileName, isImageFile(file.fileName, file.mimeType));
      } else {
        toast.error('Không tìm thấy tệp chứng chỉ hợp lệ để mở.');
      }
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Không thể tải tệp chứng chỉ từ máy chủ.'));
    } finally {
      setOpeningId(null);
    }
  };

  const handleSubmitCredentials = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;
    setServerErrors([]);

    if (!catalogsAvailable) {
      const message =
        'Không tải được danh mục chuyên khoa / học vị chuẩn từ máy chủ. Vui lòng tải lại trang rồi nộp lại.';
      setServerErrors([message]);
      toast.error(message);
      return;
    }

    const nextErrors = validateVerificationForm(formValues, specialties, credentialDefs);
    if (isRevision) {
      // Giới thiệu sửa ở khu thông tin cơ bản, không thuộc bản chỉnh sửa.
      delete nextErrors.bio;
    }
    setErrors(nextErrors);
    const firstKey = firstVerificationErrorKey(nextErrors, credentialDefs);
    const missingAvatar = !isRevision && !avatarFile && !profile?.avatarUrl;
    setAvatarError(
      missingAvatar ? 'Vui lòng tải lên ảnh đại diện trước khi nộp hồ sơ.' : undefined,
    );
    if (missingAvatar && !firstKey) {
      toast.error('Vui lòng tải lên ảnh đại diện trước khi nộp hồ sơ.');
      document.getElementById('avatar-input')?.focus();
      return;
    }
    if (firstKey) {
      const count = Object.keys(nextErrors).length;
      toast.error(
        count > 1
          ? `Còn ${count} trường thông tin chưa hợp lệ. Vui lòng kiểm tra các ô được tô đỏ.`
          : (nextErrors[firstKey] as string),
      );
      focusField(firstKey);
      return;
    }

    const payload = buildVerificationPayload(
      formValues,
      {
        specialties,
        degrees: catalogs.doctorDegrees,
        academicTitles: catalogs.doctorAcademicTitles,
      },
      credentialDefs,
    );
    setPendingPayload(payload);
  };

  const executeConfirmSubmit = async () => {
    if (!pendingPayload) return;
    const payload = pendingPayload;
    setIsSubmitting(true);
    try {
      if (isRevision) {
        const { bio: _bio, ...identity } = payload;
        await profileApi.submitRevision(
          'doctors',
          buildCredentialsFormData({
            ...identity,
            cchnFiles: credentialsForm.PRACTICE_LICENSE_CCHN.newFiles,
            degreeFiles: credentialsForm.DEGREE.newFiles,
            familyMedicineFiles: credentialsForm.FAMILY_MEDICINE_CERT.newFiles,
          }),
        );
        setPendingPayload(null);
        toast.success('Đã gửi bản chỉnh sửa, đang chờ Cơ sở y tế duyệt.');
        onSubmitted?.();
        return;
      }

      const res: any = await doctorsApi.submitMyCredentials({
        ...payload,
        ...(avatarFile ? { avatarFile } : {}),
        cchnFiles: credentialsForm.PRACTICE_LICENSE_CCHN.newFiles,
        degreeFiles: credentialsForm.DEGREE.newFiles,
        familyMedicineFiles: credentialsForm.FAMILY_MEDICINE_CERT.newFiles,
      });
      setPendingPayload(null);

      if (
        res &&
        typeof res === 'object' &&
        ('id' in res || 'credentials' in res || 'onboardingStatus' in res)
      ) {
        hydrateFromProfile(res as DoctorProfileDto);
      } else {
        setOnboardingStatus('PENDING_FACILITY_REVIEW');
        setRejectionReason(null);
      }

      if (typeof window !== 'undefined') {
        window.dispatchEvent(new Event(DOCTOR_GATE_REFRESH_EVENT));
      }
      toast.success(
        'Đã nộp đủ 3 chứng chỉ & hồ sơ cá nhân! Hồ sơ đang chờ Cơ sở y tế thẩm định Cấp 1.',
      );
      router.replace('/doctor');
    } catch (err: any) {
      setPendingPayload(null);
      console.warn('Lỗi khi nộp hồ sơ chuyên môn:', err?.message || err);
      const { avatar: avatarMessage, ...otherParams } = extractInvalidParams(err);
      setAvatarError(avatarMessage);
      const { fieldErrors, generalErrors } = mapVerificationApiErrors(
        otherParams,
        credentialDefs,
      );
      const firstServerKey = firstVerificationErrorKey(fieldErrors, credentialDefs);
      if (firstServerKey) {
        setErrors((prev) => ({ ...prev, ...fieldErrors }));
        focusField(firstServerKey);
      }
      const fallback = extractErrorMessage(err, 'Có lỗi khi nộp hồ sơ chuyên môn lên máy chủ.');
      if (generalErrors.length > 0) {
        setServerErrors(generalErrors);
      } else if (!firstServerKey) {
        setServerErrors([fallback]);
      }
      if (!firstServerKey) {
        setTimeout(() => errorBannerRef.current?.scrollIntoView?.({ behavior: 'smooth', block: 'center' }), 0);
      }
      toast.error(firstServerKey ? (fieldErrors[firstServerKey] as string) : fallback);
    } finally {
      setIsSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-50 flex flex-col items-center justify-center p-8">
        <div className="w-9 h-9 border-3 border-blue-600/20 border-t-blue-600 rounded-full animate-spin" />
        <span className="text-xs font-medium text-slate-500 mt-3">
          Đang tải hồ sơ y khoa &amp; chứng chỉ hành nghề...
        </span>
      </div>
    );
  }

  const cchnNumber = credentialsForm.PRACTICE_LICENSE_CCHN.certificateNumber;
  const uploadedCount = REQUIRED_CREDENTIAL_DEFS.filter((def) => {
    const entry = credentialsForm[def.type];
    return entry.existingFiles.length + entry.newFiles.length > 0;
  }).length;
  const isSubmitted =
    onboardingStatus === 'PENDING_FACILITY_REVIEW' ||
    onboardingStatus === 'FACILITY_VERIFIED' ||
    onboardingStatus === 'ACTIVE';
  const isLevel1Approved =
    onboardingStatus === 'FACILITY_VERIFIED' || onboardingStatus === 'ACTIVE';
  const isLevel2Approved = onboardingStatus === 'ACTIVE';
  const isFormLocked =
    !isRevision &&
    (isLevel2Approved ||
      onboardingStatus === 'PENDING_FACILITY_REVIEW' ||
      onboardingStatus === 'FACILITY_VERIFIED' ||
      onboardingStatus === 'SUSPENDED');

  return (
    <div className={isRevision ? 'text-slate-900' : 'min-h-screen bg-slate-50 text-slate-900 font-sans antialiased'}>
      <main className={isRevision ? 'space-y-6' : 'max-w-6xl mx-auto py-6 sm:py-8 px-4 sm:px-6 lg:px-8 space-y-6'}>
        {!isRevision && (
          <>
        {/* Header Banner */}
        <div className="bg-white rounded-2xl p-6 sm:p-7 border border-slate-200/80 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">
                Hồ Sơ Y Khoa &amp; Xác Thực Chứng Chỉ Hành Nghề (CCHN)
              </h1>
              {isLevel2Approved ? null : isLevel1Approved ? (
                <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full text-xs font-bold bg-blue-50 text-blue-700 border border-blue-200">
                  <span className="w-1.5 h-1.5 rounded-full bg-blue-500 animate-pulse" />
                  CSYT đã duyệt Cấp 1 · Chờ Admin FamiDoc
                </span>
              ) : onboardingStatus === 'PENDING_FACILITY_REVIEW' ? (
                <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full text-xs font-bold bg-indigo-50 text-indigo-700 border border-indigo-200">
                  <span className="w-1.5 h-1.5 rounded-full bg-indigo-500 animate-pulse" />
                  Đã nộp hồ sơ · Chờ CSYT thẩm định Cấp 1
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full text-xs font-bold bg-amber-50 text-amber-800 border border-amber-200">
                  Chờ nộp hồ sơ (3 chứng chỉ)
                </span>
              )}
            </div>
            <p className="text-xs sm:text-sm text-slate-500">
              Bác sĩ:{' '}
              <span className="font-semibold text-slate-800">
                {profile?.doctorName || 'Bác sĩ Gia đình'}
              </span>{' '}
              {selectedHospital ? (
                <>
                  • Trực thuộc:{' '}
                  <span className="font-semibold text-blue-700">{selectedHospital}</span>
                </>
              ) : null}{' '}
              • Định mức hộ gia đình:{' '}
              <span className="font-semibold text-slate-800 tabular-nums">
                {profile?.activePanelCount ?? 0} / {profile?.maxPanelCapacity ?? 5} hộ gia đình
              </span>
            </p>
          </div>
        </div>

        {/* Status / Rejection Banners */}
        {rejectionReason && (
          <div className="p-4 bg-rose-50 border border-rose-200 rounded-xl text-xs sm:text-sm text-rose-900 space-y-1">
            <div className="flex items-center gap-2 font-bold text-rose-800">
              <span className="material-symbols-outlined text-base">error</span>
              <span>Hồ sơ cần bổ sung / chỉnh sửa theo yêu cầu thẩm định:</span>
            </div>
            <p className="pl-6 text-rose-900 font-medium">{rejectionReason}</p>
            <p className="pl-6 text-xs text-rose-700">
              Vui lòng chỉnh sửa thông tin bên dưới hoặc tải lại bản scan rõ nét rồi gửi lại thẩm định.
            </p>
          </div>
        )}

        {onboardingStatus === 'PENDING_FACILITY_REVIEW' && (
          <div className="p-4 bg-indigo-50 border border-indigo-200 rounded-xl text-xs sm:text-sm text-indigo-900 flex items-start gap-3">
            <span className="material-symbols-outlined text-xl text-indigo-600 shrink-0 mt-0.5">
              hourglass_top
            </span>
            <div className="space-y-1">
              <p className="font-bold text-indigo-950">
                Hồ sơ chuyên môn đã nộp đủ và đang chờ Hội đồng chuyên môn CSYT duyệt Cấp 1
              </p>
              <p className="text-indigo-800 text-xs leading-relaxed">
                Sau khi {selectedHospital || 'Cơ sở Y tế'} xác thực Cấp 1, hồ sơ sẽ tự động chuyển lên Admin FamiDoc hậu kiểm Cấp 2 để kích hoạt hành nghề.
              </p>
            </div>
          </div>
        )}

        {onboardingStatus === 'FACILITY_VERIFIED' && (
          <div className="p-4 bg-blue-50 border border-blue-200 rounded-xl text-xs sm:text-sm text-blue-900 flex items-start gap-3">
            <span className="material-symbols-outlined text-xl text-blue-600 shrink-0 mt-0.5">
              verified
            </span>
            <div className="space-y-1">
              <p className="font-bold text-blue-950">
                CSYT đã duyệt Cấp 1! Hồ sơ đang chờ Admin FamiDoc thẩm định Cấp 2
              </p>
              <p className="text-blue-800 text-xs leading-relaxed">
                Ngay khi Admin phê duyệt Cấp 2, bạn và Cơ sở Y tế sẽ cùng nhận được thông báo kích hoạt quyền tiếp nhận hộ gia đình.
              </p>
            </div>
          </div>
        )}

        {isLevel2Approved && (
          <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-xl text-xs sm:text-sm text-emerald-900 flex items-center gap-3">
            <span className="material-symbols-outlined text-xl text-emerald-600">verified</span>
            <div>
              <p className="font-bold text-emerald-800">
                Bác sĩ đã hoàn tất cả 2 cấp thẩm định và chính thức hoạt động (ACTIVE)!
              </p>
              <p className="text-emerald-700 text-xs">
                Hồ sơ đã được khóa để đảm bảo tính pháp lý; bạn có thể nhận tối đa{' '}
                {profile?.maxPanelCapacity ?? 5} hộ gia đình.
              </p>
            </div>
          </div>
        )}

          </>
        )}

        {/* Full-Page Submission Form (đồng bộ phong cách với FacilityLegalView) */}
        <form onSubmit={handleSubmitCredentials} noValidate className="space-y-6">
          {!isRevision && (
          <div className="bg-white rounded-2xl p-6 border border-slate-200/80 shadow-xs">
            <AvatarUploadField
              currentUrl={profile?.avatarUrl}
              name={profile?.doctorName}
              file={avatarFile}
              onSelect={(file) => {
                setAvatarFile(file);
                if (file) setAvatarError(undefined);
              }}
              error={avatarError}
              required
              disabled={isFormLocked}
            />
          </div>
          )}

          {serverErrors.length > 0 && (
            <div
              ref={errorBannerRef}
              role="alert"
              className="p-4 bg-rose-50 border border-rose-200 rounded-xl text-xs sm:text-sm text-rose-900 space-y-1"
            >
              <div className="flex items-center gap-2 font-bold text-rose-800">
                <span className="material-symbols-outlined text-base">error</span>
                <span>Chưa thể nộp hồ sơ</span>
              </div>
              {serverErrors.map((message) => (
                <p key={message} className="pl-6 font-medium">
                  {message}
                </p>
              ))}
            </div>
          )}

          {!isFormLocked && catalogsLoaded && !catalogsAvailable && (
            <div className="p-4 bg-amber-50 border border-amber-200 rounded-xl text-xs sm:text-sm text-amber-900">
              Không tải được danh mục chuyên khoa / học vị chuẩn từ máy chủ. Vui lòng tải lại trang trước khi nộp hồ sơ.
            </div>
          )}

          {!isFormLocked && legacyNotice.length > 0 && (
            <div className="p-4 bg-amber-50 border border-amber-200 rounded-xl text-xs sm:text-sm text-amber-900 space-y-1">
              {legacyNotice.map((message) => (
                <p key={message}>{message}</p>
              ))}
            </div>
          )}

          {/* Section 1: Thông tin hồ sơ cá nhân bác sĩ */}
          <div className="bg-white rounded-2xl p-6 sm:p-7 border border-slate-200/80 shadow-xs space-y-5">
            <div className="border-b border-slate-100 pb-3">
              <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
                <span className="material-symbols-outlined text-blue-600 text-lg">badge</span>
                <span>1. Thông tin Hồ sơ Cá nhân Bác sĩ</span>
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Học hàm/học vị và chuyên khoa chọn theo danh mục chuẩn của hệ thống; thông tin này dùng để thẩm định và tính phí dịch vụ
              </p>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor={verificationFieldDomId('doctorName')}
                className="block text-xs font-semibold text-slate-700"
              >
                Họ và tên Bác sĩ <span className="text-rose-500">*</span>
              </label>
              <input
                {...fieldA11y('doctorName')}
                type="text"
                maxLength={DOCTOR_FORM_LIMITS.nameMax}
                disabled={isFormLocked}
                value={formDoctorName}
                onChange={(e) => {
                  setFormDoctorName(e.target.value.replace(/\s{2,}/g, ' '));
                  clearFieldError('doctorName');
                }}
                onBlur={() => {
                  const cleaned = cleanDoctorName(formDoctorName);
                  setFormDoctorName(cleaned);
                  validateProfileOnBlur('doctorName', { ...formValues, doctorName: cleaned });
                }}
                placeholder="VD: Phan Văn Minh"
                className={inputClass(Boolean(errors.doctorName))}
              />
              <FieldError errorKey="doctorName" message={errors.doctorName} />
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-5">
              <div className="space-y-1.5">
                <label
                  htmlFor={verificationFieldDomId('academicTitle')}
                  className="block text-xs font-semibold text-slate-700"
                >
                  Học hàm / Học vị <span className="text-rose-500">*</span>
                </label>
                <select
                  {...fieldA11y('academicTitle')}
                  disabled={isFormLocked}
                  value={formAcademicTitle}
                  onChange={(e) => {
                    setFormAcademicTitle(e.target.value);
                    clearFieldError('academicTitle');
                  }}
                  onBlur={() => validateProfileOnBlur('academicTitle')}
                  className={inputClass(Boolean(errors.academicTitle))}
                >
                  <option value="">-- Chọn học hàm / học vị --</option>
                  {DOCTOR_ACADEMIC_TITLE_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
                <FieldError errorKey="academicTitle" message={errors.academicTitle} />
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor={verificationFieldDomId('experienceYears')}
                  className="block text-xs font-semibold text-slate-700"
                >
                  Số năm kinh nghiệm <span className="text-rose-500">*</span>
                </label>
                <input
                  {...fieldA11y('experienceYears')}
                  type="text"
                  inputMode="numeric"
                  maxLength={2}
                  disabled={isFormLocked}
                  value={formExperienceYears}
                  onChange={(e) => {
                    setFormExperienceYears(e.target.value.replace(/\D/g, '').slice(0, 2));
                    clearFieldError('experienceYears');
                  }}
                  onBlur={() => validateProfileOnBlur('experienceYears')}
                  placeholder={`0 - ${VERIFICATION_LIMITS.experienceMax}`}
                  className={inputClass(Boolean(errors.experienceYears), 'tabular-nums')}
                />
                <FieldError errorKey="experienceYears" message={errors.experienceYears} />
              </div>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor={verificationFieldDomId('primarySpecialty')}
                className="block text-xs font-semibold text-slate-700"
              >
                Chuyên khoa hành nghề chính <span className="text-rose-500">*</span>
              </label>
              <select
                {...fieldA11y('primarySpecialty')}
                disabled={isFormLocked || !catalogsAvailable}
                value={formPrimarySpecialtyId}
                onChange={(e) => handlePrimarySpecialtyChange(e.target.value)}
                onBlur={() => validateProfileOnBlur('primarySpecialty')}
                className={inputClass(Boolean(errors.primarySpecialty))}
              >
                <option value="">-- Chọn chuyên khoa chính --</option>
                {specialties.map((spec) => (
                  <option key={spec.id} value={spec.id}>
                    {spec.nameVi}
                  </option>
                ))}
              </select>
              <FieldError errorKey="primarySpecialty" message={errors.primarySpecialty} />
            </div>

            {specialties.length > 1 && (
              <fieldset className="space-y-1.5" id={verificationFieldDomId('extraSpecialties')} tabIndex={-1}>
                <legend className="block text-xs font-semibold text-slate-700">
                  Chuyên khoa bổ sung{' '}
                  <span className="font-normal text-slate-500">
                    (không bắt buộc, tối đa {MAX_EXTRA_SPECIALTIES} · đã chọn {formExtraSpecialtyIds.length})
                  </span>
                </legend>
                <div className="flex flex-wrap gap-2 pt-1">
                  {specialties
                    .filter((spec) => spec.id !== formPrimarySpecialtyId)
                    .map((spec) => {
                      const checked = formExtraSpecialtyIds.includes(spec.id);
                      const limitReached = !checked && formExtraSpecialtyIds.length >= MAX_EXTRA_SPECIALTIES;
                      return (
                        <label
                          key={spec.id}
                          className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs ${
                            checked
                              ? 'border-blue-300 bg-blue-50 text-blue-800'
                              : 'border-slate-200 bg-slate-50 text-slate-700'
                          } ${limitReached || isFormLocked || !catalogsAvailable ? 'opacity-60 cursor-not-allowed' : 'cursor-pointer'}`}
                        >
                          <input
                            type="checkbox"
                            disabled={isFormLocked || limitReached || !catalogsAvailable}
                            checked={checked}
                            onChange={() => toggleExtraSpecialty(spec.id)}
                          />
                          <span>{spec.nameVi}</span>
                        </label>
                      );
                    })}
                </div>
                <FieldError errorKey="extraSpecialties" message={errors.extraSpecialties} />
              </fieldset>
            )}

            {!isRevision && (
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor={verificationFieldDomId('bio')}
                  className="block text-xs font-semibold text-slate-700"
                >
                  Tiểu sử &amp; định hướng chuyên môn
                </label>
                <span
                  className={`text-[11px] tabular-nums ${
                    formBio.length > VERIFICATION_LIMITS.bioMax ? 'text-rose-600' : 'text-slate-400'
                  }`}
                >
                  {formBio.length}/{VERIFICATION_LIMITS.bioMax}
                </span>
              </div>
              <textarea
                {...fieldA11y('bio')}
                rows={3}
                maxLength={VERIFICATION_LIMITS.bioMax}
                disabled={isFormLocked}
                value={formBio}
                onChange={(e) => {
                  setFormBio(e.target.value);
                  clearFieldError('bio');
                }}
                onBlur={() => validateProfileOnBlur('bio')}
                placeholder="Giới thiệu quá trình công tác, kinh nghiệm khám chữa bệnh gia đình..."
                className={inputClass(Boolean(errors.bio))}
              />
              <FieldError errorKey="bio" message={errors.bio} />
            </div>
            )}
          </div>

          {/* Section 2: Bộ 3 chứng chỉ & văn bằng bắt buộc */}
          <div className="bg-white rounded-2xl p-6 sm:p-7 border border-slate-200/80 shadow-xs space-y-5">
            <div className="border-b border-slate-100 pb-3 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
                  <span className="material-symbols-outlined text-blue-600 text-lg">
                    verified_user
                  </span>
                  <span>2. Bộ 3 Chứng chỉ &amp; Văn bằng Bắt buộc (PDF, PNG, JPG ≤ 10MB)</span>
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Tải lên bản scan rõ nét kèm số hiệu, nơi cấp và ngày cấp cho cả 3 loại giấy tờ theo quy chuẩn. Mỗi giấy tờ có số hiệu riêng.
                </p>
              </div>
              <span className="text-xs font-semibold bg-slate-100 text-slate-700 px-3 py-1 rounded-full tabular-nums">
                Đã có tệp: {uploadedCount}/3
              </span>
            </div>

            <div className="space-y-4">
              {credentialDefs.map((def) => {
                const entry = credentialsForm[def.type];
                const fileCount = entry.existingFiles.length + entry.newFiles.length;
                const hasAnyFile = fileCount > 0;
                const targetKey = entry.id || def.type;
                const numberKey = `${def.type}.certificateNumber` as const;
                const issuerKey = `${def.type}.issuingAuthority` as const;
                const dateKey = `${def.type}.issueDate` as const;
                const fileKey = `${def.type}.file` as const;
                return (
                  <div
                    key={def.type}
                    className={`rounded-xl border p-4 sm:p-5 space-y-4 ${
                      hasAnyFile ? 'border-slate-200 bg-slate-50/40' : 'border-amber-200 bg-amber-50/30'
                    }`}
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2 border-b border-slate-200/70 pb-3">
                      <div>
                        <h3 className="text-sm font-bold text-slate-900">{def.label}</h3>
                        {!(hideDegreeDescription && def.type === 'DEGREE') && (
                          <p className="text-xs text-slate-500 mt-0.5">{def.description}</p>
                        )}
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        {entry.platformApproved ? (
                          <span className="px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-[11px] font-semibold">
                            Admin đã duyệt
                          </span>
                        ) : entry.facilityVerified ? (
                          <span className="px-2.5 py-0.5 rounded-full bg-indigo-50 text-indigo-700 border border-indigo-200 text-[11px] font-semibold">
                            CSYT đã xác thực
                          </span>
                        ) : null}

                        {entry.newFiles.length > 0 ? (
                          <span className="px-2.5 py-0.5 rounded-full bg-blue-50 text-blue-700 border border-blue-200 text-[11px] font-semibold">
                            Đã chọn {entry.newFiles.length} tệp mới
                          </span>
                        ) : entry.existingFiles.length > 0 ? (
                          <span className="px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-[11px] font-semibold">
                            Đã lưu trên hệ thống
                          </span>
                        ) : (
                          <span className="px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-800 text-[11px] font-semibold">
                            Chưa tải tệp
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                      <div className="space-y-1">
                        <label
                          htmlFor={verificationFieldDomId(numberKey)}
                          className="block text-xs font-semibold text-slate-700"
                        >
                          Số hiệu / Số quyết định <span className="text-rose-500">*</span>
                        </label>
                        <input
                          {...fieldA11y(numberKey)}
                          aria-label={`Số hiệu ${def.shortLabel}`}
                          type="text"
                          maxLength={VERIFICATION_LIMITS.certificateNumberMax}
                          autoComplete="off"
                          disabled={isFormLocked}
                          value={entry.certificateNumber}
                          onChange={(e) => {
                            updateCredentialField(def.type, { certificateNumber: e.target.value });
                            clearFieldError(numberKey);
                          }}
                          onBlur={() => validateCredentialOnBlur(def.type, 'certificateNumber')}
                          placeholder={CREDENTIAL_PLACEHOLDERS[def.type].number}
                          className={inputClass(Boolean(errors[numberKey]))}
                        />
                        <FieldError errorKey={numberKey} message={errors[numberKey]} />
                      </div>

                      <div className="space-y-1">
                        <label
                          htmlFor={verificationFieldDomId(issuerKey)}
                          className="block text-xs font-semibold text-slate-700"
                        >
                          Cơ quan / Nơi cấp <span className="text-rose-500">*</span>
                        </label>
                        <input
                          {...fieldA11y(issuerKey)}
                          aria-label={`Nơi cấp ${def.shortLabel}`}
                          type="text"
                          maxLength={VERIFICATION_LIMITS.issuerMax}
                          disabled={isFormLocked}
                          value={entry.issuingAuthority}
                          onChange={(e) => {
                            updateCredentialField(def.type, { issuingAuthority: e.target.value });
                            clearFieldError(issuerKey);
                          }}
                          onBlur={() => validateCredentialOnBlur(def.type, 'issuingAuthority')}
                          placeholder={CREDENTIAL_PLACEHOLDERS[def.type].issuer}
                          className={inputClass(Boolean(errors[issuerKey]))}
                        />
                        <FieldError errorKey={issuerKey} message={errors[issuerKey]} />
                      </div>

                      <div className="space-y-1">
                        <label
                          htmlFor={verificationFieldDomId(dateKey)}
                          className="block text-xs font-semibold text-slate-700"
                        >
                          Ngày cấp <span className="text-rose-500">*</span>
                        </label>
                        <div className="relative">
                          <input
                            {...fieldA11y(dateKey)}
                            aria-label={`Ngày cấp ${def.shortLabel}`}
                            type="text"
                            inputMode="numeric"
                            maxLength={10}
                            disabled={isFormLocked}
                            value={entry.issueDate}
                            onChange={(e) => {
                              updateCredentialField(def.type, {
                                issueDate: formatVnDateMask(e.target.value),
                              });
                              clearFieldError(dateKey);
                            }}
                            onBlur={(e) => {
                              // Bỏ qua khi người dùng chuyển sang nút mở lịch chọn ngày.
                              const next = e.relatedTarget as Node | null;
                              if (next && e.currentTarget.parentElement?.contains(next)) return;
                              validateCredentialOnBlur(def.type, 'issueDate');
                            }}
                            placeholder="dd/mm/yyyy"
                            className={inputClass(Boolean(errors[dateKey]), 'pr-10 tabular-nums')}
                          />
                          <VnDateCalendarPicker
                            valueIso={parseVnDateInputToIso(entry.issueDate)}
                            maxIso={getTodayInVietnamYmd()}
                            minYear={1950}
                            disabled={isFormLocked}
                            ariaLabel={`Chọn ngày cấp ${def.shortLabel} trên lịch`}
                            onSelectDate={(dmy) => {
                              updateCredentialField(def.type, { issueDate: dmy });
                              clearFieldError(dateKey);
                            }}
                          />
                        </div>
                        <FieldError errorKey={dateKey} message={errors[dateKey]} />
                      </div>
                    </div>

                    <div
                      id={verificationFieldDomId(fileKey)}
                      tabIndex={-1}
                      className={`rounded-2xl border p-4 space-y-3 outline-hidden ${
                        errors[fileKey] ? 'border-rose-300 bg-rose-50/30' : 'border-slate-200 bg-white/60'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <h4 className="text-xs sm:text-sm font-bold text-slate-900">
                            Tệp scan {def.shortLabel} <span className="text-rose-500">*</span>
                          </h4>
                          <p className="text-[11px] text-slate-500 mt-0.5">
                            Tối đa {MAX_FILES_PER_CREDENTIAL} tệp (PDF, PNG, JPG/JPEG), mỗi tệp ≤ 10MB.
                          </p>
                        </div>
                        <span className="shrink-0 rounded-full bg-slate-100 border border-slate-200 px-2 py-0.5 text-[11px] font-semibold text-slate-600 tabular-nums">
                          {fileCount}/{MAX_FILES_PER_CREDENTIAL}
                        </span>
                      </div>

                      {!isFormLocked && fileCount < MAX_FILES_PER_CREDENTIAL && (
                        <div
                          className={`border-2 border-dashed rounded-xl p-4 text-center bg-white transition-colors hover:border-blue-400 ${
                            errors[fileKey] ? 'border-rose-300' : 'border-slate-200'
                          }`}
                        >
                          <input
                            key={fileInputKeys[def.type]}
                            id={`${verificationFieldDomId(fileKey)}-input`}
                            aria-label={`Tệp scan ${def.shortLabel}`}
                            aria-invalid={Boolean(errors[fileKey])}
                            aria-describedby={errors[fileKey] ? `${verificationFieldDomId(fileKey)}-error` : undefined}
                            type="file"
                            multiple
                            accept=".pdf,.png,.jpg,.jpeg,application/pdf,image/png,image/jpeg"
                            onChange={(e) => handleFilesSelected(def.type, e.target.files, def.shortLabel)}
                            className="hidden"
                          />
                          <label
                            htmlFor={`${verificationFieldDomId(fileKey)}-input`}
                            className="cursor-pointer space-y-1.5 block"
                          >
                            <span className="material-symbols-outlined text-2xl text-primary">cloud_upload</span>
                            <div className="text-xs font-semibold text-slate-800">
                              Thêm tệp scan {def.shortLabel}
                            </div>
                            <p className="text-[11px] text-slate-400">
                              Chọn một hoặc nhiều tệp · còn {MAX_FILES_PER_CREDENTIAL - fileCount} chỗ trống
                            </p>
                          </label>
                        </div>
                      )}

                      <FieldError errorKey={fileKey} message={errors[fileKey]} />

                      <div className="space-y-2">
                        {entry.existingFiles.map((file) => {
                          const openingKey = `${entry.id || def.type}:${file.id}`;
                          return (
                            <div
                              key={file.id}
                              className="flex items-center justify-between gap-2 p-2.5 bg-white border border-slate-200 rounded-xl text-xs"
                            >
                              <div className="flex items-center gap-2 truncate">
                                <span className="material-symbols-outlined text-primary text-base">
                                  {isImageFile(file.fileName, file.mimeType) ? 'image' : 'picture_as_pdf'}
                                </span>
                                <span className="font-medium text-slate-800 truncate">{file.fileName}</span>
                                {file.size > 0 && (
                                  <span className="text-slate-400 shrink-0 tabular-nums">{formatFileSize(file.size)}</span>
                                )}
                                <span className="shrink-0 rounded bg-emerald-50 border border-emerald-200 px-1.5 text-[10px] font-semibold text-emerald-700">
                                  Đã nộp
                                </span>
                              </div>
                              <div className="flex items-center gap-2 shrink-0">
                                <button
                                  type="button"
                                  disabled={openingId === openingKey}
                                  onClick={() => void handlePreviewExistingFile(def.type, file, def.shortLabel)}
                                  className="text-xs font-semibold text-primary hover:underline cursor-pointer disabled:opacity-50"
                                >
                                  {openingId === openingKey ? 'Đang mở...' : 'Xem'}
                                </button>
                                {!isFormLocked && (
                                  <button
                                    type="button"
                                    onClick={() => handleRemoveExistingFile(def.type, file.id)}
                                    className="text-slate-400 hover:text-rose-600 p-0.5 transition-colors cursor-pointer"
                                    title="Xoá tệp đã nộp"
                                    aria-label={`Xoá tệp ${file.fileName} của ${def.shortLabel}`}
                                  >
                                    ✕
                                  </button>
                                )}
                              </div>
                            </div>
                          );
                        })}

                        {entry.newFiles.map((file, index) => (
                          <div
                            key={`${file.name}-${file.size}-${index}`}
                            className="flex items-center justify-between gap-2 p-2.5 bg-white border border-dashed border-slate-300 rounded-xl text-xs"
                          >
                            <div className="flex items-center gap-2 truncate">
                              <span className="material-symbols-outlined text-primary text-base">
                                {isImageFile(file.name, file.type) ? 'image' : 'picture_as_pdf'}
                              </span>
                              <span className="font-medium text-slate-800 truncate">{file.name}</span>
                              <span className="text-slate-400 shrink-0 tabular-nums">{formatFileSize(file.size)}</span>
                            </div>
                            <div className="flex items-center gap-2 shrink-0">
                              <button
                                type="button"
                                onClick={() => handlePreviewLocalFile(file, def.shortLabel)}
                                className="text-xs font-semibold text-primary hover:underline cursor-pointer"
                              >
                                Xem
                              </button>
                              {!isFormLocked && (
                                <button
                                  type="button"
                                  onClick={() => handleRemoveNewFile(def.type, index)}
                                  className="text-slate-400 hover:text-rose-600 p-0.5 transition-colors cursor-pointer"
                                  title="Bỏ tệp vừa chọn"
                                  aria-label={`Bỏ tệp ${file.name} của ${def.shortLabel}`}
                                >
                                  ✕
                                </button>
                              )}
                            </div>
                          </div>
                        ))}

                        {fileCount === 0 && (
                          <p className="text-xs text-slate-400 italic">Chưa có tệp nào.</p>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Submit Footer */}
          {!isFormLocked && (
            <div className="bg-white rounded-2xl p-5 border border-slate-200/80 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="text-xs text-slate-600 space-y-0.5">
                <p className="font-semibold text-slate-900">
                  {isRevision ? 'Gửi yêu cầu chỉnh sửa' : 'Xác nhận nộp hồ sơ thẩm định 2 cấp'}
                </p>
                <p>
                  Hồ sơ sẽ gửi trực tiếp tới {selectedHospital || 'Cơ sở Y tế'} để duyệt Cấp 1, sau đó chuyển Admin FamiDoc duyệt Cấp 2.
                </p>
              </div>

              <Button
                type="submit"
                disabled={isSubmitting}
                className="rounded-xl px-6 py-2.5 text-xs sm:text-sm font-bold shadow-sm cursor-pointer shrink-0"
              >
                {isSubmitting
                  ? 'Đang tải lên & nộp hồ sơ...'
                  : isRevision
                    ? 'Gửi yêu cầu duyệt'
                  : isSubmitted
                    ? 'Cập nhật & Gửi lại Thẩm định'
                    : 'Gửi Thẩm Định'}
              </Button>
            </div>
          )}
        </form>
      </main>

      <SubmissionConfirmDialog
        open={pendingPayload !== null}
        onOpenChange={(open) => {
          if (!open && !isSubmitting) setPendingPayload(null);
        }}
        title={isRevision ? 'Xác nhận gửi bản chỉnh sửa hồ sơ' : 'Xác nhận gửi hồ sơ chuyên môn thẩm định'}
        description="Vui lòng kiểm tra kỹ thông tin cá nhân và các chứng chỉ đính kèm trước khi gửi."
        summaryItems={
          pendingPayload
            ? [
                {
                  label: 'Bác sĩ',
                  value: formDoctorName.trim() || profile?.doctorName || '—',
                },
                {
                  label: 'Số CCHN',
                  value: credentialsForm.PRACTICE_LICENSE_CCHN.certificateNumber?.trim() || '—',
                },
                {
                  label: 'Chứng chỉ hành nghề (CCHN)',
                  value: `${
                    credentialsForm.PRACTICE_LICENSE_CCHN.existingFiles.length +
                    credentialsForm.PRACTICE_LICENSE_CCHN.newFiles.length
                  } tệp`,
                },
                {
                  label: 'Bằng cấp chuyên môn',
                  value: `${
                    credentialsForm.DEGREE.existingFiles.length +
                    credentialsForm.DEGREE.newFiles.length
                  } tệp`,
                },
                {
                  label: 'Chứng chỉ BS Gia đình',
                  value: `${
                    credentialsForm.FAMILY_MEDICINE_CERT.existingFiles.length +
                    credentialsForm.FAMILY_MEDICINE_CERT.newFiles.length
                  } tệp`,
                },
              ]
            : []
        }
        warningText={
          isRevision
            ? 'Bản chỉnh sửa sẽ được gửi tới Cơ sở y tế thẩm định trước khi áp dụng lên hồ sơ chính thức.'
            : 'Sau khi gửi, hồ sơ sẽ được khóa chỉnh sửa trong lúc chờ Cơ sở y tế và Admin thẩm định.'
        }
        attestationLabel="Tôi xác nhận thông tin cá nhân và các chứng chỉ hành nghề đính kèm là chính xác, hợp pháp và đồng ý gửi duyệt."
        confirmLabel={isRevision ? 'Xác nhận gửi chỉnh sửa' : 'Xác nhận gửi hồ sơ'}
        isSubmitting={isSubmitting}
        onConfirm={() => void executeConfirmSubmit()}
      />

      {previewDoc && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Xem lại ${previewDoc.title}`}
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs"
          onClick={closePreviewModal}
        >
          <div
            className="flex w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-3.5">
              <div className="min-w-0">
                <h3 className="truncate text-sm font-bold text-slate-900">{previewDoc.title}</h3>
                <p className="truncate text-xs text-slate-500">{previewDoc.fileName}</p>
              </div>
              <div className="flex items-center gap-2">
                <a
                  href={previewDoc.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  <span className="material-symbols-outlined text-sm">open_in_new</span>
                  <span>Mở tab mới</span>
                </a>
                <a
                  href={previewDoc.url}
                  download={previewDoc.fileName}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  <span className="material-symbols-outlined text-sm">download</span>
                  <span>Tải xuống</span>
                </a>
                <button
                  type="button"
                  onClick={closePreviewModal}
                  aria-label="Đóng xem trước"
                  className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 cursor-pointer"
                >
                  <span>Đóng</span>
                </button>
              </div>
            </div>
            <div className="bg-slate-100 p-4">
              {previewDoc.isImage ? (
                <div className="flex max-h-[75vh] items-center justify-center overflow-auto">
                  <img
                    src={previewDoc.url}
                    alt={previewDoc.title}
                    className="max-h-[72vh] w-auto rounded-lg object-contain shadow-xs"
                  />
                </div>
              ) : (
                <iframe
                  src={previewDoc.url}
                  title={previewDoc.title}
                  className="h-[75vh] w-full rounded-xl border border-slate-200 bg-white"
                />
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
