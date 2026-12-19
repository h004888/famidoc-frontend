'use client';

import React, { useMemo, useState } from 'react';
import { toast } from 'sonner';
import { AlertCircle, Download, FileCheck2, UserPlus, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  doctorsApi,
  type BulkDoctorNormalizedRowDto,
  type BulkImportDoctorsPreviewResponse,
  type ConfirmBulkImportDoctorsResponse,
} from '@/lib/api/doctors.api';
import { extractErrorMessage } from '@/lib/api';

interface FacilityDoctorExcelImportModalProps {
  isOpen: boolean;
  onClose: () => void;
  onImported: () => void | Promise<void>;
}

type ModalStep = 'upload' | 'preview' | 'result';
type PreviewTab = 'valid' | 'existing' | 'invalid';

export function FacilityDoctorExcelImportModal({
  isOpen,
  onClose,
  onImported,
}: FacilityDoctorExcelImportModalProps) {
  const [step, setStep] = useState<ModalStep>('upload');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [isDownloadingTemplate, setIsDownloadingTemplate] = useState(false);
  const [isPreviewing, setIsPreviewing] = useState(false);
  const [isConfirming, setIsConfirming] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [previewData, setPreviewData] =
    useState<BulkImportDoctorsPreviewResponse | null>(null);
  const [activeTab, setActiveTab] = useState<PreviewTab>('valid');
  const [selectedRows, setSelectedRows] = useState<number[]>([]);
  const [confirmResult, setConfirmResult] =
    useState<ConfirmBulkImportDoctorsResponse | null>(null);

  const resetModalState = () => {
    setStep('upload');
    setSelectedFile(null);
    setErrorMsg(null);
    setPreviewData(null);
    setActiveTab('valid');
    setSelectedRows([]);
    setConfirmResult(null);
  };

  const handleClose = () => {
    if (isPreviewing || isConfirming) return;
    resetModalState();
    onClose();
  };

  const handleDownloadTemplate = async () => {
    setIsDownloadingTemplate(true);
    try {
      const blob = await doctorsApi.downloadDoctorImportTemplate();
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = 'mau-import-bac-si-famidoc.xlsx';
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      URL.revokeObjectURL(url);
      toast.success('Đã tải file Excel mẫu thành công.');
    } catch (err) {
      toast.error(
        extractErrorMessage(err, 'Không thể tải file Excel mẫu. Vui lòng thử lại.')
      );
    } finally {
      setIsDownloadingTemplate(false);
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0] ?? null;
    setErrorMsg(null);
    setSelectedFile(file);
  };

  const handlePreview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedFile) {
      setErrorMsg('Vui lòng chọn file Excel (.xlsx) trước khi kiểm tra.');
      return;
    }

    setIsPreviewing(true);
    setErrorMsg(null);
    try {
      const preview = await doctorsApi.previewDoctorsExcelImport(selectedFile);
      setPreviewData(preview);
      const maxBatch = preview.summary.maxConfirmBatch || 30;
      const defaultSelected = preview.validRows
        .slice(0, maxBatch)
        .map((r) => r.rowNumber);
      setSelectedRows(defaultSelected);

      if (preview.validRows.length > 0) {
        setActiveTab('valid');
      } else if (preview.invalidRows.length > 0) {
        setActiveTab('invalid');
      } else {
        setActiveTab('existing');
      }

      setStep('preview');
    } catch (err) {
      const msg = extractErrorMessage(
        err,
        'Không thể đọc và kiểm tra file Excel. Vui lòng kiểm tra lại định dạng tệp.'
      );
      setErrorMsg(msg);
      toast.error(msg);
    } finally {
      setIsPreviewing(false);
    }
  };

  const maxConfirmBatch = previewData?.summary.maxConfirmBatch ?? 30;
  const selectedRowSet = useMemo(() => new Set(selectedRows), [selectedRows]);

  const toggleRowSelection = (rowNumber: number) => {
    if (selectedRowSet.has(rowNumber)) {
      setSelectedRows((prev) => prev.filter((n) => n !== rowNumber));
      return;
    }
    if (selectedRows.length >= maxConfirmBatch) {
      toast.warning(
        `Mỗi lượt xác nhận chỉ được chọn tối đa ${maxConfirmBatch} bác sĩ mới.`
      );
      return;
    }
    setSelectedRows((prev) => [...prev, rowNumber]);
  };

  const handleSelectFirstBatch = () => {
    if (!previewData) return;
    setSelectedRows(
      previewData.validRows.slice(0, maxConfirmBatch).map((r) => r.rowNumber)
    );
  };

  const handleClearSelection = () => {
    setSelectedRows([]);
  };

  const selectedValidDoctors: BulkDoctorNormalizedRowDto[] = useMemo(() => {
    if (!previewData) return [];
    return previewData.validRows.filter((r) => selectedRowSet.has(r.rowNumber));
  }, [previewData, selectedRowSet]);

  const handleConfirmImport = async () => {
    if (selectedValidDoctors.length === 0) return;

    setIsConfirming(true);
    setErrorMsg(null);
    try {
      const result = await doctorsApi.confirmDoctorsBulkImport(
        selectedValidDoctors.map((row) => ({
          rowNumber: row.rowNumber,
          doctorName: row.doctorName,
          email: row.email,
          phone: row.phone,
          specialty: row.specialty,
          ...(row.academicTitle ? { academicTitle: row.academicTitle } : {}),
          experienceYears: row.experienceYears,
          ...(row.bio ? { bio: row.bio } : {}),
        }))
      );
      setConfirmResult(result);
      setStep('result');
      if (result.summary.createdCount > 0) {
        if (result.summary.mailFailedCount > 0) {
          toast.warning(
            `Đã tạo ${result.summary.createdCount} tài khoản bác sĩ, nhưng có ${result.summary.mailFailedCount} tài khoản gửi email thất bại.`
          );
        } else {
          toast.success(
            `Đã khởi tạo thành công ${result.summary.createdCount} tài khoản bác sĩ.`
          );
        }
        await onImported();
      } else {
        toast.warning('Không có tài khoản bác sĩ mới nào được khởi tạo.');
      }
    } catch (err) {
      const msg = extractErrorMessage(
        err,
        'Không thể xác nhận import hàng loạt. Vui lòng thử lại.'
      );
      setErrorMsg(msg);
      toast.error(msg);
    } finally {
      setIsConfirming(false);
    }
  };

  return (
    <Dialog
      open={isOpen}
      onOpenChange={(open) => {
        if (!open) handleClose();
      }}
    >
      <DialogContent
        showCloseButton={false}
        className="flex max-h-[90vh] w-full max-w-4xl sm:max-w-4xl flex-col gap-0 overflow-hidden rounded-xl border border-border bg-background p-0 shadow-2xl"
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-border px-6 py-4 shrink-0">
          <div className="space-y-1">
            <DialogTitle className="text-base font-bold text-foreground sm:text-lg">
              Import danh sách Bác sĩ từ Excel
            </DialogTitle>
            <DialogDescription className="text-xs text-muted-foreground">
              Hỗ trợ đọc tối đa 100 dòng/tệp • Tự động bỏ qua bác sĩ đã có tại CSYT • Tạo tối đa 30 bác sĩ mới/lượt
            </DialogDescription>
            <div className="flex flex-wrap items-center gap-2 pt-1 text-xs">
              {(
                [
                  ['upload', '1. Tải & Chọn file'],
                  ['preview', '2. Xem trước'],
                  ['result', '3. Kết quả'],
                ] as const
              ).map(([s, label]) => (
                <span
                  key={s}
                  className={`rounded-full px-2.5 py-0.5 font-semibold ${
                    step === s
                      ? 'bg-primary text-primary-foreground'
                      : 'bg-muted text-muted-foreground'
                  }`}
                >
                  {label}
                </span>
              ))}
            </div>
          </div>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={handleClose}
            aria-label="Đóng hộp thoại import Excel"
            className="size-10 sm:size-8 text-muted-foreground hover:text-foreground"
          >
            <X className="size-4" />
          </Button>
        </div>

        {/* Body */}
        <div className="p-6 overflow-y-auto space-y-4 flex-1">
          {errorMsg && (
            <div
              role="alert"
              className="p-3 bg-destructive-subtle border border-destructive/20 rounded-lg text-destructive text-xs flex items-start gap-2"
            >
              <AlertCircle className="size-4 shrink-0 mt-0.5" />
              <p className="leading-relaxed font-medium">{errorMsg}</p>
            </div>
          )}

          {step === 'upload' && (
            <form onSubmit={handlePreview} className="space-y-4">
              <div className="p-4 rounded-xl border border-primary/20 bg-primary-soft/60 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="space-y-1">
                  <p className="text-sm font-semibold text-foreground">
                    Bước 1: Tải file Excel mẫu chuẩn của FamiDoc
                  </p>
                  <p className="text-xs text-muted-foreground">
                    File mẫu có sẵn cột SĐT định dạng Text, danh sách chọn Chuyên khoa và Học hàm / Học vị theo danh mục hệ thống, kèm sheet hướng dẫn chi tiết. Vui lòng tải lại file mẫu mới nếu đang dùng file cũ.
                  </p>
                </div>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => void handleDownloadTemplate()}
                  disabled={isDownloadingTemplate}
                  className="gap-1.5 text-xs font-semibold text-primary shrink-0"
                >
                  <Download className="size-4" />
                  <span>
                    {isDownloadingTemplate
                      ? 'Đang tải...'
                      : 'Tải file mẫu (.xlsx)'}
                  </span>
                </Button>
              </div>

              <div className="p-5 rounded-xl border-2 border-dashed border-border bg-surface-subtle space-y-3">
                <label
                  htmlFor="doctor-excel-file-input"
                  className="block text-sm font-semibold text-foreground"
                >
                  Bước 2: Chọn file danh sách bác sĩ (.xlsx, tối đa 2MB)
                </label>
                <input
                  id="doctor-excel-file-input"
                  type="file"
                  accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
                  onChange={handleFileChange}
                  className="block w-full text-xs text-muted-foreground file:mr-3 file:py-2 file:px-4 file:rounded-md file:border-0 file:text-xs file:font-semibold file:bg-primary file:text-primary-foreground hover:file:bg-primary/90 cursor-pointer"
                />
                {selectedFile && (
                  <p className="text-xs text-muted-foreground">
                    Đã chọn: <strong className="text-foreground">{selectedFile.name}</strong> (
                    {(selectedFile.size / 1024).toFixed(1)} KB)
                  </p>
                )}
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-border">
                <Button
                  type="button"
                  variant="outline"
                  onClick={handleClose}
                  className="text-xs font-semibold"
                >
                  Hủy bỏ
                </Button>
                <Button
                  type="submit"
                  disabled={!selectedFile || isPreviewing}
                  className="gap-1.5 text-xs font-semibold"
                >
                  <FileCheck2 className="size-4" />
                  <span>
                    {isPreviewing
                      ? 'Đang kiểm tra dữ liệu...'
                      : 'Kiểm tra & Xem trước'}
                  </span>
                </Button>
              </div>
            </form>
          )}

          {step === 'preview' && previewData && (
            <div className="space-y-4">
              {/* Summary Strip */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                <div className="p-3 rounded-md border border-border bg-surface-subtle">
                  <p className="text-xs text-muted-foreground font-medium">
                    Tổng dòng đọc
                  </p>
                  <p className="text-lg font-bold text-foreground tabular-nums">
                    {previewData.summary.totalReadRows}
                  </p>
                </div>
                <div className="p-3 rounded-md border border-success/20 bg-success-subtle">
                  <p className="text-xs text-success font-medium">
                    Mới &amp; Hợp lệ
                  </p>
                  <p className="text-lg font-bold text-success tabular-nums">
                    {previewData.summary.validCount}
                  </p>
                </div>
                <div className="p-3 rounded-md border border-primary/20 bg-primary-soft">
                  <p className="text-xs text-primary font-medium">
                    Đã có tại CSYT (Bỏ qua)
                  </p>
                  <p className="text-lg font-bold text-primary tabular-nums">
                    {previewData.summary.existingSkippedCount}
                  </p>
                </div>
                <div className="p-3 rounded-md border border-destructive/20 bg-destructive-subtle">
                  <p className="text-xs text-destructive font-medium">
                    Lỗi / Xung đột
                  </p>
                  <p className="text-lg font-bold text-destructive tabular-nums">
                    {previewData.summary.invalidCount}
                  </p>
                </div>
              </div>

              {/* Tabs */}
              <div
                role="tablist"
                aria-label="Phân loại dòng Excel"
                className="flex flex-wrap items-center gap-2 border-b border-border pb-2"
              >
                <Button
                  type="button"
                  role="tab"
                  size="sm"
                  aria-selected={activeTab === 'valid'}
                  variant={activeTab === 'valid' ? 'default' : 'outline'}
                  onClick={() => setActiveTab('valid')}
                  className="text-xs font-semibold"
                >
                  Mới hợp lệ ({previewData.validRows.length})
                </Button>
                <Button
                  type="button"
                  role="tab"
                  size="sm"
                  aria-selected={activeTab === 'existing'}
                  variant={activeTab === 'existing' ? 'default' : 'outline'}
                  onClick={() => setActiveTab('existing')}
                  className="text-xs font-semibold"
                >
                  Đã có tại CSYT ({previewData.existingRows.length})
                </Button>
                <Button
                  type="button"
                  role="tab"
                  size="sm"
                  aria-selected={activeTab === 'invalid'}
                  variant={activeTab === 'invalid' ? 'destructive' : 'outline'}
                  onClick={() => setActiveTab('invalid')}
                  className="text-xs font-semibold"
                >
                  Lỗi cần sửa ({previewData.invalidRows.length})
                </Button>
              </div>

              {activeTab === 'valid' && (
                <div className="space-y-3">
                  {previewData.validRows.length > maxConfirmBatch && (
                    <div className="p-3 rounded-md border border-warning/30 bg-warning-subtle text-warning-text text-xs">
                      File có <strong>{previewData.validRows.length}</strong> bác sĩ mới hợp lệ. Mỗi lượt xác nhận tạo tối đa{' '}
                      <strong>{maxConfirmBatch}</strong> bác sĩ — hệ thống đã chọn sẵn {maxConfirmBatch} bác sĩ đầu tiên.
                    </div>
                  )}

                  {previewData.validRows.length > 0 ? (
                    <>
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                        <span className="text-muted-foreground">
                          Đang chọn <strong>{selectedRows.length}</strong> / tối đa {maxConfirmBatch} bác sĩ mới
                        </span>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={handleSelectFirstBatch}
                            className="px-2.5 py-1 rounded-md border border-border bg-background hover:bg-surface-subtle text-foreground font-medium cursor-pointer"
                          >
                            Chọn {Math.min(maxConfirmBatch, previewData.validRows.length)} dòng đầu
                          </button>
                          <button
                            type="button"
                            onClick={handleClearSelection}
                            className="px-2.5 py-1 rounded-md border border-border bg-background hover:bg-surface-subtle text-muted-foreground font-medium cursor-pointer"
                          >
                            Bỏ chọn tất cả
                          </button>
                        </div>
                      </div>

                      <div className="border border-border rounded-xl overflow-x-auto max-h-64 overflow-y-auto">
                        <table className="w-full text-left border-collapse text-xs">
                          <thead className="bg-surface-subtle text-foreground font-semibold sticky top-0">
                            <tr>
                              <th className="px-3 py-2.5 text-left border-b border-r border-border w-10">Chọn</th>
                              <th className="px-3 py-2.5 text-left border-b border-r border-border">Dòng</th>
                              <th className="px-3 py-2.5 text-left border-b border-r border-border">Họ và tên</th>
                              <th className="px-3 py-2.5 text-left border-b border-r border-border">Email</th>
                              <th className="px-3 py-2.5 text-left border-b border-r border-border">Số điện thoại</th>
                              <th className="px-3 py-2.5 text-left border-b border-r border-border">Chuyên khoa</th>
                              <th className="px-3 py-2.5 text-left border-b border-border">Học vị / KN</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-border">
                            {previewData.validRows.map((row) => (
                              <tr key={row.rowNumber} className="hover:bg-surface-subtle/80">
                                <td className="px-3 py-2.5 text-left border-r border-border">
                                  <input
                                    type="checkbox"
                                    aria-label={`Chọn dòng ${row.rowNumber} - ${row.doctorName}`}
                                    checked={selectedRowSet.has(row.rowNumber)}
                                    onChange={() => toggleRowSelection(row.rowNumber)}
                                    className="rounded border-border-strong cursor-pointer"
                                  />
                                </td>
                                <td className="px-3 py-2.5 text-left border-r border-border tabular-nums text-muted-foreground">#{row.rowNumber}</td>
                                <td className="px-3 py-2.5 text-left border-r border-border font-semibold text-foreground">{row.doctorName}</td>
                                <td className="px-3 py-2.5 text-left border-r border-border text-foreground">{row.email}</td>
                                <td className="px-3 py-2.5 text-left border-r border-border tabular-nums text-foreground">{row.phone}</td>
                                <td className="px-3 py-2.5 text-left border-r border-border text-foreground">{row.specialty}</td>
                                <td className="px-3 py-2.5 text-left text-muted-foreground">
                                  {row.academicTitle ? `${row.academicTitle} • ` : ''}
                                  {row.experienceYears} năm
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </>
                  ) : (
                    <p className="text-xs text-muted-foreground py-4 text-center">
                      Không có dòng bác sĩ mới hợp lệ nào trong file này.
                    </p>
                  )}
                </div>
              )}

              {activeTab === 'existing' && (
                <div className="space-y-2.5">
                  <div className="p-3 rounded-xl border border-primary/20 bg-primary-soft text-primary text-xs">
                    Các bác sĩ dưới đây đã có tài khoản trực thuộc cơ sở y tế của bạn (trùng cả Email và SĐT), hệ thống sẽ tự động bỏ qua an toàn.
                  </div>
                  {previewData.existingRows.length > 0 ? (
                    <div className="border border-border rounded-xl overflow-x-auto max-h-64 overflow-y-auto">
                      <table className="w-full text-left border-collapse text-xs">
                        <thead className="bg-surface-subtle text-foreground font-semibold sticky top-0">
                          <tr>
                            <th className="px-3 py-2.5 text-left border-b border-r border-border">Dòng</th>
                            <th className="px-3 py-2.5 text-left border-b border-r border-border">Họ tên</th>
                            <th className="px-3 py-2.5 text-left border-b border-r border-border">Email</th>
                            <th className="px-3 py-2.5 text-left border-b border-r border-border">Số điện thoại</th>
                            <th className="px-3 py-2.5 text-left border-b border-border">Trạng thái hiện hữu</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-border">
                          {previewData.existingRows.map((row) => (
                            <tr key={row.rowNumber}>
                              <td className="px-3 py-2.5 text-left border-r border-border tabular-nums text-muted-foreground">#{row.rowNumber}</td>
                              <td className="px-3 py-2.5 text-left border-r border-border font-medium text-foreground">{row.existingDoctorName}</td>
                              <td className="px-3 py-2.5 text-left border-r border-border text-foreground">{row.email}</td>
                              <td className="px-3 py-2.5 text-left border-r border-border tabular-nums text-foreground">{row.phone}</td>
                              <td className="px-3 py-2.5 text-left text-primary font-medium">
                                Đã tồn tại ({row.existingOnboardingStatus}) • Bỏ qua
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  ) : (
                    <p className="text-xs text-muted-foreground py-4 text-center">
                      Không có dòng bác sĩ nào trùng với nhân sự sẵn có của CSYT.
                    </p>
                  )}
                </div>
              )}

              {activeTab === 'invalid' && (
                <div className="space-y-2.5">
                  <div className="p-3 rounded-xl border border-destructive/20 bg-destructive-subtle text-destructive text-xs">
                    Các dòng dưới đây có dữ liệu không hợp lệ hoặc xung đột tài khoản. Bạn có thể bỏ qua để import các dòng hợp lệ, hoặc sửa file rồi kiểm tra lại.
                  </div>
                  {previewData.invalidRows.length > 0 ? (
                    <div className="border border-border rounded-xl overflow-x-auto max-h-64 overflow-y-auto">
                      <table className="w-full text-left border-collapse text-xs">
                        <thead className="bg-surface-subtle text-foreground font-semibold sticky top-0">
                          <tr>
                            <th className="px-3 py-2.5 text-left border-b border-r border-border">Dòng</th>
                            <th className="px-3 py-2.5 text-left border-b border-r border-border">Dữ liệu đọc được</th>
                            <th className="px-3 py-2.5 text-left border-b border-border">Nguyên nhân lỗi</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-border">
                          {previewData.invalidRows.map((row) => (
                            <tr key={row.rowNumber} className="bg-destructive-subtle/30">
                              <td className="px-3 py-2.5 text-left border-r border-border tabular-nums font-semibold text-destructive">
                                #{row.rowNumber}
                              </td>
                              <td className="px-3 py-2.5 text-left border-r border-border text-foreground">
                                <div className="font-medium text-foreground">
                                  {row.raw.doctorName || '(Trống tên)'}
                                </div>
                                <div className="text-xs text-muted-foreground">
                                  {row.raw.email || '(Trống email)'} • {row.raw.phone || '(Trống SĐT)'}
                                </div>
                              </td>
                              <td className="px-3 py-2.5 text-left text-destructive">
                                <ul className="list-disc pl-4 space-y-0.5">
                                  {row.errors.map((errText, idx) => (
                                    <li key={idx}>{errText}</li>
                                  ))}
                                </ul>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  ) : (
                    <p className="text-xs text-muted-foreground py-4 text-center">
                      Không có dòng nào bị lỗi.
                    </p>
                  )}
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-border">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => {
                    setErrorMsg(null);
                    setSelectedFile(null);
                    setStep('upload');
                  }}
                  disabled={isConfirming}
                  className="text-xs font-semibold"
                >
                  Chọn file khác
                </Button>
                <Button
                  type="button"
                  disabled={selectedValidDoctors.length === 0 || isConfirming}
                  onClick={() => void handleConfirmImport()}
                  className="gap-1.5 text-xs font-semibold"
                >
                  <UserPlus className="size-4" />
                  <span>
                    {isConfirming
                      ? 'Đang khởi tạo tài khoản...'
                      : `Xác nhận tạo ${selectedValidDoctors.length} bác sĩ`}
                  </span>
                </Button>
              </div>
            </div>
          )}

          {step === 'result' && confirmResult && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                <div className="p-3 rounded-md border border-border bg-surface-subtle">
                  <p className="text-xs text-muted-foreground font-medium">Đã chọn tạo</p>
                  <p className="text-lg font-bold text-foreground tabular-nums">
                    {confirmResult.summary.requestedCount}
                  </p>
                </div>
                <div className="p-3 rounded-md border border-success/20 bg-success-subtle">
                  <p className="text-xs text-success font-medium">Tạo thành công</p>
                  <p className="text-lg font-bold text-success tabular-nums">
                    {confirmResult.summary.createdCount}
                  </p>
                </div>
                <div className="p-3 rounded-md border border-primary/20 bg-primary-soft">
                  <p className="text-xs text-primary font-medium">Đã gửi email</p>
                  <p className="text-lg font-bold text-primary tabular-nums">
                    {confirmResult.summary.mailSentCount}
                  </p>
                </div>
                <div className="p-3 rounded-md border border-destructive/20 bg-destructive-subtle">
                  <p className="text-xs text-destructive font-medium">Thất bại</p>
                  <p className="text-lg font-bold text-destructive tabular-nums">
                    {confirmResult.summary.failedCount}
                  </p>
                </div>
              </div>

              {confirmResult.summary.mailFailedCount > 0 && (
                <div className="p-3 rounded-md border border-warning/30 bg-warning-subtle text-warning-text text-xs">
                  Có <strong>{confirmResult.summary.mailFailedCount}</strong> tài khoản đã tạo thành công nhưng gửi email thông tin đăng nhập thất bại. Vui lòng kiểm tra cấu hình gửi mail hoặc thông báo bác sĩ dùng chức năng quên mật khẩu để kích hoạt.
                </div>
              )}

              {confirmResult.createdDoctors.length > 0 && (
                <div className="border border-border rounded-xl overflow-x-auto max-h-56 overflow-y-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead className="bg-surface-subtle text-foreground font-semibold sticky top-0">
                      <tr>
                        <th className="px-3 py-2.5 text-left border-b border-r border-border">Bác sĩ</th>
                        <th className="px-3 py-2.5 text-left border-b border-r border-border">Email</th>
                        <th className="px-3 py-2.5 text-left border-b border-border">Gửi email mời</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      {confirmResult.createdDoctors.map((item) => (
                        <tr key={item.doctor.id}>
                          <td className="px-3 py-2.5 text-left border-r border-border font-semibold text-foreground">
                            {item.doctor.doctorName}
                          </td>
                          <td className="px-3 py-2.5 text-left border-r border-border text-muted-foreground">{item.doctor.email || '—'}</td>
                          <td className="px-3 py-2.5 text-left">
                            {item.mailSent ? (
                              <span className="text-success font-semibold">Đã gửi</span>
                            ) : (
                              <span className="text-warning-text font-semibold">
                                {item.mailWarning || 'Gửi mail lỗi'}
                              </span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              {confirmResult.failedRows.length > 0 && (
                <div className="p-3 rounded-md border border-destructive/20 bg-destructive-subtle text-destructive text-xs space-y-1">
                  <p className="font-semibold">Các dòng không thể tạo lúc xác nhận:</p>
                  <ul className="list-disc pl-4 space-y-0.5">
                    {confirmResult.failedRows.map((row, idx) => (
                      <li key={idx}>
                        Dòng #{row.rowNumber ?? '?'} ({row.doctorName} - {row.email}): {row.reason}
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              <div className="flex items-center justify-end pt-2 border-t border-border">
                <Button
                  type="button"
                  onClick={handleClose}
                  className="text-xs font-semibold"
                >
                  Hoàn tất
                </Button>
              </div>
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
