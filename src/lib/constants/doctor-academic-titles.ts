export interface DoctorAcademicTitleOption {
  value: string;
  label: string;
  desc: string;
}

export const DOCTOR_ACADEMIC_TITLE_OPTIONS: DoctorAcademicTitleOption[] = [
  {
    value: 'BS',
    label: 'Bác sĩ (BS)',
    desc: 'Bác sĩ đa khoa có chứng chỉ hành nghề',
  },
  {
    value: 'BSNT',
    label: 'Bác sĩ Nội trú (BSNT)',
    desc: 'Đào tạo nội trú chuyên sâu tại bệnh viện lớn',
  },
  {
    value: 'ThS.BS',
    label: 'Thạc sĩ Bác sĩ (ThS.BS)',
    desc: 'Trình độ Thạc sĩ Y học',
  },
  {
    value: 'BS.CKI',
    label: 'Bác sĩ Chuyên khoa I (BS.CKI)',
    desc: 'Chuyên khoa cấp I thực hành lâm sàng',
  },
  {
    value: 'BS.CKII',
    label: 'Bác sĩ Chuyên khoa II (BS.CKII)',
    desc: 'Chuyên khoa cấp II chuyên sâu',
  },
  {
    value: 'TS.BS',
    label: 'Tiến sĩ Bác sĩ (TS.BS)',
    desc: 'Học vị Tiến sĩ Y học',
  },
  {
    value: 'PGS.TS.BS',
    label: 'Phó Giáo sư · Tiến sĩ (PGS.TS.BS)',
    desc: 'Học hàm Phó Giáo sư',
  },
  {
    value: 'GS.TS.BS',
    label: 'Giáo sư · Tiến sĩ (GS.TS.BS)',
    desc: 'Học hàm Giáo sư',
  },
];

/**
 * Học hàm / học vị chuẩn → mã danh mục học vị (DoctorDegreeCatalog.code)
 * và học hàm (DoctorAcademicTitleCatalog.code). Đồng bộ với backend parseDoctorTitle.
 */
export const DOCTOR_TITLE_CODE_MAP: Record<string, { degreeCode: string; academicCode?: string }> = {
  BS: { degreeCode: 'BS' },
  BSNT: { degreeCode: 'BSNT' },
  'ThS.BS': { degreeCode: 'THS' },
  'BS.CKI': { degreeCode: 'CKI' },
  'BS.CKII': { degreeCode: 'CKII' },
  'TS.BS': { degreeCode: 'TS' },
  'PGS.TS.BS': { degreeCode: 'TS', academicCode: 'PGS' },
  'GS.TS.BS': { degreeCode: 'TS', academicCode: 'GS' },
};

/** Bậc trình độ (enum DoctorDegree trong CSDL) → học hàm / học vị chuẩn. */
export const DOCTOR_DEGREE_TO_TITLE: Record<string, string> = {
  BS: 'BS',
  BSNT: 'BSNT',
  THS: 'ThS.BS',
  CKI: 'BS.CKI',
  CKII: 'BS.CKII',
  TS: 'TS.BS',
  PGS: 'PGS.TS.BS',
  GS: 'GS.TS.BS',
};

const CATALOG_UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

/** Chỉ gửi ID danh mục thật từ CSDL (bỏ qua ID giả của dữ liệu dự phòng khi API danh mục lỗi). */
export function isCatalogUuid(id: string | undefined | null): id is string {
  return typeof id === 'string' && CATALOG_UUID_REGEX.test(id);
}
