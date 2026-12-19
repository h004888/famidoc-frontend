import { unwrapApiEnvelope } from './envelope';
import { httpClient } from './http-client';

export type DrugCatalogStatus = 'ACTIVE' | 'PENDING_REVIEW' | 'REJECTED' | 'INACTIVE';

export interface DrugCatalogItem {
  id: string;
  registrationNumber?: string | null;
  brandName: string;
  activeIngredient: string;
  strength: string;
  dosageForm: string;
  packaging?: string | null;
  manufacturer?: string | null;
  unit: string;
  status: DrugCatalogStatus;
}

export interface SubmitManualDrugBody {
  registrationNumber?: string;
  brandName: string;
  activeIngredient: string;
  strength: string;
  dosageForm: string;
  unit: string;
}

export interface DrugImportResult {
  created: number;
  updated: number;
  errors: Array<{ row: number; message: string }>;
}

const doctorPath = '/api/v1/drug-catalog';
const adminPath = '/api/v1/admin/drug-catalog';

export const drugCatalogApi = {
  async search(q: string): Promise<DrugCatalogItem[]> {
    return unwrapApiEnvelope<DrugCatalogItem[]>(
      await httpClient.get(doctorPath, { q }, { cache: 'no-store' }),
    );
  },

  async submitManual(body: SubmitManualDrugBody): Promise<DrugCatalogItem> {
    return unwrapApiEnvelope<DrugCatalogItem>(
      await httpClient.post(`${doctorPath}/manual`, body),
    );
  },

  async importExcel(file: File): Promise<DrugImportResult> {
    const formData = new FormData();
    formData.append('file', file);
    return unwrapApiEnvelope<DrugImportResult>(
      await httpClient.post(`${adminPath}/import`, formData),
    );
  },

  async listCatalog(q = ''): Promise<DrugCatalogItem[]> {
    const trimmed = q.trim();
    return unwrapApiEnvelope<DrugCatalogItem[]>(
      await httpClient.get(
        adminPath,
        trimmed ? { q: trimmed } : undefined,
        { cache: 'no-store' },
      ),
    );
  },

  async listPending(): Promise<DrugCatalogItem[]> {
    return unwrapApiEnvelope<DrugCatalogItem[]>(
      await httpClient.get(`${adminPath}/pending`, undefined, { cache: 'no-store' }),
    );
  },

  async create(body: SubmitManualDrugBody): Promise<DrugCatalogItem> {
    return unwrapApiEnvelope<DrugCatalogItem>(await httpClient.post(adminPath, body));
  },

  async update(id: string, body: Partial<SubmitManualDrugBody>): Promise<DrugCatalogItem> {
    return unwrapApiEnvelope<DrugCatalogItem>(
      await httpClient.patch(`${adminPath}/${encodeURIComponent(id)}`, body),
    );
  },

  async remove(id: string): Promise<{ id: string; deleted?: boolean; deactivated?: boolean; status?: DrugCatalogStatus }> {
    return unwrapApiEnvelope<{ id: string; deleted?: boolean; deactivated?: boolean; status?: DrugCatalogStatus }>(
      await httpClient.delete(`${adminPath}/${encodeURIComponent(id)}`),
    );
  },

  async approve(id: string): Promise<DrugCatalogItem> {
    return unwrapApiEnvelope<DrugCatalogItem>(
      await httpClient.post(`${adminPath}/${encodeURIComponent(id)}/approve`),
    );
  },

  async reject(id: string, reason: string): Promise<DrugCatalogItem> {
    return unwrapApiEnvelope<DrugCatalogItem>(
      await httpClient.post(`${adminPath}/${encodeURIComponent(id)}/reject`, { reason }),
    );
  },

  async merge(id: string, targetId: string): Promise<DrugCatalogItem> {
    return unwrapApiEnvelope<DrugCatalogItem>(
      await httpClient.post(`${adminPath}/${encodeURIComponent(id)}/merge`, { targetId }),
    );
  },
};
