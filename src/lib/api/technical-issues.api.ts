import { unwrapApiEnvelope } from './envelope';
import { httpClient } from './http-client';

export type TechnicalIssueArea = 'VIDEO_CALL' | 'CHAT' | 'MEDICAL_RECORD' | 'OTHER';
export type TechnicalIssueStatus = 'OPEN' | 'IN_REVIEW' | 'RESOLVED' | 'CLOSED';

export interface TechnicalIssueItem {
  id: string;
  reportCode: string;
  reporterUserId: string;
  reporterRole: string;
  encounterId: string | null;
  area: TechnicalIssueArea;
  issueType: string;
  description: string;
  context: Record<string, string | number | boolean | null>;
  status: TechnicalIssueStatus;
  resolutionNote: string | null;
  resolvedAt: string | null;
  createdAt: string;
  updatedAt: string;
  reporter?: { id: string; fullName: string; role: string };
  encounter?: {
    id: string;
    encounterType: string;
    scheduledDate: string;
    encounterStatus: string;
  } | null;
  /** Chỉ có ở phản hồi tạo mới: true nếu báo lỗi bị gộp vào báo lỗi đang mở trước đó. */
  duplicate?: boolean;
}

export interface TechnicalIssuePage {
  items: TechnicalIssueItem[];
  total: number;
  page: number;
  limit: number;
}

export interface CreateTechnicalIssuePayload {
  area: TechnicalIssueArea;
  issueType: string;
  description: string;
  encounterId?: string;
  context?: Record<string, string | number | boolean | null>;
}

export const technicalIssuesApi = {
  create: async (payload: CreateTechnicalIssuePayload): Promise<TechnicalIssueItem> =>
    unwrapApiEnvelope<TechnicalIssueItem>(
      await httpClient.post('/api/v1/technical-issues', payload),
    ),
  list: async (params?: {
    status?: TechnicalIssueStatus;
    area?: TechnicalIssueArea;
    page?: number;
    limit?: number;
  }): Promise<TechnicalIssuePage> =>
    unwrapApiEnvelope<TechnicalIssuePage>(
      await httpClient.get('/api/v1/technical-issues', params, { cache: 'no-store' }),
    ),
  detail: async (id: string): Promise<TechnicalIssueItem> =>
    unwrapApiEnvelope<TechnicalIssueItem>(
      await httpClient.get(`/api/v1/technical-issues/${encodeURIComponent(id)}`),
    ),
  updateStatus: async (
    id: string,
    payload: { status: 'IN_REVIEW' | 'RESOLVED' | 'CLOSED'; note?: string },
  ): Promise<TechnicalIssueItem> =>
    unwrapApiEnvelope<TechnicalIssueItem>(
      await httpClient.patch(`/api/v1/technical-issues/${encodeURIComponent(id)}/status`, payload),
    ),
};
