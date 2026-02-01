import { apiClient } from './client';
import axios from 'axios';

const AUTH_BASE_URL = import.meta.env.VITE_AUTH_URL || '/auth';

const authClient = axios.create({
  baseURL: AUTH_BASE_URL,
  withCredentials: true,
});

authClient.interceptors.request.use((config) => {
  const token = localStorage.getItem('accessToken');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

export interface Company {
  id: string;
  name: string;
  organizationId: string;
}

export interface User {
  id: string;
  organizationId: string;
  email: string;
  phone?: string;
  name?: string;
  role: string;
  createdAt: string;
}

export interface UserCreatePayload {
  email: string;
  password: string;
  name?: string;
  phone?: string;
  organizationId: string;
}

export interface UserUpdatePayload {
  name?: string;
  phone?: string;
  password?: string;
  role?: string;
}

export interface UserListResponse {
  data: User[];
  meta: {
    total: number;
    page: number;
    limit: number;
  };
}

export const usersApi = {
  list: (params?: { page?: number; limit?: number; q?: string }) =>
    apiClient.get<UserListResponse>('/v1/users', { params }),
  
  get: (id: string) =>
    apiClient.get<{ data: User }>(`/v1/users/${id}`),
  
  getCurrentUser: () =>
    apiClient.get<{ data: User }>('/v1/users/me'),
  
  create: (data: UserCreatePayload) =>
    authClient.post<{ user: User; accessToken: string; refreshToken: string }>('/register', data),
  
  update: (id: string, data: UserUpdatePayload) =>
    apiClient.put<{ data: User }>(`/v1/users/${id}`, data),
  
  delete: (id: string) =>
    apiClient.delete(`/v1/users/${id}`),
};
