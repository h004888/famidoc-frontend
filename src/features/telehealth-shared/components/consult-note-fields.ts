import type { ConsultNoteInput } from '@/lib/api/telehealth.api';

export type ConsultNoteField = keyof ConsultNoteInput;

export interface ConsultNoteFieldMeta {
  key: ConsultNoteField;
  label: string;
  familyLabel: string;
  placeholder: string;
  quickPicks: string[];
}

/**
 * Các mục ghi chú bác sĩ điền trong lúc gọi Video. `familyLabel` là tiêu đề hiển thị
 * cho gia đình sau buổi khám (ngôn ngữ dễ hiểu, hướng hành động).
 */
export const CONSULT_NOTE_FIELDS: ConsultNoteFieldMeta[] = [
  {
    key: 'conditionSummary',
    label: 'Tình trạng / bệnh ghi nhận *',
    familyLabel: 'Bác sĩ ghi nhận',
    placeholder: 'VD: Viêm họng cấp, sốt nhẹ 37.8°C, chưa có dấu hiệu khó thở...',
    quickPicks: [],
  },
  {
    key: 'medicationAdvice',
    label: 'Thuốc nên mua / cách dùng',
    familyLabel: 'Thuốc cần mua & cách dùng',
    placeholder: 'VD: Paracetamol 500mg — uống 1 viên khi sốt > 38.5°C, cách nhau ≥ 6 giờ...',
    quickPicks: [
      'Oresol pha đúng hướng dẫn, uống từng ngụm nhỏ.',
      'Nước muối sinh lý 0.9% súc họng / nhỏ mũi 3 lần/ngày.',
      'Tiếp tục dùng thuốc đang điều trị, không tự ý ngưng thuốc.',
    ],
  },
  {
    key: 'dietAdvice',
    label: 'Chế độ ăn uống',
    familyLabel: 'Ăn uống nên & không nên',
    placeholder: 'VD: Uống đủ 2 lít nước/ngày, ăn cháo/súp mềm, hạn chế đồ chiên rán...',
    quickPicks: [],
  },
  {
    key: 'exerciseAdvice',
    label: 'Vận động / tập luyện',
    familyLabel: 'Vận động & nghỉ ngơi',
    placeholder: 'VD: Nghỉ ngơi 2–3 ngày; sau đó đi bộ nhẹ 20–30 phút/ngày...',
    quickPicks: [],
  },
  {
    key: 'warningSigns',
    label: 'Dấu hiệu cần đi khám ngay',
    familyLabel: 'Đi khám / gọi cấp cứu ngay nếu',
    placeholder: 'VD: Sốt > 39°C kéo dài quá 2 ngày, khó thở, đau ngực, li bì...',
    quickPicks: [],
  },
  {
    key: 'followUpAdvice',
    label: 'Theo dõi / tái khám',
    familyLabel: 'Theo dõi & tái khám',
    placeholder: 'VD: Đo huyết áp sáng/tối và ghi lại; đặt lịch tư vấn lại sau 1 tuần...',
    quickPicks: ['Đặt lịch tư vấn Video lại sau 1 tuần.'],
  },
];
