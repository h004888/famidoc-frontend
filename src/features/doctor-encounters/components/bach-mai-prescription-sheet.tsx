import React from 'react';
import { patientAgeMonths } from '@/lib/prescription-rules';

export interface BachMaiDrugItem {
  medicationName: string;
  activeIngredient?: string | null;
  strength?: string | null;
  medicationType?: string | null;
  dosage?: string | null;
  frequency?: string | null;
  durationDays?: number | string | null;
  quantity?: number | string | null;
  unit?: string | null;
}

export interface BachMaiPrescriptionSheetProps {
  facilityName?: string | null;
  facilityAddress?: string | null;
  departmentLabel?: string | null;
  prescriptionCode?: string | null;
  patientCode?: string | null;
  orderCode?: string | null;
  patientName: string;
  dateOfBirth?: string | null;
  gender?: string | null;
  identityDocument?: string | null;
  phone?: string | null;
  insuranceNumber?: string | null;
  address?: string | null;
  diagnosis?: string | null;
  weightKg?: string | number | null;
  caregiverName?: string | null;
  prescribedDate?: string | null;
  doctorName?: string | null;
  instructions?: string | null;
  followUpDate?: string | null;
  drugs: BachMaiDrugItem[];
  hideInternalMeta?: boolean;
}

function BarcodeSvg({ value }: { value: string }) {
  const seed = value || '0000000000';
  const bars: Array<{ x: number; w: number }> = [];
  let cursor = 2;
  for (let i = 0; i < 28; i += 1) {
    const code = seed.charCodeAt(i % seed.length);
    const w = (code % 3) + 1;
    if (i % 2 === 0) {
      bars.push({ x: cursor, w });
    }
    cursor += w + ((code >> 2) % 2) + 1;
  }
  return (
    <svg
      aria-hidden="true"
      viewBox={`0 0 ${Math.max(cursor + 2, 100)} 28`}
      className="h-7 w-28 mx-auto"
    >
      {bars.map((b, idx) => (
        <rect key={idx} x={b.x} y={1} width={b.w} height={26} fill="#0f172a" />
      ))}
    </svg>
  );
}

function formatVnDateLine(raw?: string | null): string {
  const iso = (raw ?? new Date(Date.now() + 7 * 3600000).toISOString()).slice(0, 10);
  const [yyyy, mm, dd] = iso.split('-');
  if (yyyy && mm && dd) {
    return `Ngày ${dd} tháng ${mm} năm ${yyyy}`;
  }
  return 'Ngày ... tháng ... năm ...';
}

function formatAgeLabel(dob?: string | null, atDate?: string | null): string {
  const at = (atDate ?? new Date(Date.now() + 7 * 3600000).toISOString()).slice(0, 10);
  const months = patientAgeMonths(dob, at);
  if (months === null) return '—';
  if (months < 72) return `${months} tháng`;
  return `${Math.floor(months / 12)} tuổi`;
}

function formatGenderLabel(gender?: string | null): string {
  if (gender === 'MALE') return 'Nam';
  if (gender === 'FEMALE') return 'Nữ';
  if (gender === 'OTHER') return 'Khác';
  return '—';
}

function formatDrugTitle(drug: BachMaiDrugItem): string {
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

export function BachMaiPrescriptionSheet({
  facilityName,
  facilityAddress,
  departmentLabel = 'Khám tại nhà',
  prescriptionCode,
  patientCode,
  orderCode,
  patientName,
  dateOfBirth,
  gender,
  identityDocument,
  phone,
  insuranceNumber,
  address,
  diagnosis,
  weightKg,
  caregiverName,
  prescribedDate,
  doctorName,
  instructions,
  followUpDate,
  drugs,
  hideInternalMeta = false,
}: BachMaiPrescriptionSheetProps) {
  const ageLabel = formatAgeLabel(dateOfBirth, prescribedDate);
  const months = patientAgeMonths(
    dateOfBirth,
    (prescribedDate ?? new Date(Date.now() + 7 * 3600000).toISOString()).slice(0, 10),
  );
  const isYoungChild = months !== null && months < 72;
  const followUpVn = followUpDate
    ? (() => {
        const [y, m, d] = String(followUpDate).slice(0, 10).split('-');
        return y && m && d ? `${d}/${m}/${y}` : followUpDate;
      })()
    : '';

  return (
    <div
      data-testid="bach-mai-prescription-sheet"
      className="rounded-xl border border-slate-300 bg-white p-5 sm:p-7 text-slate-900 shadow-sm font-serif text-[13px] leading-relaxed space-y-4"
    >
      {/* Header 2 cột */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-0.5">
          <p className="text-xs font-bold uppercase tracking-wide">BỘ Y TẾ</p>
          <p className="text-sm font-bold uppercase">
            {facilityName || 'CƠ SỞ Y TẾ FAMIDOC'}
          </p>
          <p className="text-xs">{departmentLabel}</p>
          {facilityAddress && <p className="text-xs text-slate-700">{facilityAddress}</p>}
        </div>
        {!hideInternalMeta && (
          <div className="text-xs text-right">
            <span>Mã đơn thuốc điện tử: </span>
            <strong className="tabular-nums">
              {prescriptionCode || 'Cấp sau khi lưu đơn'}
            </strong>
          </div>
        )}
      </div>

      {/* Hàng 2 mã vạch + Tiêu đề ĐƠN THUỐC */}
      {hideInternalMeta ? (
        <div className="pt-1 text-center">
          <h2 className="text-xl font-bold tracking-wider uppercase">ĐƠN THUỐC</h2>
        </div>
      ) : (
        <div className="grid grid-cols-3 items-center gap-2 pt-1">
          <div className="text-center text-[11px]">
            <BarcodeSvg value={patientCode || patientName} />
            <p className="font-semibold tabular-nums mt-0.5">
              {patientCode || '0000000000'}
            </p>
            <p className="text-slate-600">Mã Bệnh Nhân</p>
          </div>
          <div className="text-center">
            <h2 className="text-xl font-bold tracking-wider uppercase">ĐƠN THUỐC</h2>
          </div>
          <div className="text-center text-[11px]">
            <BarcodeSvg value={orderCode || prescriptionCode || '0000000000'} />
            <p className="font-semibold tabular-nums mt-0.5">
              {orderCode || '0000000000'}
            </p>
            <p className="text-slate-600">Mã Y Lệnh</p>
          </div>
        </div>
      )}

      {/* I. THÔNG TIN BỆNH NHÂN */}
      <section className="space-y-1">
        <h3 className="text-xs font-bold uppercase underline underline-offset-2">
          I. THÔNG TIN BỆNH NHÂN:
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-12 gap-x-3 gap-y-0.5">
          <p className="sm:col-span-6">
            Họ và tên: <strong className="uppercase">{patientName}</strong>
          </p>
          <p className="sm:col-span-3">
            Tuổi: <strong>{ageLabel}</strong>
          </p>
          <p className="sm:col-span-3">
            Giới tính: <strong>{formatGenderLabel(gender)}</strong>
          </p>
          <p className="sm:col-span-6">
            Căn cước công dân: <span>{identityDocument || '—'}</span>
          </p>
          <p className="sm:col-span-6">
            Số điện thoại: <span>{phone || '—'}</span>
          </p>
          <p className="sm:col-span-6">
            Phòng khám: <span>{departmentLabel}</span>
          </p>
          <p className="sm:col-span-6">
            Số BHYT: <span>{insuranceNumber || '—'}</span>
          </p>
          <p className="sm:col-span-12">
            Địa chỉ: <span>{address || '—'}</span>
          </p>
          <p className="sm:col-span-12">
            Chẩn đoán: <strong>{diagnosis || '—'}</strong>
          </p>
          {(isYoungChild || weightKg || caregiverName) && (
            <>
              <p className="sm:col-span-4">
                Cân nặng: <strong>{weightKg ? `${weightKg} kg` : '—'}</strong>
              </p>
              <p className="sm:col-span-8">
                Họ tên bố/mẹ hoặc người đưa trẻ đến khám:{' '}
                <strong>{caregiverName || '—'}</strong>
              </p>
            </>
          )}
        </div>
      </section>

      {/* II. THÔNG TIN ĐƠN THUỐC */}
      <section className="space-y-2">
        <h3 className="text-xs font-bold uppercase underline underline-offset-2">
          II. THÔNG TIN ĐƠN THUỐC
        </h3>
        {drugs.length === 0 ? (
          <p className="text-xs italic text-slate-500">Chưa có thuốc nào được kê.</p>
        ) : (
          <ol className="space-y-2">
            {drugs.map((drug, idx) => {
              const usageParts = [
                drug.dosage ? `mỗi lần ${drug.dosage}` : '',
                drug.frequency || '',
                drug.durationDays ? `dùng ${drug.durationDays} ngày` : '',
              ]
                .filter(Boolean)
                .join(', ');
              return (
                <li key={idx} className="space-y-0.5">
                  <div className="flex items-baseline justify-between gap-4">
                    <p className="font-semibold">
                      {idx + 1}. {formatDrugTitle(drug)}
                    </p>
                    <div className="flex items-baseline gap-5 shrink-0 tabular-nums font-semibold">
                      <span>{drug.quantity || '—'}</span>
                      <span className="w-12 text-right">{drug.unit || '—'}</span>
                    </div>
                  </div>
                  {usageParts && (
                    <p className="pl-5 text-xs italic text-slate-700">{usageParts}</p>
                  )}
                </li>
              );
            })}
          </ol>
        )}

        <p className="pt-1 text-xs">
          <strong className="italic">Lời dặn của bác sĩ: </strong>
          <span>
            {[instructions?.trim(), followUpVn ? `Hẹn tái khám ngày ${followUpVn}` : '']
              .filter(Boolean)
              .join('. ') || 'Dùng thuốc theo đúng chỉ dẫn.'}
          </span>
        </p>
      </section>

      {/* Chữ ký */}
      <div className="pt-2 space-y-1">
        <div className="text-right text-xs italic">
          {formatVnDateLine(prescribedDate)}
        </div>
        {hideInternalMeta ? (
          <div className="flex justify-end pt-1 text-center text-xs font-bold uppercase">
            <div className="min-w-44 space-y-10">
              <p>BÁC SĨ KHÁM BỆNH</p>
              <p className="normal-case font-semibold text-slate-900">
                {doctorName || 'Bác sĩ điều trị'}
              </p>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-4 gap-2 text-center text-xs font-bold uppercase pt-1">
            <div>BỆNH NHÂN</div>
            <div>NGƯỜI GIAO</div>
            <div>KHOA DƯỢC</div>
            <div className="space-y-10">
              <p>BÁC SĨ KHÁM BỆNH</p>
              <p className="normal-case font-semibold text-slate-900">
                {doctorName || 'Bác sĩ điều trị'}
              </p>
            </div>
          </div>
        )}
      </div>

      {/* Ghi chú chuẩn Thông tư 26/2025/TT-BYT */}
      <div className="border-t border-slate-300 pt-2 text-[11px] leading-snug text-slate-700 space-y-0.5">
        <p className="font-semibold italic">&quot;Ghi chú:</p>
        <p>- Dùng thuốc theo đơn và đúng hướng dẫn.</p>
        <p>- Nếu dị ứng thuốc hoặc có bất thường phải ngừng thuốc và liên hệ ngay bác sĩ.</p>
        <p>- Hết thuốc đi khám lại, mang theo đơn này.</p>
        <p>- Họ tên bố hoặc mẹ bệnh nhân dưới 72 tháng tuổi: {caregiverName || '....................'}</p>
        <p>- Đơn thuốc có giá trị mua, lĩnh thuốc trong thời hạn tối đa 05 ngày kể từ ngày kê đơn thuốc&quot;</p>
      </div>
    </div>
  );
}
