import { useState } from 'react'
import { Navigate, useNavigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { ApiError } from '../lib/api'

export default function Login() {
  const { login, isAuthenticated } = useAuth()
  const navigate = useNavigate()

  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [fieldErrors, setFieldErrors] = useState({})
  const [formError, setFormError] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)

  if (isAuthenticated) {
    return <Navigate to="/" replace />
  }

  function validate() {
    const errors = {}
    if (!email.trim()) {
      errors.email = 'Email is required.'
    } else if (!/^\S+@\S+\.\S+$/.test(email)) {
      errors.email = 'Enter a valid email address.'
    }
    if (!password) {
      errors.password = 'Password is required.'
    }
    return errors
  }

  async function handleSubmit(event) {
    event.preventDefault()
    setFormError('')

    const errors = validate()
    setFieldErrors(errors)
    if (Object.keys(errors).length > 0) {
      return
    }

    setIsSubmitting(true)
    try {
      await login(email, password)
      navigate('/', { replace: true })
    } catch (error) {
      if (error instanceof ApiError && error.status === 422) {
        setFormError('The provided credentials are incorrect.')
      } else {
        setFormError('Something went wrong. Please try again.')
      }
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-canvas-subtle px-2">
      <div className="w-full max-w-sm">
        <h1 className="mb-4 text-center text-2xl font-semibold text-fg">
          Table Game
        </h1>

        <form
          onSubmit={handleSubmit}
          noValidate
          className="rounded border border-border bg-canvas p-3 shadow-sm"
        >
          {formError && (
            <div className="mb-2 rounded border border-danger/40 bg-danger/10 px-2 py-1 text-sm text-danger">
              {formError}
            </div>
          )}

          <div className="mb-2">
            <label htmlFor="email" className="mb-1 block text-sm font-medium text-fg">
              Email address
            </label>
            <input
              id="email"
              type="email"
              autoComplete="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              className="w-full rounded border border-border px-2 py-1 text-fg outline-none focus:border-accent focus:ring-3 focus:ring-accent"
              aria-invalid={Boolean(fieldErrors.email)}
              aria-describedby={fieldErrors.email ? 'email-error' : undefined}
            />
            {fieldErrors.email && (
              <p id="email-error" className="mt-1 text-sm text-danger">
                {fieldErrors.email}
              </p>
            )}
          </div>

          <div className="mb-3">
            <label htmlFor="password" className="mb-1 block text-sm font-medium text-fg">
              Password
            </label>
            <input
              id="password"
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              className="w-full rounded border border-border px-2 py-1 text-fg outline-none focus:border-accent focus:ring-3 focus:ring-accent"
              aria-invalid={Boolean(fieldErrors.password)}
              aria-describedby={fieldErrors.password ? 'password-error' : undefined}
            />
            {fieldErrors.password && (
              <p id="password-error" className="mt-1 text-sm text-danger">
                {fieldErrors.password}
              </p>
            )}
          </div>

          <button
            type="submit"
            disabled={isSubmitting}
            className="w-full rounded border border-accent bg-accent px-2 py-1 font-medium text-white shadow-sm hover:bg-accent-hover hover:shadow-btn-hover disabled:cursor-not-allowed disabled:opacity-60"
          >
            {isSubmitting ? 'Signing in…' : 'Sign in'}
          </button>
        </form>

        <p className="mt-2 text-center text-sm text-fg-muted">
          Local dev seed: test@example.com / password
        </p>
      </div>
    </div>
  )
}
