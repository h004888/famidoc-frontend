'use client';

import React, { useState, useEffect, useCallback, useRef } from 'react';
import Link from 'next/link';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  contractsApi,
  patientsApi,
  extractErrorMessage,
  type FamilyGateStatusDto,
  type PatientAllergyDto,
} from '@/lib/api';
import {
  FAMILY_GATE_REFRESH_EVENT,
  getGateActiveContracts,
  getGatePendingContracts,
  useFamilySubscriptionGate,
} from '@/components/layout/family-subscription-gate';
import { AddMemberModal } from './add-member-modal';
import { DeleteMemberModal } from './delete-member-modal';
import { EditMemberModal } from './edit-member-modal';
import {
  createEmptyDraftAllergy,
  getInitials,
  mapGenderLabelToCode,
  mapPatientDtoToMemberProfile,
  mapRelationLabelToCode,
  validateBirthDateInput,
  validateFullNameInput,
  type DraftAllergyItem,
  type MemberProfile,
} from './family-members.utils';
import { MemberDirectoryList } from './member-directory-list';
import { ProfileReminderBanner } from './profile-reminder-banner';

export type { MemberProfile };
export { getInitials, mapPatientDtoToMemberProfile, mapRelationLabelToCode };

export function FamilyMembersView() {
  const {
    hasProvider: hasGateProvider,
    isLoadingGate,
    selectedContractId,
    selectedContract,
  } = useFamilySubscriptionGate();
  const [membersList, setMembersList] = useState<MemberProfile[]>([]);
  const [gateStatus, setGateStatus] = useState<FamilyGateStatusDto | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [showAddMemberModal, setShowAddMemberModal] = useState(false);
  const [isSubmittingAdd, setIsSubmittingAdd] = useState(false);
  const [addError, setAddError] = useState<string | null>(null);

  const [editingMember, setEditingMember] = useState<MemberProfile | null>(null);
  const [editChronicInput, setEditChronicInput] = useState('');
  const [editAllergyRows, setEditAllergyRows] = useState<DraftAllergyItem[]>([]);
  const [isSubmittingEdit, setIsSubmittingEdit] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);

  const [deletingMember, setDeletingMember] = useState<MemberProfile | null>(null);
  const [isSubmittingDelete, setIsSubmittingDelete] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [attachingMemberId, setAttachingMemberId] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState('');
  const loadRequestIdRef = useRef(0);
  const addErrorRef = useRef<HTMLDivElement | null>(null);
  const editErrorRef = useRef<HTMLDivElement | null>(null);

  const [newName, setNewName] = useState('');
  const [newBirthDate, setNewBirthDate] = useState('');
  const [newRelation, setNewRelation] = useState('Con gái');
  const [newGender, setNewGender] = useState<'Nam' | 'Nữ' | 'Khác'>('Nữ');
  const [newBloodType, setNewBloodType] = useState('O+');
  const [newHeightCm, setNewHeightCm] = useState('');
  const [newWeightKg, setNewWeightKg] = useState('');
  const [newAllergyRows, setNewAllergyRows] = useState<DraftAllergyItem[]>([]);
  const [newChronic, setNewChronic] = useState('');

  const showToast = (msg: string) => {
    toast.success(msg);
  };

  const loadFamilyMembersData = useCallback(async (isMountedCheck?: () => boolean) => {
    if (hasGateProvider && isLoadingGate) return;
    const requestId = ++loadRequestIdRef.current;
    setIsLoading(true);
    setLoadError(null);

    const [membersResult, gateResult] = await Promise.allSettled([
      patientsApi.getFamilyMembers(
        selectedContractId ? { contractId: selectedContractId } : undefined,
      ),
      contractsApi.getFamilyGateStatus(),
    ]);

    if (isMountedCheck && !isMountedCheck()) return;
    if (requestId !== loadRequestIdRef.current) return;

    const gateData = gateResult.status === 'fulfilled' ? gateResult.value : null;
    if (gateData) {
      setGateStatus(gateData);
    }

    const emergencyFallback = gateData?.familyUnit
      ? {
          name: gateData.familyUnit.representativeName,
          phone: gateData.familyUnit.emergencyPhone,
        }
      : undefined;

    if (membersResult.status === 'fulfilled') {
      const rows = Array.isArray(membersResult.value) ? membersResult.value : [];
      setMembersList(
        rows.map((row) => mapPatientDtoToMemberProfile(row, emergencyFallback)),
      );
    } else {
      setMembersList([]);
      setLoadError(
        extractErrorMessage(
          membersResult.reason,
          'Không thể tải danh sách thành viên từ máy chủ.',
        ),
      );
    }

    setIsLoading(false);
  }, [hasGateProvider, isLoadingGate, selectedContractId]);

  useEffect(() => {
    if (addError && addErrorRef.current && typeof addErrorRef.current.scrollIntoView === 'function') {
      addErrorRef.current.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
  }, [addError]);

  useEffect(() => {
    if (editError && editErrorRef.current && typeof editErrorRef.current.scrollIntoView === 'function') {
      editErrorRef.current.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
  }, [editError]);

  useEffect(() => {
    let mounted = true;
    loadFamilyMembersData(() => mounted);
    return () => {
      mounted = false;
    };
  }, [loadFamilyMembersData]);

  const activeContracts = getGateActiveContracts(gateStatus);
  const pendingContracts = getGatePendingContracts(gateStatus);
  const effectiveSelectedContract =
    (selectedContractId
      ? activeContracts.find((c) => c.id === selectedContractId)
      : undefined) ??
    selectedContract ??
    (activeContracts.length === 1 ? activeContracts[0] : null) ??
    gateStatus?.activeContract ??
    null;
  const scopedActiveContracts = selectedContractId
    ? activeContracts.filter((c) => c.id === selectedContractId)
    : activeContracts;
  const openContracts = [
    ...scopedActiveContracts.map((c) => ({ ...c, groupKind: 'ACTIVE' as const })),
    ...pendingContracts.map((c) => ({
      ...c,
      packageName: undefined,
      doctor: null,
      groupKind: 'PENDING' as const,
    })),
  ];
  const activeContract = effectiveSelectedContract;
  const familyUnit = gateStatus?.familyUnit ?? null;
  const assignedDoctor = activeContract?.doctor ?? null;
  // Đã chọn hợp đồng cụ thể: hạn mức thành viên theo hợp đồng đó, không bị ảnh hưởng bởi hợp đồng chờ khác.
  const memberLimit = selectedContractId
    ? (scopedActiveContracts.length === 1
        ? (scopedActiveContracts[0].memberCount ?? null)
        : null)
    : scopedActiveContracts.length === 1 && pendingContracts.length === 0
      ? (activeContract?.memberCount ?? null)
      : null;
  const remainingSlots =
    memberLimit !== null ? Math.max(0, memberLimit - membersList.length) : null;

  const repName = familyUnit?.representativeName || 'Đại diện hộ gia đình';
  const repPhone = familyUnit?.emergencyPhone || 'Chưa cập nhật';
  const packageName =
    activeContract?.careGroupName ||
    activeContract?.packageName ||
    'Gói chăm sóc gia đình đang kích hoạt';

  const handleAttachToContract = async (member: MemberProfile, contractId: string) => {
    setAttachingMemberId(member.id);
    try {
      await patientsApi.attachToContract(member.id, contractId);
      showToast(`Đã gắn "${member.name}" vào gói chăm sóc thành công!`);
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new Event(FAMILY_GATE_REFRESH_EVENT));
      }
      await loadFamilyMembersData();
    } catch (err) {
      toast.error(
        extractErrorMessage(err, 'Không thể gắn thành viên vào gói chăm sóc này.'),
      );
    } finally {
      setAttachingMemberId(null);
    }
  };

  const resetAddForm = () => {
    setNewName('');
    setNewBirthDate('');
    setNewRelation('Con gái');
    setNewGender('Nữ');
    setNewBloodType('O+');
    setNewAllergyRows([]);
    setNewChronic('');
    setAddError(null);
  };

  const openAddModal = () => {
    setAddError(null);
    setShowAddMemberModal(true);
  };

  const updateDraftAllergyList = (
    setter: React.Dispatch<React.SetStateAction<DraftAllergyItem[]>>,
    id: string,
    patch: Partial<Omit<DraftAllergyItem, 'id' | 'persistedId'>>,
  ) => {
    setter((prev) => prev.map((row) => (row.id === id ? { ...row, ...patch } : row)));
  };

  const handleAddMemberSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmittingAdd) return;
    const nameValidationError = validateFullNameInput(newName);
    if (nameValidationError) {
      setAddError(nameValidationError);
      return;
    }

    const dobValidationError = validateBirthDateInput(newBirthDate, true);
    if (dobValidationError) {
      setAddError(dobValidationError);
      return;
    }

    if (!mapGenderLabelToCode(newGender)) {
      setAddError('Vui lòng chọn giới tính của thành viên.');
      return;
    }

    const incompleteAllergyRow = newAllergyRows.find(
      (row) => !row.allergenName.trim() && row.clinicalManifestation.trim(),
    );
    if (incompleteAllergyRow) {
      setAddError('Vui lòng nhập tên chất hoặc thuốc gây dị ứng cho dòng đã ghi triệu chứng.');
      return;
    }

    setAddError(null);
    setIsSubmittingAdd(true);

    try {
      const parsedHeight = newHeightCm.trim() ? Number(newHeightCm.trim()) : undefined;
      const parsedWeight = newWeightKg.trim() ? Number(newWeightKg.trim()) : undefined;
      const created = await patientsApi.createFamilyMember({
        fullName: newName.trim(),
        dateOfBirth: newBirthDate.trim(),
        gender: mapGenderLabelToCode(newGender),
        relationshipToRepresentative: mapRelationLabelToCode(newRelation),
        bloodType: newBloodType !== 'Chưa rõ' ? newBloodType : undefined,
        heightCm: parsedHeight !== undefined && Number.isFinite(parsedHeight) ? parsedHeight : undefined,
        weightKg: parsedWeight !== undefined && Number.isFinite(parsedWeight) ? parsedWeight : undefined,
        chronicDiseases: newChronic.trim() || undefined,
      });

      const validAllergies = newAllergyRows
        .map((row) => ({
          ...row,
          allergenName: row.allergenName.trim(),
          clinicalManifestation: row.clinicalManifestation.trim(),
        }))
        .filter((row) => Boolean(row.allergenName));

      let allergyWarning = false;
      let savedAllergies: PatientAllergyDto[] = [];
      if (validAllergies.length > 0) {
        const allergyResults = await Promise.allSettled(
          validAllergies.map((row) =>
            patientsApi.addMemberAllergy(created.id, {
              allergenType: row.allergenType,
              allergenName: row.allergenName,
              severity: row.severity,
              clinicalManifestation: row.clinicalManifestation || undefined,
            }),
          ),
        );
        allergyWarning = allergyResults.some((r) => r.status === 'rejected');
        savedAllergies = validAllergies
          .map((row, idx) => {
            const res = allergyResults[idx];
            if (res.status !== 'fulfilled') return null;
            return res.value?.allergenName
              ? res.value
              : {
                  id: res.value?.id,
                  allergenType: row.allergenType,
                  allergenName: row.allergenName,
                  severity: row.severity,
                  clinicalManifestation: row.clinicalManifestation || undefined,
                };
          })
          .filter(Boolean) as PatientAllergyDto[];
      }

      const createdProfile = mapPatientDtoToMemberProfile(
        created,
        { name: repName, phone: repPhone },
        savedAllergies,
      );

      setMembersList((prev) => [...prev, createdProfile]);
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new Event(FAMILY_GATE_REFRESH_EVENT));
      }
      setShowAddMemberModal(false);
      resetAddForm();
      showToast(
        allergyWarning
          ? `Đã thêm "${createdProfile.name}" nhưng chưa lưu được toàn bộ ghi chú dị ứng.`
          : `Đã thêm thành công "${createdProfile.name}" vào hồ sơ gia đình!`,
      );
    } catch (err) {
      setAddError(
        extractErrorMessage(
          err,
          'Không thể thêm thành viên. Vui lòng kiểm tra thông tin hoặc hạn mức gói.',
        ),
      );
    } finally {
      setIsSubmittingAdd(false);
    }
  };

  const openEditModal = (member: MemberProfile) => {
    setEditError(null);
    setEditChronicInput(
      member.chronicDiseases
        .filter((cd) => !cd.toLowerCase().includes('không có'))
        .join(', '),
    );
    setEditAllergyRows(
      member.allergies
        .filter((a) => a.allergenName && !a.allergenName.toLowerCase().includes('không có'))
        .map((a, idx) => ({
          id: a.id || `edit-draft-${idx}`,
          persistedId: a.id,
          allergenName: a.allergenName,
          allergenType: a.allergenType || 'DRUG',
          severity: a.severity || 'MILD',
          clinicalManifestation: a.clinicalManifestation ?? '',
        })),
    );
    setEditingMember(member);
  };

  const handleUpdateMemberSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingMember || isSubmittingEdit) return;

    const isVerifiedLocked = editingMember.verificationStatus === 'VERIFIED';

    if (!isVerifiedLocked) {
      const nameValidationError = validateFullNameInput(editingMember.name);
      if (nameValidationError) {
        setEditError(nameValidationError);
        return;
      }

      const dobValidationError = validateBirthDateInput(
        editingMember.rawDateOfBirth,
        true,
      );
      if (dobValidationError) {
        setEditError(dobValidationError);
        return;
      }

      if (!mapGenderLabelToCode(editingMember.gender)) {
        setEditError('Vui lòng chọn giới tính của thành viên.');
        return;
      }
    }

    const incompleteAllergyRow = editAllergyRows.find(
      (row) => !row.allergenName.trim() && row.clinicalManifestation.trim(),
    );
    if (incompleteAllergyRow) {
      setEditError('Vui lòng nhập tên chất hoặc thuốc gây dị ứng cho dòng đã ghi triệu chứng.');
      return;
    }

    setEditError(null);
    setIsSubmittingEdit(true);

    try {
      const chronicValue = editChronicInput
        .split(',')
        .map((cd) => cd.trim())
        .filter((cd) => Boolean(cd) && !cd.toLowerCase().includes('không có'))
        .join(', ');

      const updated = await patientsApi.updateFamilyMember(editingMember.id, {
        ...(!isVerifiedLocked
          ? {
              fullName: editingMember.name.trim(),
              dateOfBirth: editingMember.rawDateOfBirth || undefined,
              gender: mapGenderLabelToCode(editingMember.gender),
              relationshipToRepresentative: mapRelationLabelToCode(
                editingMember.relationship,
              ),
            }
          : {}),
        bloodType: editingMember.bloodType !== 'Chưa rõ' ? editingMember.bloodType : '',
        chronicDiseases: chronicValue,
      });

      const normalizedRows = editAllergyRows
        .map((row) => ({
          ...row,
          allergenName: row.allergenName.trim(),
          clinicalManifestation: row.clinicalManifestation.trim(),
        }))
        .filter((row) => Boolean(row.allergenName));

      const existingById = new Map(
        editingMember.allergies
          .filter((a): a is PatientAllergyDto & { id: string } => Boolean(a.id))
          .map((a) => [a.id, a]),
      );

      const unchangedDtos: PatientAllergyDto[] = [];
      const rowsToCreate: typeof normalizedRows = [];
      const keptUnchangedIds = new Set<string>();

      for (const row of normalizedRows) {
        const existing = row.persistedId ? existingById.get(row.persistedId) : undefined;
        const isUnchanged =
          existing &&
          existing.allergenName.trim() === row.allergenName &&
          existing.allergenType === row.allergenType &&
          existing.severity === row.severity &&
          (existing.clinicalManifestation ?? '').trim() === row.clinicalManifestation;

        if (existing && isUnchanged) {
          keptUnchangedIds.add(existing.id!);
          unchangedDtos.push(existing);
        } else {
          rowsToCreate.push(row);
        }
      }

      const idsToDelete = editingMember.allergyIds.filter((id) => !keptUnchangedIds.has(id));
      let allergySyncWarning = false;

      if (idsToDelete.length > 0) {
        const deleteResults = await Promise.allSettled(
          idsToDelete.map((id) => patientsApi.deleteMemberAllergy(editingMember.id, id)),
        );
        if (deleteResults.some((r) => r.status === 'rejected')) {
          allergySyncWarning = true;
        }
      }

      const createdDtos: PatientAllergyDto[] = [];
      if (rowsToCreate.length > 0) {
        const addResults = await Promise.allSettled(
          rowsToCreate.map((row) =>
            patientsApi.addMemberAllergy(editingMember.id, {
              allergenType: row.allergenType,
              allergenName: row.allergenName,
              severity: row.severity,
              clinicalManifestation: row.clinicalManifestation || undefined,
            }),
          ),
        );
        rowsToCreate.forEach((row, idx) => {
          const res = addResults[idx];
          if (res.status === 'fulfilled') {
            createdDtos.push(
              res.value?.allergenName
                ? res.value
                : {
                    id: res.value?.id,
                    allergenType: row.allergenType,
                    allergenName: row.allergenName,
                    severity: row.severity,
                    clinicalManifestation: row.clinicalManifestation || undefined,
                  },
            );
          } else {
            allergySyncWarning = true;
          }
        });
      }

      const finalAllergies = [...unchangedDtos, ...createdDtos];
      const mappedProfile = mapPatientDtoToMemberProfile(
        updated,
        { name: repName, phone: repPhone },
        finalAllergies,
      );
      // Giữ nguyên trạng thái gắn hợp đồng nếu phản hồi cập nhật chưa kèm lockedContract
      const updatedProfile = {
        ...mappedProfile,
        membershipStatus:
          updated.membershipStatus ?? editingMember.membershipStatus,
        lockedContract:
          updated.lockedContract !== undefined
            ? updated.lockedContract
            : editingMember.lockedContract,
      };

      setMembersList((prev) =>
        prev.map((m) => (m.id === editingMember.id ? updatedProfile : m)),
      );
      setEditingMember(null);
      setEditAllergyRows([]);
      showToast(
        allergySyncWarning
          ? `Đã cập nhật "${updatedProfile.name}" nhưng chưa đồng bộ được toàn bộ ghi chú dị ứng.`
          : `Đã cập nhật thông tin thành viên "${updatedProfile.name}"!`,
      );
    } catch (err) {
      setEditError(extractErrorMessage(err, 'Không thể cập nhật thông tin thành viên.'));
    } finally {
      setIsSubmittingEdit(false);
    }
  };

  const handleDeleteMember = async () => {
    if (!deletingMember || isSubmittingDelete) return;
    if (deletingMember.isHouseholdHead) {
      setDeleteError('Không thể gỡ Chủ hộ khỏi danh sách thành viên.');
      return;
    }

    setDeleteError(null);
    setIsSubmittingDelete(true);

    try {
      await patientsApi.detachFamilyMember(deletingMember.id);
      const removedName = deletingMember.name;
      setMembersList((prev) => prev.filter((m) => m.id !== deletingMember.id));
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new Event(FAMILY_GATE_REFRESH_EVENT));
      }
      setDeletingMember(null);
      showToast(`Đã gỡ "${removedName}" khỏi danh sách thành viên.`);
    } catch (err) {
      setDeleteError(extractErrorMessage(err, 'Không thể gỡ thành viên khỏi danh sách.'));
    } finally {
      setIsSubmittingDelete(false);
    }
  };

  const filteredMembers = membersList.filter((m) => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return true;
    return (
      m.name.toLowerCase().includes(q) ||
      m.relationship.toLowerCase().includes(q) ||
      m.bloodType.toLowerCase().includes(q) ||
      m.chronicDiseases.some((cd) => cd.toLowerCase().includes(q)) ||
      m.allergyNames.some((al) => al.toLowerCase().includes(q))
    );
  });

  const showSearchInput = membersList.length >= 4 || searchQuery.trim().length > 0;
  const sortedMembers = [...filteredMembers].sort((a, b) =>
    a.isHouseholdHead === b.isHouseholdHead ? 0 : a.isHouseholdHead ? -1 : 1,
  );

  // Phân nhóm thành viên theo từng hợp đồng mở + nhóm "Chưa gắn gói"
  const hasMembershipGrouping =
    openContracts.length > 1 ||
    membersList.some(
      (m) =>
        m.membershipStatus === 'LOCKED_ACTIVE' ||
        m.membershipStatus === 'LOCKED_PENDING' ||
        Boolean(m.lockedContract?.id),
    );

  const contractGroups = (() => {
    if (!hasMembershipGrouping) return [];
    const groupMap = new Map<
      string,
      {
        contractId: string;
        title: string;
        contractNumber?: string;
        doctorName?: string | null;
        statusKind: 'ACTIVE' | 'PENDING';
        memberLimit: number | null;
        members: MemberProfile[];
      }
    >();

    for (const c of openContracts) {
      groupMap.set(c.id, {
        contractId: c.id,
        title: c.careGroupName || c.packageName || c.contractNumber || 'Gói chăm sóc',
        contractNumber: c.contractNumber,
        doctorName: c.doctor?.fullName ?? null,
        statusKind: c.groupKind,
        memberLimit: typeof c.memberCount === 'number' ? c.memberCount : null,
        members: [],
      });
    }

    for (const m of sortedMembers) {
      const cid = m.lockedContract?.id;
      if (cid) {
        if (!groupMap.has(cid)) {
          groupMap.set(cid, {
            contractId: cid,
            title:
              m.lockedContract?.careGroupName ||
              m.lockedContract?.contractNumber ||
              'Gói chăm sóc',
            contractNumber: m.lockedContract?.contractNumber,
            doctorName: m.lockedContract?.doctorName ?? null,
            statusKind:
              m.membershipStatus === 'LOCKED_ACTIVE' ? 'ACTIVE' : 'PENDING',
            memberLimit: null,
            members: [],
          });
        }
        groupMap.get(cid)!.members.push(m);
      }
    }

    return Array.from(groupMap.values());
  })();

  const unassignedMembers = hasMembershipGrouping
    ? sortedMembers.filter((m) => !m.lockedContract?.id)
    : [];

  const attachableContracts = contractGroups
    .filter((g) => {
      if (g.statusKind !== 'ACTIVE' || g.memberLimit === null) return false;
      const totalInGroup = membersList.filter(
        (m) => m.lockedContract?.id === g.contractId,
      ).length;
      return totalInGroup < g.memberLimit;
    })
    .map((g) => {
      const totalInGroup = membersList.filter(
        (m) => m.lockedContract?.id === g.contractId,
      ).length;
      return {
        id: g.contractId,
        label: g.title,
        remainingSlots: Math.max(0, (g.memberLimit ?? 0) - totalInGroup),
      };
    });

  return (
    <div className="min-h-screen bg-[#f5f6f8] text-slate-900 font-sans antialiased">
      <main className="w-full max-w-7xl mx-auto py-6 sm:py-8 px-4 sm:px-6 lg:px-8 pb-24 lg:pb-8 space-y-6">
        <header className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-5 border-b border-slate-200/80">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight text-balance">
                Quản lý Thành viên
              </h1>
              <span
                data-testid="member-quota-badge"
                className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold tabular-nums border bg-emerald-50 text-emerald-800 border-emerald-200/60"
              >
                <span className="w-1.5 h-1.5 rounded-full shrink-0 bg-emerald-500" />
                <span>
                  {memberLimit !== null && membersList.length <= memberLimit
                    ? `${membersList.length} / ${memberLimit} thành viên`
                    : `${membersList.length} hồ sơ thành viên`}
                </span>
              </span>
            </div>
            <p className="text-xs sm:text-sm text-slate-500">
              Quản lý hồ sơ sức khỏe dùng chung của gia đình (gói {packageName}). Bạn có thể tạo sẵn hồ sơ thành viên bất kỳ lúc nào để gắn vào gói hoặc mua thêm nhóm chăm sóc mới.
            </p>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center gap-3 shrink-0">
            {showSearchInput && (
              <div className="relative w-full sm:w-64">
                <label htmlFor="family-member-search" className="sr-only">
                  Tìm kiếm thành viên theo tên, quan hệ hoặc bệnh nền
                </label>
                <span
                  className="material-symbols-outlined absolute left-3 top-3 text-slate-400 text-[18px]"
                  aria-hidden="true"
                >
                  search
                </span>
                <Input
                  id="family-member-search"
                  type="text"
                  maxLength={100}
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Tìm người thân, bệnh nền..."
                  className="w-full pl-9 pr-10 py-1.5 min-h-11 text-base sm:text-sm bg-white rounded-xl"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    aria-label="Xóa từ khóa tìm kiếm"
                    className="absolute right-1.5 top-1/2 -translate-y-1/2 h-9 w-9 rounded-lg text-slate-400 hover:text-slate-700 flex items-center justify-center cursor-pointer"
                  >
                    <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                      close
                    </span>
                  </button>
                )}
              </div>
            )}

            <Button
              type="button"
              variant="default"
              disabled={isLoading}
              onClick={openAddModal}
              title="Thêm hồ sơ thành viên mới vào sổ gia đình"
              className="w-full sm:w-auto min-h-11 rounded-xl text-xs sm:text-sm font-semibold shrink-0 gap-1.5"
            >
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                add
              </span>
              <span>Thêm thành viên</span>
            </Button>
          </div>
        </header>

        {!isLoading && !loadError && (
          <ProfileReminderBanner
            familyId={gateStatus?.familyUnit?.id}
            incompleteMembers={membersList.filter(
              (m) => m.profileCompleteness?.isComplete === false,
            )}
            onCompleteNow={openEditModal}
          />
        )}

        <section aria-label="Danh sách thành viên gia đình" className="space-y-4">
          {isLoading ? (
            <div
              role="status"
              aria-live="polite"
              aria-busy="true"
              className="bg-white rounded-2xl border border-slate-200/70 p-5 space-y-4"
            >
              <p className="sr-only">Đang tải danh sách thành viên...</p>
              {[1, 2, 3].map((row) => (
                <div key={row} className="flex items-center justify-between gap-4 animate-pulse">
                  <div className="flex items-center gap-3.5">
                    <div className="w-10 h-10 rounded-full bg-slate-200/80" />
                    <div className="space-y-2">
                      <div className="h-4 w-36 rounded bg-slate-200/80" />
                      <div className="h-3 w-24 rounded bg-slate-100" />
                    </div>
                  </div>
                  <div className="hidden sm:flex items-center gap-2">
                    <div className="h-8 w-20 rounded-xl bg-slate-100" />
                    <div className="h-8 w-24 rounded-xl bg-slate-200/70" />
                  </div>
                </div>
              ))}
            </div>
          ) : loadError ? (
            <div
              role="alert"
              className="p-6 rounded-2xl bg-rose-50/90 border border-rose-200 text-rose-900 text-xs sm:text-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4"
            >
              <div className="flex items-start gap-3">
                <span className="material-symbols-outlined text-[20px] text-rose-600 shrink-0 mt-0.5" aria-hidden="true">
                  error
                </span>
                <div className="space-y-1">
                  <p className="font-semibold">Không thể tải danh sách thành viên</p>
                  <p className="text-xs text-rose-800">{loadError}</p>
                </div>
              </div>
              <Button
                type="button"
                variant="outline"
                onClick={() => loadFamilyMembersData()}
                className="min-h-11 rounded-xl bg-white border-rose-300 text-rose-800 hover:bg-rose-100 text-xs font-semibold shrink-0 gap-1.5"
              >
                <span className="material-symbols-outlined text-[16px]" aria-hidden="true">refresh</span>
                <span>Tải lại danh sách</span>
              </Button>
            </div>
          ) : membersList.length === 0 ? (
            <div
              data-testid="family-members-empty-state"
              className="p-10 text-center bg-white rounded-2xl border border-slate-200/70 space-y-3"
            >
              <span className="material-symbols-outlined text-4xl text-slate-300" aria-hidden="true">group_add</span>
              <p className="text-base font-bold text-slate-800">
                Gia đình bạn chưa có hồ sơ thành viên nào
              </p>
              <p className="text-xs text-slate-500 max-w-md mx-auto">
                {memberLimit !== null
                  ? `Gói ${packageName} hỗ trợ tối đa ${memberLimit} thành viên. Hãy thêm người thân đầu tiên để bác sĩ bắt đầu theo dõi.`
                  : 'Hãy thêm hồ sơ thành viên đầu tiên vào hồ sơ gia đình.'}
              </p>
              <Button
                type="button"
                onClick={openAddModal}
                className="min-h-11 rounded-xl text-xs sm:text-sm font-semibold gap-1.5"
              >
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">person_add</span>
                <span>Thêm thành viên đầu tiên</span>
              </Button>
            </div>
          ) : filteredMembers.length === 0 ? (
            <div className="p-10 text-center bg-white rounded-2xl border border-slate-200/70 space-y-3">
              <span className="material-symbols-outlined text-3xl text-slate-300" aria-hidden="true">person_search</span>
              <p className="text-sm font-semibold text-slate-800 break-words">
                Không tìm thấy ai phù hợp với &ldquo;{searchQuery.trim()}&rdquo;
              </p>
              <Button type="button" variant="outline" size="sm" onClick={() => setSearchQuery('')} className="min-h-10 rounded-xl">
                Xóa từ khóa
              </Button>
            </div>
          ) : (
            <>
              {searchQuery.trim() && (
                <p className="sr-only" role="status" aria-live="polite">
                  Tìm thấy {filteredMembers.length} thành viên phù hợp
                </p>
              )}
              {hasMembershipGrouping ? (
                <div className="space-y-6">
                  {contractGroups.map((group) => {
                    const enrolledCount = membersList.filter(
                      (m) => m.lockedContract?.id === group.contractId,
                    ).length;
                    if (enrolledCount === 0) {
                      return null;
                    }
                    const groupRemaining =
                      group.memberLimit !== null
                        ? Math.max(0, group.memberLimit - enrolledCount)
                        : null;
                    const isGroupFull =
                      group.memberLimit !== null && enrolledCount >= group.memberLimit;

                    return (
                      <div
                        key={group.contractId}
                        data-testid={`contract-members-group-${group.contractId}`}
                        className="space-y-2.5"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-4 py-3">
                          <div className="flex flex-wrap items-center gap-2">
                            <h2 className="text-sm font-bold text-slate-900">
                              {group.title}
                            </h2>
                            <span
                              className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold border ${
                                group.statusKind === 'ACTIVE'
                                  ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                                  : 'bg-amber-50 text-amber-800 border-amber-200'
                              }`}
                            >
                              {group.statusKind === 'ACTIVE'
                                ? 'Đang hiệu lực'
                                : 'Đang chờ xử lý'}
                            </span>
                            {group.doctorName && (
                              <span className="text-xs text-slate-500">
                                · BS {group.doctorName}
                              </span>
                            )}
                          </div>
                          <div className="flex flex-wrap items-center gap-2">
                            {group.memberLimit !== null && (
                              <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold tabular-nums text-slate-700">
                                {enrolledCount}/{group.memberLimit} suất
                              </span>
                            )}
                            {isGroupFull && group.statusKind === 'ACTIVE' && (
                              <Link
                                href={`/family/subscription?contractId=${encodeURIComponent(group.contractId)}`}
                                className="text-xs font-semibold text-primary hover:underline"
                              >
                                Mua thêm suất →
                              </Link>
                            )}
                          </div>
                        </div>
                        {group.members.length > 0 ? (
                          <MemberDirectoryList
                            sortedMembers={group.members}
                            remainingSlots={groupRemaining}
                            memberLimit={group.memberLimit}
                            hasSearchQuery={Boolean(searchQuery.trim())}
                            onOpenAdd={openAddModal}
                            onOpenEdit={openEditModal}
                            onOpenDelete={(m) => {
                              setDeleteError(null);
                              setDeletingMember(m);
                            }}
                          />
                        ) : (
                          <div className="rounded-xl border border-dashed border-slate-200 bg-white/70 px-4 py-3 text-xs text-slate-500">
                            Chưa có thành viên nào khớp từ khóa trong nhóm chăm sóc này.
                          </div>
                        )}
                      </div>
                    );
                  })}

                  <div
                    data-testid="unassigned-members-group"
                    className="space-y-2.5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-dashed border-slate-300 bg-slate-50 px-4 py-3">
                      <div className="space-y-0.5">
                        <h2 className="text-sm font-bold text-slate-800">
                          Chưa gắn gói chăm sóc ({unassignedMembers.length})
                        </h2>
                        <p className="text-xs text-slate-500">
                          Hồ sơ khả dụng trong sổ gia đình — có thể gắn vào gói còn suất trống hoặc chọn khi mua thêm gói mới.
                        </p>
                      </div>
                      <Link
                        href="/doctors"
                        className="text-xs font-semibold text-primary hover:underline"
                      >
                        + Đăng ký gói mới cho thành viên →
                      </Link>
                    </div>
                    {unassignedMembers.length > 0 ? (
                      <MemberDirectoryList
                        sortedMembers={unassignedMembers}
                        remainingSlots={null}
                        memberLimit={null}
                        hasSearchQuery={Boolean(searchQuery.trim())}
                        attachableContracts={attachableContracts}
                        attachingMemberId={attachingMemberId}
                        onAttachToContract={handleAttachToContract}
                        onOpenAdd={openAddModal}
                        onOpenEdit={openEditModal}
                        onOpenDelete={(m) => {
                          setDeleteError(null);
                          setDeletingMember(m);
                        }}
                      />
                    ) : (
                      <div className="rounded-xl border border-slate-200/70 bg-white px-4 py-3 text-xs text-slate-500">
                        Tất cả hồ sơ hiện đã được gắn vào gói chăm sóc. Bạn vẫn có thể bấm &quot;Thêm thành viên&quot; để tạo sẵn hồ sơ cho gói mới.
                      </div>
                    )}
                  </div>
                </div>
              ) : (
                <MemberDirectoryList
                  sortedMembers={sortedMembers}
                  remainingSlots={remainingSlots}
                  memberLimit={memberLimit}
                  hasSearchQuery={Boolean(searchQuery.trim())}
                  onOpenAdd={openAddModal}
                  onOpenEdit={openEditModal}
                  onOpenDelete={(m) => {
                    setDeleteError(null);
                    setDeletingMember(m);
                  }}
                />
              )}
            </>
          )}
        </section>
      </main>

      <AddMemberModal
        open={showAddMemberModal}
        isSubmitting={isSubmittingAdd}
        error={addError}
        errorRef={addErrorRef}
        packageName={packageName}
        doctorName={assignedDoctor?.fullName}
        remainingSlots={remainingSlots}
        memberLimit={memberLimit}
        name={newName}
        birthDate={newBirthDate}
        relation={newRelation}
        gender={newGender}
        bloodType={newBloodType}
        heightCm={newHeightCm}
        weightKg={newWeightKg}
        chronic={newChronic}
        allergyRows={newAllergyRows}
        onOpenChange={(open) => {
          if (!open && isSubmittingAdd) return;
          if (!open) setAddError(null);
          setShowAddMemberModal(open);
        }}
        onNameChange={setNewName}
        onBirthDateChange={setNewBirthDate}
        onRelationChange={setNewRelation}
        onGenderChange={setNewGender}
        onBloodTypeChange={setNewBloodType}
        onHeightChange={setNewHeightCm}
        onWeightChange={setNewWeightKg}
        onChronicChange={setNewChronic}
        onAddAllergyRow={() =>
          setNewAllergyRows((prev) => [...prev, createEmptyDraftAllergy()])
        }
        onUpdateAllergyRow={(id, patch) =>
          updateDraftAllergyList(setNewAllergyRows, id, patch)
        }
        onRemoveAllergyRow={(id) =>
          setNewAllergyRows((prev) => prev.filter((row) => row.id !== id))
        }
        onSubmit={handleAddMemberSubmit}
      />

      <EditMemberModal
        member={editingMember}
        isSubmitting={isSubmittingEdit}
        error={editError}
        errorRef={editErrorRef}
        chronicInput={editChronicInput}
        allergyRows={editAllergyRows}
        onOpenChange={(open) => {
          if (!open && isSubmittingEdit) return;
          if (!open) {
            setEditError(null);
            setEditingMember(null);
            setEditAllergyRows([]);
          }
        }}
        onMemberChange={setEditingMember}
        onChronicChange={setEditChronicInput}
        onAddAllergyRow={() =>
          setEditAllergyRows((prev) => [...prev, createEmptyDraftAllergy()])
        }
        onUpdateAllergyRow={(id, patch) =>
          updateDraftAllergyList(setEditAllergyRows, id, patch)
        }
        onRemoveAllergyRow={(id) =>
          setEditAllergyRows((prev) => prev.filter((row) => row.id !== id))
        }
        onClose={() => {
          setEditError(null);
          setEditingMember(null);
        }}
        onSubmit={handleUpdateMemberSubmit}
      />

      <DeleteMemberModal
        member={deletingMember}
        packageName={packageName}
        isSubmitting={isSubmittingDelete}
        error={deleteError}
        onOpenChange={(open) => {
          if (!open && isSubmittingDelete) return;
          if (!open) {
            setDeleteError(null);
            setDeletingMember(null);
          }
        }}
        onConfirm={handleDeleteMember}
      />
    </div>
  );
}
