'use client';

import React, { useEffect, useState } from 'react';
import { Pencil, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { AdminPageNavigation } from '@/components/shared/admin-page-navigation';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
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
import {
  drugCatalogApi,
  type DrugCatalogItem,
  type DrugImportResult,
} from '@/lib/api/drug-catalog.api';
import { notifyApiError } from '@/lib/api/error-handler';

const DRUG_CATALOG_PAGE_SIZE = 10;

export function AdminDrugCatalogView() {
  const [tab, setTab] = useState<'catalog' | 'pending'>('catalog');
  const [query, setQuery] = useState('');
  const [catalogPage, setCatalogPage] = useState(1);
  const [pendingPage, setPendingPage] = useState(1);
  const [items, setItems] = useState<DrugCatalogItem[]>([]);
  const [loadingCatalog, setLoadingCatalog] = useState(false);
  const [pendingItems, setPendingItems] = useState<DrugCatalogItem[]>([]);
  const [importResult, setImportResult] = useState<DrugImportResult | null>(null);

  const [rejectingId, setRejectingId] = useState<string | null>(null);
  const [rejectReason, setRejectReason] = useState('');

  const [mergingId, setMergingId] = useState<string | null>(null);
  const [mergeQuery, setMergeQuery] = useState('');
  const [mergeCandidates, setMergeCandidates] = useState<DrugCatalogItem[]>([]);

  const [showCreateForm, setShowCreateForm] = useState(false);
  const [creating, setCreating] = useState(false);
  const [createForm, setCreateForm] = useState({
    registrationNumber: '',
    brandName: '',
    activeIngredient: '',
    strength: '',
    dosageForm: '',
    unit: '',
  });
  const [createErrors, setCreateErrors] = useState<Record<string, string>>({});

  const [editingItem, setEditingItem] = useState<DrugCatalogItem | null>(null);
  const [savingEdit, setSavingEdit] = useState(false);
  const [editForm, setEditForm] = useState({
    registrationNumber: '',
    brandName: '',
    activeIngredient: '',
    strength: '',
    dosageForm: '',
    unit: '',
  });
  const [editErrors, setEditErrors] = useState<Record<string, string>>({});

  const [deletingItem, setDeletingItem] = useState<DrugCatalogItem | null>(null);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    if (tab !== 'catalog') return;
    let active = true;
    const timer = setTimeout(() => {
      setLoadingCatalog(true);
      drugCatalogApi
        .listCatalog(query.trim())
        .then((res) => {
          if (active) {
            setItems(res);
            setCatalogPage(1);
          }
        })
        .catch((err) => {
          if (active) notifyApiError(err, 'Không tải được danh mục thuốc.');
        })
        .finally(() => {
          if (active) setLoadingCatalog(false);
        });
    }, query.trim() ? 250 : 0);

    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [tab, query]);

  useEffect(() => {
    if (tab !== 'pending') return;
    drugCatalogApi
      .listPending()
      .then((res) => {
        setPendingItems(res);
        setPendingPage(1);
      })
      .catch((err) => notifyApiError(err, 'Không tải được danh sách chờ duyệt.'));
  }, [tab]);

  const handleSearch = async () => {
    setLoadingCatalog(true);
    try {
      setItems(await drugCatalogApi.listCatalog(query.trim()));
      setCatalogPage(1);
    } catch (err) {
      notifyApiError(err, 'Không tìm được thuốc.');
    } finally {
      setLoadingCatalog(false);
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.name.toLowerCase().endsWith('.xlsx')) {
      toast.error('Chỉ nhận file Excel (.xlsx).');
      return;
    }
    try {
      const res = await drugCatalogApi.importExcel(file);
      setImportResult(res);
      toast.success(
        `Đã nhập: ${res.created} thêm mới, ${res.updated} cập nhật, ${res.errors.length} dòng lỗi.`,
      );
    } catch (err) {
      notifyApiError(err, 'Nhập file Excel thất bại.');
    }
  };

  const handleApprove = async (id: string) => {
    try {
      await drugCatalogApi.approve(id);
      setPendingItems((prev) => prev.filter((item) => item.id !== id));
      toast.success('Đã duyệt thuốc.');
    } catch (err) {
      notifyApiError(err, 'Không thể duyệt thuốc.');
    }
  };

  const handleConfirmReject = async () => {
    if (!rejectingId) return;
    if (!rejectReason.trim()) {
      toast.error('Vui lòng nhập lý do từ chối.');
      return;
    }
    try {
      await drugCatalogApi.reject(rejectingId, rejectReason.trim());
      setPendingItems((prev) => prev.filter((item) => item.id !== rejectingId));
      setRejectingId(null);
      setRejectReason('');
      toast.success('Đã từ chối thuốc.');
    } catch (err) {
      notifyApiError(err, 'Không thể từ chối thuốc.');
    }
  };

  const handleSearchMerge = async (q: string) => {
    setMergeQuery(q);
    if (!q.trim()) {
      setMergeCandidates([]);
      return;
    }
    try {
      const res = await drugCatalogApi.search(q.trim());
      setMergeCandidates(res.filter((r) => r.status === 'ACTIVE'));
    } catch {
      setMergeCandidates([]);
    }
  };

  const handleMergeSelect = async (targetId: string) => {
    if (!mergingId) return;
    try {
      await drugCatalogApi.merge(mergingId, targetId);
      setPendingItems((prev) => prev.filter((item) => item.id !== mergingId));
      setMergingId(null);
      setMergeQuery('');
      setMergeCandidates([]);
      toast.success('Đã ghép thuốc vào danh mục chuẩn.');
    } catch (err) {
      notifyApiError(err, 'Không thể ghép thuốc.');
    }
  };

  const handleCreateDrug = async () => {
    const errs: Record<string, string> = {};
    if (!createForm.brandName.trim()) errs.brandName = 'Vui lòng nhập tên thuốc.';
    if (!createForm.activeIngredient.trim()) errs.activeIngredient = 'Vui lòng nhập hoạt chất.';
    if (!createForm.strength.trim()) errs.strength = 'Vui lòng nhập hàm lượng.';
    if (!createForm.dosageForm.trim()) errs.dosageForm = 'Vui lòng nhập dạng bào chế.';
    if (!createForm.unit.trim()) errs.unit = 'Vui lòng nhập đơn vị.';
    setCreateErrors(errs);
    if (Object.keys(errs).length > 0) return;

    setCreating(true);
    try {
      const created = await drugCatalogApi.create({
        ...(createForm.registrationNumber.trim()
          ? { registrationNumber: createForm.registrationNumber.trim().toUpperCase() }
          : {}),
        brandName: createForm.brandName.trim(),
        activeIngredient: createForm.activeIngredient.trim(),
        strength: createForm.strength.trim(),
        dosageForm: createForm.dosageForm.trim(),
        unit: createForm.unit.trim(),
      });
      toast.success('Đã thêm thuốc vào danh mục.');
      setItems((prev) => [created, ...prev.filter((item) => item.id !== created.id)]);
      setShowCreateForm(false);
      setCreateForm({
        registrationNumber: '',
        brandName: '',
        activeIngredient: '',
        strength: '',
        dosageForm: '',
        unit: '',
      });
      setCreateErrors({});
    } catch (err) {
      notifyApiError(err, 'Không thể thêm thuốc.');
    } finally {
      setCreating(false);
    }
  };

  const openEditDialog = (item: DrugCatalogItem) => {
    setEditingItem(item);
    setEditForm({
      registrationNumber: item.registrationNumber ?? '',
      brandName: item.brandName,
      activeIngredient: item.activeIngredient,
      strength: item.strength,
      dosageForm: item.dosageForm,
      unit: item.unit,
    });
    setEditErrors({});
  };

  const handleSaveEdit = async () => {
    if (!editingItem) return;
    const errs: Record<string, string> = {};
    if (!editForm.brandName.trim()) errs.brandName = 'Vui lòng nhập tên thuốc.';
    if (!editForm.activeIngredient.trim()) errs.activeIngredient = 'Vui lòng nhập hoạt chất.';
    if (!editForm.strength.trim()) errs.strength = 'Vui lòng nhập hàm lượng.';
    if (!editForm.dosageForm.trim()) errs.dosageForm = 'Vui lòng nhập dạng bào chế.';
    if (!editForm.unit.trim()) errs.unit = 'Vui lòng nhập đơn vị.';
    setEditErrors(errs);
    if (Object.keys(errs).length > 0) return;

    setSavingEdit(true);
    try {
      const updated = await drugCatalogApi.update(editingItem.id, {
        registrationNumber: editForm.registrationNumber.trim()
          ? editForm.registrationNumber.trim().toUpperCase()
          : undefined,
        brandName: editForm.brandName.trim(),
        activeIngredient: editForm.activeIngredient.trim(),
        strength: editForm.strength.trim(),
        dosageForm: editForm.dosageForm.trim(),
        unit: editForm.unit.trim(),
      });
      setItems((prev) => prev.map((it) => (it.id === updated.id ? updated : it)));
      setEditingItem(null);
      toast.success('Đã cập nhật thông tin thuốc.');
    } catch (err) {
      notifyApiError(err, 'Không thể cập nhật thuốc.');
    } finally {
      setSavingEdit(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deletingItem) return;
    setDeleting(true);
    try {
      const res = await drugCatalogApi.remove(deletingItem.id);
      setItems((prev) => prev.filter((it) => it.id !== deletingItem.id));
      toast.success(
        res?.deactivated || res?.status === 'INACTIVE'
          ? 'Thuốc đã được ngừng sử dụng để bảo toàn lịch sử đơn thuốc.'
          : 'Đã xóa thuốc khỏi danh mục.',
      );
      setDeletingItem(null);
    } catch (err) {
      notifyApiError(err, 'Không thể xóa thuốc.');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="mx-auto max-w-7xl space-y-6 px-4 py-6 sm:px-6 lg:px-8">
      <div className="space-y-3">
        <h1 className="text-xl font-bold text-slate-900 sm:text-2xl">Danh mục thuốc</h1>
        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            variant={tab === 'catalog' ? 'default' : 'outline'}
            onClick={() => setTab('catalog')}
          >
            Danh mục
          </Button>
          <Button
            type="button"
            variant={tab === 'pending' ? 'default' : 'outline'}
            onClick={() => setTab('pending')}
          >
            Chờ duyệt
          </Button>
        </div>
      </div>

      {tab === 'catalog' && (
        <Card className="min-w-0 overflow-hidden rounded-2xl border-slate-200 p-4 sm:p-6 space-y-4 shadow-sm">
          <div className="flex flex-wrap items-center gap-3">
            <Input
              placeholder="Tìm tên thuốc, hoạt chất, số GPLH..."
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  void handleSearch();
                }
              }}
              className="w-full sm:max-w-sm"
            />
            <Button type="button" variant="outline" onClick={() => void handleSearch()}>
              Tìm kiếm
            </Button>
            <Label className="inline-flex cursor-pointer items-center gap-2 rounded-md border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-900 hover:bg-slate-50">
              <span>Nhập Excel</span>
              <input
                type="file"
                aria-label="Chọn file Excel"
                accept=".xlsx"
                className="sr-only"
                onChange={(e) => void handleFileChange(e)}
              />
            </Label>
            <Button
              type="button"
              onClick={() => {
                setShowCreateForm((prev) => !prev);
                setCreateErrors({});
              }}
            >
              Thêm thuốc
            </Button>
          </div>

          {showCreateForm && (
            <div className="rounded-lg border border-slate-200 bg-slate-50 p-4 space-y-3">
              <p className="text-sm font-bold text-slate-900">Thêm thuốc vào danh mục</p>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                <div className="space-y-1">
                  <Label htmlFor="admin-drug-reg" className="text-xs">
                    Số GPLH
                  </Label>
                  <Input
                    id="admin-drug-reg"
                    value={createForm.registrationNumber}
                    onChange={(e) =>
                      setCreateForm((prev) => ({
                        ...prev,
                        registrationNumber: e.target.value,
                      }))
                    }
                    placeholder="VD-12345-20"
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="admin-drug-name" className="text-xs">
                    Tên thuốc *
                  </Label>
                  <Input
                    id="admin-drug-name"
                    aria-invalid={Boolean(createErrors.brandName)}
                    value={createForm.brandName}
                    onChange={(e) =>
                      setCreateForm((prev) => ({ ...prev, brandName: e.target.value }))
                    }
                  />
                  {createErrors.brandName && (
                    <p role="alert" className="text-xs text-rose-600">
                      {createErrors.brandName}
                    </p>
                  )}
                </div>
                <div className="space-y-1">
                  <Label htmlFor="admin-drug-ing" className="text-xs">
                    Hoạt chất *
                  </Label>
                  <Input
                    id="admin-drug-ing"
                    aria-invalid={Boolean(createErrors.activeIngredient)}
                    value={createForm.activeIngredient}
                    onChange={(e) =>
                      setCreateForm((prev) => ({
                        ...prev,
                        activeIngredient: e.target.value,
                      }))
                    }
                  />
                  {createErrors.activeIngredient && (
                    <p role="alert" className="text-xs text-rose-600">
                      {createErrors.activeIngredient}
                    </p>
                  )}
                </div>
                <div className="space-y-1">
                  <Label htmlFor="admin-drug-str" className="text-xs">
                    Hàm lượng *
                  </Label>
                  <Input
                    id="admin-drug-str"
                    aria-invalid={Boolean(createErrors.strength)}
                    value={createForm.strength}
                    onChange={(e) =>
                      setCreateForm((prev) => ({ ...prev, strength: e.target.value }))
                    }
                  />
                  {createErrors.strength && (
                    <p role="alert" className="text-xs text-rose-600">
                      {createErrors.strength}
                    </p>
                  )}
                </div>
                <div className="space-y-1">
                  <Label htmlFor="admin-drug-form" className="text-xs">
                    Dạng bào chế *
                  </Label>
                  <Input
                    id="admin-drug-form"
                    aria-invalid={Boolean(createErrors.dosageForm)}
                    value={createForm.dosageForm}
                    onChange={(e) =>
                      setCreateForm((prev) => ({ ...prev, dosageForm: e.target.value }))
                    }
                  />
                  {createErrors.dosageForm && (
                    <p role="alert" className="text-xs text-rose-600">
                      {createErrors.dosageForm}
                    </p>
                  )}
                </div>
                <div className="space-y-1">
                  <Label htmlFor="admin-drug-unit" className="text-xs">
                    Đơn vị *
                  </Label>
                  <Input
                    id="admin-drug-unit"
                    aria-invalid={Boolean(createErrors.unit)}
                    value={createForm.unit}
                    onChange={(e) =>
                      setCreateForm((prev) => ({ ...prev, unit: e.target.value }))
                    }
                  />
                  {createErrors.unit && (
                    <p role="alert" className="text-xs text-rose-600">
                      {createErrors.unit}
                    </p>
                  )}
                </div>
              </div>
              <div className="flex justify-end gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    setShowCreateForm(false);
                    setCreateErrors({});
                  }}
                >
                  Hủy
                </Button>
                <Button
                  type="button"
                  size="sm"
                  disabled={creating}
                  onClick={() => void handleCreateDrug()}
                >
                  Lưu thuốc
                </Button>
              </div>
            </div>
          )}

          {importResult && importResult.errors.length > 0 && (
            <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 space-y-2">
              <p className="text-xs font-bold text-amber-900">
                Các dòng lỗi khi nhập Excel
              </p>
              <table className="w-full text-xs text-left">
                <thead>
                  <tr>
                    <th className="py-1 pr-3">Dòng</th>
                    <th className="py-1">Lý do</th>
                  </tr>
                </thead>
                <tbody>
                  {importResult.errors.map((err, idx) => (
                    <tr key={idx}>
                      <td className="py-1 pr-3">{err.row}</td>
                      <td className="py-1">{err.message}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {loadingCatalog && items.length === 0 ? (
            <p className="text-sm text-slate-500">Đang tải danh mục thuốc...</p>
          ) : items.length === 0 ? (
            <p className="text-sm text-slate-500">Không tìm thấy thuốc phù hợp.</p>
          ) : (
            (() => {
              const totalCatalogPages = Math.max(1, Math.ceil(items.length / DRUG_CATALOG_PAGE_SIZE));
              const safeCatalogPage = Math.min(catalogPage, totalCatalogPages);
              const pagedItems = items.slice(
                (safeCatalogPage - 1) * DRUG_CATALOG_PAGE_SIZE,
                safeCatalogPage * DRUG_CATALOG_PAGE_SIZE,
              );
              return (
                <>
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs text-left border-t border-slate-200">
                      <thead>
                        <tr className="border-b border-slate-200 text-slate-500">
                          <th className="py-2 pr-3 whitespace-nowrap">Số GPLH</th>
                          <th className="py-2 pr-3 whitespace-nowrap">Tên thuốc</th>
                          <th className="py-2 pr-3 whitespace-nowrap">Hoạt chất</th>
                          <th className="py-2 pr-3 whitespace-nowrap">Hàm lượng</th>
                          <th className="py-2 pr-3 whitespace-nowrap">Dạng bào chế</th>
                          <th className="py-2 pr-3 whitespace-nowrap">Trạng thái</th>
                          <th className="py-2 whitespace-nowrap text-right">Thao tác</th>
                        </tr>
                      </thead>
                      <tbody>
                        {pagedItems.map((item) => (
                          <tr key={item.id} className="border-b border-slate-100">
                            <td className="py-2 pr-3 whitespace-nowrap">{item.registrationNumber || '—'}</td>
                            <td className="py-2 pr-3 font-medium">{item.brandName}</td>
                            <td className="py-2 pr-3">{item.activeIngredient}</td>
                            <td className="py-2 pr-3">{item.strength}</td>
                            <td className="py-2 pr-3">{item.dosageForm}</td>
                            <td className="py-2 pr-3 whitespace-nowrap">{item.status}</td>
                            <td className="py-2 whitespace-nowrap text-right">
                              <div className="inline-flex items-center justify-end gap-1.5">
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="outline"
                                  onClick={() => openEditDialog(item)}
                                  className="h-7 gap-1 px-2 text-xs"
                                >
                                  <Pencil className="h-3 w-3" aria-hidden="true" />
                                  <span>Sửa</span>
                                </Button>
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="outline"
                                  onClick={() => setDeletingItem(item)}
                                  className="h-7 gap-1 border-rose-200 px-2 text-xs text-rose-700 hover:bg-rose-50 hover:text-rose-800"
                                >
                                  <Trash2 className="h-3 w-3" aria-hidden="true" />
                                  <span>Xóa</span>
                                </Button>
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  <div className="border-t border-slate-100">
                    <AdminPageNavigation
                      page={safeCatalogPage}
                      total={items.length}
                      limit={DRUG_CATALOG_PAGE_SIZE}
                      onPage={setCatalogPage}
                    />
                  </div>
                </>
              );
            })()
          )}
        </Card>
      )}

      {tab === 'pending' && (
        <Card className="min-w-0 overflow-hidden rounded-2xl border-slate-200 p-4 sm:p-6 space-y-3 shadow-sm">
          {pendingItems.length === 0 ? (
            <p className="text-sm text-slate-500">Không có thuốc nào đang chờ duyệt.</p>
          ) : (
            (() => {
              const totalPendingPages = Math.max(
                1,
                Math.ceil(pendingItems.length / DRUG_CATALOG_PAGE_SIZE),
              );
              const safePendingPage = Math.min(pendingPage, totalPendingPages);
              const pagedPending = pendingItems.slice(
                (safePendingPage - 1) * DRUG_CATALOG_PAGE_SIZE,
                safePendingPage * DRUG_CATALOG_PAGE_SIZE,
              );
              return (
                <>
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs text-left">
                      <thead>
                        <tr className="border-b border-slate-200 text-slate-500">
                          <th className="py-2 pr-3">Tên thuốc</th>
                          <th className="py-2 pr-3">Hoạt chất</th>
                          <th className="py-2 pr-3">Hàm lượng</th>
                          <th className="py-2">Thao tác</th>
                        </tr>
                      </thead>
                      <tbody>
                        {pagedPending.map((item) => (
                          <tr key={item.id} className="border-b border-slate-100">
                            <td className="py-2 pr-3 font-medium">{item.brandName}</td>
                            <td className="py-2 pr-3">{item.activeIngredient}</td>
                            <td className="py-2 pr-3">{item.strength}</td>
                            <td className="py-2 flex flex-wrap gap-2">
                              <Button
                                type="button"
                                size="sm"
                                onClick={() => void handleApprove(item.id)}
                              >
                                Duyệt
                              </Button>
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                onClick={() => setMergingId(item.id)}
                              >
                                Ghép vào…
                              </Button>
                              <Button
                                type="button"
                                size="sm"
                                variant="destructive"
                                onClick={() => setRejectingId(item.id)}
                              >
                                Từ chối
                              </Button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  <div className="border-t border-slate-100">
                    <AdminPageNavigation
                      page={safePendingPage}
                      total={pendingItems.length}
                      limit={DRUG_CATALOG_PAGE_SIZE}
                      onPage={setPendingPage}
                    />
                  </div>
                </>
              );
            })()
          )}

          {mergingId && (
            <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 space-y-2">
              <Label htmlFor="merge-search" className="text-xs font-semibold">
                Tìm thuốc ACTIVE để ghép vào
              </Label>
              <Input
                id="merge-search"
                value={mergeQuery}
                onChange={(e) => void handleSearchMerge(e.target.value)}
                placeholder="Nhập tên thuốc chuẩn..."
              />
              {mergeCandidates.map((cand) => (
                <button
                  key={cand.id}
                  type="button"
                  className="block w-full rounded px-2 py-1 text-left text-xs hover:bg-white"
                  onClick={() => void handleMergeSelect(cand.id)}
                >
                  {cand.brandName} ({cand.strength})
                </button>
              ))}
            </div>
          )}

          {rejectingId && (
            <div className="rounded-lg border border-rose-200 bg-rose-50 p-3 space-y-2">
              <Label htmlFor="reject-reason" className="text-xs font-semibold">
                Lý do từ chối
              </Label>
              <Input
                id="reject-reason"
                value={rejectReason}
                onChange={(e) => setRejectReason(e.target.value)}
                placeholder="Nhập lý do từ chối..."
              />
              <div className="flex gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant="destructive"
                  onClick={() => void handleConfirmReject()}
                >
                  Xác nhận từ chối
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    setRejectingId(null);
                    setRejectReason('');
                  }}
                >
                  Hủy
                </Button>
              </div>
            </div>
          )}
        </Card>
      )}

      <Dialog
        open={editingItem !== null}
        onOpenChange={(open) => {
          if (!open && !savingEdit) setEditingItem(null);
        }}
      >
        <DialogContent className="sm:max-w-xl">
          <DialogHeader>
            <DialogTitle>Chỉnh sửa thông tin thuốc</DialogTitle>
            <DialogDescription>
              Cập nhật thông tin thuốc trong danh mục chuẩn.
            </DialogDescription>
          </DialogHeader>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="space-y-1">
              <Label htmlFor="edit-drug-reg" className="text-xs">Số GPLH</Label>
              <Input
                id="edit-drug-reg"
                value={editForm.registrationNumber}
                onChange={(e) => setEditForm((prev) => ({ ...prev, registrationNumber: e.target.value }))}
                placeholder="VD-12345-20"
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="edit-drug-name" className="text-xs">Tên thuốc *</Label>
              <Input
                id="edit-drug-name"
                aria-invalid={Boolean(editErrors.brandName)}
                value={editForm.brandName}
                onChange={(e) => setEditForm((prev) => ({ ...prev, brandName: e.target.value }))}
              />
              {editErrors.brandName && (
                <p role="alert" className="text-xs text-rose-600">{editErrors.brandName}</p>
              )}
            </div>
            <div className="space-y-1">
              <Label htmlFor="edit-drug-ing" className="text-xs">Hoạt chất *</Label>
              <Input
                id="edit-drug-ing"
                aria-invalid={Boolean(editErrors.activeIngredient)}
                value={editForm.activeIngredient}
                onChange={(e) => setEditForm((prev) => ({ ...prev, activeIngredient: e.target.value }))}
              />
              {editErrors.activeIngredient && (
                <p role="alert" className="text-xs text-rose-600">{editErrors.activeIngredient}</p>
              )}
            </div>
            <div className="space-y-1">
              <Label htmlFor="edit-drug-str" className="text-xs">Hàm lượng *</Label>
              <Input
                id="edit-drug-str"
                aria-invalid={Boolean(editErrors.strength)}
                value={editForm.strength}
                onChange={(e) => setEditForm((prev) => ({ ...prev, strength: e.target.value }))}
              />
              {editErrors.strength && (
                <p role="alert" className="text-xs text-rose-600">{editErrors.strength}</p>
              )}
            </div>
            <div className="space-y-1">
              <Label htmlFor="edit-drug-form" className="text-xs">Dạng bào chế *</Label>
              <Input
                id="edit-drug-form"
                aria-invalid={Boolean(editErrors.dosageForm)}
                value={editForm.dosageForm}
                onChange={(e) => setEditForm((prev) => ({ ...prev, dosageForm: e.target.value }))}
              />
              {editErrors.dosageForm && (
                <p role="alert" className="text-xs text-rose-600">{editErrors.dosageForm}</p>
              )}
            </div>
            <div className="space-y-1">
              <Label htmlFor="edit-drug-unit" className="text-xs">Đơn vị *</Label>
              <Input
                id="edit-drug-unit"
                aria-invalid={Boolean(editErrors.unit)}
                value={editForm.unit}
                onChange={(e) => setEditForm((prev) => ({ ...prev, unit: e.target.value }))}
              />
              {editErrors.unit && (
                <p role="alert" className="text-xs text-rose-600">{editErrors.unit}</p>
              )}
            </div>
          </div>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              disabled={savingEdit}
              onClick={() => setEditingItem(null)}
            >
              Hủy
            </Button>
            <Button
              type="button"
              disabled={savingEdit}
              onClick={() => void handleSaveEdit()}
            >
              {savingEdit ? 'Đang lưu…' : 'Lưu thay đổi'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog
        open={deletingItem !== null}
        onOpenChange={(open) => {
          if (!open && !deleting) setDeletingItem(null);
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Xóa thuốc khỏi danh mục</DialogTitle>
            <DialogDescription>
              Bạn có chắc muốn xóa thuốc <strong>{deletingItem?.brandName}</strong> ({deletingItem?.strength})?
              Nếu thuốc đã từng xuất hiện trong đơn thuốc, hệ thống sẽ chuyển sang ngừng sử dụng để bảo toàn lịch sử.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              disabled={deleting}
              onClick={() => setDeletingItem(null)}
            >
              Hủy
            </Button>
            <Button
              type="button"
              variant="destructive"
              disabled={deleting}
              onClick={() => void handleConfirmDelete()}
            >
              {deleting ? 'Đang xóa…' : 'Xác nhận xóa'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
