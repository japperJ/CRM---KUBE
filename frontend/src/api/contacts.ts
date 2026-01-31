import { apiClient } from './client';

export interface Contact {
  id: string;
  organizationId: string;
  firstName: string;
  lastName: string;
  companyId?: string;
  company?: { id: string; name: string };
  linkedin?: string;
  emails?: Array<{ id: string; email: string }>;
  phones?: Array<{ id: string; number: string; type?: string }>;
  createdAt: string;
  updatedAt: string;
  deletedAt?: string;
}

export interface ContactCreatePayload {
  firstName: string;
  lastName: string;
  organizationId: string;
  companyId?: string;
  linkedin?: string;
  emails?: string[];
  phones?: Array<{ number: string; type?: string }>;
}

export interface ContactUpdatePayload {
  firstName?: string;
  lastName?: string;
  companyId?: string;
  linkedin?: string;
  emails?: string[];
  phones?: Array<{ number: string; type?: string }>;
}

export interface ContactListResponse {
  data: Contact[];
  meta: {
    total: number;
    page: number;
    limit: number;
  };
}

export const contactsApi = {
  list: (params?: { page?: number; limit?: number; q?: string }, config?: any) =>
    apiClient.get<ContactListResponse>('/v1/contacts', { params, ...(config || {}) }),
  
  get: (id: string, config?: any) =>
    apiClient.get<{ data: Contact }>(`/v1/contacts/${id}`, config),
  
  create: (data: ContactCreatePayload) =>
    apiClient.post<{ data: Contact }>('/v1/contacts', data),
  
  update: (id: string, data: ContactUpdatePayload) =>
    apiClient.put<{ data: Contact }>(`/v1/contacts/${id}`, data),
  
  delete: (id: string) =>
    apiClient.delete(`/v1/contacts/${id}`),
};
