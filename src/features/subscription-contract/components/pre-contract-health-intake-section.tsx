'use client';

import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { VnDateCalendarPicker } from '@/components/ui/vn-date-calendar-picker';
import {
  patientsApi,
  type CreatePatientDto,
  type HouseholdHealthScreeningPayload,
  type MemberHealthDeclarationPayload,
  type PatientDocumentType,
  type PatientDto,
  type PatientGender,
} from '@/lib/api';
import {
  AllergyEditorBlock,
  type AllergyRowValidationErrors,
  ChronicQuickChips,
} from '@/features/family-members/components/member-form-blocks';
import type { DraftAllergyItem } from '@/features/family-members/components/family-members.utils';
import { FAMILY_GATE_REFRESH_EVENT } from '@/components/layout/family-subscription-gate';

export interface PreContractHealthIntakeState {
  isReady: boolean;
  selectedPatientIds: string[];
  selectedMembers?: Array<{
    id: string;
    fullName: string;
    relationshipToHead: string;
  }>;
  selfLockedByOtherContract?: {
    contractId: string;
    contractNumber?: string;
    packageName?: string | null;
    careGroupName?: string | null;
    doctorName?: string | null;
  } | null;
  availableMemberCount?: number;
  memberHealthDeclarations: MemberHealthDeclarationPayload[];
  householdHealthScreening: HouseholdHealthScreeningPayload;
  blockingMessage: string | null;
}

export interface PreContractHealthIntakeSectionProps {
  requiredMemberCount: number;
  initialPatientIds?: string[];
  registrationMode?: 'SELF_INCLUDED' | 'PROXY';
  replaceContractId?: string | null;
  initialScreeningPrefill?: {
    careGoals?: string | null;
    additionalNotes?: string | null;
    ageGroups?: string[];
    careCategories?: string[];
  } | null;
  onChange: (state: PreContractHealthIntakeState) => void;
}

function isMemberLockedByOtherContract(
  member: PatientDto,
  replaceContractId?: string | null
): boolean {
  const status = member.membershipStatus;
  if (!status || status === 'AVAILABLE') return false;
  if (replaceContractId && member.lockedContract?.id === replaceContractId) {
    return false;
  }
  return true;
}

const RELATIONSHIP_OPTIONS = [
  { value: 'SPOUSE', label: 'Vợ / Chồng' },
  { value: 'CHILD', label: 'Con' },
  { value: 'PARENT', label: 'Bố / Mẹ' },
  { value: 'OTHER', label: 'Người thân khác' },
];

const RELATIONSHIP_LABEL: Record<string, string> = {
  SELF: 'Chủ hộ (Bản thân)',
  SPOUSE: 'Vợ / Chồng',
  CHILD: 'Con',
  PARENT: 'Bố / Mẹ',
  RELATIVE: 'Người thân',
  MEMBER: 'Thành viên',
  OTHER: 'Thành viên khác',
};

const DECLARATIONS_STORAGE_KEY = 'famidoc:pre-contract-health-declarations';

type MemberDeclarationsMap = Record<
  string,
  { noKnownChronicConditions: boolean; noKnownAllergies: boolean }
>;

function readStoredDeclarations(): MemberDeclarationsMap {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.sessionStorage.getItem(DECLARATIONS_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object') return {};
    return parsed as MemberDeclarationsMap;
  } catch {
    return {};
  }
}

function writeStoredDeclarations(value: MemberDeclarationsMap) {
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage.setItem(DECLARATIONS_STORAGE_KEY, JSON.stringify(value));
  } catch {
    // Bỏ qua nếu trình duyệt chặn sessionStorage.
  }
}

function formatDisplayDate(raw?: string | null): string {
  if (!raw) return 'Chưa cập nhật';
  const iso = raw.slice(0, 10);
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (match) {
    return `${match[3]}/${match[2]}/${match[1]}`;
  }
  const ts = Date.parse(raw);
  if (Number.isNaN(ts)) return iso;
  return new Intl.DateTimeFormat('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).format(new Date(ts));
}

const BLOOD_TYPES = ['', 'A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'];
const MAX_UPLOAD_SIZE_BYTES = 10 * 1024 * 1024;
const MAX_DOCUMENT_NAME_LENGTH = 200;
const ALLOWED_UPLOAD_MIME_TYPES = new Set([
  'application/pdf',
  'image/png',
  'image/jpeg',
]);
const ALLOWED_UPLOAD_EXT_REGEX = /\.(pdf|png|jpe?g)$/i;

function getVnTodayIso(): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Ho_Chi_Minh',
  }).format(new Date());
}

function isExternalHttpUrl(url?: string | null): boolean {
  return typeof url === 'string' && /^https?:\/\//i.test(url.trim());
}

function createDraftAllergyId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `draft-${crypto.randomUUID()}`;
  }
  return `draft-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

function formatVnDateMask(raw: string): string {
  const digits = raw.replace(/\D/g, '').slice(0, 8);
  if (digits.length <= 2) return digits;
  if (digits.length <= 4) return `${digits.slice(0, 2)}/${digits.slice(2)}`;
  return `${digits.slice(0, 2)}/${digits.slice(2, 4)}/${digits.slice(4)}`;
}

function parseVnDateToIso(raw: string): string | null {
  const match = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(raw.trim());
  if (!match) return null;
  const day = Number(match[1]);
  const month = Number(match[2]);
  const year = Number(match[3]);
  const parsed = new Date(Date.UTC(year, month - 1, day));
  if (
    parsed.getUTCFullYear() !== year ||
    parsed.getUTCMonth() + 1 !== month ||
    parsed.getUTCDate() !== day
  ) {
    return null;
  }
  return `${match[3]}-${match[2]}-${match[1]}`;
}

function validateBirthDateVn(
  dob: string,
  options?: { minAgeYears?: number }
): string | null {
  const trimmed = dob.trim();
  if (!trimmed) {
    return 'Vui lòng chọn ngày sinh để bác sĩ đánh giá nhóm tuổi.';
  }
  const match = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(trimmed);
  if (!match) {
    return 'Ngày sinh không đúng định dạng hợp lệ (dd/mm/yyyy).';
  }
  const iso = parseVnDateToIso(trimmed);
  if (!iso) {
    return 'Ngày sinh không hợp lệ.';
  }
  const todayIso = getVnTodayIso();
  if (iso > todayIso) {
    return 'Ngày sinh không được lớn hơn ngày hiện tại.';
  }
  const [ty, tm, td] = todayIso.split('-').map(Number);
  if (options?.minAgeYears && options.minAgeYears > 0) {
    const maxDobForMinAge = `${String(ty - options.minAgeYears).padStart(4, '0')}-${String(tm).padStart(2, '0')}-${String(td).padStart(2, '0')}`;
    if (iso > maxDobForMinAge) {
      return `Chủ hộ phải từ ${options.minAgeYears} tuổi trở lên.`;
    }
  }
  const minIso = `${String(ty - 120).padStart(4, '0')}-${String(tm).padStart(2, '0')}-${String(td).padStart(2, '0')}`;
  if (iso < minIso) {
    return 'Tuổi thành viên không được vượt quá 120 tuổi.';
  }
  return null;
}

type MemberEditorField =
  | 'fullName'
  | 'relationshipToHead'
  | 'dateOfBirth'
  | 'gender'
  | 'bloodType'
  | 'heightCm'
  | 'weightKg'
  | 'chronicDiseases'
  | 'currentMedications'
  | 'surgicalAndHospitalHistory'
  | 'allergies';

const MEMBER_EDITOR_FIELDS: MemberEditorField[] = [
  'fullName',
  'relationshipToHead',
  'dateOfBirth',
  'gender',
  'bloodType',
  'heightCm',
  'weightKg',
  'chronicDiseases',
  'currentMedications',
  'surgicalAndHospitalHistory',
  'allergies',
];

function hasMeaningfulText(value: string, minLen: number, maxLen: number): boolean {
  const trimmed = value.trim();
  if (trimmed.length < minLen || trimmed.length > maxLen) return false;
  return /\p{L}/u.test(trimmed);
}

function validateAllergyRow(
  row: DraftAllergyItem,
  allRows: DraftAllergyItem[]
): AllergyRowValidationErrors {
  const errs: AllergyRowValidationErrors = {};
  const name = row.allergenName.trim();
  if (!name) {
    errs.allergenName = 'Vui lòng nhập tên dị nguyên hoặc xóa dòng trống.';
  } else if (!hasMeaningfulText(name, 2, 150)) {
    errs.allergenName = 'Tên dị nguyên phải có ít nhất 2 ký tự (tối đa 150) và chứa chữ cái.';
  } else {
    const normalized = name.toLowerCase();
    const dupCount = allRows.filter(
      (r) => r.allergenName.trim().toLowerCase() === normalized
    ).length;
    if (dupCount > 1) {
      errs.allergenName = `Dị nguyên "${name}" đang bị trùng lặp, vui lòng gộp hoặc xóa bớt.`;
    }
  }
  const symptom = row.clinicalManifestation.trim();
  if (symptom && !hasMeaningfulText(symptom, 2, 500)) {
    errs.clinicalManifestation =
      'Triệu chứng dị ứng phải có ít nhất 2 ký tự (tối đa 500) và chứa chữ cái.';
  }
  return errs;
}

function validateMemberField(
  field: MemberEditorField,
  draft: MemberEditorDraft
): string | null {
  switch (field) {
    case 'fullName': {
      const fullName = draft.fullName.trim();
      if (!fullName) return 'Vui lòng nhập họ và tên thành viên.';
      if (fullName.length < 5) return 'Họ và tên phải có ít nhất 5 ký tự.';
      if (fullName.length > 100) return 'Họ và tên không được vượt quá 100 ký tự.';
      if (!/^[\p{L}\s]+$/u.test(fullName)) {
        return 'Họ và tên chỉ được chứa chữ cái và khoảng trắng.';
      }
      return null;
    }
    case 'relationshipToHead':
      return draft.relationshipToHead ? null : 'Vui lòng chọn quan hệ với chủ hộ.';
    case 'dateOfBirth':
      return validateBirthDateVn(draft.dateOfBirth, {
        minAgeYears: draft.relationshipToHead === 'SELF' ? 18 : undefined,
      });
    case 'gender':
      return draft.gender ? null : 'Vui lòng chọn giới tính.';
    case 'bloodType': {
      const bt = draft.bloodType.trim();
      if (draft.isCustomBloodType) {
        return hasMeaningfulText(bt, 2, 50)
          ? null
          : 'Nhóm máu tùy chỉnh phải có từ 2 đến 50 ký tự và chứa chữ cái.';
      }
      if (!bt || BLOOD_TYPES.includes(bt)) return null;
      return hasMeaningfulText(bt, 2, 50)
        ? null
        : 'Nhóm máu không hợp lệ, vui lòng chọn trong danh sách hoặc "Khác".';
    }
    case 'heightCm': {
      const rawHeight = draft.heightCm.trim();
      if (!rawHeight) return null;
      const height = Number(rawHeight);
      if (
        !/^\d+(\.\d{1,2})?$/.test(rawHeight) ||
        !Number.isFinite(height) ||
        height < 30 ||
        height > 250
      ) {
        return 'Chiều cao phải là số từ 30 đến 250 cm (tối đa 2 chữ số thập phân).';
      }
      return null;
    }
    case 'weightKg': {
      const rawWeight = draft.weightKg.trim();
      if (!rawWeight) return null;
      const weight = Number(rawWeight);
      if (
        !/^\d+(\.\d{1,2})?$/.test(rawWeight) ||
        !Number.isFinite(weight) ||
        weight < 1 ||
        weight > 300
      ) {
        return 'Cân nặng phải là số từ 1 đến 300 kg (tối đa 2 chữ số thập phân).';
      }
      return null;
    }
    case 'chronicDiseases': {
      const chronic = draft.chronicDiseases.trim();
      if (chronic.length > 1000) {
        return 'Danh sách bệnh nền không được vượt quá 1000 ký tự.';
      }
      if (chronic) {
        const tokens = chronic.split(/[,;]/).map((item) => item.trim()).filter(Boolean);
        if (tokens.length === 0) {
          return 'Mỗi tên bệnh nền phải có ít nhất 2 ký tự và chứa chữ cái.';
        }
        const seen = new Set<string>();
        for (const token of tokens) {
          if (!hasMeaningfulText(token, 2, 150)) {
            return 'Mỗi tên bệnh nền phải có ít nhất 2 ký tự (tối đa 150) và chứa chữ cái.';
          }
          const key = token.toLowerCase();
          if (seen.has(key)) {
            return `Bệnh nền "${token}" đang bị trùng lặp, vui lòng xóa bớt.`;
          }
          seen.add(key);
        }
      }
      return null;
    }
    case 'currentMedications':
      return draft.currentMedications.trim().length > 2000
        ? 'Thông tin thuốc đang sử dụng không được vượt quá 2000 ký tự.'
        : null;
    case 'surgicalAndHospitalHistory':
      return draft.surgicalAndHospitalHistory.trim().length > 2000
        ? 'Tiền sử phẫu thuật / nhập viện không được vượt quá 2000 ký tự.'
        : null;
    case 'allergies': {
      for (const row of draft.allergies) {
        const rowErr = validateAllergyRow(row, draft.allergies);
        if (rowErr.allergenName) return rowErr.allergenName;
        if (rowErr.clinicalManifestation) return rowErr.clinicalManifestation;
      }
      return null;
    }
  }
}

function validateMemberDraft(draft: MemberEditorDraft): string | null {
  for (const field of MEMBER_EDITOR_FIELDS) {
    const err = validateMemberField(field, draft);
    if (err) return err;
  }
  return null;
}

function validateUploadFile(file: File): { documentName?: string; error?: string } {
  const mime = (file.type || '').toLowerCase();
  const isAllowedMime = mime
    ? ALLOWED_UPLOAD_MIME_TYPES.has(mime)
    : ALLOWED_UPLOAD_EXT_REGEX.test(file.name);
  if (!isAllowedMime) {
    return {
      error: 'Chỉ chấp nhận tệp định dạng PDF, PNG hoặc JPG/JPEG (không hỗ trợ WebP).',
    };
  }
  if (file.size <= 0 || file.size > MAX_UPLOAD_SIZE_BYTES) {
    return {
      error: 'Dung lượng tệp tài liệu phải lớn hơn 0 và không vượt quá 10MB.',
    };
  }
  const documentName = (file.name.replace(/\.[^.]+$/, '').trim() || 'Tài liệu khám cũ');
  if (documentName.length > MAX_DOCUMENT_NAME_LENGTH) {
    return {
      error: `Tên tệp tài liệu không được vượt quá ${MAX_DOCUMENT_NAME_LENGTH} ký tự.`,
    };
  }
  return { documentName };
}

function memberHasChronicData(member: PatientDto): boolean {
  return Boolean(
    (member.chronicConditions && member.chronicConditions.length > 0) ||
      member.chronicDiseases?.trim()
  );
}

function memberHasAllergyData(member: PatientDto): boolean {
  return Boolean(member.allergies && member.allergies.length > 0);
}

function missingFieldsOfMember(
  member: PatientDto,
  decl: { noKnownChronicConditions?: boolean; noKnownAllergies?: boolean } | undefined
): string[] {
  const missing: string[] = [];
  if (!member.fullName?.trim()) missing.push('họ tên');
  if (!member.dateOfBirth) missing.push('ngày sinh');
  if (!member.gender) missing.push('giới tính');
  if (!memberHasChronicData(member) && !decl?.noKnownChronicConditions) {
    missing.push('xác nhận bệnh nền');
  }
  if (!memberHasAllergyData(member) && !decl?.noKnownAllergies) {
    missing.push('xác nhận dị ứng');
  }
  return missing;
}

function toInputDate(raw?: string | null): string {
  if (!raw) return '';
  const iso = raw.slice(0, 10);
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  return match ? `${match[3]}/${match[2]}/${match[1]}` : iso;
}

interface PersistedAllergySnapshot {
  allergenType: DraftAllergyItem['allergenType'];
  allergenName: string;
  severity: DraftAllergyItem['severity'];
  clinicalManifestation: string;
}

interface MemberEditorDraft {
  mode: 'create' | 'edit';
  memberId?: string;
  fullName: string;
  dateOfBirth: string;
  gender: PatientGender | '';
  relationshipToHead: string;
  bloodType: string;
  isCustomBloodType?: boolean;
  heightCm: string;
  weightKg: string;
  chronicDiseases: string;
  currentMedications: string;
  surgicalAndHospitalHistory: string;
  allergies: DraftAllergyItem[];
  originalAllergies: Record<string, PersistedAllergySnapshot>;
  removedAllergyIds: string[];
  noKnownChronicConditions: boolean;
  noKnownAllergies: boolean;
}

function emptyCreateDraft(defaultRelationship = 'SPOUSE'): MemberEditorDraft {
  return {
    mode: 'create',
    fullName: '',
    dateOfBirth: '',
    gender: '',
    relationshipToHead: defaultRelationship,
    bloodType: '',
    isCustomBloodType: false,
    heightCm: '',
    weightKg: '',
    chronicDiseases: '',
    currentMedications: '',
    surgicalAndHospitalHistory: '',
    allergies: [],
    originalAllergies: {},
    removedAllergyIds: [],
    noKnownChronicConditions: false,
    noKnownAllergies: false,
  };
}

function draftFromMember(
  member: PatientDto,
  decl?: { noKnownChronicConditions?: boolean; noKnownAllergies?: boolean }
): MemberEditorDraft {
  const originalAllergies: Record<string, PersistedAllergySnapshot> = {};
  const allergies: DraftAllergyItem[] = (member.allergies ?? []).map((a, index) => {
    const item: DraftAllergyItem = {
      id: a.id || `existing-${index}`,
      persistedId: a.id,
      allergenName: a.allergenName,
      allergenType: a.allergenType,
      severity: a.severity,
      clinicalManifestation: a.clinicalManifestation || '',
    };
    if (a.id) {
      originalAllergies[a.id] = {
        allergenType: a.allergenType,
        allergenName: a.allergenName.trim(),
        severity: a.severity,
        clinicalManifestation: (a.clinicalManifestation || '').trim(),
      };
    }
    return item;
  });

  return {
    mode: 'edit',
    memberId: member.id,
    fullName: member.fullName || '',
    dateOfBirth: toInputDate(member.dateOfBirth),
    gender: member.gender ?? '',
    relationshipToHead: member.relationshipToHead || 'OTHER',
    bloodType: member.bloodType?.trim() || '',
    isCustomBloodType: Boolean(
      member.bloodType?.trim() && !BLOOD_TYPES.includes(member.bloodType.trim())
    ),
    heightCm: member.heightCm != null ? String(member.heightCm) : '',
    weightKg: member.weightKg != null ? String(member.weightKg) : '',
    chronicDiseases:
      member.chronicDiseases ||
      (member.chronicConditions ?? []).map((c) => c.conditionName).join(', '),
    currentMedications: member.currentMedications || '',
    surgicalAndHospitalHistory: member.surgicalAndHospitalHistory || '',
    allergies,
    originalAllergies,
    removedAllergyIds: [],
    noKnownChronicConditions: Boolean(decl?.noKnownChronicConditions),
    noKnownAllergies: Boolean(decl?.noKnownAllergies),
  };
}

export function PreContractHealthIntakeSection({
  requiredMemberCount,
  initialPatientIds,
  registrationMode = 'SELF_INCLUDED',
  replaceContractId = null,
  initialScreeningPrefill,
  onChange,
}: PreContractHealthIntakeSectionProps) {
  const [members, setMembers] = useState<PatientDto[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [declarations, setDeclarations] = useState<MemberDeclarationsMap>(() =>
    readStoredDeclarations()
  );
  const [showLockedMembers, setShowLockedMembers] = useState(false);
  const appliedInitialIdsKeyRef = useRef<string>('');
  const prevRegistrationModeRef = useRef<'SELF_INCLUDED' | 'PROXY'>(registrationMode);

  // Inline member editor
  const [editorDraft, setEditorDraft] = useState<MemberEditorDraft | null>(null);
  const [editorError, setEditorError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Partial<Record<MemberEditorField, string>>>({});
  const [allergyRowErrors, setAllergyRowErrors] = useState<
    Record<string, AllergyRowValidationErrors>
  >({});
  const [isSavingMember, setIsSavingMember] = useState(false);

  const handleBlurAllergyRow = (
    rowId: string,
    field: 'allergenName' | 'clinicalManifestation'
  ) => {
    if (!editorDraft) return;
    const row = editorDraft.allergies.find((r) => r.id === rowId);
    if (!row) return;
    const rowErr = validateAllergyRow(row, editorDraft.allergies);
    setAllergyRowErrors((prev) => ({
      ...prev,
      [rowId]: {
        ...prev[rowId],
        [field]: rowErr[field],
      },
    }));
  };

  const handleBlurField = (field: MemberEditorField, draftOverride?: MemberEditorDraft) => {
    const targetDraft = draftOverride ?? editorDraft;
    if (!targetDraft) return;
    const err = validateMemberField(field, targetDraft);
    setFieldErrors((prev) => {
      if (err) return { ...prev, [field]: err };
      if (!prev[field]) return prev;
      const next = { ...prev };
      delete next[field];
      return next;
    });
  };

  const clearFieldError = (field: MemberEditorField) => {
    setFieldErrors((prev) => {
      if (!prev[field]) return prev;
      const next = { ...prev };
      delete next[field];
      return next;
    });
  };

  // Quick document upload / preview / delete
  const [uploadingForId, setUploadingForId] = useState<string | null>(null);
  const [busyDocumentId, setBusyDocumentId] = useState<string | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);

  // Quick member delete
  const [deletingMemberId, setDeletingMemberId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  // Household screening
  const [careGoals, setCareGoals] = useState<string>(initialScreeningPrefill?.careGoals ?? '');
  const appliedPrefillCareGoalsRef = useRef<string | null>(
    initialScreeningPrefill?.careGoals ?? null
  );
  const [additionalNotes, setAdditionalNotes] = useState<string>(
    initialScreeningPrefill?.additionalNotes ?? ''
  );
  const appliedPrefillNotesRef = useRef<string | null>(
    initialScreeningPrefill?.additionalNotes ?? null
  );

  useEffect(() => {
    const incoming = initialScreeningPrefill?.careGoals ?? null;
    if (!incoming || appliedPrefillCareGoalsRef.current === incoming) return;
    appliedPrefillCareGoalsRef.current = incoming;
    setCareGoals((prev) => (prev.trim() ? prev : incoming));
  }, [initialScreeningPrefill?.careGoals]);

  useEffect(() => {
    const incomingNotes = initialScreeningPrefill?.additionalNotes ?? null;
    if (!incomingNotes || appliedPrefillNotesRef.current === incomingNotes) return;
    appliedPrefillNotesRef.current = incomingNotes;
    setAdditionalNotes((prev) => (prev.trim() ? prev : incomingNotes));
  }, [initialScreeningPrefill?.additionalNotes]);

  useEffect(() => {
    writeStoredDeclarations(declarations);
  }, [declarations]);

  const availableMembers = useMemo(
    () => members.filter((m) => !isMemberLockedByOtherContract(m, replaceContractId)),
    [members, replaceContractId]
  );

  const lockedMembers = useMemo(
    () => members.filter((m) => isMemberLockedByOtherContract(m, replaceContractId)),
    [members, replaceContractId]
  );

  const selfLockedByOtherContract = useMemo(() => {
    const selfLocked = lockedMembers.find(
      (m) => (m.relationshipToHead || '').trim().toUpperCase() === 'SELF'
    );
    if (!selfLocked) return null;
    return {
      contractId: selfLocked.lockedContract?.id ?? '',
      contractNumber: selfLocked.lockedContract?.contractNumber,
      packageName: selfLocked.lockedContract?.packageName ?? null,
      careGroupName: selfLocked.lockedContract?.careGroupName ?? null,
      doctorName: selfLocked.lockedContract?.doctorName ?? null,
    };
  }, [lockedMembers]);

  const initialPatientIdsKey = useMemo(
    () => (initialPatientIds && initialPatientIds.length > 0 ? initialPatientIds.join(',') : ''),
    [initialPatientIds]
  );

  const loadContextRef = useRef({
    initialPatientIds,
    initialPatientIdsKey,
    registrationMode,
    replaceContractId,
    requiredMemberCount,
  });

  useLayoutEffect(() => {
    loadContextRef.current = {
      initialPatientIds,
      initialPatientIdsKey,
      registrationMode,
      replaceContractId,
      requiredMemberCount,
    };
  }, [
    initialPatientIds,
    initialPatientIdsKey,
    registrationMode,
    replaceContractId,
    requiredMemberCount,
  ]);

  const loadMembers = useCallback(async () => {
    setIsLoading(true);
    setLoadError(null);
    try {
      const list = await patientsApi.getFamilyMembers();
      const activeList = (Array.isArray(list) ? list : []).filter(
        (m) => m.status !== 'INACTIVE'
      );
      const ordered = [
        ...activeList.filter((m) => (m.relationshipToHead || '').trim().toUpperCase() === 'SELF'),
        ...activeList.filter((m) => (m.relationshipToHead || '').trim().toUpperCase() !== 'SELF'),
      ];
      setMembers(ordered);

      const ctx = loadContextRef.current;
      const avail = ordered.filter(
        (m) => !isMemberLockedByOtherContract(m, ctx.replaceContractId)
      );
      const availSet = new Set(avail.map((m) => m.id));
      const pool =
        ctx.registrationMode === 'PROXY'
          ? avail.filter(
              (m) => (m.relationshipToHead || '').trim().toUpperCase() !== 'SELF'
            )
          : avail;

      if (ctx.initialPatientIdsKey && appliedInitialIdsKeyRef.current !== ctx.initialPatientIdsKey) {
        appliedInitialIdsKeyRef.current = ctx.initialPatientIdsKey;
        const restored = (ctx.initialPatientIds ?? []).filter((id) => availSet.has(id));
        if (restored.length > 0) {
          setSelectedIds(restored.slice(0, ctx.requiredMemberCount));
          return;
        }
      }

      setSelectedIds((prev) => {
        let valid = prev.filter((id) => availSet.has(id));
        if (ctx.registrationMode === 'PROXY') {
          valid = valid.filter((id) => {
            const item = avail.find((m) => m.id === id);
            return (item?.relationshipToHead || '').trim().toUpperCase() !== 'SELF';
          });
        }
        if (valid.length >= ctx.requiredMemberCount) {
          return valid.slice(0, ctx.requiredMemberCount);
        }
        const merged = [...valid];
        for (const m of pool) {
          if (merged.length >= ctx.requiredMemberCount) break;
          if (!merged.includes(m.id)) merged.push(m.id);
        }
        return merged.slice(0, ctx.requiredMemberCount);
      });
    } catch (err) {
      setLoadError(
        err instanceof Error
          ? err.message
          : 'Không thể tải danh sách hồ sơ thành viên gia đình.'
      );
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadMembers();
  }, [loadMembers]);

  // Đồng bộ danh sách chọn khi availableMembers, requiredMemberCount, registrationMode hoặc initialPatientIds thay đổi
  useEffect(() => {
    if (members.length === 0) return;

    const availableIdSet = new Set(availableMembers.map((m) => m.id));
    const autoPool =
      registrationMode === 'PROXY'
        ? availableMembers.filter(
            (m) => (m.relationshipToHead || '').trim().toUpperCase() !== 'SELF'
          )
        : availableMembers;
    const modeChangedToProxy =
      prevRegistrationModeRef.current !== 'PROXY' && registrationMode === 'PROXY';
    prevRegistrationModeRef.current = registrationMode;

    // Ưu tiên khôi phục đúng danh sách thành viên của hợp đồng nháp (nếu có)
    if (initialPatientIdsKey && appliedInitialIdsKeyRef.current !== initialPatientIdsKey) {
      appliedInitialIdsKeyRef.current = initialPatientIdsKey;
      const restored = (initialPatientIds ?? []).filter((id) => availableIdSet.has(id));
      if (restored.length > 0) {
        setSelectedIds(restored.slice(0, requiredMemberCount));
        return;
      }
    }

    setSelectedIds((prev) => {
      let valid = prev.filter((id) => availableIdSet.has(id));
      if (modeChangedToProxy || registrationMode === 'PROXY') {
        valid = valid.filter((id) => {
          const item = availableMembers.find((m) => m.id === id);
          return (item?.relationshipToHead || '').trim().toUpperCase() !== 'SELF';
        });
      }
      if (valid.length > requiredMemberCount) {
        return valid.slice(0, requiredMemberCount);
      }
      if (valid.length < requiredMemberCount) {
        const next = [...valid];
        for (const m of autoPool) {
          if (next.length >= requiredMemberCount) break;
          if (!next.includes(m.id)) next.push(m.id);
        }
        return next;
      }
      return valid;
    });
  }, [
    availableMembers,
    initialPatientIds,
    initialPatientIdsKey,
    members.length,
    registrationMode,
    requiredMemberCount,
  ]);

  const availableSelfId = useMemo(
    () =>
      availableMembers.find(
        (m) => (m.relationshipToHead || '').trim().toUpperCase() === 'SELF'
      )?.id ?? null,
    [availableMembers]
  );

  // "Trực tiếp tham gia" bắt buộc gồm hồ sơ Chủ hộ: tự thêm Chủ hộ vào danh sách chọn.
  useEffect(() => {
    if (registrationMode !== 'SELF_INCLUDED' || !availableSelfId) return;
    setSelectedIds((prev) => {
      if (prev.includes(availableSelfId)) return prev;
      const others = prev.filter((id) => id !== availableSelfId);
      return [availableSelfId, ...others].slice(0, Math.max(1, requiredMemberCount));
    });
  }, [availableSelfId, registrationMode, requiredMemberCount, selectedIds]);

  const toggleSelectMember = (memberId: string) => {
    const target = availableMembers.find((m) => m.id === memberId);
    if (!target) return;
    const isSelfLocked = registrationMode === 'SELF_INCLUDED' && memberId === availableSelfId;
    setSelectedIds((prev) => {
      if (prev.includes(memberId)) {
        // Không cho bỏ chọn Chủ hộ khi đang ở hình thức "Trực tiếp tham gia".
        if (isSelfLocked) return prev;
        return prev.filter((id) => id !== memberId);
      }
      if (prev.length >= requiredMemberCount) {
        // Đủ suất: thay thành viên chọn sau cùng, nhưng giữ nguyên Chủ hộ nếu đang bắt buộc.
        const replaceable = [...prev]
          .reverse()
          .find((id) => !(registrationMode === 'SELF_INCLUDED' && id === availableSelfId));
        if (!replaceable) return prev;
        return [...prev.filter((id) => id !== replaceable), memberId];
      }
      return [...prev, memberId];
    });
  };

  const updateDeclaration = (
    memberId: string,
    patch: Partial<{ noKnownChronicConditions: boolean; noKnownAllergies: boolean }>
  ) => {
    setDeclarations((prev) => ({
      ...prev,
      [memberId]: {
        noKnownChronicConditions: prev[memberId]?.noKnownChronicConditions ?? false,
        noKnownAllergies: prev[memberId]?.noKnownAllergies ?? false,
        ...patch,
      },
    }));
  };

  const handleSaveMemberDraft = async () => {
    if (!editorDraft) return;
    const nextFieldErrors: Partial<Record<MemberEditorField, string>> = {};
    let firstError: string | null = null;
    for (const field of MEMBER_EDITOR_FIELDS) {
      const err = validateMemberField(field, editorDraft);
      if (err) {
        nextFieldErrors[field] = err;
        if (!firstError) firstError = err;
      }
    }
    if (firstError) {
      setFieldErrors(nextFieldErrors);
      setEditorError(firstError);
      return;
    }

    setFieldErrors({});
    setEditorError(null);
    setIsSavingMember(true);
    try {
      const bloodTypeValue =
        editorDraft.mode === 'edit'
          ? editorDraft.bloodType.trim()
          : editorDraft.bloodType.trim() || undefined;
      const baseDto: CreatePatientDto = {
        fullName: editorDraft.fullName.trim(),
        dateOfBirth: parseVnDateToIso(editorDraft.dateOfBirth) ?? editorDraft.dateOfBirth,
        gender: editorDraft.gender as PatientGender,
        relationshipToHead: editorDraft.relationshipToHead,
        relationshipToRepresentative: editorDraft.relationshipToHead,
        bloodType: bloodTypeValue,
        heightCm: editorDraft.heightCm.trim() ? Number(editorDraft.heightCm.trim()) : null,
        weightKg: editorDraft.weightKg.trim() ? Number(editorDraft.weightKg.trim()) : null,
        chronicDiseases: editorDraft.chronicDiseases.trim(),
        currentMedications: editorDraft.currentMedications.trim(),
        surgicalAndHospitalHistory: editorDraft.surgicalAndHospitalHistory.trim(),
      };

      const saved =
        editorDraft.mode === 'edit' && editorDraft.memberId
          ? await patientsApi.updateFamilyMember(editorDraft.memberId, baseDto)
          : await patientsApi.createFamilyMember(baseDto);

      // Xóa dị ứng đã bỏ chọn
      for (const removedId of editorDraft.removedAllergyIds) {
        await patientsApi.deleteMemberAllergy(saved.id, removedId).catch(() => undefined);
      }

      // Cập nhật dị ứng đã lưu một cách an toàn: tạo bản ghi mới trước rồi mới xóa bản ghi cũ
      for (const row of editorDraft.allergies) {
        const trimmedName = row.allergenName.trim();
        const trimmedManifestation = row.clinicalManifestation.trim();
        if (row.persistedId) {
          const orig = editorDraft.originalAllergies[row.persistedId];
          const isDirtyAllergy =
            !orig ||
            orig.allergenType !== row.allergenType ||
            orig.allergenName !== trimmedName ||
            orig.severity !== row.severity ||
            orig.clinicalManifestation !== trimmedManifestation;
          if (isDirtyAllergy) {
            await patientsApi.addMemberAllergy(saved.id, {
              allergenType: row.allergenType,
              allergenName: trimmedName,
              severity: row.severity,
              clinicalManifestation: trimmedManifestation || undefined,
            });
            await patientsApi.deleteMemberAllergy(saved.id, row.persistedId);
          }
        } else if (trimmedName) {
          await patientsApi.addMemberAllergy(saved.id, {
            allergenType: row.allergenType,
            allergenName: trimmedName,
            severity: row.severity,
            clinicalManifestation: trimmedManifestation || undefined,
          });
        }
      }

      updateDeclaration(saved.id, {
        noKnownChronicConditions:
          !editorDraft.chronicDiseases.trim() && editorDraft.noKnownChronicConditions,
        noKnownAllergies:
          editorDraft.allergies.filter((a) => a.allergenName.trim()).length === 0 &&
          editorDraft.noKnownAllergies,
      });

      setEditorDraft(null);
      await loadMembers();
      setSelectedIds((prev) => {
        if (prev.includes(saved.id)) return prev;
        if (prev.length < requiredMemberCount) return [...prev, saved.id];
        return prev;
      });
    } catch (err) {
      setEditorError(
        err instanceof Error ? err.message : 'Không thể lưu hồ sơ sức khỏe thành viên.'
      );
    } finally {
      setIsSavingMember(false);
    }
  };

  const handleUploadDocument = async (
    memberId: string,
    file: File,
    docType: PatientDocumentType = 'LAB_RESULT'
  ) => {
    const validated = validateUploadFile(file);
    if (validated.error || !validated.documentName) {
      setUploadError(validated.error ?? 'Tệp tài liệu không hợp lệ.');
      return;
    }

    setUploadingForId(memberId);
    setUploadError(null);
    try {
      const today = getVnTodayIso();
      await patientsApi.uploadMemberDocument(memberId, {
        documentName: validated.documentName,
        documentType: docType,
        recordedDate: today,
        file,
      });
      await loadMembers();
    } catch (err) {
      setUploadError(
        err instanceof Error ? err.message : 'Không thể tải tệp tài liệu y tế.'
      );
    } finally {
      setUploadingForId(null);
    }
  };

  const handleOpenDocument = async (
    memberId: string,
    documentId: string,
    documentName: string,
    fileUrl?: string | null
  ) => {
    setUploadError(null);
    if (isExternalHttpUrl(fileUrl)) {
      window.open(fileUrl!.trim(), '_blank', 'noopener,noreferrer');
      return;
    }
    setBusyDocumentId(documentId);
    try {
      const blob = await patientsApi.downloadDocumentFile(memberId, documentId);
      const url = URL.createObjectURL(blob);
      const opened = window.open(url, '_blank', 'noopener,noreferrer');
      if (!opened) {
        const link = document.createElement('a');
        link.href = url;
        link.download = documentName || 'tai-lieu-y-te';
        document.body.appendChild(link);
        link.click();
        link.remove();
      }
      window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
    } catch (err) {
      setUploadError(
        err instanceof Error ? err.message : 'Không thể mở tệp tài liệu y tế.'
      );
    } finally {
      setBusyDocumentId(null);
    }
  };

  const handleDeleteDocument = async (memberId: string, documentId: string) => {
    setBusyDocumentId(documentId);
    setUploadError(null);
    try {
      await patientsApi.deleteMemberDocument(memberId, documentId);
      await loadMembers();
    } catch (err) {
      setUploadError(
        err instanceof Error ? err.message : 'Không thể xóa tệp tài liệu y tế.'
      );
    } finally {
      setBusyDocumentId(null);
    }
  };

  const handleDeleteMember = async (member: PatientDto) => {
    if (deletingMemberId) return;
    if ((member.relationshipToHead || '').trim().toUpperCase() === 'SELF') {
      setDeleteError('Không thể xóa hồ sơ Chủ hộ khỏi gia đình.');
      return;
    }
    setDeletingMemberId(member.id);
    setDeleteError(null);
    try {
      await patientsApi.detachFamilyMember(member.id);
      setMembers((prev) => prev.filter((item) => item.id !== member.id));
      setSelectedIds((prev) => prev.filter((id) => id !== member.id));
      setDeclarations((prev) => {
        if (!(member.id in prev)) return prev;
        const next = { ...prev };
        delete next[member.id];
        return next;
      });
      setEditorDraft((prev) => (prev?.memberId === member.id ? null : prev));
      setConfirmDeleteId(null);
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new Event(FAMILY_GATE_REFRESH_EVENT));
      }
    } catch (err) {
      setDeleteError(
        err instanceof Error ? err.message : 'Không thể xóa hồ sơ thành viên.'
      );
    } finally {
      setDeletingMemberId(null);
    }
  };

  const intakeState = useMemo<PreContractHealthIntakeState>(() => {
    const selectedMembers = selectedIds
      .map((id) => availableMembers.find((m) => m.id === id))
      .filter((m): m is PatientDto => Boolean(m));

    const incompleteDetails: string[] = [];
    for (const member of selectedMembers) {
      const missing = missingFieldsOfMember(member, declarations[member.id]);
      if (missing.length > 0) {
        incompleteDetails.push(`${member.fullName}: thiếu ${missing.join(', ')}`);
      }
    }

    const includesSelf = selectedMembers.some(
      (m) => (m.relationshipToHead || '').trim().toUpperCase() === 'SELF'
    );

    let blockingMessage: string | null = null;
    if (registrationMode === 'SELF_INCLUDED' && !includesSelf) {
      blockingMessage = availableSelfId
        ? 'Hình thức "Trực tiếp tham gia" bắt buộc chọn hồ sơ Chủ hộ trong danh sách thành viên.'
        : 'Chưa có hồ sơ Chủ hộ khả dụng. Vui lòng chuyển sang hình thức "Đăng ký hộ cho người thân" hoặc tạo hồ sơ Chủ hộ trước.';
    } else if (registrationMode === 'PROXY' && includesSelf) {
      blockingMessage =
        'Hình thức "Đăng ký hộ cho người thân" không được bao gồm hồ sơ Chủ hộ.';
    } else if (selectedMembers.length < requiredMemberCount) {
      blockingMessage = `Vui lòng khai báo và chọn đủ ${requiredMemberCount} thành viên tham gia gói (hiện có ${selectedMembers.length}/${requiredMemberCount}).`;
    } else if (incompleteDetails.length > 0) {
      blockingMessage = `Hồ sơ sức khỏe ban đầu chưa hoàn tất: ${incompleteDetails.join('; ')}.`;
    }

    const memberHealthDeclarations: MemberHealthDeclarationPayload[] = selectedMembers.map(
      (member) => ({
        patientId: member.id,
        noKnownChronicConditions:
          !memberHasChronicData(member) &&
          Boolean(declarations[member.id]?.noKnownChronicConditions),
        noKnownAllergies:
          !memberHasAllergyData(member) &&
          Boolean(declarations[member.id]?.noKnownAllergies),
      })
    );

    return {
      isReady: blockingMessage === null,
      selectedPatientIds: selectedMembers.map((m) => m.id),
      selectedMembers: selectedMembers.map((m) => ({
        id: m.id,
        fullName: m.fullName,
        relationshipToHead: m.relationshipToHead,
      })),
      selfLockedByOtherContract,
      availableMemberCount: availableMembers.length,
      memberHealthDeclarations,
      householdHealthScreening: {
        specialConditions: [],
        careGoals: careGoals.trim() || undefined,
        additionalNotes: additionalNotes.trim() || undefined,
        ageGroups: initialScreeningPrefill?.ageGroups ?? [],
        careCategories: initialScreeningPrefill?.careCategories ?? [],
      },
      blockingMessage,
    };
  }, [
    additionalNotes,
    availableMembers,
    availableSelfId,
    careGoals,
    declarations,
    initialScreeningPrefill?.ageGroups,
    initialScreeningPrefill?.careCategories,
    registrationMode,
    requiredMemberCount,
    selectedIds,
    selfLockedByOtherContract,
  ]);

  useLayoutEffect(() => {
    onChange(intakeState);
  }, [intakeState, onChange]);

  const readySelectedCount = useMemo(() => {
    return selectedIds.filter((id) => {
      const m = availableMembers.find((item) => item.id === id);
      return m ? missingFieldsOfMember(m, declarations[id]).length === 0 : false;
    }).length;
  }, [availableMembers, declarations, selectedIds]);

  // Biểu mẫu tạo / cập nhật hồ sơ thành viên: chế độ sửa hiển thị ngay trong thẻ
  // của thành viên đó, chế độ thêm mới hiển thị như một thẻ mới cuối danh sách.
  const memberEditorPanel = editorDraft ? (
      <div
        data-testid="intake-member-editor"
        className={
          editorDraft.mode === 'edit'
            ? 'space-y-3 border-t border-slate-200 pt-3'
            : 'space-y-3 rounded-xl border border-primary/30 bg-blue-50/30 p-4'
        }
      >
        <div className="flex items-center justify-between border-b border-slate-200 pb-2">
          <h3 className="text-sm font-bold text-slate-900">
            {editorDraft.mode === 'edit'
              ? 'Cập nhật hồ sơ sức khỏe'
              : 'Thêm thành viên gia đình mới'}
          </h3>
          <button
            type="button"
            onClick={() => {
              setEditorDraft(null);
              setEditorError(null);
              setFieldErrors({});
            }}
            className="text-xs font-semibold text-slate-500 hover:text-slate-900 cursor-pointer"
          >
            Đóng
          </button>
        </div>

        {editorError && (
          <p role="alert" className="rounded-lg bg-rose-50 px-3 py-2 text-xs text-rose-700">
            {editorError}
          </p>
        )}

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="space-y-1">
            <label className="block text-xs font-semibold text-slate-700">
              Họ và tên <span className="text-rose-600">*</span>
            </label>
            <input
              type="text"
              maxLength={100}
              value={editorDraft.fullName}
              onChange={(e) => {
                clearFieldError('fullName');
                setEditorDraft({ ...editorDraft, fullName: e.target.value });
              }}
              onBlur={() => handleBlurField('fullName')}
              placeholder="VD: Nguyễn Thị B"
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900"
            />
            {fieldErrors.fullName && (
              <p className="text-[11px] font-medium text-rose-600">{fieldErrors.fullName}</p>
            )}
          </div>

          <div className="space-y-1">
            <label className="block text-xs font-semibold text-slate-700">
              Quan hệ với chủ hộ
            </label>
            <select
              value={editorDraft.relationshipToHead}
              disabled={editorDraft.relationshipToHead === 'SELF'}
              onChange={(e) => {
                clearFieldError('relationshipToHead');
                const nextDraft = { ...editorDraft, relationshipToHead: e.target.value };
                setEditorDraft(nextDraft);
                if (nextDraft.dateOfBirth) {
                  handleBlurField('dateOfBirth', nextDraft);
                }
              }}
              onBlur={() => handleBlurField('relationshipToHead')}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 disabled:bg-slate-100"
            >
              {editorDraft.relationshipToHead === 'SELF' && (
                <option value="SELF">Chủ hộ (Bản thân)</option>
              )}
              {RELATIONSHIP_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
            {fieldErrors.relationshipToHead && (
              <p className="text-[11px] font-medium text-rose-600">
                {fieldErrors.relationshipToHead}
              </p>
            )}
          </div>

          <div className="space-y-1">
            <label className="block text-xs font-semibold text-slate-700">
              Ngày sinh <span className="text-rose-600">*</span>
            </label>
            <div className="relative">
              <input
                type="text"
                inputMode="numeric"
                maxLength={10}
                placeholder="dd/mm/yyyy"
                value={editorDraft.dateOfBirth}
                onChange={(e) => {
                  clearFieldError('dateOfBirth');
                  setEditorDraft({
                    ...editorDraft,
                    dateOfBirth: formatVnDateMask(e.target.value),
                  });
                }}
                onBlur={() => handleBlurField('dateOfBirth')}
                className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-3 pr-10 text-xs text-slate-900 tabular-nums"
              />
              <VnDateCalendarPicker
                valueIso={parseVnDateToIso(editorDraft.dateOfBirth)}
                maxIso={getVnTodayIso()}
                minYear={Number(getVnTodayIso().slice(0, 4)) - 120}
                ariaLabel="Chọn ngày sinh trên lịch"
                onSelectDate={(dmy) => {
                  clearFieldError('dateOfBirth');
                  setEditorDraft({
                    ...editorDraft,
                    dateOfBirth: dmy,
                  });
                }}
              />
            </div>
            {fieldErrors.dateOfBirth && (
              <p className="text-[11px] font-medium text-rose-600">{fieldErrors.dateOfBirth}</p>
            )}
          </div>

          <div className="space-y-1">
            <label className="block text-xs font-semibold text-slate-700">
              Giới tính <span className="text-rose-600">*</span>
            </label>
            <select
              value={editorDraft.gender}
              onChange={(e) => {
                clearFieldError('gender');
                setEditorDraft({
                  ...editorDraft,
                  gender: e.target.value as PatientGender | '',
                });
              }}
              onBlur={() => handleBlurField('gender')}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900"
            >
              <option value="">-- Chọn giới tính --</option>
              <option value="MALE">Nam</option>
              <option value="FEMALE">Nữ</option>
              <option value="OTHER">Khác</option>
            </select>
            {fieldErrors.gender && (
              <p className="text-[11px] font-medium text-rose-600">{fieldErrors.gender}</p>
            )}
          </div>

          <div className="space-y-1">
            <label className="block text-xs font-semibold text-slate-700">Nhóm máu (tùy chọn)</label>
            <select
              value={editorDraft.isCustomBloodType ? 'OTHER' : editorDraft.bloodType}
              onChange={(e) => {
                clearFieldError('bloodType');
                const val = e.target.value;
                if (val === 'OTHER') {
                  setEditorDraft({
                    ...editorDraft,
                    isCustomBloodType: true,
                    bloodType: '',
                  });
                } else {
                  setEditorDraft({
                    ...editorDraft,
                    isCustomBloodType: false,
                    bloodType: val,
                  });
                }
              }}
              onBlur={() => {
                if (!editorDraft.isCustomBloodType) handleBlurField('bloodType');
              }}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900"
            >
              {BLOOD_TYPES.map((bt) => (
                <option key={bt || 'none'} value={bt}>
                  {bt || 'Chưa rõ'}
                </option>
              ))}
              <option value="OTHER">Khác (tự nhập)</option>
            </select>
            {editorDraft.isCustomBloodType && (
              <input
                type="text"
                maxLength={50}
                value={editorDraft.bloodType}
                onChange={(e) => {
                  clearFieldError('bloodType');
                  setEditorDraft({ ...editorDraft, bloodType: e.target.value });
                }}
                onBlur={() => handleBlurField('bloodType')}
                placeholder="Nhập nhóm máu (VD: Rh null, A chưa rõ Rh)"
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900"
              />
            )}
            {fieldErrors.bloodType && (
              <p className="text-[11px] font-medium text-rose-600">{fieldErrors.bloodType}</p>
            )}
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div className="space-y-1">
              <label className="block text-xs font-semibold text-slate-700">Chiều cao (cm)</label>
              <input
                type="text"
                inputMode="decimal"
                maxLength={6}
                value={editorDraft.heightCm}
                onChange={(e) => {
                  clearFieldError('heightCm');
                  setEditorDraft({ ...editorDraft, heightCm: e.target.value });
                }}
                onBlur={() => handleBlurField('heightCm')}
                placeholder="165"
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900"
              />
              {fieldErrors.heightCm && (
                <p className="text-[11px] font-medium text-rose-600">{fieldErrors.heightCm}</p>
              )}
            </div>
            <div className="space-y-1">
              <label className="block text-xs font-semibold text-slate-700">Cân nặng (kg)</label>
              <input
                type="text"
                inputMode="decimal"
                maxLength={6}
                value={editorDraft.weightKg}
                onChange={(e) => {
                  clearFieldError('weightKg');
                  setEditorDraft({ ...editorDraft, weightKg: e.target.value });
                }}
                onBlur={() => handleBlurField('weightKg')}
                placeholder="60"
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900"
              />
              {fieldErrors.weightKg && (
                <p className="text-[11px] font-medium text-rose-600">{fieldErrors.weightKg}</p>
              )}
            </div>
          </div>
        </div>

        {/* Bệnh nền */}
        <div className="space-y-1">
          <label className="block text-xs font-semibold text-slate-700">
            Bệnh nền / Bệnh mạn tính
          </label>
          <input
            type="text"
            maxLength={1000}
            value={editorDraft.chronicDiseases}
            onChange={(e) => {
              clearFieldError('chronicDiseases');
              setEditorDraft({
                ...editorDraft,
                chronicDiseases: e.target.value,
                noKnownChronicConditions: e.target.value.trim()
                  ? false
                  : editorDraft.noKnownChronicConditions,
              });
            }}
            onBlur={() => handleBlurField('chronicDiseases')}
            placeholder="VD: Tăng huyết áp, Tiểu đường type 2 (để trống nếu không có)"
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900"
          />
          {fieldErrors.chronicDiseases && (
            <p className="text-[11px] font-medium text-rose-600">{fieldErrors.chronicDiseases}</p>
          )}
          <ChronicQuickChips
            value={editorDraft.chronicDiseases}
            onChange={(nextVal) =>
              setEditorDraft({
                ...editorDraft,
                chronicDiseases: nextVal,
                noKnownChronicConditions: nextVal.trim()
                  ? false
                  : editorDraft.noKnownChronicConditions,
              })
            }
          />
          {!editorDraft.chronicDiseases.trim() && (
            <label className="inline-flex items-center gap-2 pt-1 text-xs text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={editorDraft.noKnownChronicConditions}
                onChange={(e) =>
                  setEditorDraft({
                    ...editorDraft,
                    noKnownChronicConditions: e.target.checked,
                  })
                }
                className="h-3.5 w-3.5 rounded border-slate-300"
              />
              <span>Xác nhận thành viên hiện không có bệnh nền / bệnh mạn tính</span>
            </label>
          )}
        </div>

        {/* Dị ứng */}
        <div className="space-y-1.5">
          <AllergyEditorBlock
            rows={editorDraft.allergies}
            optionalHint={false}
            rowErrors={allergyRowErrors}
            onRowBlur={handleBlurAllergyRow}
            onAdd={() =>
              setEditorDraft({
                ...editorDraft,
                noKnownAllergies: false,
                allergies: [
                  ...editorDraft.allergies,
                  {
                    id: createDraftAllergyId(),
                    allergenType: 'DRUG',
                    allergenName: '',
                    severity: 'MODERATE',
                    clinicalManifestation: '',
                  },
                ],
              })
            }
            onUpdate={(rowId, patch) => {
              setAllergyRowErrors((prev) => {
                if (!prev[rowId]) return prev;
                const next = { ...prev };
                const rowErr = { ...next[rowId] };
                if ('allergenName' in patch) delete rowErr.allergenName;
                if ('clinicalManifestation' in patch) delete rowErr.clinicalManifestation;
                next[rowId] = rowErr;
                return next;
              });
              setEditorDraft({
                ...editorDraft,
                allergies: editorDraft.allergies.map((r) =>
                  r.id === rowId ? { ...r, ...patch } : r
                ),
              });
            }}
            onRemove={(rowId) => {
              const target = editorDraft.allergies.find((r) => r.id === rowId);
              setEditorDraft({
                ...editorDraft,
                allergies: editorDraft.allergies.filter((r) => r.id !== rowId),
                removedAllergyIds: target?.persistedId
                  ? [...editorDraft.removedAllergyIds, target.persistedId]
                  : editorDraft.removedAllergyIds,
              });
            }}
          />
          {editorDraft.allergies.length === 0 && (
            <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={editorDraft.noKnownAllergies}
                onChange={(e) =>
                  setEditorDraft({
                    ...editorDraft,
                    noKnownAllergies: e.target.checked,
                  })
                }
                className="h-3.5 w-3.5 rounded border-slate-300"
              />
              <span>Xác nhận thành viên chưa ghi nhận dị ứng thuốc / thực phẩm / môi trường</span>
            </label>
          )}
        </div>

        {/* Thuốc đang dùng & Tiền sử phẫu thuật */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="space-y-1">
            <label className="block text-xs font-semibold text-slate-700">
              Thuốc đang sử dụng thường xuyên (tùy chọn)
            </label>
            <textarea
              rows={2}
              maxLength={2000}
              value={editorDraft.currentMedications}
              onChange={(e) => {
                clearFieldError('currentMedications');
                setEditorDraft({ ...editorDraft, currentMedications: e.target.value });
              }}
              onBlur={() => handleBlurField('currentMedications')}
              placeholder="VD: Amlodipine 5mg mỗi sáng..."
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900"
            />
            {fieldErrors.currentMedications && (
              <p className="text-[11px] font-medium text-rose-600">
                {fieldErrors.currentMedications}
              </p>
            )}
          </div>

          <div className="space-y-1">
            <label className="block text-xs font-semibold text-slate-700">
              Tiền sử phẫu thuật / nhập viện gần đây (tùy chọn)
            </label>
            <textarea
              rows={2}
              maxLength={2000}
              value={editorDraft.surgicalAndHospitalHistory}
              onChange={(e) => {
                clearFieldError('surgicalAndHospitalHistory');
                setEditorDraft({
                  ...editorDraft,
                  surgicalAndHospitalHistory: e.target.value,
                });
              }}
              onBlur={() => handleBlurField('surgicalAndHospitalHistory')}
              placeholder="VD: Phẫu thuật ruột thừa năm 2022..."
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900"
            />
            {fieldErrors.surgicalAndHospitalHistory && (
              <p className="text-[11px] font-medium text-rose-600">
                {fieldErrors.surgicalAndHospitalHistory}
              </p>
            )}
          </div>
        </div>

        <div className="flex justify-end gap-2 pt-1">
          <button
            type="button"
            onClick={() => {
              setEditorDraft(null);
              setEditorError(null);
              setFieldErrors({});
            }}
            className="rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 cursor-pointer"
          >
            Hủy
          </button>
          <button
            type="button"
            disabled={isSavingMember}
            onClick={() => void handleSaveMemberDraft()}
            className="rounded-lg bg-primary px-4 py-2 text-xs font-semibold text-white hover:bg-primary/90 disabled:opacity-50 cursor-pointer"
          >
            {isSavingMember ? 'Đang lưu...' : 'Lưu hồ sơ thành viên'}
          </button>
        </div>
      </div>
  ) : null;

  return (
    <section
      data-testid="pre-contract-health-intake-section"
      className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6"
    >
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-200 pb-3">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <span className="material-symbols-outlined text-[20px] text-primary">
              clinical_notes
            </span>
            <h2 className="text-base font-bold tracking-tight text-slate-900">
              Hồ sơ sức khỏe ban đầu &amp; Tiền sử bệnh ({readySelectedCount}/{requiredMemberCount} thành viên sẵn sàng)
            </h2>
          </div>
          <p className="text-xs leading-relaxed text-slate-600">
            Vui lòng khai báo đầy đủ tình trạng sức khỏe cho đủ <strong>{requiredMemberCount}</strong> thành viên tham gia gói. Bác sĩ sẽ thẩm định hồ sơ này trước khi chấp nhận tiếp nhận và mở ký hợp đồng 4 bên.
          </p>
        </div>

        <button
          type="button"
          data-testid="add-intake-member-btn"
          onClick={() => {
            setEditorError(null);
            setEditorDraft(
              emptyCreateDraft(registrationMode === 'PROXY' ? 'PARENT' : 'SPOUSE')
            );
          }}
          className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-primary/30 bg-primary/5 px-3 py-1.5 text-xs font-semibold text-primary transition-colors hover:bg-primary/10 cursor-pointer"
        >
          <span className="material-symbols-outlined text-[16px]">person_add</span>
          <span>Thêm thành viên</span>
        </button>
      </div>

      {loadError && (
        <div role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
          {loadError}
        </div>
      )}

      {uploadError && (
        <div role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
          {uploadError}
        </div>
      )}

      {deleteError && (
        <div role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
          {deleteError}
        </div>
      )}

      {isLoading ? (
        <p className="py-4 text-center text-xs text-slate-500">
          Đang tải danh sách thành viên gia đình...
        </p>
      ) : (
        <div className="space-y-3">
          {lockedMembers.length > 0 && (
            <div className="flex items-center justify-between text-xs">
              <p className="font-semibold text-slate-700">
                Hồ sơ khả dụng để gắn vào gói này ({availableMembers.length})
              </p>
              <span className="text-[11px] text-slate-500">
                Mỗi thành viên chỉ thuộc tối đa 1 gói đang mở
              </span>
            </div>
          )}

          {availableMembers.map((member) => {
            const isSelected = selectedIds.includes(member.id);
            const decl = declarations[member.id];
            const missing = missingFieldsOfMember(member, decl);
            const hasChronic = memberHasChronicData(member);
            const hasAllergy = memberHasAllergyData(member);
            const isComplete = missing.length === 0;
            const isHouseholdHead =
              (member.relationshipToHead || '').trim().toUpperCase() === 'SELF';
            const isDeletingThis = deletingMemberId === member.id;
            const isEditingThis =
              editorDraft?.mode === 'edit' && editorDraft.memberId === member.id;
            const isSelfRequired = registrationMode === 'SELF_INCLUDED' && isHouseholdHead;
            const isConfirmingDelete = confirmDeleteId === member.id;

            return (
              <div
                key={member.id}
                data-testid={`intake-member-card-${member.id}`}
                className={`relative rounded-xl border p-4 transition-colors space-y-2.5 ${
                  isSelected
                    ? isComplete
                      ? 'border-emerald-200 bg-emerald-50/30'
                      : 'border-amber-300 bg-amber-50/40'
                    : 'border-slate-200 bg-slate-50/50'
                }`}
              >
                {!isHouseholdHead &&
                  member.membershipStatus !== 'LOCKED_ACTIVE' &&
                  member.membershipStatus !== 'LOCKED_PENDING' && (
                  <button
                    type="button"
                    data-testid={`remove-intake-member-${member.id}`}
                    aria-label={`Xóa hồ sơ ${member.fullName}`}
                    title={`Xóa hồ sơ ${member.fullName}`}
                    disabled={Boolean(deletingMemberId)}
                    onClick={() => {
                      setDeleteError(null);
                      setConfirmDeleteId(member.id);
                    }}
                    className="absolute top-3 right-3 inline-flex h-7 w-7 items-center justify-center rounded-lg border border-transparent text-slate-400 transition-colors hover:border-rose-200 hover:bg-rose-50 hover:text-rose-600 disabled:opacity-50 cursor-pointer"
                  >
                    {isDeletingThis ? (
                      <span
                        className="material-symbols-outlined text-[15px] animate-spin"
                        aria-hidden="true"
                      >
                        progress_activity
                      </span>
                    ) : (
                      <span className="text-base leading-none font-semibold" aria-hidden="true">
                        ×
                      </span>
                    )}
                  </button>
                )}

                {isConfirmingDelete && (
                  <div
                    role="alertdialog"
                    aria-label={`Xác nhận xóa hồ sơ ${member.fullName}`}
                    data-testid={`confirm-remove-intake-member-${member.id}`}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 pr-9 text-xs text-rose-900"
                  >
                    <span>
                      Xóa hồ sơ <strong>{member.fullName}</strong> khỏi gia đình? Thao tác này không thể hoàn tác.
                    </span>
                    <span className="flex gap-1.5">
                      <button
                        type="button"
                        disabled={isDeletingThis}
                        onClick={() => void handleDeleteMember(member)}
                        className="rounded-md bg-rose-600 px-2.5 py-1 font-semibold text-white hover:bg-rose-700 disabled:opacity-60 cursor-pointer"
                      >
                        {isDeletingThis ? 'Đang xóa...' : 'Xóa'}
                      </button>
                      <button
                        type="button"
                        disabled={isDeletingThis}
                        onClick={() => setConfirmDeleteId(null)}
                        className="rounded-md border border-rose-200 bg-white px-2.5 py-1 font-semibold text-rose-800 hover:bg-rose-100 cursor-pointer"
                      >
                        Hủy
                      </button>
                    </span>
                  </div>
                )}

                <div
                  className={`flex flex-wrap items-start justify-between gap-2 ${
                    !isHouseholdHead ? 'pr-9' : ''
                  }`}
                >
                  <label
                    title={
                      isSelfRequired
                        ? 'Hình thức "Trực tiếp tham gia" luôn bao gồm hồ sơ Chủ hộ'
                        : undefined
                    }
                    className={`flex items-start gap-2.5 ${
                      registrationMode === 'PROXY' && isHouseholdHead
                        ? 'cursor-not-allowed opacity-60'
                        : isSelfRequired
                          ? 'cursor-default'
                          : 'cursor-pointer'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={isSelected}
                      disabled={
                        (registrationMode === 'PROXY' && isHouseholdHead) ||
                        (isSelfRequired && isSelected)
                      }
                      onChange={() => toggleSelectMember(member.id)}
                      aria-label={`Chọn ${member.fullName} tham gia gói`}
                      className="mt-1 h-4 w-4 rounded border-slate-300 text-primary disabled:cursor-not-allowed"
                    />
                    <div className="space-y-0.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-bold text-slate-900">
                          {member.fullName}
                        </span>
                        <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600">
                          {RELATIONSHIP_LABEL[member.relationshipToHead] || member.relationshipToHead}
                        </span>
                        {isSelected && (
                          <span
                            className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                              isComplete
                                ? 'bg-emerald-100 text-emerald-800'
                                : 'bg-amber-100 text-amber-900'
                            }`}
                          >
                            {isComplete ? 'Đủ thông tin ✓' : `Thiếu: ${missing.join(', ')}`}
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-slate-600">
                        Ngày sinh: {formatDisplayDate(member.dateOfBirth)} · Giới tính:{' '}
                        {member.gender === 'MALE'
                          ? 'Nam'
                          : member.gender === 'FEMALE'
                            ? 'Nữ'
                            : member.gender === 'OTHER'
                              ? 'Khác'
                              : 'Chưa cập nhật'}
                        {member.bloodType ? ` · Nhóm máu ${member.bloodType}` : ''}
                      </p>
                    </div>
                  </label>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      aria-expanded={isEditingThis}
                      onClick={() => {
                        setEditorError(null);
                        setFieldErrors({});
                        setEditorDraft(isEditingThis ? null : draftFromMember(member, decl));
                      }}
                      className={`rounded-lg border px-2.5 py-1 text-xs font-semibold cursor-pointer ${
                        isEditingThis
                          ? 'border-primary/40 bg-primary/10 text-primary hover:bg-primary/15'
                          : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      {isEditingThis ? 'Thu gọn' : 'Cập nhật hồ sơ'}
                    </button>
                    <label className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-primary hover:bg-slate-50 cursor-pointer">
                      {uploadingForId === member.id ? 'Đang tải...' : 'Đính kèm tài liệu'}
                      <input
                        type="file"
                        accept=".pdf,image/png,image/jpeg"
                        className="sr-only"
                        disabled={uploadingForId === member.id}
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          if (file) {
                            void handleUploadDocument(member.id, file);
                          }
                          e.target.value = '';
                        }}
                      />
                    </label>
                  </div>
                </div>

                {/* Tóm tắt tiền sử đã có */}
                <div className="grid grid-cols-1 gap-2 pl-6 text-xs text-slate-700 sm:grid-cols-2">
                  <div>
                    <span className="font-semibold text-slate-800">Bệnh nền: </span>
                    {hasChronic ? (
                      <span>
                        {member.chronicDiseases ||
                          member.chronicConditions?.map((c) => c.conditionName).join(', ')}
                      </span>
                    ) : decl?.noKnownChronicConditions ? (
                      <span className="text-slate-600">Không có bệnh nền</span>
                    ) : (
                      <span className="text-slate-500">Chưa cập nhật</span>
                    )}
                  </div>

                  <div>
                    <span className="font-semibold text-slate-800">Dị ứng: </span>
                    {hasAllergy ? (
                      <span className="text-rose-700 font-medium">
                        {member.allergies?.map((a) => a.allergenName).join(', ')}
                      </span>
                    ) : decl?.noKnownAllergies ? (
                      <span className="text-slate-600">Chưa ghi nhận dị ứng</span>
                    ) : (
                      <span className="text-slate-500">Chưa cập nhật</span>
                    )}
                  </div>

                  {member.currentMedications && (
                    <div className="sm:col-span-2">
                      <span className="font-semibold text-slate-800">Thuốc đang dùng: </span>
                      <span>{member.currentMedications}</span>
                    </div>
                  )}
                  {member.surgicalAndHospitalHistory && (
                    <div className="sm:col-span-2">
                      <span className="font-semibold text-slate-800">
                        Tiền sử phẫu thuật / nhập viện:{' '}
                      </span>
                      <span>{member.surgicalAndHospitalHistory}</span>
                    </div>
                  )}
                  {member.documents && member.documents.length > 0 && (
                    <div className="sm:col-span-2 space-y-1.5">
                      <span className="text-[11px] font-semibold text-slate-600">
                        Tài liệu y tế đã đính kèm ({member.documents.length}):
                      </span>
                      <div className="flex flex-wrap gap-1.5">
                        {member.documents.map((doc) => (
                          <span
                            key={doc.id || doc.documentName}
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 py-1 text-[11px] text-slate-700"
                          >
                            <button
                              type="button"
                              disabled={(!doc.id && !isExternalHttpUrl(doc.fileUrl)) || busyDocumentId === doc.id}
                              onClick={() => {
                                if (doc.id || isExternalHttpUrl(doc.fileUrl)) {
                                  void handleOpenDocument(
                                    member.id,
                                    doc.id || '',
                                    doc.documentName,
                                    doc.fileUrl
                                  );
                                }
                              }}
                              className="font-medium text-primary hover:underline disabled:opacity-50 cursor-pointer"
                            >
                              {doc.documentName}
                            </button>
                            {doc.id && (
                              <button
                                type="button"
                                aria-label={`Xóa tài liệu ${doc.documentName}`}
                                disabled={busyDocumentId === doc.id}
                                onClick={() => void handleDeleteDocument(member.id, doc.id!)}
                                className="ml-0.5 inline-flex items-center rounded px-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600 disabled:opacity-50 cursor-pointer"
                              >
                                ×
                              </button>
                            )}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}
                </div>

                {isEditingThis && memberEditorPanel}
              </div>
            );
          })}

          {editorDraft?.mode === 'create' && memberEditorPanel}

          {availableMembers.length < requiredMemberCount && (
            <div className="rounded-xl border border-dashed border-amber-300 bg-amber-50/50 p-3.5 text-xs text-amber-900">
              Bạn đang đăng ký gói cho <strong>{requiredMemberCount}</strong> thành viên nhưng hiện mới có{' '}
              <strong>{availableMembers.length}</strong> hồ sơ thành viên khả dụng. Vui lòng bấm{' '}
              <strong>&quot;Thêm thành viên&quot;</strong> để khai báo đủ trước khi gửi bác sĩ thẩm định.
            </div>
          )}

          {lockedMembers.length > 0 && (
            <div
              data-testid="intake-locked-members-section"
              className="rounded-xl border border-slate-200 bg-slate-50/70"
            >
              <button
                type="button"
                onClick={() => setShowLockedMembers((prev) => !prev)}
                aria-expanded={showLockedMembers}
                className="flex w-full items-center justify-between gap-2 px-4 py-3 text-left text-xs font-semibold text-slate-700 hover:bg-slate-100/70 rounded-xl cursor-pointer"
              >
                <span className="inline-flex items-center gap-1.5">
                  <span className="material-symbols-outlined text-[16px] text-slate-500">
                    lock
                  </span>
                  <span>
                    Đang thuộc gói chăm sóc khác ({lockedMembers.length})
                  </span>
                </span>
                <span className="material-symbols-outlined text-[18px] text-slate-400">
                  {showLockedMembers ? 'expand_less' : 'expand_more'}
                </span>
              </button>

              {showLockedMembers && (
                <div className="space-y-2 border-t border-slate-200 p-3">
                  {lockedMembers.map((member) => {
                    const lockedLabel =
                      member.lockedContract?.careGroupName || 'Gói chăm sóc khác';
                    const statusBadge =
                      member.membershipStatus === 'LOCKED_ACTIVE'
                        ? 'Đang hiệu lực'
                        : 'Đang chờ xử lý';
                    return (
                      <div
                        key={member.id}
                        data-testid={`intake-locked-member-card-${member.id}`}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white/80 px-3 py-2.5 opacity-80"
                      >
                        <div className="flex items-start gap-2.5">
                          <input
                            type="checkbox"
                            checked={false}
                            disabled
                            aria-label={`${member.fullName} đang thuộc gói khác`}
                            className="mt-1 h-4 w-4 rounded border-slate-300 text-slate-400 cursor-not-allowed"
                          />
                          <div className="space-y-0.5">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="text-xs font-bold text-slate-700">
                                {member.fullName}
                              </span>
                              <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-600">
                                {RELATIONSHIP_LABEL[member.relationshipToHead] ||
                                  member.relationshipToHead}
                              </span>
                            </div>
                            <p className="text-[11px] text-slate-500">
                              Đang thuộc gói: <strong>{lockedLabel}</strong>
                              {member.lockedContract?.doctorName
                                ? ` · BS ${member.lockedContract.doctorName}`
                                : ''}
                            </p>
                          </div>
                        </div>
                        <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-600">
                          {statusBadge}
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Khối mục tiêu chăm sóc & lưu ý lâm sàng cấp hộ */}
      <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50/70 p-4">
        <div className="space-y-0.5">
          <p className="text-sm font-semibold text-slate-900">
            Mục tiêu chăm sóc &amp; Lưu ý lâm sàng của hộ gia đình
          </p>
        </div>

        {((initialScreeningPrefill?.ageGroups?.length ?? 0) > 0 ||
          (initialScreeningPrefill?.careCategories?.length ?? 0) > 0) && (
          <div
            data-testid="intake-matching-prefill-tags"
            className="space-y-2 rounded-lg border border-blue-200 bg-blue-50/70 p-3 text-xs"
          >
            <p className="font-semibold text-blue-950">
              Đã tự động điền sẵn từ phiên gợi ý bác sĩ:
            </p>
            {(initialScreeningPrefill?.ageGroups?.length ?? 0) > 0 && (
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="font-medium text-blue-900">Nhóm tuổi:</span>
                {initialScreeningPrefill!.ageGroups!.map((group) => (
                  <span
                    key={`prefill-ag-${group}`}
                    className="rounded-full border border-sky-200 bg-white px-2.5 py-0.5 text-[11px] font-medium text-sky-900"
                  >
                    {group}
                  </span>
                ))}
              </div>
            )}
            {(initialScreeningPrefill?.careCategories?.length ?? 0) > 0 && (
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="font-medium text-blue-900">Nhu cầu chăm sóc:</span>
                {initialScreeningPrefill!.careCategories!.map((cat) => (
                  <span
                    key={`prefill-cat-${cat}`}
                    className="rounded-full border border-violet-200 bg-white px-2.5 py-0.5 text-[11px] font-medium text-violet-900"
                  >
                    {cat}
                  </span>
                ))}
              </div>
            )}
          </div>
        )}

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="space-y-1">
            <label
              htmlFor="intake-care-goals"
              className="block text-xs font-semibold text-slate-700"
            >
              Mục tiêu chăm sóc chính của gia đình
            </label>
            <textarea
              id="intake-care-goals"
              rows={2}
              maxLength={1500}
              value={careGoals}
              onChange={(e) => setCareGoals(e.target.value)}
              placeholder="VD: Theo dõi huyết áp định kỳ cho ông bà và tư vấn dinh dưỡng cho trẻ nhỏ..."
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900"
            />
          </div>

          <div className="space-y-1">
            <label
              htmlFor="intake-additional-notes"
              className="block text-xs font-semibold text-slate-700"
            >
              Lưu ý lâm sàng bổ sung cho bác sĩ (tùy chọn)
            </label>
            <textarea
              id="intake-additional-notes"
              rows={2}
              maxLength={1500}
              value={additionalNotes}
              onChange={(e) => setAdditionalNotes(e.target.value)}
              placeholder="VD: Ông nội khó đi lại cần khám tại phòng tầng 1..."
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900"
            />
          </div>
        </div>
      </div>

      {intakeState.blockingMessage && (
        <p
          role="status"
          data-testid="intake-blocking-notice"
          className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-medium text-amber-900"
        >
          {intakeState.blockingMessage}
        </p>
      )}
    </section>
  );
}
