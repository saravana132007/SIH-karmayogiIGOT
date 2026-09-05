// Thin fetch wrapper. Token is kept in localStorage for this demo frontend;
// swap for httpOnly cookies + CSRF protection before any real deployment.
const API_BASE = '/api';

function getToken() {
  return localStorage.getItem('ossi_token');
}

function setSession(token, user) {
  localStorage.setItem('ossi_token', token);
  localStorage.setItem('ossi_user', JSON.stringify(user));
}

function getUser() {
  const raw = localStorage.getItem('ossi_user');
  return raw ? JSON.parse(raw) : null;
}

function clearSession() {
  localStorage.removeItem('ossi_token');
  localStorage.removeItem('ossi_user');
}

async function api(path, { method = 'GET', body } = {}) {
  const headers = { 'Content-Type': 'application/json' };
  const token = getToken();
  if (token) headers.Authorization = `Bearer ${token}`;

  const res = await fetch(`${API_BASE}${path}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });

  let data;
  try {
    data = await res.json();
  } catch {
    data = null;
  }

  if (!res.ok) {
    const message = (data && data.error) || `Request failed (${res.status})`;
    throw new Error(message);
  }
  return data;
}

// Guards: call at the top of a protected page.
function requireAuthOrRedirect() {
  if (!getToken()) {
    window.location.href = '/login';
    return null;
  }
  return getUser();
}

function requireAdminOrRedirect() {
  const user = requireAuthOrRedirect();
  if (user && user.role !== 'admin') {
    window.location.href = '/learner';
    return null;
  }
  return user;
}

// Server Wake-up Checker for Free-Tier Hosting (Render cold-starts)
async function checkServerAwake() {
  const banner = document.getElementById('wake-banner');
  if (!banner) return;
  try {
    const start = Date.now();
    await fetch('/health');
    const ms = Date.now() - start;
    if (ms > 4000) {
      banner.textContent = 'Server is waking up, please wait a moment...';
      banner.style.display = 'block';
      setTimeout(() => {
        banner.style.display = 'none';
      }, 4000);
    }
  } catch (e) {
    banner.textContent = 'Connecting to server...';
    banner.style.display = 'block';
  }
}

if (typeof window !== 'undefined') {
  document.addEventListener('DOMContentLoaded', checkServerAwake);
}
