const API_BASE = import.meta.env.VITE_API_BASE_URL || 'http://localhost:8000/api/v1';
const API_ORIGIN = API_BASE.replace(/\/api\/v1\/?$/, '');

const ACCESS_KEY = 'permit_card_app_access_token';
const REFRESH_KEY = 'permit_card_app_refresh_token';

export function getAccessToken() {
  return localStorage.getItem(ACCESS_KEY);
}

export function getRefreshToken() {
  return localStorage.getItem(REFRESH_KEY);
}

export function setTokens(accessToken, refreshToken) {
  if (accessToken) localStorage.setItem(ACCESS_KEY, accessToken);
  if (refreshToken) localStorage.setItem(REFRESH_KEY, refreshToken);
}

export function clearTokens() {
  localStorage.removeItem(ACCESS_KEY);
  localStorage.removeItem(REFRESH_KEY);
}

export const tokenStorage = {
  getAccess: getAccessToken,
  getRefresh: getRefreshToken,
  setTokens,
  clear: clearTokens,
};

export function getMediaUrl(path) {
  if (!path) return '';
  if (path.startsWith('http://') || path.startsWith('https://') || path.startsWith('blob:') || path.startsWith('data:')) {
    return path;
  }
  return `${API_ORIGIN}${path.startsWith('/') ? path : `/${path}`}`;
}

export class ApiError extends Error {
  constructor(message, status, payload = null) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.payload = payload;
  }
}

function buildUrl(path, params) {
  const url = new URL(path.startsWith('http') ? path : `${API_BASE}${path}`);
  if (params) {
    Object.entries(params).forEach(([k, v]) => {
      if (v !== undefined && v !== null && v !== '') {
        url.searchParams.set(k, String(v));
      }
    });
  }
  return url.toString();
}

function extractErrorMessage(payload, status) {
  if (!payload) {
    if (status === 401) return 'Your session has expired. Please sign in again.';
    if (status === 403) return 'You do not have permission to perform this action.';
    if (status === 404) return 'The requested record was not found.';
    if (status >= 500) return 'Server error occurred. Please try again shortly.';
    return `Request failed (HTTP ${status}).`;
  }
  if (typeof payload === 'string') return payload;
  if (typeof payload.detail === 'string') return payload.detail;
  if (Array.isArray(payload.detail)) {
    return payload.detail
      .map((item) => {
        if (typeof item === 'string') return item;
        const field = Array.isArray(item.loc)
          ? item.loc.filter((p) => p !== 'body').join('.')
          : '';
        return field ? `${field}: ${item.msg}` : item.msg || 'Invalid input';
      })
      .join('; ');
  }
  if (payload.message) return payload.message;
  return `Request failed (HTTP ${status}).`;
}

let refreshPromise = null;

async function attemptRefresh() {
  const refresh = getRefreshToken();
  if (!refresh) return null;
  if (!refreshPromise) {
    refreshPromise = fetch(`${API_BASE}/auth/refresh`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ refresh_token: refresh }),
    })
      .then(async (res) => {
        if (!res.ok) {
          clearTokens();
          return null;
        }
        const data = await res.json();
        setTokens(data.access_token, data.refresh_token);
        return data.access_token;
      })
      .catch(() => null)
      .finally(() => {
        refreshPromise = null;
      });
  }
  return refreshPromise;
}

export async function apiRequest(
  path,
  { method = 'GET', body, params, auth = true, skipAuth = false, _retried = false } = {}
) {
  const noAuth = skipAuth || auth === false;
  const url = buildUrl(path, params);
  const headers = {};
  const isFormData = body instanceof FormData;
  if (!isFormData && body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }
  if (!noAuth) {
    const token = getAccessToken();
    if (token) headers.Authorization = `Bearer ${token}`;
  }

  let res;
  try {
    res = await fetch(url, {
      credentials: 'include',
      method,
      headers,
      body: isFormData ? body : body !== undefined ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new ApiError('Cannot reach the server. Please ensure the backend service is running.', 0);
  }

  if (res.status === 401 && !noAuth && !_retried && getRefreshToken()) {
    const newToken = await attemptRefresh();
    if (newToken) {
      return apiRequest(path, { method, body, params, auth, skipAuth, _retried: true });
    }
  }

  if (res.status === 204) return null;

  const contentType = res.headers.get('content-type') || '';
  const payload = contentType.includes('application/json')
    ? await res.json().catch(() => null)
    : await res.text().catch(() => '');

  if (!res.ok) {
    throw new ApiError(extractErrorMessage(payload, res.status), res.status, payload);
  }
  return payload;
}

export async function fetchAuthHtml(path) {
  const url = buildUrl(path);
  const headers = {};
  const token = getAccessToken();
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(url, {
      credentials: 'include', headers });
  if (!res.ok) {
    const payload = await res.json().catch(() => null);
    throw new ApiError(extractErrorMessage(payload, res.status), res.status, payload);
  }
  return res.text();
}

export async function downloadFile(path, { params, filename = 'export.csv' } = {}) {
  const url = buildUrl(path, params);
  const headers = {};
  const token = getAccessToken();
  if (token) headers.Authorization = `Bearer ${token}`;

  const res = await fetch(url, {
      credentials: 'include', headers });
  if (!res.ok) {
    const payload = await res.json().catch(() => null);
    throw new ApiError(extractErrorMessage(payload, res.status), res.status, payload);
  }
  const blob = await res.blob();
  const blobUrl = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = blobUrl;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(blobUrl);
}


export function getGatewayOrigin() {
  try {
    return new URL(API_BASE).origin;
  } catch {
    return 'http://localhost:8000';
  }
}

export async function ssoGatewayLogin(email, password) {
  const res = await fetch(`${getGatewayOrigin()}/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
    body: JSON.stringify({ email, password }),
  });
  const data = await res.json().catch(() => null);
  if (!res.ok) {
    const err = new Error(data?.detail || `SSO sign-in failed (HTTP ${res.status}).`);
    err.status = res.status;
    throw err;
  }
  return data;
}

export async function ssoGatewayLogout() {
  try {
    await fetch(`${getGatewayOrigin()}/auth/logout`, {
      method: 'POST',
      credentials: 'include',
    });
  } catch {
    // Ignore network errors during single logout
  }
}
