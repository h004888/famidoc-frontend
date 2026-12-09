'use client';

import React, { useState, useEffect } from 'react';
import { DoctorDetailView, type Facility } from '@/features/doctors';
import { publicApi, type PublicFacilityDto } from '@/lib/api';
import { mapPublicFacilityToDetail } from '../utils/facility-mapping';

export interface FacilityDetailViewProps {
  id: string;
  initialFacility?: Facility | null;
}

export function FacilityDetailView({ id, initialFacility }: FacilityDetailViewProps) {
  const [facility, setFacility] = useState<Facility | null>(initialFacility || null);
  const [isLoading, setIsLoading] = useState(!initialFacility);

  useEffect(() => {
    if (initialFacility) return;

    let isMounted = true;

    publicApi
      .getFacilityDetail(id)
      .then((detail) => {
        if (!isMounted) return;
        if (detail && detail.id) {
          setFacility(mapPublicFacilityToDetail(detail));
          return;
        }

        return publicApi.getFacilities({ limit: 50 }).then((facs) => {
          if (!isMounted) return;
          const cleanId = (id || '').trim().toLowerCase();
          const found = Array.isArray(facs)
            ? facs.find((f: PublicFacilityDto) => (f.id || '').toLowerCase() === cleanId)
            : undefined;
          if (found) {
            setFacility(mapPublicFacilityToDetail(found));
          }
        });
      })
      .catch(() => {})
      .finally(() => {
        if (isMounted) setIsLoading(false);
      });

    return () => {
      isMounted = false;
    };
  }, [id, initialFacility]);

  if (isLoading) {
    return (
      <div className="min-h-screen bg-white flex items-center justify-center p-8 text-slate-500 font-sans">
        <div className="flex items-center gap-3">
          <div className="w-6 h-6 border-2 border-[#0046c0]/30 border-t-[#0046c0] rounded-full animate-spin" />
          <span>Đang tải thông tin cơ sở y tế...</span>
        </div>
      </div>
    );
  }

  return <DoctorDetailView id={id} type="facility" initialFacility={facility} />;
}
