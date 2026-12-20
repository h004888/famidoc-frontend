'use client';

import React, { useState, useEffect, useCallback, useMemo } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import {
  facilitiesApi,
  type AdminFacilityItem,
  type FacilityLegalDocumentItem,
  type FacilityTierCatalogItem,
} from '@/lib/api/facilities.api';
import { adminApi } from '@/lib/api/admin.api';
import { useVietQrBanks } from '@/hooks/use-vietqr-banks';
import {
  contractsApi,
  normalizeStaffingContract,
  type StaffingContractItem,
} from '@/lib/api/contracts.api';
import { unwrapApiEnvelope } from '@/lib/api/envelope';
import { extractErrorMessage } from '@/lib/api';
import {
  buildVietQrQuickLinkUrl,
  resolveBankByInput,
  resolveVietQrBankId,
} from '@/lib/vietqr';
import { DashboardPageShell, VietQrPreviewCard } from '@/components/shared';
import { FacilityTierAdminCard } from '@/features/pricing-tiers';
import { ProfileAvatar } from '@/components/shared/profile-avatar';
import {
  FACILITY_STATUS_META,
  formatFacilityDate,
  formatFacilityDateTime,
  getFacilityStatusMeta,
} from './facility-status-meta';
import {
  AccountStatusDialog,
  ApproveLegalConfirmDialog,
  CreateB2bContractDialog,
  RejectLegalDialog,
} from './facility-detail-modals';

interface AdminFacilityDetailViewProps {
  facilityId: string;
}

type FacilityTabKey = 'LEGAL_CONTACT' | 'BANK' | 'CONTRACTS' | 'TIMELINE_TECH';

function getContractSortWeight(contract: StaffingContractItem): number {
  if (contract.rawStatus === 'REVISION_REQUESTED' || contract.rawStatus === 'PENDING_ADMIN_SIGNATURE') {
    return 0;
  }
  if (contract.status === 'ACTIVE') return 1;
  if (contract.status === 'TERMINATED') return 3;
  return 2;
}

export function AdminFacilityDetailView({ facilityId }: AdminFacilityDetailViewProps) {
  const router = useRouter();
  const [facility, setFacility] = useState<AdminFacilityItem | null>(null);
  const [legalDocs, setLegalDocs] = useState<{
    operating: FacilityLegalDocumentItem[];
    business: FacilityLegalDocumentItem[];
  }>({ operating: [], business: [] });
  const [isLoading, setIsLoading] = useState(true);
  const [tierOptions, setTierOptions] = useState<FacilityTierCatalogItem[]>([]);
  const [isUpdatingTier, setIsUpdatingTier] = useState(false);
  const [activeTab, setActiveTab] = useState<FacilityTabKey>('LEGAL_CONTACT');
  const [isActionLoading, setIsActionLoading] = useState(false);
  const [loadError, setLoadError] = useState<string>();
  const { banks } = useVietQrBanks();

  const resolvedFacilityBank = useMemo(
    () =>
      facility
        ? resolveBankByInput(banks, {
            bankBin: facility.bankBin,
            bankCode: facility.bankCode,
            bankName: facility.bankName,
          })
        : undefined,
    [banks, facility],
  );

  const facilityBankQrUrl = useMemo(() => {
    if (!facility?.bankAccount) return null;
    const bankId = resolveVietQrBankId(banks, {
      bankBin: facility.bankBin || resolvedFacilityBank?.bin,
      bankCode: facility.bankCode || resolvedFacilityBank?.code,
      bankName: facility.bankName,
    });
    return buildVietQrQuickLinkUrl({
      bankId,
      accountNumber: facility.bankAccount,
      accountName: facility.bankAccountHolder,
      template: 'compact2',
    });
  }, [banks, facility, resolvedFacilityBank]);

  const [staffingContracts, setStaffingContracts] = useState<StaffingContractItem[]>([]);
  const [isContractsLoading, setIsContractsLoading] = useState(false);

  const sortedContracts = useMemo(
    () =>
      [...staffingContracts].sort(
        (a, b) => getContractSortWeight(a) - getContractSortWeight(b),
      ),
    [staffingContracts],
  );

  const [showCreateContractModal, setShowCreateContractModal] = useState(false);
  const [facilityShare, setFacilityShare] = useState<number>(85);
  const [platformShare, setPlatformShare] = useState<number>(15);
  useEffect(() => {
    let active = true;
    adminApi
      .revenueConfig()
      .then((config) => {
        if (!active) return;
        setFacilityShare(config.facilityRevenueRate);
        setPlatformShare(config.platformCommissionRate);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, []);

  const [validFrom, setValidFrom] = useState<string>(() => new Date().toISOString().slice(0, 10));
  const [validTo, setValidTo] = useState<string>(
    () => new Date(Date.now() + 365 * 24 * 3600 * 1000).toISOString().slice(0, 10),
  );
  const [contractTerms, setContractTerms] = useState<string>('');
  const [isCreatingContract, setIsCreatingContract] = useState(false);

  const [showApproveModal, setShowApproveModal] = useState(false);
  const [approveLegalError, setApproveLegalError] = useState<string | null>(null);
  const [showRejectModal, setShowRejectModal] = useState(false);
  const [rejectReason, setRejectReason] = useState('');

  const [accountStatusDialog, setAccountStatusDialog] = useState<{
    mode: 'SUSPEND' | 'RESTORE';
    reason: string;
  } | null>(null);

  const [signedPdfPreviewUrl, setSignedPdfPreviewUrl] = useState<string | null>(null);
  const [isLoadingSignedPdf, setIsLoadingSignedPdf] = useState(false);
  const [signedPdfError, setSignedPdfError] = useState<string | null>(null);

  const loadSignedPdfPreview = useCallback(async (contractId: string) => {
    setIsLoadingSignedPdf(true);
    setSignedPdfError(null);
    try {
      const url = await contractsApi.fetchStaffingSignedPdfBlobUrl(contractId);
      setSignedPdfPreviewUrl((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return url;
      });
    } catch (error) {
      setSignedPdfError(
        extractErrorMessage(error, 'Không thể tải bản PDF hợp đồng đã ký.'),
      );
    } finally {
      setIsLoadingSignedPdf(false);
    }
  }, []);

  const handleOpenSignedContract = async (contractId: string) => {
    try {
      const url = await contractsApi.fetchStaffingSignedPdfBlobUrl(contractId);
      window.open(url, '_blank', 'noopener,noreferrer');
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
    } catch (error) {
      toast.error(extractErrorMessage(error, 'Không thể mở hợp đồng đã ký.'));
    }
  };

  const fetchStaffingContracts = useCallback(async () => {
    setIsContractsLoading(true);
    try {
      const res = await contractsApi.getStaffingContracts({ facilityId });
      setStaffingContracts(res && Array.isArray(res.data) ? res.data : []);
    } catch (err) {
      console.warn('Lỗi tải hợp đồng B2B của CSYT:', err);
      setStaffingContracts([]);
    } finally {
      setIsContractsLoading(false);
    }
  }, [facilityId]);

  useEffect(() => {
    let isMounted = true;
    async function loadData() {
      setIsLoading(true);
      setLoadError(undefined);
      try {
        const data = await facilitiesApi.getAdminFacilityDetail(facilityId);
        if (isMounted) {
          setFacility(data || null);
          void fetchStaffingContracts();
          void facilitiesApi
            .getAdminLegalDocuments(facilityId)
            .then((docs) => {
              if (isMounted) setLegalDocs(docs);
            })
            .catch(() => undefined);
        }
      } catch (err) {
        if (isMounted) {
          setFacility(null);
          setLoadError(extractErrorMessage(err, 'Không thể tải hồ sơ CSYT.'));
        }
      } finally {
        if (isMounted) setIsLoading(false);
      }
    }
    loadData();
    if (typeof facilitiesApi.getFacilityTiers === 'function') {
      void facilitiesApi
        .getFacilityTiers()
        .then((tiers) => {
          if (isMounted) setTierOptions(tiers);
        })
        .catch(() => undefined);
    }
    return () => {
      isMounted = false;
    };
  }, [facilityId, fetchStaffingContracts]);

  const handleChangeFacilityTier = async (facilityTierId: string) => {
    if (!facility) return;
    setIsUpdatingTier(true);
    try {
      await facilitiesApi.setFacilityTier(facility.id, {
        facilityTierId,
        verified: true,
      });
      const updated = await facilitiesApi.getAdminFacilityDetail(facility.id);
      if (updated) setFacility(updated);
      toast.success('Đã cập nhật phân hạng cơ sở y tế.');
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Không thể cập nhật phân hạng cơ sở y tế.'));
    } finally {
      setIsUpdatingTier(false);
    }
  };

  const handleVerifyLegal = async () => {
    if (!facility) return;
    setIsActionLoading(true);
    setApproveLegalError(null);
    try {
      const rawRes = await facilitiesApi.verifyLegal(facility.id, {
        approved: true,
        verified: true,
      });
      const verifiedData =
        unwrapApiEnvelope<Partial<AdminFacilityItem>>(rawRes) ?? rawRes;

      setFacility((prev) =>
        prev
          ? {
              ...prev,
              onboardingStatus: 'ACTIVE',
              status: 'ACTIVE',
              legalRejectionReason: null,
              updatedAt: new Date().toISOString(),
            }
          : null,
      );
      setShowApproveModal(false);
      void fetchStaffingContracts();

      if (verifiedData?.autoB2bContractWarning) {
        toast.warning(verifiedData.autoB2bContractWarning);
      } else if (verifiedData?.autoB2bContractSent) {
        toast.success(
          `Đã duyệt hồ sơ pháp lý và tự động gửi Hợp đồng B2B cho CSYT "${facility.facilityName}" ký.`,
        );
      } else {
        toast.success(
          `Thẩm định pháp lý thành công! CSYT "${facility.facilityName}" đã được duyệt hồ sơ pháp lý.`,
        );
      }
    } catch (err) {
      const message = extractErrorMessage(err, 'Không thể hậu kiểm pháp lý.');
      setApproveLegalError(message);
      toast.error(message);
    } finally {
      setIsActionLoading(false);
    }
  };

  const handleReject = async () => {
    if (!facility || !rejectReason.trim()) return;
    setIsActionLoading(true);
    const reason = rejectReason.trim();
    try {
      await facilitiesApi.verifyLegal(facility.id, {
        approved: false,
        rejectionReason: reason,
      });
      setFacility((prev) =>
        prev
          ? {
              ...prev,
              onboardingStatus: 'REJECTED',
              legalRejectionReason: reason,
              updatedAt: new Date().toISOString(),
            }
          : null,
      );
      toast.success('Đã gửi thông báo từ chối / yêu cầu bổ sung hồ sơ tới cơ sở y tế.');
      setRejectReason('');
      setShowRejectModal(false);
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Không thể từ chối hồ sơ.'));
    } finally {
      setIsActionLoading(false);
    }
  };

  const handleAccountStatusChange = async () => {
    if (!facility || !accountStatusDialog) return;
    if (!facility.userId) {
      toast.error('Không tìm thấy mã tài khoản Cổng thông tin để cập nhật trạng thái.');
      return;
    }
    const reason = accountStatusDialog.reason.trim();
    if (reason.length < 5) return;

    const targetStatus = accountStatusDialog.mode === 'SUSPEND' ? 'SUSPENDED' : 'ACTIVE';
    setIsActionLoading(true);
    try {
      await adminApi.changeUserStatus(facility.userId, targetStatus, reason);
      const nowIso = new Date().toISOString();
      setFacility((prev) =>
        prev
          ? {
              ...prev,
              onboardingStatus: targetStatus,
              status: targetStatus,
              suspensionReason: targetStatus === 'SUSPENDED' ? reason : null,
              suspendedAt: targetStatus === 'SUSPENDED' ? nowIso : null,
              updatedAt: nowIso,
            }
          : null,
      );
      toast.success(
        targetStatus === 'SUSPENDED'
          ? `Đã tạm ngưng hoạt động cơ sở "${facility.facilityName}".`
          : `Đã mở lại hoạt động cơ sở "${facility.facilityName}".`,
      );
      setAccountStatusDialog(null);
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Không thể cập nhật trạng thái hoạt động cơ sở.'));
    } finally {
      setIsActionLoading(false);
    }
  };

  const handleOpenLegalDocument = async (docType: 'operating' | 'business' = 'operating') => {
    if (!facility) return;
    try {
      const url = await facilitiesApi.fetchLegalDocumentBlobUrl(facility.id, docType);
      window.open(url, '_blank', 'noopener,noreferrer');
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Không thể tải bản scan hồ sơ pháp lý.'));
    }
  };

  const handleOpenLegalDocumentById = async (doc: FacilityLegalDocumentItem) => {
    try {
      const url = await facilitiesApi.fetchLegalDocumentBlobUrlFromPath(doc.fileUrl);
      window.open(url, '_blank', 'noopener,noreferrer');
      window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Không thể tải bản scan hồ sơ pháp lý.'));
    }
  };

  const handleCreateAndSendContract = async () => {
    if (!facility) return;
    if (facility.onboardingStatus !== 'ACTIVE' && facility.status !== 'ACTIVE') {
      toast.error('Cơ sở Y tế cần được duyệt hồ sơ pháp lý sang trạng thái Đang hoạt động trước khi khởi tạo hợp đồng B2B.');
      return;
    }
    if (facilityShare + platformShare !== 100) {
      toast.error('Tổng tỷ lệ phân chia doanh thu của CSYT và Nền tảng phải bằng đúng 100%.');
      return;
    }

    setIsCreatingContract(true);
    try {
      const res = await contractsApi.createStaffingContract({
        facilityId: facility.id,
        platformCommissionRate: platformShare,
        facilityRevenueRate: facilityShare,
        platformSharePercent: platformShare,
        facilitySharePercent: facilityShare,
        startDate: validFrom,
        endDate: validTo,
        ...(contractTerms.trim() ? { contractTerms: contractTerms.trim() } : {}),
      });

      const rawCreated = unwrapApiEnvelope<{ id?: string } | null>(res);
      const contractNumber = rawCreated?.id ? normalizeStaffingContract(rawCreated).contractNumber : null;
      setShowCreateContractModal(false);
      setContractTerms('');
      setActiveTab('CONTRACTS');
      toast.success(
        contractNumber ? `Đã tạo dự thảo hợp đồng ${contractNumber}.` : 'Đã tạo dự thảo hợp đồng B2B.',
      );
      void fetchStaffingContracts();
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Không thể thiết lập hợp đồng B2B trên máy chủ.'));
    } finally {
      setIsCreatingContract(false);
    }
  };

  useEffect(() => {
    if (activeTab !== 'CONTRACTS') return;
    const activeContract = sortedContracts.find((c) => c.status === 'ACTIVE');
    if (!activeContract || (!activeContract.signedPdfUrl && !activeContract.adminSigned)) {
      setSignedPdfPreviewUrl((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return null;
      });
      setSignedPdfError(null);
      return;
    }
    void loadSignedPdfPreview(activeContract.id);
    return () => {
      setSignedPdfPreviewUrl((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return null;
      });
    };
  }, [activeTab, sortedContracts, loadSignedPdfPreview]);

  if (isLoading) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[400px] text-slate-500 gap-3">
        <div className="w-8 h-8 border-4 border-primary border-t-transparent rounded-full animate-spin" />
        <p className="text-sm">Đang tải chi tiết hồ sơ Cơ sở y tế...</p>
      </div>
    );
  }

  if (!facility) {
    return (
      <div className="p-8 text-center bg-white rounded-2xl border border-slate-200">
        <p className="text-slate-600 font-medium">{loadError ?? 'Không tìm thấy thông tin cơ sở y tế.'}</p>
        <Link
          href="/admin/facilities"
          className="inline-flex items-center gap-2 mt-4 px-4 py-2 bg-slate-900 text-white rounded-xl text-sm font-medium"
        >
          <span className="material-symbols-outlined text-sm">arrow_back</span>
          Quay lại danh sách
        </Link>
      </div>
    );
  }

  const statusMeta = getFacilityStatusMeta(facility);
  const isFacilityActive = facility.onboardingStatus === 'ACTIVE' || facility.status === 'ACTIVE';
  const hasCompleteLegalDocs = Boolean(
    facility.taxCode &&
      facility.operatingLicense &&
      (facility.hasOperatingLicense || facility.hasLegalDocument) &&
      facility.hasBusinessLicense,
  );
  const missingLegalDocsWarning =
    facility.onboardingStatus === 'LEGAL_SUBMITTED' && !hasCompleteLegalDocs;

  return (
    <DashboardPageShell containerClassName="pb-16">
      {/* P0: Định danh cơ sở, trạng thái & hành động quyết định (không breadcrumb, không banner thừa) */}
      <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4">
        <div className="space-y-1.5 min-w-0">
          <div className="flex flex-wrap items-center gap-2.5">
            <ProfileAvatar src={facility.avatarUrl} name={facility.facilityName} />
            <h1 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">
              {facility.facilityName}
            </h1>
            <span
              className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold border whitespace-nowrap ${statusMeta.pillClass}`}
            >
              <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${statusMeta.dotClass}`} />
              {statusMeta.label}
            </span>
          </div>

          <p className="text-xs text-slate-500 tabular-nums">
            Cập nhật gần nhất: <strong className="text-slate-700">{formatFacilityDateTime(facility.updatedAt || facility.createdAt)}</strong>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => router.push('/admin/facilities')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs sm:text-sm font-medium text-slate-700 bg-white border border-slate-200 rounded-xl hover:bg-slate-50 transition-colors shadow-sm cursor-pointer"
          >
            <span className="material-symbols-outlined text-sm">arrow_back</span>
            Danh sách
          </button>

          {facility.onboardingStatus === 'LEGAL_SUBMITTED' && (
            <>
              <button
                type="button"
                onClick={() => setShowRejectModal(true)}
                className="px-3.5 py-2 bg-white hover:bg-rose-50 text-rose-700 border border-rose-200 rounded-xl text-xs sm:text-sm font-medium transition-colors cursor-pointer"
              >
                Yêu cầu bổ sung / Từ chối
              </button>
              <button
                type="button"
                disabled={isActionLoading || !hasCompleteLegalDocs}
                onClick={() => {
                  setApproveLegalError(null);
                  setShowApproveModal(true);
                }}
                className="inline-flex items-center gap-1.5 px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs sm:text-sm font-semibold shadow-sm transition-colors disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
              >
                Duyệt Pháp Lý &amp; Kích Hoạt
              </button>
            </>
          )}

          {facility.onboardingStatus === 'ACTIVE' && (
            <button
              type="button"
              disabled={isActionLoading || !facility.userId}
              onClick={() => setAccountStatusDialog({ mode: 'SUSPEND', reason: '' })}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-300 rounded-xl text-xs sm:text-sm font-semibold transition-colors disabled:opacity-50 cursor-pointer"
            >
              <span className="material-symbols-outlined text-sm">pause_circle</span>
              Tạm ngưng hoạt động
            </button>
          )}

          {facility.onboardingStatus === 'SUSPENDED' && (
            <button
              type="button"
              disabled={isActionLoading || !facility.userId}
              onClick={() => setAccountStatusDialog({ mode: 'RESTORE', reason: '' })}
              className="inline-flex items-center gap-1.5 px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs sm:text-sm font-semibold shadow-sm transition-colors disabled:opacity-50 cursor-pointer"
            >
              <span className="material-symbols-outlined text-sm">play_circle</span>
              Mở lại hoạt động
            </button>
          )}
        </div>
      </div>

      {/* Chỉ hiển thị cảnh báo gọn khi có ngoại lệ thực sự (thiếu hồ sơ duyệt / bị từ chối / bị tạm ngưng) */}
      {missingLegalDocsWarning && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs sm:text-sm text-amber-900">
          <strong>THIẾU ĐIỀU KIỆN DUYỆT HỒ SƠ:</strong> Hồ sơ còn thiếu số GPHĐ, Mã số thuế hoặc chưa đủ 2 bản scan (GPHĐ KBCB và GPKD).
        </div>
      )}

      {facility.onboardingStatus === 'REJECTED' && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs sm:text-sm text-rose-900">
          <strong>Lý do từ chối / yêu cầu bổ sung:</strong>{' '}
          {facility.legalRejectionReason || 'Đang chờ cơ sở y tế cập nhật và nộp lại hồ sơ.'}
        </div>
      )}

      {facility.onboardingStatus === 'SUSPENDED' && (
        <div className="rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-xs sm:text-sm text-amber-950">
          <strong>Lý do tạm ngưng{facility.suspendedAt ? ` (từ ${formatFacilityDateTime(facility.suspendedAt)})` : ''}:</strong>{' '}
          {facility.suspensionReason || 'Tài khoản cơ sở đang bị tạm ngưng bởi Admin.'}
        </div>
      )}

      {/* 4 Tabs theo IA Spec */}
      <div className="flex border-b border-slate-200 gap-2 sm:gap-6 text-sm font-medium overflow-x-auto">
        <button
          type="button"
          onClick={() => setActiveTab('LEGAL_CONTACT')}
          className={`pb-3 pt-1 px-1 flex items-center gap-2 border-b-2 transition-colors whitespace-nowrap cursor-pointer ${
            activeTab === 'LEGAL_CONTACT'
              ? 'border-primary text-primary font-semibold'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          <span className="material-symbols-outlined text-lg">policy</span>
          1. Hồ sơ pháp lý &amp; Liên hệ
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('BANK')}
          className={`pb-3 pt-1 px-1 flex items-center gap-2 border-b-2 transition-colors whitespace-nowrap cursor-pointer ${
            activeTab === 'BANK'
              ? 'border-primary text-primary font-semibold'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          <span className="material-symbols-outlined text-lg">account_balance</span>
          2. Tài khoản ngân hàng
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('CONTRACTS')}
          className={`pb-3 pt-1 px-1 flex items-center gap-2 border-b-2 transition-colors whitespace-nowrap cursor-pointer ${
            activeTab === 'CONTRACTS'
              ? 'border-primary text-primary font-semibold'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          <span className="material-symbols-outlined text-lg">handshake</span>
          3. Thương mại &amp; Hợp đồng B2B ({staffingContracts.length})
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('TIMELINE_TECH')}
          className={`pb-3 pt-1 px-1 flex items-center gap-2 border-b-2 transition-colors whitespace-nowrap cursor-pointer ${
            activeTab === 'TIMELINE_TECH'
              ? 'border-primary text-primary font-semibold'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          <span className="material-symbols-outlined text-lg">timeline</span>
          4. Tiến trình xử lý
        </button>
      </div>

      {/* Tab 1: Hồ sơ pháp lý & Liên hệ (IA-05 + IA-06) */}
      {activeTab === 'LEGAL_CONTACT' && (
        <div className="space-y-6">
          <FacilityTierAdminCard
            facilityTierName={facility.facilityTierCatalog?.nameVi ?? null}
            technicalLevel={
              facility.technicalLevel ??
              facility.facilityTierCatalog?.technicalLevel ??
              null
            }
            selectedTierId={facility.facilityTierId ?? facility.facilityTierCatalog?.id ?? null}
            tierOptions={tierOptions}
            isSaving={isUpdatingTier}
            onChangeTier={handleChangeFacilityTier}
          />

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 bg-white p-6 rounded-2xl border border-slate-200 shadow-sm">
            <div className="space-y-4">
              <h3 className="text-sm font-semibold uppercase tracking-wider text-slate-500">
                Thông tin pháp lý
              </h3>
              <div className="space-y-3">
                <div>
                  <label className="text-xs text-slate-500 block">Số Giấy phép hoạt động (GPHĐ)</label>
                  <p className="text-sm font-semibold text-slate-900 mt-0.5 tabular-nums">
                    {facility.operatingLicense || 'Chưa nộp GPHĐ'}
                  </p>
                </div>
                <div>
                  <label className="text-xs text-slate-500 block">Cơ quan cấp phép</label>
                  <p className="text-sm font-medium text-slate-900 mt-0.5">
                    {facility.licenseIssuer || 'Chưa cập nhật'}
                  </p>
                </div>
                <div>
                  <label className="text-xs text-slate-500 block">Ngày cấp phép</label>
                  <p className="text-sm font-medium text-slate-900 mt-0.5">
                    {formatFacilityDate(facility.licenseDate, 'Chưa cập nhật')}
                  </p>
                </div>
                <div>
                  <label className="text-xs text-slate-500 block">Mã số thuế doanh nghiệp</label>
                  <p className="text-sm font-medium text-slate-900 mt-0.5 tabular-nums">
                    {facility.taxCode || 'Chưa cập nhật'}
                  </p>
                </div>
              </div>
            </div>

            <div className="space-y-4">
              <h3 className="text-sm font-semibold uppercase tracking-wider text-slate-500">
                Đại diện pháp luật &amp; Liên hệ
              </h3>
              <div className="space-y-3">
                <div>
                  <label className="text-xs text-slate-500 block">Người đại diện pháp luật</label>
                  <p className="text-sm font-medium text-slate-900 mt-0.5">{facility.representativeName}</p>
                </div>
                <div>
                  <label className="text-xs text-slate-500 block">Email tiếp nhận tài khoản Cổng thông tin</label>
                  <div className="flex flex-wrap items-center gap-2 mt-0.5">
                    <p className="text-sm font-medium text-slate-900">{facility.email}</p>
                    {facility.emailDeliveryStatus === 'SENT' && (
                      <span className="inline-flex items-center px-2 py-0.5 rounded text-[11px] font-medium bg-emerald-50 text-emerald-700 border border-emerald-200">
                        Đã gửi email khởi tạo
                      </span>
                    )}
                    {facility.emailDeliveryStatus === 'FAILED' && (
                      <span className="inline-flex items-center px-2 py-0.5 rounded text-[11px] font-medium bg-rose-50 text-rose-700 border border-rose-200">
                        Lỗi gửi email
                      </span>
                    )}
                  </div>
                </div>
                <div>
                  <label className="text-xs text-slate-500 block">Số điện thoại hotline</label>
                  <p className="text-sm font-medium text-slate-900 mt-0.5 tabular-nums">{facility.phone}</p>
                </div>
                <div>
                  <label className="text-xs text-slate-500 block">Địa chỉ trụ sở</label>
                  <p className="text-sm font-medium text-slate-900 mt-0.5">{facility.address || 'Chưa cập nhật'}</p>
                </div>
                <div>
                  <label className="text-xs text-slate-500 block">Ngày khởi tạo hồ sơ</label>
                  <p className="text-sm font-medium text-slate-900 mt-0.5 tabular-nums">
                    {formatFacilityDateTime(facility.createdAt)}
                  </p>
                </div>
              </div>
            </div>
          </div>

          <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm space-y-5">
            <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
              <span className="material-symbols-outlined text-primary">description</span>
              Tài liệu pháp lý đã nộp (2 bản số hóa bắt buộc)
            </h3>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="border border-slate-200 rounded-xl bg-slate-50 p-5 flex flex-col justify-between gap-4">
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-slate-900">
                      1. Giấy phép hoạt động KBCB (GPHĐ)
                    </span>
                    {facility.hasOperatingLicense || facility.hasLegalDocument ? (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-medium bg-emerald-100 text-emerald-800">
                        Đã nộp
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-medium bg-amber-100 text-amber-800">
                        Chưa nộp
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-slate-500">
                    Số GPHĐ: <strong className="text-slate-700">{facility.operatingLicense || '—'}</strong>
                  </p>
                </div>

                {legalDocs.operating.length > 0 ? (
                  <div className="space-y-1.5">
                    {legalDocs.operating.map((doc) => (
                      <button
                        key={doc.id}
                        type="button"
                        onClick={() => void handleOpenLegalDocumentById(doc)}
                        className="w-full inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-primary bg-white border border-slate-300 rounded-lg hover:bg-slate-100 transition-colors cursor-pointer"
                      >
                        <span className="material-symbols-outlined text-sm">open_in_new</span>
                        <span className="truncate">{doc.fileName}</span>
                      </button>
                    ))}
                  </div>
                ) : facility.hasOperatingLicense || facility.hasLegalDocument ? (
                  <button
                    type="button"
                    onClick={() => handleOpenLegalDocument('operating')}
                    className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold text-primary bg-white border border-slate-300 rounded-lg hover:bg-slate-100 transition-colors cursor-pointer"
                  >
                    <span className="material-symbols-outlined text-sm">open_in_new</span>
                    Xem / Tải GPHĐ KBCB
                  </button>
                ) : facility.licenseFiles?.[0] && !facility.licenseFiles[0].startsWith('/api/v1/facilities/') ? (
                  <a
                    href={facility.licenseFiles[0]}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold text-primary bg-white border border-slate-300 rounded-lg hover:bg-slate-100 transition-colors"
                  >
                    <span className="material-symbols-outlined text-sm">download</span>
                    Tải GPHĐ gốc
                  </a>
                ) : (
                  <p className="text-xs text-slate-400 italic">CSYT chưa tải lên tệp scan GPHĐ KBCB.</p>
                )}
              </div>

              <div className="border border-slate-200 rounded-xl bg-slate-50 p-5 flex flex-col justify-between gap-4">
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-slate-900">
                      2. Giấy phép kinh doanh
                    </span>
                    {facility.hasBusinessLicense ? (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-medium bg-emerald-100 text-emerald-800">
                        Đã nộp
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-medium bg-amber-100 text-amber-800">
                        Chưa nộp
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] text-slate-500">
                    Bản scan Giấy phép kinh doanh (hoặc Quyết định thành lập nếu là cơ sở công lập) có Mã số thuế
                  </p>
                  <p className="text-xs text-slate-500">
                    Mã số thuế: <strong className="text-slate-700">{facility.taxCode || '—'}</strong>
                  </p>
                </div>

                {legalDocs.business.length > 0 ? (
                  <div className="space-y-1.5">
                    {legalDocs.business.map((doc) => (
                      <button
                        key={doc.id}
                        type="button"
                        onClick={() => void handleOpenLegalDocumentById(doc)}
                        className="w-full inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-primary bg-white border border-slate-300 rounded-lg hover:bg-slate-100 transition-colors cursor-pointer"
                      >
                        <span className="material-symbols-outlined text-sm">open_in_new</span>
                        <span className="truncate">{doc.fileName}</span>
                      </button>
                    ))}
                  </div>
                ) : facility.hasBusinessLicense ? (
                  <button
                    type="button"
                    onClick={() => handleOpenLegalDocument('business')}
                    className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold text-primary bg-white border border-slate-300 rounded-lg hover:bg-slate-100 transition-colors cursor-pointer"
                  >
                    <span className="material-symbols-outlined text-sm">open_in_new</span>
                    Xem / Tải Giấy phép kinh doanh
                  </button>
                ) : (
                  <p className="text-xs text-slate-400 italic">CSYT chưa tải lên tệp scan Giấy phép kinh doanh.</p>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Tab 2: Tài khoản ngân hàng (IA-07) */}
      {activeTab === 'BANK' && (
        <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm space-y-5">
          <h3 className="text-sm font-semibold uppercase tracking-wider text-slate-500">
            Tài khoản thụ hưởng đối soát doanh thu
          </h3>
          {!(
            facility.bankName ||
            facility.bankAccount ||
            facility.bankAccountHolder ||
            facility.bankBin ||
            facility.bankCode
          ) ? (
            <div className="py-10 px-4 flex flex-col items-center justify-center text-center space-y-2">
              <div className="w-11 h-11 rounded-2xl bg-slate-100 text-slate-400 flex items-center justify-center">
                <span className="material-symbols-outlined text-2xl">account_balance</span>
              </div>
              <p className="text-sm font-medium text-slate-700">
                Cơ sở y tế chưa khai báo tài khoản ngân hàng thụ hưởng.
              </p>
              <p className="text-xs text-slate-500 max-w-md">
                Thông tin ngân hàng và mã VietQR đối soát sẽ hiển thị tại đây sau khi cơ sở nộp hồ sơ.
              </p>
            </div>
          ) : (
            <VietQrPreviewCard
              qrUrl={facilityBankQrUrl}
              title="Thông tin thụ hưởng & Mã VietQR đối soát"
              subtitle="Quét mã VietQR để đối chiếu nhanh tên chủ tài khoản trước khi kích hoạt cơ sở hoặc chi trả doanh thu."
              emptyMessage="Chưa đủ mã ngân hàng hoặc số tài khoản hợp lệ để tạo mã VietQR."
              bankLabel={
                resolvedFacilityBank
                  ? `${resolvedFacilityBank.shortName} (${resolvedFacilityBank.name})`
                  : facility.bankName
              }
              bankBin={facility.bankBin || resolvedFacilityBank?.bin || null}
              bankCode={facility.bankCode || resolvedFacilityBank?.code || null}
              accountNumber={facility.bankAccount}
              accountHolder={facility.bankAccountHolder}
            />
          )}
        </div>
      )}

      {/* Tab 3: Thương mại & Hợp đồng B2B (IA-08 + IA-11, DEC-03, DEC-04) */}
      {activeTab === 'CONTRACTS' && (() => {
        const activeContract = sortedContracts.find((c) => c.status === 'ACTIVE');
        const pendingContracts = sortedContracts.filter(
          (c) => c.status !== 'ACTIVE' && c.status !== 'TERMINATED',
        );
        const historicalContracts = sortedContracts.filter(
          (c) => c.status === 'TERMINATED',
        );

        return (
          <div className="space-y-6">
            {isContractsLoading ? (
              <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-12 text-center text-slate-500 text-sm">
                Đang nạp hợp đồng B2B...
              </div>
            ) : sortedContracts.length === 0 ? (
              <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-12 text-center text-slate-500 text-xs sm:text-sm space-y-3">
                <p>Cơ sở y tế này chưa có hợp đồng cung ứng nhân lực B2B nào.</p>
                {!isFacilityActive && (
                  <p className="text-xs text-amber-700 font-medium">
                    Cần duyệt hồ sơ pháp lý của cơ sở y tế sang trạng thái Đang hoạt động trước khi thiết lập hợp đồng B2B.
                  </p>
                )}
              </div>
            ) : (
              <>
                {activeContract && (
                  <div
                    data-testid="facility-active-signed-contract"
                    className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-slate-50/70 px-5 py-3.5">
                      <div className="flex flex-wrap items-center gap-3 text-xs sm:text-sm">
                        <span className="font-bold text-slate-900">
                          Hợp đồng hợp tác cung ứng nhân lực
                        </span>
                        <span className="text-slate-500 tabular-nums">
                          Hiệu lực: {formatFacilityDate(activeContract.validFrom)} –{' '}
                          {formatFacilityDate(activeContract.validTo)}
                        </span>
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold bg-emerald-50 text-emerald-800 border border-emerald-200">
                          <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                          Đang có hiệu lực
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => void handleOpenSignedContract(activeContract.id)}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer"
                      >
                        <span className="material-symbols-outlined text-xs">open_in_new</span>
                        Mở tab mới
                      </button>
                    </div>

                    <div className="p-4">
                      {isLoadingSignedPdf ? (
                        <div className="flex flex-col items-center justify-center h-[420px] text-slate-500 text-xs gap-2">
                          <div className="w-6 h-6 border-2 border-primary border-t-transparent rounded-full animate-spin" />
                          <span>Đang tải bản PDF hợp đồng đã ký...</span>
                        </div>
                      ) : signedPdfError ? (
                        <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-xs text-rose-700 flex flex-wrap items-center justify-between gap-2">
                          <span>{signedPdfError}</span>
                          <button
                            type="button"
                            onClick={() => void loadSignedPdfPreview(activeContract.id)}
                            className="rounded-lg border border-rose-300 bg-white px-3 py-1 font-semibold hover:bg-rose-100 cursor-pointer"
                          >
                            Thử tải lại
                          </button>
                        </div>
                      ) : signedPdfPreviewUrl ? (
                        <iframe
                          src={signedPdfPreviewUrl}
                          title={`Hợp đồng ${activeContract.contractNumber}`}
                          className="w-full h-[680px] rounded-xl border border-slate-200 bg-slate-50"
                        />
                      ) : (
                        <p className="py-8 text-center text-xs text-slate-500">
                          Hợp đồng đang hiệu lực nhưng chưa có tệp PDF đã ký đính kèm.
                        </p>
                      )}
                    </div>
                  </div>
                )}

                {pendingContracts.length > 0 && (
                  <div className="space-y-3" data-testid="facility-pending-contracts">
                    {pendingContracts.map((c) => {
                      const statusLabel =
                        c.rawStatus === 'REVISION_REQUESTED'
                          ? 'CSYT yêu cầu chỉnh sửa'
                          : c.rawStatus === 'PENDING_ADMIN_SIGNATURE'
                            ? 'Chờ Admin ký (Bước 2)'
                            : 'Chờ CSYT ký (Bước 1)';
                      const badgeClass =
                        c.rawStatus === 'REVISION_REQUESTED'
                          ? 'bg-rose-50 text-rose-800 border-rose-200'
                          : c.rawStatus === 'PENDING_ADMIN_SIGNATURE'
                            ? 'bg-blue-50 text-blue-800 border-blue-200'
                            : 'bg-amber-50 text-amber-800 border-amber-200';
                      return (
                        <div
                          key={c.id}
                          className="bg-white rounded-2xl border border-slate-200 shadow-sm p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3 text-xs"
                        >
                          <div className="space-y-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-bold text-slate-900 text-sm">
                                Hợp đồng hợp tác cung ứng nhân lực
                              </span>
                              <span
                                className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${badgeClass}`}
                              >
                                {statusLabel}
                              </span>
                            </div>
                            <p className="text-slate-600 tabular-nums">
                              Thời hạn: {formatFacilityDate(c.validFrom)} –{' '}
                              {formatFacilityDate(c.validTo)}
                            </p>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}

                {historicalContracts.length > 0 && (
                  <div
                    data-testid="facility-historical-contracts"
                    className="bg-white rounded-2xl border border-slate-200 shadow-sm p-4 sm:p-5 space-y-3"
                  >
                    <h4 className="text-xs font-bold uppercase tracking-wide text-slate-500">
                      Hợp đồng cũ đã chấm dứt / hết hạn
                    </h4>
                    <div className="divide-y divide-slate-100">
                      {historicalContracts.map((c) => (
                        <div
                          key={c.id}
                          className="py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs"
                        >
                          <div className="flex flex-wrap items-center gap-2.5">
                            <span className="font-semibold text-slate-800">
                              Hợp đồng hợp tác cung ứng nhân lực
                            </span>
                            <span className="text-slate-500 tabular-nums">
                              {formatFacilityDate(c.validFrom)} –{' '}
                              {formatFacilityDate(c.validTo)}
                            </span>
                            <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold bg-slate-100 text-slate-700 border border-slate-200">
                              Đã chấm dứt / Hủy
                            </span>
                          </div>
                          {c.signedPdfUrl && (
                            <button
                              type="button"
                              onClick={() => void handleOpenSignedContract(c.id)}
                              className="text-xs font-semibold text-primary underline cursor-pointer"
                            >
                              Mở bản đã ký
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </>
            )}
          </div>
        );
      })()}

      {/* Tab 4: Tiến trình xử lý (IA-09, GAP-04) */}
      {activeTab === 'TIMELINE_TECH' && (
        <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm space-y-6">
          <h3 className="text-sm font-semibold text-slate-900">
            Tiến trình thẩm định hồ sơ (4 bước liên tục)
          </h3>
          <div className="relative border-l-2 border-slate-200 ml-4 space-y-8 pl-6 py-2">
            <div className="relative">
              <div className="absolute -left-[31px] top-0 w-4 h-4 rounded-full bg-emerald-500 border-2 border-white shadow-sm" />
              <p className="text-xs font-semibold text-emerald-600 uppercase tracking-wider">
                Bước 1: Hoàn tất · {formatFacilityDateTime(facility.createdAt)}
              </p>
              <h4 className="text-sm font-semibold text-slate-900 mt-0.5">
                Tạo tài khoản Cổng thông tin Cơ sở Y tế
              </h4>
              <p className="text-xs text-slate-500 mt-0.5">
                Thông tin đăng nhập khởi tạo đã gửi tới {facility.email}.
              </p>
            </div>

            <div className="relative">
              <div
                className={`absolute -left-[31px] top-0 w-4 h-4 rounded-full border-2 border-white shadow-sm ${
                  facility.onboardingStatus === 'PENDING_LEGAL' ? 'bg-blue-500' : 'bg-emerald-500'
                }`}
              />
              <p
                className={`text-xs font-semibold uppercase tracking-wider ${
                  facility.onboardingStatus === 'PENDING_LEGAL' ? 'text-blue-600' : 'text-emerald-600'
                }`}
              >
                Bước 2:{' '}
                {facility.onboardingStatus === 'PENDING_LEGAL'
                  ? 'Đang chờ CSYT nộp hồ sơ'
                  : `Hoàn tất · ${formatFacilityDateTime(facility.legalSubmittedAt, 'Đã nộp')}`}
              </p>
              <h4 className="text-sm font-semibold text-slate-900 mt-0.5">
                CSYT nộp hồ sơ pháp lý &amp; Tài khoản ngân hàng
              </h4>
              <p className="text-xs text-slate-500 mt-0.5">
                Cung cấp GPHĐ KBCB, Giấy phép kinh doanh, Mã số thuế và tài khoản thụ hưởng.
              </p>
            </div>

            <div className="relative">
              <div
                className={`absolute -left-[31px] top-0 w-4 h-4 rounded-full border-2 border-white shadow-sm ${
                  isFacilityActive
                    ? 'bg-emerald-500'
                    : facility.onboardingStatus === 'LEGAL_SUBMITTED'
                      ? 'bg-amber-500'
                      : facility.onboardingStatus === 'REJECTED'
                        ? 'bg-rose-500'
                        : facility.onboardingStatus === 'SUSPENDED'
                          ? 'bg-amber-600'
                          : 'bg-slate-300'
                }`}
              />
              <p
                className={`text-xs font-semibold uppercase tracking-wider ${
                  isFacilityActive
                    ? 'text-emerald-600'
                    : facility.onboardingStatus === 'LEGAL_SUBMITTED'
                      ? 'text-amber-600'
                      : facility.onboardingStatus === 'REJECTED'
                        ? 'text-rose-600'
                        : facility.onboardingStatus === 'SUSPENDED'
                          ? 'text-amber-700'
                          : 'text-slate-400'
                }`}
              >
                Bước 3:{' '}
                {isFacilityActive
                  ? 'Hoàn tất (Đã kích hoạt)'
                  : facility.onboardingStatus === 'LEGAL_SUBMITTED'
                    ? 'Chờ Admin thẩm định & kích hoạt'
                    : facility.onboardingStatus === 'REJECTED'
                      ? 'Đã từ chối / Yêu cầu bổ sung'
                      : facility.onboardingStatus === 'SUSPENDED'
                        ? 'Đang tạm ngưng hoạt động'
                        : 'Chưa thực hiện'}
              </p>
              <h4 className="text-sm font-semibold text-slate-900 mt-0.5">
                Admin thẩm định pháp lý &amp; Kích hoạt chính thức
              </h4>
              <p className="text-xs text-slate-500 mt-0.5">
                {facility.onboardingStatus === 'REJECTED' && facility.legalRejectionReason
                  ? `Lý do từ chối: ${facility.legalRejectionReason}`
                  : facility.onboardingStatus === 'SUSPENDED' && facility.suspensionReason
                    ? `Lý do tạm ngưng: ${facility.suspensionReason}`
                    : 'Xác thực Giấy phép hoạt động trên Cơ sở dữ liệu Quốc gia và mở quyền tiếp nhận bác sĩ.'}
              </p>
            </div>

            <div className="relative">
              <div
                className={`absolute -left-[31px] top-0 w-4 h-4 rounded-full border-2 border-white shadow-sm ${
                  facility.hasActiveStaffingContract ||
                  sortedContracts.some((c) => c.status === 'ACTIVE')
                    ? 'bg-emerald-500'
                    : sortedContracts.length > 0
                      ? 'bg-blue-500'
                      : 'bg-slate-300'
                }`}
              />
              <p
                className={`text-xs font-semibold uppercase tracking-wider ${
                  facility.hasActiveStaffingContract ||
                  sortedContracts.some((c) => c.status === 'ACTIVE')
                    ? 'text-emerald-600'
                    : sortedContracts.length > 0
                      ? 'text-blue-600'
                      : 'text-slate-400'
                }`}
              >
                Bước 4:{' '}
                {facility.hasActiveStaffingContract ||
                sortedContracts.some((c) => c.status === 'ACTIVE')
                  ? 'Đã có hợp đồng B2B hiệu lực'
                  : sortedContracts.length > 0
                    ? 'Đang trong quy trình ký hợp đồng B2B'
                    : 'Chưa thiết lập hợp đồng'}
              </p>
              <h4 className="text-sm font-semibold text-slate-900 mt-0.5">
                Thiết lập &amp; Ký kết hợp đồng B2B
              </h4>
              <p className="text-xs text-slate-500 mt-0.5">
                Khởi tạo dự thảo hợp đồng cung ứng nhân lực và hoàn tất chữ ký điện tử hai bên.
              </p>
            </div>
          </div>
        </div>
      )}

      {showCreateContractModal && (
        <CreateB2bContractDialog
          facility={facility}
          facilityShare={facilityShare}
          platformShare={platformShare}
          validFrom={validFrom}
          validTo={validTo}
          contractTerms={contractTerms}
          isSubmitting={isCreatingContract}
          onFacilityShareChange={setFacilityShare}
          onPlatformShareChange={setPlatformShare}
          onValidFromChange={setValidFrom}
          onValidToChange={setValidTo}
          onContractTermsChange={setContractTerms}
          onClose={() => setShowCreateContractModal(false)}
          onConfirm={handleCreateAndSendContract}
        />
      )}

      {showApproveModal && (
        <ApproveLegalConfirmDialog
          facilityName={facility.facilityName}
          isSubmitting={isActionLoading}
          errorMessage={approveLegalError}
          onClose={() => setShowApproveModal(false)}
          onConfirm={() => void handleVerifyLegal()}
        />
      )}

      {showRejectModal && (
        <RejectLegalDialog
          reason={rejectReason}
          isSubmitting={isActionLoading}
          onReasonChange={setRejectReason}
          onClose={() => setShowRejectModal(false)}
          onConfirm={handleReject}
        />
      )}

      {accountStatusDialog && (
        <AccountStatusDialog
          mode={accountStatusDialog.mode}
          facilityName={facility.facilityName}
          reason={accountStatusDialog.reason}
          isSubmitting={isActionLoading}
          onReasonChange={(reason) =>
            setAccountStatusDialog((prev) => (prev ? { ...prev, reason } : null))
          }
          onClose={() => setAccountStatusDialog(null)}
          onConfirm={() => void handleAccountStatusChange()}
        />
      )}
    </DashboardPageShell>
  );
}
