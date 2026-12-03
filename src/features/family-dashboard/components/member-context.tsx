'use client';

import { createContext } from 'react';

/** Shared member info passed from page → layout (breadcrumb) */
export interface MemberContextValue {
  id: string | null;
  name: string | null;
}

export const MemberContext = createContext<MemberContextValue>({ id: null, name: null });
