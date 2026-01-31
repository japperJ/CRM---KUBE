import { apiClient } from './client';

export interface Activity {
  id: string;
  organizationId: string;
  type: string;
  subject?: string;
  description?: string;
  contactId?: string;
  userId?: string | null;
  leadId?: string;
  opportunityId?: string;
  contact?: { id: string; firstName: string; lastName: string };
  user?: { id: string; name?: string; email?: string } | null;
  lead?: { id: string; title?: string };
  opportunity?: { id: string; name: string };
  dueDate?: string;
  completedAt?: string;
  metadata?: Record<string, any>;
  createdAt: string;
  updatedAt: string;
}

export interface ActivityCreatePayload {
  type: string;
  subject?: string;
  description?: string;
  contactId?: string;
  leadId?: string;
  opportunityId?: string;
  dueDate?: string;
  completedAt?: string;
  metadata?: Record<string, any>;
}

export interface ActivityUpdatePayload {
  type?: string;
  subject?: string;
  description?: string;
  contactId?: string;
  leadId?: string;
  opportunityId?: string;
  dueDate?: string;
  completedAt?: string | null;
  metadata?: Record<string, any>;
}

export interface ActivityListResponse {
  data: Activity[];
  meta: {
    total: number;
    page: number;
    limit: number;
    totalPages: number;
  };
}

export const activitiesApi = {
  list: (params?: { 
    page?: number; 
    limit?: number; 
    type?: string;
    contactId?: string;
    leadId?: string;
    opportunityId?: string;
    completed?: 'true' | 'false';
  }, config?: any) =>
    apiClient.get<ActivityListResponse>('/v1/activities', { params, ...(config || {}) }),
  
  get: (id: string, config?: any) =>
    apiClient.get<{ data: Activity }>(`/v1/activities/${id}`, config),
  
  create: (data: ActivityCreatePayload) =>
    apiClient.post<{ data: Activity }>('/v1/activities', data),
  
  update: (id: string, data: ActivityUpdatePayload) =>
    apiClient.patch<{ data: Activity }>(`/v1/activities/${id}`, data),
  
  delete: (id: string) =>
    apiClient.delete(`/v1/activities/${id}`),

  listByContact: (contactId: string, params?: { page?: number; limit?: number }, config?: any) =>
    apiClient.get<ActivityListResponse>(`/v1/contacts/${contactId}/activities`, { params, ...(config || {}) }),
  listByUser: (userId: string, params?: { page?: number; limit?: number }, config?: any) =>
    apiClient.get<ActivityListResponse>(`/v1/activities`, { params: { ...params, userId }, ...(config || {}) }),
};
