import React from 'react';
import { describe, expect, it, vi } from 'vitest';
import { render } from '@testing-library/react';
import { Providers } from '../providers';

const toasterPropsSpy = vi.fn();

vi.mock('@/components/ui/sonner', () => ({
  Toaster: (props: Record<string, unknown>) => {
    toasterPropsSpy(props);
    return <div data-testid="toaster" />;
  },
}));

vi.mock('@/features/auth/context/auth-context', () => ({
  AuthProvider: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));

vi.mock('@/components/ui/tooltip', () => ({
  TooltipProvider: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));

describe('Providers', () => {
  it('cấu hình Toaster ở góc trên bên phải với offset 80px', () => {
    toasterPropsSpy.mockClear();
    render(
      <Providers>
        <div>App</div>
      </Providers>,
    );

    expect(toasterPropsSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        position: 'top-right',
        offset: 80,
      }),
    );
  });
});
