'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Separator } from '@/components/ui/separator';
import {
  contractsApi,
  matchingApi,
  publicApi,
  type PublicDoctorCarePackageDto,
  type PublicDoctorDetailDto,
} from '@/lib/api';
import {
  doctorGroupLabel,
  facilityTierLabel,
  quoteCarePackage,
  type CarePackageQuoteDto,
} from '@/lib/api/pricing-policy.api';
import { ApiError } from '@/lib/http/errors';
import { useBookingNavigationOptional } from '@/features/booking/components/booking-navigation-context';
import {
  PreContractHealthIntakeSection,
  type PreContractHealthIntakeState,
} from './pre-contract-health-intake-section';
import { FAMILY_GATE_REFRESH_EVENT } from '@/components/layout/family-subscription-gate';

export interface DoctorContractInitiationPanelProps {
  packageId?: string;
  doctorId?: string;
  facilityId?: string;
  matchSessionId?: string;
  queueId?: string;
  /** Hợp đồng hiện có cần tái dựng ngữ cảnh khi quay lại Bước 1. */
  contractId?: string;
  requestedMembers: number;
  /** Đường dẫn trang theo dõi ký hợp đồng sau khi khởi tạo (mặc định `/booking/tracking`). */
  trackingPath?: string;
}

interface ExistingContractContext {
  id: string;
  contractNumber?: string;
  contractStatus: string;
  packageId: string;
  doctorId?: string;
  facilityId: string;
  memberCount: number;
  additionalTerms: string;
  homeVisitAddress: string;
  careGroupName: string;
  isProxyRegistration: boolean;
  onSiteContactName: string;
  onSiteContactPhone: string;
  onSiteContactRelation: string;
  familyRepSigned: boolean;
  initialPatientIds: string[];
  initialCareGoals: string;
  initialAdditionalNotes: string;
}

const RELATIONSHIP_SHORT_LABEL: Record<string, string> = {
  SELF: 'Chủ hộ',
  SPOUSE: 'Vợ / Chồng',
  CHILD: 'Con',
  PARENT: 'Bố / Mẹ',
  FATHER: 'Bố',
  MOTHER: 'Mẹ',
  RELATIVE: 'Người thân',
  OTHER: 'Người thân',
};

const ON_SITE_PHONE_REGEX = /^(0|\+84)[0-9]{9,10}$/;

const UNPAID_REPLACEABLE_STATUSES = new Set([
  'PENDING_DOCTOR_REVIEW',
  'PENDING_APPROVAL',
  'PENDING_PAYMENT',
]);

function isSlotConflictError(err: unknown): boolean {
  const status =
    err instanceof ApiError
      ? err.status
      : typeof err === 'object' && err !== null && 'status' in err
        ? (err as { status?: number }).status
        : undefined;
  if (status !== 409) return false;

  const code =
    typeof err === 'object' && err !== null && 'code' in err
      ? String((err as { code?: unknown }).code ?? '')
      : '';
  const message = err instanceof Error ? err.message : '';
  const combined = `${code} ${message}`.toLocaleLowerCase('vi');

  if (
    /active_contract|pending_contract|already_has_active|đã có hợp đồng|đang có hợp đồng/.test(
      combined
    )
  ) {
    return false;
  }

  return /slot|capacity|panel|lịch trống|giới hạn|số hộ|hết chỗ|tạm ngừng nhận/.test(
    combined
  );
}

interface AdminAreaOption {
  city: string;
  districts: string[];
}

const PLACEHOLDER_ADDRESS = 'chưa cập nhật địa chỉ';

function isRealAddress(value?: string | null): value is string {
  if (typeof value !== 'string') return false;
  const trimmed = value.trim();
  return trimmed.length > 0 && trimmed.toLocaleLowerCase('vi') !== PLACEHOLDER_ADDRESS;
}

function splitExistingAddress(
  rawAddress: string,
  areas: AdminAreaOption[],
): { city: string; ward: string; detail: string } {
  const trimmed = rawAddress.trim();
  if (!trimmed) return { city: '', ward: '', detail: '' };
  const parts = trimmed.split(',').map((p) => p.trim()).filter(Boolean);
  if (parts.length >= 3) {
    const candidateCity = parts[parts.length - 1]!;
    const candidateWard = parts[parts.length - 2]!;
    const matchedCity = areas.find(
      (a) => a.city.toLocaleLowerCase('vi') === candidateCity.toLocaleLowerCase('vi'),
    );
    if (matchedCity) {
      const matchedWard = matchedCity.districts.find(
        (w) => w.toLocaleLowerCase('vi') === candidateWard.toLocaleLowerCase('vi'),
      );
      if (matchedWard) {
        return {
          city: matchedCity.city,
          ward: matchedWard,
          detail: parts.slice(0, -2).join(', '),
        };
      }
      return {
        city: matchedCity.city,
        ward: '',
        detail: parts.slice(0, -1).join(', '),
      };
    }
  }
  return { city: '', ward: '', detail: trimmed };
}

export function DoctorContractInitiationPanel({
  packageId: packageIdProp,
  doctorId: doctorIdProp,
  facilityId: facilityIdProp,
  matchSessionId,
  queueId,
  contractId,
  requestedMembers,
  trackingPath = '/booking/tracking',
}: DoctorContractInitiationPanelProps) {
  const router = useRouter();
  const bookingNavigation = useBookingNavigationOptional();
  const [doctor, setDoctor] = useState<PublicDoctorDetailDto | null>(null);
  const [selectedPackage, setSelectedPackage] =
    useState<PublicDoctorCarePackageDto | null>(null);
  const [existingContract, setExistingContract] =
    useState<ExistingContractContext | null>(null);
  const [areas, setAreas] = useState<AdminAreaOption[]>([]);
  const [selectedCity, setSelectedCity] = useState<string>('');
  const [selectedWard, setSelectedWard] = useState<string>('');
  const [addressDetail, setAddressDetail] = useState<string>('');
  const [addressError, setAddressError] = useState<string | null>(null);
  const [careGroupName, setCareGroupName] = useState<string>('');
  const [registrationMode, setRegistrationMode] = useState<'SELF_INCLUDED' | 'PROXY'>(
    'SELF_INCLUDED'
  );
  const [onSiteContactMode, setOnSiteContactMode] = useState<'REPRESENTATIVE' | 'OTHER'>(
    'REPRESENTATIVE'
  );
  const [onSiteContactName, setOnSiteContactName] = useState<string>('');
  const [onSiteContactPhone, setOnSiteContactPhone] = useState<string>('');
  const [onSiteContactRelation, setOnSiteContactRelation] = useState<string>('');
  const [onSiteContactError, setOnSiteContactError] = useState<string | null>(null);
  const [memberCount, setMemberCount] = useState<number>(1);
  const [additionalTerms, setAdditionalTerms] = useState<string>('');
  const [previewPdfUrl, setPreviewPdfUrl] = useState<string | null>(null);
  const [isPreviewLoading, setIsPreviewLoading] = useState(false);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [isSlotConflict, setIsSlotConflict] = useState(false);
  const [confirmAction, setConfirmAction] = useState<
    null | 'replace' | 'cancel_reselect'
  >(null);
  const [matchingPrefill, setMatchingPrefill] = useState<{
    careGoals?: string | null;
    ageGroups?: string[];
    careCategories?: string[];
  } | null>(null);
  const [intakeState, setIntakeState] = useState<PreContractHealthIntakeState>({
    isReady: false,
    selectedPatientIds: [],
    memberHealthDeclarations: [],
    householdHealthScreening: { specialConditions: [] },
    blockingMessage: 'Vui lòng hoàn tất hồ sơ sức khỏe ban đầu trước khi gửi thẩm định.',
  });

  const resolvedDoctorId = doctorIdProp ?? doctor?.id ?? existingContract?.doctorId;
  const resolvedFacilityId =
    doctor?.facility?.id ?? facilityIdProp ?? existingContract?.facilityId;

  useEffect(() => {
    let active = true;

    async function loadInitiationContext() {
      try {
        let resolvedPackageId = packageIdProp;
        let targetDoctorId = doctorIdProp;
        let desiredMembersInput = requestedMembers;
        let fallbackFacilityFromSource: PublicDoctorDetailDto['facility'] = null;
        let fallbackPkgFromSource: PublicDoctorCarePackageDto | null = null;

        // 1. Khởi tạo từ hợp đồng nháp hiện có (quay lại từ Bước 2/3)
        const contract = contractId
          ? await contractsApi.getMedicalContractDetail(contractId)
          : null;

        if (contract) {
          resolvedPackageId = resolvedPackageId ?? contract.servicePackage?.id;
          targetDoctorId = targetDoctorId ?? contract.doctor?.id;
          desiredMembersInput = contract.memberCount ?? desiredMembersInput;
        } else if (matchSessionId) {
          // 2. Ngữ cảnh Track B (TypeSafe Jev Matching)
          const session = await matchingApi.getMatchingSession(matchSessionId);
          if (!session.doctor) {
            throw new Error(
              'Phiên gợi ý chưa có bác sĩ phù hợp để xác nhận hợp đồng.'
            );
          }
          resolvedPackageId = session.package.id;
          targetDoctorId = session.doctor.id;
          desiredMembersInput = session.memberCount;
          if (active) {
            setMatchingPrefill({
              careGoals: session.sanitizedDescription ?? null,
              ageGroups: Array.isArray(session.ageGroups) ? session.ageGroups : [],
              careCategories: Array.isArray(session.careCategories)
                ? session.careCategories
                : [],
            });
          }
          fallbackFacilityFromSource = session.facility
            ? {
                id: session.facility.id,
                facilityName: session.facility.facilityName,
                address: session.facility.address,
                verificationStatus: 'ACTIVE',
              }
            : null;
          fallbackPkgFromSource = {
            id: session.package.id,
            packageCode: session.package.packageCode,
            packageName: session.package.packageName,
            durationMonths: session.package.durationMonths,
            basePrice: session.package.basePrice,
            periodicVisitsQuota: session.package.periodicVisitsQuota,
            telehealthQuota: session.package.telehealthQuota,
            includedMembers: session.package.includedMembers,
            maxMembers: session.package.maxMembers,
            additionalMemberMonthlyPrice:
              session.package.additionalMemberMonthlyPrice,
          };
        } else if (queueId) {
          // 3. Ngữ cảnh Hàng chờ điều phối Admin đã gán bác sĩ
          const queue = await matchingApi.getQueueRequestDetail(queueId);
          if (queue.status !== 'ASSIGNED' || !queue.doctor) {
            throw new Error(
              'Yêu cầu hàng chờ chưa được Quản trị viên phân công bác sĩ hoặc đã hết hiệu lực.'
            );
          }
          resolvedPackageId = queue.package?.id ?? queue.packageId;
          targetDoctorId = queue.doctor.id;
          desiredMembersInput = queue.memberCount;
          if (active) {
            setMatchingPrefill({
              careGoals: queue.sanitizedDescription ?? null,
              ageGroups: Array.isArray(queue.ageGroups) ? queue.ageGroups : [],
              careCategories: Array.isArray(queue.careCategories)
                ? queue.careCategories
                : [],
            });
          }
          fallbackFacilityFromSource = queue.facility
            ? {
                id: queue.facility.id,
                facilityName: queue.facility.facilityName,
                address: queue.facility.address,
                verificationStatus: 'ACTIVE',
              }
            : null;
          if (queue.package) {
            fallbackPkgFromSource = {
              id: queue.package.id,
              packageCode: queue.package.packageCode,
              packageName: queue.package.packageName,
              durationMonths: queue.package.durationMonths,
              basePrice: queue.package.basePrice,
              periodicVisitsQuota: queue.package.periodicVisitsQuota,
              telehealthQuota: queue.package.telehealthQuota,
              includedMembers: queue.package.includedMembers,
              maxMembers: queue.package.maxMembers,
              additionalMemberMonthlyPrice:
                queue.package.additionalMemberMonthlyPrice,
            };
          }
        }

        if (!resolvedPackageId || !targetDoctorId) {
          throw new Error(
            'Không xác định được bác sĩ và gói chăm sóc của hợp đồng hiện tại.'
          );
        }

        const [doctorDetail, matchingOptions, gateStatus] = await Promise.all([
          publicApi.getDoctorDetail(targetDoctorId),
          typeof matchingApi.getMatchingOptions === 'function'
            ? matchingApi.getMatchingOptions().catch(() => null)
            : Promise.resolve(null),
          typeof contractsApi.getFamilyGateStatus === 'function'
            ? contractsApi.getFamilyGateStatus().catch(() => null)
            : Promise.resolve(null),
        ]);
        if (!active) return;

        const effectiveDoctor: PublicDoctorDetailDto = {
          ...doctorDetail,
          facility: doctorDetail.facility ?? fallbackFacilityFromSource,
        };

        const matchedPackage =
          doctorDetail.carePackages.find((pkg) => pkg.id === resolvedPackageId) ??
          fallbackPkgFromSource ??
          doctorDetail.carePackages[0] ??
          null;

        const packageCap = Math.max(1, matchedPackage?.maxMembers ?? 1);

        const snapshotScreening = (
          contract?.initialHealthSnapshot as
            | {
                householdScreening?: {
                  careGoals?: string | null;
                  additionalNotes?: string | null;
                };
                members?: Array<{ patientId?: string }>;
              }
            | null
            | undefined
        )?.householdScreening;
        const snapshotMembers = (
          contract?.initialHealthSnapshot as
            | {
                members?: Array<{ patientId?: string }>;
              }
            | null
            | undefined
        )?.members;
        const contractMemberIds = Array.isArray(contract?.members) && contract.members.length > 0
          ? contract.members
              .map((m) => m.patientId)
              .filter((id): id is string => Boolean(id))
          : Array.isArray(snapshotMembers)
            ? snapshotMembers
                .map((m) => m.patientId)
                .filter((id): id is string => Boolean(id))
            : [];

        const contractContext: ExistingContractContext | null = contract
          ? {
              id: contract.id,
              contractNumber: contract.contractNumber,
              contractStatus: contract.contractStatus,
              packageId: resolvedPackageId,
              doctorId: targetDoctorId,
              facilityId:
                contract.facility?.id ??
                effectiveDoctor.facility?.id ??
                facilityIdProp ??
                '',
              memberCount: Math.max(1, contract.memberCount ?? 1),
              additionalTerms: contract.additionalTerms ?? '',
              homeVisitAddress: isRealAddress(contract.homeVisitAddress)
                ? contract.homeVisitAddress.trim()
                : '',
              careGroupName: (contract.careGroupName ?? '').trim(),
              isProxyRegistration: Boolean(contract.isProxyRegistration),
              onSiteContactName: (contract.onSiteContactName ?? '').trim(),
              onSiteContactPhone: (contract.onSiteContactPhone ?? '').trim(),
              onSiteContactRelation: (contract.onSiteContactRelation ?? '').trim(),
              familyRepSigned: Boolean(
                contract.signatures?.some((s) => s.signerRole === 'FAMILY_REP')
              ),
              initialPatientIds: [...contractMemberIds].sort(),
              initialCareGoals: (snapshotScreening?.careGoals ?? '').trim(),
              initialAdditionalNotes: (snapshotScreening?.additionalNotes ?? '').trim(),
            }
          : null;

        const desiredMembers =
          contractContext?.memberCount ??
          (!Number.isFinite(desiredMembersInput) ||
          Math.trunc(desiredMembersInput) < 1
            ? 1
            : Math.trunc(desiredMembersInput));

        const minMembers = Math.min(
          Math.max(1, matchedPackage?.includedMembers ?? 1),
          packageCap
        );
        const clampedMembers = Math.min(
          Math.max(desiredMembers, minMembers),
          packageCap
        );

        const loadedAreas: AdminAreaOption[] = Array.isArray(matchingOptions?.areas)
          ? matchingOptions.areas
          : [];
        const prefillSource = isRealAddress(contract?.homeVisitAddress)
          ? contract.homeVisitAddress.trim()
          : isRealAddress(gateStatus?.familyUnit?.homeAddress)
            ? gateStatus.familyUnit.homeAddress.trim()
            : '';
        const parsedAddr = splitExistingAddress(prefillSource, loadedAreas);

        setDoctor(effectiveDoctor);
        setSelectedPackage(matchedPackage);
        setExistingContract(contractContext);
        setAreas(loadedAreas);
        setSelectedCity(parsedAddr.city);
        setSelectedWard(parsedAddr.ward);
        setAddressDetail(parsedAddr.detail);
        setMemberCount(clampedMembers);
        setAdditionalTerms(contractContext?.additionalTerms ?? '');
        setCareGroupName(contractContext?.careGroupName ?? '');
        setRegistrationMode(
          contractContext?.isProxyRegistration ? 'PROXY' : 'SELF_INCLUDED'
        );
        const hasCustomOnSiteContact = Boolean(
          contractContext?.onSiteContactName || contractContext?.onSiteContactPhone
        );
        setOnSiteContactMode(hasCustomOnSiteContact ? 'OTHER' : 'REPRESENTATIVE');
        setOnSiteContactName(contractContext?.onSiteContactName ?? '');
        setOnSiteContactPhone(contractContext?.onSiteContactPhone ?? '');
        setOnSiteContactRelation(contractContext?.onSiteContactRelation ?? '');
        setLoadError(null);
      } catch (err) {
        if (!active) return;
        setLoadError(
          err instanceof Error
            ? err.message
            : 'Không thể tải thông tin gói dịch vụ và bác sĩ.'
        );
      } finally {
        if (active) {
          setIsLoading(false);
        }
      }
    }

    void loadInitiationContext();
    return () => {
      active = false;
    };
  }, [
    contractId,
    doctorIdProp,
    facilityIdProp,
    matchSessionId,
    packageIdProp,
    queueId,
    requestedMembers,
  ]);

  // Đồng bộ ngữ cảnh điều hướng để shell dựng nút Quay lại và khóa bước khi đã ACTIVE.
  const syncNavigation = bookingNavigation?.update;
  useEffect(() => {
    if (!syncNavigation) return;
    syncNavigation({
      doctorId: resolvedDoctorId,
      contractId: existingContract?.id ?? contractId,
      contractStatus: existingContract?.contractStatus,
    });
  }, [
    contractId,
    existingContract?.contractStatus,
    existingContract?.id,
    resolvedDoctorId,
    syncNavigation,
  ]);

  const mergedScreeningPrefill = useMemo(() => {
    if (!existingContract) return matchingPrefill;
    return {
      careGoals:
        existingContract.initialCareGoals ||
        matchingPrefill?.careGoals ||
        null,
      additionalNotes: existingContract.initialAdditionalNotes || null,
      ageGroups: matchingPrefill?.ageGroups,
      careCategories: matchingPrefill?.careCategories,
    };
  }, [existingContract, matchingPrefill]);

  const maxPkgMembers = Math.max(1, selectedPackage?.maxMembers ?? 1);
  const minPkgMembers = Math.min(
    Math.max(1, selectedPackage?.includedMembers ?? 1),
    maxPkgMembers
  );
  const effectiveCount = Math.max(minPkgMembers, Math.min(memberCount, maxPkgMembers));
  // Giá hiển thị lấy từ backend (gồm phụ thu theo hạng CSYT + trình độ bác sĩ), cùng quy tắc lúc tạo hợp đồng.
  const [quote, setQuote] = useState<CarePackageQuoteDto | null>(null);
  const [quoteStatus, setQuoteStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const selectedPackageId = selectedPackage?.id;
  useEffect(() => {
    if (!selectedPackageId) return;
    let cancelled = false;
    setQuote(null);
    setQuoteStatus('loading');
    quoteCarePackage(selectedPackageId, {
      memberCount: effectiveCount,
      ...(matchSessionId
        ? { matchingSessionId: matchSessionId }
        : queueId
          ? { queueRequestId: queueId }
          : resolvedDoctorId
            ? { doctorId: resolvedDoctorId }
            : resolvedFacilityId
              ? { facilityId: resolvedFacilityId }
              : {}),
    })
      .then((q) => {
        if (cancelled) return;
        setQuote(q);
        setQuoteStatus(q ? 'ready' : 'error');
      })
      .catch(() => {
        if (cancelled) return;
        setQuote(null);
        setQuoteStatus('error');
      });
    return () => {
      cancelled = true;
    };
  }, [effectiveCount, matchSessionId, queueId, resolvedDoctorId, resolvedFacilityId, selectedPackageId]);

  const quoteReady = quoteStatus === 'ready' && Boolean(quote);
  const pricing = {
    extraMembers: quote?.members.additionalCount ?? 0,
    additionalCost: quote?.pricing.additionalMembersTotalVnd ?? 0,
    totalPrice: quote?.pricing.totalPriceVnd ?? 0,
  };
  const priceLabel = quoteReady
    ? `${pricing.totalPrice.toLocaleString('vi-VN')}đ`
    : quoteStatus === 'error'
      ? 'Không tính được giá'
      : 'Đang tính giá';
  const tierSurchargeTotal = quote?.pricing.doctorSurchargeTotalVnd ?? 0;

  const isContractActive = existingContract?.contractStatus === 'ACTIVE';
  const isExistingUnpaid =
    existingContract !== null &&
    UNPAID_REPLACEABLE_STATUSES.has(existingContract.contractStatus);

  const availableWards = useMemo(() => {
    if (!selectedCity) return [];
    return areas.find((a) => a.city === selectedCity)?.districts ?? [];
  }, [areas, selectedCity]);

  const composedHomeVisitAddress = useMemo(() => {
    const detail = addressDetail.trim();
    if (!detail) return '';
    if (selectedCity && selectedWard) {
      return `${detail}, ${selectedWard}, ${selectedCity}`;
    }
    return detail;
  }, [addressDetail, selectedCity, selectedWard]);

  // Nếu hồ sơ SELF đã thuộc 1 gói khác đang mở, tự động chuyển sang chế độ Đăng ký hộ
  const selfLockedByOther = intakeState.selfLockedByOtherContract ?? null;
  useEffect(() => {
    if (selfLockedByOther && registrationMode !== 'PROXY') {
      setRegistrationMode('PROXY');
    }
  }, [registrationMode, selfLockedByOther]);

  const effectiveOnSiteContactName =
    onSiteContactMode === 'OTHER' ? onSiteContactName.trim() : '';
  const effectiveOnSiteContactPhone =
    onSiteContactMode === 'OTHER' ? onSiteContactPhone.replace(/[\s.-]/g, '').trim() : '';
  const effectiveOnSiteContactRelation =
    onSiteContactMode === 'OTHER' ? onSiteContactRelation.trim() : '';

  /** Có thay đổi so với hợp đồng cũ hay không. */
  const isDirty = useMemo(() => {
    if (!existingContract || !isExistingUnpaid) return false;
    const currentCareGoals = (intakeState.householdHealthScreening.careGoals ?? '').trim();
    const currentAdditionalNotes = (
      intakeState.householdHealthScreening.additionalNotes ?? ''
    ).trim();
    const currentPatientIds = [...intakeState.selectedPatientIds].sort();
    const patientIdsChanged =
      existingContract.initialPatientIds.length > 0 &&
      (currentPatientIds.length !== existingContract.initialPatientIds.length ||
        currentPatientIds.some((id, idx) => id !== existingContract.initialPatientIds[idx]));

    return (
      existingContract.memberCount !== effectiveCount ||
      existingContract.additionalTerms !== additionalTerms.trim() ||
      existingContract.homeVisitAddress !== composedHomeVisitAddress ||
      existingContract.careGroupName !== careGroupName.trim() ||
      existingContract.onSiteContactName !== effectiveOnSiteContactName ||
      existingContract.onSiteContactPhone !== effectiveOnSiteContactPhone ||
      existingContract.onSiteContactRelation !== effectiveOnSiteContactRelation ||
      existingContract.initialCareGoals !== currentCareGoals ||
      existingContract.initialAdditionalNotes !== currentAdditionalNotes ||
      patientIdsChanged
    );
  }, [
    additionalTerms,
    careGroupName,
    composedHomeVisitAddress,
    effectiveCount,
    effectiveOnSiteContactName,
    effectiveOnSiteContactPhone,
    effectiveOnSiteContactRelation,
    existingContract,
    intakeState.householdHealthScreening.additionalNotes,
    intakeState.householdHealthScreening.careGoals,
    intakeState.selectedPatientIds,
    isExistingUnpaid,
  ]);

  const requiresReplacementConfirmation = Boolean(
    isExistingUnpaid &&
      existingContract &&
      (existingContract.familyRepSigned ||
        existingContract.contractStatus === 'PENDING_PAYMENT')
  );

  const goToTracking = (targetContractId: string) => {
    router.push(
      `${trackingPath}?contractId=${encodeURIComponent(targetContractId)}`
    );
  };

  const handleContinueExisting = () => {
    if (!existingContract) return;
    goToTracking(existingContract.id);
  };

  const handleInitiateContract = async (confirmedReplacement = false) => {
    if (!selectedPackage) {
      setSubmitError('Không tìm thấy gói chăm sóc để khởi tạo hợp đồng.');
      return;
    }

    // Chưa có giá chuẩn từ backend thì không cho gửi hồ sơ (tránh cam kết sai giá).
    if (!quoteReady) {
      setSubmitError(
        quoteStatus === 'error'
          ? 'Không tính được giá cho gói này. Vui lòng thử lại sau ít phút.'
          : 'Đang tính giá theo hạng cơ sở y tế và trình độ bác sĩ, vui lòng chờ trong giây lát.'
      );
      return;
    }

    // Không đổi gì so với hợp đồng chưa thanh toán thì đi tiếp, không tạo bản nháp mới.
    if (isExistingUnpaid && existingContract && !isDirty) {
      handleContinueExisting();
      return;
    }

    if (
      isExistingUnpaid &&
      existingContract &&
      requiresReplacementConfirmation &&
      !confirmedReplacement
    ) {
      setConfirmAction('replace');
      return;
    }

    const trimmedDetail = addressDetail.trim();
    if (areas.length > 0 && !selectedCity) {
      const msg = 'Vui lòng chọn Tỉnh/Thành phố cho địa chỉ Khám tại nhà.';
      setAddressError(msg);
      setSubmitError(msg);
      return;
    }
    if (areas.length > 0 && !selectedWard) {
      const msg = 'Vui lòng chọn Phường/Xã cho địa chỉ Khám tại nhà.';
      setAddressError(msg);
      setSubmitError(msg);
      return;
    }
    if (!isRealAddress(trimmedDetail)) {
      const msg = 'Vui lòng nhập đầy đủ địa chỉ chi tiết (số nhà, tên đường, ngõ/ngách).';
      setAddressError(msg);
      setSubmitError(msg);
      return;
    }
    if (composedHomeVisitAddress.length > 500) {
      const msg = 'Địa chỉ Khám tại nhà không được vượt quá 500 ký tự.';
      setAddressError(msg);
      setSubmitError(msg);
      return;
    }

    const trimmedCareGroupName = careGroupName.trim();
    if (trimmedCareGroupName.length > 120) {
      setSubmitError('Tên nhóm chăm sóc không được vượt quá 120 ký tự.');
      return;
    }

    if (onSiteContactMode === 'OTHER') {
      if (!effectiveOnSiteContactName || effectiveOnSiteContactName.length < 2) {
        const msg =
          'Vui lòng nhập họ tên người liên hệ tại điểm khám (tối thiểu 2 ký tự).';
        setOnSiteContactError(msg);
        setSubmitError(msg);
        return;
      }
      if (effectiveOnSiteContactName.length > 100) {
        const msg = 'Họ tên người liên hệ không được vượt quá 100 ký tự.';
        setOnSiteContactError(msg);
        setSubmitError(msg);
        return;
      }
      if (!effectiveOnSiteContactPhone || !ON_SITE_PHONE_REGEX.test(effectiveOnSiteContactPhone)) {
        const msg =
          'Vui lòng nhập số điện thoại Người liên hệ tại điểm khám hợp lệ (VD: 0901234567 hoặc +84901234567).';
        setOnSiteContactError(msg);
        setSubmitError(msg);
        return;
      }
      if (effectiveOnSiteContactRelation.length > 50) {
        const msg = 'Mối quan hệ người liên hệ không được vượt quá 50 ký tự.';
        setOnSiteContactError(msg);
        setSubmitError(msg);
        return;
      }
    }

    const trimmedTerms = additionalTerms.trim();
    if (trimmedTerms.length > 2000) {
      setSubmitError('Điều khoản / Ghi chú thỏa thuận bổ sung không được vượt quá 2000 ký tự.');
      return;
    }

    if ((intakeState.householdHealthScreening.careGoals?.length ?? 0) > 1500) {
      setSubmitError('Mục tiêu chăm sóc chính của gia đình không được vượt quá 1500 ký tự.');
      return;
    }
    if ((intakeState.householdHealthScreening.additionalNotes?.length ?? 0) > 1500) {
      setSubmitError('Lưu ý lâm sàng bổ sung cho bác sĩ không được vượt quá 1500 ký tự.');
      return;
    }

    if (!intakeState.isReady) {
      setSubmitError(
        intakeState.blockingMessage ||
          `Vui lòng khai báo đủ hồ sơ sức khỏe ban đầu cho ${effectiveCount} thành viên trước khi gửi bác sĩ thẩm định.`
      );
      return;
    }

    setAddressError(null);
    setOnSiteContactError(null);
    setSubmitError(null);
    setIsSlotConflict(false);
    setConfirmAction(null);
    setIsSubmitting(true);
    try {
      const created = await contractsApi.initiateFourPartyContract({
        packageId: selectedPackage.id,
        ...(resolvedFacilityId ? { facilityId: resolvedFacilityId } : {}),
        doctorId: resolvedDoctorId,
        memberCount: effectiveCount,
        patientIds: intakeState.selectedPatientIds,
        memberHealthDeclarations: intakeState.memberHealthDeclarations,
        householdHealthScreening: intakeState.householdHealthScreening,
        homeVisitAddress: composedHomeVisitAddress,
        ...(trimmedCareGroupName ? { careGroupName: trimmedCareGroupName } : {}),
        ...(onSiteContactMode === 'OTHER'
          ? {
              onSiteContactName: effectiveOnSiteContactName,
              onSiteContactPhone: effectiveOnSiteContactPhone,
              ...(effectiveOnSiteContactRelation
                ? { onSiteContactRelation: effectiveOnSiteContactRelation }
                : {}),
            }
          : {}),
        ...(matchSessionId ? { matchingSessionId: matchSessionId } : {}),
        ...(queueId ? { queueRequestId: queueId } : {}),
        ...(isExistingUnpaid && existingContract
          ? { replaceContractId: existingContract.id }
          : {}),
        ...(trimmedTerms ? { additionalTerms: trimmedTerms } : {}),
      });

      if (!created?.id) {
        throw new Error('Máy chủ không trả về mã hợp đồng vừa khởi tạo.');
      }

      if (typeof window !== 'undefined') {
        window.dispatchEvent(new Event(FAMILY_GATE_REFRESH_EVENT));
      }

      goToTracking(created.id);
    } catch (err) {
      setIsSlotConflict(isSlotConflictError(err));
      setSubmitError(
        err instanceof Error
          ? err.message
          : 'Không thể khởi tạo hợp đồng 4 bên. Vui lòng thử lại.'
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  /** Hủy bản nháp rồi quay về hồ sơ bác sĩ để chọn gói khác. */
  const handleCancelDraftAndReselect = async (confirmed = false) => {
    if (!existingContract || !resolvedDoctorId) return;
    if (requiresReplacementConfirmation && !confirmed) {
      setConfirmAction('cancel_reselect');
      return;
    }
    setSubmitError(null);
    setConfirmAction(null);
    setIsSubmitting(true);
    try {
      await contractsApi.cancelDraftContract(
        existingContract.id,
        'Hủy bản nháp để chọn lại gói chăm sóc'
      );
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new Event(FAMILY_GATE_REFRESH_EVENT));
      }
      router.push(`/doctors/${encodeURIComponent(resolvedDoctorId)}`);
    } catch (err) {
      setSubmitError(
        err instanceof Error
          ? err.message
          : 'Không thể hủy bản nháp hợp đồng. Vui lòng thử lại.'
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  useEffect(() => {
    if (!selectedPackage || !doctor) return;
    let active = true;
    const timer = setTimeout(() => {
      if (!active) return;
      setIsPreviewLoading(true);
      setPreviewError(null);

      contractsApi
        .previewFourPartyDraftPdf({
          packageId: selectedPackage.id,
          doctorId: resolvedDoctorId,
          ...(resolvedFacilityId ? { facilityId: resolvedFacilityId } : {}),
          memberCount: effectiveCount,
          ...(composedHomeVisitAddress
            ? { homeVisitAddress: composedHomeVisitAddress }
            : {}),
          ...(careGroupName.trim() ? { careGroupName: careGroupName.trim() } : {}),
          ...(onSiteContactMode === 'OTHER' && effectiveOnSiteContactName
            ? {
                onSiteContactName: effectiveOnSiteContactName,
                ...(effectiveOnSiteContactPhone
                  ? { onSiteContactPhone: effectiveOnSiteContactPhone }
                  : {}),
                ...(effectiveOnSiteContactRelation
                  ? { onSiteContactRelation: effectiveOnSiteContactRelation }
                  : {}),
              }
            : {}),
        })
        .then((blob) => {
          if (!active) return;
          const url = URL.createObjectURL(blob);
          setPreviewPdfUrl((prev) => {
            if (prev) URL.revokeObjectURL(prev);
            return url;
          });
        })
        .catch((err) => {
          if (!active) return;
          setPreviewError(
            err instanceof Error
              ? err.message
              : 'Không thể kết xuất bản xem trước PDF lúc này.'
          );
        })
        .finally(() => {
          if (active) setIsPreviewLoading(false);
        });
    }, 250);

    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [
    selectedPackage,
    doctor,
    resolvedDoctorId,
    resolvedFacilityId,
    effectiveCount,
    composedHomeVisitAddress,
    careGroupName,
    onSiteContactMode,
    effectiveOnSiteContactName,
    effectiveOnSiteContactPhone,
    effectiveOnSiteContactRelation,
  ]);

  if (isLoading) {
    return (
      <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs text-center text-xs text-slate-500">
        Đang tải thông tin gói chăm sóc và điều khoản hợp đồng...
      </div>
    );
  }

  if (loadError || !doctor || !selectedPackage) {
    return (
      <div className="bg-white rounded-2xl border border-rose-200 p-6 shadow-xs space-y-3">
        <h2 className="text-sm font-bold text-rose-800">
          Không thể tải thông tin đăng ký dịch vụ
        </h2>
        <p className="text-xs text-rose-700">
          {loadError || 'Không tìm thấy gói chăm sóc phù hợp từ bác sĩ đã chọn.'}
        </p>
        {resolvedDoctorId && (
          <Link
            href={`/doctors/${encodeURIComponent(resolvedDoctorId)}`}
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-primary hover:underline"
          >
            <span>Quay lại hồ sơ bác sĩ</span>
          </Link>
        )}
      </div>
    );
  }

  if (isContractActive) {
    return (
      <section
        data-testid="booking-contract-active"
        className="space-y-4 rounded-2xl border border-emerald-200 bg-white p-6 sm:p-8 text-center shadow-xs"
      >
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-700">
          <span className="material-symbols-outlined text-[30px]">verified</span>
        </div>
        <div className="space-y-2">
          <h1 className="text-lg sm:text-xl font-bold text-slate-900">
            Hợp đồng #{existingContract?.contractNumber} đã được kích hoạt
          </h1>
          <p className="mx-auto max-w-lg text-xs sm:text-sm text-slate-600 leading-relaxed">
            Gói chăm sóc gia đình đang có hiệu lực. Bạn không thể quay lại chỉnh sửa bước xác nhận
            gói, hãy tiếp tục quản lý hồ sơ tại Bảng điều khiển Gia đình.
          </p>
        </div>
        <Link
          href="/family"
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-700 px-4 py-2.5 text-xs sm:text-sm font-bold text-white transition-colors hover:bg-emerald-800"
        >
          <span className="material-symbols-outlined text-[18px]">dashboard</span>
          <span>Vào Bảng điều khiển Gia đình</span>
        </Link>
      </section>
    );
  }

  const reselectPackageHref =
    resolvedDoctorId != null
      ? `/doctors/${encodeURIComponent(resolvedDoctorId)}`
      : '/doctors';
  const blocksPackageReselect = Boolean(
    isExistingUnpaid &&
      existingContract &&
      (existingContract.familyRepSigned ||
        existingContract.contractStatus === 'PENDING_PAYMENT')
  );

  return (
    <section
      aria-label="Khởi tạo hợp đồng dịch vụ với bác sĩ"
      className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_340px] lg:items-start"
    >
      {/* Cột nội dung chính: Banner hợp đồng nháp (nếu có) + Xem trước PDF + Ghi chú */}
      <div className="space-y-4">
        {isExistingUnpaid && existingContract && (
          <div
            data-testid="booking-existing-contract-banner"
            className="flex flex-col gap-3 rounded-2xl border border-blue-200 bg-blue-50/80 p-4 sm:flex-row sm:items-center sm:justify-between"
          >
            <div className="min-w-0 space-y-1">
              <p className="truncate text-sm font-bold text-blue-950">
                Đang xem lại hợp đồng #{existingContract.contractNumber}
              </p>
              <p className="text-xs leading-relaxed text-blue-900">
                {isDirty
                  ? 'Bạn đã thay đổi thông tin đăng ký. Bấm xác nhận để hủy yêu cầu cũ và tạo yêu cầu mới.'
                  : existingContract.contractStatus === 'PENDING_DOCTOR_REVIEW'
                    ? 'Hồ sơ sức khỏe ban đầu đang chờ bác sĩ thẩm định. Bạn có thể tiếp tục theo dõi tiến độ mà không cần tạo yêu cầu mới.'
                    : 'Hợp đồng này chưa thanh toán. Bạn có thể đi tiếp sang bước ký mà không tạo hợp đồng mới.'}
              </p>
            </div>
            <button
              type="button"
              onClick={handleContinueExisting}
              className="inline-flex min-h-10 shrink-0 items-center justify-center gap-1.5 rounded-lg bg-primary px-4 text-xs font-semibold text-white transition-colors hover:bg-primary/90 cursor-pointer"
            >
              <span>
                {existingContract.contractStatus === 'PENDING_DOCTOR_REVIEW'
                  ? 'Tiếp tục theo dõi thẩm định'
                  : 'Tiếp tục tới bước ký'}
              </span>
              <span className="material-symbols-outlined text-[16px]">arrow_forward</span>
            </button>
          </div>
        )}

        {/* Thông tin nhóm chăm sóc & hình thức đăng ký */}
        <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6">
          {/* Khối thông tin nhóm chăm sóc & hình thức đăng ký */}
          <div className="space-y-4 rounded-xl border border-slate-200 bg-slate-50/70 p-4">
            <div className="space-y-1">
              <p className="text-sm font-semibold text-slate-900">
                Thông tin nhóm chăm sóc &amp; Hình thức đăng ký
              </p>
              <p className="text-xs text-slate-600">
                Đặt tên gợi nhớ để dễ phân biệt khi bạn quản lý nhiều gói chăm sóc cùng lúc (tối đa 3 gói đang mở trên một tài khoản).
              </p>
            </div>

            <div className="space-y-1">
              <label
                htmlFor="care-group-name-input"
                className="block text-xs font-semibold text-slate-700"
              >
                Tên nhóm chăm sóc (tùy chọn)
              </label>
              <input
                id="care-group-name-input"
                data-testid="care-group-name-input"
                type="text"
                maxLength={120}
                value={careGroupName}
                onChange={(e) => setCareGroupName(e.target.value)}
                placeholder="Ví dụ: Gia đình nhỏ Q.7, Bố mẹ Q.3..."
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
              />
            </div>

            <div className="space-y-1.5">
              <span className="block text-xs font-semibold text-slate-700">
                Hình thức đăng ký gói
              </span>
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                <button
                  type="button"
                  data-testid="registration-mode-self"
                  disabled={Boolean(selfLockedByOther)}
                  onClick={() => setRegistrationMode('SELF_INCLUDED')}
                  className={`flex flex-col items-start gap-0.5 rounded-xl border p-3 text-left transition-colors ${
                    registrationMode === 'SELF_INCLUDED'
                      ? 'border-primary bg-primary/5 text-slate-900'
                      : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                  } disabled:cursor-not-allowed disabled:opacity-55 cursor-pointer`}
                >
                  <span className="text-xs font-bold">Trực tiếp tham gia</span>
                  <span className="text-[11px] text-slate-600">
                    {selfLockedByOther
                      ? `Hồ sơ Chủ hộ đang thuộc ${selfLockedByOther.careGroupName || `HĐ #${selfLockedByOther.contractNumber || ''}`}`
                      : 'Bạn là một trong các thành viên được chăm sóc trong gói này'}
                  </span>
                </button>
                <button
                  type="button"
                  data-testid="registration-mode-proxy"
                  onClick={() => setRegistrationMode('PROXY')}
                  className={`flex flex-col items-start gap-0.5 rounded-xl border p-3 text-left transition-colors ${
                    registrationMode === 'PROXY'
                      ? 'border-primary bg-primary/5 text-slate-900'
                      : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                  } cursor-pointer`}
                >
                  <span className="text-xs font-bold">Đăng ký hộ cho người thân</span>
                  <span className="text-[11px] text-slate-600">
                    Bạn đại diện ký &amp; thanh toán; gói chăm sóc dành cho bố mẹ/người thân sống riêng
                  </span>
                </button>
              </div>
              {selfLockedByOther && (
                <p
                  data-testid="self-locked-proxy-notice"
                  className="rounded-lg border border-blue-200 bg-blue-50/70 px-3 py-2 text-xs text-blue-900"
                >
                  Hồ sơ Chủ hộ của bạn đã thuộc gói{' '}
                  <strong>
                    {selfLockedByOther.careGroupName ||
                      (selfLockedByOther.contractNumber
                        ? `HĐ #${selfLockedByOther.contractNumber}`
                        : 'đang mở')}
                  </strong>
                  . Gói mới này tự động áp dụng chế độ <strong>Đăng ký hộ cho người thân</strong>.
                </p>
              )}
            </div>
          </div>

          <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50/70 p-4">
            <div className="space-y-1">
              <p className="text-sm font-semibold text-slate-900">
                Địa chỉ Khám tại nhà <span className="text-rose-600">*</span>
              </p>
              <p className="text-xs text-slate-600">
                {registrationMode === 'PROXY'
                  ? `Nhập địa chỉ nơi người thân sinh sống để bác sĩ đến khám tại nhà cho gói này (không ghi đè địa chỉ cá nhân của tài khoản đại diện). Vui lòng chọn đủ ${effectiveCount} thành viên ở mục phía dưới.`
                  : `Hệ thống dùng địa chỉ này để đưa vào hợp đồng và tự động xếp lịch Khám tại nhà sau khi kích hoạt. Vui lòng hoàn tất hồ sơ sức khỏe ban đầu cho đủ ${effectiveCount} thành viên ở mục phía dưới để bác sĩ thẩm định trước khi ký.`}
              </p>
            </div>

            {areas.length > 0 && (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <label
                    htmlFor="home-visit-city-select"
                    className="block text-xs font-semibold text-slate-700"
                  >
                    1. Tỉnh / Thành phố
                  </label>
                  <select
                    id="home-visit-city-select"
                    value={selectedCity}
                    onChange={(e) => {
                      setSelectedCity(e.target.value);
                      setSelectedWard('');
                      setAddressError(null);
                    }}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                  >
                    <option value="">-- Chọn Tỉnh / Thành phố --</option>
                    {areas.map((area) => (
                      <option key={area.city} value={area.city}>
                        {area.city}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1">
                  <label
                    htmlFor="home-visit-ward-select"
                    className="block text-xs font-semibold text-slate-700"
                  >
                    Phường / Xã
                  </label>
                  <select
                    id="home-visit-ward-select"
                    value={selectedWard}
                    disabled={!selectedCity}
                    onChange={(e) => {
                      setSelectedWard(e.target.value);
                      setAddressError(null);
                    }}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 disabled:bg-slate-100 disabled:text-slate-400 focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                  >
                    <option value="">-- Chọn Phường / Xã --</option>
                    {availableWards.map((ward) => (
                      <option key={ward} value={ward}>
                        {ward}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            )}

            <div className="space-y-1">
              <label
                htmlFor="home-visit-detail-input"
                className="block text-xs font-semibold text-slate-700"
              >
                {areas.length > 0 ? '2. Địa chỉ chi tiết (Số nhà, tên đường, ngõ/ngách, tòa nhà)' : 'Địa chỉ Khám tại nhà chi tiết'}
              </label>
              <input
                id="home-visit-detail-input"
                type="text"
                maxLength={350}
                value={addressDetail}
                onChange={(e) => {
                  setAddressDetail(e.target.value);
                  setAddressError(null);
                }}
                placeholder="Ví dụ: Số 12, Ngõ 34 Đường Nguyễn Trãi, Tòa B"
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-500 focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
              />
            </div>

            {addressError && (
              <p role="alert" className="text-xs font-medium text-rose-700">
                {addressError}
              </p>
            )}
          </div>

          {/* người liên hệ tại điểm khám */}
          <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50/70 p-4">
            <div className="space-y-1">
              <p className="text-sm font-semibold text-slate-900">
                Người liên hệ đón tiếp tại điểm khám
              </p>
              <p className="text-xs text-slate-600">
                Số điện thoại này được hiển thị cho bác sĩ khi di chuyển đến khám tại nhà.
              </p>
            </div>

            <div className="flex flex-wrap gap-3">
              <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-800 cursor-pointer">
                <input
                  type="radio"
                  name="onsite-contact-mode"
                  data-testid="onsite-contact-mode-rep"
                  checked={onSiteContactMode === 'REPRESENTATIVE'}
                  onChange={() => {
                    setOnSiteContactMode('REPRESENTATIVE');
                    setOnSiteContactError(null);
                  }}
                  className="h-4 w-4 border-slate-300 text-primary"
                />
                <span>Chính tôi đón tiếp tại điểm khám</span>
              </label>
              <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-800 cursor-pointer">
                <input
                  type="radio"
                  name="onsite-contact-mode"
                  data-testid="onsite-contact-mode-other"
                  checked={onSiteContactMode === 'OTHER'}
                  onChange={() => {
                    setOnSiteContactMode('OTHER');
                    setOnSiteContactError(null);
                  }}
                  className="h-4 w-4 border-slate-300 text-primary"
                />
                <span>Người khác liên hệ tại điểm khám</span>
              </label>
            </div>

            {onSiteContactMode === 'OTHER' && (
              <div className="space-y-3 rounded-lg border border-slate-200 bg-white p-3.5">
                {(intakeState.selectedMembers ?? []).filter(
                  (m) => (m.relationshipToHead || '').trim().toUpperCase() !== 'SELF'
                ).length > 0 && (
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-[11px] font-medium text-slate-500">
                      Điền nhanh từ thành viên đã chọn:
                    </span>
                    {(intakeState.selectedMembers ?? [])
                      .filter((m) => (m.relationshipToHead || '').trim().toUpperCase() !== 'SELF')
                      .map((m) => (
                        <button
                          key={m.id}
                          type="button"
                          onClick={() => {
                            setOnSiteContactName(m.fullName);
                            setOnSiteContactRelation(
                              RELATIONSHIP_SHORT_LABEL[m.relationshipToHead] ||
                                m.relationshipToHead
                            );
                            setOnSiteContactError(null);
                          }}
                          className="rounded-full border border-primary/25 bg-primary/5 px-2.5 py-0.5 text-[11px] font-semibold text-primary hover:bg-primary/10 cursor-pointer"
                        >
                          {m.fullName}
                        </button>
                      ))}
                  </div>
                )}

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <div className="space-y-1">
                    <label
                      htmlFor="onsite-contact-name-input"
                      className="block text-xs font-semibold text-slate-700"
                    >
                      Họ tên Người liên hệ <span className="text-rose-600">*</span>
                    </label>
                    <input
                      id="onsite-contact-name-input"
                      data-testid="onsite-contact-name-input"
                      type="text"
                      maxLength={100}
                      value={onSiteContactName}
                      onChange={(e) => {
                        setOnSiteContactName(e.target.value);
                        setOnSiteContactError(null);
                      }}
                      placeholder="VD: Ông Nguyễn Văn Hùng"
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900"
                    />
                  </div>
                  <div className="space-y-1">
                    <label
                      htmlFor="onsite-contact-phone-input"
                      className="block text-xs font-semibold text-slate-700"
                    >
                      Số điện thoại <span className="text-rose-600">*</span>
                    </label>
                    <input
                      id="onsite-contact-phone-input"
                      data-testid="onsite-contact-phone-input"
                      type="tel"
                      maxLength={15}
                      value={onSiteContactPhone}
                      onChange={(e) => {
                        setOnSiteContactPhone(e.target.value);
                        setOnSiteContactError(null);
                      }}
                      placeholder="VD: 0909123456"
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900"
                    />
                  </div>
                  <div className="space-y-1">
                    <label
                      htmlFor="onsite-contact-relation-input"
                      className="block text-xs font-semibold text-slate-700"
                    >
                      Mối quan hệ (tùy chọn)
                    </label>
                    <input
                      id="onsite-contact-relation-input"
                      data-testid="onsite-contact-relation-input"
                      type="text"
                      maxLength={50}
                      value={onSiteContactRelation}
                      onChange={(e) => {
                        setOnSiteContactRelation(e.target.value);
                        setOnSiteContactError(null);
                      }}
                      placeholder="VD: Bố, Mẹ, Người chăm sóc"
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900"
                    />
                  </div>
                </div>

                {onSiteContactError && (
                  <p role="alert" className="text-xs font-medium text-rose-700">
                    {onSiteContactError}
                  </p>
                )}
              </div>
            )}
          </div>

          <div className="space-y-1.5 pt-1">
            <label
              htmlFor="additional-terms-input"
              className="block text-sm font-semibold text-slate-800"
            >
              Điều khoản / Ghi chú thỏa thuận bổ sung (tùy chọn)
            </label>
            <textarea
              id="additional-terms-input"
              rows={2}
              maxLength={2000}
              value={additionalTerms}
              onChange={(e) => setAdditionalTerms(e.target.value)}
              placeholder="Ví dụ: Yêu cầu khung giờ thăm khám ưu tiên, lưu ý tiền sử chăm sóc của gia đình..."
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-500 focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:outline-none"
            />
          </div>
        </div>

        {/* Khai báo hồ sơ sức khỏe ban đầu bắt buộc đủ memberCount thành viên */}
        <PreContractHealthIntakeSection
          requiredMemberCount={effectiveCount}
          initialPatientIds={existingContract?.initialPatientIds}
          registrationMode={registrationMode}
          replaceContractId={isExistingUnpaid ? existingContract?.id ?? null : null}
          initialScreeningPrefill={mergedScreeningPrefill}
          onChange={setIntakeState}
        />

        {/* Xem trước hợp đồng mẫu PDF trực tiếp */}
        <div
          data-testid="contract-legal-preview"
          className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6"
        >
          <div className="border-b border-slate-200 pb-3">
            <h1 className="text-base font-bold tracking-tight text-slate-900 sm:text-lg">
              Xem trước hợp đồng dịch vụ bác sĩ gia đình 4 bên
            </h1>
          </div>

          {previewError && (
            <p className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
              {previewError}
            </p>
          )}

          {isPreviewLoading ? (
            <div className="flex h-[75vh] min-h-[760px] items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-xs text-slate-600">
              Đang tải nội dung hợp đồng PDF...
            </div>
          ) : previewPdfUrl ? (
            <div className="overflow-hidden rounded-xl border border-slate-200 bg-slate-100">
              <iframe
                title="Xem trước hợp đồng dịch vụ bác sĩ gia đình 4 bên"
                src={previewPdfUrl}
                className="h-[75vh] min-h-[760px] w-full border-0"
              />
            </div>
          ) : null}
        </div>
      </div>

      {/* Rail tóm tắt + hành động chính */}
      <aside className="sticky bottom-0 z-20 -mx-4 border-t border-slate-200 bg-white/95 px-4 py-3 pb-[calc(0.75rem+env(safe-area-inset-bottom,0px))] backdrop-blur lg:sticky lg:top-6 lg:bottom-auto lg:z-auto lg:mx-0 lg:border-0 lg:bg-transparent lg:px-0 lg:py-0 lg:pb-0 lg:backdrop-blur-none">
        <div className="space-y-3 rounded-2xl bg-white lg:space-y-4 lg:border lg:border-slate-200 lg:p-5 lg:shadow-xs">
          {!doctor.isAvailable && (
            <div
              role="alert"
              data-testid="doctor-unavailable-banner"
              className="rounded-lg border border-amber-300 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-950 space-y-2"
            >
              <p className="font-semibold">
                Bác sĩ hiện đang tạm ngừng tiếp nhận hợp đồng mới hoặc đã đạt tối đa hạn mức hộ gia đình.
              </p>
              <Link
                href={`/doctors?packageId=${encodeURIComponent(selectedPackage.id)}&members=${effectiveCount}`}
                className="inline-flex items-center rounded-md border border-amber-400 bg-white px-2.5 py-1 text-xs font-semibold text-amber-950 hover:bg-amber-100"
              >
                Chọn bác sĩ khác đang mở nhận hồ sơ
              </Link>
            </div>
          )}

          {submitError && (
            <div
              role="alert"
              data-testid={isSlotConflict ? 'slot-conflict-alert' : 'submit-error-alert'}
              className="rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-800 space-y-2"
            >
              <p>{submitError}</p>
              {isSlotConflict && (
                <div className="flex flex-wrap gap-2 pt-1">
                  <Link
                    href={`/doctors?packageId=${encodeURIComponent(selectedPackage.id)}&members=${effectiveCount}`}
                    className="inline-flex items-center px-2.5 py-1 rounded-md bg-white border border-rose-300 text-xs font-semibold text-rose-800 hover:bg-rose-100"
                  >
                    Chọn bác sĩ khác còn lịch trống
                  </Link>
                  <Link
                    href={`/doctors/matching?packageId=${encodeURIComponent(selectedPackage.id)}&members=${effectiveCount}`}
                    className="inline-flex items-center px-2.5 py-1 rounded-md bg-[#0037c1] text-xs font-semibold text-white hover:bg-[#002c9a]"
                  >
                    Ghép nối bác sĩ tự động
                  </Link>
                </div>
              )}
            </div>
          )}

          {confirmAction && (
            <div
              role="alertdialog"
              aria-label="Xác nhận hủy hợp đồng hiện tại"
              data-testid="booking-replace-confirm"
              className="space-y-2 rounded-lg border border-amber-300 bg-amber-50 p-3.5"
            >
              <p className="text-sm font-bold text-amber-950">
                Hợp đồng #{existingContract?.contractNumber} đã được ký
              </p>
              <p className="text-xs leading-relaxed text-amber-900">
                {confirmAction === 'cancel_reselect'
                  ? 'Thao tác này sẽ hủy hợp đồng hiện tại và các mã VietQR đang chờ trước khi quay lại hồ sơ bác sĩ chọn gói khác. Bạn chắc chắn muốn tiếp tục?'
                  : 'Thao tác này sẽ hủy hợp đồng hiện tại và các mã VietQR đang chờ trước khi tạo hợp đồng mới. Bạn chắc chắn muốn tiếp tục?'}
              </p>
              <div className="flex flex-wrap gap-2 pt-1">
                <button
                  type="button"
                  disabled={isSubmitting}
                  onClick={() =>
                    void (confirmAction === 'cancel_reselect'
                      ? handleCancelDraftAndReselect(true)
                      : handleInitiateContract(true))
                  }
                  className="inline-flex min-h-10 items-center justify-center rounded-lg bg-amber-700 px-3.5 text-xs font-semibold text-white transition-colors hover:bg-amber-800 disabled:opacity-60 cursor-pointer"
                >
                  {confirmAction === 'cancel_reselect'
                    ? 'Xác nhận hủy & chọn lại gói'
                    : 'Xác nhận hủy & tạo mới'}
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmAction(null)}
                  className="inline-flex min-h-10 items-center justify-center rounded-lg border border-amber-300 bg-white px-3.5 text-xs font-semibold text-amber-900 transition-colors hover:bg-amber-100 cursor-pointer"
                >
                  Giữ hợp đồng hiện tại
                </button>
              </div>
            </div>
          )}

          {/* Mobile: gói + giá + CTA trong thanh dính đáy */}
          <div className="space-y-2 lg:hidden">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p
                  data-testid="mobile-package-name"
                  className="truncate text-xs font-semibold text-slate-900"
                >
                  {selectedPackage.packageName}
                </p>
                <p className="text-xs text-slate-500">
                  {selectedPackage.durationMonths} tháng ·{' '}
                  {effectiveCount} thành viên
                </p>
              </div>
              <p
                data-testid="mobile-package-total"
                className={`shrink-0 text-lg font-bold tabular-nums ${
                  quoteReady ? 'text-primary' : 'text-xs font-semibold text-slate-500'
                }`}
              >
                {priceLabel}
              </p>
            </div>
            {quoteReady && tierSurchargeTotal > 0 && (
              <p
                data-testid="mobile-tier-surcharge"
                className="text-xs text-slate-600 tabular-nums"
              >
                Phụ thu hạng: +{tierSurchargeTotal.toLocaleString('vi-VN')}đ
              </p>
            )}
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={isSubmitting || !doctor.isAvailable || !quoteReady}
                onClick={() => void handleInitiateContract()}
                className="inline-flex min-h-11 flex-1 items-center justify-center rounded-lg bg-primary px-4 text-sm font-semibold text-white transition-colors hover:bg-primary/90 disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer"
              >
                {isSubmitting
                  ? 'Đang gửi hồ sơ thẩm định...'
                  : isExistingUnpaid && !isDirty
                    ? 'Tiếp tục theo dõi hồ sơ'
                    : 'Gửi hồ sơ thẩm định'}
              </button>
              <Link
                href={reselectPackageHref}
                data-testid="mobile-reselect-package"
                className="inline-flex min-h-11 shrink-0 items-center justify-center rounded-lg border border-slate-200 px-3 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50"
              >
                Chọn lại gói
              </Link>
            </div>
            {isExistingUnpaid && blocksPackageReselect && (
              <button
                type="button"
                disabled={isSubmitting}
                onClick={() => void handleCancelDraftAndReselect(false)}
                className="w-full rounded-lg border border-rose-200 px-3 py-2 text-xs font-semibold text-rose-700 transition-colors hover:bg-rose-50 disabled:opacity-60 cursor-pointer"
              >
                Hủy hợp đồng nháp &amp; chọn lại gói
              </button>
            )}
          </div>

          {/* Desktop: bảng tóm tắt đầy đủ */}
          <div className="hidden space-y-4 lg:block">
            <div className="space-y-1">
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                Tổng thanh toán
              </p>
              <p
                data-testid="desktop-package-total"
                className={`text-2xl font-bold tabular-nums ${
                  quoteReady ? 'text-primary' : 'text-sm font-semibold text-slate-500'
                }`}
              >
                {priceLabel}
              </p>
            </div>

            <Separator />

            <div className="space-y-1.5 text-sm">
              <p className="font-semibold text-slate-900">{selectedPackage.packageName}</p>
              {careGroupName.trim() && (
                <p className="text-xs text-slate-600">
                  <span className="font-semibold text-slate-900">Nhóm:</span>{' '}
                  {careGroupName.trim()}
                </p>
              )}
              {registrationMode === 'PROXY' && (
                <p className="inline-flex rounded-full bg-blue-50 px-2 py-0.5 text-[11px] font-semibold text-blue-800">
                  Đăng ký hộ cho người thân
                </p>
              )}
              <p className="text-slate-600">
                {selectedPackage.durationMonths} tháng · Giá gốc{' '}
                <span className="tabular-nums">
                  {selectedPackage.basePrice.toLocaleString('vi-VN')}đ
                </span>
              </p>
              <p className="text-xs text-slate-600">
                <span className="font-semibold text-slate-900">Bác sĩ:</span>{' '}
                <span>
                  {doctor.academicTitle
                    ? `${doctor.academicTitle} ${doctor.doctorName}`
                    : doctor.doctorName}
                </span>
              </p>
              {doctor.facility?.facilityName && (
                <p className="text-xs text-slate-600">
                  <span className="font-semibold text-slate-900">Cơ sở y tế:</span>{' '}
                  <span>{doctor.facility.facilityName}</span>
                </p>
              )}
              {pricing.additionalCost > 0 && (
                <p className="text-xs text-slate-600">
                  <span className="font-semibold text-slate-900">
                    Phụ phí {pricing.extraMembers} thành viên bổ sung:
                  </span>{' '}
                  <span className="tabular-nums">{pricing.additionalCost.toLocaleString('vi-VN')}đ</span>
                </p>
              )}
              {quote?.pricing.facilityTier && (
                <div data-testid="tier-surcharge-breakdown" className="text-xs text-slate-600">
                  <p>
                    <span className="font-semibold text-slate-900">Hạng:</span>{' '}
                    {facilityTierLabel(quote.pricing.facilityTier)} ·{' '}
                    {doctorGroupLabel(quote.pricing.doctorGroup)}
                  </p>
                  {tierSurchargeTotal > 0 ? (
                    <p>
                      <span className="font-semibold text-slate-900">Phụ thu theo hạng:</span>{' '}
                      <span className="tabular-nums">
                        {tierSurchargeTotal.toLocaleString('vi-VN')}đ
                      </span>{' '}
                      ({quote.benefits.quotas.homeVisits} lượt tại nhà ×{' '}
                      {(quote.pricing.doctorSurchargePerVisitVnd ?? 0).toLocaleString('vi-VN')}đ
                      {(quote.benefits.quotas.videoConsultations ?? 0) > 0 &&
                        ` + ${quote.benefits.quotas.videoConsultations} lượt video × ${(quote.pricing.tierSurchargePerVideoVnd ?? 0).toLocaleString('vi-VN')}đ`}
                      )
                    </p>
                  ) : (
                    <p>Mức cơ bản, không phụ thu.</p>
                  )}
                </div>
              )}
            </div>

            <Separator />

            <div className="space-y-2">
              <button
                type="button"
                disabled={isSubmitting || !doctor.isAvailable || !quoteReady}
                onClick={() => void handleInitiateContract()}
                className="inline-flex min-h-11 w-full items-center justify-center rounded-lg bg-primary px-5 text-sm font-semibold text-white transition-colors hover:bg-primary/90 disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer"
              >
                {isSubmitting
                  ? 'Đang gửi hồ sơ để Bác sĩ thẩm định...'
                  : isExistingUnpaid && !isDirty
                    ? 'Tiếp tục theo dõi hợp đồng hiện có'
                    : 'Gửi hồ sơ để Bác sĩ thẩm định'}
              </button>
              <Link
                href={reselectPackageHref}
                className="inline-flex min-h-10 w-full items-center justify-center rounded-lg border border-slate-200 px-4 text-sm font-semibold text-slate-700 transition-colors hover:bg-slate-50"
              >
                Chọn lại gói
              </Link>
              {isExistingUnpaid && blocksPackageReselect && (
                <button
                  type="button"
                  disabled={isSubmitting}
                  onClick={() => void handleCancelDraftAndReselect(false)}
                  className="inline-flex min-h-10 w-full items-center justify-center rounded-lg border border-rose-200 px-4 text-sm font-semibold text-rose-700 transition-colors hover:bg-rose-50 disabled:opacity-60 cursor-pointer"
                >
                  Hủy hợp đồng nháp &amp; chọn lại gói
                </button>
              )}
              <p className="pt-1 text-center text-xs text-slate-500">
                Bước tiếp theo: Bác sĩ thẩm định sức khỏe ban đầu (tối đa 24h)
              </p>
            </div>
          </div>
        </div>
      </aside>
    </section>
  );
}
