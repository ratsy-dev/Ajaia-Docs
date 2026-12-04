const TOKEN_KEY = 'ajaia_token';

export const getToken = () => localStorage.getItem(TOKEN_KEY);
export const setToken = (t) => (t ? localStorage.setItem(TOKEN_KEY, t) : localStorage.removeItem(TOKEN_KEY));

export class ApiError extends Error {
  constructor(status, message, details) {
    super(message);
    this.status = status;
    this.details = details;
  }
}

async function request(method, path, body) {
  const headers = {};
  const token = getToken();
  if (token) headers.Authorization = `Bearer ${token}`;
  const isForm = body instanceof FormData;
  if (body !== undefined && !isForm) headers['Content-Type'] = 'application/json';

  let res;
  try {
    res = await fetch(`/api${path}`, {
      method,
      headers,
      body: body === undefined ? undefined : isForm ? body : JSON.stringify(body),
    });
  } catch {
    throw new ApiError(0, 'Network error. Check your connection and try again.');
  }

  if (res.status === 204) return null;
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    if (res.status === 401 && path !== '/auth/login') {
      setToken(null);
      window.dispatchEvent(new Event('ajaia:logout'));
    }
    throw new ApiError(res.status, data.error || `Request failed (${res.status})`, data.details);
  }
  return data;
}

export const api = {
  login: (email, password) => request('POST', '/auth/login', { email, password }),
  me: () => request('GET', '/auth/me'),
  users: () => request('GET', '/auth/users'),

  listDocs: () => request('GET', '/documents'),
  createDoc: (data = {}) => request('POST', '/documents', data),
  getDoc: (id) => request('GET', `/documents/${id}`),
  updateDoc: (id, data) => request('PATCH', `/documents/${id}`, data),
  deleteDoc: (id) => request('DELETE', `/documents/${id}`),

  importFile: (file) => {
    const fd = new FormData();
    fd.append('file', file);
    return request('POST', '/documents/import', fd);
  },
  convertFile: (file) => {
    const fd = new FormData();
    fd.append('file', file);
    return request('POST', '/documents/convert', fd);
  },

  shareDoc: (id, email, role) => request('PUT', `/documents/${id}/shares`, { email, role }),
  unshareDoc: (id, userId) => request('DELETE', `/documents/${id}/shares/${userId}`),
};

export const SUPPORTED_UPLOADS = '.txt,.md,.docx';
export const UPLOAD_HINT = 'Supported: .txt, .md, .docx (max 5 MB)';
