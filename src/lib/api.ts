import { API_BASE as BASE } from './apiBase';
import { getSupportSession } from './supportSession';

type RefreshTokens = { accessToken: string; refreshToken: string };

let pendingRefresh: Promise<RefreshTokens | null> | null = null;

/**
 * Runs at most one /auth/refresh at a time. Concurrent 401 handlers await the same work
 * instead of stamping multiple refresh calls (Strict Mode double-mount + parallel useApi hooks).
 */
function refreshAccessTokenSingleton(): Promise<RefreshTokens | null> {
  if (pendingRefresh) return pendingRefresh;
  pendingRefresh = (async (): Promise<RefreshTokens | null> => {
    const refreshToken = localStorage.getItem('refreshToken');
    if (!refreshToken) return null;
    try {
      const refreshRes = await fetch(`${BASE}/auth/refresh`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ refreshToken }),
        cache: 'no-store',
      });
      if (!refreshRes.ok) return null;
      const data = (await refreshRes.json()) as RefreshTokens;
      localStorage.setItem('accessToken', data.accessToken);
      localStorage.setItem('refreshToken', data.refreshToken);
      return data;
    } catch {
      return null;
    }
  })().finally(() => {
    pendingRefresh = null;
  });
  return pendingRefresh;
}

function mergeHeaders(extra?: HeadersInit): Record<string, string> {
  // UAT F6: inside a platform support session, every call names the grant it runs under.
  const grant = getSupportSession()?.grantId;
  return {
    'Content-Type': 'application/json',
    ...(grant ? { 'X-Support-Grant': grant } : {}),
    ...(typeof extra === 'object' && extra !== null && !(extra instanceof Headers)
      ? (extra as Record<string, string>)
      : {}),
  };
}

export const PERMISSION_DENIED_MESSAGE = "You don't have permission to do this.";
export const PERMISSION_DENIED_EVENT = 'app:permission-denied';
export const TERMS_REQUIRED_EVENT = 'app:terms-required';
export class PermissionDeniedError extends Error {
  constructor(message = PERMISSION_DENIED_MESSAGE) {
    super(message);
    this.name = 'PermissionDeniedError';
  }
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const tryRefresh401 =
    !path.startsWith('/auth/login') &&
    !path.startsWith('/auth/signup') &&
    path !== '/auth/refresh';

  const runFetch = (accessToken: string | null) => {
    const headers = mergeHeaders(options.headers as HeadersInit | undefined);
    if (accessToken) headers.Authorization = `Bearer ${accessToken}`;
    return fetch(`${BASE}${path}`, { ...options, headers, cache: 'no-store' });
  };

  let res = await runFetch(localStorage.getItem('accessToken'));

  if (res.status === 401 && tryRefresh401 && localStorage.getItem('refreshToken')) {
    const tokens = await refreshAccessTokenSingleton();
    if (tokens) {
      res = await runFetch(tokens.accessToken);
    } else {
      localStorage.removeItem('accessToken');
      localStorage.removeItem('refreshToken');
      window.location.href = '/login';
      throw new Error('Session expired');
    }
  }

  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: 'Request failed' }));
    if (res.status === 403 && err.code === 'TERMS_REQUIRED') {
      // Staff who haven't accepted the current terms — AuthContext shows the acceptance screen.
      window.dispatchEvent(new CustomEvent(TERMS_REQUIRED_EVENT));
      throw new Error(err.error || 'You must accept the Legal agreement & Privacy Policy to continue.');
    }
    if (res.status === 403) {
      // A 403 means "not allowed", never "signed out": no logout, no redirect. The generic server
      // message gets a friendly wording; a specific one (e.g. "Not one of your assigned courses") is kept.
      const generic = !err.error || err.error === 'Insufficient permissions' || err.error === 'Forbidden';
      const message = generic ? PERMISSION_DENIED_MESSAGE : err.error;
      // Only for actions (POST/PUT/PATCH/DELETE): a background GET a role can't read has always failed quietly.
      if ((options.method ?? 'GET').toUpperCase() !== 'GET') window.dispatchEvent(new CustomEvent(PERMISSION_DENIED_EVENT, { detail: { message } }));
      throw new PermissionDeniedError(message);
    }
    // `code` and `status` let a page react to a specific refusal (e.g. CONFIRM_LARGE_SEND: ask again).
    throw Object.assign(new Error(err.error || 'Request failed'), { code: err.code as string | undefined, status: res.status });
  }

  if (res.status === 204) return undefined as T;
  return res.json();
}

/** A plain-text download (e.g. a CSV report) with the same sign-in handling as request(). */
async function requestText(path: string): Promise<string> {
  const send = (t: string | null) => fetch(`${BASE}${path}`, { headers: t ? { Authorization: `Bearer ${t}` } : {}, cache: 'no-store' });
  let res = await send(localStorage.getItem('accessToken'));
  if (res.status === 401 && localStorage.getItem('refreshToken')) {
    const tokens = await refreshAccessTokenSingleton();
    if (tokens) res = await send(tokens.accessToken);
  }
  if (!res.ok) throw new Error((await res.json().catch(() => ({ error: 'Download failed' }))).error || 'Download failed');
  return res.text();
}

/**
 * A multipart upload (e.g. a session's slides) with the same sign-in handling as request(). The
 * browser sets the multipart Content-Type and boundary itself, so no JSON header is sent.
 */
async function requestForm<T>(path: string, form: FormData): Promise<T> {
  const grant = getSupportSession()?.grantId;
  const send = (t: string | null) => fetch(`${BASE}${path}`, {
    method: 'POST',
    body: form,
    headers: { ...(t ? { Authorization: `Bearer ${t}` } : {}), ...(grant ? { 'X-Support-Grant': grant } : {}) },
    cache: 'no-store',
  });
  let res = await send(localStorage.getItem('accessToken'));
  if (res.status === 401 && localStorage.getItem('refreshToken')) {
    const tokens = await refreshAccessTokenSingleton();
    if (tokens) res = await send(tokens.accessToken);
  }
  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: 'Upload failed' }));
    if (res.status === 403) throw new PermissionDeniedError(err.error && err.error !== 'Insufficient permissions' ? err.error : PERMISSION_DENIED_MESSAGE);
    throw Object.assign(new Error(err.error || 'Upload failed'), { code: err.code as string | undefined, status: res.status });
  }
  return res.json();
}

/** A file download (PDF, Word) with the same sign-in handling; keeps the server's file name. */
async function requestBlob(path: string): Promise<{ blob: Blob; filename: string }> {
  const grant = getSupportSession()?.grantId;
  const send = (t: string | null) => fetch(`${BASE}${path}`, { headers: { ...(t ? { Authorization: `Bearer ${t}` } : {}), ...(grant ? { 'X-Support-Grant': grant } : {}) }, cache: 'no-store' });
  let res = await send(localStorage.getItem('accessToken'));
  if (res.status === 401 && localStorage.getItem('refreshToken')) {
    const tokens = await refreshAccessTokenSingleton();
    if (tokens) res = await send(tokens.accessToken);
  }
  if (!res.ok) throw new Error((await res.json().catch(() => ({ error: 'Download failed' }))).error || 'Download failed');
  const filename = /filename="([^"]+)"/.exec(res.headers.get('Content-Disposition') ?? '')?.[1] ?? 'download';
  return { blob: await res.blob(), filename };
}

export const api = {
  postForm: <T>(path: string, form: FormData) => requestForm<T>(path, form),
  getBlob: (path: string) => requestBlob(path),
  get: <T>(path: string) => request<T>(path),
  getText: (path: string) => requestText(path),
  // `headers` (optional) — e.g. an Idempotency-Key, so a retried submit replays instead of repeating.
  post: <T>(path: string, body?: unknown, headers?: Record<string, string>) =>
    request<T>(path, { method: 'POST', body: JSON.stringify(body), headers }),
  put: <T>(path: string, body?: unknown) =>
    request<T>(path, { method: 'PUT', body: JSON.stringify(body) }),
  patch: <T>(path: string, body?: unknown, headers?: Record<string, string>) =>
    request<T>(path, { method: 'PATCH', body: JSON.stringify(body), headers }),
  delete: <T>(path: string) => request<T>(path, { method: 'DELETE' }),
};
