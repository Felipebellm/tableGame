import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import { ApiError, apiFetch, getStoredToken, setStoredToken } from '../lib/api'

const AuthContext = createContext(null)

export function AuthProvider({ children }) {
  const [token, setToken] = useState(() => getStoredToken())
  const [user, setUser] = useState(null)
  const [isLoading, setIsLoading] = useState(true)

  useEffect(() => {
    let cancelled = false

    async function restoreSession() {
      if (!token) {
        setIsLoading(false)
        return
      }

      try {
        const restoredUser = await apiFetch('/user', { token })
        if (!cancelled) {
          setUser(restoredUser)
        }
      } catch {
        if (!cancelled) {
          setStoredToken(null)
          setToken(null)
        }
      } finally {
        if (!cancelled) {
          setIsLoading(false)
        }
      }
    }

    restoreSession()

    return () => {
      cancelled = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const login = useCallback(async (email, password) => {
    const data = await apiFetch('/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    })

    setStoredToken(data.token)
    setToken(data.token)
    setUser(data.user)

    return data.user
  }, [])

  const acceptInvitation = useCallback(async (inviteToken, { name, password, passwordConfirmation }) => {
    const data = await apiFetch(`/invitations/${encodeURIComponent(inviteToken)}/accept`, {
      method: 'POST',
      body: JSON.stringify({
        name,
        password,
        password_confirmation: passwordConfirmation,
      }),
    })

    setStoredToken(data.token)
    setToken(data.token)
    setUser(data.user)

    // The whole response: a table invitation also says which table the account joined.
    return data
  }, [])

  const clearSession = useCallback(() => {
    setStoredToken(null)
    setToken(null)
    setUser(null)
  }, [])

  const logout = useCallback(async () => {
    try {
      if (token) {
        await apiFetch('/logout', { method: 'POST', token })
      }
    } catch {
      // The token may already be gone (a password reset signs out everywhere). Sign out anyway.
    } finally {
      clearSession()
    }
  }, [token, clearSession])

  // A 401 means the session ended elsewhere: drop it, and ProtectedRoute sends you to sign in.
  const authFetch = useCallback(
    async (path, options) => {
      try {
        return await apiFetch(path, { ...options, token })
      } catch (error) {
        if (error instanceof ApiError && error.status === 401) {
          clearSession()
        }
        throw error
      }
    },
    [token, clearSession],
  )

  const value = useMemo(
    () => ({
      user,
      token,
      isAuthenticated: Boolean(token && user),
      isLoading,
      login,
      acceptInvitation,
      logout,
      authFetch,
    }),
    [user, token, isLoading, login, acceptInvitation, logout, authFetch],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const context = useContext(AuthContext)
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider')
  }
  return context
}
