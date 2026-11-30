import type {
  BachMaiDrugItem,
  BachMaiPrescriptionSheetProps,
} from '@/features/doctor-encounters/components/bach-mai-prescription-sheet';
import { patientAgeMonths } from '@/lib/prescription-rules';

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

function wrapLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
): string[] {
  const paragraphs = text.normalize('NFC').split('\n');
  const lines: string[] = [];
  for (const para of paragraphs) {
    const words = para.split(/\s+/).filter(Boolean);
    if (words.length === 0) {
      lines.push('');
      continue;
    }
    let current = words[0];
    for (let i = 1; i < words.length; i += 1) {
      const candidate = `${current} ${words[i]}`;
      if (ctx.measureText(candidate).width <= maxWidth) {
        current = candidate;
      } else {
        lines.push(current);
        current = words[i];
      }
    }
    lines.push(current);
  }
  return lines;
}

/**
 * Render tờ đơn thuốc chuẩn mẫu Bệnh viện Bạch Mai ra ảnh PNG (2x HiDPI)
 * bằng Canvas 2D thuần để tránh lỗi CSS color-function trên các trình duyệt.
 */
export async function exportBachMaiPrescriptionPng(
  props: BachMaiPrescriptionSheetProps,
  fileName?: string,
): Promise<void> {
  const width = 820;
  const padding = 48;
  const contentWidth = width - padding * 2;
  const scale = 2;

  const measureCanvas = document.createElement('canvas');
  const mCtx = measureCanvas.getContext('2d');
  if (!mCtx) {
    throw new Error('Trình duyệt không hỗ trợ xuất ảnh.');
  }

  const fontSerif = '"Times New Roman", "Segoe UI", Arial, sans-serif';
  const nfc = (text: string) => text.normalize('NFC');
  const ageLabel = formatAgeLabel(props.dateOfBirth, props.prescribedDate);
  const months = patientAgeMonths(
    props.dateOfBirth,
    (props.prescribedDate ?? new Date(Date.now() + 7 * 3600000).toISOString()).slice(0, 10),
  );
  const isYoungChild = months !== null && months < 72;
  const followUpVn = props.followUpDate
    ? (() => {
        const [y, m, d] = String(props.followUpDate).slice(0, 10).split('-');
        return y && m && d ? `${d}/${m}/${y}` : props.followUpDate;
      })()
    : '';

  // Tính chiều cao động trước khi vẽ
  let y = padding;
  y += 88; // Header 2 cột + barcode
  y += 42; // Tiêu đề ĐƠN THUỐC

  // Thông tin hành chính & Chẩn đoán
  mCtx.font = `14px ${fontSerif}`;
  const infoRows: string[] = [
    `Họ tên: ${props.patientName}   |   Tuổi: ${ageLabel}   |   Giới tính: ${formatGenderLabel(props.gender)}`,
  ];
  if (isYoungChild) {
    infoRows.push(
      `Cân nặng: ${props.weightKg ? `${props.weightKg} kg` : '—'}   |   Người chăm sóc: ${props.caregiverName || '—'}`,
    );
  }
  if (props.identityDocument || props.insuranceNumber) {
    infoRows.push(
      [
        props.identityDocument ? `CCCD/Định danh: ${props.identityDocument}` : '',
        props.insuranceNumber ? `BHYT: ${props.insuranceNumber}` : '',
      ]
        .filter(Boolean)
        .join('   |   '),
    );
  }
  if (props.address || props.phone) {
    infoRows.push(
      [
        props.address ? `Địa chỉ: ${props.address}` : '',
        props.phone ? `Điện thoại: ${props.phone}` : '',
      ]
        .filter(Boolean)
        .join('   |   '),
    );
  }
  infoRows.push(`Chẩn đoán: ${props.diagnosis || 'Chưa cập nhật chẩn đoán'}`);

  for (const row of infoRows) {
    y += wrapLines(mCtx, row, contentWidth).length * 22;
  }
  y += 20;

  // Danh sách thuốc
  const drugBlocks = props.drugs.map((drug, idx) => {
    mCtx.font = `bold 14px ${fontSerif}`;
    const title = `${idx + 1}. ${formatDrugTitle(drug)}`;
    const qty = `${drug.quantity ?? '—'} ${drug.unit ?? ''}`.trim();
    const titleLines = wrapLines(mCtx, title, contentWidth - 130);

    mCtx.font = `13px ${fontSerif}`;
    const usage = [
      drug.dosage ? `Liều: ${drug.dosage}` : '',
      drug.frequency ? `Cách dùng: ${drug.frequency}` : '',
      drug.durationDays ? `${drug.durationDays} ngày` : '',
    ]
      .filter(Boolean)
      .join(' · ');
    const usageLines = usage ? wrapLines(mCtx, usage, contentWidth - 24) : [];
    const blockHeight = titleLines.length * 20 + usageLines.length * 18 + 14;
    return { titleLines, qty, usageLines, blockHeight };
  });

  if (drugBlocks.length === 0) {
    y += 32;
  } else {
    for (const block of drugBlocks) {
      y += block.blockHeight;
    }
  }
  y += 18;

  mCtx.font = `14px ${fontSerif}`;
  const instructionLines = props.instructions
    ? wrapLines(mCtx, `Lời dặn của bác sĩ: ${props.instructions}`, contentWidth)
    : [];
  y += instructionLines.length * 20;
  if (followUpVn) y += 26;

  y += 140; // Chân trang 4 cột ký tên
  y += 105; // Ghi chú chuẩn Thông tư 26/2025/TT-BYT
  const height = Math.max(y + padding, 640);

  const canvas = document.createElement('canvas');
  canvas.width = width * scale;
  canvas.height = height * scale;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Không khởi tạo được bộ vẽ ảnh.');
  }
  ctx.scale(scale, scale);

  // Nền trắng
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, width, height);

  // Viền khung tờ đơn
  ctx.strokeStyle = '#cbd5e1';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(16, 16, width - 32, height - 32);

  let cursorY = padding;

  // Header trái
  ctx.fillStyle = '#0f172a';
  ctx.font = `bold 12px ${fontSerif}`;
  ctx.fillText('BỘ Y TẾ', padding, cursorY);
  cursorY += 18;
  ctx.font = `bold 15px ${fontSerif}`;
  ctx.fillText(
    (props.facilityName || 'CƠ SỞ Y TẾ FAMIDOC').toUpperCase(),
    padding,
    cursorY,
  );
  cursorY += 17;
  ctx.font = `12px ${fontSerif}`;
  ctx.fillStyle = '#334155';
  ctx.fillText(props.departmentLabel || 'Khám tại nhà', padding, cursorY);
  if (props.facilityAddress) {
    cursorY += 16;
    ctx.fillText(props.facilityAddress, padding, cursorY);
  }

  // Header phải: Barcode + mã (ẩn nếu hideInternalMeta)
  if (!props.hideInternalMeta) {
    const barcodeSeed = props.prescriptionCode || props.orderCode || '0000000000';
    let bx = width - padding - 120;
    const by = padding - 6;
    ctx.fillStyle = '#0f172a';
    for (let i = 0; i < 28; i += 1) {
      const code = barcodeSeed.charCodeAt(i % barcodeSeed.length);
      const w = (code % 3) + 1;
      if (i % 2 === 0) {
        ctx.fillRect(bx, by, w, 24);
      }
      bx += w + ((code >> 2) % 2) + 1;
    }
    ctx.font = `11px ${fontSerif}`;
    ctx.fillStyle = '#475569';
    ctx.textAlign = 'right';
    ctx.fillText(
      nfc(`Mã BN: ${props.patientCode || '—'}`),
      width - padding,
      padding + 34,
    );
    ctx.fillText(
      nfc(`Mã đơn: ${props.prescriptionCode || props.orderCode || '—'}`),
      width - padding,
      padding + 49,
    );
  }

  // Tiêu đề ĐƠN THUỐC
  cursorY = padding + 92;
  ctx.textAlign = 'center';
  ctx.fillStyle = '#0f172a';
  ctx.font = `bold 20px ${fontSerif}`;
  ctx.fillText('ĐƠN THUỐC', width / 2, cursorY);
  cursorY += 32;

  // Thông tin hành chính
  ctx.textAlign = 'left';
  ctx.font = `14px ${fontSerif}`;
  for (const row of infoRows) {
    const lines = wrapLines(ctx, row, contentWidth);
    for (const line of lines) {
      ctx.fillStyle = row.startsWith('Chẩn đoán:') ? '#0f172a' : '#1e293b';
      ctx.font = row.startsWith('Chẩn đoán:')
        ? `bold 14px ${fontSerif}`
        : `14px ${fontSerif}`;
      ctx.fillText(line, padding, cursorY);
      cursorY += 22;
    }
  }

  cursorY += 8;
  ctx.strokeStyle = '#cbd5e1';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(padding, cursorY);
  ctx.lineTo(width - padding, cursorY);
  ctx.stroke();
  cursorY += 22;

  // Danh sách thuốc
  if (drugBlocks.length === 0) {
    ctx.fillStyle = '#64748b';
    ctx.font = `italic 14px ${fontSerif}`;
    ctx.fillText('Không có thuốc được kê.', padding, cursorY);
    cursorY += 28;
  } else {
    for (const block of drugBlocks) {
      ctx.fillStyle = '#0f172a';
      ctx.font = `bold 14px ${fontSerif}`;
      block.titleLines.forEach((line, idx) => {
        ctx.fillText(line, padding, cursorY);
        if (idx === 0) {
          ctx.textAlign = 'right';
          ctx.fillText(`SL: ${block.qty}`, width - padding, cursorY);
          ctx.textAlign = 'left';
        }
        cursorY += 20;
      });
      ctx.fillStyle = '#334155';
      ctx.font = `13px ${fontSerif}`;
      for (const line of block.usageLines) {
        ctx.fillText(line, padding + 18, cursorY);
        cursorY += 18;
      }
      cursorY += 10;
    }
  }

  ctx.strokeStyle = '#cbd5e1';
  ctx.beginPath();
  ctx.moveTo(padding, cursorY);
  ctx.lineTo(width - padding, cursorY);
  ctx.stroke();
  cursorY += 22;

  // Lời dặn & Tái khám
  ctx.fillStyle = '#0f172a';
  ctx.font = `14px ${fontSerif}`;
  for (const line of instructionLines) {
    ctx.fillText(line, padding, cursorY);
    cursorY += 20;
  }
  if (followUpVn) {
    ctx.font = `bold 14px ${fontSerif}`;
    ctx.fillText(`Hẹn tái khám: ${followUpVn}`, padding, cursorY);
    cursorY += 26;
  }

  // Chân trang chữ ký 4 cột giống BachMaiPrescriptionSheet
  cursorY += 16;
  ctx.textAlign = 'right';
  ctx.fillStyle = '#334155';
  ctx.font = `italic 12px ${fontSerif}`;
  ctx.fillText(nfc(formatVnDateLine(props.prescribedDate)), width - padding, cursorY);
  cursorY += 22;

  if (props.hideInternalMeta) {
    const signCenterX = width - padding - 90;
    ctx.textAlign = 'center';
    ctx.fillStyle = '#0f172a';
    ctx.font = `bold 12px ${fontSerif}`;
    ctx.fillText(nfc('BÁC SĨ KHÁM BỆNH'), signCenterX, cursorY);
    cursorY += 46;
    ctx.font = `bold 13px ${fontSerif}`;
    ctx.fillText(
      nfc(props.doctorName || 'Bác sĩ điều trị'),
      signCenterX,
      cursorY,
    );
  } else {
    const colWidth = contentWidth / 4;
    const cols = ['BỆNH NHÂN', 'NGƯỜI GIAO', 'KHOA DƯỢC', 'BÁC SĨ KHÁM BỆNH'];
    ctx.textAlign = 'center';
    ctx.fillStyle = '#0f172a';
    ctx.font = `bold 12px ${fontSerif}`;
    cols.forEach((title, idx) => {
      const cx = padding + colWidth * idx + colWidth / 2;
      ctx.fillText(nfc(title), cx, cursorY);
    });

    cursorY += 46;
    ctx.font = `bold 13px ${fontSerif}`;
    ctx.fillText(
      nfc(props.doctorName || 'Bác sĩ điều trị'),
      padding + colWidth * 3 + colWidth / 2,
      cursorY,
    );
  }

  // Ghi chú chuẩn Thông tư 26/2025/TT-BYT
  cursorY += 24;
  ctx.strokeStyle = '#cbd5e1';
  ctx.beginPath();
  ctx.moveTo(padding, cursorY);
  ctx.lineTo(width - padding, cursorY);
  ctx.stroke();
  cursorY += 18;

  ctx.textAlign = 'left';
  ctx.fillStyle = '#334155';
  ctx.font = `italic bold 11px ${fontSerif}`;
  ctx.fillText(nfc('"Ghi chú:'), padding, cursorY);
  cursorY += 16;
  ctx.font = `11px ${fontSerif}`;
  const notes = [
    '- Dùng thuốc theo đơn và đúng hướng dẫn.',
    '- Nếu dị ứng thuốc hoặc có bất thường phải ngừng thuốc và liên hệ ngay bác sĩ.',
    '- Hết thuốc đi khám lại, mang theo đơn này.',
    `- Họ tên bố hoặc mẹ bệnh nhân dưới 72 tháng tuổi: ${props.caregiverName || '....................'}`,
    '- Đơn thuốc có giá trị mua, lĩnh thuốc trong thời hạn tối đa 05 ngày kể từ ngày kê đơn thuốc"',
  ];
  for (const note of notes) {
    ctx.fillText(nfc(note), padding, cursorY);
    cursorY += 15;
  }

  const dataUrl = canvas.toDataURL('image/png');
  const link = document.createElement('a');
  const safeCode = (props.prescriptionCode || 'don-thuoc')
    .replace(/[^a-zA-Z0-9_-]/g, '-')
    .toLowerCase();
  link.href = dataUrl;
  link.download = fileName || `${safeCode}.png`;
  link.click();
}
