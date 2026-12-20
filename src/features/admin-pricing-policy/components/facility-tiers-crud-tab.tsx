'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Pencil, Plus, Power, Search, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import {
  extractErrorMessage,
  tierCatalogsApi,
  type FacilityPricingTierItem,
  type FacilityTierCatalogAdminItem,
} from '@/lib/api';
import { DeleteOrDeactivateDialog } from './delete-or-deactivate-dialog';
import { TierFormDialog, type TierFormFieldConfig } from './tier-form-dialog';

const HOSPITAL_GRADES = [
  { value: 'SPECIAL', label: 'Hạng Đặc biệt' },
  { value: 'GRADE_1', label: 'Hạng I' },
  { value: 'GRADE_2', label: 'Hạng II' },
  { value: 'GRADE_3', label: 'Hạng III' },
  { value: 'GRADE_4', label: 'Hạng IV' },
  { value: 'UNRANKED', label: 'Chưa xếp hạng' },
];

const TECHNICAL_LEVELS = [
  { value: 'INITIAL', label: 'Ban đầu' },
  { value: 'BASIC', label: 'Cơ bản' },
  { value: 'SPECIALIZED', label: 'Chuyên sâu' },
];

const FACILITY_CATEGORIES = [
  { value: 'HOSPITAL', label: 'Bệnh viện' },
  { value: 'POLYCLINIC', label: 'Phòng khám đa khoa' },
  { value: 'SPECIALTY_CLINIC', label: 'Phòng khám chuyên khoa' },
  { value: 'HEALTH_STATION', label: 'Trạm y tế' },
];

const OWNERSHIP_TYPES = [
  { value: 'ANY', label: 'Công lập / Tư nhân' },
  { value: 'PUBLIC', label: 'Công lập' },
  { value: 'PRIVATE', label: 'Tư nhân' },
];

const labelOf = (list: Array<{ value: string; label: string }>, value: string) =>
  list.find((i) => i.value === value)?.label ?? value;

export function FacilityTiersCrudTab({ onMutated }: { onMutated?: () => void }) {
  const [pricingTiers, setPricingTiers] = useState<FacilityPricingTierItem[]>([]);
  const [catalogs, setCatalogs] = useState<FacilityTierCatalogAdminItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const [search, setSearch] = useState('');
  const [filterTier, setFilterTier] = useState('ALL');
  const [filterStatus, setFilterStatus] = useState<'ALL' | 'ACTIVE' | 'INACTIVE'>('ALL');

  const [tierDialog, setTierDialog] = useState<{
    open: boolean;
    item: FacilityPricingTierItem | null;
  }>({ open: false, item: null });

  const [catalogDialog, setCatalogDialog] = useState<{
    open: boolean;
    item: FacilityTierCatalogAdminItem | null;
  }>({ open: false, item: null });

  const [deleteState, setDeleteState] = useState<{
    open: boolean;
    kind: 'pricingTier' | 'catalog';
    id: string;
    name: string;
  }>({ open: false, kind: 'pricingTier', id: '', name: '' });

  const load = useCallback(async () => {
    setIsLoading(true);
    try {
      const [tiersRes, catalogsRes] = await Promise.all([
        tierCatalogsApi.facilityPricingTiers.list(false),
        tierCatalogsApi.facilityTiers.list(false),
      ]);
      setPricingTiers(tiersRes);
      setCatalogs(catalogsRes);
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Không thể tải danh mục phân hạng CSYT.'));
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const activeTierOptions = useMemo(
    () => pricingTiers.filter((t) => t.isActive).map((t) => ({ value: t.code, label: t.nameVi })),
    [pricingTiers],
  );

  const tierNameByCode = useMemo(
    () => Object.fromEntries(pricingTiers.map((t) => [t.code, t.nameVi])),
    [pricingTiers],
  );

  const filteredCatalogs = useMemo(() => {
    const q = search.trim().toLowerCase();
    return catalogs.filter((c) => {
      if (filterTier !== 'ALL' && c.pricingTier !== filterTier) return false;
      if (filterStatus === 'ACTIVE' && !c.isActive) return false;
      if (filterStatus === 'INACTIVE' && c.isActive) return false;
      if (!q) return true;
      return c.code.toLowerCase().includes(q) || c.nameVi.toLowerCase().includes(q);
    });
  }, [catalogs, search, filterTier, filterStatus]);

  const pricingTierFields: TierFormFieldConfig[] = useMemo(() => {
    const base: TierFormFieldConfig[] = [
      {
        key: 'code',
        label: 'Mã bậc giá',
        type: 'text',
        required: true,
        disabledOnEdit: true,
        placeholder: 'VD: INTERNATIONAL_HOSPITAL',
      },
      {
        key: 'nameVi',
        label: 'Tên hiển thị',
        type: 'text',
        required: true,
        placeholder: 'VD: Bệnh viện Quốc tế',
      },
      { key: 'sortOrder', label: 'Thứ tự hiển thị', type: 'number', required: true },
      { key: 'description', label: 'Mô tả', type: 'textarea' },
    ];
    if (tierDialog.item && !tierDialog.item.isBase) {
      base.push({ key: 'isActive', label: 'Đang áp dụng', type: 'switch' });
    }
    return base;
  }, [tierDialog.item]);

  const catalogFields: TierFormFieldConfig[] = useMemo(() => {
    const base: TierFormFieldConfig[] = [
      {
        key: 'code',
        label: 'Mã hạng chi tiết',
        type: 'text',
        required: true,
        disabledOnEdit: true,
        placeholder: 'VD: INTERNATIONAL_CLINIC',
      },
      { key: 'nameVi', label: 'Tên hạng (VI)', type: 'text', required: true },
      {
        key: 'pricingTier',
        label: 'Thuộc bậc giá CSYT',
        type: 'select',
        required: true,
        options: activeTierOptions,
      },
      {
        key: 'hospitalGrade',
        label: 'Xếp hạng bệnh viện',
        type: 'select',
        required: true,
        options: HOSPITAL_GRADES,
      },
      {
        key: 'technicalLevel',
        label: 'Cấp chuyên môn kỹ thuật',
        type: 'select',
        required: true,
        options: TECHNICAL_LEVELS,
      },
      {
        key: 'facilityCategory',
        label: 'Loại hình CSYT',
        type: 'select',
        required: true,
        options: FACILITY_CATEGORIES,
      },
      {
        key: 'ownershipType',
        label: 'Hình thức sở hữu',
        type: 'select',
        required: true,
        options: OWNERSHIP_TYPES,
      },
      { key: 'sortOrder', label: 'Thứ tự', type: 'number', required: true },
      { key: 'description', label: 'Mô tả', type: 'textarea' },
    ];
    if (catalogDialog.item) {
      base.push({ key: 'isActive', label: 'Đang áp dụng', type: 'switch' });
    }
    return base;
  }, [activeTierOptions, catalogDialog.item]);

  const handleSavePricingTier = async (values: Record<string, string | number | boolean>) => {
    setIsSubmitting(true);
    try {
      if (tierDialog.item) {
        await tierCatalogsApi.facilityPricingTiers.update(tierDialog.item.id, {
          nameVi: String(values.nameVi).trim(),
          sortOrder: Number(values.sortOrder),
          description: String(values.description ?? '').trim(),
          ...(tierDialog.item.isBase ? {} : { isActive: Boolean(values.isActive) }),
        });
        toast.success('Đã cập nhật bậc giá CSYT.');
      } else {
        await tierCatalogsApi.facilityPricingTiers.create({
          code: String(values.code).trim(),
          nameVi: String(values.nameVi).trim(),
          sortOrder: Number(values.sortOrder),
          description: String(values.description ?? '').trim() || undefined,
        });
        toast.success('Đã thêm bậc giá CSYT mới. Nhớ cập nhật phụ thu ở Tab Bảng phụ thu.');
      }
      setTierDialog({ open: false, item: null });
      await load();
      onMutated?.();
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Không thể lưu bậc giá CSYT.'));
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSaveCatalog = async (values: Record<string, string | number | boolean>) => {
    setIsSubmitting(true);
    try {
      if (catalogDialog.item) {
        await tierCatalogsApi.facilityTiers.update(catalogDialog.item.id, {
          nameVi: String(values.nameVi).trim(),
          pricingTier: String(values.pricingTier),
          hospitalGrade: String(values.hospitalGrade) as FacilityTierCatalogAdminItem['hospitalGrade'],
          technicalLevel: String(values.technicalLevel) as FacilityTierCatalogAdminItem['technicalLevel'],
          facilityCategory: String(values.facilityCategory) as FacilityTierCatalogAdminItem['facilityCategory'],
          ownershipType: String(values.ownershipType) as FacilityTierCatalogAdminItem['ownershipType'],
          sortOrder: Number(values.sortOrder),
          description: String(values.description ?? '').trim(),
          isActive: Boolean(values.isActive),
        });
        toast.success('Đã cập nhật hạng CSYT chi tiết.');
      } else {
        await tierCatalogsApi.facilityTiers.create({
          code: String(values.code).trim(),
          nameVi: String(values.nameVi).trim(),
          pricingTier: String(values.pricingTier),
          hospitalGrade: String(values.hospitalGrade) as FacilityTierCatalogAdminItem['hospitalGrade'],
          technicalLevel: String(values.technicalLevel) as FacilityTierCatalogAdminItem['technicalLevel'],
          facilityCategory: String(values.facilityCategory) as FacilityTierCatalogAdminItem['facilityCategory'],
          ownershipType: String(values.ownershipType) as FacilityTierCatalogAdminItem['ownershipType'],
          sortOrder: Number(values.sortOrder),
          description: String(values.description ?? '').trim() || undefined,
        });
        toast.success('Đã thêm hạng CSYT chi tiết.');
      }
      setCatalogDialog({ open: false, item: null });
      await load();
      onMutated?.();
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Không thể lưu hạng CSYT chi tiết.'));
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleTogglePricingTier = async (item: FacilityPricingTierItem) => {
    try {
      await tierCatalogsApi.facilityPricingTiers.update(item.id, { isActive: !item.isActive });
      toast.success(item.isActive ? 'Đã ngừng áp dụng bậc giá.' : 'Đã kích hoạt lại bậc giá.');
      await load();
      onMutated?.();
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Không thể đổi trạng thái bậc giá.'));
    }
  };

  const handleConfirmDelete = async () => {
    setIsSubmitting(true);
    try {
      const res =
        deleteState.kind === 'pricingTier'
          ? await tierCatalogsApi.facilityPricingTiers.remove(deleteState.id)
          : await tierCatalogsApi.facilityTiers.remove(deleteState.id);
      if (res.deactivated) {
        toast.success(res.message ?? 'Đã chuyển sang trạng thái Ngừng áp dụng.');
      } else {
        toast.success('Đã xóa khỏi danh mục.');
      }
      setDeleteState({ open: false, kind: 'pricingTier', id: '', name: '' });
      await load();
      onMutated?.();
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Không thể xóa mục này.'));
    } finally {
      setIsSubmitting(false);
    }
  };

  if (isLoading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-48 w-full" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <CardTitle className="text-base">Bậc giá CSYT (nhóm tính phụ thu)</CardTitle>
            <CardDescription>
              Mỗi bậc giá xuất hiện thành một dòng cấu hình phụ thu trên Tab Bảng phụ thu.
            </CardDescription>
          </div>
          <Button
            size="sm"
            onClick={() => setTierDialog({ open: true, item: null })}
          >
            <Plus className="mr-1.5 h-4 w-4" />
            Thêm bậc CSYT
          </Button>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto rounded-md border border-slate-200">
            <Table>
              <TableHeader className="bg-slate-50">
                <TableRow>
                  <TableHead>Mã</TableHead>
                  <TableHead>Tên hiển thị</TableHead>
                  <TableHead className="w-24 text-center">Thứ tự</TableHead>
                  <TableHead className="w-36">Trạng thái</TableHead>
                  <TableHead className="w-40 text-right">Thao tác</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {pricingTiers.map((t) => (
                  <TableRow key={t.id}>
                    <TableCell className="font-medium text-xs text-slate-700">{t.code}</TableCell>
                    <TableCell className="font-medium text-slate-900">
                      {t.nameVi}
                      {t.isBase && (
                        <Badge variant="outline" className="ml-2 text-[11px] font-normal">
                          Mức cơ bản
                        </Badge>
                      )}
                    </TableCell>
                    <TableCell className="text-center">{t.sortOrder}</TableCell>
                    <TableCell>
                      {t.isActive ? (
                        <Badge className="border-blue-200 bg-indigo-50 text-[#0037c1] hover:bg-indigo-50">
                          Đang dùng
                        </Badge>
                      ) : (
                        <Badge variant="secondary" className="bg-slate-100 text-slate-600">
                          Ngừng áp dụng
                        </Badge>
                      )}
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="inline-flex items-center gap-1">
                        <Button
                          size="icon"
                          variant="ghost"
                          aria-label={`Sửa ${t.nameVi}`}
                          onClick={() => setTierDialog({ open: true, item: t })}
                        >
                          <Pencil className="h-4 w-4" />
                        </Button>
                        {!t.isBase && (
                          <>
                            <Button
                              size="icon"
                              variant="ghost"
                              aria-label={t.isActive ? `Ngừng ${t.nameVi}` : `Bật ${t.nameVi}`}
                              onClick={() => void handleTogglePricingTier(t)}
                            >
                              <Power className="h-4 w-4" />
                            </Button>
                            <Button
                              size="icon"
                              variant="ghost"
                              className="text-red-600 hover:text-red-700"
                              aria-label={`Xóa ${t.nameVi}`}
                              onClick={() =>
                                setDeleteState({
                                  open: true,
                                  kind: 'pricingTier',
                                  id: t.id,
                                  name: t.nameVi,
                                })
                              }
                            >
                              <Trash2 className="h-4 w-4" />
                            </Button>
                          </>
                        )}
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <CardTitle className="text-base">Danh mục hạng & cấp chuyên môn CSYT chi tiết</CardTitle>
            <CardDescription>
              Dùng khi CSYT đăng ký và Admin xác nhận hạng cơ sở y tế.
            </CardDescription>
          </div>
          <Button
            size="sm"
            onClick={() => setCatalogDialog({ open: true, item: null })}
          >
            <Plus className="mr-1.5 h-4 w-4" />
            Thêm hạng chi tiết
          </Button>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex flex-col gap-2 sm:flex-row">
            <div className="relative flex-1">
              <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-slate-400" />
              <Input
                placeholder="Tìm theo mã hoặc tên hạng CSYT..."
                className="pl-8"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
            <Select value={filterTier} onValueChange={setFilterTier}>
              <SelectTrigger className="sm:w-56">
                <SelectValue placeholder="Lọc bậc giá" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="ALL">Tất cả bậc giá</SelectItem>
                {pricingTiers.map((t) => (
                  <SelectItem key={t.code} value={t.code}>
                    {t.nameVi}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Select
              value={filterStatus}
              onValueChange={(v) => setFilterStatus(v as 'ALL' | 'ACTIVE' | 'INACTIVE')}
            >
              <SelectTrigger className="sm:w-44">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="ALL">Tất cả trạng thái</SelectItem>
                <SelectItem value="ACTIVE">Đang dùng</SelectItem>
                <SelectItem value="INACTIVE">Ngừng áp dụng</SelectItem>
              </SelectContent>
            </Select>
          </div>

          {filteredCatalogs.length === 0 ? (
            <div className="rounded-md border border-dashed border-slate-200 py-8 text-center">
              <p className="text-sm text-slate-500">Không có hạng CSYT chi tiết phù hợp.</p>
              <Button
                variant="outline"
                size="sm"
                className="mt-3"
                onClick={() => setCatalogDialog({ open: true, item: null })}
              >
                <Plus className="mr-1.5 h-4 w-4" />
                Thêm hạng chi tiết
              </Button>
            </div>
          ) : (
            <div className="overflow-x-auto rounded-md border border-slate-200">
              <Table>
                <TableHeader className="bg-slate-50">
                  <TableRow>
                    <TableHead>Mã</TableHead>
                    <TableHead>Tên hạng (VI)</TableHead>
                    <TableHead>Cấp CMKT</TableHead>
                    <TableHead>Loại hình</TableHead>
                    <TableHead>Thuộc bậc giá</TableHead>
                    <TableHead>Trạng thái</TableHead>
                    <TableHead className="text-right">Thao tác</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredCatalogs.map((c) => (
                    <TableRow key={c.id}>
                      <TableCell className="font-medium text-xs text-slate-700">{c.code}</TableCell>
                      <TableCell className="font-medium text-slate-900">{c.nameVi}</TableCell>
                      <TableCell className="text-xs text-slate-600">
                        {labelOf(TECHNICAL_LEVELS, c.technicalLevel)}
                      </TableCell>
                      <TableCell className="text-xs text-slate-600">
                        {labelOf(FACILITY_CATEGORIES, c.facilityCategory)}
                      </TableCell>
                      <TableCell className="text-xs font-medium text-slate-800">
                        {tierNameByCode[c.pricingTier] ?? c.pricingTier}
                      </TableCell>
                      <TableCell>
                        {c.isActive ? (
                          <Badge className="border-blue-200 bg-indigo-50 text-[#0037c1] hover:bg-indigo-50">
                            Đang dùng
                          </Badge>
                        ) : (
                          <Badge variant="secondary" className="bg-slate-100 text-slate-600">
                            Ngừng áp dụng
                          </Badge>
                        )}
                      </TableCell>
                      <TableCell className="text-right">
                        <div className="inline-flex items-center gap-1">
                          <Button
                            size="icon"
                            variant="ghost"
                            aria-label={`Sửa ${c.nameVi}`}
                            onClick={() => setCatalogDialog({ open: true, item: c })}
                          >
                            <Pencil className="h-4 w-4" />
                          </Button>
                          <Button
                            size="icon"
                            variant="ghost"
                            className="text-red-600 hover:text-red-700"
                            aria-label={`Xóa ${c.nameVi}`}
                            onClick={() =>
                              setDeleteState({
                                open: true,
                                kind: 'catalog',
                                id: c.id,
                                name: c.nameVi,
                              })
                            }
                          >
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>

      <TierFormDialog
        open={tierDialog.open}
        title={tierDialog.item ? 'Cập nhật bậc giá CSYT' : 'Thêm bậc giá CSYT'}
        isEdit={Boolean(tierDialog.item)}
        fields={pricingTierFields}
        initialValues={
          tierDialog.item
            ? {
                code: tierDialog.item.code,
                nameVi: tierDialog.item.nameVi,
                sortOrder: tierDialog.item.sortOrder,
                description: tierDialog.item.description ?? '',
                isActive: tierDialog.item.isActive,
              }
            : {
                code: '',
                nameVi: '',
                sortOrder: pricingTiers.length + 1,
                description: '',
              }
        }
        isSubmitting={isSubmitting}
        onOpenChange={(open) => setTierDialog((s) => ({ ...s, open }))}
        onSubmit={handleSavePricingTier}
      />

      <TierFormDialog
        open={catalogDialog.open}
        title={catalogDialog.item ? 'Cập nhật hạng CSYT chi tiết' : 'Thêm hạng CSYT chi tiết'}
        isEdit={Boolean(catalogDialog.item)}
        fields={catalogFields}
        initialValues={
          catalogDialog.item
            ? {
                code: catalogDialog.item.code,
                nameVi: catalogDialog.item.nameVi,
                pricingTier: catalogDialog.item.pricingTier,
                hospitalGrade: catalogDialog.item.hospitalGrade,
                technicalLevel: catalogDialog.item.technicalLevel,
                facilityCategory: catalogDialog.item.facilityCategory,
                ownershipType: catalogDialog.item.ownershipType,
                sortOrder: catalogDialog.item.sortOrder,
                description: catalogDialog.item.description ?? '',
                isActive: catalogDialog.item.isActive,
              }
            : {
                code: '',
                nameVi: '',
                pricingTier: activeTierOptions[0]?.value ?? 'STANDARD_CLINIC',
                hospitalGrade: 'UNRANKED',
                technicalLevel: 'BASIC',
                facilityCategory: 'POLYCLINIC',
                ownershipType: 'ANY',
                sortOrder: catalogs.length + 1,
                description: '',
              }
        }
        isSubmitting={isSubmitting}
        onOpenChange={(open) => setCatalogDialog((s) => ({ ...s, open }))}
        onSubmit={handleSaveCatalog}
      />

      <DeleteOrDeactivateDialog
        open={deleteState.open}
        itemName={deleteState.name}
        isSubmitting={isSubmitting}
        onOpenChange={(open) => setDeleteState((s) => ({ ...s, open }))}
        onConfirm={handleConfirmDelete}
      />
    </div>
  );
}
