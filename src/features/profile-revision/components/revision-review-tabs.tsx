'use client';

import React, { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { RevisionReviewPanel, type ReviewScope } from './revision-review-panel';

/**
 * Thêm tab "Bản chỉnh sửa hồ sơ" bên cạnh màn quản lý sẵn có.
 * `?tab=revisions` mở thẳng tab này (dùng cho liên kết từ thông báo).
 */
export function RevisionReviewTabs({
  listLabel,
  scope,
  pageTitle,
  pageSubtitle,
  children,
}: {
  listLabel: string;
  scope: ReviewScope;
  pageTitle?: string;
  pageSubtitle?: string;
  children: React.ReactNode;
}) {
  const [tab, setTab] = useState<'list' | 'revisions'>('list');
  const [pendingCount, setPendingCount] = useState<number | null>(null);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (new URLSearchParams(window.location.search).get('tab') === 'revisions') {
      setTab('revisions');
    }
  }, []);

  const switchTab = (next: 'list' | 'revisions') => {
    setTab(next);
    if (typeof window === 'undefined') return;
    const url = new URL(window.location.href);
    if (next === 'revisions') {
      url.searchParams.set('tab', 'revisions');
    } else {
      url.searchParams.delete('tab');
    }
    window.history.replaceState({}, '', `${url.pathname}${url.search}${url.hash}`);
  };

  return (
    <div className="space-y-2">
      {pageTitle && (
        <div className="mx-auto max-w-7xl px-4 pt-5 sm:px-6 lg:px-8">
          {pageSubtitle && (
            <p className="mb-1 text-xs font-semibold uppercase tracking-wider text-primary">
              {pageSubtitle}
            </p>
          )}
          <h1 className="text-xl font-bold tracking-tight text-foreground sm:text-2xl">
            {pageTitle}
          </h1>
        </div>
      )}
      <div
        role="tablist"
        aria-label="Chọn nội dung quản lý"
        className="mx-auto flex max-w-7xl flex-wrap gap-2 px-4 pt-4 sm:px-6 lg:px-8"
        onKeyDown={(e) => {
          if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
            e.preventDefault();
            const next = tab === 'list' ? 'revisions' : 'list';
            switchTab(next);
            document.getElementById(`tab-${next}`)?.focus();
          }
        }}
      >
        {(
          [
            ['list', listLabel],
            ['revisions', 'Bản chỉnh sửa hồ sơ'],
          ] as const
        ).map(([key, label]) => {
          const isSelected = tab === key;
          return (
            <Button
              key={key}
              id={`tab-${key}`}
              type="button"
              role="tab"
              aria-selected={isSelected}
              aria-controls={`tabpanel-${key}`}
              variant={isSelected ? 'default' : 'outline'}
              className="rounded-md text-xs font-bold gap-2"
              onClick={() => switchTab(key)}
            >
              <span>{label}</span>
              {key === 'revisions' && pendingCount !== null && pendingCount > 0 && (
                <span
                  className={`inline-flex items-center justify-center rounded-full px-1.5 py-0.5 text-xs font-bold tabular-nums leading-none ${
                    isSelected
                      ? 'bg-primary-foreground/20 text-primary-foreground'
                      : 'bg-primary-soft text-primary'
                  }`}
                >
                  {pendingCount}
                </span>
              )}
            </Button>
          );
        })}
      </div>

      {tab === 'list' ? (
        <div role="tabpanel" id="tabpanel-list" aria-labelledby="tab-list">
          {children}
        </div>
      ) : (
        <div
          role="tabpanel"
          id="tabpanel-revisions"
          aria-labelledby="tab-revisions"
          className="mx-auto max-w-7xl px-4 py-4 sm:px-6 lg:px-8"
        >
          <RevisionReviewPanel {...scope} onCountChange={setPendingCount} />
        </div>
      )}
    </div>
  );
}
