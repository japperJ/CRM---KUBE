import { apiClient } from './client';

export interface Company {
  id: string;
  organizationId: string;
  name: string;
  website?: string;
  address?: string;
  emails?: Array<{ id: string; email: string }>;
  phones?: Array<{ id: string; number: string; type?: string }>;
  createdAt: string;
  updatedAt: string;
  deletedAt?: string;
}

export interface CompanyListResponse {
  data: Company[];
  meta: {
    total: number;
    page: number;
    limit: number;
  };
}

export const companiesApi = {
  list: (params?: { page?: number; limit?: number; q?: string }, config?: any) =>
    apiClient.get<CompanyListResponse>('/v1/companies', { params, ...(config || {}) }),
  
  get: (id: string, config?: any) =>
    apiClient.get<{ data: Company }>(`/v1/companies/${id}`, config),
  
  create: (data: Partial<Company>) =>
    apiClient.post<{ data: Company }>('/v1/companies', data),
  
  update: (id: string, data: Partial<Company>) =>
    apiClient.put<{ data: Company }>(`/v1/companies/${id}`, data),
  
  delete: (id: string) =>
    apiClient.delete(`/v1/companies/${id}`),
};
