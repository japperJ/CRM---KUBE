import { apiClient } from './client';

export interface DashboardMetrics {
  total: number;
  openCount: number;
  closedWonCount: number;
  closedLostCount: number;
  pipelineValue: string; // decimal as string
  closedWonValue: string; // decimal as string
}

export interface TimeSeriesRow {
  month: string; // YYYY-MM or YYYY-MM-DD
  created_count: string;
  created_value: string;
  won_count: string;
  won_value: string;
}

export const reportsApi = {
  getDashboardMetrics: (params?: { startDate?: string; endDate?: string; ownerId?: string; stage?: string }, config?: any) =>
    apiClient.get<{ data: DashboardMetrics }>('/v1/reports/dashboard-metrics', { params, ...(config || {}) }),

  getOpportunitiesTimeseries: (params?: { startDate?: string; endDate?: string; ownerId?: string; granularity?: 'month'|'day' }, config?: any) =>
    apiClient.get<{ data: TimeSeriesRow[] }>('/v1/reports/opportunities-timeseries', { params, ...(config || {}) }),
  // bundled dashboard: metrics, timeseries, recentActivities
  getDashboardBundle: (params?: { startDate?: string; endDate?: string; ownerId?: string; limit?: number }, config?: any) =>
    apiClient.get<any>('/v1/reports/dashboard', { params, ...(config || {}) }),
  // owner-scoped bundled dashboard: server derives owner from authenticated user
  getDashboardMine: (params?: { startDate?: string; endDate?: string; limit?: number }, config?: any) =>
    apiClient.get<any>('/v1/reports/dashboard/mine', { params, ...(config || {}) }),
};

export default reportsApi;
