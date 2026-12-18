import axios from 'axios';

const API_BASE = import.meta.env.VITE_API_BASE_URL || '/api';

const api = axios.create({ baseURL: API_BASE });

api.interceptors.request.use((config) => {
  const token = localStorage.getItem('token');
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

api.interceptors.response.use(
  (res) => res,
  (err) => {
    // A 401 from the login request itself just means wrong credentials:
    // let the login page show the error instead of reloading it.
    const isLoginRequest = err.config?.url?.endsWith('/auth/login');
    if (err.response?.status === 401 && !isLoginRequest) {
      localStorage.removeItem('token');
      localStorage.removeItem('user');
      window.location.href = '/login';
    }
    return Promise.reject(err);
  }
);

// ===== Password encryption =====
// Passwords are never sent as plain text. The server hands out its RSA public key and a
// one-time nonce; each password is encrypted together with that nonce (RSA-OAEP, SHA-256),
// so request payloads (DevTools, HAR files, proxies, logs) only contain ciphertext, and a
// copied ciphertext cannot be replayed. See PasswordTransportService on the backend.
export const PASSWORD_MAX_LENGTH = 64;
const RSA_OAEP_MAX_BYTES = 190; // RSA-2048 with SHA-256 padding

const fromBase64 = (b64) => Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
const toBase64 = (buffer) => {
  let binary = '';
  new Uint8Array(buffer).forEach((b) => { binary += String.fromCharCode(b); });
  return btoa(binary);
};

async function encryptPasswords(...passwords) {
  if (!window.crypto?.subtle) {
    throw new Error('Passwords can only be sent over a secure (HTTPS) connection.');
  }
  for (const p of passwords) {
    if (p.length > PASSWORD_MAX_LENGTH) {
      throw new Error(`Password must be at most ${PASSWORD_MAX_LENGTH} characters`);
    }
  }
  const { data } = await api.get('/auth/password-key');
  const key = await window.crypto.subtle.importKey(
    'spki', fromBase64(data.publicKey), { name: 'RSA-OAEP', hash: 'SHA-256' }, false, ['encrypt']
  );
  const encoder = new TextEncoder();
  const values = [];
  for (const p of passwords) {
    const plain = encoder.encode(JSON.stringify({ n: data.nonce, p }));
    if (plain.length > RSA_OAEP_MAX_BYTES) {
      throw new Error('Password is too long; please use a shorter one');
    }
    values.push(toBase64(await window.crypto.subtle.encrypt({ name: 'RSA-OAEP' }, key, plain)));
  }
  return { nonce: data.nonce, values };
}

/** Error text for a failed request: the server's message, or the local reason (e.g. encryption). */
export const errorMessage = (err, fallback) =>
  err.response?.data?.message || (err.response ? fallback : err.message) || fallback;

// Auth
export const authAPI = {
  login: async ({ username, password }) => {
    const { nonce, values: [encrypted] } = await encryptPasswords(password);
    return api.post('/auth/login', { username, password: encrypted, nonce });
  },
  me: () => api.get('/auth/me'),
  changePassword: async ({ currentPassword, newPassword }) => {
    const { nonce, values: [current, next] } = await encryptPasswords(currentPassword, newPassword);
    return api.post('/auth/change-password', { currentPassword: current, newPassword: next, nonce });
  },
};

// Bills
export const billAPI = {
  getAll: () => api.get('/bills'),
  getById: (id) => api.get(`/bills/${id}`),
  create: (data) => api.post('/bills', data),
  update: (id, data) => api.put(`/bills/${id}`, data),
  updateStatus: (id, status) => api.patch(`/bills/${id}/status?status=${status}`),
  delete: (id) => api.delete(`/bills/${id}`),
  getDashboard: () => api.get('/bills/dashboard'),
  getItemSuggestions: () => api.get('/bills/item-suggestions'),
  sendEmail: (id, data) => api.post(`/bills/${id}/send-email`, data || {}),
  getWhatsAppLink: (id) => api.get(`/bills/${id}/whatsapp-link`),
  downloadPdf: async (id, billNumber) => {
    const response = await api.get(`/bills/${id}/pdf`, { responseType: 'blob' });
    const url = window.URL.createObjectURL(new Blob([response.data], { type: 'application/pdf' }));
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `${billNumber}.pdf`);
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.URL.revokeObjectURL(url);
  },
};

// Users (admin only)
export const userAPI = {
  getAll: () => api.get('/users'),
  create: async ({ password, ...rest }) => {
    const { nonce, values: [encrypted] } = await encryptPasswords(password);
    return api.post('/users', { ...rest, password: encrypted, nonce });
  },
  updateRole: (id, role) => api.patch(`/users/${id}/role`, { role }),
  delete: (id) => api.delete(`/users/${id}`),
};

export default api;
