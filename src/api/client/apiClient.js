/**
 * DOMEV CPMS — Centralized API Client
 *
 * Flip VITE_USE_MOCK=false in .env to connect every module to the live
 * backend REST API defined by VITE_API_BASE_URL.
 */

export const USE_MOCK_DATA = import.meta.env.VITE_USE_MOCK !== 'false';
export const USE_MOCK = USE_MOCK_DATA;

export const API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL ?? 'http://localhost:8080/api/v1';

export const WS_URL =
  import.meta.env.VITE_WS_URL ?? 'ws://localhost:8080/ws/cpms';

export const HANDSHAKE_DELAY_MS = 1200;

export const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const AUTH_TOKEN_KEY = 'cpms-auth-token';

export function getAuthToken() {
  try {
    return localStorage.getItem(AUTH_TOKEN_KEY);
  } catch {
    return null;
  }
}

export function setAuthToken(token) {
  try {
    if (token) localStorage.setItem(AUTH_TOKEN_KEY, token);
    else localStorage.removeItem(AUTH_TOKEN_KEY);
  } catch {
    // Ignore storage errors in restricted environments
  }
}

/**
 * Standard JSON fetch wrapper ready for JWT/Bearer authentication and
 * RESTful CPMS backend endpoints.
 */
export async function apiRequest(path, options = {}) {
  const token = getAuthToken();
  const headers = {
    'Content-Type': 'application/json',
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...(options.headers ?? {}),
  };

  const res = await fetch(`${API_BASE_URL}${path}`, {
    ...options,
    headers,
  });

  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.message || body.error || `API request failed (${res.status})`);
  }

  if (res.status === 204) return null;
  return res.json();
}

// Reactive pub/sub bus for mock mode (mirrors WebSocket/SSE live updates)
const mockListeners = new Set();

export function subscribeToMockUpdates(listener) {
  mockListeners.add(listener);
  return () => mockListeners.delete(listener);
}

export function notifyMockListeners() {
  mockListeners.forEach((fn) => {
    try {
      fn();
    } catch {
      // Isolate listener errors
    }
  });
}
