'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { toast } from 'sonner';
import { contractsApi, extractErrorMessage, patientsApi } from '@/lib/api';
import {
  getGateActiveContracts,
  useFamilySubscriptionGate,
} from '@/components/layout/family-subscription-gate';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  INITIAL_MEMBER_VITALS,
  type MemberVitalProfile,
  type VitalRecord,
} from './chronic-care.data';
import { ChronicCareTrendChart } from './chronic-care-trend-chart';
import { ChronicCareLogs } from './chronic-care-logs';
import { ChronicCareAddModal } from './chronic-care-add-modal';

export function ChronicCareView() {
  const { selectedContractId, selectedContract, isLoadingGate, hasProvider } =
    useFamilySubscriptionGate();
  const [selectedMemberId, setSelectedMemberId] = useState<string>('mem-01');
  const [timeRange, setTimeRange] = useState<'7d' | '30d' | '90d'>('7d');
  const [membersVitals, setMembersVitals] =
    useState<Record<string, MemberVitalProfile>>(INITIAL_MEMBER_VITALS);
  const [contractLabel, setContractLabel] = useState<string>('Hộ gia đình FamiDoc');
  const [showAddModal, setShowAddModal] = useState(false);

  useEffect(() => {
    // Chờ gate xác định hợp đồng đang chọn để không tải nhầm dữ liệu toàn gia đình.
    if (hasProvider && isLoadingGate) return;
    let cancelled = false;
    async function loadRealFamilyVitals() {
      const [membersRes, gateRes] = await Promise.allSettled([
        patientsApi.getFamilyMembers(
          selectedContractId ? { contractId: selectedContractId } : undefined,
        ),
        contractsApi.getFamilyGateStatus(),
      ]);
      if (cancelled) return;

      const activeContracts =
        gateRes.status === 'fulfilled' ? getGateActiveContracts(gateRes.value) : [];
      const currentContract =
        (selectedContractId
          ? activeContracts.find((c) => c.id === selectedContractId)
          : undefined) ??
        selectedContract ??
        (selectedContractId ? null : (activeContracts[0] ?? null));
      if (currentContract) {
        setContractLabel(
          currentContract.careGroupName || `HĐ #${currentContract.contractNumber}`
        );
      }

      if (membersRes.status === 'fulfilled' && Array.isArray(membersRes.value) && membersRes.value.length > 0) {
        const rawMembers = membersRes.value;
        const members = selectedContractId
          ? rawMembers.filter((m) => m.lockedContract?.id === selectedContractId)
          : rawMembers;
        const vitalsResults = await Promise.allSettled(
          members.map((m) => patientsApi.getMemberVitalSigns(m.id, 30))
        );
        if (cancelled) return;

        const nextMap: Record<string, MemberVitalProfile> = {};
        const fallbackDoctorName =
          currentContract?.doctor?.fullName || 'Bác sĩ gia đình';
        const doctorByContractId = new Map<string, string>();
        for (const c of activeContracts) {
          if (c.doctor?.fullName) doctorByContractId.set(c.id, c.doctor.fullName);
        }

        members.forEach((m, idx) => {
          const doctorName =
            m.lockedContract?.doctorName ||
            (m.lockedContract?.id
              ? doctorByContractId.get(m.lockedContract.id)
              : undefined) ||
            fallbackDoctorName;
          const vRes = vitalsResults[idx];
          const vitals = vRes?.status === 'fulfilled' && Array.isArray(vRes.value) ? vRes.value : [];
          const records: VitalRecord[] = vitals.map((v) => {
            const sys = v.systolicBp ?? 120;
            const dia = v.diastolicBp ?? 80;
            const glu = v.bloodGlucose ?? 5.5;
            let status: 'normal' | 'warning' | 'critical' = 'normal';
            if (sys >= 135 || dia >= 85 || glu >= 7.0) status = 'warning';
            if (sys >= 160 || dia >= 100 || glu >= 11.0 || v.isAbnormalAlert) status = 'critical';
            return {
              id: v.id,
              timestamp: new Date(v.recordedAt).toLocaleString('vi-VN'),
              bpSystolic: sys,
              bpDiastolic: dia,
              glucose: glu,
              heartRate: v.heartRate ?? 75,
              spo2: v.spo2 ?? 98,
              device: 'Gia đình & Phòng khám',
              notes: v.isAbnormalAlert ? 'Có cảnh báo bất thường' : 'Chỉ số ổn định',
              status,
            };
          });
          const chartVitals = [...vitals].slice(0, 7).reverse();
          nextMap[m.id] = {
            id: m.id,
            name: m.fullName,
            relation: m.relationshipToHead,
            age: m.dateOfBirth
              ? Math.max(0, new Date().getFullYear() - new Date(m.dateOfBirth).getFullYear())
              : 0,
            doctorName,
            alertType: records[0]?.status === 'critical' || records[0]?.status === 'warning' ? 'warning' : 'good',
            alertTitle:
              records[0]?.status === 'warning' || records[0]?.status === 'critical'
                ? 'Cần theo dõi chỉ số'
                : 'Chỉ số ổn định',
            bpTarget: '< 130/80 mmHg',
            glucoseTarget: '4.0 - 7.0 mmol/L',
            alertMessage:
              records[0]?.status === 'warning' || records[0]?.status === 'critical'
                ? 'Có chỉ số cần theo dõi'
                : 'Các chỉ số trong ngưỡng an toàn',
            chartSys:
              chartVitals.length > 0
                ? chartVitals.map((v) => v.systolicBp ?? 120)
                : [120, 120, 120, 120, 120, 120, 120],
            chartDia:
              chartVitals.length > 0
                ? chartVitals.map((v) => v.diastolicBp ?? 80)
                : [80, 80, 80, 80, 80, 80, 80],
            records:
              records.length > 0
                ? records
                : [
                    {
                      id: `empty-${m.id}`,
                      timestamp: 'Chưa có dữ liệu đo',
                      bpSystolic: 0,
                      bpDiastolic: 0,
                      glucose: 0,
                      heartRate: 0,
                      spo2: 0,
                      device: '--',
                      notes: 'Bấm "Ghi số đo mới" để bắt đầu theo dõi',
                      status: 'normal',
                    },
                  ],
          };
        });

        setMembersVitals(nextMap);
        setSelectedMemberId(members[0].id);
      }
    }
    void loadRealFamilyVitals();
    return () => {
      cancelled = true;
    };
  }, [selectedContractId, hasProvider, isLoadingGate]);

  // State cho Form Ghi nhận số đo mới
  const [newBpSys, setNewBpSys] = useState('120');
  const [newBpDia, setNewBpDia] = useState('80');
  const [newGlucose, setNewGlucose] = useState('5.6');
  const [newHeartRate, setNewHeartRate] = useState('75');
  const [newSpo2, setNewSpo2] = useState('98');
  const [newNotes, setNewNotes] = useState('Đo trước ăn sáng');

  const currentProfile = membersVitals[selectedMemberId] || membersVitals['mem-01'];
  const latestRecord = currentProfile.records[0];

  const getInitials = (fullName: string) =>
    fullName
      .split(' ')
      .slice(-2)
      .map((part) => part[0])
      .join('')
      .toUpperCase();

  const handleAddRecord = async (e: React.FormEvent) => {
    e.preventDefault();
    const sys = parseInt(newBpSys, 10) || 120;
    const dia = parseInt(newBpDia, 10) || 80;
    const glu = parseFloat(newGlucose) || 5.6;
    const hr = parseInt(newHeartRate, 10) || 75;
    const spo2Val = parseInt(newSpo2, 10) || 98;

    try {
      const saved = await patientsApi.addMemberVitalSign(selectedMemberId, {
        systolicBp: sys,
        diastolicBp: dia,
        heartRate: hr,
        spo2: spo2Val,
        bloodGlucose: glu,
        recordedAt: new Date().toISOString(),
      });

      let status: 'normal' | 'warning' | 'critical' = 'normal';
      if (sys >= 135 || dia >= 85 || glu >= 7.0) status = 'warning';
      if (sys >= 160 || dia >= 100 || glu >= 11.0 || saved.isAbnormalAlert) status = 'critical';

      const newRec: VitalRecord = {
        id: saved.id,
        timestamp: 'Hôm nay · Vừa xong',
        bpSystolic: sys,
        bpDiastolic: dia,
        glucose: glu,
        heartRate: hr,
        spo2: spo2Val,
        device: 'Gia đình tự đo & nhập',
        notes: newNotes.trim() || 'Đo kiểm tra tại nhà',
        status,
      };

      setMembersVitals((prev) => {
        const member = prev[selectedMemberId];
        if (!member) return prev;
        return {
          ...prev,
          [selectedMemberId]: {
            ...member,
            chartSys: [...member.chartSys.slice(1), sys],
            chartDia: [...member.chartDia.slice(1), dia],
            records: [newRec, ...member.records.filter((r) => !r.id.startsWith('empty-'))],
          },
        };
      });

      setShowAddModal(false);
      toast.success(
        `Đã lưu số đo mới cho ${currentProfile.name} (${sys}/${dia} mmHg). Bác sĩ ${currentProfile.doctorName} đã nhận được cập nhật.`
      );
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Không thể lưu số đo sinh hiệu.'));
    }
  };

  // Tính tọa độ SVG cho biểu đồ
  const sysCoords = currentProfile.chartSys.map((val, idx) => {
    const x = 65 + idx * 95;
    const y = Math.round(165 - ((val - 70) / 85) * 135);
    return { x, y, val };
  });

  const diaCoords = currentProfile.chartDia.map((val, idx) => {
    const x = 65 + idx * 95;
    const y = Math.round(165 - ((val - 55) / 85) * 135);
    return { x, y, val };
  });

  return (
    <div className="min-h-full bg-[#f5f6f8] text-slate-900 font-sans antialiased">
      <div className="w-full max-w-7xl mx-auto py-6 sm:py-8 px-4 sm:px-6 lg:px-8 space-y-8">
        {/* 1. HEADER CANVAS THOÁNG ĐÃNG ĐỒNG BỘ VỚI /family */}
        <header className="space-y-4">
          <nav className="flex items-center gap-2 text-xs text-slate-500 font-medium">
            <Link
              href="/family"
              className="inline-flex items-center gap-1.5 text-slate-500 hover:text-primary transition-colors"
            >
              <span className="material-symbols-outlined text-[16px]">arrow_back</span>
              <span>Bảng Sức Khỏe Gia Đình</span>
            </Link>
            <span className="text-slate-300">/</span>
            <span className="text-slate-800 font-semibold">Theo Dõi Sinh Hiệu</span>
          </nav>

          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
            <div className="space-y-2 min-w-0">
              <div className="flex flex-wrap items-center gap-2.5">
                <Badge variant="outline" className="px-3 py-1 rounded-full text-xs font-semibold tabular-nums text-primary bg-primary/10 border-primary/20">
                  {contractLabel || 'Gói chăm sóc gia đình'}
                </Badge>
                <Badge variant="outline" className="gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-800 border-emerald-200/60">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 shrink-0 animate-pulse" />
                  <span>Bác sĩ gia đình theo dõi 24/7</span>
                </Badge>
              </div>

              <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight text-balance">
                Sổ Theo Dõi Huyết Áp &amp; Chỉ Số Sức Khỏe
              </h1>

              <p className="text-sm text-slate-600 max-w-3xl leading-relaxed">
                Theo dõi biến thiên Huyết áp, Đường huyết, Nhịp tim và Oxy máu (SpO2) từng thành viên. Bác sĩ chuyên khoa gia đình trực tiếp đánh giá và phản hồi ngay khi có bất thường.
              </p>
            </div>

            {/* Cụm nút hành động tinh gọn & phân cấp chuẩn */}
            <div className="flex flex-wrap items-center gap-3 shrink-0">
              <Button
                type="button"
                onClick={() => setShowAddModal(true)}
                className="min-h-11 rounded-xl text-sm font-semibold gap-2"
              >
                <span className="material-symbols-outlined text-[20px]">add_chart</span>
                <span>Ghi số đo mới</span>
              </Button>

              <Button
                asChild
                variant="outline"
                className="min-h-11 rounded-xl text-sm font-medium gap-2"
              >
                <Link href="/family/appointments">
                  <span className="material-symbols-outlined text-[19px] text-primary">stethoscope</span>
                  <span>Hỏi Bác sĩ</span>
                </Link>
              </Button>
            </div>
          </div>
        </header>

        {/* 2. CHỌN NGƯỜI THÂN ĐỂ XEM CHỈ SỐ (CARD SWITCHER THOÁNG MẮT) */}
        <section className="space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-lg font-bold text-slate-900 tracking-tight flex items-center gap-2">
                <span className="material-symbols-outlined text-[20px] text-primary">family_restroom</span>
                <span>Chọn Người Thân Để Xem Biểu Đồ &amp; Nhật Ký Đo</span>
              </h2>
              <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
                Bấm vào thành viên để cập nhật biểu đồ phân tích và lịch sử đo
              </p>
            </div>
            <span className="text-xs text-slate-400 font-medium hidden sm:inline">
              Đồng bộ máy đo Omron Bluetooth &amp; nhập tay
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-5 sm:gap-6">
            {Object.values(membersVitals).map((m) => {
              const isSelected = m.id === selectedMemberId;
              const latest = m.records[0];

              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setSelectedMemberId(m.id)}
                  className={`p-5 sm:p-6 rounded-2xl border text-left transition-all cursor-pointer flex items-center justify-between gap-4 outline-hidden ${
                    isSelected
                      ? 'border-primary bg-white ring-2 ring-primary/15 shadow-sm'
                      : 'border-slate-200/70 bg-white hover:bg-slate-50/70 hover:border-slate-300 shadow-xs'
                  }`}
                >
                  <div className="flex items-center gap-3.5 min-w-0">
                    <div
                      className={`w-12 h-12 rounded-2xl font-bold text-sm flex items-center justify-center shrink-0 border transition-all ${
                        isSelected
                          ? 'bg-primary text-primary-foreground border-primary'
                          : 'bg-slate-100 text-slate-700 border-slate-200/80'
                      }`}
                    >
                      {getInitials(m.name)}
                    </div>
                    <div className="min-w-0">
                      <div className="font-bold text-base text-slate-900 truncate">{m.name}</div>
                      <div className="text-xs text-slate-500 truncate mt-0.5 font-medium">
                        {m.relation} · <span className="tabular-nums">{m.age}</span> tuổi
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-col items-end gap-1.5 shrink-0">
                    {m.alertType === 'warning' ? (
                      <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-amber-50 text-amber-800 border border-amber-200/80 inline-flex items-center gap-1 whitespace-nowrap">
                        <span className="w-1.5 h-1.5 rounded-full bg-amber-500 animate-pulse" />
                        Cần chú ý
                      </span>
                    ) : (
                      <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-800 border border-emerald-200/80 inline-flex items-center gap-1 whitespace-nowrap">
                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                        Ổn định
                      </span>
                    )}
                    <span className="text-xs font-bold tabular-nums text-primary">
                      HA: {latest.bpSystolic}/{latest.bpDiastolic}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </section>

        {/* 3. BANNER NHẬN ĐỊNH & DẶN DÒ TỪ BÁC SĨ GIA ĐÌNH */}
        <section
          aria-label="Lời dặn bác sĩ gia đình"
          className={`p-6 rounded-2xl border flex flex-col sm:flex-row sm:items-center justify-between gap-5 transition-all shadow-xs ${
            currentProfile.alertType === 'warning'
              ? 'bg-amber-50/70 border-amber-200/80'
              : 'bg-emerald-50/60 border-emerald-200/80'
          }`}
        >
          <div className="flex items-start gap-4 min-w-0">
            <div
              className={`w-12 h-12 rounded-2xl flex items-center justify-center shrink-0 shadow-xs ${
                currentProfile.alertType === 'warning'
                  ? 'bg-amber-100 text-amber-800'
                  : 'bg-emerald-100 text-emerald-800'
              }`}
            >
              <span className="material-symbols-outlined text-[24px]">
                {currentProfile.alertType === 'warning' ? 'notification_important' : 'verified'}
              </span>
            </div>
            <div className="space-y-1 min-w-0">
              <div className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Dặn dò chuyên môn: {currentProfile.doctorName}
              </div>
              <h3
                className={`text-base font-bold text-balance ${
                  currentProfile.alertType === 'warning' ? 'text-amber-950' : 'text-emerald-950'
                }`}
              >
                {currentProfile.alertTitle}
              </h3>
              <p
                className={`text-xs sm:text-sm leading-relaxed ${
                  currentProfile.alertType === 'warning' ? 'text-amber-900/90' : 'text-emerald-900/90'
                }`}
              >
                {currentProfile.alertMessage}
              </p>
            </div>
          </div>

          <Link
            href="/family/appointments"
            className={`min-h-10 px-5 py-2.5 rounded-xl text-xs sm:text-sm font-semibold shrink-0 text-center transition-all shadow-xs whitespace-nowrap inline-flex items-center justify-center gap-1.5 cursor-pointer ${
              currentProfile.alertType === 'warning'
                ? 'bg-amber-600 hover:bg-amber-700 text-white'
                : 'bg-white hover:bg-emerald-50 text-emerald-800 border border-emerald-200/80'
            }`}
          >
            <span className="material-symbols-outlined text-[18px]">chat</span>
            <span>Tư vấn cùng Bác sĩ</span>
          </Link>
        </section>

        {/* 4. BỐN THẺ CHỈ SỐ SINH HIỆU CHÍNH (AIRY METRIC CARDS) */}
        <section
          aria-label="Chỉ số sinh hiệu đo gần nhất"
          className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5 sm:gap-6"
        >
          {/* Card 1: Huyết áp */}
          <div className="bg-white p-6 rounded-2xl border border-slate-200/70 shadow-xs hover:border-slate-300 hover:shadow-md transition-all flex flex-col justify-between gap-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-xl bg-rose-50 text-rose-600 border border-rose-100 flex items-center justify-center">
                  <span className="material-symbols-outlined text-[20px]">vital_signs</span>
                </div>
                <span className="text-xs font-semibold text-slate-600">Huyết áp gần nhất</span>
              </div>
              <span className="text-xs font-medium tabular-nums text-slate-400">mmHg</span>
            </div>

            <div className="space-y-2">
              <div className="flex items-baseline gap-2">
                <span className="text-2xl sm:text-3xl font-bold tabular-nums text-slate-900">
                  {latestRecord.bpSystolic}/{latestRecord.bpDiastolic}
                </span>
                <span className="text-xs text-slate-400 font-medium">SYS/DIA</span>
              </div>
              <div>
                <span className="text-xs font-medium text-emerald-800 bg-emerald-50 border border-emerald-200/70 px-2.5 py-1 rounded-lg inline-block">
                  {currentProfile.bpTarget}
                </span>
              </div>
            </div>
          </div>

          {/* Card 2: Đường huyết */}
          <div className="bg-white p-6 rounded-2xl border border-slate-200/70 shadow-xs hover:border-slate-300 hover:shadow-md transition-all flex flex-col justify-between gap-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-xl bg-primary/10 text-primary border border-primary/20 flex items-center justify-center">
                  <span className="material-symbols-outlined text-[20px]">water_drop</span>
                </div>
                <span className="text-xs font-semibold text-slate-600">Đường huyết</span>
              </div>
              <span className="text-xs font-medium tabular-nums text-slate-400">mmol/L</span>
            </div>

            <div className="space-y-2">
              <div className="flex items-baseline gap-2">
                <span className="text-2xl sm:text-3xl font-bold tabular-nums text-slate-900">
                  {latestRecord.glucose}
                </span>
                <span className="text-xs text-slate-400 font-medium">mmol/L</span>
              </div>
              <div>
                <span className="text-xs font-medium text-emerald-800 bg-emerald-50 border border-emerald-200/70 px-2.5 py-1 rounded-lg inline-block">
                  {currentProfile.glucoseTarget}
                </span>
              </div>
            </div>
          </div>

          {/* Card 3: Nhịp tim */}
          <div className="bg-white p-6 rounded-2xl border border-slate-200/70 shadow-xs hover:border-slate-300 hover:shadow-md transition-all flex flex-col justify-between gap-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-xl bg-pink-50 text-pink-600 border border-pink-100 flex items-center justify-center">
                  <span className="material-symbols-outlined text-[20px]">favorite</span>
                </div>
                <span className="text-xs font-semibold text-slate-600">Nhịp tim lúc nghỉ</span>
              </div>
              <span className="text-xs font-medium tabular-nums text-slate-400">nhịp/phút</span>
            </div>

            <div className="space-y-2">
              <div className="flex items-baseline gap-2">
                <span className="text-2xl sm:text-3xl font-bold tabular-nums text-slate-900">
                  {latestRecord.heartRate}
                </span>
                <span className="text-xs text-slate-400 font-medium">BPM</span>
              </div>
              <div>
                <span className="text-xs font-medium text-emerald-800 bg-emerald-50 border border-emerald-200/70 px-2.5 py-1 rounded-lg inline-block">
                  Bình thường: 60 - 90 nhịp/phút
                </span>
              </div>
            </div>
          </div>

          {/* Card 4: Nồng độ oxy SpO2 */}
          <div className="bg-white p-6 rounded-2xl border border-slate-200/70 shadow-xs hover:border-slate-300 hover:shadow-md transition-all flex flex-col justify-between gap-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-xl bg-sky-50 text-sky-600 border border-sky-100 flex items-center justify-center">
                  <span className="material-symbols-outlined text-[20px]">air</span>
                </div>
                <span className="text-xs font-semibold text-slate-600">Oxy máu (SpO2)</span>
              </div>
              <span className="text-xs font-medium tabular-nums text-slate-400">%</span>
            </div>

            <div className="space-y-2">
              <div className="flex items-baseline gap-2">
                <span className="text-2xl sm:text-3xl font-bold tabular-nums text-slate-900">
                  {latestRecord.spo2}%
                </span>
                <span className="text-xs text-slate-400 font-medium">SpO2</span>
              </div>
              <div>
                <span className="text-xs font-medium text-emerald-800 bg-emerald-50 border border-emerald-200/70 px-2.5 py-1 rounded-lg inline-block">
                  Rất tốt: &gt;= 96%
                </span>
              </div>
            </div>
          </div>
        </section>

        <ChronicCareTrendChart
          profileName={currentProfile.name}
          timeRange={timeRange}
          sysCoords={sysCoords}
          diaCoords={diaCoords}
          onTimeRangeChange={setTimeRange}
        />

        <ChronicCareLogs
          profileName={currentProfile.name}
          records={currentProfile.records}
          onOpenAddModal={() => setShowAddModal(true)}
        />
      </div>

      <ChronicCareAddModal
        open={showAddModal}
        profileName={currentProfile.name}
        profileAge={currentProfile.age}
        bpSys={newBpSys}
        bpDia={newBpDia}
        glucose={newGlucose}
        heartRate={newHeartRate}
        spo2={newSpo2}
        notes={newNotes}
        onOpenChange={setShowAddModal}
        onBpSysChange={setNewBpSys}
        onBpDiaChange={setNewBpDia}
        onGlucoseChange={setNewGlucose}
        onHeartRateChange={setNewHeartRate}
        onSpo2Change={setNewSpo2}
        onNotesChange={setNewNotes}
        onSubmit={handleAddRecord}
      />
    </div>
  );
}
