const API_BASE = import.meta.env.VITE_API_BASE || '/api/v1';

export function getStoredToken() {
  return localStorage.getItem('dravya_token');
}

export function setStoredToken(token) {
  if (token) {
    localStorage.setItem('dravya_token', token);
  } else {
    localStorage.removeItem('dravya_token');
  }
}

export async function apiRequest(path, options = {}) {
  const token = getStoredToken();
  const headers = { ...(options.headers || {}) };
  if (!(options.body instanceof FormData) && !headers['Content-Type']) {
    headers['Content-Type'] = 'application/json';
  }
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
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
  const token = getStoredToken();
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(`${API_BASE}${path}`, { ...options, headers });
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
  const token = getStoredToken();
  const sep = path.includes('?') ? '&' : '?';
  return `${API_BASE}${path}${token ? `${sep}token=${encodeURIComponent(token)}` : ''}`;
}
