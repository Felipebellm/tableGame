import { useEffect, useState } from 'react'
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { ApiError, apiFetch } from '../lib/api'

const inputClass =
  'w-full rounded border border-border px-2 py-1 text-fg outline-none focus:border-accent focus:ring-3 focus:ring-accent'

export default function AcceptInvite() {
  const { token } = useParams()
  const { acceptInvitation, isAuthenticated } = useAuth()
  const navigate = useNavigate()

  const [invitation, setInvitation] = useState(null)
  const [status, setStatus] = useState('loading') // loading | ready | invalid | error

  const [name, setName] = useState('')
  const [password, setPassword] = useState('')
  const [passwordConfirmation, setPasswordConfirmation] = useState('')
  const [fieldErrors, setFieldErrors] = useState({})
  const [formError, setFormError] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)

  useEffect(() => {
    let cancelled = false

    apiFetch(`/invitations/${encodeURIComponent(token)}`)
      .then((data) => {
        if (!cancelled) {
          setInvitation(data)
          setStatus('ready')
        }
      })
      .catch((error) => {
        if (!cancelled) {
          setStatus(error instanceof ApiError && error.status === 404 ? 'invalid' : 'error')
        }
      })

    return () => {
      cancelled = true
    }
  }, [token])

  if (isAuthenticated && !isSubmitting) {
    return <Navigate to="/" replace />
  }

  function validate() {
    const errors = {}
    if (!name.trim()) {
      errors.name = 'Name is required.'
    }
    if (password.length < 8) {
      errors.password = 'Password must be at least 8 characters.'
    }
    if (password !== passwordConfirmation) {
      errors.passwordConfirmation = 'Passwords do not match.'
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
      await acceptInvitation(token, { name: name.trim(), password, passwordConfirmation })
      navigate('/', { replace: true })
    } catch (error) {
      setIsSubmitting(false)
      if (error instanceof ApiError && error.status === 422) {
        const serverErrors = error.data?.errors ?? {}
        setFieldErrors({
          name: serverErrors.name?.[0],
          password: serverErrors.password?.[0],
        })
      } else if (error instanceof ApiError && (error.status === 404 || error.status === 409)) {
        setFormError(error.message)
      } else {
        setFormError('Something went wrong. Please try again.')
      }
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-canvas-subtle px-2">
      <div className="w-full max-w-sm">
        <h1 className="mb-4 text-center text-2xl font-semibold text-fg">Table Game</h1>

        {status === 'loading' && <p className="text-center text-fg-muted">Checking your invitation…</p>}

        {(status === 'invalid' || status === 'error') && (
          <div className="rounded border border-border bg-canvas p-3 text-center shadow-sm">
            <p className="text-fg">
              {status === 'invalid'
                ? 'This invitation is invalid, already used, or expired.'
                : 'Could not load this invitation. Please try again.'}
            </p>
            <p className="mt-1 text-sm text-fg-muted">
              Ask whoever invited you for a new link, or{' '}
              <Link to="/login" className="text-accent hover:underline">
                sign in
              </Link>{' '}
              if you already have an account.
            </p>
          </div>
        )}

        {status === 'ready' && (
          <form
            onSubmit={handleSubmit}
            noValidate
            className="rounded border border-border bg-canvas p-3 shadow-sm"
          >
            <p className="mb-2 text-sm text-fg-muted">
              You were invited as <span className="font-medium text-fg">{invitation.email}</span>.
              Choose a name and password to create your account.
            </p>

            {formError && (
              <div className="mb-2 rounded border border-danger/40 bg-danger/10 px-2 py-1 text-sm text-danger">
                {formError}
              </div>
            )}

            <Field id="name" label="Name" error={fieldErrors.name}>
              <input
                id="name"
                type="text"
                autoComplete="name"
                value={name}
                onChange={(event) => setName(event.target.value)}
                className={inputClass}
                aria-invalid={Boolean(fieldErrors.name)}
                aria-describedby={fieldErrors.name ? 'name-error' : undefined}
              />
            </Field>

            <Field id="password" label="Password" error={fieldErrors.password}>
              <input
                id="password"
                type="password"
                autoComplete="new-password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                className={inputClass}
                aria-invalid={Boolean(fieldErrors.password)}
                aria-describedby={fieldErrors.password ? 'password-error' : undefined}
              />
            </Field>

            <Field
              id="passwordConfirmation"
              label="Confirm password"
              error={fieldErrors.passwordConfirmation}
              className="mb-3"
            >
              <input
                id="passwordConfirmation"
                type="password"
                autoComplete="new-password"
                value={passwordConfirmation}
                onChange={(event) => setPasswordConfirmation(event.target.value)}
                className={inputClass}
                aria-invalid={Boolean(fieldErrors.passwordConfirmation)}
                aria-describedby={
                  fieldErrors.passwordConfirmation ? 'passwordConfirmation-error' : undefined
                }
              />
            </Field>

            <button
              type="submit"
              disabled={isSubmitting}
              className="w-full rounded border border-accent bg-accent px-2 py-1 font-medium text-white shadow-sm hover:bg-accent-hover hover:shadow-btn-hover disabled:cursor-not-allowed disabled:opacity-60"
            >
              {isSubmitting ? 'Creating account…' : 'Create account'}
            </button>
          </form>
        )}
      </div>
    </div>
  )
}

function Field({ id, label, error, className = 'mb-2', children }) {
  return (
    <div className={className}>
      <label htmlFor={id} className="mb-1 block text-sm font-medium text-fg">
        {label}
      </label>
      {children}
      {error && (
        <p id={`${id}-error`} className="mt-1 text-sm text-danger">
          {error}
        </p>
      )}
    </div>
  )
}
