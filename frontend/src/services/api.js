const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL || '/api').replace(/\/$/, '');
const TOKEN_STORAGE_KEY = 'viddoc_auth_token_v1';

export function getStoredToken() {
  try {
    return localStorage.getItem(TOKEN_STORAGE_KEY);
  } catch {
    return null;
  }
}

export function setStoredToken(token) {
  try {
    localStorage.setItem(TOKEN_STORAGE_KEY, token);
  } catch {
    // ignore storage errors
  }
}

export function clearStoredToken() {
  try {
    localStorage.removeItem(TOKEN_STORAGE_KEY);
  } catch {
    // ignore storage errors
  }
}

async function request(path, options = {}) {
  const token = getStoredToken();
  const headers = {
    'Content-Type': 'application/json',
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...(options.headers || {}),
  };

  const response = await fetch(`${API_BASE_URL}${path}`, {
    ...options,
    headers,
  });

  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    const err = new Error(data.error || `Request failed with status ${response.status}`);
    err.status = response.status;
    err.code = data.code || null;
    err.quota = data.quota || null;
    throw err;
  }

  return data;
}

// Auth API (Connect with Google Account only — no signup form)
export function fetchAuthConfig() {
  return request('/auth/config');
}

export function getGoogleOAuthRedirectUrl() {
  return `${API_BASE_URL}/auth/google/redirect`;
}

export function connectWithGoogle({ credential, email, password }) {
  return request('/auth/google', {
    method: 'POST',
    body: JSON.stringify({ credential, email, password }),
  });
}

export function loginWithEmail({ email, password, rememberMe = true }) {
  return request('/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email, password, rememberMe }),
  });
}

export function fetchCurrentUser() {
  return request('/auth/me');
}

// Lessons API
export function fetchLessons() {
  return request('/lessons');
}

export function fetchLessonById(id) {
  return request(`/lessons/${id}`);
}

export function processVideoUrl(url, targetLanguage, forceRefresh = false) {
  return request('/lessons/process', {
    method: 'POST',
    body: JSON.stringify({ url, targetLanguage, forceRefresh }),
  });
}

export function deleteLessonById(id) {
  return request(`/lessons/${id}`, {
    method: 'DELETE',
  });
}

// Admin API
export function fetchAdminStats() {
  return request('/admin/stats');
}

export function fetchAdminUsers() {
  return request('/admin/users');
}

export function updateUserDailyLimit(userId, dailyLimit) {
  return request(`/admin/users/${userId}/limit`, {
    method: 'PATCH',
    body: JSON.stringify({ dailyLimit }),
  });
}

export function updateUserAccountStatus(userId, isActive) {
  return request(`/admin/users/${userId}/status`, {
    method: 'PATCH',
    body: JSON.stringify({ isActive }),
  });
}
