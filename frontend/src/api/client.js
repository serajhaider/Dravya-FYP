const API_BASE = import.meta.env.VITE_API_BASE || '/api/v1';
let csrfTokenRequest;

function readCsrfCookie() {
  const cookie = document.cookie.split('; ').find((part) => part.startsWith('dravya_csrf='));
  return cookie ? decodeURIComponent(cookie.slice('dravya_csrf='.length)) : '';
}

export async function getCsrfToken() {
  const existing = readCsrfCookie();
  if (existing) return existing;
  if (!csrfTokenRequest) {
    csrfTokenRequest = fetch(`${API_BASE}/auth/csrf`, { credentials: 'include' })
      .then(async (res) => {
        const data = await res.json();
        if (!res.ok || !data.csrf_token) {
          throw new Error(data.detail || 'Could not start a secure session. Refresh and try again.');
        }
        return data.csrf_token;
      })
      .finally(() => {
        csrfTokenRequest = null;
      });
  }
  return csrfTokenRequest;
}

export async function apiRequest(path, options = {}) {
  const headers = { ...(options.headers || {}) };
  if (!(options.body instanceof FormData) && !headers['Content-Type']) {
    headers['Content-Type'] = 'application/json';
  }
  const method = (options.method || 'GET').toUpperCase();
  if (!['GET', 'HEAD', 'OPTIONS'].includes(method)) {
    headers['X-CSRF-Token'] = await getCsrfToken();
  }

  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    credentials: 'include',
    headers,
  });

  if (res.status === 204) return null;

  const contentType = res.headers.get('content-type') || '';
  const data = contentType.includes('application/json') ? await res.json() : await res.text();

  if (!res.ok) {
    const message =
      typeof data === 'object' && data !== null
        ? data.detail || data.message || 'Request failed'
        : String(data || 'Request failed');
    const err = new Error(message);
    err.status = res.status;
    throw err;
  }
  return data;
}

export async function apiBlobRequest(path, options = {}) {
  const headers = { ...(options.headers || {}) };
  const method = (options.method || 'GET').toUpperCase();
  if (!['GET', 'HEAD', 'OPTIONS'].includes(method)) {
    headers['X-CSRF-Token'] = await getCsrfToken();
  }
  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    credentials: 'include',
    headers,
  });
  if (!res.ok) {
    const contentType = res.headers.get('content-type') || '';
    const data = contentType.includes('application/json') ? await res.json() : await res.text();
    const message =
      typeof data === 'object' && data !== null
        ? data.detail || data.message || 'Request failed'
        : String(data || 'Request failed');
    const err = new Error(message);
    err.status = res.status;
    throw err;
  }
  return res.blob();
}

export function buildAuthorizedFileUrl(path) {
  return `${API_BASE}${path}`;
}
