import type { TokenResponse } from './types';
import { ApiError } from './errors';

export { ApiError };

export const USE_MOCK = (import.meta.env.VITE_USE_MOCK ?? 'true') !== 'false';
export const API_BASE_URL: string = import.meta.env.VITE_API_BASE_URL ?? 'http://localhost:8080/api/v1';

const ACCESS_KEY = 'safegate.accessToken';
const REFRESH_KEY = 'safegate.refreshToken';
const SOCIETY_KEY = 'safegate.societyId';

function read(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}
function write(key: string, value: string | null) {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, value);
  } catch {
    /* storage unavailable: session lives in memory only */
  }
}

export const tokens = {
  get access() { return read(ACCESS_KEY); },
  get refresh() { return read(REFRESH_KEY); },
  save(t: Pick<TokenResponse, 'accessToken' | 'refreshToken'>) {
    write(ACCESS_KEY, t.accessToken);
    write(REFRESH_KEY, t.refreshToken);
  },
  clear() {
    write(ACCESS_KEY, null);
    write(REFRESH_KEY, null);
  },
};

export const societyContext = {
  get id() { return read(SOCIETY_KEY); },
  set(id: string | null) { write(SOCIETY_KEY, id); },
};

/** Called when the session can't be recovered (refresh failed). Set by AuthProvider. */
let onSessionExpired: () => void = () => {};
export function setSessionExpiredHandler(fn: () => void) {
  onSessionExpired = fn;
}

type Query = Record<string, string | number | boolean | null | undefined>;
interface Options { query?: Query; body?: unknown; auth?: boolean }

function buildQuery(query?: Query): string {
  if (!query) return '';
  const params = new URLSearchParams();
  for (const [k, v] of Object.entries(query)) {
    if (v !== undefined && v !== null && v !== '') params.set(k, String(v));
  }
  const s = params.toString();
  return s ? `?${s}` : '';
}

// One refresh call shared by all requests that hit 401 at the same time (the refresh token rotates).
let refreshing: Promise<boolean> | null = null;
function refreshTokens(): Promise<boolean> {
  if (!refreshing) {
    refreshing = (async () => {
      const refreshToken = tokens.refresh;
      if (!refreshToken) return false;
      try {
        const res = await send<TokenResponse>('POST', '/auth/refresh', { body: { refreshToken }, auth: false });
        tokens.save(res);
        return true;
      } catch {
        return false;
      }
    })().finally(() => {
      refreshing = null;
    });
  }
  return refreshing;
}

async function send<T>(method: string, path: string, opts: Options = {}): Promise<T> {
  const auth = opts.auth !== false;
  const headers: Record<string, string> = { Accept: 'application/json' };
  const isForm = opts.body instanceof FormData;
  if (opts.body !== undefined && !isForm) headers['Content-Type'] = 'application/json';
  if (auth && tokens.access) headers.Authorization = `Bearer ${tokens.access}`;
  if (auth && societyContext.id) headers['X-Society-Id'] = societyContext.id;

  if (USE_MOCK) {
    // Demo mode only: the in-browser API is loaded on first use, so it is not part of the main bundle.
    const { handleMock } = await import('../mock/mockApi');
    return handleMock<T>(method, path, opts.query ?? {}, opts.body, headers);
  }

  let res: Response;
  try {
    res = await fetch(API_BASE_URL + path + buildQuery(opts.query), {
      method,
      headers,
      body: opts.body === undefined ? undefined : isForm ? (opts.body as FormData) : JSON.stringify(opts.body),
    });
  } catch {
    throw new ApiError(0, { code: 'NETWORK_ERROR', message: `Can't reach the server at ${API_BASE_URL}.` });
  }
  if (res.status === 204) return undefined as T;
  const text = await res.text();
  const data = text ? JSON.parse(text) : undefined;
  if (!res.ok) throw new ApiError(res.status, data ?? {});
  return data as T;
}

/** Authenticated request with one automatic refresh-and-retry on 401. */
export async function api<T>(method: string, path: string, opts: Options = {}): Promise<T> {
  try {
    return await send<T>(method, path, opts);
  } catch (e) {
    if (e instanceof ApiError && e.status === 401 && opts.auth !== false) {
      if (await refreshTokens()) return send<T>(method, path, opts);
      tokens.clear();
      onSessionExpired();
    }
    throw e;
  }
}

export const http = {
  get: <T>(path: string, query?: Query) => api<T>('GET', path, { query }),
  post: <T>(path: string, body?: unknown) => api<T>('POST', path, { body: body ?? {} }),
  put: <T>(path: string, body?: unknown) => api<T>('PUT', path, { body }),
  patch: <T>(path: string, body?: unknown) => api<T>('PATCH', path, { body }),
  del: <T>(path: string) => api<T>('DELETE', path),
};
