const TOKEN_KEY = 'dukandesk_token';
const INSPECT_KEY = 'dukandesk_inspect_store_id';

export function getToken() {
  return localStorage.getItem(TOKEN_KEY) || '';
}

export function setToken(token) {
  if (token) localStorage.setItem(TOKEN_KEY, token);
  else localStorage.removeItem(TOKEN_KEY);
}

export function getInspectStoreId() {
  return localStorage.getItem(INSPECT_KEY) || '';
}

export function setInspectStoreId(storeId) {
  if (storeId) localStorage.setItem(INSPECT_KEY, String(storeId));
  else localStorage.removeItem(INSPECT_KEY);
}

export async function apiFetch(path, options = {}) {
  const headers = {
    'Content-Type': 'application/json',
    ...(options.headers || {})
  };

  const token = getToken();
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const inspectId = getInspectStoreId();
  if (inspectId) {
    headers['X-Inspect-Store-Id'] = inspectId;
  }

  const response = await fetch(path, {
    ...options,
    headers,
    body: options.body !== undefined && typeof options.body !== 'string'
      ? JSON.stringify(options.body)
      : options.body
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const err = new Error(data.error || `Request failed (${response.status})`);
    err.status = response.status;
    err.code = data.error;
    throw err;
  }
  return data;
}
