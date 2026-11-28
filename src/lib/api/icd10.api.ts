import { unwrapApiEnvelope } from './envelope';
import { httpClient } from './http-client';

export interface Icd10Item {
  code: string;
  nameVi: string;
  nameEn: string | null;
  chapter: string | null;
  daggerAsterisk: string | null;
  allowedAsPrimary: boolean;
  longTermEligible: boolean;
}

export interface SearchIcd10Params {
  q: string;
  primaryOnly?: boolean;
  limit?: number;
}

const path = '/api/v1/icd10';

export const icd10Api = {
  async search(params: SearchIcd10Params, signal?: AbortSignal) {
    return unwrapApiEnvelope<Icd10Item[]>(
      await httpClient.get(
        path,
        {
          q: params.q,
          ...(params.primaryOnly !== undefined
            ? { primaryOnly: String(params.primaryOnly) }
            : {}),
          ...(params.limit !== undefined ? { limit: params.limit } : {}),
        },
        { signal, cache: 'no-store' },
      ),
    );
  },
};
