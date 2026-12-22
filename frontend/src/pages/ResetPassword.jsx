import { useState } from 'react'
import { AnimatePresence } from 'motion/react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import AuthLayout from '../components/AuthLayout'
import { Alert, Button, Card, Field, Stamp } from '../components/ui'
import { useAuth } from '../context/AuthContext'
import { ApiError, apiFetch } from '../lib/api'
import { describedBy, focusFirstError } from '../lib/forms'
import { useTitle } from '../lib/useTitle'

const FIELD_ORDER = ['password', 'passwordConfirmation']

/**
 * Set a new password from a one-time reset link (made with `php artisan password:reset-link`).
 * Success signs the account out everywhere and sends you to sign in.
 */
export default function ResetPassword() {
  useTitle('New Password')
  const { token } = useParams()
  const [params] = useSearchParams()
  const email = params.get('email') ?? ''
  const { logout } = useAuth()
  const navigate = useNavigate()

  const [password, setPassword] = useState('')
  const [passwordConfirmation, setPasswordConfirmation] = useState('')
  const [fieldErrors, setFieldErrors] = useState({})
  const [formError, setFormError] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)

  function validate() {
    const errors = {}
    if (password.length < 8) {
      errors.password = 'Use at least 8 characters.'
    }
    if (password !== passwordConfirmation) {
      errors.passwordConfirmation = 'The passwords don’t match. Type the same password twice.'
    }
    return errors
  }

  async function handleSubmit(event) {
    event.preventDefault()
    setFormError('')

    const errors = validate()
    setFieldErrors(errors)
    if (Object.keys(errors).length > 0) {
      focusFirstError(errors, FIELD_ORDER)
      return
    }

    setIsSubmitting(true)
    try {
      await apiFetch('/reset-password', {
        method: 'POST',
        body: JSON.stringify({ token, email, password, password_confirmation: passwordConfirmation }),
      })
      // The reset ended every session, this browser's included. Clear it even if the saved
      // session is still being restored, or sign-in would bounce to a dead session.
      await logout()
      navigate(`/login?${new URLSearchParams({ reset: 'done', email })}`, { replace: true })
    } catch (error) {
      setIsSubmitting(false)
      if (error instanceof ApiError && error.status === 422) {
        const server = error.data?.errors ?? {}
        if (server.password) {
          const next = { password: server.password[0] }
          setFieldErrors(next)
          focusFirstError(next, FIELD_ORDER)
        } else {
          setFormError(server.token?.[0] ?? server.email?.[0] ?? error.message)
        }
      } else if (error instanceof ApiError && error.status === 429) {
        setFormError('Too many tries. Wait a minute, then try again.')
      } else {
        setFormError('The server could not change your password. Try again in a moment.')
      }
    }
  }

  if (!email) {
    return (
      <AuthLayout>
        <Card glass aria-labelledby="reset-problem" className="sm:p-4">
          <h1 id="reset-problem" className="text-h2 text-fg-strong">
            This Reset Link Is Incomplete
          </h1>
          <p className="mt-1 text-body text-fg">
            Part of the link is missing. Copy the whole link again, or ask for a new one.
          </p>
          <p className="mt-1 text-body-sm text-fg-muted">
            <Link to="/login" className="font-semibold text-link underline hover:text-fg-strong">
              Back to sign in
            </Link>
          </p>
        </Card>
      </AuthLayout>
    )
  }

  return (
    <AuthLayout busy={isSubmitting}>
      <Card glass aria-labelledby="reset-title" className="sm:p-4">
        <Stamp className="-rotate-[5deg]">Fresh start</Stamp>
        <h1 id="reset-title" className="text-h1 text-fg-strong">
          New Password
        </h1>
        <p className="mt-0.5 text-body-sm text-fg-muted">
          Choose a new password. This signs you out everywhere, for a fresh start.
        </p>

        <hr className="my-2 border-line-soft" />

        <form onSubmit={handleSubmit} noValidate className="grid gap-2">
          <AnimatePresence>{formError && <Alert key="form-error">{formError}</Alert>}</AnimatePresence>

          <Field id="reset-email" label="Email">
            <input
              id="reset-email"
              name="email"
              type="email"
              autoComplete="username"
              readOnly
              value={email}
              className="field"
            />
          </Field>

          <Field id="password" label="New password" hint="At least 8 characters." error={fieldErrors.password}>
            <input
              id="password"
              name="password"
              type="password"
              autoComplete="new-password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              className="field"
              aria-invalid={Boolean(fieldErrors.password)}
              aria-describedby={describedBy('password', { hint: true, error: fieldErrors.password })}
            />
          </Field>

          <Field id="passwordConfirmation" label="Confirm new password" error={fieldErrors.passwordConfirmation}>
            <input
              id="passwordConfirmation"
              name="password_confirmation"
              type="password"
              autoComplete="new-password"
              value={passwordConfirmation}
              onChange={(event) => setPasswordConfirmation(event.target.value)}
              className="field"
              aria-invalid={Boolean(fieldErrors.passwordConfirmation)}
              aria-describedby={describedBy('passwordConfirmation', { error: fieldErrors.passwordConfirmation })}
            />
          </Field>

          <Button type="submit" busy={isSubmitting} className="mt-1 w-full">
            {isSubmitting ? 'Saving Password…' : 'Save New Password'}
          </Button>
        </form>
      </Card>
    </AuthLayout>
  )
}
