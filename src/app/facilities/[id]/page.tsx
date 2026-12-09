import React, { Suspense } from 'react';
import { Metadata } from 'next';
import { FacilityDetailView, mapPublicFacilityToDetail } from '@/features/facilities';
import { ServerAuthSessionBoundary } from '@/features/auth/components/server-auth-session-boundary';
import { publicApi, type PublicFacilityDto } from '@/lib/api';
import type { Facility } from '@/features/doctors';

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const { id } = await params;
  try {
    const detail = await publicApi.getFacilityDetail(id);
    if (detail && detail.id) {
      const name = detail.facilityName || detail.name || `Cơ sở y tế ${id}`;
      return {
        title: `${name} | Mạng Lưới FamiDoc Pro`,
        description: `Thông tin chi tiết, hạng cơ sở y tế, đội ngũ bác sĩ, chuyên khoa và chính sách khám ưu tiên Fast-Track tại ${name}.`,
      };
    }

    const facilities = await publicApi.getFacilities({ limit: 50 });
    const cleanId = (id || '').trim().toLowerCase();
    const found = Array.isArray(facilities)
      ? facilities.find((f: PublicFacilityDto) => (f.id || '').toLowerCase() === cleanId)
      : undefined;
    const name = found?.facilityName || found?.name || `Cơ sở y tế ${id}`;
    return {
      title: `${name} | Mạng Lưới FamiDoc Pro`,
      description: `Thông tin chi tiết, hạng cơ sở y tế, đội ngũ bác sĩ, chuyên khoa và chính sách khám ưu tiên Fast-Track tại ${name}.`,
    };
  } catch {
    return {
      title: 'Chi Tiết Cơ Sở Y Tế Đối Tác | FamiDoc Pro',
      description: 'Thông tin chi tiết cơ sở y tế đối tác trong hệ sinh thái FamiDoc.',
    };
  }
}

async function FacilityDetailPageContent({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  let facilityItem: Facility | null = null;

  try {
    const detail = await publicApi.getFacilityDetail(id);
    if (detail && detail.id) {
      facilityItem = mapPublicFacilityToDetail(detail);
    } else {
      const facilities = await publicApi.getFacilities({ limit: 50 });
      const cleanId = (id || '').trim().toLowerCase();
      const found = Array.isArray(facilities)
        ? facilities.find((f: PublicFacilityDto) => (f.id || '').toLowerCase() === cleanId)
        : undefined;

      if (found) {
        facilityItem = mapPublicFacilityToDetail(found);
      }
    }
  } catch {
    // Để client-side component tiếp tục fetch từ trình duyệt nếu SSR bị timeout/chặn mạng
  }

  return <FacilityDetailView id={id} initialFacility={facilityItem} />;
}

export default async function FacilityDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-white flex items-center justify-center">
          <div className="w-8 h-8 border-3 border-[#0046c0]/20 border-t-[#0046c0] rounded-full animate-spin" />
        </div>
      }
    >
      <ServerAuthSessionBoundary>
        <FacilityDetailPageContent params={params} />
      </ServerAuthSessionBoundary>
    </Suspense>
  );
}
