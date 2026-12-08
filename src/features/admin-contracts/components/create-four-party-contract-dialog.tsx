'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { FileSignature, Search, Stethoscope, Users } from 'lucide-react';
import { toast } from 'sonner';
import { contractsApi, extractErrorMessage } from '@/lib/api';
import { adminApi, type AdminFamilyOption } from '@/lib/api/admin.api';
import {
  adminPackagesApi,
  type AdminCarePackageItem,
} from '@/lib/api/admin-packages.api';
import { doctorsApi, type DoctorProfileDto } from '@/lib/api/doctors.api';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { formatCurrencyVnd } from '@/features/four-party-contract/lib/contract-display';

export interface CreateFourPartyContractDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCreated: () => void;
}

export function CreateFourPartyContractDialog({
  open,
  onOpenChange,
  onCreated,
}: CreateFourPartyContractDialogProps) {
  const [families, setFamilies] = useState<AdminFamilyOption[]>([]);
  const [packages, setPackages] = useState<AdminCarePackageItem[]>([]);
  const [doctors, setDoctors] = useState<DoctorProfileDto[]>([]);
  const [loadingOptions, setLoadingOptions] = useState(false);
  const [loadError, setLoadError] = useState('');

  const [familySearch, setFamilySearch] = useState('');
  const [selectedFamilyId, setSelectedFamilyId] = useState('');
  const [selectedPatientIds, setSelectedPatientIds] = useState<string[]>([]);
  const [selectedPackageId, setSelectedPackageId] = useState('');
  const [selectedDoctorId, setSelectedDoctorId] = useState('');
  const [careGroupName, setCareGroupName] = useState('');
  const [homeVisitAddress, setHomeVisitAddress] = useState('');
  const [additionalTerms, setAdditionalTerms] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState('');

  useEffect(() => {
    if (!open) return;
    let active = true;
    setLoadingOptions(true);
    setLoadError('');

    Promise.allSettled([
      adminApi.families(),
      adminPackagesApi.listPackages({ status: 'ACTIVE', limit: 50 }),
      doctorsApi.getAdminDoctors({ limit: 100 }),
    ])
      .then(([familiesResult, packagesResult, doctorsResult]) => {
        if (!active) return;

        const errors: string[] = [];

        if (familiesResult.status === 'fulfilled') {
          const familyItems = familiesResult.value?.items ?? [];
          setFamilies(familyItems);
          if (familyItems.length > 0) {
            const first = familyItems[0];
            setSelectedFamilyId((prev) => {
              if (prev) return prev;
              setSelectedPatientIds(first.patients.map((p) => p.id));
              setHomeVisitAddress(first.homeAddress ?? '');
              return first.id;
            });
          }
        } else {
          const rawErr = extractErrorMessage(
            familiesResult.reason,
            'Không thể tải danh sách hộ gia đình.',
          );
          const is404 =
            /404|Không tìm thấy/i.test(rawErr) ||
            (familiesResult.reason as { status?: number })?.status === 404;
          errors.push(
            is404
              ? 'Chưa có API /api/v1/admin/families trên máy chủ backend đang chạy (hãy khởi động lại backend local hoặc deploy bản backend mới).'
              : rawErr,
          );
        }

        if (packagesResult.status === 'fulfilled') {
          const packageItems = packagesResult.value?.items ?? [];
          setPackages(packageItems);
          if (packageItems.length > 0) {
            setSelectedPackageId((prev) => prev || packageItems[0].id);
          }
        } else {
          errors.push(
            extractErrorMessage(
              packagesResult.reason,
              'Không thể tải danh sách gói dịch vụ.',
            ),
          );
        }

        if (doctorsResult.status === 'fulfilled') {
          const doctorItems = (
            Array.isArray(doctorsResult.value) ? doctorsResult.value : []
          ).filter((doc: DoctorProfileDto) => doc.onboardingStatus === 'ACTIVE');
          setDoctors(doctorItems);
          if (doctorItems.length > 0) {
            const available =
              doctorItems.find(
                (doc: DoctorProfileDto) =>
                  !doc.isQuotaFull &&
                  (doc.activePanelCount ?? 0) < (doc.maxPanelCapacity ?? 5),
              ) ?? doctorItems[0];
            setSelectedDoctorId((prev) => prev || available.id);
          }
        } else {
          errors.push(
            extractErrorMessage(
              doctorsResult.reason,
              'Không thể tải danh sách bác sĩ.',
            ),
          );
        }

        if (errors.length > 0) {
          setLoadError(errors.join(' '));
        }
      })
      .finally(() => {
        if (active) setLoadingOptions(false);
      });

    return () => {
      active = false;
    };
  }, [open]);

  const filteredFamilies = useMemo(() => {
    const q = familySearch.trim().toLowerCase();
    if (!q) return families;
    return families.filter(
      (f) =>
        f.representativeName.toLowerCase().includes(q) ||
        f.representativePhone.toLowerCase().includes(q) ||
        f.representativeEmail.toLowerCase().includes(q),
    );
  }, [families, familySearch]);

  const selectedFamily = useMemo(
    () => families.find((f) => f.id === selectedFamilyId) ?? null,
    [families, selectedFamilyId],
  );
  const selectedPackage = useMemo(
    () => packages.find((p) => p.id === selectedPackageId) ?? null,
    [packages, selectedPackageId],
  );
  const selectedDoctor = useMemo(
    () => doctors.find((d) => d.id === selectedDoctorId) ?? null,
    [doctors, selectedDoctorId],
  );

  const handleSelectFamily = (familyId: string) => {
    setSelectedFamilyId(familyId);
    setFormError('');
    const family = families.find((f) => f.id === familyId);
    if (family) {
      setSelectedPatientIds(family.patients.map((p) => p.id));
      setHomeVisitAddress(family.homeAddress ?? '');
    } else {
      setSelectedPatientIds([]);
      setHomeVisitAddress('');
    }
  };

  const togglePatient = (patientId: string) => {
    setFormError('');
    setSelectedPatientIds((prev) =>
      prev.includes(patientId)
        ? prev.filter((id) => id !== patientId)
        : [...prev, patientId],
    );
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (submitting) return;
    setFormError('');

    if (!selectedFamilyId) {
      setFormError('Vui lòng chọn hộ gia đình.');
      return;
    }
    if (selectedPatientIds.length === 0) {
      setFormError(
        'Vui lòng chọn ít nhất 1 thành viên gia đình tham gia hợp đồng.',
      );
      return;
    }
    if (!selectedPackageId) {
      setFormError('Vui lòng chọn gói chăm sóc sức khỏe.');
      return;
    }
    if (!selectedDoctorId) {
      setFormError('Vui lòng chọn bác sĩ gia đình phụ trách.');
      return;
    }
    if (
      selectedPackage &&
      selectedPatientIds.length > selectedPackage.maxMembers
    ) {
      setFormError(
        `Gói ${selectedPackage.name} hỗ trợ tối đa ${selectedPackage.maxMembers} thành viên.`,
      );
      return;
    }

    setSubmitting(true);
    try {
      const doctorFacilityId =
        selectedDoctor?.facility?.id ??
        (selectedDoctor as { facilityId?: string } | null)?.facilityId;
      await contractsApi.initiateFourPartyContract({
        familyId: selectedFamilyId,
        packageId: selectedPackageId,
        doctorId: selectedDoctorId,
        ...(doctorFacilityId ? { facilityId: doctorFacilityId } : {}),
        patientIds: selectedPatientIds,
        memberCount: selectedPatientIds.length,
        memberHealthDeclarations: selectedPatientIds.map((patientId) => ({
          patientId,
          noKnownChronicConditions: true,
          noKnownAllergies: true,
        })),
        ...(careGroupName.trim() ? { careGroupName: careGroupName.trim() } : {}),
        ...(homeVisitAddress.trim()
          ? { homeVisitAddress: homeVisitAddress.trim() }
          : {}),
        ...(additionalTerms.trim()
          ? { additionalTerms: additionalTerms.trim() }
          : {}),
      });

      toast.success(
        'Đã khởi tạo bản thảo Hợp đồng 4 bên và gửi bác sĩ thẩm định tiếp nhận.',
      );
      setCareGroupName('');
      setAdditionalTerms('');
      onOpenChange(false);
      onCreated();
    } catch (error) {
      const message = extractErrorMessage(
        error,
        'Không thể tạo hợp đồng 4 bên. Vui lòng kiểm tra lại thông tin.',
      );
      setFormError(message);
      toast.error(message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[calc(100dvh-2rem)] w-[calc(100vw-2rem)] overflow-y-auto sm:max-w-2xl">
        <form onSubmit={handleSubmit} className="space-y-4">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-base sm:text-lg">
              <FileSignature className="size-5 text-primary" aria-hidden="true" />
              <span>Tạo Hợp đồng 4 bên mới</span>
            </DialogTitle>
            <DialogDescription className="text-xs sm:text-sm">
              Khởi tạo bản thảo Hợp đồng dịch vụ y tế 4 bên (Gia đình · Bác sĩ · CSYT · FamiDoc) và chuyển bác sĩ thẩm định tiếp nhận.
            </DialogDescription>
          </DialogHeader>

          {loadError && (
            <p
              role="alert"
              className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-700"
            >
              {loadError}
            </p>
          )}

          {loadingOptions ? (
            <p className="py-8 text-center text-xs text-slate-500">
              Đang tải danh sách hộ gia đình, gói dịch vụ và bác sĩ...
            </p>
          ) : (
            <div className="space-y-4">
              {/* 1. Chọn hộ gia đình */}
              <div className="space-y-2">
                <Label htmlFor="admin-4p-family" className="text-xs font-semibold text-slate-700">
                  1. Hộ gia đình đăng ký <span className="text-rose-500">*</span>
                </Label>
                <div className="relative">
                  <Search
                    aria-hidden="true"
                    className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-slate-400"
                  />
                  <Input
                    type="search"
                    value={familySearch}
                    onChange={(e) => setFamilySearch(e.target.value)}
                    placeholder="Lọc nhanh theo tên chủ hộ, SĐT hoặc email..."
                    className="h-8 rounded-lg pl-8 text-xs"
                  />
                </div>
                <select
                  id="admin-4p-family"
                  value={selectedFamilyId}
                  onChange={(e) => handleSelectFamily(e.target.value)}
                  className="h-9 w-full rounded-xl border border-slate-200 bg-white px-3 text-xs font-medium text-slate-800 focus:border-primary focus:outline-hidden focus:ring-2 focus:ring-primary/20"
                >
                  <option value="">— Chọn hộ gia đình —</option>
                  {filteredFamilies.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.representativeName} ({f.representativePhone}) · {f.patients.length} thành viên
                    </option>
                  ))}
                </select>
              </div>

              {/* 2. Chọn thành viên tham gia */}
              {selectedFamily && (
                <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50/70 p-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="flex items-center gap-1.5 text-xs font-semibold text-slate-700">
                      <Users className="size-3.5 text-primary" aria-hidden="true" />
                      Thành viên tham gia gói ({selectedPatientIds.length}/{selectedFamily.patients.length})
                    </span>
                    {selectedPackage && (
                      <span className="text-[11px] text-slate-500 tabular-nums">
                        Gói chuẩn {selectedPackage.includedMembers} · tối đa {selectedPackage.maxMembers} thành viên
                      </span>
                    )}
                  </div>
                  {selectedFamily.patients.length === 0 ? (
                    <p className="text-xs text-amber-700">
                      Hộ gia đình này chưa có hồ sơ thành viên nào đang hoạt động. Gia đình cần thêm thành viên trước khi tạo hợp đồng.
                    </p>
                  ) : (
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                      {selectedFamily.patients.map((patient) => {
                        const checked = selectedPatientIds.includes(patient.id);
                        return (
                          <label
                            key={patient.id}
                            className="flex cursor-pointer items-center gap-2 rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs hover:bg-blue-50/40"
                          >
                            <Checkbox
                              checked={checked}
                              onCheckedChange={() => togglePatient(patient.id)}
                            />
                            <span className="min-w-0 flex-1 truncate font-medium text-slate-800">
                              {patient.fullName}
                            </span>
                            {patient.relationship && (
                              <span className="shrink-0 text-[11px] text-slate-500">
                                {patient.relationship}
                              </span>
                            )}
                          </label>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              {/* 3. Chọn gói dịch vụ */}
              <div className="space-y-1.5">
                <Label htmlFor="admin-4p-package" className="text-xs font-semibold text-slate-700">
                  2. Gói dịch vụ chăm sóc <span className="text-rose-500">*</span>
                </Label>
                <select
                  id="admin-4p-package"
                  value={selectedPackageId}
                  onChange={(e) => {
                    setSelectedPackageId(e.target.value);
                    setFormError('');
                  }}
                  className="h-9 w-full rounded-xl border border-slate-200 bg-white px-3 text-xs font-medium text-slate-800 focus:border-primary focus:outline-hidden focus:ring-2 focus:ring-primary/20"
                >
                  <option value="">— Chọn gói dịch vụ —</option>
                  {packages.map((pkg) => (
                    <option key={pkg.id} value={pkg.id}>
                      {pkg.name} ({pkg.durationMonths} tháng · {formatCurrencyVnd(pkg.priceVnd)} · gồm {pkg.includedMembers} thành viên)
                    </option>
                  ))}
                </select>
              </div>

              {/* 4. Chọn bác sĩ phụ trách */}
              <div className="space-y-1.5">
                <Label htmlFor="admin-4p-doctor" className="flex items-center gap-1.5 text-xs font-semibold text-slate-700">
                  <Stethoscope className="size-3.5 text-primary" aria-hidden="true" />
                  <span>
                    3. Bác sĩ gia đình phụ trách <span className="text-rose-500">*</span>
                  </span>
                </Label>
                <select
                  id="admin-4p-doctor"
                  value={selectedDoctorId}
                  onChange={(e) => {
                    setSelectedDoctorId(e.target.value);
                    setFormError('');
                  }}
                  className="h-9 w-full rounded-xl border border-slate-200 bg-white px-3 text-xs font-medium text-slate-800 focus:border-primary focus:outline-hidden focus:ring-2 focus:ring-primary/20"
                >
                  <option value="">— Chọn bác sĩ phụ trách —</option>
                  {doctors.map((doc) => {
                    const activeCount = doc.activePanelCount ?? 0;
                    const maxCap = doc.maxPanelCapacity ?? 5;
                    const isFull = Boolean(doc.isQuotaFull) || activeCount >= maxCap;
                    const facilityLabel =
                      doc.facility?.facilityName || doc.facilityName || 'CSYT đối tác';
                    return (
                      <option key={doc.id} value={doc.id} disabled={isFull}>
                        {doc.doctorName} · {facilityLabel} ({activeCount}/{maxCap} hộ{isFull ? ' — Đã đầy' : ''})
                      </option>
                    );
                  })}
                </select>
              </div>

              {/* 5. Thông tin nhóm chăm sóc & địa chỉ */}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="admin-4p-group-name" className="text-xs font-semibold text-slate-700">
                    Tên nhóm chăm sóc (tùy chọn)
                  </Label>
                  <Input
                    id="admin-4p-group-name"
                    value={careGroupName}
                    onChange={(e) => setCareGroupName(e.target.value)}
                    placeholder="VD: Gia đình nhỏ Q.3"
                    maxLength={120}
                    className="h-9 rounded-xl text-xs"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="admin-4p-address" className="text-xs font-semibold text-slate-700">
                    Địa chỉ khám tại nhà
                  </Label>
                  <Input
                    id="admin-4p-address"
                    value={homeVisitAddress}
                    onChange={(e) => setHomeVisitAddress(e.target.value)}
                    placeholder="Số nhà, đường, quận/huyện..."
                    maxLength={500}
                    className="h-9 rounded-xl text-xs"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="admin-4p-terms" className="text-xs font-semibold text-slate-700">
                  Điều khoản bổ sung / Ghi chú (tùy chọn)
                </Label>
                <Textarea
                  id="admin-4p-terms"
                  value={additionalTerms}
                  onChange={(e) => setAdditionalTerms(e.target.value)}
                  placeholder="Nhập ghi chú hoặc điều khoản bổ sung nếu có..."
                  rows={2}
                  maxLength={2000}
                  className="rounded-xl text-xs"
                />
              </div>
            </div>
          )}

          {formError && (
            <p
              role="alert"
              className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2 text-xs text-rose-700"
            >
              {formError}
            </p>
          )}

          <DialogFooter className="gap-2 pt-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => onOpenChange(false)}
              disabled={submitting}
              className="rounded-xl text-xs"
            >
              Hủy
            </Button>
            <Button
              type="submit"
              size="sm"
              disabled={submitting || loadingOptions}
              className="rounded-xl text-xs font-semibold"
            >
              {submitting ? 'Đang khởi tạo...' : 'Khởi tạo HĐ 4 bên'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
