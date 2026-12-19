'use client';

import React, { useState, useEffect, useMemo, useRef } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { facilitiesApi, type AdminFacilityItem, type FacilityLegalDocumentItem } from '@/lib/api/facilities.api';
import { FACILITY_GATE_REFRESH_EVENT } from '@/components/layout/facility-verification-gate';
import { extractErrorMessage } from '@/lib/api';
import { getTodayInVietnamYmd } from '@/lib/date-vn';
import { VnDateCalendarPicker } from '@/components/ui/vn-date-calendar-picker';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import {
  LEGAL_LIMITS,
  firstErrorField,
  legalFieldDomId,
  mapLegalProfileApiError,
  normalizeLegalProfile,
  validateLegalProfile,
  type LegalProfileField,
  type LegalProfileFormValues,
} from '../utils/legal-profile-validation';
import { FacilityAreaFields } from '@/components/shared/facility-area-fields';
import { SubmissionConfirmDialog } from '@/components/shared/submission-confirm-dialog';
import { composeFacilityAddress, facilityStreetAddress, validateFacilityArea } from '@/lib/utils/facility-address';

function formatIsoDateToVnDisplay(raw: string): string {
  const trimmed = raw.trim();
  const ymdMatch = /^(\d{4})-(\d{2})-(\d{2})/.exec(trimmed);
  if (ymdMatch) {
    return `${ymdMatch[3]}/${ymdMatch[2]}/${ymdMatch[1]}`;
  }
  const parsed = new Date(trimmed);
  if (!Number.isNaN(parsed.getTime())) {
    const iso = parsed.toISOString().slice(0, 10);
    const [year, month, day] = iso.split('-');
    return `${day}/${month}/${year}`;
  }
  return trimmed;
}

function formatVnDateMask(raw: string): string {
  const digits = raw.replace(/\D/g, '').slice(0, 8);
  if (digits.length <= 2) return digits;
  if (digits.length <= 4) return `${digits.slice(0, 2)}/${digits.slice(2)}`;
  return `${digits.slice(0, 2)}/${digits.slice(2, 4)}/${digits.slice(4)}`;
}

function parseVnDateInputToIso(raw: string): string | null {
  const trimmed = raw.trim();
  const dmyMatch = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(trimmed);
  if (dmyMatch) {
    const day = Number(dmyMatch[1]);
    const month = Number(dmyMatch[2]);
    const year = Number(dmyMatch[3]);
    if (year < 1900 || month < 1 || month > 12 || day < 1 || day > 31) {
      return null;
    }
    const utcDate = new Date(Date.UTC(year, month - 1, day));
    if (
      utcDate.getUTCFullYear() !== year ||
      utcDate.getUTCMonth() !== month - 1 ||
      utcDate.getUTCDate() !== day
    ) {
      return null;
    }
    return `${dmyMatch[3]}-${dmyMatch[2]}-${dmyMatch[1]}`;
  }
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    return trimmed;
  }
  return null;
}


import { useVietQrBanks } from '@/hooks/use-vietqr-banks';
import {
  buildVietQrQuickLinkUrl,
  formatFacilityBankName,
  hasNonAsciiCharacters,
  normalizeVietQrAccountHolder,
  resolveBankByInput,
  resolveVietQrBankId,
} from '@/lib/vietqr';
import { BankSelectorCombobox, VietQrPreviewCard } from '@/components/shared';
import { AvatarUploadField } from '@/components/shared/avatar-upload-field';
import { extractInvalidParams } from '@/lib/api/error-handler';
import { FacilityBasicProfilePanel } from '@/features/profile-revision/components/basic-profile-panels';
import { FacilityRevisionForm } from '@/features/profile-revision/components/facility-revision-form';
import { OwnRevisionSection } from '@/features/profile-revision/components/own-revision-section';

export function FacilityLegalView() {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [facility, setFacility] = useState<AdminFacilityItem | null>(null);

  // Form states
  const [facilityName, setFacilityName] = useState('');
  const [representativeName, setRepresentativeName] = useState('');
  const [licenseNumber, setLicenseNumber] = useState('');
  const [taxCode, setTaxCode] = useState('');
  const [address, setAddress] = useState('');
  const [area, setArea] = useState({ provinceName: '', wardName: '' });
  const [hotline, setHotline] = useState('');
  const [bankName, setBankName] = useState('');
  const [bankBin, setBankBin] = useState('');
  const [bankCode, setBankCode] = useState('');
  const [bankAccountNumber, setBankAccountNumber] = useState('');
  const [bankAccountHolder, setBankAccountHolder] = useState('');
  const { banks, isLoading: isLoadingBanks } = useVietQrBanks();
  const [licenseIssuer, setLicenseIssuer] = useState('');
  const [licenseDate, setLicenseDate] = useState('');
  const [operatingDocs, setOperatingDocs] = useState<FacilityLegalDocumentItem[]>([]);
  const [businessDocs, setBusinessDocs] = useState<FacilityLegalDocumentItem[]>([]);
  const [newOperatingFiles, setNewOperatingFiles] = useState<File[]>([]);
  const [newBusinessFiles, setNewBusinessFiles] = useState<File[]>([]);
  const MAX_LEGAL_FILES_PER_TYPE = 5;

  const [errors, setErrors] = useState<Record<string, string>>({});
  const [noChangeError, setNoChangeError] = useState<string | null>(null);
  const initialDocsRef = useRef<{ operatingIds: string[]; businessIds: string[] } | null>(null);
  const [avatarFile, setAvatarFile] = useState<File | null>(null);
  const [avatarError, setAvatarError] = useState<string | undefined>();
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [pendingSubmission, setPendingSubmission] = useState<
    Parameters<typeof facilitiesApi.updateLegalProfile>[0] | null
  >(null);
  const [pendingDeleteDoc, setPendingDeleteDoc] = useState<{
    docType: 'operating' | 'business';
    doc: FacilityLegalDocumentItem;
  } | null>(null);
  const [isDeletingDoc, setIsDeletingDoc] = useState(false);
  const [previewDoc, setPreviewDoc] = useState<{
    title: string;
    fileName: string;
    url: string;
    isImage: boolean;
  } | null>(null);
  const [isLoadingPreview, setIsLoadingPreview] = useState<'operating' | 'business' | null>(null);
  const previewUrlRef = useRef<string | null>(null);

  useEffect(() => {
    return () => {
      if (previewUrlRef.current) {
        URL.revokeObjectURL(previewUrlRef.current);
        previewUrlRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    let isMounted = true;
    facilitiesApi
      .getMyFacilityProfile()
      .then((data) => {
        if (!isMounted) return;
        if (data) {
          setFacility(data);
          setFacilityName(data.facilityName || '');
          setRepresentativeName(data.representativeName || '');
          setLicenseNumber(data.operatingLicense || '');
          setTaxCode(data.taxCode || '');
          setAddress(data.address && data.address !== 'Chưa cập nhật địa chỉ' ? facilityStreetAddress(data) : '');
          setArea({ provinceName: data.provinceName || '', wardName: data.wardName || '' });
          setBankName(data.bankName || '');
          setBankBin(data.bankBin || '');
          setBankCode(data.bankCode || '');
          setBankAccountNumber(data.bankAccount || '');
          setBankAccountHolder(data.bankAccountHolder || '');
          if (data.licenseIssuer) setLicenseIssuer(data.licenseIssuer);
          if (data.licenseDate) {
            setLicenseDate(formatIsoDateToVnDisplay(data.licenseDate));
          }
          if (data.phone) setHotline(data.phone);
        }
      })
      .catch((err) => {
        console.warn('Lỗi khi tải hồ sơ cơ sở y tế:', err);
      })
      .finally(() => {
        if (isMounted) setLoading(false);
      });

    facilitiesApi
      .getMyLegalDocuments()
      .then((docs) => {
        if (!isMounted) return;
        setOperatingDocs(docs.operating);
        setBusinessDocs(docs.business);
        initialDocsRef.current = {
          operatingIds: docs.operating.map((d) => d.id).sort(),
          businessIds: docs.business.map((d) => d.id).sort(),
        };
      })
      .catch(() => {
        // Không chặn form nếu API danh sách tệp lỗi; người dùng vẫn thêm tệp mới được.
      });

    return () => {
      isMounted = false;
    };
  }, []);

  const MAX_FILE_SIZE_BYTES = 10 * 1024 * 1024;
  const ALLOWED_EXTENSIONS = ['.pdf', '.png', '.jpg', '.jpeg'];

  const handleSelectLegalFile = (
    docType: 'operating' | 'business',
    e: React.ChangeEvent<HTMLInputElement>,
  ) => {
    const selected = Array.from(e.target.files ?? []);
    e.target.value = '';
    if (selected.length === 0) return;

    const currentDocs = docType === 'operating' ? operatingDocs : businessDocs;
    const currentNew =
      docType === 'operating' ? newOperatingFiles : newBusinessFiles;
    const remaining = Math.max(
      0,
      MAX_LEGAL_FILES_PER_TYPE - currentDocs.length - currentNew.length,
    );
    if (remaining === 0) {
      toast.error(`Mỗi loại chỉ được tối đa ${MAX_LEGAL_FILES_PER_TYPE} tệp.`);
      return;
    }

    const accepted: File[] = [];
    for (const file of selected) {
      if (accepted.length >= remaining) {
        toast.error(
          `Chỉ còn ${remaining} vị trí trống cho loại tệp này (tối đa ${MAX_LEGAL_FILES_PER_TYPE}).`,
        );
        break;
      }
      const lower = file.name.toLowerCase();
      if (!ALLOWED_EXTENSIONS.some((ext) => lower.endsWith(ext))) {
        toast.error(
          `"${file.name}" không đúng định dạng PDF, PNG hoặc JPG/JPEG.`,
        );
        continue;
      }
      if (file.size > MAX_FILE_SIZE_BYTES) {
        toast.error(`Tệp "${file.name}" vượt quá giới hạn tối đa 10MB.`);
        continue;
      }
      accepted.push(file);
    }
    if (accepted.length === 0) return;

    if (docType === 'operating') {
      setNewOperatingFiles((prev) => [...prev, ...accepted]);
    } else {
      setNewBusinessFiles((prev) => [...prev, ...accepted]);
    }
    setNoChangeError(null);
    setErrors((prev) => {
      const next = { ...prev };
      delete next[`${docType}LicenseFile`];
      return next;
    });
    toast.success(`Đã thêm ${accepted.length} tệp.`);
  };

  const handleRemoveNewFile = (
    docType: 'operating' | 'business',
    index: number,
  ) => {
    if (docType === 'operating') {
      setNewOperatingFiles((prev) => prev.filter((_, i) => i !== index));
    } else {
      setNewBusinessFiles((prev) => prev.filter((_, i) => i !== index));
    }
  };

  const handleRemoveExistingDoc = (
    docType: 'operating' | 'business',
    doc: FacilityLegalDocumentItem,
  ) => {
    setPendingDeleteDoc({ docType, doc });
  };

  const confirmRemoveExistingDoc = async () => {
    if (!pendingDeleteDoc) return;
    const { docType, doc } = pendingDeleteDoc;
    setIsDeletingDoc(true);
    try {
      await facilitiesApi.deleteMyLegalDocument(doc.id);
      if (docType === 'operating') {
        setOperatingDocs((prev) => prev.filter((item) => item.id !== doc.id));
      } else {
        setBusinessDocs((prev) => prev.filter((item) => item.id !== doc.id));
      }
      setNoChangeError(null);
      toast.success('Đã xoá tệp scan.');
      setPendingDeleteDoc(null);
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Không thể xoá tệp scan.'));
    } finally {
      setIsDeletingDoc(false);
    }
  };

  const closePreviewModal = () => {
    if (previewUrlRef.current) {
      URL.revokeObjectURL(previewUrlRef.current);
      previewUrlRef.current = null;
    }
    setPreviewDoc(null);
  };

  const handlePreviewLocalFile = (
    file: File,
    title: string,
  ) => {
    if (previewUrlRef.current) {
      URL.revokeObjectURL(previewUrlRef.current);
    }
    const url = URL.createObjectURL(file);
    previewUrlRef.current = url;
    const isImage =
      file.type.startsWith('image/') || /\.(png|jpe?g)$/i.test(file.name);
    setPreviewDoc({ title, fileName: file.name, url, isImage });
  };

  const handlePreviewExistingDoc = async (
    doc: FacilityLegalDocumentItem,
    fallbackName: string,
    docType: 'operating' | 'business',
  ) => {
    setIsLoadingPreview(docType);
    try {
      const url = await facilitiesApi.fetchLegalDocumentBlobUrlFromPath(
        doc.fileUrl,
      );
      if (previewUrlRef.current) {
        URL.revokeObjectURL(previewUrlRef.current);
      }
      previewUrlRef.current = url;
      setPreviewDoc({
        title: fallbackName,
        fileName: doc.fileName,
        url,
        isImage: doc.mimeType.startsWith('image/'),
      });
    } catch (err) {
      toast.error(
        extractErrorMessage(err, 'Không thể tải tài liệu pháp lý hiện có.'),
      );
    } finally {
      setIsLoadingPreview(null);
    }
  };

  const clearFieldError = (field: string) => {
    setNoChangeError(null);
    setErrors((prev) => {
      if (!(field in prev)) return prev;
      const next = { ...prev };
      delete next[field];
      return next;
    });
  };

  /** Cuộn tới & focus trường lỗi đầu tiên để người dùng thấy ngay lỗi khi bấm gửi. */
  const focusFirstError = (fieldErrors: Partial<Record<LegalProfileField, string>>) => {
    const field = firstErrorField(fieldErrors);
    if (!field || typeof document === 'undefined') return;
    const run = () => {
      const el = document.getElementById(legalFieldDomId(field));
      if (!el) return;
      el.scrollIntoView?.({ behavior: 'smooth', block: 'center' });
      const focusTarget =
        el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement
          ? el
          : el.querySelector<HTMLElement>('input, button, textarea');
      focusTarget?.focus?.({ preventScroll: true });
    };
    if (typeof window !== 'undefined' && window.requestAnimationFrame) {
      window.requestAnimationFrame(run);
    } else {
      run();
    }
  };

  const buildFormValues = (
    overrides: Partial<LegalProfileFormValues> = {},
  ): LegalProfileFormValues => ({
    facilityName,
    representativeName,
    licenseNumber,
    licenseIssuer,
    licenseDateIso: parseVnDateInputToIso(licenseDate),
    licenseDateRaw: licenseDate,
    todayIso: getTodayInVietnamYmd(),
    taxCode,
    hotline,
    address,
    bankName,
    bankAccountNumber,
    bankAccountHolder,
    operatingFileCount: operatingDocs.length + newOperatingFiles.length,
    businessFileCount: businessDocs.length + newBusinessFiles.length,
    ...overrides,
  });

  /**
   * Validate đúng 1 trường khi người dùng rời khỏi ô (blur), dùng chung bộ quy tắc
   * với lúc bấm gửi để thông báo lỗi luôn nhất quán.
   */
  const validateFieldOnBlur = (
    field: LegalProfileField,
    overrides: Partial<LegalProfileFormValues> = {},
  ) => {
    if (isFormLocked) return;
    const message = validateLegalProfile(buildFormValues(overrides))[field];
    setErrors((prev) => {
      if (message) {
        return prev[field] === message ? prev : { ...prev, [field]: message };
      }
      if (!(field in prev)) return prev;
      const next = { ...prev };
      delete next[field];
      return next;
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const formValues = buildFormValues();
    const normalized = normalizeLegalProfile(formValues);
    const addressChanged = normalized.address !== (facility ? facilityStreetAddress(facility) : '');
    const areaChanged =
      area.provinceName !== (facility?.provinceName || '') || area.wardName !== (facility?.wardName || '');
    const newErrors = {
      ...validateLegalProfile(formValues),
      ...validateFacilityArea(area, addressChanged || areaChanged),
    };

    const missingAvatar = !avatarFile && !facility?.avatarUrl;
    setAvatarError(
      missingAvatar ? 'Vui lòng tải lên ảnh đại diện trước khi nộp hồ sơ.' : undefined,
    );

    if (Object.keys(newErrors).length > 0) {
      setErrors(newErrors as Record<string, string>);
      focusFirstError(newErrors);
      return;
    }
    if (missingAvatar) {
      toast.error('Vui lòng tải lên ảnh đại diện trước khi nộp hồ sơ.');
      document.getElementById('avatar-input')?.focus();
      return;
    }

    const cleanFacilityName = normalized.facilityName;
    const cleanRepresentativeName = normalized.representativeName;
    const cleanLicenseNumber = normalized.licenseNumber;
    const cleanLicenseIssuer = normalized.licenseIssuer;
    const cleanLicenseDate = normalized.licenseDate;
    const cleanTax = normalized.taxCode;
    const cleanHotline = normalized.hotline;
    const cleanAddress = normalized.address;
    const cleanBankName = normalized.bankName;
    const cleanBankAccount = normalized.bankAccountNumber;
    const cleanHolder = normalized.bankAccountHolder;
    setFacilityName(cleanFacilityName);
    setRepresentativeName(cleanRepresentativeName);
    setLicenseNumber(cleanLicenseNumber);
    setLicenseIssuer(cleanLicenseIssuer);
    setTaxCode(cleanTax);
    setAddress(cleanAddress);

    setErrors({});

    const resolvedBank = resolveBankByInput(banks, {
      bankBin,
      bankCode,
      bankName: cleanBankName,
    });
    const resolvedBin = bankBin.trim() || resolvedBank?.bin || '';
    const resolvedCode = bankCode.trim() || resolvedBank?.code || '';

    if (isRejected && facility) {
      const snapshot = facility.legalRejectedSnapshot;
      const hasNewMedia =
        Boolean(avatarFile) ||
        newOperatingFiles.length > 0 ||
        newBusinessFiles.length > 0;

      const currentOperatingIds = operatingDocs.map((d) => d.id).sort();
      const currentBusinessIds = businessDocs.map((d) => d.id).sort();
      const baselineOperatingIds = snapshot
        ? snapshot.operatingDocs.map((d) => d.id).sort()
        : (initialDocsRef.current?.operatingIds ?? currentOperatingIds);
      const baselineBusinessIds = snapshot
        ? snapshot.businessDocs.map((d) => d.id).sort()
        : (initialDocsRef.current?.businessIds ?? currentBusinessIds);

      const docsChanged =
        currentOperatingIds.length !== baselineOperatingIds.length ||
        currentOperatingIds.some((id, idx) => id !== baselineOperatingIds[idx]) ||
        currentBusinessIds.length !== baselineBusinessIds.length ||
        currentBusinessIds.some((id, idx) => id !== baselineBusinessIds[idx]);

      const baselineDateIso = snapshot
        ? (snapshot.licenseDate ?? '')
        : facility.licenseDate
          ? (parseVnDateInputToIso(formatIsoDateToVnDisplay(facility.licenseDate)) ?? '')
          : '';
      const fullSubmittedAddress =
        area.wardName && area.provinceName
          ? composeFacilityAddress(cleanAddress, area.wardName, area.provinceName)
          : cleanAddress;

      const fieldsMatch = snapshot
        ? snapshot.facilityName === cleanFacilityName &&
          snapshot.representativeName === cleanRepresentativeName &&
          snapshot.licenseNumber === cleanLicenseNumber &&
          snapshot.licenseIssuer === cleanLicenseIssuer &&
          baselineDateIso === cleanLicenseDate &&
          snapshot.taxCode === cleanTax &&
          snapshot.hotline === cleanHotline &&
          snapshot.address === fullSubmittedAddress &&
          (snapshot.provinceName ?? '') === area.provinceName &&
          (snapshot.wardName ?? '') === area.wardName &&
          snapshot.bankName === cleanBankName &&
          (snapshot.bankBin ?? '') === resolvedBin &&
          (snapshot.bankCode ?? '').toUpperCase() === resolvedCode.toUpperCase() &&
          snapshot.bankAccountNumber === cleanBankAccount &&
          snapshot.bankAccountHolder === cleanHolder
        : (facility.facilityName ?? '').trim() === cleanFacilityName &&
          (facility.representativeName ?? '').trim() === cleanRepresentativeName &&
          (facility.operatingLicense ?? '').trim() === cleanLicenseNumber &&
          (facility.licenseIssuer ?? '').trim() === cleanLicenseIssuer &&
          baselineDateIso === cleanLicenseDate &&
          (facility.taxCode ?? '').trim() === cleanTax &&
          (facility.phone ?? '').trim() === cleanHotline &&
          (facility.address ?? '').trim() === fullSubmittedAddress &&
          (facility.provinceName ?? '') === area.provinceName &&
          (facility.wardName ?? '') === area.wardName &&
          (facility.bankName ?? '').trim() === cleanBankName &&
          (facility.bankBin ?? '') === resolvedBin &&
          (facility.bankCode ?? '').toUpperCase() === resolvedCode.toUpperCase() &&
          (facility.bankAccount ?? '').trim() === cleanBankAccount &&
          (facility.bankAccountHolder ?? '').trim() === cleanHolder;

      if (!hasNewMedia && !docsChanged && fieldsMatch) {
        const msg =
          'Hồ sơ pháp lý chưa có thay đổi nào so với lần bị từ chối trước. Vui lòng cập nhật ít nhất một thông tin, tệp đính kèm hoặc ảnh đại diện trước khi nộp lại.';
        setNoChangeError(msg);
        toast.error(msg);
        return;
      }
    }

    setNoChangeError(null);

    const submittedData = {
      facilityName: cleanFacilityName,
      representativeName: cleanRepresentativeName,
      licenseNumber: cleanLicenseNumber,
      taxCode: cleanTax,
      hotline: cleanHotline,
      bankName: cleanBankName,
      ...(resolvedBin ? { bankBin: resolvedBin } : {}),
      ...(resolvedCode ? { bankCode: resolvedCode } : {}),
      bankAccountNumber: cleanBankAccount,
      bankAccountHolder: cleanHolder,
      address: cleanAddress,
      ...(area.provinceName && area.wardName ? area : {}),
      licenseIssuer: cleanLicenseIssuer,
      licenseDate: cleanLicenseDate,
      operatingLicenseFiles: newOperatingFiles,
      businessLicenseFiles: newBusinessFiles,
      ...(avatarFile ? { avatarFile } : {}),
    };

    setPendingSubmission(submittedData);
  };

  const executeConfirmSubmit = async () => {
    if (!pendingSubmission) return;
    const submittedData = pendingSubmission;
    const cleanBankAccount = submittedData.bankAccountNumber;
    const cleanHolder = submittedData.bankAccountHolder;
    setIsSubmitting(true);

    try {
      const updatedRes = await facilitiesApi.updateLegalProfile(submittedData);
      setPendingSubmission(null);
      const existing = facility;
      const hasNormalizedFacility =
        Boolean(updatedRes) &&
        typeof updatedRes === 'object' &&
        'onboardingStatus' in updatedRes &&
        Boolean(updatedRes.id);

      const updatedFacility: AdminFacilityItem = hasNormalizedFacility
        ? {
          ...existing,
          ...updatedRes,
        }
        : {
          id: existing?.id || updatedRes?.id || 'fac-me',
          facilityName: submittedData.facilityName || existing?.facilityName || 'Cơ sở Y tế Đối tác',
          representativeName: existing?.representativeName || 'Đại diện cơ sở y tế',
          email: existing?.email || '',
          createdAt: existing?.createdAt || new Date().toISOString(),
          phone: submittedData.hotline,
          address: composeFacilityAddress(submittedData.address, area.wardName, area.provinceName),
          provinceName: area.provinceName || null,
          wardName: area.wardName || null,
          onboardingStatus: 'LEGAL_SUBMITTED',
          status: 'PENDING',
          legalRejectionReason: null,
          hasLegalDocument: true,
          hasOperatingLicense: true,
          hasBusinessLicense: true,
          taxCode: submittedData.taxCode,
          operatingLicense: submittedData.licenseNumber,
          licenseIssuer: submittedData.licenseIssuer,
          licenseDate: submittedData.licenseDate,
          bankName: submittedData.bankName,
          bankBin: submittedData.bankBin,
          bankCode: submittedData.bankCode,
          bankAccount: submittedData.bankAccountNumber,
          bankAccountHolder: submittedData.bankAccountHolder,
        };

      setFacility(updatedFacility);
      setBankAccountNumber(cleanBankAccount);
      setBankAccountHolder(cleanHolder);
      setNewOperatingFiles([]);
      setNewBusinessFiles([]);
      void facilitiesApi
        .getMyLegalDocuments()
        .then((docs) => {
          setOperatingDocs(docs.operating);
          setBusinessDocs(docs.business);
        })
        .catch(() => undefined);
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new Event(FACILITY_GATE_REFRESH_EVENT));
      }
      toast.success(
        'Nộp hồ sơ pháp lý chuyên sâu thành công! Hồ sơ đã được chuyển tới Quản Trị Viên để thẩm định.'
      );
      router.replace('/facility');
    } catch (err) {
      setPendingSubmission(null);
      console.warn('Lỗi nộp hồ sơ pháp lý CSYT:', err);
      const message = extractErrorMessage(err, 'Không thể nộp hồ sơ pháp lý lên máy chủ.');
      const invalidParams = extractInvalidParams(err);
      setAvatarError(invalidParams.avatar);
      const fieldErrors = {
        ...mapLegalProfileApiError(err, message),
        ...(invalidParams.provinceName ? { provinceName: invalidParams.provinceName } : {}),
        ...(invalidParams.wardName ? { wardName: invalidParams.wardName } : {}),
      };
      if (Object.keys(fieldErrors).length > 0) {
        setErrors(fieldErrors as Record<string, string>);
        focusFirstError(fieldErrors);
      } else if (message.includes('chưa có thay đổi nào')) {
        setNoChangeError(message);
      }
      toast.error(message);
    } finally {
      setIsSubmitting(false);
    }
  };

  const isVerifiedActive = facility?.onboardingStatus === 'ACTIVE' || facility?.status === 'ACTIVE';
  const isWaitingReview = facility?.onboardingStatus === 'LEGAL_SUBMITTED';
  const isRejected = facility?.onboardingStatus === 'REJECTED';
  const isFormLocked = isVerifiedActive || isWaitingReview;

  const selectedBank = useMemo(
    () =>
      resolveBankByInput(banks, {
        bankBin,
        bankCode,
        bankName,
      }) ?? null,
    [banks, bankBin, bankCode, bankName],
  );

  const previewBankId = useMemo(
    () =>
      resolveVietQrBankId(banks, {
        bankBin: selectedBank?.bin || bankBin,
        bankCode: selectedBank?.code || bankCode,
        bankName,
      }),
    [banks, selectedBank, bankBin, bankCode, bankName],
  );

  const [debouncedQrInput, setDebouncedQrInput] = useState({
    bankId: previewBankId,
    accountNumber: bankAccountNumber,
    accountHolder: bankAccountHolder,
  });

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedQrInput({
        bankId: previewBankId,
        accountNumber: bankAccountNumber,
        accountHolder: bankAccountHolder,
      });
    }, 500);
    return () => clearTimeout(timer);
  }, [previewBankId, bankAccountNumber, bankAccountHolder]);

  const previewQrUrl = useMemo(
    () =>
      buildVietQrQuickLinkUrl({
        bankId: debouncedQrInput.bankId,
        accountNumber: debouncedQrInput.accountNumber,
        accountName: debouncedQrInput.accountHolder,
        template: 'compact2',
      }),
    [debouncedQrInput],
  );

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-50 flex flex-col items-center justify-center p-8">
        <div className="w-9 h-9 border-3 border-primary/20 border-t-primary rounded-full animate-spin" />
        <span className="text-xs font-medium text-slate-500 mt-3">Đang tải hồ sơ pháp lý cơ sở y tế...</span>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 font-sans antialiased">
      <main className="max-w-6xl mx-auto py-6 sm:py-8 px-4 sm:px-6 lg:px-8 space-y-6">
        {/* Header Title Banner */}
        <div className="bg-white rounded-2xl p-6 sm:p-7 border border-slate-200/80 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">
                Hồ Sơ Pháp Lý &amp; Giấy Phép Hoạt Động
              </h1>
              {isVerifiedActive ? (
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                  Đã thẩm định
                </span>
              ) : isWaitingReview ? (
                <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full text-xs font-bold bg-indigo-50 text-indigo-700 border border-indigo-200">
                  <span className="w-1.5 h-1.5 rounded-full bg-indigo-500 animate-pulse" />
                  Đã nộp hồ sơ · Chờ Admin đối soát CSDL Quốc gia
                </span>
              ) : isRejected ? (
                <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full text-xs font-bold bg-rose-50 text-rose-700 border border-rose-200">
                  Cần bổ sung / Từ chối
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full text-xs font-bold bg-amber-50 text-amber-800 border border-amber-200">
                  Chờ nộp hồ sơ pháp lý
                </span>
              )}
            </div>
            <p className="text-xs sm:text-sm text-slate-500">
              Cơ sở Y tế: <span className="font-semibold text-slate-800">{facility?.facilityName}</span>
            </p>
          </div>
        </div>

        {/* Warning / Status Banners */}
        {isVerifiedActive && (
          <div className="p-4 bg-emerald-50/80 border border-emerald-200 rounded-xl text-xs sm:text-sm text-emerald-950 flex items-start gap-3 shadow-2xs">
            <span className="material-symbols-outlined text-xl text-emerald-600 shrink-0 mt-0.5">verified_user</span>
            <div className="space-y-1">
              <p className="font-bold text-emerald-950">
                Hồ sơ pháp lý đã được thẩm định và khóa chỉnh sửa
              </p>
              <p className="text-emerald-900 text-xs leading-relaxed">
                Hồ sơ đã được khóa chỉnh sửa sau khi thẩm định. Cần thay đổi thì dùng mục &quot;Yêu cầu chỉnh sửa hồ sơ&quot; bên dưới để gửi Admin duyệt.
              </p>
            </div>
          </div>
        )}

        {isWaitingReview && (
          <div className="p-4 bg-indigo-50 border border-indigo-200 rounded-xl text-xs sm:text-sm text-indigo-900 flex items-start gap-3 shadow-2xs">
            <span className="material-symbols-outlined text-xl text-indigo-600 shrink-0 mt-0.5">hourglass_top</span>
            <div className="space-y-1">
              <p className="font-bold text-indigo-950">
                Hồ sơ pháp lý đã nộp thành công và đang chờ Quản trị viên đối soát CSDL Quốc gia
              </p>
              <p className="text-indigo-800 text-xs leading-relaxed">
                Hệ thống đang tiến hành hậu kiểm thông tin Giấy phép hoạt động và Người đại diện pháp luật theo Nghị định 96/2023/NĐ-CP. Thời gian thẩm định tiêu chuẩn: 24 - 48 giờ làm việc. Bạn sẽ nhận được thông báo kích hoạt ngay khi hồ sơ được duyệt.
              </p>
            </div>
          </div>
        )}

        {isRejected && (
          <div className="p-4 bg-rose-50 border border-rose-200 rounded-xl text-xs sm:text-sm text-rose-900 space-y-1">
            <div className="flex items-center gap-2 font-bold text-rose-800">
              <span className="material-symbols-outlined text-base">warning</span>
              <span>Hồ sơ pháp lý bị từ chối / Yêu cầu bổ sung từ Quản trị viên:</span>
            </div>
            <p className="pl-6 text-rose-900 font-medium">
              {facility?.legalRejectionReason ||
                'Hồ sơ giấy phép hoạt động hoặc mã số thuế chưa khớp với Giấy phép kinh doanh. Vui lòng cập nhật lại thông tin chính xác và đính kèm file scan rõ nét để Admin thẩm định lại.'}
            </p>
          </div>
        )}

        {isVerifiedActive && facility && (
          <FacilityBasicProfilePanel
            facilityName={facility.facilityName}
            avatarUrl={facility.avatarUrl}
            hotline={facility.phone}
            contactEmail={facility.contactEmail}
            onChanged={(patch) => {
              if (patch.hotline) setHotline(patch.hotline);
              setFacility((prev) =>
                prev
                  ? { ...prev, ...patch, ...(patch.hotline ? { phone: patch.hotline } : {}) }
                  : prev,
              );
            }}
          />
        )}

        {isVerifiedActive && facility && (
          <OwnRevisionSection
            owner="facilities"
            description="Thông tin pháp lý, giấy phép và tài khoản ngân hàng cần Admin duyệt. Cơ sở vẫn hoạt động bình thường trong lúc chờ."
            renderForm={(onSubmitted) => (
              <FacilityRevisionForm facility={facility} onSubmitted={onSubmitted} />
            )}
          />
        )}

        {/* Form chính */}
        <form onSubmit={handleSubmit} className="space-y-6">
          {!isVerifiedActive && (
            <div className="bg-white rounded-2xl p-6 border border-slate-200/80 shadow-xs">
              <AvatarUploadField
                currentUrl={facility?.avatarUrl}
                name={facility?.facilityName}
                file={avatarFile}
                onSelect={(file) => {
                  setAvatarFile(file);
                  setNoChangeError(null);
                  if (file) setAvatarError(undefined);
                }}
                error={avatarError}
                required
                disabled={isWaitingReview}
              />
            </div>
          )}

          {/* Nhóm 1: Thông tin pháp lý hành nghề & Giấy phép */}
          <div className="bg-white rounded-2xl p-6 sm:p-7 border border-slate-200/80 shadow-xs space-y-5">
            <div className="border-b border-slate-100 pb-3 flex items-center justify-between">
              <div>
                <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
                  <span className="material-symbols-outlined text-primary text-lg">policy</span>
                  <span>1. Giấy Phép Hoạt Động Khám Bệnh, Chữa Bệnh &amp; Thuế</span>
                </h2>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-5">
              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-slate-700">
                  Tên Cơ Sở Y Tế <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  id={legalFieldDomId('facilityName')}
                  onBlur={() => validateFieldOnBlur('facilityName')}
                  aria-invalid={Boolean(errors.facilityName)}
                  maxLength={LEGAL_LIMITS.facilityNameMax}
                  disabled={isFormLocked}
                  value={facilityName}
                  onChange={(e) => {
                    setFacilityName(e.target.value.replace(/\s{2,}/g, ' '));
                    clearFieldError('facilityName');
                  }}
                  className={`w-full px-3.5 py-2.5 rounded-xl border text-xs sm:text-sm text-slate-800 focus:outline-hidden focus:ring-2 focus:ring-primary/20 focus:border-primary disabled:bg-slate-100 disabled:cursor-not-allowed ${errors.facilityName ? 'border-rose-400 bg-rose-50/30' : 'border-slate-200'
                    }`}
                  placeholder="Ví dụ: Bệnh viện Đa khoa Quốc tế FamiCare"
                />
                {errors.facilityName && <p className="text-xs text-rose-600 font-medium">{errors.facilityName}</p>}
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-slate-700">
                  Người Đại Diện Pháp Luật <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  id={legalFieldDomId('representativeName')}
                  aria-invalid={Boolean(errors.representativeName)}
                  maxLength={LEGAL_LIMITS.representativeNameMax}
                  disabled={isFormLocked}
                  value={representativeName}
                  onChange={(e) => {
                    setRepresentativeName(
                      e.target.value
                        .replace(/[^\p{L}\p{M}\s'.-]/gu, '')
                        .replace(/\s{2,}/g, ' '),
                    );
                    clearFieldError('representativeName');
                  }}
                  onBlur={() => {
                    setRepresentativeName((prev) => prev.trim());
                    validateFieldOnBlur('representativeName');
                  }}
                  className={`w-full px-3.5 py-2.5 rounded-xl border text-xs sm:text-sm text-slate-800 focus:outline-hidden focus:ring-2 focus:ring-primary/20 focus:border-primary disabled:bg-slate-100 disabled:cursor-not-allowed ${errors.representativeName ? 'border-rose-400 bg-rose-50/30' : 'border-slate-200'
                    }`}
                  placeholder="Ví dụ: Nguyễn Văn Tuấn"
                />
                {errors.representativeName && (
                  <p className="text-xs text-rose-600 font-medium">{errors.representativeName}</p>
                )}
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-slate-700">
                  Số Giấy Phép Hoạt Động (GPHĐ) <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  id={legalFieldDomId('licenseNumber')}
                  onBlur={() => validateFieldOnBlur('licenseNumber')}
                  aria-invalid={Boolean(errors.licenseNumber)}
                  maxLength={LEGAL_LIMITS.licenseNumberMax}
                  disabled={isFormLocked}
                  value={licenseNumber}
                  onChange={(e) => {
                    setLicenseNumber(e.target.value.toLocaleUpperCase('vi-VN'));
                    clearFieldError('licenseNumber');
                  }}
                  className={`w-full px-3.5 py-2.5 rounded-xl border text-xs sm:text-sm text-slate-800 focus:outline-hidden focus:ring-2 focus:ring-primary/20 focus:border-primary disabled:bg-slate-100 disabled:cursor-not-allowed ${errors.licenseNumber ? 'border-rose-400 bg-rose-50/30' : 'border-slate-200'
                    }`}
                  placeholder="Ví dụ: 08921/BYT-GPHĐ"
                />
                {errors.licenseNumber && <p className="text-xs text-rose-600 font-medium">{errors.licenseNumber}</p>}
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-slate-700">
                  Cơ Quan Cấp Phép GPHĐ <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  id={legalFieldDomId('licenseIssuer')}
                  onBlur={() => validateFieldOnBlur('licenseIssuer')}
                  aria-invalid={Boolean(errors.licenseIssuer)}
                  maxLength={LEGAL_LIMITS.licenseIssuerMax}
                  disabled={isFormLocked}
                  value={licenseIssuer}
                  onChange={(e) => {
                    setLicenseIssuer(e.target.value.replace(/\s{2,}/g, ' '));
                    clearFieldError('licenseIssuer');
                  }}
                  className={`w-full px-3.5 py-2.5 rounded-xl border text-xs sm:text-sm text-slate-800 focus:outline-hidden focus:ring-2 focus:ring-primary/20 focus:border-primary disabled:bg-slate-100 disabled:cursor-not-allowed ${errors.licenseIssuer ? 'border-rose-400 bg-rose-50/30' : 'border-slate-200'
                    }`}
                  placeholder="Ví dụ: Bộ Y Tế - Cục Quản lý Khám chữa bệnh"
                />
                {errors.licenseIssuer && <p className="text-xs text-rose-600 font-medium">{errors.licenseIssuer}</p>}
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-slate-700">
                  Ngày Cấp Phép GPHĐ <span className="text-rose-500">*</span>
                </label>
                <div className="relative">
                  <input
                    type="text"
                    id={legalFieldDomId('licenseDate')}
                    onBlur={(e) => {
                      // Bỏ qua khi người dùng chuyển sang nút mở lịch chọn ngày.
                      const next = e.relatedTarget as Node | null;
                      if (next && e.currentTarget.parentElement?.contains(next)) return;
                      validateFieldOnBlur('licenseDate');
                    }}
                    aria-invalid={Boolean(errors.licenseDate)}
                    inputMode="numeric"
                    maxLength={10}
                    disabled={isFormLocked}
                    value={licenseDate}
                    onChange={(e) => {
                      setLicenseDate(formatVnDateMask(e.target.value));
                      clearFieldError('licenseDate');
                    }}
                    className={`w-full pl-3.5 pr-10 py-2.5 rounded-xl border text-xs sm:text-sm text-slate-800 tabular-nums focus:outline-hidden focus:ring-2 focus:ring-primary/20 focus:border-primary disabled:bg-slate-100 disabled:cursor-not-allowed ${errors.licenseDate ? 'border-rose-400 bg-rose-50/30' : 'border-slate-200'
                      }`}
                    placeholder="dd/mm/yyyy"
                  />
                  <VnDateCalendarPicker
                    valueIso={parseVnDateInputToIso(licenseDate)}
                    maxIso={getTodayInVietnamYmd()}
                    disabled={isFormLocked}
                    ariaLabel="Chọn ngày cấp trên lịch"
                    onSelectDate={(dmy) => {
                      setLicenseDate(dmy);
                      clearFieldError('licenseDate');
                    }}
                  />
                </div>
                {errors.licenseDate && <p className="text-xs text-rose-600 font-medium">{errors.licenseDate}</p>}
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-slate-700">
                  Mã Số Thuế Doanh Nghiệp (MST) <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  id={legalFieldDomId('taxCode')}
                  onBlur={() => validateFieldOnBlur('taxCode')}
                  aria-invalid={Boolean(errors.taxCode)}
                  inputMode="numeric"
                  maxLength={LEGAL_LIMITS.taxCodeMax}
                  disabled={isFormLocked}
                  value={taxCode}
                  onChange={(e) => {
                    setTaxCode(e.target.value.replace(/[^\d-]/g, ''));
                    clearFieldError('taxCode');
                  }}
                  className={`w-full px-3.5 py-2.5 rounded-xl border text-xs sm:text-sm text-slate-800 focus:outline-hidden focus:ring-2 focus:ring-primary/20 focus:border-primary disabled:bg-slate-100 disabled:cursor-not-allowed ${errors.taxCode ? 'border-rose-400 bg-rose-50/30' : 'border-slate-200'
                    }`}
                  placeholder="Ví dụ: 0102030405"
                />
                {errors.taxCode && <p className="text-xs text-rose-600 font-medium">{errors.taxCode}</p>}
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-slate-700">
                  Đường Dây Nóng / Hotline Y Tế (24/7) <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  id={legalFieldDomId('hotline')}
                  onBlur={() => validateFieldOnBlur('hotline')}
                  aria-invalid={Boolean(errors.hotline)}
                  inputMode="tel"
                  maxLength={LEGAL_LIMITS.hotlineMax}
                  disabled={isFormLocked}
                  value={hotline}
                  onChange={(e) => {
                    setHotline(e.target.value.replace(/[^\d+\s.-]/g, ''));
                    clearFieldError('hotline');
                  }}
                  className={`w-full px-3.5 py-2.5 rounded-xl border text-xs sm:text-sm text-slate-800 focus:outline-hidden focus:ring-2 focus:ring-primary/20 focus:border-primary disabled:bg-slate-100 disabled:cursor-not-allowed ${errors.hotline ? 'border-rose-400 bg-rose-50/30' : 'border-slate-200'
                    }`}
                  placeholder="Ví dụ: 1900 8821 hoặc 028 3822 9999"
                />
                {errors.hotline && <p className="text-xs text-rose-600 font-medium">{errors.hotline}</p>}
              </div>

              <FacilityAreaFields
                idPrefix="legal"
                provinceName={area.provinceName}
                wardName={area.wardName}
                errors={errors}
                disabled={isFormLocked}
                onChange={(next) => {
                  setArea(next);
                  setNoChangeError(null);
                  setErrors((prev) => {
                    const rest = { ...prev };
                    delete rest.provinceName;
                    delete rest.wardName;
                    return rest;
                  });
                }}
              />

              <div className="md:col-span-2 space-y-1.5">
                <label className="block text-xs font-semibold text-slate-700">
                  Địa Chỉ Trụ Sở Khám Chữa Bệnh Chính Thức (Theo Giấy Phép) <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  id={legalFieldDomId('address')}
                  onBlur={() => validateFieldOnBlur('address')}
                  aria-invalid={Boolean(errors.address)}
                  maxLength={LEGAL_LIMITS.addressMax}
                  disabled={isFormLocked}
                  value={address}
                  onChange={(e) => {
                    setAddress(e.target.value.replace(/\s{2,}/g, ' '));
                    clearFieldError('address');
                  }}
                  className={`w-full px-3.5 py-2.5 rounded-xl border text-xs sm:text-sm text-slate-800 focus:outline-hidden focus:ring-2 focus:ring-primary/20 focus:border-primary disabled:bg-slate-100 disabled:cursor-not-allowed ${errors.address ? 'border-rose-400 bg-rose-50/30' : 'border-slate-200'
                    }`}
                  placeholder="Số nhà, tên đường"
                />
                {area.wardName && area.provinceName && (
                  <p className="text-[11px] text-slate-500">
                    Địa chỉ đầy đủ: {composeFacilityAddress(address, area.wardName, area.provinceName)}
                  </p>
                )}
                {errors.address && <p className="text-xs text-rose-600 font-medium">{errors.address}</p>}
              </div>
            </div>
          </div>

          {/* Nhóm 2: Tài khoản Ngân hàng Quyết toán B2B */}
          <div className="bg-white rounded-2xl p-6 sm:p-7 border border-slate-200/80 shadow-xs space-y-5">
            <div className="border-b border-slate-100 pb-3">
              <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
                <span className="material-symbols-outlined text-emerald-600 text-lg">account_balance</span>
                <span>2. Tài Khoản Ngân Hàng Thụ Hưởng Quyết Toán Doanh Thu B2B</span>
              </h2>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 sm:gap-5">
              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-slate-700">
                  Ngân Hàng (Chuẩn VietQR) <span className="text-rose-500">*</span>
                </label>
                <div id={legalFieldDomId('bankName')}>
                  <BankSelectorCombobox
                    banks={banks}
                    selectedBank={selectedBank}
                    fallbackBankName={bankName}
                    loading={isLoadingBanks}
                    disabled={isFormLocked}
                    hasError={Boolean(errors.bankName)}
                    onSelect={(bank) => {
                      setBankName(formatFacilityBankName(bank));
                      setBankBin(bank.bin);
                      setBankCode(bank.code);
                      clearFieldError('bankName');
                    }}
                  />
                </div>
                {errors.bankName && <p className="text-xs text-rose-600 font-medium">{errors.bankName}</p>}
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-slate-700">
                  Số Tài Khoản Thụ Hưởng <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  id={legalFieldDomId('bankAccountNumber')}
                  onBlur={() => validateFieldOnBlur('bankAccountNumber')}
                  aria-invalid={Boolean(errors.bankAccountNumber)}
                  inputMode="numeric"
                  disabled={isFormLocked}
                  value={bankAccountNumber}
                  onChange={(e) => {
                    setBankAccountNumber(e.target.value.replace(/\D/g, '').slice(0, LEGAL_LIMITS.bankAccountMax));
                    clearFieldError('bankAccountNumber');
                  }}
                  className={`w-full px-3.5 py-2.5 rounded-xl border text-xs sm:text-sm text-slate-800 tracking-wide focus:outline-hidden focus:ring-2 focus:ring-primary/20 focus:border-primary disabled:bg-slate-100 disabled:cursor-not-allowed ${errors.bankAccountNumber ? 'border-rose-400 bg-rose-50/30' : 'border-slate-200'
                    }`}
                  placeholder="Ví dụ: 0071000889922"
                />
                {errors.bankAccountNumber && <p className="text-xs text-rose-600 font-medium">{errors.bankAccountNumber}</p>}
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-slate-700">
                  Tên Chủ Tài Khoản <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text" 
                  id={legalFieldDomId('bankAccountHolder')}
                  aria-invalid={Boolean(errors.bankAccountHolder)}
                  disabled={isFormLocked}
                  value={bankAccountHolder}
                  onChange={(e) => {
                    setBankAccountHolder(e.target.value.toUpperCase());
                    clearFieldError('bankAccountHolder');
                  }}
                  onBlur={() => {
                    setBankAccountHolder((prev) => normalizeVietQrAccountHolder(prev));
                    validateFieldOnBlur('bankAccountHolder');
                  }}
                  className={`w-full px-3.5 py-2.5 rounded-xl border text-xs sm:text-sm text-slate-800 uppercase focus:outline-hidden focus:ring-2 focus:ring-primary/20 focus:border-primary disabled:bg-slate-100 disabled:cursor-not-allowed ${errors.bankAccountHolder ? 'border-rose-400 bg-rose-50/30' : 'border-slate-200'
                    }`}
                  placeholder="Ví dụ: CTCP BENH VIEN QUOC TE FAMICARE"
                />
                {hasNonAsciiCharacters(bankAccountHolder) && (
                  <p className="text-[11px] text-amber-700">
                    Tên chủ tài khoản nên viết IN HOA KHÔNG DẤU để đồng bộ với VietQR (sẽ tự chuẩn hóa khi nộp).
                  </p>
                )}
                {errors.bankAccountHolder && <p className="text-xs text-rose-600 font-medium">{errors.bankAccountHolder}</p>}
              </div>
            </div>

            {selectedBank && (selectedBank.transferSupported === 0 || selectedBank.lookupSupported === 0) && (
              <div
                role="alert"
                className="rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-900"
              >
                Cảnh báo VietQR: Ngân hàng <strong>{selectedBank.shortName}</strong> hiện hạn chế tính năng chuyển khoản nhanh hoặc tra cứu qua VietQR. Vui lòng kiểm tra kỹ số tài khoản thụ hưởng trước khi nộp.
              </div>
            )}

            <VietQrPreviewCard
              qrUrl={previewQrUrl}
              title="Xem trước mã VietQR động"
              subtitle="Mã QR được tạo tự động theo chuẩn NAPAS / VietQR. Bạn có thể dùng app ngân hàng quét thử để kiểm tra chính xác người nhận trước khi nộp hồ sơ."
              bankLabel={selectedBank ? `${selectedBank.shortName} (${selectedBank.name})` : bankName}
              bankBin={selectedBank?.bin || bankBin || null}
              bankCode={selectedBank?.code || bankCode || null}
              accountNumber={bankAccountNumber}
              accountHolder={bankAccountHolder}
            />
          </div>

          {/* Nhóm 3: Tài liệu đính kèm (2 tệp riêng: GPHĐ KBCB & Giấy phép kinh doanh) */}
          <div className="bg-white rounded-2xl p-6 sm:p-7 border border-slate-200/80 shadow-xs space-y-5">
            <div className="border-b border-slate-100 pb-3">
              <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
                <span className="material-symbols-outlined text-indigo-600 text-lg">upload_file</span>
                <span>3. Tệp Đính Kèm Hồ Sơ Pháp Lý (2 Tài Liệu Bắt Buộc)</span>
              </h2>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              {/* Slot 1: Giấy phép hoạt động KBCB */}
              <div id={legalFieldDomId('operatingLicenseFile')} className="rounded-2xl border border-slate-200 bg-slate-50/40 p-4 space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="text-xs sm:text-sm font-bold text-slate-900">
                      1. Giấy phép hoạt động KBCB (GPHĐ) <span className="text-rose-500">*</span>
                    </h3>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      Tối đa {MAX_LEGAL_FILES_PER_TYPE} tệp (PDF, PNG, JPG/JPEG), mỗi tệp ≤ 10MB.
                    </p>
                  </div>
                  <span className="shrink-0 rounded-full bg-slate-100 border border-slate-200 px-2 py-0.5 text-[11px] font-semibold text-slate-600">
                    {operatingDocs.length + newOperatingFiles.length}/{MAX_LEGAL_FILES_PER_TYPE}
                  </span>
                </div>

                {!isFormLocked &&
                  operatingDocs.length + newOperatingFiles.length <
                  MAX_LEGAL_FILES_PER_TYPE && (
                    <div className="border-2 border-dashed border-slate-200 hover:border-blue-400 rounded-xl p-4 text-center bg-white transition-colors">
                      <input
                        type="file"
                        id="operatingLicenseInput"
                        data-testid="operating-license-input"
                        accept=".pdf,.jpg,.jpeg,.png"
                        multiple
                        onChange={(e) => handleSelectLegalFile('operating', e)}
                        className="hidden"
                      />
                      <label htmlFor="operatingLicenseInput" className="cursor-pointer space-y-1.5 block">
                        <span className="material-symbols-outlined text-2xl text-primary">cloud_upload</span>
                        <div className="text-xs font-semibold text-slate-800">
                          Thêm tệp scan GPHĐ KBCB
                        </div>
                        <p className="text-[11px] text-slate-400">Chọn một hoặc nhiều tệp</p>
                      </label>
                    </div>
                  )}

                {errors.operatingLicenseFile && (
                  <p className="text-xs text-rose-600 font-medium">{errors.operatingLicenseFile}</p>
                )}

                <div className="space-y-2">
                  {operatingDocs.map((doc) => (
                    <div
                      key={doc.id}
                      className="flex items-center justify-between gap-2 p-2.5 bg-white border border-slate-200 rounded-xl text-xs"
                    >
                      <div className="flex items-center gap-2 truncate">
                        <span className="material-symbols-outlined text-primary text-base">
                          {doc.mimeType.startsWith('image/') ? 'image' : 'picture_as_pdf'}
                        </span>
                        <span className="font-medium text-slate-800 truncate">
                          {doc.fileName}
                        </span>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() =>
                            void handlePreviewExistingDoc(
                              doc,
                              'Giấy phép hoạt động KBCB',
                              'operating',
                            )
                          }
                          disabled={isLoadingPreview === 'operating'}
                          className="text-xs font-semibold text-primary hover:underline cursor-pointer disabled:opacity-50"
                        >
                          {isLoadingPreview === 'operating' ? 'Đang mở...' : 'Xem'}
                        </button>
                        {!isFormLocked && (
                          <button
                            type="button"
                            onClick={() =>
                              handleRemoveExistingDoc('operating', doc)
                            }
                            className="text-slate-400 hover:text-rose-600 p-0.5 transition-colors"
                            title="Xoá tệp GPHĐ"
                          >
                            ✕
                          </button>
                        )}
                      </div>
                    </div>
                  ))}

                  {newOperatingFiles.map((file, index) => (
                    <div
                      key={`${file.name}-${index}`}
                      className="flex items-center justify-between gap-2 p-2.5 bg-white border border-dashed border-slate-300 rounded-xl text-xs"
                    >
                      <div className="flex items-center gap-2 truncate">
                        <span className="material-symbols-outlined text-primary text-base">
                          {file.type.startsWith('image/') ? 'image' : 'picture_as_pdf'}
                        </span>
                        <span className="font-medium text-slate-800 truncate">
                          {file.name}
                        </span>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() =>
                            handlePreviewLocalFile(file, 'Giấy phép hoạt động KBCB')
                          }
                          className="text-xs font-semibold text-primary hover:underline cursor-pointer"
                        >
                          Xem
                        </button>
                        {!isFormLocked && (
                          <button
                            type="button"
                            onClick={() => handleRemoveNewFile('operating', index)}
                            className="text-slate-400 hover:text-rose-600 p-0.5 transition-colors"
                            title="Bỏ tệp vừa chọn"
                          >
                            ✕
                          </button>
                        )}
                      </div>
                    </div>
                  ))}

                  {operatingDocs.length === 0 && newOperatingFiles.length === 0 && (
                    <p className="text-xs text-slate-400 italic">Chưa có tệp nào.</p>
                  )}
                </div>
              </div>

              {/* Slot 2: Giấy phép kinh doanh */}
              <div id={legalFieldDomId('businessLicenseFile')} className="rounded-2xl border border-slate-200 bg-slate-50/40 p-4 space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="text-xs sm:text-sm font-bold text-slate-900">
                      2. Giấy phép kinh doanh <span className="text-rose-500">*</span>
                    </h3>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      Tối đa {MAX_LEGAL_FILES_PER_TYPE} tệp (PDF, PNG, JPG/JPEG), mỗi tệp ≤ 10MB.
                    </p>
                  </div>
                  <span className="shrink-0 rounded-full bg-slate-100 border border-slate-200 px-2 py-0.5 text-[11px] font-semibold text-slate-600">
                    {businessDocs.length + newBusinessFiles.length}/{MAX_LEGAL_FILES_PER_TYPE}
                  </span>
                </div>

                {!isFormLocked &&
                  businessDocs.length + newBusinessFiles.length <
                  MAX_LEGAL_FILES_PER_TYPE && (
                    <div className="border-2 border-dashed border-slate-200 hover:border-blue-400 rounded-xl p-4 text-center bg-white transition-colors">
                      <input
                        type="file"
                        id="businessLicenseInput"
                        data-testid="business-license-input"
                        accept=".pdf,.jpg,.jpeg,.png"
                        multiple
                        onChange={(e) => handleSelectLegalFile('business', e)}
                        className="hidden"
                      />
                      <label htmlFor="businessLicenseInput" className="cursor-pointer space-y-1.5 block">
                        <span className="material-symbols-outlined text-2xl text-primary">cloud_upload</span>
                        <div className="text-xs font-semibold text-slate-800">
                          Thêm tệp scan Giấy phép kinh doanh
                        </div>
                        <p className="text-[11px] text-slate-400">Chọn một hoặc nhiều tệp</p>
                      </label>
                    </div>
                  )}

                {errors.businessLicenseFile && (
                  <p className="text-xs text-rose-600 font-medium">{errors.businessLicenseFile}</p>
                )}

                <div className="space-y-2">
                  {businessDocs.map((doc) => (
                    <div
                      key={doc.id}
                      className="flex items-center justify-between gap-2 p-2.5 bg-white border border-slate-200 rounded-xl text-xs"
                    >
                      <div className="flex items-center gap-2 truncate">
                        <span className="material-symbols-outlined text-primary text-base">
                          {doc.mimeType.startsWith('image/') ? 'image' : 'picture_as_pdf'}
                        </span>
                        <span className="font-medium text-slate-800 truncate">
                          {doc.fileName}
                        </span>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() =>
                            void handlePreviewExistingDoc(
                              doc,
                              'Giấy phép kinh doanh',
                              'business',
                            )
                          }
                          disabled={isLoadingPreview === 'business'}
                          className="text-xs font-semibold text-primary hover:underline cursor-pointer disabled:opacity-50"
                        >
                          {isLoadingPreview === 'business' ? 'Đang mở...' : 'Xem'}
                        </button>
                        {!isFormLocked && (
                          <button
                            type="button"
                            onClick={() =>
                              handleRemoveExistingDoc('business', doc)
                            }
                            className="text-slate-400 hover:text-rose-600 p-0.5 transition-colors"
                            title="Xoá tệp Giấy phép kinh doanh"
                          >
                            ✕
                          </button>
                        )}
                      </div>
                    </div>
                  ))}

                  {newBusinessFiles.map((file, index) => (
                    <div
                      key={`${file.name}-${index}`}
                      className="flex items-center justify-between gap-2 p-2.5 bg-white border border-dashed border-slate-300 rounded-xl text-xs"
                    >
                      <div className="flex items-center gap-2 truncate">
                        <span className="material-symbols-outlined text-primary text-base">
                          {file.type.startsWith('image/') ? 'image' : 'picture_as_pdf'}
                        </span>
                        <span className="font-medium text-slate-800 truncate">
                          {file.name}
                        </span>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() =>
                            handlePreviewLocalFile(file, 'Giấy phép kinh doanh')
                          }
                          className="text-xs font-semibold text-primary hover:underline cursor-pointer"
                        >
                          Xem
                        </button>
                        {!isFormLocked && (
                          <button
                            type="button"
                            onClick={() => handleRemoveNewFile('business', index)}
                            className="text-slate-400 hover:text-rose-600 p-0.5 transition-colors"
                            title="Bỏ tệp vừa chọn"
                          >
                            ✕
                          </button>
                        )}
                      </div>
                    </div>
                  ))}

                  {businessDocs.length === 0 && newBusinessFiles.length === 0 && (
                    <p className="text-xs text-slate-400 italic">Chưa có tệp nào.</p>
                  )}
                </div>
              </div>
            </div>
          </div>

          {noChangeError && (
            <div
              role="alert"
              data-testid="no-change-error-banner"
              className="p-4 bg-rose-50 border border-rose-300 rounded-xl text-xs sm:text-sm text-rose-900 flex items-start gap-2.5"
            >
              <span className="material-symbols-outlined text-base text-rose-600 shrink-0 mt-0.5">error</span>
              <p className="font-medium">{noChangeError}</p>
            </div>
          )}

          {/* Action Bar */}
          {!isFormLocked && (
            <div className="flex flex-col sm:flex-row items-center justify-end gap-3 pt-2">
              <Link
                href="/facility"
                className="w-full sm:w-auto px-5 py-2.5 bg-white border border-slate-200 text-slate-700 hover:bg-slate-50 rounded-xl text-xs sm:text-sm font-semibold transition-colors text-center"
              >
                Hủy bỏ
              </Link>
              <button
                type="submit"
                disabled={isSubmitting}
                className="w-full sm:w-auto px-6 py-2.5 bg-primary hover:bg-primary/90 text-white rounded-xl text-xs sm:text-sm font-bold shadow-md shadow-primary/20 transition-all flex items-center justify-center gap-2 disabled:bg-slate-400 disabled:cursor-not-allowed"
              >
                {isSubmitting ? (
                  <>
                    <div className="w-4 h-4 border-2 border-white/20 border-t-white rounded-full animate-spin" />
                    <span>Đang gửi hồ sơ...</span>
                  </>
                ) : (
                  <>
                    <span>Gửi Hồ Sơ Pháp Lý Thẩm Định</span>
                    <span className="material-symbols-outlined text-sm">send</span>
                  </>
                )}
              </button>
            </div>
          )}
        </form>
      </main>

      <SubmissionConfirmDialog
        open={pendingSubmission !== null}
        onOpenChange={(open) => {
          if (!open && !isSubmitting) setPendingSubmission(null);
        }}
        title="Xác nhận gửi hồ sơ pháp lý thẩm định"
        description="Vui lòng kiểm tra lại thông tin pháp lý và các tệp giấy phép trước khi gửi lên Quản trị viên."
        summaryItems={
          pendingSubmission
            ? [
                { label: 'Cơ sở y tế', value: pendingSubmission.facilityName || '—' },
                { label: 'Số GPHĐ KBCB', value: pendingSubmission.licenseNumber },
                { label: 'Mã số thuế', value: pendingSubmission.taxCode },
                {
                  label: 'Giấy phép hoạt động KBCB',
                  value: `${operatingDocs.length + newOperatingFiles.length} tệp`,
                },
                {
                  label: 'Giấy phép kinh doanh',
                  value: `${businessDocs.length + newBusinessFiles.length} tệp`,
                },
              ]
            : []
        }
        attestationLabel="Tôi xác nhận thông tin pháp lý, tài khoản ngân hàng và các giấy phép đính kèm là chính xác, hợp pháp và đồng ý gửi duyệt."
        confirmLabel="Xác nhận gửi hồ sơ"
        isSubmitting={isSubmitting}
        onConfirm={() => void executeConfirmSubmit()}
      />

      <AlertDialog
        open={pendingDeleteDoc !== null}
        onOpenChange={(open) => {
          if (!open && !isDeletingDoc) setPendingDeleteDoc(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Xoá tệp scan đã nộp?</AlertDialogTitle>
            <AlertDialogDescription>
              Tệp <strong>{pendingDeleteDoc?.doc.fileName}</strong> (
              {pendingDeleteDoc?.docType === 'operating'
                ? 'Giấy phép hoạt động KBCB'
                : 'Giấy phép kinh doanh'}
              ) sẽ bị xoá vĩnh viễn khỏi hồ sơ. Thao tác này không thể hoàn tác.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isDeletingDoc}>Giữ lại</AlertDialogCancel>
            <AlertDialogAction
              disabled={isDeletingDoc}
              onClick={(event) => {
                event.preventDefault();
                void confirmRemoveExistingDoc();
              }}
              className="bg-rose-600 hover:bg-rose-700"
            >
              {isDeletingDoc ? 'Đang xoá...' : 'Xoá tệp'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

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
