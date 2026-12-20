'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { toast } from 'sonner';
import { Eye, Plus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { Textarea } from '@/components/ui/textarea';
import type { EncounterItem } from '@/lib/api/encounters.api';
import type { BookVisitDetail } from '@/lib/api/medical-books.api';
import { medicalBooksApi } from '@/lib/api/medical-books.api';
import {
  prescriptionErrorMessage,
  prescriptionsApi,
} from '@/lib/api/prescriptions.api';
import {
  telehealthApi,
  type ConsultNoteDto,
  type TelehealthMemberDto,
} from '@/lib/api/telehealth.api';
import { patientAgeMonths } from '@/lib/prescription-rules';
import {
  PrescriptionLineEditor,
  validateDrugLineField,
  type DraftDrugLine,
  type DrugLineFieldKey,
} from './prescription-line-editor';
import {
  PrescriptionContextFields,
  emptyPrescriptionContext,
} from './prescription-context-fields';
import { BachMaiPrescriptionSheet } from './bach-mai-prescription-sheet';
import { emptyDrugLine } from './member-exam-wizard.utils';
import { buildClinicalContext } from '../lib/prescription-context';
import {
  readVideoPrescriptionUiDraft,
  writeVideoPrescriptionUiDraft,
} from '../lib/video-prescription-draft';

export type VideoPrescriptionDraft = Parameters<typeof prescriptionsApi.share>[1];
export type VideoPrescriptionDraftStatus = 'empty' | 'incomplete' | 'valid';

function draftLinesFromPayload(
  draft: VideoPrescriptionDraft,
): DraftDrugLine[] {
  const lines = (draft.details ?? []).map((line) => {
    const catalogId = (line as { drugCatalogItemId?: string }).drugCatalogItemId;
    return {
      medicationName: line.medicationName ?? '',
      medicationType: line.medicationType ?? 'SINGLE_INGREDIENT',
      activeIngredient: line.activeIngredient ?? '',
      strength: line.strength ?? '',
      administrationRoute: line.administrationRoute ?? '',
      dosage: line.dosage ?? '',
      frequency: line.frequency ?? '',
      usageNote: '',
      durationDays: String(line.durationDays ?? ''),
      quantity: String(line.quantity ?? ''),
      unit: line.unit ?? '',
      changeType: line.changeType ?? 'NEW',
      ...(catalogId ? { drugCatalogItemId: catalogId } : {}),
      ...(line.medicationCode ? { medicationCode: line.medicationCode } : {}),
    };
  }) as DraftDrugLine[];
  return lines.length > 0 ? lines : [emptyDrugLine()];
}

function defaultContextFromEncounter(
  encounter: EncounterItem,
  draft?: VideoPrescriptionDraft | null,
): typeof emptyPrescriptionContext {
  const source = (draft?.clinicalContext ?? {}) as Record<string, unknown>;
  const repPhone =
    encounter.contract?.familyUnit?.representativeUser?.phone ??
    encounter.contract?.onSiteContactPhone ??
    '';
  const familyAddress =
    encounter.contract?.familyUnit?.homeAddress ??
    encounter.contract?.homeVisitAddress ??
    '';
  const base = Object.fromEntries(
    Object.entries(emptyPrescriptionContext).map(([key, fallback]) => [
      key,
      source[key] != null ? String(source[key]) : fallback,
    ]),
  ) as typeof emptyPrescriptionContext;

  return {
    ...base,
    phone: base.phone || repPhone,
    address: base.address || familyAddress,
  };
}

/**
 * Khối kê đơn dùng chung cho ca Tư vấn Video — hiển thị trong phòng gọi
 * và ở trang hoàn tất hồ sơ.
 */
export function VideoPrescriptionSection({
  encounter,
  defaultPatientId,
  initialMembers,
  selectedPatientId,
  onPatientChange,
  hideMemberSelector = false,
  mode = 'immediate',
  initialDraft = null,
  onDraftChange,
  onDraftStatusChange,
}: {
  encounter: EncounterItem;
  defaultPatientId?: string;
  initialMembers?: TelehealthMemberDto[];
  selectedPatientId?: string;
  onPatientChange?: (patientId: string) => void;
  hideMemberSelector?: boolean;
  mode?: 'immediate' | 'draft';
  initialDraft?: VideoPrescriptionDraft | null;
  onDraftChange?: (draft: VideoPrescriptionDraft | null) => void;
  onDraftStatusChange?: (status: VideoPrescriptionDraftStatus) => void;
}) {
  const encounterId = encounter.id;
  const [members, setMembers] = useState<TelehealthMemberDto[]>(initialMembers ?? []);
  const [notes, setNotes] = useState<ConsultNoteDto[]>([]);
  const [internalRxPatientId, setInternalRxPatientId] = useState(
    selectedPatientId ?? initialDraft?.patientId ?? defaultPatientId ?? '',
  );
  const rxPatientId = selectedPatientId ?? internalRxPatientId;

  const [includeRx, setIncludeRx] = useState(Boolean(initialDraft));
  const [drugs, setDrugs] = useState<DraftDrugLine[]>(() =>
    draftLinesFromPayload(initialDraft ?? ({} as VideoPrescriptionDraft)),
  );
  const [rxContext, setRxContext] = useState(() =>
    defaultContextFromEncounter(encounter, initialDraft),
  );
  const [prescriptionInstructions, setPrescriptionInstructions] = useState(
    initialDraft?.instructions ?? '',
  );
  const [rxSaving, setRxSaving] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [contextErrors, setContextErrors] = useState<
    Partial<Record<'weightKg' | 'phone' | 'address', string>>
  >({});
  const [rxFieldErrors, setRxFieldErrors] = useState<
    Record<number, Partial<Record<'medicationName' | 'administrationRoute', string>>>
  >({});
  const [existingPrescription, setExistingPrescription] = useState<{
    code: string;
  } | null>(null);
  const loadedPatientRef = useRef<string>('');

  useEffect(() => {
    if (initialMembers && initialMembers.length > 0) {
      setMembers(initialMembers);
    }
  }, [initialMembers]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const hasInitial = Boolean(initialMembers && initialMembers.length > 0);
        const [memberList, noteList] = await Promise.all([
          hasInitial
            ? Promise.resolve(initialMembers as TelehealthMemberDto[])
            : telehealthApi.listMembers(encounterId),
          telehealthApi.listConsultNotes(encounterId),
        ]);
        if (cancelled) return;
        setMembers(memberList);
        setNotes(noteList);
        setInternalRxPatientId((prev) => {
          if (prev) return prev;
          return (
            memberList.find((m) => m.isParticipant)?.id ??
            memberList[0]?.id ??
            ''
          );
        });
      } catch {
        if (!cancelled) setMembers([]);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [encounterId]);

  // Nạp lại nháp UI theo đúng thành viên khi đổi thành viên hoặc mount lại tab.
  useEffect(() => {
    if (!rxPatientId || loadedPatientRef.current === rxPatientId) return;
    const prevLoaded = loadedPatientRef.current;
    loadedPatientRef.current = rxPatientId;
    const savedUi = readVideoPrescriptionUiDraft(encounterId, rxPatientId);
    if (savedUi) {
      setIncludeRx(savedUi.includeRx);
      setDrugs(savedUi.drugs.length > 0 ? savedUi.drugs : [emptyDrugLine()]);
      setRxContext({
        ...defaultContextFromEncounter(encounter),
        ...savedUi.rxContext,
        phone:
          savedUi.rxContext.phone ||
          defaultContextFromEncounter(encounter).phone,
        address:
          savedUi.rxContext.address ||
          defaultContextFromEncounter(encounter).address,
      });
      setPrescriptionInstructions(savedUi.instructions);
      return;
    }
    if (initialDraft && initialDraft.patientId === rxPatientId) {
      setIncludeRx(true);
      setDrugs(draftLinesFromPayload(initialDraft));
      setRxContext(defaultContextFromEncounter(encounter, initialDraft));
      setPrescriptionInstructions(initialDraft.instructions ?? '');
      return;
    }
    // Chỉ reset khi chuyển từ thành viên này sang thành viên khác, không ghi đè tick ban đầu.
    if (prevLoaded) {
      setIncludeRx(false);
      setDrugs([emptyDrugLine()]);
      setPrescriptionInstructions('');
    }
    setRxContext(defaultContextFromEncounter(encounter));
  }, [encounter, encounterId, initialDraft, rxPatientId]);

  // Lưu nháp UI vào sessionStorage theo từng thành viên.
  useEffect(() => {
    if (mode !== 'draft' || !rxPatientId || loadedPatientRef.current !== rxPatientId) {
      return;
    }
    if (!includeRx) {
      writeVideoPrescriptionUiDraft(encounterId, rxPatientId, null);
      return;
    }
    writeVideoPrescriptionUiDraft(encounterId, rxPatientId, {
      includeRx,
      drugs,
      rxContext,
      instructions: prescriptionInstructions,
    });
  }, [
    drugs,
    encounterId,
    includeRx,
    mode,
    prescriptionInstructions,
    rxContext,
    rxPatientId,
  ]);

  // Kiểm tra ca đã có đơn cho thành viên này chưa (tránh kê trùng).
  useEffect(() => {
    if (!rxPatientId) {
      setExistingPrescription(null);
      return;
    }
    let cancelled = false;
    (async () => {
      try {
        const detail = await medicalBooksApi.visit(
          encounterId,
          new AbortController().signal,
          rxPatientId,
        );
        if (cancelled) return;
        const code = detail?.prescription?.prescriptionCode;
        setExistingPrescription(code ? { code } : null);
        if (code) setIncludeRx(true);
      } catch {
        if (!cancelled) setExistingPrescription(null);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [encounterId, rxPatientId]);

  const rxMember = members.find((m) => m.id === rxPatientId);
  const rxNote = notes.find((n) => n.patientId === rxPatientId);
  const namedDrugs = useMemo(
    () => drugs.filter((d) => d.medicationName.trim().length > 0),
    [drugs],
  );

  const todayVn = useMemo(
    () => new Date(Date.now() + 7 * 60 * 60 * 1000).toISOString().slice(0, 10),
    [],
  );
  const ageMonths = rxMember
    ? patientAgeMonths(rxMember.dateOfBirth ?? null, todayVn)
    : null;
  const isMissingProfile = Boolean(
    rxMember && (!rxMember.dateOfBirth || !rxMember.gender || ageMonths === null),
  );
  const isYoungChild = ageMonths !== null && ageMonths < 72;

  const visitForRx = useMemo(() => {
    const rep = encounter.contract?.familyUnit?.representativeUser;
    return {
      id: encounterId,
      encounterType: 'TELEHEALTH',
      scheduledDate: encounter.scheduledDate ?? '',
      scheduledTime: encounter.scheduledTime ?? '',
      doctorName: encounter.doctor?.doctorName ?? '',
      facility: encounter.doctor?.facility,
      isFinalized: true,
      finalizedAt: null,
      patient: {
        id: rxPatientId,
        fullName: rxMember?.fullName ?? '',
        dateOfBirth: rxMember?.dateOfBirth ?? null,
        relationshipToHead: '',
        familyId: encounter.contract?.familyUnit?.id ?? '',
        gender: rxMember?.gender ?? undefined,
      },
      exam: null,
      recipient: rep?.id ? { id: rep.id, name: rep.fullName ?? '' } : null,
      prescription: null,
    } as unknown as BookVisitDetail;
  }, [encounterId, encounter, rxPatientId, rxMember]);

  const buildDraftPayload = useCallback((): VideoPrescriptionDraft | null => {
    if (existingPrescription) return null;
    if (!includeRx || !rxPatientId || namedDrugs.length === 0) return null;
    const recipientId =
      encounter.contract?.familyUnit?.representativeUser?.id ?? '';
    return {
      patientId: rxPatientId,
      recipientUserId: recipientId,
      recipientAuthorized: true,
      instructions:
        prescriptionInstructions.trim() ||
        'Dùng thuốc theo đúng chỉ dẫn của bác sĩ.',
      clinicalContext: buildClinicalContext(rxContext, false),
      details: namedDrugs.map((drug) => ({
        ...(drug.drugCatalogItemId
          ? { drugCatalogItemId: drug.drugCatalogItemId }
          : {}),
        ...(drug.medicationCode
          ? { medicationCode: drug.medicationCode }
          : {}),
        medicationName: drug.medicationName.trim(),
        medicationType: drug.medicationType,
        ...(drug.activeIngredient.trim()
          ? { activeIngredient: drug.activeIngredient.trim() }
          : {}),
        strength: drug.strength.trim(),
        administrationRoute: drug.administrationRoute.trim(),
        dosage: drug.dosage.trim(),
        frequency: drug.usageNote?.trim()
          ? `${drug.frequency.trim()} — ${drug.usageNote.trim()}`.slice(0, 100)
          : drug.frequency.trim(),
        durationDays: Number(drug.durationDays),
        quantity: Number(drug.quantity),
        unit: drug.unit.trim(),
        changeType: drug.changeType,
      })),
    };
  }, [
    encounter.contract?.familyUnit?.representativeUser?.id,
    existingPrescription,
    includeRx,
    namedDrugs,
    prescriptionInstructions,
    rxContext,
    rxPatientId,
  ]);

  const validateContextField = useCallback(
    (field: 'weightKg' | 'phone' | 'address', val: string): string | undefined => {
      const trimmed = val.trim();
      if (field === 'phone') {
        if (!trimmed) return 'Vui lòng nhập số điện thoại liên hệ.';
        const cleaned = trimmed.replace(/[\s.-]/g, '');
        if (!/^(?:0[235789]\d{8,9}|\+84[235789]\d{8,9})$/.test(cleaned)) {
          return 'Số điện thoại không hợp lệ.';
        }
        return undefined;
      }
      if (field === 'address') {
        if (!trimmed) return 'Vui lòng nhập nơi cư trú.';
        if (!/\p{L}/u.test(trimmed) || trimmed.length < 5) {
          return 'Nơi cư trú phải có ít nhất 5 ký tự và chứa chữ cái.';
        }
        return undefined;
      }
      if (field === 'weightKg') {
        if (!trimmed) {
          return isYoungChild ? 'Trẻ dưới 72 tháng tuổi cần nhập cân nặng (kg).' : undefined;
        }
        const n = Number(trimmed);
        if (!/^\d+(\.\d{1,2})?$/.test(trimmed) || !Number.isFinite(n) || n < 0.5 || n > 300) {
          return 'Cân nặng phải từ 0.5 đến 300 kg.';
        }
      }
      return undefined;
    },
    [isYoungChild],
  );

  const handleContextBlur = useCallback(
    (field: 'weightKg' | 'phone' | 'address') => {
      const err = validateContextField(field, rxContext[field]);
      setContextErrors((prev) => ({ ...prev, [field]: err }));
    },
    [rxContext, validateContextField],
  );

  const handleDrugBlur = useCallback(
    (idx: number, field: DrugLineFieldKey) => {
      const drug = drugs[idx];
      if (!drug) return;
      const err = validateDrugLineField(drug, field, { maxDays: 30 });
      setRxFieldErrors((prev) => ({
        ...prev,
        [idx]: { ...prev[idx], [field]: err },
      }));
    },
    [drugs],
  );

  const validateDraft = useCallback((): string | null => {
    const recipientId =
      encounter.contract?.familyUnit?.representativeUser?.id ?? '';
    if (!rxPatientId) return 'Vui lòng chọn thành viên nhận đơn.';
    if (!recipientId)
      return 'Hộ gia đình chưa có người đại diện nhận đơn — không thể gửi đơn thuốc.';
    if (isMissingProfile) {
      return `Hồ sơ của ${rxMember?.fullName ?? 'thành viên'} thiếu ngày sinh hoặc giới tính — vui lòng cập nhật trước khi kê đơn.`;
    }
    const addressErr = validateContextField('address', rxContext.address);
    if (addressErr) return addressErr;
    const phoneErr = validateContextField('phone', rxContext.phone);
    if (phoneErr) return phoneErr;
    const weightErr = validateContextField('weightKg', rxContext.weightKg);
    if (weightErr) return weightErr;
    if (namedDrugs.length === 0) return 'Vui lòng kê ít nhất 1 thuốc.';
    for (const [idx, drug] of namedDrugs.entries()) {
      const label = `Thuốc ${idx + 1}`;
      if (!/\p{L}/u.test(drug.medicationName.trim())) {
        return `${label}: tên thuốc phải chứa chữ cái hợp lệ.`;
      }
      if (
        (drug.medicationType === 'SINGLE_INGREDIENT' &&
          !drug.activeIngredient.trim()) ||
        !drug.strength.trim() ||
        !drug.administrationRoute.trim() ||
        drug.administrationRoute.trim() === 'Khác' ||
        !drug.dosage.trim() ||
        !drug.frequency.trim() ||
        !drug.unit.trim()
      ) {
        return `${label}: vui lòng nhập đủ hoạt chất, hàm lượng, đường dùng, liều, tần suất, đơn vị.`;
      }
      const quantity = Number(drug.quantity);
      const duration = Number(drug.durationDays);
      if (!Number.isInteger(quantity) || quantity < 1) {
        return `${label}: tổng số lượng phải là số nguyên ≥ 1.`;
      }
      if (!Number.isInteger(duration) || duration < 1 || duration > 90) {
        return `${label}: số ngày dùng phải từ 1 đến 90.`;
      }
      if (duration > 30) {
        return `${label}: ca Tư vấn Video chưa có chẩn đoán ICD-10 nên chỉ hỗ trợ đơn tối đa 30 ngày.`;
      }
    }
    return null;
  }, [
    encounter.contract?.familyUnit?.representativeUser?.id,
    isMissingProfile,
    namedDrugs,
    rxContext,
    rxMember?.fullName,
    rxPatientId,
    validateContextField,
  ]);

  // Chỉ đồng bộ payload lên khung cha khi đã hợp lệ, tránh làm kẹt nút tắt Video.
  useEffect(() => {
    if (mode !== 'draft') return;
    if (existingPrescription || !includeRx || namedDrugs.length === 0) {
      onDraftStatusChange?.('empty');
      onDraftChange?.(null);
      return;
    }
    const err = validateDraft();
    if (err) {
      onDraftStatusChange?.('incomplete');
      onDraftChange?.(null);
      return;
    }
    onDraftStatusChange?.('valid');
    onDraftChange?.(buildDraftPayload());
  }, [
    buildDraftPayload,
    existingPrescription,
    includeRx,
    mode,
    namedDrugs.length,
    onDraftChange,
    onDraftStatusChange,
    validateDraft,
  ]);

  const handlePrescribe = useCallback(async () => {
    const validationError = validateDraft();
    if (validationError) {
      toast.error(validationError);
      return;
    }
    const payload = buildDraftPayload();
    if (!payload) return;

    if (mode === 'draft') {
      onDraftChange?.(payload);
      onDraftStatusChange?.('valid');
      toast.success(
        'Đã lưu nháp đơn thuốc hợp lệ — sẽ gửi cho gia đình khi kết thúc ca khám.',
      );
      return;
    }

    setRxSaving(true);
    try {
      const saved = await prescriptionsApi.share(encounterId, payload);
      toast.success('Đã gửi đơn thuốc cho gia đình.');
      if (saved.prescriptionCode) {
        setExistingPrescription({ code: saved.prescriptionCode });
      }
      writeVideoPrescriptionUiDraft(encounterId, rxPatientId, null);
      setDrugs([emptyDrugLine()]);
      setPrescriptionInstructions('');
    } catch (err) {
      toast.error(
        prescriptionErrorMessage(err, 'Không thể gửi đơn thuốc. Vui lòng thử lại.'),
      );
    } finally {
      setRxSaving(false);
    }
  }, [
    buildDraftPayload,
    encounterId,
    mode,
    onDraftChange,
    onDraftStatusChange,
    rxPatientId,
    validateDraft,
  ]);

  return (
    <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-3.5">
      <label className="flex items-center gap-2 text-xs font-semibold text-slate-800 cursor-pointer">
        <input
          type="checkbox"
          checked={includeRx}
          onChange={(e) => setIncludeRx(e.target.checked)}
          className="h-4 w-4 rounded border-slate-300 text-primary shrink-0"
        />
        <span>Kê đơn thuốc</span>
      </label>

      {includeRx && (
        <div className="space-y-3 border-t border-slate-100 pt-3">
          {!hideMemberSelector && (
            <label className="space-y-1 text-xs block">
              <span className="font-semibold text-slate-700">Thành viên nhận đơn</span>
              <select
                value={rxPatientId}
                disabled={rxSaving || members.length === 0}
                onChange={(e) => {
                  setInternalRxPatientId(e.target.value);
                  onPatientChange?.(e.target.value);
                }}
                className="h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-xs"
              >
                {members.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.fullName}
                  </option>
                ))}
              </select>
            </label>
          )}

          {isMissingProfile && (
            <div
              role="alert"
              className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900"
            >
              Hồ sơ của <strong>{rxMember?.fullName}</strong> chưa có ngày sinh hoặc giới tính nên
              chưa thể phát hành đơn thuốc hợp lệ.
            </div>
          )}

          {existingPrescription ? (
            <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-900">
              Ca này đã có đơn thuốc <strong>#{existingPrescription.code}</strong>. Gia đình đã nhận
              được đơn — không cần gửi lại.
            </div>
          ) : (
            <>
              <div className="space-y-3">
                {drugs.map((drug, idx) => (
                  <PrescriptionLineEditor
                    key={idx}
                    index={idx}
                    drug={drug}
                    canRemove={drugs.length > 1}
                    conflicts={[]}
                    showRequiredMarks
                    fieldErrors={rxFieldErrors[idx]}
                    onFieldBlur={(field) => handleDrugBlur(idx, field)}
                    onChange={(updater) => {
                      setDrugs((prev) => {
                        const next = prev.map((d, i) => (i === idx ? updater(d) : d));
                        const updatedDrug = next[idx];
                        if (updatedDrug) {
                          setRxFieldErrors((errPrev) => {
                            const rowErrs = errPrev[idx];
                            if (!rowErrs) return errPrev;
                            const nextRowErrs: Partial<
                              Record<'medicationName' | 'administrationRoute', string>
                            > = {};
                            for (const key of Object.keys(rowErrs) as Array<
                              'medicationName' | 'administrationRoute'
                            >) {
                              if (rowErrs[key]) {
                                nextRowErrs[key] = validateDrugLineField(
                                  updatedDrug,
                                  key as DrugLineFieldKey,
                                  { maxDays: 30 },
                                );
                              }
                            }
                            return { ...errPrev, [idx]: nextRowErrs };
                          });
                        }
                        return next;
                      });
                    }}
                    onRemove={() =>
                      setDrugs((prev) => prev.filter((_, i) => i !== idx))
                    }
                  />
                ))}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setDrugs((prev) => [...prev, emptyDrugLine()])}
                >
                  <Plus className="mr-1 h-3.5 w-3.5" />
                  Thêm thuốc
                </Button>

                {namedDrugs.length > 0 && (
                  <Dialog open={previewOpen} onOpenChange={setPreviewOpen}>
                    <DialogTrigger asChild>
                      <Button type="button" variant="ghost" size="sm">
                        <Eye className="mr-1.5 h-3.5 w-3.5" />
                        Xem trước đơn thuốc
                      </Button>
                    </DialogTrigger>
                    <DialogContent className="z-[70] max-h-[85dvh] overflow-y-auto sm:max-w-3xl">
                      <DialogHeader>
                        <DialogTitle className="text-base">
                          Xem trước Đơn thuốc
                        </DialogTitle>
                      </DialogHeader>
                      <BachMaiPrescriptionSheet
                        facilityName={visitForRx.facility?.facilityName}
                        facilityAddress={visitForRx.facility?.address}
                        departmentLabel="Khám từ xa"
                        prescriptionCode={visitForRx.prescription?.prescriptionCode}
                        patientCode={rxPatientId.slice(0, 10).toUpperCase()}
                        orderCode={encounterId.slice(0, 12).toUpperCase()}
                        patientName={visitForRx.patient.fullName}
                        dateOfBirth={visitForRx.patient.dateOfBirth}
                        gender={visitForRx.patient.gender}
                        phone={rxContext.phone}
                        address={rxContext.address}
                        diagnosis={rxNote?.conditionSummary || '—'}
                        weightKg={rxContext.weightKg}
                        prescribedDate={encounter.scheduledDate}
                        doctorName={visitForRx.doctorName}
                        instructions={prescriptionInstructions}
                        drugs={namedDrugs}
                      />
                    </DialogContent>
                  </Dialog>
                )}
              </div>

              {namedDrugs.length > 0 && (
                <div className="border-t border-slate-100 pt-3">
                  <PrescriptionContextFields
                    visit={visitForRx}
                    idPrefix="video-rx"
                    value={rxContext}
                    fieldErrors={contextErrors}
                    onFieldBlur={handleContextBlur}
                    onChange={(next) => {
                      setContextErrors((prev) => ({
                        ...prev,
                        phone: next.phone !== rxContext.phone ? undefined : prev.phone,
                        address: next.address !== rxContext.address ? undefined : prev.address,
                        weightKg: next.weightKg !== rxContext.weightKg ? undefined : prev.weightKg,
                      }));
                      setRxContext(next);
                    }}
                    hideFollowUpDaysInput
                    compactForSheet
                  />
                </div>
              )}

              <div className="space-y-1.5">
                <label
                  htmlFor="video-rx-instructions"
                  className="text-xs font-semibold text-slate-700"
                >
                  Lời dặn dùng thuốc
                </label>
                <Textarea
                  id="video-rx-instructions"
                  value={prescriptionInstructions}
                  onChange={(e) => setPrescriptionInstructions(e.target.value)}
                  placeholder="Uống sau ăn, theo dõi tác dụng phụ..."
                  rows={2}
                  className="text-xs"
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <p className="text-[11px] text-slate-500">
                  {mode === 'draft'
                    ? 'Đơn thuốc hợp lệ sẽ được gửi cho gia đình khi kết thúc ca khám.'
                    : 'Gia đình nhận thông báo và xem đơn trong Sổ khám (hiệu lực 05 ngày).'}
                </p>
                <Button
                  type="button"
                  size="sm"
                  disabled={rxSaving || members.length === 0}
                  onClick={() => void handlePrescribe()}
                >
                  {rxSaving
                    ? 'Đang gửi...'
                    : mode === 'draft'
                      ? 'Kiểm tra & lưu nháp'
                      : 'Kê & gửi đơn thuốc'}
                </Button>
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}
