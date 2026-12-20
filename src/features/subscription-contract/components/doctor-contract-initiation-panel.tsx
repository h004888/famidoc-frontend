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
  /** Số thành viên được chỉ định (URL / phiên gợi ý); bỏ trống thì lấy mức tối thiểu của gói. */
  requestedMembers?: number;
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

/** Đồng bộ với máy chủ: di động 10 số (03/05/07/08/09), cố định 11 số (02x), chấp nhận +84 thay cho 0. */
const ON_SITE_PHONE_REGEX = /^(?:0|\+84)(?:[35789]\d{8}|2\d{9})$/;
const PERSON_NAME_REGEX = /^[\p{L}\s]+$/u;
const MIN_ADDRESS_DETAIL_LENGTH = 5;

function isMeaningfulAddressDetail(value: string): boolean {
  const trimmed = value.trim();
  return trimmed.length >= MIN_ADDRESS_DETAIL_LENGTH && /[\p{L}\d]/u.test(trimmed);
}

type PanelField =
  | 'city'
  | 'ward'
  | 'addressDetail'
  | 'careGroupName'
  | 'onSiteName'
  | 'onSitePhone'
  | 'onSiteRelation'
  | 'additionalTerms';

/** Thứ tự kiểm tra khi bấm gửi, cũng là thứ tự focus tới ô lỗi đầu tiên. */
const PANEL_FIELD_ORDER: PanelField[] = [
  'careGroupName',
  'city',
  'ward',
  'addressDetail',
  'onSiteName',
  'onSitePhone',
  'onSiteRelation',
  'additionalTerms',
];

const PANEL_FIELD_ELEMENT_ID: Record<PanelField, string> = {
  city: 'home-visit-city-select',
  ward: 'home-visit-ward-select',
  addressDetail: 'home-visit-detail-input',
  careGroupName: 'care-group-name-input',
  onSiteName: 'onsite-contact-name-input',
  onSitePhone: 'onsite-contact-phone-input',
  onSiteRelation: 'onsite-contact-relation-input',
  additionalTerms: 'additional-terms-input',
};

interface PanelFieldValues {
  hasAreas: boolean;
  city: string;
  ward: string;
  addressDetail: string;
  careGroupName: string;
  onSiteName: string;
  onSitePhone: string;
  onSiteRelation: string;
  additionalTerms: string;
}

function normalizePhoneInput(raw: string): string {
  return raw.replace(/[\s.-]/g, '').trim();
}

function formatLockedContractLabel(
  packageName?: string | null,
  careGroupName?: string | null
): string | null {
  const pkg = packageName?.trim() || '';
  const rawGroup = careGroupName?.trim() || '';
  const isInternalContractCode =
    /^(?:HĐ\s*)?#?[A-Z]{1,4}[0-9A-Z-]{6,}$/i.test(rawGroup) ||
    /^HĐ\s*#/i.test(rawGroup);
  const group = isInternalContractCode ? '' : rawGroup;
  if (pkg && group && pkg.toLowerCase() !== group.toLowerCase()) {
    return `${pkg} · ${group}`;
  }
  return pkg || group || null;
}

/** Kiểm tra một ô của form; dùng chung cho lúc rời ô (blur) và lúc bấm gửi. */
function validatePanelField(field: PanelField, v: PanelFieldValues): string | null {
  switch (field) {
    case 'city':
      return v.hasAreas && !v.city
        ? 'Vui lòng chọn Tỉnh/Thành phố cho địa chỉ Khám tại nhà.'
        : null;
    case 'ward':
      return v.hasAreas && !v.ward
        ? 'Vui lòng chọn Phường/Xã cho địa chỉ Khám tại nhà.'
        : null;
    case 'addressDetail': {
      const detail = v.addressDetail.trim();
      if (!isRealAddress(detail) || !isMeaningfulAddressDetail(detail)) {
        return `Vui lòng nhập đầy đủ địa chỉ chi tiết (số nhà, tên đường, ngõ/ngách), tối thiểu ${MIN_ADDRESS_DETAIL_LENGTH} ký tự.`;
      }
      const composedLength = [detail, v.ward, v.city].filter(Boolean).join(', ').length;
      return composedLength > 500
        ? 'Địa chỉ Khám tại nhà không được vượt quá 500 ký tự.'
        : null;
    }
    case 'careGroupName':
      return v.careGroupName.trim().length > 120
        ? 'Tên nhóm chăm sóc không được vượt quá 120 ký tự.'
        : null;
    case 'onSiteName': {
      const name = v.onSiteName.trim();
      if (name.length < 2) {
        return 'Vui lòng nhập họ tên người liên hệ tại điểm khám (tối thiểu 2 ký tự).';
      }
      if (name.length > 100) return 'Họ tên người liên hệ không được vượt quá 100 ký tự.';
      if (!PERSON_NAME_REGEX.test(name) || (name.match(/\p{L}/gu)?.length ?? 0) < 2) {
        return 'Họ tên người liên hệ chỉ được chứa chữ cái và khoảng trắng.';
      }
      return null;
    }
    case 'onSitePhone': {
      const phone = normalizePhoneInput(v.onSitePhone);
      if (!phone) return 'Vui lòng nhập số điện thoại người liên hệ tại điểm khám.';
      return ON_SITE_PHONE_REGEX.test(phone)
        ? null
        : 'Số điện thoại không hợp lệ: di động 10 số bắt đầu bằng 03/05/07/08/09 (VD: 0901234567), cố định 11 số bắt đầu bằng 02, hoặc dạng +84.';
    }
    case 'onSiteRelation':
      return v.onSiteRelation.trim().length > 50
        ? 'Mối quan hệ người liên hệ không được vượt quá 50 ký tự.'
        : null;
    case 'additionalTerms':
      return v.additionalTerms.trim().length > 2000
        ? 'Điều khoản / Ghi chú thỏa thuận bổ sung không được vượt quá 2000 ký tự.'
        : null;
  }
}

function withFieldError(
  prev: Partial<Record<PanelField, string>>,
  field: PanelField,
  error: string | null
): Partial<Record<PanelField, string>> {
  if (error) return prev[field] === error ? prev : { ...prev, [field]: error };
  if (!prev[field]) return prev;
  const next = { ...prev };
  delete next[field];
  return next;
}

/** Chuẩn hóa tên phường/xã để so khớp: bỏ hoa/thường, dấu cách thừa và tiền tố hành chính. */
function normalizeAreaName(value: string): string {
  return value
    .toLocaleLowerCase('vi')
    .replace(/^(phường|xã|thị trấn|đặc khu|p\.|x\.|tt\.)\s*/u, '')
    .replace(/\s+/g, ' ')
    .trim();
}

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
        (w) => normalizeAreaName(w) === normalizeAreaName(candidateWard),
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
  const [fieldErrors, setFieldErrors] = useState<Partial<Record<PanelField, string>>>({});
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
  const [memberCount, setMemberCount] = useState<number>(1);
  const [memberCountNotice, setMemberCountNotice] = useState<string | null>(null);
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
        let desiredMembersInput = requestedMembers ?? 1;
        // Chỉ báo "đã điều chỉnh" khi số thành viên thật sự được chỉ định, không báo cho giá trị mặc định.
        let hasExplicitMembers = typeof requestedMembers === 'number';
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
          hasExplicitMembers = true;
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
              'Yêu cầu hàng chờ chưa được Admin phân công bác sĩ hoặc đã hết hiệu lực.'
            );
          }
          resolvedPackageId = queue.package?.id ?? queue.packageId;
          targetDoctorId = queue.doctor.id;
          desiredMembersInput = queue.memberCount;
          hasExplicitMembers = true;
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

        // Không tự đổi sang gói khác khi gói được chọn không thuộc bác sĩ: tránh gửi sai gói/sai giá.
        const matchedPackage =
          doctorDetail.carePackages.find((pkg) => pkg.id === resolvedPackageId) ??
          (fallbackPkgFromSource?.id === resolvedPackageId ? fallbackPkgFromSource : null);
        if (!matchedPackage) {
          throw new Error(
            contract
              ? 'Gói chăm sóc của hợp đồng này hiện không còn được bác sĩ cung cấp. Vui lòng tiếp tục theo dõi hợp đồng hoặc hủy bản nháp để chọn lại gói.'
              : 'Gói chăm sóc đã chọn không thuộc danh sách gói của bác sĩ này hoặc đã ngừng cung cấp. Vui lòng quay lại hồ sơ bác sĩ để chọn lại gói.'
          );
        }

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
        // #10: báo rõ khi số thành viên trên đường dẫn bị điều chỉnh theo giới hạn của gói.
        const requestedRaw = Number.isFinite(desiredMembersInput)
          ? Math.trunc(desiredMembersInput)
          : desiredMembers;
        setMemberCountNotice(
          !contractContext && hasExplicitMembers && requestedRaw !== clampedMembers
            ? clampedMembers > requestedRaw
              ? `Gói "${matchedPackage.packageName}" đã bao gồm tối thiểu ${minMembers} thành viên nên số thành viên được điều chỉnh từ ${requestedRaw} lên ${clampedMembers}.`
              : `Gói "${matchedPackage.packageName}" chỉ cho phép tối đa ${packageCap} thành viên nên số thành viên được điều chỉnh từ ${requestedRaw} xuống ${clampedMembers}.`
            : null
        );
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
        ? {
            matchingSessionId: matchSessionId,
            ...(resolvedDoctorId ? { doctorId: resolvedDoctorId } : {}),
          }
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
      // Bỏ phần phường/tỉnh bị lặp ở cuối địa chỉ chi tiết (dữ liệu cũ đã gồm sẵn).
      const parts = detail.split(',').map((p) => p.trim()).filter(Boolean);
      while (
        parts.length > 1 &&
        [normalizeAreaName(selectedWard), normalizeAreaName(selectedCity)].includes(
          normalizeAreaName(parts[parts.length - 1]!)
        )
      ) {
        parts.pop();
      }
      return `${parts.join(', ')}, ${selectedWard}, ${selectedCity}`;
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
    onSiteContactMode === 'OTHER' ? normalizePhoneInput(onSiteContactPhone) : '';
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

  const currentFieldValues: PanelFieldValues = {
    hasAreas: areas.length > 0,
    city: selectedCity,
    ward: selectedWard,
    addressDetail,
    careGroupName,
    onSiteName: onSiteContactName,
    onSitePhone: onSiteContactPhone,
    onSiteRelation: onSiteContactRelation,
    additionalTerms,
  };

  const isFieldActive = (field: PanelField) =>
    onSiteContactMode === 'OTHER' ||
    !['onSiteName', 'onSitePhone', 'onSiteRelation'].includes(field);

  /** Rời khỏi ô → kiểm tra và hiện lỗi ngay. */
  const handleFieldBlur = (field: PanelField) => {
    const error = validatePanelField(field, currentFieldValues);
    setFieldErrors((prev) => withFieldError(prev, field, error));
  };

  /** Đang gõ: chỉ kiểm tra lại ô đã hiện lỗi để lỗi tự biến mất khi đã sửa đúng. */
  const revalidateIfShown = (field: PanelField, overrides: Partial<PanelFieldValues>) => {
    setFieldErrors((prev) =>
      prev[field]
        ? withFieldError(
            prev,
            field,
            validatePanelField(field, { ...currentFieldValues, ...overrides })
          )
        : prev
    );
  };

  const clearFieldErrors = (fields: PanelField[]) => {
    setFieldErrors((prev) => fields.reduce((acc, f) => withFieldError(acc, f, null), prev));
  };

  const fieldErrorId = (field: PanelField) => `${PANEL_FIELD_ELEMENT_ID[field]}-error`;
  const fieldA11yProps = (field: PanelField) =>
    fieldErrors[field]
      ? { 'aria-invalid': true as const, 'aria-describedby': fieldErrorId(field) }
      : {};
  const renderFieldError = (field: PanelField) =>
    fieldErrors[field] ? (
      <p
        id={fieldErrorId(field)}
        role="alert"
        data-testid={`field-error-${field}`}
        className="text-[11px] font-medium text-rose-700"
      >
        {fieldErrors[field]}
      </p>
    ) : null;

  /** Kiểm tra toàn bộ ô khi bấm gửi; trả về lỗi đầu tiên để focus tới. */
  const validateAllPanelFields = (): { field: PanelField; message: string } | null => {
    const nextErrors: Partial<Record<PanelField, string>> = {};
    let first: { field: PanelField; message: string } | null = null;
    for (const field of PANEL_FIELD_ORDER) {
      if (!isFieldActive(field)) continue;
      const error = validatePanelField(field, currentFieldValues);
      if (error) {
        nextErrors[field] = error;
        first ??= { field, message: error };
      }
    }
    setFieldErrors(nextErrors);
    return first;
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

    const firstInvalid = validateAllPanelFields();
    if (firstInvalid) {
      setSubmitError(firstInvalid.message);
      document.getElementById(PANEL_FIELD_ELEMENT_ID[firstInvalid.field])?.focus();
      return;
    }
    const trimmedCareGroupName = careGroupName.trim();
    const trimmedTerms = additionalTerms.trim();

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

    setFieldErrors({});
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
        isProxyRegistration: registrationMode === 'PROXY',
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

  // Khóa ổn định cho danh sách thành viên (mảng mới được tạo mỗi lần hồ sơ thay đổi).
  const previewPatientIdsKey = intakeState.selectedPatientIds.join(',');
  const previewAdditionalTerms = additionalTerms.trim();

  useEffect(() => {
    if (!selectedPackage || !doctor) return;
    let active = true;
    const previewPatientIds = previewPatientIdsKey ? previewPatientIdsKey.split(',') : [];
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
          ...(previewPatientIds.length > 0 ? { patientIds: previewPatientIds } : {}),
          ...(composedHomeVisitAddress
            ? { homeVisitAddress: composedHomeVisitAddress }
            : {}),
          ...(careGroupName.trim() ? { careGroupName: careGroupName.trim() } : {}),
          ...(onSiteContactMode === 'OTHER' && effectiveOnSiteContactName
            ? { onSiteContactName: effectiveOnSiteContactName }
            : {}),
          ...(onSiteContactMode === 'OTHER' && effectiveOnSiteContactPhone
            ? { onSiteContactPhone: effectiveOnSiteContactPhone }
            : {}),
          ...(onSiteContactMode === 'OTHER' && effectiveOnSiteContactRelation
            ? { onSiteContactRelation: effectiveOnSiteContactRelation }
            : {}),
          ...(previewAdditionalTerms ? { additionalTerms: previewAdditionalTerms } : {}),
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
    }, 800);

    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [
    selectedPackage,
    doctor,
    previewPatientIdsKey,
    previewAdditionalTerms,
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
        <div className="flex flex-wrap gap-4">
          {contractId && (
            <Link
              href={`${trackingPath}?contractId=${encodeURIComponent(contractId)}`}
              className="inline-flex items-center gap-1.5 text-sm font-semibold text-primary hover:underline"
            >
              <span>Tiếp tục theo dõi hợp đồng</span>
            </Link>
          )}
          {(resolvedDoctorId ?? doctorIdProp) && (
            <Link
              href={`/doctors/${encodeURIComponent((resolvedDoctorId ?? doctorIdProp)!)}`}
              className="inline-flex items-center gap-1.5 text-sm font-semibold text-primary hover:underline"
            >
              <span>Quay lại hồ sơ bác sĩ</span>
            </Link>
          )}
        </div>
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
            Hợp đồng đã được kích hoạt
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

  // #13: hợp đồng đang chờ của chính gia đình đã được tính vào hạn mức của bác sĩ,
  // nên không coi bác sĩ là "hết chỗ" khi gia đình quay lại / thay thế bản nháp với cùng bác sĩ.
  const ownsDoctorSlot = Boolean(
    isExistingUnpaid &&
      existingContract?.doctorId &&
      existingContract.doctorId === resolvedDoctorId
  );
  const isDoctorBlocked = !doctor.isAvailable && !ownsDoctorSlot;
  // #12: cơ sở y tế trên đường dẫn khác cơ sở của bác sĩ → hệ thống dùng cơ sở của bác sĩ và báo rõ.
  const facilityMismatch = Boolean(
    facilityIdProp && doctor.facility?.id && facilityIdProp !== doctor.facility.id
  );
  const homeVisitsQuota =
    quote?.benefits.quotas.homeVisits ?? selectedPackage.periodicVisitsQuota;
  const videoQuota =
    quote?.benefits.quotas.videoConsultations ?? selectedPackage.telehealthQuota;
  const basePriceDisplay = quote?.pricing.basePriceVnd ?? selectedPackage.basePrice;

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
                Đang xem lại hợp đồng hiện tại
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
                onChange={(e) => {
                  setCareGroupName(e.target.value);
                  revalidateIfShown('careGroupName', { careGroupName: e.target.value });
                }}
                onBlur={() => handleFieldBlur('careGroupName')}
                {...fieldA11yProps('careGroupName')}
                placeholder="Ví dụ: Gia đình nhỏ Q.7, Bố mẹ Q.3..."
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none aria-invalid:border-rose-400 aria-invalid:bg-rose-50/40"
              />
              {renderFieldError('careGroupName')}
            </div>

            <div className="space-y-1.5">
              <span
                id="member-count-label"
                className="block text-xs font-semibold text-slate-700"
              >
                Số thành viên tham gia gói
              </span>
              <div className="flex flex-wrap items-center gap-3">
                <div
                  role="group"
                  aria-labelledby="member-count-label"
                  className="inline-flex items-center overflow-hidden rounded-lg border border-slate-300 bg-white"
                >
                  <button
                    type="button"
                    data-testid="member-count-decrease"
                    aria-label="Giảm số thành viên"
                    disabled={effectiveCount <= minPkgMembers}
                    onClick={() => {
                      setMemberCount(Math.max(minPkgMembers, effectiveCount - 1));
                      setMemberCountNotice(null);
                    }}
                    className="flex h-9 w-9 items-center justify-center text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:text-slate-300 cursor-pointer"
                  >
                    <span className="material-symbols-outlined text-[18px]">remove</span>
                  </button>
                  <span
                    data-testid="member-count-value"
                    aria-live="polite"
                    className="min-w-10 border-x border-slate-200 px-3 text-center text-sm font-semibold tabular-nums text-slate-900"
                  >
                    {effectiveCount}
                  </span>
                  <button
                    type="button"
                    data-testid="member-count-increase"
                    aria-label="Tăng số thành viên"
                    disabled={effectiveCount >= maxPkgMembers}
                    onClick={() => {
                      setMemberCount(Math.min(maxPkgMembers, effectiveCount + 1));
                      setMemberCountNotice(null);
                    }}
                    className="flex h-9 w-9 items-center justify-center text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:text-slate-300 cursor-pointer"
                  >
                    <span className="material-symbols-outlined text-[18px]">add</span>
                  </button>
                </div>
                <span className="text-[11px] text-slate-600">
                  Gói đã gồm {minPkgMembers} thành viên · tối đa {maxPkgMembers} thành viên
                </span>
              </div>
              {memberCountNotice && (
                <p
                  role="status"
                  data-testid="member-count-notice"
                  className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900"
                >
                  {memberCountNotice}
                </p>
              )}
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
                      ? (() => {
                          const label = formatLockedContractLabel(
                            selfLockedByOther.packageName,
                            selfLockedByOther.careGroupName
                          );
                          return label
                            ? `Hồ sơ Chủ hộ đang thuộc gói ${label}`
                            : 'Hồ sơ Chủ hộ đang thuộc một gói chăm sóc khác';
                        })()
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
                    Bạn đại diện ký &amp; thanh toán; gói chăm sóc dành cho người thân 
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
                    {formatLockedContractLabel(
                      selfLockedByOther.packageName,
                      selfLockedByOther.careGroupName
                    ) || 'chăm sóc đang hoạt động'}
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
                      // Đổi tỉnh làm phường phải chọn lại: không báo lỗi phường cho tới khi người dùng rời ô đó.
                      clearFieldErrors(['ward']);
                      revalidateIfShown('city', { city: e.target.value, ward: '' });
                      revalidateIfShown('addressDetail', { city: e.target.value, ward: '' });
                    }}
                    onBlur={() => handleFieldBlur('city')}
                    {...fieldA11yProps('city')}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none aria-invalid:border-rose-400 aria-invalid:bg-rose-50/40"
                  >
                    <option value="">-- Chọn Tỉnh / Thành phố --</option>
                    {areas.map((area) => (
                      <option key={area.city} value={area.city}>
                        {area.city}
                      </option>
                    ))}
                  </select>
                  {renderFieldError('city')}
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
                      revalidateIfShown('ward', { ward: e.target.value });
                      revalidateIfShown('addressDetail', { ward: e.target.value });
                    }}
                    onBlur={() => handleFieldBlur('ward')}
                    {...fieldA11yProps('ward')}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 disabled:bg-slate-100 disabled:text-slate-400 focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none aria-invalid:border-rose-400 aria-invalid:bg-rose-50/40"
                  >
                    <option value="">-- Chọn Phường / Xã --</option>
                    {availableWards.map((ward) => (
                      <option key={ward} value={ward}>
                        {ward}
                      </option>
                    ))}
                  </select>
                  {renderFieldError('ward')}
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
                  revalidateIfShown('addressDetail', { addressDetail: e.target.value });
                }}
                onBlur={() => handleFieldBlur('addressDetail')}
                {...fieldA11yProps('addressDetail')}
                placeholder="Ví dụ: Số 12, Ngõ 34 Đường Nguyễn Trãi, Tòa B"
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-500 focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none aria-invalid:border-rose-400 aria-invalid:bg-rose-50/40"
              />
              {renderFieldError('addressDetail')}
            </div>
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
                    clearFieldErrors(['onSiteName', 'onSitePhone', 'onSiteRelation']);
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
                  onChange={() => setOnSiteContactMode('OTHER')}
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
                            const relation =
                              RELATIONSHIP_SHORT_LABEL[m.relationshipToHead] ||
                              m.relationshipToHead;
                            setOnSiteContactName(m.fullName);
                            setOnSiteContactRelation(relation);
                            setFieldErrors((prev) =>
                              withFieldError(
                                withFieldError(
                                  prev,
                                  'onSiteName',
                                  validatePanelField('onSiteName', {
                                    ...currentFieldValues,
                                    onSiteName: m.fullName,
                                  })
                                ),
                                'onSiteRelation',
                                validatePanelField('onSiteRelation', {
                                  ...currentFieldValues,
                                  onSiteRelation: relation,
                                })
                              )
                            );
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
                        revalidateIfShown('onSiteName', { onSiteName: e.target.value });
                      }}
                      onBlur={() => handleFieldBlur('onSiteName')}
                      {...fieldA11yProps('onSiteName')}
                      placeholder="VD: Ông Nguyễn Văn Hùng"
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 aria-invalid:border-rose-400 aria-invalid:bg-rose-50/40"
                    />
                    {renderFieldError('onSiteName')}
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
                        revalidateIfShown('onSitePhone', { onSitePhone: e.target.value });
                      }}
                      onBlur={() => handleFieldBlur('onSitePhone')}
                      {...fieldA11yProps('onSitePhone')}
                      placeholder="VD: 0909123456"
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 aria-invalid:border-rose-400 aria-invalid:bg-rose-50/40"
                    />
                    {renderFieldError('onSitePhone')}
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
                        revalidateIfShown('onSiteRelation', { onSiteRelation: e.target.value });
                      }}
                      onBlur={() => handleFieldBlur('onSiteRelation')}
                      {...fieldA11yProps('onSiteRelation')}
                      placeholder="VD: Bố, Mẹ, Người chăm sóc"
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 aria-invalid:border-rose-400 aria-invalid:bg-rose-50/40"
                    />
                    {renderFieldError('onSiteRelation')}
                  </div>
                </div>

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
              onChange={(e) => {
                setAdditionalTerms(e.target.value);
                revalidateIfShown('additionalTerms', { additionalTerms: e.target.value });
              }}
              onBlur={() => handleFieldBlur('additionalTerms')}
              {...fieldA11yProps('additionalTerms')}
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

          {previewPdfUrl ? (
            // Giữ bản PDF hiện tại trong lúc dựng bản mới để khung xem trước không bị nháy.
            <div className="relative overflow-hidden rounded-xl border border-slate-200 bg-slate-100">
              {isPreviewLoading && (
                <div
                  role="status"
                  className="absolute right-3 top-3 z-10 rounded-full bg-white/95 px-3 py-1 text-[11px] font-semibold text-slate-600 shadow-sm"
                >
                  Đang cập nhật bản xem trước...
                </div>
              )}
              <iframe
                title="Xem trước hợp đồng dịch vụ bác sĩ gia đình 4 bên"
                src={previewPdfUrl}
                className="h-[75vh] min-h-[760px] w-full border-0"
              />
            </div>
          ) : isPreviewLoading ? (
            <div className="flex h-[75vh] min-h-[760px] items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-xs text-slate-600">
              Đang tải nội dung hợp đồng PDF...
            </div>
          ) : null}
        </div>
      </div>

      {/* Rail tóm tắt + hành động chính */}
      <aside className="sticky bottom-0 z-20 -mx-4 border-t border-slate-200 bg-white/95 px-4 py-3 pb-[calc(0.75rem+env(safe-area-inset-bottom,0px))] backdrop-blur lg:sticky lg:top-6 lg:bottom-auto lg:z-auto lg:mx-0 lg:border-0 lg:bg-transparent lg:px-0 lg:py-0 lg:pb-0 lg:backdrop-blur-none">
        <div className="space-y-3 rounded-2xl bg-white lg:space-y-4 lg:border lg:border-slate-200 lg:p-5 lg:shadow-xs">
          {isDoctorBlocked && (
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

          {facilityMismatch && (
            <div
              role="status"
              data-testid="facility-mismatch-notice"
              className="rounded-lg border border-blue-200 bg-blue-50 px-3.5 py-2.5 text-xs text-blue-900"
            >
              Cơ sở y tế trong đường dẫn không khớp với nơi bác sĩ đang công tác. Hợp đồng sẽ được lập với{' '}
              <strong>{doctor.facility?.facilityName}</strong> — cơ sở y tế phụ trách của bác sĩ.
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
                Hợp đồng hiện tại đã được ký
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
                disabled={isSubmitting || isDoctorBlocked || !quoteReady}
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
                  {basePriceDisplay.toLocaleString('vi-VN')}đ
                </span>
              </p>
              <p data-testid="desktop-member-count" className="text-xs text-slate-600">
                <span className="font-semibold text-slate-900">Số thành viên:</span>{' '}
                {effectiveCount} (gói đã gồm {minPkgMembers})
              </p>
              <p data-testid="desktop-package-quotas" className="text-xs text-slate-600">
                <span className="font-semibold text-slate-900">Quyền lợi:</span>{' '}
                {homeVisitsQuota} lượt khám tại nhà
                {(videoQuota ?? 0) > 0 ? ` · ${videoQuota} lượt khám video` : ''}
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
                disabled={isSubmitting || isDoctorBlocked || !quoteReady}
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
