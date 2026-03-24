import * as SecureStore from 'expo-secure-store';
import type { ApiErrorResponse, ApiSuccessResponse, PaginatedResponse } from '@spectra/shared';

const API_URL = process.env.EXPO_PUBLIC_API_URL ?? 'http://localhost:4000';
const COOKIE_STORE_KEY = 'spectra-auth_cookie';

type RequestOptions = {
  method?: 'GET' | 'POST' | 'PUT' | 'DELETE' | 'PATCH';
  body?: unknown;
  params?: Record<string, string | number | boolean | undefined | null>;
  headers?: Record<string, string>;
};

class ApiError extends Error {
  status: number;
  details?: unknown;

  constructor(message: string, status: number, details?: unknown) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.details = details;
  }
}

async function getAuthHeaders(): Promise<Record<string, string>> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  // BetterAuth expo plugin stores cookies as JSON in SecureStore.
  // Reconstruct the Cookie header so API requests are authenticated.
  const cookieJson = await SecureStore.getItemAsync(COOKIE_STORE_KEY);
  if (cookieJson) {
    try {
      const cookies = JSON.parse(cookieJson);
      const cookieStr = Object.entries(cookies)
        .map(([key, val]) => {
          const v = val as { value?: string };
          return v.value !== undefined ? `${key}=${v.value}` : `${key}=${val}`;
        })
        .join('; ');
      if (cookieStr) {
        headers['Cookie'] = cookieStr;
      }
    } catch {
      // Invalid cookie JSON, skip
    }
  }
  return headers;
}

function buildUrl(path: string, params?: RequestOptions['params']): string {
  const url = new URL(path, API_URL);
  if (params) {
    Object.entries(params).forEach(([key, value]) => {
      if (value !== undefined && value !== null) {
        url.searchParams.set(key, String(value));
      }
    });
  }
  return url.toString();
}

async function request<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const { method = 'GET', body, params, headers: customHeaders } = options;
  const authHeaders = await getAuthHeaders();

  const config: RequestInit = {
    method,
    headers: {
      ...authHeaders,
      ...customHeaders,
    },
    credentials: 'include',
  };

  if (body && method !== 'GET') {
    config.body = JSON.stringify(body);
  }

  const url = buildUrl(path, params);
  const response = await fetch(url, config);

  if (!response.ok) {
    let errorData: ApiErrorResponse | undefined;
    try {
      errorData = await response.json();
    } catch {
      // Response body may not be JSON
    }
    throw new ApiError(
      errorData?.error ?? `Request failed with status ${response.status}`,
      response.status,
      errorData?.details,
    );
  }

  // Handle 204 No Content
  if (response.status === 204) {
    return undefined as T;
  }

  return response.json();
}

export const api = {
  get<T>(path: string, params?: RequestOptions['params']): Promise<T> {
    return request<T>(path, { method: 'GET', params });
  },

  post<T>(path: string, body?: unknown): Promise<T> {
    return request<T>(path, { method: 'POST', body });
  },

  put<T>(path: string, body?: unknown): Promise<T> {
    return request<T>(path, { method: 'PUT', body });
  },

  patch<T>(path: string, body?: unknown): Promise<T> {
    return request<T>(path, { method: 'PATCH', body });
  },

  delete<T>(path: string): Promise<T> {
    return request<T>(path, { method: 'DELETE' });
  },

  // Upload a file via multipart form data
  async upload<T>(path: string, formData: FormData): Promise<T> {
    const url = buildUrl(path);
    const authHeaders = await getAuthHeaders();
    // Remove Content-Type for multipart - let fetch set the boundary
    delete authHeaders['Content-Type'];
    const response = await fetch(url, {
      method: 'POST',
      body: formData,
      headers: authHeaders,
      credentials: 'include',
    });

    if (!response.ok) {
      let errorData: ApiErrorResponse | undefined;
      try {
        errorData = await response.json();
      } catch {
        // Response body may not be JSON
      }
      throw new ApiError(
        errorData?.error ?? `Upload failed with status ${response.status}`,
        response.status,
        errorData?.details,
      );
    }

    return response.json();
  },
};

export { ApiError };
export type { ApiSuccessResponse, PaginatedResponse };
