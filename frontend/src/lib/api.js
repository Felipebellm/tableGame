export const API_URL = import.meta.env.VITE_API_URL ?? 'http://localhost:8000/api'

// Placeholder storage strategy: a plain localStorage token is simple for this
// bootstrapping step, but is vulnerable to XSS-based token theft. Revisit
// with a more secure strategy (e.g. httpOnly refresh cookie + short-lived
// in-memory access token) before this ships.
const TOKEN_STORAGE_KEY = 'tablegame.token'

export function getStoredToken() {
  return window.localStorage.getItem(TOKEN_STORAGE_KEY)
}

export function setStoredToken(token) {
  if (token) {
    window.localStorage.setItem(TOKEN_STORAGE_KEY, token)
  } else {
    window.localStorage.removeItem(TOKEN_STORAGE_KEY)
  }
}

export class ApiError extends Error {
  constructor(message, status, data) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.data = data
  }
}

/**
 * Fetch wrapper that attaches the bearer token (when present) and the
 * standard Laravel API headers, and normalizes error responses. `body` is JSON text, or a FormData
 * to send a file; `as: 'blob'` gives the answer as a file instead of reading it as JSON.
 */
export async function apiFetch(path, { token, as = 'json', ...options } = {}) {
  const headers = {
    Accept: 'application/json',
    // The interface language (set on <html lang> by LocaleProvider), so messages come back in it.
    'Accept-Language': document.documentElement.lang || 'en',
    // The browser writes a FormData's own header: it says where each part of it starts.
    ...(options.body && !(options.body instanceof FormData) ? { 'Content-Type': 'application/json' } : {}),
    ...options.headers,
  }

  if (token) {
    headers.Authorization = `Bearer ${token}`
  }

  const response = await fetch(`${API_URL}${path}`, {
    ...options,
    headers,
  })

  if (!response.ok) {
    let data = null
    try {
      data = await response.json()
    } catch {
      // no JSON body
    }
    throw new ApiError(data?.message ?? 'Request failed', response.status, data)
  }

  if (response.status === 204) {
    return null
  }

  return response[as]()
}
