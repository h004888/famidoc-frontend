import React from 'react';
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { FacilityUnifiedContractsView } from '../facility-unified-contracts-view';

describe('FacilityUnifiedContractsView (/facility/contracts)', () => {
  it('renders B2B tab before 4-party tab and defaults to B2B', () => {
    render(
      <FacilityUnifiedContractsView
        initialFourPartyContracts={[]}
        initialB2bContracts={[]}
      />,
    );

    const tabs = screen.getAllByRole('tab');
    expect(tabs).toHaveLength(2);
    expect(tabs[0]).toHaveTextContent(/Hợp đồng B2B \(2 bên\)/i);
    expect(tabs[1]).toHaveTextContent(/Hợp đồng 4 bên/i);
    expect(tabs[0]).toHaveAttribute('aria-selected', 'true');
    expect(tabs[1]).toHaveAttribute('aria-selected', 'false');
    expect(screen.queryByRole('columnheader', { name: /Mã hợp đồng/i })).not.toBeInTheDocument();
  });

  it('keeps B2B tab first when initialTypeFilter is FOUR_PARTY', () => {
    render(
      <FacilityUnifiedContractsView
        initialTypeFilter="FOUR_PARTY"
        initialFourPartyContracts={[]}
        initialB2bContracts={[]}
      />,
    );

    const tabs = screen.getAllByRole('tab');
    expect(tabs[0]).toHaveTextContent(/Hợp đồng B2B \(2 bên\)/i);
    expect(tabs[1]).toHaveTextContent(/Hợp đồng 4 bên/i);
    expect(tabs[0]).toHaveAttribute('aria-selected', 'false');
    expect(tabs[1]).toHaveAttribute('aria-selected', 'true');
  });
});
