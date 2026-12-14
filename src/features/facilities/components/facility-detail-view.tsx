'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { AlertCircle } from 'lucide-react';
import { DoctorDetailView, type Facility } from '@/features/doctors';
import { LandingHeader, LandingFooter } from '@/features/landing';
import { Button } from '@/components/ui/button';
import { publicApi, type PublicFacilityDto } from '@/lib/api';
import { mapPublicFacilityToDetail } from '../utils/facility-mapping';

export interface FacilityDetailViewProps {
  id: string;
  initialFacility?: Facility | null;
}

export function FacilityDetailView({ id, initialFacility }: FacilityDetailViewProps) {
  const [facility, setFacility] = useState<Facility | null>(initialFacility || null);
  const [isLoading, setIsLoading] = useState(!initialFacility);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [reloadTick, setReloadTick] = useState(0);

  const reload = useCallback(() => {
    setReloadTick((prev) => prev + 1);
  }, []);

  useEffect(() => {
    if (initialFacility) return;

    let isMounted = true;
    setIsLoading(true);
    setErrorMessage(null);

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
          } else {
            setFacility(null);
          }
        });
      })
      .catch(() => {
        if (!isMounted) return;
        setFacility(null);
        setErrorMessage(
          'Không thể tải thông tin cơ sở y tế lúc này. Vui lòng kiểm tra kết nối và thử lại.'
        );
      })
      .finally(() => {
        if (isMounted) setIsLoading(false);
      });

    return () => {
      isMounted = false;
    };
  }, [id, initialFacility, reloadTick]);

  if (isLoading) {
    return (
      <div className="min-h-screen bg-canvas text-foreground font-sans antialiased flex flex-col justify-between">
        <LandingHeader />
        <main className="flex-1 pb-16">
          <div className="bg-background border-b border-border py-3">
            <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
              <div className="h-4 w-64 bg-muted rounded-md animate-pulse" />
            </div>
          </div>
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-6">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              <div className="lg:col-span-8 space-y-4">
                <div className="bg-background rounded-xl border border-border p-5 space-y-4 animate-pulse">
                  <div className="flex flex-col sm:flex-row gap-4">
                    <div className="w-24 h-24 sm:w-28 sm:h-28 rounded-xl bg-muted shrink-0" />
                    <div className="flex-1 space-y-3">
                      <div className="h-5 w-48 bg-muted rounded-md" />
                      <div className="h-7 w-3/4 bg-muted rounded-md" />
                      <div className="h-4 w-2/3 bg-muted rounded-md" />
                    </div>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-4 border-t border-border">
                    <div className="h-14 bg-muted rounded-md" />
                    <div className="h-14 bg-muted rounded-md" />
                    <div className="h-14 bg-muted rounded-md" />
                  </div>
                </div>
                <div className="bg-background rounded-xl border border-border p-5 space-y-4 animate-pulse">
                  <div className="h-6 w-64 bg-muted rounded-md" />
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    <div className="h-32 bg-muted rounded-xl" />
                    <div className="h-32 bg-muted rounded-xl" />
                  </div>
                </div>
              </div>
              <div className="lg:col-span-4">
                <div className="bg-background rounded-xl border border-border p-5 space-y-4 animate-pulse">
                  <div className="h-5 w-40 bg-muted rounded-md" />
                  <div className="h-11 w-full bg-muted rounded-md" />
                  <div className="h-11 w-full bg-muted rounded-md" />
                </div>
              </div>
            </div>
          </div>
        </main>
        <LandingFooter />
      </div>
    );
  }

  if (errorMessage) {
    return (
      <div className="min-h-screen bg-canvas text-foreground font-sans antialiased flex flex-col justify-between">
        <LandingHeader />
        <main className="flex-1 flex items-center justify-center px-4 py-16">
          <div
            role="alert"
            className="max-w-md w-full bg-destructive-subtle rounded-xl border border-destructive/20 p-8 text-center space-y-4"
          >
            <div className="size-14 bg-background text-destructive rounded-full flex items-center justify-center mx-auto border border-destructive/20">
              <AlertCircle className="size-7" aria-hidden="true" />
            </div>
            <h1 className="text-lg font-bold text-foreground">Đã xảy ra sự cố kết nối</h1>
            <p className="text-sm text-foreground-secondary">{errorMessage}</p>
            <Button type="button" variant="outline" onClick={reload} className="min-h-11 sm:min-h-9">
              Thử lại
            </Button>
          </div>
        </main>
        <LandingFooter />
      </div>
    );
  }

  return <DoctorDetailView id={id} type="facility" initialFacility={facility} />;
}
