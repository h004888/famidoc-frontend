'use client';

import React, { useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { toast } from 'sonner';
import { ComplaintPageShell } from '@/components/shared';
import {
  contractsApi,
  extractErrorMessage,
  reviewsApi,
  type FourPartyContract,
} from '@/lib/api';
import type { ComplaintCategory } from '@/lib/complaint-labels';
import { CreateComplaintModal } from './create-complaint-modal';

const BACK_HREF = '/family/feedback?tab=disputes';

/** Trang riêng để Gia đình gửi phản ánh (thay cho popup). */
export function FamilyCreateComplaintView() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const requestedContractId = searchParams?.get('contractId')?.trim() || '';

  const [contracts, setContracts] = useState<FourPartyContract[]>([]);
  const [contractId, setContractId] = useState('');
  const [category, setCategory] = useState<ComplaintCategory>('DOCTOR_ABSENT');
  const [description, setDescription] = useState('');
  const [files, setFiles] = useState<File[]>([]);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    let active = true;
    contractsApi
      .getMedicalContracts({ all: true })
      .then((list) => {
        if (!active) return;
        setContracts(list);
        const hasDoctor = (c: FourPartyContract) =>
          Boolean(c.doctorId || c.assignedDoctorId);
        const preferred =
          list.find((c) => c.id === requestedContractId && hasDoctor(c)) ??
          list.find((c) => c.status === 'ACTIVE' && hasDoctor(c)) ??
          list.find(hasDoctor) ??
          list[0];
        if (preferred) setContractId((cur) => cur || preferred.id);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [requestedContractId]);

  const eligibleContracts = contracts.filter((c) =>
    Boolean(c.doctorId || c.assignedDoctorId),
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setError('');

    if (!contractId) {
      setError(
        'Vui lòng chọn hợp đồng dịch vụ y tế có bác sĩ phụ trách để gửi phản ánh.',
      );
      return;
    }
    const trimmed = description.trim();
    if (trimmed.length < 10 || trimmed.length > 4000) {
      setError('Mô tả chi tiết sự việc phải từ 10 đến 4000 ký tự.');
      return;
    }

    setSubmitting(true);
    try {
      let evidenceKeys: string[] | undefined;
      if (files.length > 0) {
        const uploaded = await Promise.all(
          files.map((file) => reviewsApi.uploadComplaintEvidence(file)),
        );
        evidenceKeys = uploaded.map((item) => item.evidenceKey);
      }
      const created = await reviewsApi.submitComplaint({
        contractId,
        category,
        description: trimmed,
        ...(evidenceKeys ? { evidenceKeys } : {}),
      });
      toast.success(
        `Đã gửi phản ánh ${created.complaintCode} đến Admin FamiDoc để xác nhận và xử lý.`,
      );
      router.push(BACK_HREF);
    } catch (cause) {
      setError(
        extractErrorMessage(
          cause,
          'Không gửi được phản ánh. Vui lòng kiểm tra lại thông tin.',
        ),
      );
      setSubmitting(false);
    }
  };

  return (
    <ComplaintPageShell
      backHref={BACK_HREF}
      title="Gửi phản ánh dịch vụ y tế"
      subtitle="Mô tả rõ thời gian, diễn biến và yêu cầu hỗ trợ để Ban quản trị và Cơ sở y tế xác minh nhanh chóng."
    >
      <CreateComplaintModal
        layout="page"
        open
        submitting={submitting}
        eligibleContracts={eligibleContracts}
        contractId={contractId}
        category={category}
        description={description}
        evidenceFiles={files}
        submitError={error}
        onOpenChange={(next) => {
          if (!next) router.push(BACK_HREF);
        }}
        onContractChange={setContractId}
        onCategoryChange={setCategory}
        onDescriptionChange={setDescription}
        onEvidenceFilesChange={setFiles}
        onErrorChange={setError}
        onSubmit={handleSubmit}
      />
    </ComplaintPageShell>
  );
}
