import { apiClient } from './client';

export interface Opportunity {
  id: string;
  organizationId: string;
  accountId: string;
  name: string;
  description?: string;
  value?: number;
  stage: string;
  probability?: number;
  closeDate?: string;
  account?: { id: string; name: string };
  contactId?: string | null;
  ownerId?: string | null;
  contact?: { id: string; firstName: string; lastName: string } | null;
  owner?: { id: string; name?: string; email?: string } | null;
  createdAt: string;
  updatedAt: string;
  deletedAt?: string;
}

export interface OpportunityListResponse {
  data: Opportunity[];
  meta: {
    total: number;
    page: number;
    limit: number;
  };
}

export const dealsApi = {
  list: (params?: { page?: number; limit?: number; stage?: string; contactId?: string; accountId?: string; ownerId?: string; q?: string }, config?: any) =>
    apiClient.get<OpportunityListResponse>('/v1/opportunities', { params, ...(config || {}) }),
  
  get: (id: string, config?: any) =>
    apiClient.get<{ data: Opportunity }>(`/v1/opportunities/${id}`, config),
  
  create: (data: Partial<Opportunity>) =>
    apiClient.post<{ data: Opportunity }>('/v1/opportunities', data),
  
  update: (id: string, data: Partial<Opportunity>) =>
    apiClient.put<{ data: Opportunity }>(`/v1/opportunities/${id}`, data),
  
  delete: (id: string) =>
    apiClient.delete(`/v1/opportunities/${id}`),
};
