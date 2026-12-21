import { useState } from 'react'
import { AnimatePresence } from 'motion/react'
import { Navigate, useNavigate } from 'react-router-dom'
import AuthLayout from '../components/AuthLayout'
import { Alert, Button, Card, Field, Stamp } from '../components/ui'
import { useAuth } from '../context/AuthContext'
import { ApiError } from '../lib/api'
import { EMAIL_PATTERN, describedBy, focusFirstError } from '../lib/forms'

const FIELD_ORDER = ['email', 'password']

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
      errors.email = 'Enter your email address.'
    } else if (!EMAIL_PATTERN.test(email)) {
      errors.email = 'Enter an email address like name@example.com.'
    }
    if (!password) {
      errors.password = 'Enter your password.'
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
      await login(email, password)
      navigate('/', { replace: true })
    } catch (error) {
      if (error instanceof ApiError && error.status === 422) {
        setFormError('That email and password don’t match. Check both and try again.')
      } else {
        setFormError('The server could not sign you in. Try again in a moment.')
      }
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <AuthLayout busy={isSubmitting}>
      <Card glass aria-labelledby="login-title" className="sm:p-4">
        <Stamp className="-rotate-6">Invite only</Stamp>
        <h1 id="login-title" className="text-h1 text-fg-strong">
          Sign In
        </h1>
        <p className="mt-0.5 text-body-sm text-fg-muted">
          Accounts are by invitation. Use the email address your invitation was sent to.
        </p>

        <hr className="my-2 border-line-soft" />

        <form onSubmit={handleSubmit} noValidate className="grid gap-2">
          <AnimatePresence>{formError && <Alert key="form-error">{formError}</Alert>}</AnimatePresence>

          <Field id="email" label="Email address" error={fieldErrors.email}>
            <input
              id="email"
              name="email"
              type="email"
              inputMode="email"
              autoComplete="email"
              autoCapitalize="none"
              spellCheck={false}
              placeholder="you@example.com…"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              className="field"
              aria-invalid={Boolean(fieldErrors.email)}
              aria-describedby={describedBy('email', { error: fieldErrors.email })}
            />
          </Field>

          <Field id="password" label="Password" error={fieldErrors.password}>
            <input
              id="password"
              name="password"
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              className="field"
              aria-invalid={Boolean(fieldErrors.password)}
              aria-describedby={describedBy('password', { error: fieldErrors.password })}
            />
          </Field>

          <Button type="submit" busy={isSubmitting} className="mt-1 w-full">
            {isSubmitting ? 'Signing In…' : 'Sign In'}
          </Button>
        </form>

        {import.meta.env.DEV && (
          <p className="mt-2 text-caption text-fg-muted">
            Local dev seed: <span className="font-mono">test@example.com</span> /{' '}
            <span className="font-mono">password</span>
          </p>
        )}
      </Card>
    </AuthLayout>
  )
}
