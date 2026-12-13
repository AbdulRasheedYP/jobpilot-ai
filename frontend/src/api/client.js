const RAW_API_URL = import.meta.env.VITE_API_URL || '';
export const API_BASE = RAW_API_URL ? `${RAW_API_URL.replace(/\/+$/, '')}/api/v1` : '/api/v1';

export const getAuthToken = () => localStorage.getItem('jobpilot_token');

export const setAuthToken = (token) => {
  if (token) {
    localStorage.setItem('jobpilot_token', token);
  }
};

export const clearAuthSession = () => {
  localStorage.removeItem('jobpilot_token');
  localStorage.removeItem('jobpilot_email');
};

let onUnauthorizedCallback = null;
export const setOnUnauthorized = (cb) => {
  onUnauthorizedCallback = cb;
};

const cleanPydanticMsg = (msg) =>
  typeof msg === 'string' ? msg.replace(/^Value error,\s*/i, '').trim() : msg;

export const extractErrorMessage = (data, fallback = 'Request failed') => {
  if (!data) return fallback;
  const d = data.detail;
  if (typeof d === 'string' && d.trim()) return d.trim();
  if (Array.isArray(d) && d.length > 0) {
    const first = d[0];
    if (first?.msg) return cleanPydanticMsg(first.msg);
  }
  if (d && typeof d === 'object') {
    if (typeof d.message === 'string' && d.message.trim()) return d.message.trim();
    if (d.error && typeof d.error.message === 'string' && d.error.message.trim()) {
      return d.error.message.trim();
    }
  }
  if (typeof data.message === 'string' && data.message.trim()) return data.message.trim();
  return fallback;
};

export const extractFieldErrors = (data) => {
  const fields = data?.detail?.fields;
  if (fields && typeof fields === 'object') return fields;
  return {};
};

const postAuthJson = async (path, payload, fallbackErr) => {
  const res = await fetch(`${API_BASE}${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(extractErrorMessage(data, fallbackErr));
    err.status = res.status;
    err.data = data;
    throw err;
  }
  return data;
};

export const fetchAuthConfig = async () => {
  try {
    const res = await fetch(`${API_BASE}/auth/config`);
    if (!res.ok) return { google_enabled: false, email_otp_enabled: false, otp_resend_cooldown_seconds: 60 };
    return await res.json();
  } catch {
    return { google_enabled: false, email_otp_enabled: false, otp_resend_cooldown_seconds: 60 };
  }
};

export const loginUser = async (email, password) => {
  const data = await postAuthJson('/auth/login', { email, password }, 'Invalid email or password');
  setAuthToken(data.access_token);
  localStorage.setItem('jobpilot_email', email.trim().toLowerCase());
  return data;
};

export const registerUser = async (fullName, email, password, confirmPassword) => {
  const data = await postAuthJson(
    '/auth/register',
    { full_name: fullName, email, password, confirm_password: confirmPassword },
    'Registration failed'
  );
  if (data.access_token) {
    setAuthToken(data.access_token);
  }
  localStorage.setItem('jobpilot_email', email.trim().toLowerCase());
  return data;
};

export const googleLoginUser = async (idToken) => {
  const data = await postAuthJson('/auth/google', { id_token: idToken }, 'Google sign-in failed');
  setAuthToken(data.access_token);
  return data;
};

export const sendEmailOTP = async (email, purpose = 'verify_email') =>
  postAuthJson('/auth/send-otp', { email, purpose }, 'Failed to send verification OTP');

export const resendEmailOTP = async (email, purpose = 'verify_email') =>
  postAuthJson('/auth/resend-otp', { email, purpose }, 'Failed to resend OTP');

export const verifyEmailOTP = async (email, otp) => {
  const data = await postAuthJson('/auth/verify-email', { email, otp }, 'Invalid or expired OTP');
  if (data.access_token) {
    setAuthToken(data.access_token);
  }
  if (data.email) {
    localStorage.setItem('jobpilot_email', data.email);
  }
  return data;
};

export const forgotPasswordOTP = async (email) =>
  postAuthJson('/auth/forgot-password', { email }, 'Failed to request password reset');

export const resetPasswordWithOTP = async (email, otp, newPassword, confirmPassword) =>
  postAuthJson(
    '/auth/reset-password',
    { email, otp, new_password: newPassword, confirm_password: confirmPassword },
    'Failed to reset password'
  );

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
