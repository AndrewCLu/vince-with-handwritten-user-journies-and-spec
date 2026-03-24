import type { ApiErrorResponse, DownloadUrlResponse, UploadUrlResponse } from '@spectra/shared';
import { v4 as uuidv4 } from 'uuid';
import { emitSessionTimeout } from '@/lib/session-timeout';

const ABSOLUTE_URL_REGEX = /^(https?:)?\/\//i;
const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4001'; // pragma: allowlist secret

type ApiCallNotifier = (entry: {
  method: string;
  url: string;
  status: number | null;
  durationMs: number | null;
}) => void;

let apiCallNotifier: ApiCallNotifier | null = null;

export function setApiCallNotifier(notifier: ApiCallNotifier | null) {
  apiCallNotifier = notifier;
}

export class ApiError extends Error {
  constructor(
    public status: number,
    public body: ApiErrorResponse,
  ) {
    super(body.error);
    this.name = 'ApiError';
  }
}

async function handleResponse<T>(response: Response): Promise<T> {
  if (!response.ok) {
    let body: ApiErrorResponse;
    try {
      body = await response.json();
    } catch {
      body = { error: `Request failed with status ${response.status}` };
    }

    if (response.status === 401) {
      emitSessionTimeout();
      body = { ...body, error: 'Session expired. Please sign in again to continue.' };
    }

    throw new ApiError(response.status, body);
  }

  if (response.status === 204) {
    return undefined as T;
  }

  return response.json();
}

function buildUrl(
  path: string,
  params?: Record<string, string | number | boolean | undefined>,
): string {
  const url = new URL(path, API_URL);
  if (params) {
    Object.entries(params).forEach(([key, value]) => {
      if (value !== undefined) {
        url.searchParams.set(key, String(value));
      }
    });
  }
  return url.toString();
}

export async function apiGet<T>(
  path: string,
  params?: Record<string, string | number | boolean | undefined>,
): Promise<T> {
  const url = buildUrl(path, params);
  const start = Date.now();
  let status: number | null = null;
  try {
    const response = await fetch(url, {
      method: 'GET',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
    });
    status = response.status;
    return handleResponse<T>(response);
  } finally {
    apiCallNotifier?.({ method: 'GET', url: path, status, durationMs: Date.now() - start });
  }
}

export async function apiPost<T>(path: string, body?: unknown): Promise<T> {
  const start = Date.now();
  let status: number | null = null;
  try {
    const response = await fetch(buildUrl(path), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: body ? JSON.stringify(body) : undefined,
    });
    status = response.status;
    return handleResponse<T>(response);
  } finally {
    apiCallNotifier?.({ method: 'POST', url: path, status, durationMs: Date.now() - start });
  }
}

export async function apiPut<T>(path: string, body?: unknown): Promise<T> {
  const start = Date.now();
  let status: number | null = null;
  try {
    const response = await fetch(buildUrl(path), {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: body ? JSON.stringify(body) : undefined,
    });
    status = response.status;
    return handleResponse<T>(response);
  } finally {
    apiCallNotifier?.({ method: 'PUT', url: path, status, durationMs: Date.now() - start });
  }
}

export async function apiPatch<T>(path: string, body?: unknown): Promise<T> {
  const start = Date.now();
  let status: number | null = null;
  try {
    const response = await fetch(buildUrl(path), {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: body ? JSON.stringify(body) : undefined,
    });
    status = response.status;
    return handleResponse<T>(response);
  } finally {
    apiCallNotifier?.({ method: 'PATCH', url: path, status, durationMs: Date.now() - start });
  }
}

export async function apiDelete<T = void>(path: string): Promise<T> {
  const start = Date.now();
  let status: number | null = null;
  try {
    const response = await fetch(buildUrl(path), {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
    });
    status = response.status;
    return handleResponse<T>(response);
  } finally {
    apiCallNotifier?.({ method: 'DELETE', url: path, status, durationMs: Date.now() - start });
  }
}

/**
 * Uploads a file to S3-compatible storage via pre-signed URL.
 * 1. Requests a pre-signed upload URL from the backend
 * 2. PUTs the file directly to S3
 * 3. Returns the storage key for database storage
 */
export async function apiUploadFile(
  file: File,
  folder: string,
  onProgress?: (percent: number) => void,
): Promise<string> {
  const key = `${folder}/${uuidv4()}-${file.name}`;

  const { data } = await apiPost<{ data: UploadUrlResponse }>('/api/storage/upload-url', {
    key,
    contentType: file.type || 'application/octet-stream',
  });

  await new Promise<void>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('PUT', data.uploadUrl);
    xhr.setRequestHeader('Content-Type', file.type || 'application/octet-stream');

    if (onProgress) {
      xhr.upload.onprogress = (e) => {
        if (e.lengthComputable) {
          onProgress(Math.round((e.loaded / e.total) * 100));
        }
      };
    }

    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        resolve();
      } else {
        reject(new Error(`Upload failed with status ${xhr.status}`));
      }
    };

    xhr.onerror = () => reject(new Error('Upload failed'));
    xhr.send(file);
  });

  return data.fileUrl;
}

/**
 * Resolves a stored file key to a temporary download URL.
 * If the provided value is already a URL, it's returned unchanged.
 */
export async function resolveStorageFileUrl(fileUrl: string): Promise<string> {
  if (ABSOLUTE_URL_REGEX.test(fileUrl) || fileUrl.startsWith('data:')) {
    return fileUrl;
  }

  const { data } = await apiPost<{ data: DownloadUrlResponse }>('/api/storage/download-url', {
    key: fileUrl,
  });

  return data.downloadUrl;
}
