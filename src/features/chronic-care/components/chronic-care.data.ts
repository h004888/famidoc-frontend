export interface VitalRecord {
  id: string;
  timestamp: string;
  bpSystolic: number;
  bpDiastolic: number;
  glucose: number; // mmol/L
  heartRate: number; // bpm
  spo2: number; // %
  device: string;
  notes?: string;
  status: 'normal' | 'warning' | 'critical';
}

export interface MemberVitalProfile {
  id: string;
  name: string;
  relation: string;
  age: number;
  doctorName: string;
  alertType: 'warning' | 'good';
  alertTitle: string;
  alertMessage: string;
  bpTarget: string;
  glucoseTarget: string;
  chartSys: number[];
  chartDia: number[];
  records: VitalRecord[];
}

export const CHART_DATES = [
  '21/10',
  '22/10',
  '23/10',
  '24/10',
  '25/10',
  '26/10',
  '27/10',
];

export const INITIAL_MEMBER_VITALS: Record<string, MemberVitalProfile> = {
  'mem-01': {
    id: 'mem-01',
    name: 'Nguyễn Văn Phúc',
    relation: 'Ông nội (Chủ hộ)',
    age: 78,
    doctorName: 'PGS.TS Nguyễn Trọng Nghĩa',
    alertType: 'warning',
    alertTitle: 'Lưu ý biến động Huyết áp buổi tối (Cần theo dõi nhẹ)',
    alertMessage:
      'Tối 25/10 và 26/10 huyết áp tâm thu tăng nhẹ lên 132–138 mmHg. PGS.TS Nguyễn Trọng Nghĩa dặn: Uống thuốc huyết áp đúng giờ sáng, ngâm chân nước ấm trước khi ngủ và hạn chế ăn mặn vào bữa tối.',
    bpTarget: 'Mục tiêu: < 135/85 mmHg',
    glucoseTarget: 'Mục tiêu: 4.4 - 7.0 mmol/L',
    chartSys: [120, 122, 138, 126, 132, 122, 124],
    chartDia: [79, 78, 86, 81, 84, 78, 80],
    records: [
      {
        id: 'v-01',
        timestamp: '27/10/2026 · 07:30',
        bpSystolic: 124,
        bpDiastolic: 80,
        glucose: 5.6,
        heartRate: 74,
        spo2: 98,
        device: 'Máy đo Omron HEM-7600T',
        status: 'normal',
        notes: 'Đo trước ăn sáng',
      },
      {
        id: 'v-02',
        timestamp: '26/10/2026 · 19:45',
        bpSystolic: 132,
        bpDiastolic: 84,
        glucose: 6.8,
        heartRate: 78,
        spo2: 98,
        device: 'Máy đo Omron HEM-7600T',
        status: 'warning',
        notes: 'Sau ăn tối 2 tiếng',
      },
      {
        id: 'v-03',
        timestamp: '26/10/2026 · 07:15',
        bpSystolic: 122,
        bpDiastolic: 78,
        glucose: 5.4,
        heartRate: 72,
        spo2: 99,
        device: 'Máy đo Omron HEM-7600T',
        status: 'normal',
        notes: 'Đo trước ăn sáng',
      },
      {
        id: 'v-04',
        timestamp: '25/10/2026 · 20:00',
        bpSystolic: 138,
        bpDiastolic: 86,
        glucose: 7.2,
        heartRate: 82,
        spo2: 97,
        device: 'Nhập tay tại nhà',
        status: 'warning',
        notes: 'Hơi mỏi người sau khi đi bộ tối trời lạnh',
      },
      {
        id: 'v-05',
        timestamp: '24/10/2026 · 08:00',
        bpSystolic: 120,
        bpDiastolic: 79,
        glucose: 5.5,
        heartRate: 73,
        spo2: 99,
        device: 'Bác sĩ Nghĩa đo tại nhà',
        status: 'normal',
        notes: 'Khám định kỳ tại nhà',
      },
    ],
  },
  'mem-02': {
    id: 'mem-02',
    name: 'Trần Thị Mai',
    relation: 'Mẹ',
    age: 42,
    doctorName: 'ThS.BS Võ Thị Phương Thảo',
    alertType: 'good',
    alertTitle: 'Chỉ số sinh hiệu 7 ngày qua hoàn toàn ổn định',
    alertMessage:
      'Huyết áp và đường huyết của chị Mai duy trì ở ngưỡng lý tưởng (115/75 mmHg). Tiếp tục duy trì chế độ vận động nhẹ và bổ sung Canxi + Vitamin D3 mỗi sáng.',
    bpTarget: 'Mục tiêu: < 125/80 mmHg',
    glucoseTarget: 'Mục tiêu: 4.0 - 6.0 mmol/L',
    chartSys: [114, 116, 115, 118, 115, 114, 115],
    chartDia: [74, 75, 74, 76, 75, 73, 75],
    records: [
      {
        id: 'v-21',
        timestamp: '27/10/2026 · 07:00',
        bpSystolic: 115,
        bpDiastolic: 75,
        glucose: 5.2,
        heartRate: 72,
        spo2: 99,
        device: 'Máy đo Omron HEM-7600T',
        status: 'normal',
        notes: 'Đo buổi sáng trước khi đi làm',
      },
      {
        id: 'v-22',
        timestamp: '24/10/2026 · 20:00',
        bpSystolic: 118,
        bpDiastolic: 76,
        glucose: 5.4,
        heartRate: 74,
        spo2: 99,
        device: 'Nhập tay tại nhà',
        status: 'normal',
        notes: 'Đo kiểm tra định kỳ cuối tuần',
      },
    ],
  },
  'mem-03': {
    id: 'mem-03',
    name: 'Nguyễn Minh Quân',
    relation: 'Con trai',
    age: 12,
    doctorName: 'BSCKII Trần Mai Phương',
    alertType: 'good',
    alertTitle: 'Thể trạng & Hô hấp của bé phát triển tốt',
    alertMessage:
      'Nồng độ oxy máu SpO2 luôn đạt 99–100%, nhịp tim và huyết áp đúng chuẩn lứa tuổi 12. Nhớ xịt mũi nước muối sinh lý cho bé vào buổi sáng khi trời lạnh.',
    bpTarget: 'Chuẩn lứa tuổi: 100 - 115/75',
    glucoseTarget: 'Chuẩn: 4.0 - 5.8 mmol/L',
    chartSys: [104, 105, 106, 104, 105, 103, 105],
    chartDia: [64, 65, 66, 65, 64, 64, 65],
    records: [
      {
        id: 'v-31',
        timestamp: '26/10/2026 · 19:00',
        bpSystolic: 105,
        bpDiastolic: 65,
        glucose: 4.8,
        heartRate: 82,
        spo2: 100,
        device: 'Bác sĩ Phương kiểm tra',
        status: 'normal',
        notes: 'Sau khi tập thể thao buổi chiều',
      },
    ],
  },
};
