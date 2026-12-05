/** Lớp HTTP mỏng: JSON, Bearer token, chuẩn hoá lỗi thành `ApiFailure`. */
import type { ApiError } from '../contracts/api';
import { ApiFailure } from './transport';
import type { ClientErrorCode } from './transport';

export interface HttpOptions {
  fetchImpl?: typeof fetch;
  getToken: () => string | null;
  onUnauthorized: () => void;
}

export interface RequestOpts {
  /** false cho `/api/auth/*` và `GET /api/content` (không gửi Bearer). */
  auth?: boolean;
}

export interface Http {
  request<T = void>(method: string, path: string, body?: unknown, opts?: RequestOpts): Promise<T>;
}

/** Mã lỗi suy ra từ status khi thân phản hồi không có `code` dùng được. */
export function codeFromStatus(status: number): ClientErrorCode {
  switch (status) {
    case 400:
      return 'validation';
    case 401:
      return 'unauthorized';
    case 403:
      return 'locked';
    case 404:
      return 'notFound';
    case 429:
      return 'rateLimited';
    case 502:
    case 503:
    case 504:
      return 'network';
    default:
      return 'internal';
  }
}

function parseApiError(text: string): ApiError | null {
  if (!text) return null;
  try {
    const value: unknown = JSON.parse(text);
    if (value && typeof value === 'object' && typeof (value as { code?: unknown }).code === 'string') {
      const code = (value as { code: string }).code;
      if (code.length > 0) return value as ApiError;
    }
  } catch {
    // thân không phải JSON
  }
  return null;
}

export function createHttp(options: HttpOptions): Http {
  const doFetch: typeof fetch = options.fetchImpl ?? ((input, init) => fetch(input, init));

  async function request<T = void>(
    method: string,
    path: string,
    body?: unknown,
    opts?: RequestOpts,
  ): Promise<T> {
    const withAuth = opts?.auth !== false;
    const headers: Record<string, string> = { Accept: 'application/json' };
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    if (withAuth) {
      const token = options.getToken();
      if (token) headers.Authorization = `Bearer ${token}`;
    }

    let response: Response;
    let text: string;
    try {
      response = await doFetch(path, {
        method,
        headers,
        body: body === undefined ? undefined : JSON.stringify(body),
      });
      text = await response.text();
    } catch {
      throw new ApiFailure(0, 'network');
    }

    if (!response.ok) {
      const error = parseApiError(text);
      const code: ClientErrorCode = error?.code ?? codeFromStatus(response.status);
      if (response.status === 401 && withAuth && code !== 'invalidCredentials') options.onUnauthorized();
      throw new ApiFailure(response.status, code, error);
    }

    if (text.trim() === '') return undefined as T;
    try {
      return JSON.parse(text) as T;
    } catch {
      throw new ApiFailure(0, 'network');
    }
  }

  return { request };
}
