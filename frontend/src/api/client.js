const RAW_API_URL = typeof import.meta !== 'undefined' && import.meta.env && import.meta.env.VITE_API_URL
  ? import.meta.env.VITE_API_URL.replace(/\/+$/, '')
  : '';
export const API_BASE = RAW_API_URL ? `${RAW_API_URL}/api/v1` : '/api/v1';

let authToken = localStorage.getItem('jobpilot_token') || '';
let onUnauthorizedCallback = null;

export const getAuthToken = () => authToken;

export const setOnUnauthorized = (cb) => {
  onUnauthorizedCallback = cb;
};

export const setAuthToken = (token) => {
  authToken = token || '';
  if (token) {
    localStorage.setItem('jobpilot_token', token);
  } else {
    localStorage.removeItem('jobpilot_token');
  }
};

export const clearAuthSession = () => {
  setAuthToken('');
  localStorage.removeItem('jobpilot_email');
};

const extractErrorMessage = (data, fallback) => {
  if (!data) return fallback;
  if (typeof data.detail === 'string') return data.detail;
  if (data.detail?.error?.message) return data.detail.error.message;
  if (Array.isArray(data.detail) && data.detail[0]?.msg) return data.detail[0].msg;
  if (data.error?.message) return data.error.message;
  if (typeof data.message === 'string') return data.message;
  return fallback;
};

export const loginUser = async (email, password) => {
  const res = await fetch(`${API_BASE}/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: email.trim().toLowerCase(), password }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(extractErrorMessage(data, 'Invalid email or password.'));
  }
  setAuthToken(data.access_token);
  localStorage.setItem('jobpilot_email', email.trim().toLowerCase());
  return data.access_token;
};

export const registerUser = async (fullName, email, password) => {
  const res = await fetch(`${API_BASE}/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      full_name: fullName.trim(),
      email: email.trim().toLowerCase(),
      password,
    }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(extractErrorMessage(data, 'Registration failed. Please check your details.'));
  }
  setAuthToken(data.access_token);
  localStorage.setItem('jobpilot_email', email.trim().toLowerCase());
  return data.access_token;
};

export const authFetch = async (endpoint, options = {}) => {
  const token = getAuthToken();
  const headers = {
    ...(options.headers || {}),
  };
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }
  if (!(options.body instanceof FormData)) {
    headers['Content-Type'] = 'application/json';
  }

  try {
    const response = await fetch(`${API_BASE}${endpoint}`, {
      ...options,
      headers,
    });

    if (response.status === 401) {
      clearAuthSession();
      if (typeof onUnauthorizedCallback === 'function') {
        onUnauthorizedCallback();
      }
    }

    return response;
  } catch (networkErr) {
    console.error('Fetch error:', networkErr);
    return {
      ok: false,
      status: 0,
      statusText: 'Connection Refused',
      json: async () => ({
        detail: 'Cannot connect to backend server. Please check your connection or try again shortly.',
      }),
    };
  }
};
