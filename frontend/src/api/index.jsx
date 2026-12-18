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
// one-time nonce; each password is encrypted together with that nonce using hybrid encryption
// (a fresh AES-256-GCM key encrypts {"n", "p"}; RSA-OAEP SHA-256 encrypts that key), so any
// length fits. Request payloads (DevTools, HAR files, proxies, logs) only contain ciphertext,
// and a copied ciphertext cannot be replayed. See PasswordTransportService on the backend.

/** New passwords: BCrypt only uses the first 72 bytes (same rule as PasswordRules on the server). */
export const PASSWORD_MAX_BYTES = 72;
export const passwordTooLong = (p) => new TextEncoder().encode(p).length > PASSWORD_MAX_BYTES;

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
  const subtle = window.crypto.subtle;
  const { data } = await api.get('/auth/password-key');
  const rsaKey = await subtle.importKey(
    'spki', fromBase64(data.publicKey), { name: 'RSA-OAEP', hash: 'SHA-256' }, false, ['encrypt']
  );
  const encoder = new TextEncoder();
  const values = [];
  for (const p of passwords) {
    const aesKey = await subtle.generateKey({ name: 'AES-GCM', length: 256 }, true, ['encrypt']);
    const iv = window.crypto.getRandomValues(new Uint8Array(12));
    const ciphertext = await subtle.encrypt(
      { name: 'AES-GCM', iv }, aesKey, encoder.encode(JSON.stringify({ n: data.nonce, p }))
    );
    const wrappedKey = await subtle.encrypt({ name: 'RSA-OAEP' }, rsaKey, await subtle.exportKey('raw', aesKey));
    values.push(`${toBase64(wrappedKey)}.${toBase64(iv)}.${toBase64(ciphertext)}`);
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

// Attendance (admin): dates are yyyy-MM-dd, months yyyy-MM
export const attendanceAPI = {
  days: (userId, from, to) => api.get(`/attendance/${userId}`, { params: { from, to } }),
  save: (userId, date, data) => api.put(`/attendance/${userId}/${date}`, data),
  clear: (userId, date) => api.delete(`/attendance/${userId}/${date}`),
  summary: (userId, from, to) => api.get(`/attendance/${userId}/summary`, { params: { from, to } }),
};

export default api;
