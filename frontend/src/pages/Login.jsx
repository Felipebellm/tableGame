import { useState } from 'react'
import { AnimatePresence } from 'motion/react'
import { Navigate, useNavigate, useSearchParams } from 'react-router-dom'
import AuthLayout from '../components/AuthLayout'
import { Alert, Button, Card, Field, Stamp } from '../components/ui'
import { useAuth } from '../context/AuthContext'
import { useLocale } from '../i18n/LocaleContext'
import { ApiError } from '../lib/api'
import { EMAIL_PATTERN, describedBy, focusFirstError, safeNextPath } from '../lib/forms'
import { useTitle } from '../lib/useTitle'

const FIELD_ORDER = ['email', 'password']

export default function Login() {
  const { t } = useLocale()
  useTitle(t('login.title'))
  const { login, isAuthenticated } = useAuth()
  const navigate = useNavigate()
  const [params] = useSearchParams()
  // Where to go after signing in, e.g. back to an invitation. Only paths inside the app.
  const next = safeNextPath(params.get('next')) ?? '/'
  const passwordWasReset = params.get('reset') === 'done'

  const [email, setEmail] = useState(() => params.get('email') ?? '')
  const [password, setPassword] = useState('')
  const [fieldErrors, setFieldErrors] = useState({})
  const [formError, setFormError] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)

  if (isAuthenticated) {
    return <Navigate to={next} replace />
  }

  function validate() {
    const errors = {}
    if (!email.trim()) {
      errors.email = t('login.emailRequired')
    } else if (!EMAIL_PATTERN.test(email)) {
      errors.email = t('common.emailInvalid')
    }
    if (!password) {
      errors.password = t('login.passwordRequired')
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
      navigate(next, { replace: true })
    } catch (error) {
      if (error instanceof ApiError && error.status === 422) {
        setFormError(t('login.wrongCredentials'))
      } else {
        setFormError(t('login.serverError'))
      }
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <AuthLayout busy={isSubmitting}>
      <Card glass aria-labelledby="login-title" className="sm:p-4">
        <Stamp className="-rotate-6">{t('login.stamp')}</Stamp>
        <h1 id="login-title" className="text-h1 text-fg-strong">
          {t('login.title')}
        </h1>
        <p className="mt-0.5 text-body-sm text-fg-muted">
          {t('login.intro')}
        </p>

        <hr className="my-2 border-line-soft" />

        <form onSubmit={handleSubmit} noValidate className="grid gap-2">
          {passwordWasReset && !formError && (
            <p role="status" className="rounded-md border border-success/60 bg-success/10 px-1.5 py-1 text-body-sm text-fg">
              {t('login.resetDone')}
            </p>
          )}
          <AnimatePresence>{formError && <Alert key="form-error">{formError}</Alert>}</AnimatePresence>

          <Field id="email" label={t('login.emailLabel')} error={fieldErrors.email}>
            <input
              id="email"
              name="email"
              type="email"
              inputMode="email"
              autoComplete="email"
              autoCapitalize="none"
              spellCheck={false}
              placeholder={t('login.emailPlaceholder')}
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              className="field"
              aria-invalid={Boolean(fieldErrors.email)}
              aria-describedby={describedBy('email', { error: fieldErrors.email })}
            />
          </Field>

          <Field id="password" label={t('login.passwordLabel')} error={fieldErrors.password}>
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
            {t(isSubmitting ? 'login.submitting' : 'login.submit')}
          </Button>
        </form>

        <p className="mt-2 text-caption text-fg-muted">
          {t('login.forgot')}
        </p>

        {import.meta.env.DEV && (
          <p className="mt-2 text-caption text-fg-muted">
            {t('login.devSeed')} <span className="font-mono">test@example.com</span> /{' '}
            <span className="font-mono">password</span>
          </p>
        )}
      </Card>
    </AuthLayout>
  )
}
