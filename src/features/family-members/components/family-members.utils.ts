import type {
  AllergenType,
  AllergySeverity,
  PatientAllergyDto,
  PatientChronicConditionDto,
  PatientDto,
  PatientGender,
  PatientLockedContractDto,
  PatientMembershipStatus,
  PatientRelationship,
  PatientVerificationStatus,
} from '@/lib/api';

export interface MemberProfile {
  id: string;
  name: string;
  relationship: string;
  rawDateOfBirth: string;
  birthDate: string;
  gender: 'Nam' | 'Nữ' | 'Khác' | 'Chưa cập nhật';
  profileCompleteness?: {
    isComplete: boolean;
    missing: Array<'dateOfBirth' | 'gender'>;
  };
  avatar: string;
  bloodType: string;
  heightCm?: number | null;
  weightKg?: number | null;
  allergies: PatientAllergyDto[];
  allergyNames: string[];
  allergyIds: string[];
  chronicConditions: PatientChronicConditionDto[];
  chronicDiseases: string[];
  emergencyContact: { name: string; phone: string; relation: string };
  isHouseholdHead?: boolean;
  membershipStatus?: PatientMembershipStatus;
  lockedContract?: PatientLockedContractDto | null;
  verificationStatus?: PatientVerificationStatus;
  verificationNote?: string | null;
}

export interface DraftAllergyItem {
  id: string;
  persistedId?: string;
  allergenName: string;
  allergenType: AllergenType;
  severity: AllergySeverity;
  clinicalManifestation: string;
}

export const BLOOD_TYPE_OPTIONS = [
  'O+',
  'O-',
  'A+',
  'A-',
  'B+',
  'B-',
  'AB+',
  'AB-',
] as const;

export const STANDARD_RELATION_OPTIONS = [
  { value: 'Cha ruột', label: 'Cha ruột' },
  { value: 'Mẹ ruột', label: 'Mẹ ruột' },
  { value: 'Vợ', label: 'Vợ' },
  { value: 'Chồng', label: 'Chồng' },
  { value: 'Con trai', label: 'Con trai' },
  { value: 'Con gái', label: 'Con gái' },
  { value: 'Khác', label: 'Người thân khác' },
] as const;

export const ALLERGEN_TYPE_OPTIONS: { value: AllergenType; label: string }[] = [
  { value: 'DRUG', label: 'Thuốc' },
  { value: 'FOOD', label: 'Thực phẩm' },
  { value: 'ENVIRONMENTAL', label: 'Môi trường' },
];

export const ALLERGY_SEVERITY_OPTIONS: {
  value: AllergySeverity;
  label: string;
}[] = [
  { value: 'MILD', label: 'Nhẹ' },
  { value: 'MODERATE', label: 'Trung bình' },
  { value: 'LIFE_THREATENING_ANAPHYLAXIS', label: 'Nguy hiểm (Sốc phản vệ)' },
];

export function createEmptyDraftAllergy(): DraftAllergyItem {
  return {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    allergenName: '',
    allergenType: 'DRUG',
    severity: 'MILD',
    clinicalManifestation: '',
  };
}

export function getTodayIsoInVietnam(): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Ho_Chi_Minh',
  }).format(new Date());
}

export function validateFullNameInput(rawName: string): string | null {
  const trimmed = rawName.trim();
  if (!trimmed) return 'Vui lòng nhập họ và tên thành viên.';
  if (trimmed.length < 2 || trimmed.length > 100) {
    return 'Họ và tên phải có từ 2 đến 100 ký tự.';
  }
  if (!/^[\p{L}\s'.-]+$/u.test(trimmed)) {
    return 'Họ và tên chỉ được chứa chữ cái và khoảng trắng hợp lệ.';
  }
  const letters = trimmed.match(/\p{L}/gu);
  if (!letters || letters.length < 2) {
    return 'Họ và tên phải có ít nhất 2 chữ cái.';
  }
  return null;
}

export function validateBirthDateInput(
  rawDate: string,
  required: boolean,
): string | null {
  const trimmed = rawDate.trim();
  if (!trimmed) {
    return required ? 'Vui lòng nhập ngày tháng năm sinh của thành viên.' : null;
  }

  if (!/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    return 'Ngày tháng năm sinh không hợp lệ.';
  }

  const parsed = new Date(`${trimmed}T00:00:00.000Z`);
  if (
    Number.isNaN(parsed.getTime()) ||
    parsed.toISOString().slice(0, 10) !== trimmed
  ) {
    return 'Ngày tháng năm sinh không hợp lệ.';
  }

  const dobIso = trimmed;
  const todayVn = getTodayIsoInVietnam();
  if (dobIso > todayVn) {
    return 'Ngày sinh không thể là ngày trong tương lai.';
  }

  const minYear = Number(todayVn.slice(0, 4)) - 120;
  const minDobIso = `${String(minYear).padStart(4, '0')}${todayVn.slice(4)}`;
  if (dobIso < minDobIso) {
    return 'Ngày sinh không hợp lệ (tuổi vượt quá 120 năm).';
  }

  return null;
}

export function mapGenderLabelToCode(
  gender: MemberProfile['gender'],
): PatientGender | undefined {
  if (gender === 'Nữ') return 'FEMALE';
  if (gender === 'Khác') return 'OTHER';
  if (gender === 'Nam') return 'MALE';
  return undefined;
}

export function getInitials(fullName: string): string {
  const initials = Array.from(fullName.trim())
    .join('')
    .split(/\s+/)
    .filter(Boolean)
    .slice(-2)
    .map((part) => Array.from(part)[0] ?? '')
    .join('')
    .toUpperCase();
  return initials || '?';
}

const RELATION_LABEL_TO_CODE: Record<string, PatientRelationship> = {
  'Cha ruột': 'PARENT',
  'Mẹ ruột': 'PARENT',
  'Vợ': 'SPOUSE',
  'Chồng': 'SPOUSE',
  'Vợ / Chồng': 'SPOUSE',
  'Con trai': 'CHILD',
  'Con gái': 'CHILD',
  'Con': 'CHILD',
  'Chủ hộ (Đại diện)': 'SELF',
  'Bản thân': 'SELF',
  'Khác': 'OTHER',
};

const RELATION_CODE_TO_LABEL: Record<string, string> = {
  SELF: 'Chủ hộ (Đại diện)',
  SPOUSE: 'Vợ / Chồng',
  CHILD: 'Con',
  CON: 'Con',
  VO: 'Vợ',
  CHONG: 'Chồng',
  PARENT: 'Cha / Mẹ',
  BO: 'Cha ruột',
  ME: 'Mẹ ruột',
  OTHER: 'Người thân',
};

export function mapRelationLabelToCode(label: string): PatientRelationship {
  if (RELATION_LABEL_TO_CODE[label]) {
    return RELATION_LABEL_TO_CODE[label];
  }
  const normalized = label.trim().toUpperCase();
  if (['SELF', 'SPOUSE', 'CHILD', 'PARENT', 'OTHER'].includes(normalized)) {
    return normalized as PatientRelationship;
  }
  if (label.toLowerCase().includes('con')) return 'CHILD';
  if (
    label.toLowerCase().includes('vợ') ||
    label.toLowerCase().includes('chồng')
  )
    return 'SPOUSE';
  if (
    label.toLowerCase().includes('cha') ||
    label.toLowerCase().includes('mẹ')
  )
    return 'PARENT';
  return 'OTHER';
}

function formatBirthDisplay(rawIso?: string | null): {
  rawDate: string;
  display: string;
} {
  if (!rawIso) {
    return { rawDate: '', display: 'Chưa cập nhật' };
  }
  const dateObj = new Date(rawIso);
  if (Number.isNaN(dateObj.getTime())) {
    return { rawDate: '', display: 'Chưa cập nhật' };
  }
  const yyyy = dateObj.getUTCFullYear();
  const mm = String(dateObj.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(dateObj.getUTCDate()).padStart(2, '0');
  const age = Math.max(0, new Date().getFullYear() - yyyy);
  return {
    rawDate: `${yyyy}-${mm}-${dd}`,
    display: `${dd}/${mm}/${yyyy} (${age} tuổi)`,
  };
}

export function mapPatientDtoToMemberProfile(
  p: PatientDto,
  emergencyFallback?: { name: string; phone: string },
  extraAllergiesOrDtos?: string[] | PatientAllergyDto[],
): MemberProfile {
  const { rawDate, display } = formatBirthDisplay(p.dateOfBirth);
  const relKey = (p.relationshipToHead || 'OTHER').trim().toUpperCase();

  let allergyDtos: PatientAllergyDto[] = [];
  let allergyList: string[] = [];
  let allergyIdList: string[] = [];

  if (Array.isArray(extraAllergiesOrDtos)) {
    const dtos: PatientAllergyDto[] = [];
    for (const item of extraAllergiesOrDtos) {
      if (typeof item === 'string') {
        const trimmed = item.trim();
        if (trimmed && !trimmed.toLowerCase().includes('không có')) {
          dtos.push({
            allergenType: 'DRUG',
            allergenName: trimmed,
            severity: 'MILD',
          });
        }
      } else if (item && item.allergenName?.trim()) {
        dtos.push(item);
      }
    }
    allergyDtos = dtos;
    allergyList =
      dtos.length > 0
        ? dtos.map((a) => a.allergenName)
        : ['Không có tiền sử dị ứng'];
    allergyIdList = dtos.map((a) => a.id).filter(Boolean) as string[];
  } else if (p.allergies && p.allergies.length > 0) {
    allergyDtos = p.allergies;
    allergyList = p.allergies.map((a) => a.allergenName);
    allergyIdList = p.allergies.map((a) => a.id).filter(Boolean) as string[];
  } else {
    allergyDtos = [];
    allergyList = ['Không có tiền sử dị ứng'];
  }

  const structuredConditions = Array.isArray(p.chronicConditions)
    ? p.chronicConditions
    : [];
  const chronicList =
    structuredConditions.length > 0
      ? structuredConditions.map((c) => c.conditionName).filter(Boolean)
      : p.chronicDiseases && p.chronicDiseases.trim()
        ? p.chronicDiseases
            .split(',')
            .map((item) => item.trim())
            .filter(Boolean)
        : ['Không có bệnh nền mạn tính'];

  return {
    id: p.id,
    name: p.fullName,
    relationship:
      RELATION_CODE_TO_LABEL[relKey] || p.relationshipToHead || 'Người thân',
    rawDateOfBirth: rawDate,
    birthDate: display,
    gender:
      p.gender === 'FEMALE'
        ? 'Nữ'
        : p.gender === 'OTHER'
          ? 'Khác'
          : p.gender === 'MALE'
            ? 'Nam'
            : 'Chưa cập nhật',
    profileCompleteness: p.profileCompleteness,
    avatar: '',
    bloodType: p.bloodType?.trim() || 'Chưa rõ',
    heightCm: p.heightCm ?? null,
    weightKg: p.weightKg ?? null,
    allergies: allergyDtos,
    allergyNames: allergyList,
    allergyIds: allergyIdList,
    chronicConditions: structuredConditions,
    chronicDiseases: chronicList,
    emergencyContact: {
      name: emergencyFallback?.name || 'Đại diện hộ gia đình',
      phone: emergencyFallback?.phone || 'Chưa cập nhật',
      relation: 'Đại diện hộ gia đình',
    },
    isHouseholdHead: relKey === 'SELF',
    membershipStatus: p.membershipStatus,
    lockedContract: p.lockedContract ?? null,
    verificationStatus: p.verificationStatus ?? 'UNVERIFIED',
    verificationNote: p.verificationNote ?? null,
  };
}

export function getMemberDisplaySummary(m: MemberProfile) {
  const initials = getInitials(m.name);
  const ageDisplay = m.birthDate.split('(')[1]?.replace(')', '') || m.birthDate;
  const hasChronic = !m.chronicDiseases.some((cd) =>
    cd.toLowerCase().includes('không có'),
  );
  const hasAllergy = !m.allergyNames.some((a) =>
    a.toLowerCase().includes('không có'),
  );
  const chronicText = hasChronic
    ? m.chronicDiseases.join(', ')
    : 'Không có bệnh nền';
  const allergySummary = hasAllergy
    ? m.allergyNames.length > 2
      ? `${m.allergyNames.slice(0, 2).join(', ')} (+${m.allergyNames.length - 2})`
      : m.allergyNames.join(', ')
    : 'Không dị ứng';
  const hasKnownBloodType = m.bloodType !== 'Chưa rõ';

  return {
    initials,
    ageDisplay,
    hasChronic,
    hasAllergy,
    chronicText,
    allergySummary,
    hasKnownBloodType,
  };
}
