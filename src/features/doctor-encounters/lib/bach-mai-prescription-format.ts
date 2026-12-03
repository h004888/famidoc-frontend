import type { BachMaiDrugItem } from '../components/bach-mai-prescription-sheet';
import { patientAgeMonths } from '@/lib/prescription-rules';

/** Helper định dạng dùng chung cho toa thuốc mẫu Bạch Mai (bản HTML và bản xuất PNG). */

export function formatVnDateLine(raw?: string | null): string {
  const iso = (raw ?? new Date(Date.now() + 7 * 3600000).toISOString()).slice(0, 10);
  const [yyyy, mm, dd] = iso.split('-');
  if (yyyy && mm && dd) {
    return `Ngày ${dd} tháng ${mm} năm ${yyyy}`;
  }
  return 'Ngày ... tháng ... năm ...';
}

export function formatAgeLabel(dob?: string | null, atDate?: string | null): string {
  const at = (atDate ?? new Date(Date.now() + 7 * 3600000).toISOString()).slice(0, 10);
  const months = patientAgeMonths(dob, at);
  if (months === null) return '—';
  if (months < 72) return `${months} tháng`;
  return `${Math.floor(months / 12)} tuổi`;
}

export function formatGenderLabel(gender?: string | null): string {
  if (gender === 'MALE') return 'Nam';
  if (gender === 'FEMALE') return 'Nữ';
  if (gender === 'OTHER') return 'Khác';
  return '—';
}

export function formatDrugTitle(drug: BachMaiDrugItem): string {
  const name = drug.medicationName.trim();
  const strength = drug.strength?.trim() ?? '';
  const nameWithStrength =
    strength && !name.toLowerCase().includes(strength.toLowerCase())
      ? `${name} ${strength}`
      : name;
  const ingredient = drug.activeIngredient?.trim() ?? '';
  const isSingle =
    !drug.medicationType || drug.medicationType === 'SINGLE_INGREDIENT';
  if (
    isSingle &&
    ingredient &&
    !name.toLowerCase().startsWith(ingredient.toLowerCase())
  ) {
    return `${ingredient} (${nameWithStrength})`;
  }
  return nameWithStrength;
}
