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
import { Skeleton } from '@/components/ui/skeleton';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  extractErrorMessage,
  tierCatalogsApi,
  type DoctorClinicalTierCatalogItem,
  type DoctorGroupMappedCatalogItem,
  type DoctorPricingGroupItem,
} from '@/lib/api';
import { DeleteOrDeactivateDialog } from './delete-or-deactivate-dialog';
import { TierFormDialog, type TierFormFieldConfig } from './tier-form-dialog';

type DoctorSubCatalogKind = 'degree' | 'academicTitle' | 'clinicalTier';

const CLINICAL_TIER_ENUM_OPTIONS = [
  { value: 'JUNIOR', label: 'JUNIOR (Cơ bản)' },
  { value: 'STANDARD', label: 'STANDARD (Tiêu chuẩn)' },
  { value: 'SENIOR', label: 'SENIOR (Chuyên gia)' },
];

export function DoctorTiersCrudTab({ onMutated }: { onMutated?: () => void }) {
  const [groups, setGroups] = useState<DoctorPricingGroupItem[]>([]);
  const [degrees, setDegrees] = useState<DoctorGroupMappedCatalogItem[]>([]);
  const [academicTitles, setAcademicTitles] = useState<DoctorGroupMappedCatalogItem[]>([]);
  const [clinicalTiers, setClinicalTiers] = useState<DoctorClinicalTierCatalogItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const [subTab, setSubTab] = useState<DoctorSubCatalogKind>('degree');
  const [search, setSearch] = useState('');

  const [groupDialog, setGroupDialog] = useState<{
    open: boolean;
    item: DoctorPricingGroupItem | null;
  }>({ open: false, item: null });

  const [subDialog, setSubDialog] = useState<{
    open: boolean;
    kind: DoctorSubCatalogKind;
    item: DoctorGroupMappedCatalogItem | DoctorClinicalTierCatalogItem | null;
  }>({ open: false, kind: 'degree', item: null });

  const [deleteState, setDeleteState] = useState<{
    open: boolean;
    kind: 'group' | DoctorSubCatalogKind;
    id: string;
    name: string;
  }>({ open: false, kind: 'group', id: '', name: '' });

  const load = useCallback(async () => {
    setIsLoading(true);
    try {
      const [groupsRes, degreesRes, titlesRes, clinicalRes] = await Promise.all([
        tierCatalogsApi.doctorPricingGroups.list(false),
        tierCatalogsApi.doctorDegrees.list(false),
        tierCatalogsApi.doctorAcademicTitles.list(false),
        tierCatalogsApi.doctorClinicalTiers.list(false),
      ]);
      setGroups(groupsRes);
      setDegrees(degreesRes);
      setAcademicTitles(titlesRes);
      setClinicalTiers(clinicalRes);
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Không thể tải danh mục phân hạng bác sĩ.'));
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const activeGroupOptions = useMemo(
    () => groups.filter((g) => g.isActive).map((g) => ({ value: g.code, label: g.nameVi })),
    [groups],
  );

  const groupNameByCode = useMemo(
    () => Object.fromEntries(groups.map((g) => [g.code, g.nameVi])),
    [groups],
  );

  const filterList = <T extends { code: string; nameVi: string }>(items: T[]) => {
    const q = search.trim().toLowerCase();
    if (!q) return items;
    return items.filter(
      (i) => i.code.toLowerCase().includes(q) || i.nameVi.toLowerCase().includes(q),
    );
  };

  const groupFields: TierFormFieldConfig[] = useMemo(() => {
    const base: TierFormFieldConfig[] = [
      {
        key: 'code',
        label: 'Mã nhóm giá',
        type: 'text',
        required: true,
        disabledOnEdit: true,
        placeholder: 'VD: GROUP_4',
      },
      { key: 'nameVi', label: 'Tên hiển thị', type: 'text', required: true },
      {
        key: 'rankOrder',
        label: 'Cấp bậc (rankOrder)',
        type: 'number',
        required: true,
      },
      { key: 'sortOrder', label: 'Thứ tự hiển thị', type: 'number', required: true },
      { key: 'description', label: 'Mô tả', type: 'textarea' },
    ];
    if (groupDialog.item && !groupDialog.item.isBase) {
      base.push({ key: 'isActive', label: 'Đang áp dụng', type: 'switch' });
    }
    return base;
  }, [groupDialog.item]);

  const subFields: TierFormFieldConfig[] = useMemo(() => {
    const base: TierFormFieldConfig[] = [
      {
        key: 'code',
        label: 'Mã danh mục',
        type: 'text',
        required: true,
        disabledOnEdit: true,
        placeholder: subDialog.kind === 'degree' ? 'VD: CKIII' : 'VD: GS_TS',
      },
      { key: 'nameVi', label: 'Tên đầy đủ (VI)', type: 'text', required: true },
      { key: 'shortName', label: 'Tên rút gọn', type: 'text', placeholder: 'VD: ThS.BS' },
    ];
    if (subDialog.kind === 'clinicalTier') {
      base.push({
        key: 'clinicalTier',
        label: 'Mức lâm sàng chuẩn',
        type: 'select',
        required: true,
        disabledOnEdit: true,
        options: CLINICAL_TIER_ENUM_OPTIONS,
      });
    } else {
      base.push({
        key: 'priceGroup',
        label: 'Thuộc nhóm giá bác sĩ',
        type: 'select',
        required: true,
        options: activeGroupOptions,
      });
    }
    base.push(
      { key: 'sortOrder', label: 'Thứ tự', type: 'number', required: true },
      { key: 'description', label: 'Mô tả', type: 'textarea' },
    );
    if (subDialog.item) {
      base.push({ key: 'isActive', label: 'Đang áp dụng', type: 'switch' });
    }
    return base;
  }, [activeGroupOptions, subDialog.item, subDialog.kind]);

  const handleSaveGroup = async (values: Record<string, string | number | boolean>) => {
    setIsSubmitting(true);
    try {
      if (groupDialog.item) {
        await tierCatalogsApi.doctorPricingGroups.update(groupDialog.item.id, {
          nameVi: String(values.nameVi).trim(),
          rankOrder: Number(values.rankOrder),
          sortOrder: Number(values.sortOrder),
          description: String(values.description ?? '').trim(),
          ...(groupDialog.item.isBase ? {} : { isActive: Boolean(values.isActive) }),
        });
        toast.success('Đã cập nhật nhóm giá bác sĩ.');
      } else {
        await tierCatalogsApi.doctorPricingGroups.create({
          code: String(values.code).trim(),
          nameVi: String(values.nameVi).trim(),
          rankOrder: Number(values.rankOrder),
          sortOrder: Number(values.sortOrder),
          description: String(values.description ?? '').trim() || undefined,
        });
        toast.success('Đã thêm nhóm giá bác sĩ mới. Nhớ cập nhật phụ thu ở Tab Bảng phụ thu.');
      }
      setGroupDialog({ open: false, item: null });
      await load();
      onMutated?.();
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Không thể lưu nhóm giá bác sĩ.'));
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSaveSub = async (values: Record<string, string | number | boolean>) => {
    setIsSubmitting(true);
    try {
      const common = {
        nameVi: String(values.nameVi).trim(),
        shortName: String(values.shortName ?? '').trim() || undefined,
        sortOrder: Number(values.sortOrder),
        description: String(values.description ?? '').trim() || undefined,
      };
      if (subDialog.kind === 'degree') {
        if (subDialog.item) {
          await tierCatalogsApi.doctorDegrees.update(subDialog.item.id, {
            ...common,
            priceGroup: String(values.priceGroup),
            isActive: Boolean(values.isActive),
          });
        } else {
          await tierCatalogsApi.doctorDegrees.create({
            ...common,
            code: String(values.code).trim(),
            priceGroup: String(values.priceGroup),
          });
        }
      } else if (subDialog.kind === 'academicTitle') {
        if (subDialog.item) {
          await tierCatalogsApi.doctorAcademicTitles.update(subDialog.item.id, {
            ...common,
            priceGroup: String(values.priceGroup),
            isActive: Boolean(values.isActive),
          });
        } else {
          await tierCatalogsApi.doctorAcademicTitles.create({
            ...common,
            code: String(values.code).trim(),
            priceGroup: String(values.priceGroup),
          });
        }
      } else {
        if (subDialog.item) {
          await tierCatalogsApi.doctorClinicalTiers.update(subDialog.item.id, {
            ...common,
            isActive: Boolean(values.isActive),
          });
        } else {
          await tierCatalogsApi.doctorClinicalTiers.create({
            ...common,
            code: String(values.code).trim(),
            clinicalTier: String(values.clinicalTier) as 'JUNIOR' | 'STANDARD' | 'SENIOR',
          });
        }
      }
      toast.success(subDialog.item ? 'Đã cập nhật danh mục.' : 'Đã thêm vào danh mục.');
      setSubDialog((s) => ({ ...s, open: false, item: null }));
      await load();
      onMutated?.();
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Không thể lưu danh mục bác sĩ.'));
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleToggleGroup = async (item: DoctorPricingGroupItem) => {
    try {
      await tierCatalogsApi.doctorPricingGroups.update(item.id, { isActive: !item.isActive });
      toast.success(item.isActive ? 'Đã ngừng áp dụng nhóm giá.' : 'Đã kích hoạt lại nhóm giá.');
      await load();
      onMutated?.();
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Không thể đổi trạng thái nhóm giá.'));
    }
  };

  const handleConfirmDelete = async () => {
    setIsSubmitting(true);
    try {
      let res;
      if (deleteState.kind === 'group') {
        res = await tierCatalogsApi.doctorPricingGroups.remove(deleteState.id);
      } else if (deleteState.kind === 'degree') {
        res = await tierCatalogsApi.doctorDegrees.remove(deleteState.id);
      } else if (deleteState.kind === 'academicTitle') {
        res = await tierCatalogsApi.doctorAcademicTitles.remove(deleteState.id);
      } else {
        res = await tierCatalogsApi.doctorClinicalTiers.remove(deleteState.id);
      }
      toast.success(
        res.deactivated
          ? (res.message ?? 'Đã chuyển sang trạng thái Ngừng áp dụng.')
          : 'Đã xóa khỏi danh mục.',
      );
      setDeleteState({ open: false, kind: 'group', id: '', name: '' });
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

  const renderMappedTable = (
    kind: 'degree' | 'academicTitle',
    rows: DoctorGroupMappedCatalogItem[],
  ) => (
    <div className="overflow-x-auto rounded-md border border-slate-200">
      <Table>
        <TableHeader className="bg-slate-50">
          <TableRow>
            <TableHead>Mã</TableHead>
            <TableHead>Tên đầy đủ</TableHead>
            <TableHead>Tên rút gọn</TableHead>
            <TableHead>Thuộc nhóm giá BS</TableHead>
            <TableHead>Trạng thái</TableHead>
            <TableHead className="text-right">Thao tác</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((item) => (
            <TableRow key={item.id}>
              <TableCell className="font-medium text-xs text-slate-700">{item.code}</TableCell>
              <TableCell className="font-medium text-slate-900">{item.nameVi}</TableCell>
              <TableCell className="text-xs text-slate-600">{item.shortName ?? '—'}</TableCell>
              <TableCell className="text-xs font-medium text-slate-800">
                {groupNameByCode[item.priceGroup] ?? item.priceGroup}
              </TableCell>
              <TableCell>
                {item.isActive ? (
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
                    aria-label={`Sửa ${item.nameVi}`}
                    onClick={() => setSubDialog({ open: true, kind, item })}
                  >
                    <Pencil className="h-4 w-4" />
                  </Button>
                  <Button
                    size="icon"
                    variant="ghost"
                    className="text-red-600 hover:text-red-700"
                    aria-label={`Xóa ${item.nameVi}`}
                    onClick={() =>
                      setDeleteState({ open: true, kind, id: item.id, name: item.nameVi })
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
  );

  const subInitialValues = (): Record<string, string | number | boolean> => {
    const item = subDialog.item;
    if (!item) {
      return {
        code: '',
        nameVi: '',
        shortName: '',
        priceGroup: activeGroupOptions[0]?.value ?? 'BASIC',
        clinicalTier: 'STANDARD',
        sortOrder: 1,
        description: '',
      };
    }
    if ('clinicalTier' in item) {
      return {
        code: item.code,
        nameVi: item.nameVi,
        shortName: item.shortName ?? '',
        clinicalTier: item.clinicalTier,
        sortOrder: item.sortOrder,
        description: item.description ?? '',
        isActive: item.isActive,
      };
    }
    return {
      code: item.code,
      nameVi: item.nameVi,
      shortName: item.shortName ?? '',
      priceGroup: item.priceGroup,
      sortOrder: item.sortOrder,
      description: item.description ?? '',
      isActive: item.isActive,
    };
  };

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <CardTitle className="text-base">Nhóm giá trình độ bác sĩ</CardTitle>
            <CardDescription>
              Cấp bậc (rankOrder) quyết định thứ tự so sánh khi gia đình lọc và ghép bác sĩ.
            </CardDescription>
          </div>
          <Button size="sm" onClick={() => setGroupDialog({ open: true, item: null })}>
            <Plus className="mr-1.5 h-4 w-4" />
            Thêm nhóm giá BS
          </Button>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto rounded-md border border-slate-200">
            <Table>
              <TableHeader className="bg-slate-50">
                <TableRow>
                  <TableHead>Mã</TableHead>
                  <TableHead>Tên hiển thị</TableHead>
                  <TableHead className="w-28 text-center">Cấp bậc</TableHead>
                  <TableHead className="w-36">Trạng thái</TableHead>
                  <TableHead className="w-40 text-right">Thao tác</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {groups.map((g) => (
                  <TableRow key={g.id}>
                    <TableCell className="font-medium text-xs text-slate-700">{g.code}</TableCell>
                    <TableCell className="font-medium text-slate-900">
                      {g.nameVi}
                      {g.isBase && (
                        <Badge variant="outline" className="ml-2 text-[11px] font-normal">
                          Mức cơ bản
                        </Badge>
                      )}
                    </TableCell>
                    <TableCell className="text-center font-medium">Bậc {g.rankOrder}</TableCell>
                    <TableCell>
                      {g.isActive ? (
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
                          aria-label={`Sửa ${g.nameVi}`}
                          onClick={() => setGroupDialog({ open: true, item: g })}
                        >
                          <Pencil className="h-4 w-4" />
                        </Button>
                        {!g.isBase && (
                          <>
                            <Button
                              size="icon"
                              variant="ghost"
                              aria-label={g.isActive ? `Ngừng ${g.nameVi}` : `Bật ${g.nameVi}`}
                              onClick={() => void handleToggleGroup(g)}
                            >
                              <Power className="h-4 w-4" />
                            </Button>
                            <Button
                              size="icon"
                              variant="ghost"
                              className="text-red-600 hover:text-red-700"
                              aria-label={`Xóa ${g.nameVi}`}
                              onClick={() =>
                                setDeleteState({
                                  open: true,
                                  kind: 'group',
                                  id: g.id,
                                  name: g.nameVi,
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
            <CardTitle className="text-base">Danh mục học vị, học hàm & hạng lâm sàng</CardTitle>
            <CardDescription>
              Ánh xạ từng văn bằng của bác sĩ vào nhóm giá tương ứng.
            </CardDescription>
          </div>
          <Button
            size="sm"
            onClick={() => setSubDialog({ open: true, kind: subTab, item: null })}
          >
            <Plus className="mr-1.5 h-4 w-4" />
            Thêm danh mục
          </Button>
        </CardHeader>
        <CardContent className="space-y-4">
          <Tabs
            value={subTab}
            onValueChange={(v) => setSubTab(v as DoctorSubCatalogKind)}
          >
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <TabsList>
                <TabsTrigger value="degree">Học vị ({degrees.length})</TabsTrigger>
                <TabsTrigger value="academicTitle">
                  Học hàm ({academicTitles.length})
                </TabsTrigger>
                <TabsTrigger value="clinicalTier">
                  Hạng lâm sàng ({clinicalTiers.length})
                </TabsTrigger>
              </TabsList>
              <div className="relative sm:w-64">
                <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-slate-400" />
                <Input
                  placeholder="Tìm theo mã hoặc tên..."
                  className="pl-8"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                />
              </div>
            </div>

            <TabsContent value="degree" className="mt-4">
              {renderMappedTable('degree', filterList(degrees))}
            </TabsContent>
            <TabsContent value="academicTitle" className="mt-4">
              {renderMappedTable('academicTitle', filterList(academicTitles))}
            </TabsContent>
            <TabsContent value="clinicalTier" className="mt-4">
              <div className="overflow-x-auto rounded-md border border-slate-200">
                <Table>
                  <TableHeader className="bg-slate-50">
                    <TableRow>
                      <TableHead>Mã</TableHead>
                      <TableHead>Mức chuẩn</TableHead>
                      <TableHead>Tên hiển thị</TableHead>
                      <TableHead>Tên rút gọn</TableHead>
                      <TableHead>Trạng thái</TableHead>
                      <TableHead className="text-right">Thao tác</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filterList(clinicalTiers).map((c) => (
                      <TableRow key={c.id}>
                        <TableCell className="font-medium text-xs text-slate-700">{c.code}</TableCell>
                        <TableCell className="text-xs text-slate-600">{c.clinicalTier}</TableCell>
                        <TableCell className="font-medium text-slate-900">{c.nameVi}</TableCell>
                        <TableCell className="text-xs text-slate-600">
                          {c.shortName ?? '—'}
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
                              onClick={() =>
                                setSubDialog({ open: true, kind: 'clinicalTier', item: c })
                              }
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
                                  kind: 'clinicalTier',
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
            </TabsContent>
          </Tabs>
        </CardContent>
      </Card>

      <TierFormDialog
        open={groupDialog.open}
        title={groupDialog.item ? 'Cập nhật nhóm giá bác sĩ' : 'Thêm nhóm giá bác sĩ'}
        isEdit={Boolean(groupDialog.item)}
        fields={groupFields}
        initialValues={
          groupDialog.item
            ? {
                code: groupDialog.item.code,
                nameVi: groupDialog.item.nameVi,
                rankOrder: groupDialog.item.rankOrder,
                sortOrder: groupDialog.item.sortOrder,
                description: groupDialog.item.description ?? '',
                isActive: groupDialog.item.isActive,
              }
            : {
                code: '',
                nameVi: '',
                rankOrder: groups.length + 1,
                sortOrder: groups.length + 1,
                description: '',
              }
        }
        isSubmitting={isSubmitting}
        onOpenChange={(open) => setGroupDialog((s) => ({ ...s, open }))}
        onSubmit={handleSaveGroup}
      />

      <TierFormDialog
        open={subDialog.open}
        title={subDialog.item ? 'Cập nhật danh mục bác sĩ' : 'Thêm danh mục bác sĩ'}
        isEdit={Boolean(subDialog.item)}
        fields={subFields}
        initialValues={subInitialValues()}
        isSubmitting={isSubmitting}
        onOpenChange={(open) => setSubDialog((s) => ({ ...s, open }))}
        onSubmit={handleSaveSub}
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
