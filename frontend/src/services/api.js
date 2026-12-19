import axios from 'axios';

export const TOKEN_KEY = 'faf_token';

const api = axios.create({ baseURL: import.meta.env.VITE_API_URL || 'http://localhost:5000/api/v1' });

api.interceptors.request.use((cfg) => {
  const t = localStorage.getItem(TOKEN_KEY);
  if (t) cfg.headers.Authorization = `Bearer ${t}`;
  return cfg;
});

const LOGIN_CODES = ['INVALID_CREDENTIALS', 'OTP_REQUIRED', 'INVALID_OTP', 'ACCOUNT_DISABLED'];

api.interceptors.response.use(
  (r) => r,
  (err) => {
    const code = err.response && err.response.data && err.response.data.error && err.response.data.error.code;
    if (err.response && err.response.status === 401 && !LOGIN_CODES.includes(code) && localStorage.getItem(TOKEN_KEY)) {
      localStorage.removeItem(TOKEN_KEY);
      window.dispatchEvent(new Event('auth:logout'));
    }
    return Promise.reject(err);
  }
);

// Turns any API/network error into a readable message
export function errMsg(e) {
  const er = e && e.response && e.response.data && e.response.data.error;
  if (er && Array.isArray(er.details) && er.details.length) return er.details.map((d) => d.message).join('. ');
  if (er && er.message) return er.message;
  if (e && e.message === 'Network Error') return 'Cannot reach the server. Is the backend running?';
  return (e && e.message) || 'Something went wrong';
}
export const errCode = (e) => e && e.response && e.response.data && e.response.data.error && e.response.data.error.code;

export default api;