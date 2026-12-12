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
  children,
}: {
  listLabel: string;
  scope: ReviewScope;
  children: React.ReactNode;
}) {
  const [tab, setTab] = useState<'list' | 'revisions'>('list');

  useEffect(() => {
    if (new URLSearchParams(window.location.search).get('tab') === 'revisions') {
      setTab('revisions');
    }
  }, []);

  return (
    <div className="space-y-2">
      <div role="group" aria-label="Chọn nội dung" className="mx-auto flex max-w-7xl gap-2 px-4 pt-4 sm:px-6 lg:px-8">
        {(
          [
            ['list', listLabel],
            ['revisions', 'Bản chỉnh sửa hồ sơ'],
          ] as const
        ).map(([key, label]) => (
          <Button
            key={key}
            type="button"
            variant={tab === key ? 'default' : 'outline'}
            aria-pressed={tab === key}
            className="rounded-xl text-xs font-bold"
            onClick={() => setTab(key)}
          >
            {label}
          </Button>
        ))}
      </div>
      {tab === 'list' ? (
        children
      ) : (
        <div className="mx-auto max-w-7xl px-4 py-4 sm:px-6 lg:px-8">
          <RevisionReviewPanel {...scope} />
        </div>
      )}
    </div>
  );
}
