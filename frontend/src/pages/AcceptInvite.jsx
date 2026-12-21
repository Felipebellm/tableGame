import { useEffect, useState } from 'react'
import { AnimatePresence } from 'motion/react'
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom'
import AuthLayout from '../components/AuthLayout'
import Gear from '../components/Gear'
import { Alert, Button, Field, Plate } from '../components/ui'
import { useAuth } from '../context/AuthContext'
import { ApiError, apiFetch } from '../lib/api'
import { describedBy, focusFirstError } from '../lib/forms'

const FIELD_ORDER = ['name', 'password', 'passwordConfirmation']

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
      errors.name = 'Enter the name other players will see.'
    }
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
      await acceptInvitation(token, { name: name.trim(), password, passwordConfirmation })
      navigate('/', { replace: true })
    } catch (error) {
      setIsSubmitting(false)
      if (error instanceof ApiError && error.status === 422) {
        const serverErrors = error.data?.errors ?? {}
        const next = {
          name: serverErrors.name?.[0],
          password: serverErrors.password?.[0],
        }
        setFieldErrors(next)
        focusFirstError(next, FIELD_ORDER)
      } else if (error instanceof ApiError && (error.status === 404 || error.status === 409)) {
        setFormError(error.message)
      } else {
        setFormError('The server could not create your account. Try again in a moment.')
      }
    }
  }

  return (
    <AuthLayout busy={status === 'loading' || isSubmitting} stamp="By invitation">
      {status === 'loading' && (
        <Plate role="status" className="flex flex-col items-center gap-1.5 text-center lg:p-4">
          <Gear busy size={56} />
          <p className="font-mono text-label text-fg-muted uppercase">Checking your invitation…</p>
        </Plate>
      )}

      {(status === 'invalid' || status === 'error') && (
        <Plate aria-labelledby="invite-problem" className="lg:p-4">
          <h1 id="invite-problem" className="text-h2 text-fg-strong">
            {status === 'invalid' ? 'This Invitation Can’t Be Used' : 'Invitation Didn’t Load'}
          </h1>
          <p className="mt-1 text-body text-fg">
            {status === 'invalid'
              ? 'It is invalid, already used, or past its 7 days.'
              : 'The server did not answer. Reload the page to try again.'}
          </p>
          <p className="mt-1 text-body-sm text-fg-muted">
            Ask whoever invited you for a new link, or{' '}
            <Link to="/login" className="font-semibold text-accent underline hover:text-accent-hover">
              sign in
            </Link>{' '}
            if you already have an account.
          </p>
        </Plate>
      )}

      {status === 'ready' && (
        <Plate aria-labelledby="invite-title" className="lg:p-4">
          <h1 id="invite-title" className="text-h1 font-stretch-semi-expanded text-fg-strong">
            Join the Table
          </h1>
          <p className="mt-0.5 text-body-sm text-fg-muted">
            Choose the name other players will see and a password.
          </p>

          <hr className="rule-engraved my-2" />

          <form onSubmit={handleSubmit} noValidate className="grid gap-2">
            <AnimatePresence>{formError && <Alert key="form-error">{formError}</Alert>}</AnimatePresence>

            <Field id="invited-email" label="Invited email">
              <input
                id="invited-email"
                name="email"
                type="email"
                autoComplete="username"
                readOnly
                value={invitation.email}
                className="field"
              />
            </Field>

            <Field id="name" label="Name" error={fieldErrors.name}>
              <input
                id="name"
                name="name"
                type="text"
                autoComplete="name"
                placeholder="Mira Stonehand…"
                value={name}
                onChange={(event) => setName(event.target.value)}
                className="field"
                aria-invalid={Boolean(fieldErrors.name)}
                aria-describedby={describedBy('name', { error: fieldErrors.name })}
              />
            </Field>

            <Field id="password" label="Password" hint="At least 8 characters." error={fieldErrors.password}>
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

            <Field id="passwordConfirmation" label="Confirm password" error={fieldErrors.passwordConfirmation}>
              <input
                id="passwordConfirmation"
                name="password_confirmation"
                type="password"
                autoComplete="new-password"
                value={passwordConfirmation}
                onChange={(event) => setPasswordConfirmation(event.target.value)}
                className="field"
                aria-invalid={Boolean(fieldErrors.passwordConfirmation)}
                aria-describedby={describedBy('passwordConfirmation', {
                  error: fieldErrors.passwordConfirmation,
                })}
              />
            </Field>

            <Button type="submit" busy={isSubmitting} className="mt-1 w-full">
              {isSubmitting ? 'Creating Account…' : 'Create Account'}
            </Button>
          </form>
        </Plate>
      )}
    </AuthLayout>
  )
}
