import axios from 'axios';

const API_BASE_URL = import.meta.env.VITE_API_URL || '/api';
const AUTH_API_URL = import.meta.env.VITE_AUTH_URL || '/auth';

export const apiClient = axios.create({
  baseURL: API_BASE_URL,
  withCredentials: true,
});

apiClient.interceptors.request.use((config) => {
  const token = localStorage.getItem('accessToken');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

let isRefreshing = false;
let refreshSubscribers: ((token: string) => void)[] = [];

function subscribeTokenRefresh(callback: (token: string) => void) {
  refreshSubscribers.push(callback);
}

function onTokenRefreshed(token: string) {
  refreshSubscribers.forEach((callback) => callback(token));
  refreshSubscribers = [];
}

async function refreshAccessToken(): Promise<string | null> {
  try {
    const response = await axios.post(
      `${AUTH_API_URL}/refresh`,
      {},
      { withCredentials: true }
    );
    const accessToken = response.data.accessToken || null;
    if (accessToken) {
      localStorage.setItem('accessToken', accessToken);
    }
    return accessToken;
  } catch (error) {
    return null;
  }
}

apiClient.interceptors.response.use(
  (response) => response,
  async (error) => {
    const originalRequest = error.config || {};

    // Handle 429 Too Many Requests with retry + backoff
    const status = error.response?.status;

    // ensure we have a retry counter
    originalRequest._retryCount = originalRequest._retryCount || 0;
    const MAX_RETRIES = 4;
    // If the request opted out of 429 retries, fail fast
    const noRetryFlag = originalRequest.no429Retry || (originalRequest.headers && (originalRequest.headers['x-no-retry'] === '1' || originalRequest.headers['x-no-retry'] === 1));
    if (status === 429 && noRetryFlag) {
      return Promise.reject(error);
    }

    if (status === 429 && originalRequest._retryCount < MAX_RETRIES) {
      originalRequest._retryCount += 1;

      // Prefer Retry-After header if present (can be seconds or HTTP-date)
      const retryAfter = error.response.headers?.['retry-after'];
      let delayMs = 0;

      if (retryAfter) {
        const asInt = parseInt(retryAfter, 10);
        if (!isNaN(asInt)) {
          delayMs = asInt * 1000;
        } else {
          // try parse HTTP-date
          const date = new Date(retryAfter);
          if (!Number.isNaN(date.getTime())) {
            delayMs = Math.max(0, date.getTime() - Date.now());
          }
        }
      }

      // exponential backoff base (ms)
      const BASE_DELAY = 250;
      if (!delayMs) {
        // jittered exponential backoff
        const backoff = BASE_DELAY * Math.pow(2, originalRequest._retryCount - 1);
        const jitter = Math.floor(Math.random() * BASE_DELAY);
        delayMs = backoff + jitter;
      }

      await new Promise((res) => setTimeout(res, delayMs));
      return apiClient(originalRequest);
    }

    // Existing 401 refresh logic
    if (status !== 401 || originalRequest._retry) {
      return Promise.reject(error);
    }

    originalRequest._retry = true;

    if (!isRefreshing) {
      isRefreshing = true;

      try {
        const newToken = await refreshAccessToken();

        if (newToken) {
          onTokenRefreshed(newToken);
          return apiClient(originalRequest);
        } else {
          window.location.href = '/login';
          return Promise.reject(error);
        }
      } catch (refreshError) {
        window.location.href = '/login';
        return Promise.reject(refreshError);
      } finally {
        isRefreshing = false;
        refreshSubscribers = [];
      }
    }

    return new Promise((resolve) => {
      subscribeTokenRefresh((token: string) => {
        originalRequest.headers = originalRequest.headers || {};
        originalRequest.headers.Authorization = `Bearer ${token}`;
        resolve(apiClient(originalRequest));
      });
    });
  }
);
