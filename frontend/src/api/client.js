const API_BASE = import.meta.env.VITE_API_BASE || '/api/v1';
let csrfTokenRequest;

function readCsrfCookie() {
  const cookie = document.cookie.split('; ').find((part) => part.startsWith('dravya_csrf='));
  return cookie ? decodeURIComponent(cookie.slice('dravya_csrf='.length)) : '';
}

function safeErrorMessage(data, status) {
  if (status === 422) return 'Some submitted values are invalid. Review them and try again.';
  if (status === 503) return 'This service is temporarily unavailable. Please try again.';
  if (status >= 500) return 'The request could not be completed. Please try again.';

  const detail = data && typeof data === 'object' ? data.detail || data.message : data;
  if (typeof detail === 'string') {
    const message = detail.trim();
    if (
      message &&
      message.length <= 240 &&
      !/\[object Object\]|sql|traceback|database_url|\.env|password|secret|select\s|insert\s|update\s|delete\s/i.test(message)
    ) {
      return message;
    }
  }
  if (Array.isArray(detail)) {
    const message = detail.find((item) => typeof item?.msg === 'string')?.msg;
    if (message && message.length <= 160) return 'Some submitted values are invalid. Review them and try again.';
  }
  if (status === 401) return 'Please sign in again to continue.';
  if (status === 403) return 'You do not have permission to do that.';
  if (status === 404) return 'The requested item could not be found.';
  if (status === 429) return 'Too many requests. Please wait a moment and try again.';
  return 'The request failed. Please try again.';
}

function requestError(error) {
  if (error?.name === 'AbortError') return error;
  if (error instanceof TypeError) {
    const networkError = new Error('Could not reach the service. Check your connection and try again.');
    networkError.kind = 'network';
    return networkError;
  }
  return error;
}

export async function getCsrfToken() {
  const existing = readCsrfCookie();
  if (existing) return existing;
  if (!csrfTokenRequest) {
    csrfTokenRequest = fetch(`${API_BASE}/auth/csrf`, { credentials: 'include' })
      .then(async (res) => {
        const data = await res.json();
        if (!res.ok || !data.csrf_token) {
          throw new Error(safeErrorMessage(data, res.status) || 'Could not start a secure session. Refresh and try again.');
        }
        return data.csrf_token;
      })
      .finally(() => {
        csrfTokenRequest = null;
      });
  }
  return csrfTokenRequest;
}

export async function apiRequest(path, options = {}, retryExpired = true) {
  const headers = { ...(options.headers || {}) };
  if (!(options.body instanceof FormData) && !headers['Content-Type']) {
    headers['Content-Type'] = 'application/json';
  }
  const method = (options.method || 'GET').toUpperCase();
  if (!['GET', 'HEAD', 'OPTIONS'].includes(method)) {
    headers['X-CSRF-Token'] = await getCsrfToken();
  }

  let res;
  try {
    res = await fetch(`${API_BASE}${path}`, {
      cache: 'no-store',
      ...options,
      credentials: 'include',
      headers,
    });
  } catch (error) {
    throw requestError(error);
  }

  if (res.status === 204) return null;

  const contentType = res.headers.get('content-type') || '';
  const data = contentType.includes('application/json') ? await res.json() : await res.text();

  if (!res.ok) {
    const err = new Error(safeErrorMessage(data, res.status));
    err.status = res.status;
    err.kind = res.status === 422 ? 'validation' : res.status === 503 || res.status >= 500 ? 'service' : 'request';
    throw err;
  }
  // A slow response may have crossed the next cutoff or Nepal midnight in flight.
  if (method === 'GET' && /^\/references(?:[/?]|$)/.test(path) && Date.parse(data?.refresh_at) <= Date.now()) {
    if (retryExpired) return apiRequest(path, options, false);
    throw new Error('Could not verify current DOFE results. Check your device clock and try again.');
  }
  return data;
}

export async function apiBlobRequest(path, options = {}) {
  const headers = { ...(options.headers || {}) };
  const method = (options.method || 'GET').toUpperCase();
  if (!['GET', 'HEAD', 'OPTIONS'].includes(method)) {
    headers['X-CSRF-Token'] = await getCsrfToken();
  }
  let res;
  try {
    res = await fetch(`${API_BASE}${path}`, {
      cache: 'no-store',
      ...options,
      credentials: 'include',
      headers,
    });
  } catch (error) {
    throw requestError(error);
  }
  if (!res.ok) {
    const contentType = res.headers.get('content-type') || '';
    const data = contentType.includes('application/json') ? await res.json() : await res.text();
    const err = new Error(safeErrorMessage(data, res.status));
    err.status = res.status;
    err.kind = res.status === 422 ? 'validation' : res.status === 503 || res.status >= 500 ? 'service' : 'request';
    throw err;
  }
  return res.blob();
}

export function buildAuthorizedFileUrl(path) {
  return `${API_BASE}${path}`;
}
