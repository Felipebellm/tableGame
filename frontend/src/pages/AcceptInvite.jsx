import { useEffect, useState } from 'react'
import { AnimatePresence } from 'motion/react'
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom'
import AuthLayout from '../components/AuthLayout'
import { Alert, Button, ButtonLink, Card, Field, Stamp } from '../components/ui'
import { useAuth } from '../context/AuthContext'
import { useLocale } from '../i18n/LocaleContext'
import { ApiError, apiFetch } from '../lib/api'
import { describedBy, focusFirstError } from '../lib/forms'
import { useTitle } from '../lib/useTitle'

const FIELD_ORDER = ['name', 'password', 'passwordConfirmation']

/**
 * Where an invitation link lands. An account invitation creates the account. A table invitation
 * creates the account and seats it, or, for someone who already has one, asks them to sign in
 * with that email and then join.
 */
export default function AcceptInvite() {
  const { t } = useLocale()
  useTitle(t('accept.title'))
  const { token } = useParams()
  const { user, isAuthenticated, isLoading, logout } = useAuth()

  const [invitation, setInvitation] = useState(null)
  const [status, setStatus] = useState('loading') // loading | ready | invalid | error
  // While an account is being created, keep the form on screen even once signed in.
  const [creating, setCreating] = useState(false)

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

  const waiting = status === 'loading' || isLoading

  let view = null
  if (!waiting && status === 'ready') {
    const signedInAsInvitee = isAuthenticated && user.email.toLowerCase() === invitation.email
    if (creating) {
      view = 'create'
    } else if (!invitation.table) {
      // A plain account invitation.
      view = isAuthenticated ? 'home' : invitation.has_account ? 'has-account' : 'create'
    } else if (isAuthenticated && !signedInAsInvitee) {
      view = 'wrong-account'
    } else if (signedInAsInvitee) {
      view = 'join'
    } else {
      view = invitation.has_account ? 'sign-in' : 'create'
    }
  }

  if (view === 'home') {
    return <Navigate to="/" replace />
  }

  return (
    <AuthLayout busy={waiting || creating}>
      {waiting && (
        <Card glass role="status" className="text-center text-fg-muted sm:p-4">
          <p className="text-body-sm">{t('accept.checking')}</p>
        </Card>
      )}

      {!waiting && (status === 'invalid' || status === 'error') && <InvitationProblem status={status} />}

      {view === 'create' && <CreateAccount token={token} invitation={invitation} onCreating={setCreating} />}
      {view === 'join' && <JoinTable token={token} invitation={invitation} />}
      {view === 'sign-in' && <SignInToJoin token={token} invitation={invitation} />}
      {view === 'has-account' && <AlreadyHasAccount invitation={invitation} />}
      {view === 'wrong-account' && <WrongAccount invitation={invitation} user={user} onSignOut={logout} />}
    </AuthLayout>
  )
}

function InvitationProblem({ status }) {
  const { t } = useLocale()
  return (
    <Card glass aria-labelledby="invite-problem" className="sm:p-4">
      <h1 id="invite-problem" className="text-h2 text-fg-strong">
        {t(status === 'invalid' ? 'accept.invalidTitle' : 'accept.errorTitle')}
      </h1>
      <p className="mt-1 text-body text-fg">
        {t(status === 'invalid' ? 'accept.invalidBody' : 'accept.errorBody')}
      </p>
      <p className="mt-1 text-body-sm text-fg-muted">
        {t('accept.askNew', {
          signIn: (
            <Link to="/login" className="font-semibold text-link underline hover:text-fg-strong">
              {t('accept.signInLink')}
            </Link>
          ),
        })}
      </p>
    </Card>
  )
}

/** "Mira invited you to The Sunken Keep (Fantasia 5E)." */
function TableLine({ table }) {
  const { t } = useLocale()
  return t('accept.tableLine', {
    master: table.master ? <bdi>{table.master}</bdi> : t('accept.someMaster'),
    table: <span className="font-semibold text-fg-strong wrap-break-word">{table.name}</span>,
    system: table.system,
  })
}

function CreateAccount({ token, invitation, onCreating }) {
  const { acceptInvitation } = useAuth()
  const { t } = useLocale()
  const navigate = useNavigate()

  const [name, setName] = useState('')
  const [password, setPassword] = useState('')
  const [passwordConfirmation, setPasswordConfirmation] = useState('')
  const [fieldErrors, setFieldErrors] = useState({})
  const [formError, setFormError] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)

  function validate() {
    const errors = {}
    if (!name.trim()) {
      errors.name = t('accept.nameRequired')
    }
    if (password.length < 8) {
      errors.password = t('common.passwordMin')
    }
    if (password !== passwordConfirmation) {
      errors.passwordConfirmation = t('common.passwordMismatch')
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
    onCreating(true)
    try {
      const data = await acceptInvitation(token, { name: name.trim(), password, passwordConfirmation })
      navigate(data.table_id ? `/tables/${data.table_id}` : '/', { replace: true })
    } catch (error) {
      setIsSubmitting(false)
      onCreating(false)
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
        setFormError(t('accept.createError'))
      }
    }
  }

  return (
    <Card glass aria-labelledby="invite-title" className="sm:p-4">
      <Stamp className="rotate-[4deg]">{t('accept.stamp')}</Stamp>
      <h1 id="invite-title" className="text-h1 text-fg-strong">
        {t('accept.createTitle')}
      </h1>
      <p className="mt-0.5 text-body-sm text-fg-muted">
        {invitation.table && (
          <>
            <TableLine table={invitation.table} />{' '}
          </>
        )}
        {t('accept.createIntro')}
      </p>

      <hr className="my-2 border-line-soft" />

      <form onSubmit={handleSubmit} noValidate className="grid gap-2">
        <AnimatePresence>{formError && <Alert key="form-error">{formError}</Alert>}</AnimatePresence>

        <Field id="invited-email" label={t('accept.invitedEmail')}>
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

        <Field id="name" label={t('accept.nameLabel')} error={fieldErrors.name}>
          <input
            id="name"
            name="name"
            type="text"
            autoComplete="name"
            placeholder={t('accept.namePlaceholder')}
            value={name}
            onChange={(event) => setName(event.target.value)}
            className="field"
            aria-invalid={Boolean(fieldErrors.name)}
            aria-describedby={describedBy('name', { error: fieldErrors.name })}
          />
        </Field>

        <Field id="password" label={t('accept.passwordLabel')} hint={t('common.passwordHint')} error={fieldErrors.password}>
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

        <Field id="passwordConfirmation" label={t('accept.confirmLabel')} error={fieldErrors.passwordConfirmation}>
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
          {t(isSubmitting ? 'accept.creating' : invitation.table ? 'accept.createAndJoin' : 'accept.create')}
        </Button>
      </form>
    </Card>
  )
}

function JoinTable({ token, invitation }) {
  const { authFetch } = useAuth()
  const { t } = useLocale()
  const navigate = useNavigate()
  const [isJoining, setIsJoining] = useState(false)
  const [error, setError] = useState('')

  async function handleJoin() {
    setIsJoining(true)
    setError('')
    try {
      const data = await authFetch(`/invitations/${encodeURIComponent(token)}/join`, { method: 'POST' })
      navigate(`/tables/${data.table_id}`, { replace: true })
    } catch (err) {
      setIsJoining(false)
      setError(
        err instanceof ApiError && err.status < 500
          ? err.message
          : t('accept.joinError'),
      )
    }
  }

  return (
    <Card glass aria-labelledby="join-title" className="sm:p-4">
      <Stamp className="rotate-[4deg]">{t('accept.stamp')}</Stamp>
      <h1 id="join-title" className="text-h1 text-fg-strong wrap-break-word">
        {t('accept.joinTitle', { table: invitation.table.name })}
      </h1>
      <p className="mt-1 text-body text-fg">
        <TableLine table={invitation.table} />
      </p>
      <div className="mt-2">
        <AnimatePresence>{error && <Alert key="join-error">{error}</Alert>}</AnimatePresence>
      </div>
      <Button onClick={handleJoin} busy={isJoining} className="mt-1 w-full">
        {t(isJoining ? 'accept.joining' : 'accept.join')}
      </Button>
    </Card>
  )
}

function SignInToJoin({ token, invitation }) {
  const { t } = useLocale()
  const next = `/invite/${token}`
  const params = new URLSearchParams({ next, email: invitation.email })

  return (
    <Card glass aria-labelledby="signin-title" className="sm:p-4">
      <Stamp className="rotate-[4deg]">{t('accept.stamp')}</Stamp>
      <h1 id="signin-title" className="text-h1 text-fg-strong wrap-break-word">
        {t('accept.joinTitle', { table: invitation.table.name })}
      </h1>
      <p className="mt-1 text-body text-fg">
        <TableLine table={invitation.table} />
      </p>
      <p className="mt-1 text-body-sm text-fg-muted">
        {t('accept.signInBody', { email: <span className="font-semibold wrap-break-word">{invitation.email}</span> })}
      </p>
      <ButtonLink to={`/login?${params}`} className="mt-2 w-full">
        {t('accept.signInButton')}
      </ButtonLink>
    </Card>
  )
}

function AlreadyHasAccount({ invitation }) {
  const { t } = useLocale()
  return (
    <Card glass aria-labelledby="has-account-title" className="sm:p-4">
      <h1 id="has-account-title" className="text-h2 text-fg-strong">
        {t('accept.hasAccountTitle')}
      </h1>
      <p className="mt-1 text-body text-fg">
        {t('accept.hasAccountBody', { email: <span className="font-semibold wrap-break-word">{invitation.email}</span> })}
      </p>
      <ButtonLink to={`/login?${new URLSearchParams({ email: invitation.email })}`} className="mt-2 w-full">
        {t('accept.signIn')}
      </ButtonLink>
    </Card>
  )
}

function WrongAccount({ invitation, user, onSignOut }) {
  const { t } = useLocale()
  const [isSigningOut, setIsSigningOut] = useState(false)

  async function handleSignOut() {
    setIsSigningOut(true)
    await onSignOut()
  }

  return (
    <Card glass aria-labelledby="wrong-account-title" className="sm:p-4">
      <h1 id="wrong-account-title" className="text-h2 text-fg-strong">
        {t('accept.wrongTitle')}
      </h1>
      <p className="mt-1 text-body text-fg">
        {t('accept.wrongBody', {
          invited: <span className="font-semibold wrap-break-word">{invitation.email}</span>,
          current: <span className="font-semibold wrap-break-word">{user.email}</span>,
        })}
      </p>
      <p className="mt-1 text-body-sm text-fg-muted">
        {t('accept.wrongHint', { email: invitation.email })}
      </p>
      <div className="mt-2 flex flex-wrap gap-1">
        <Button onClick={handleSignOut} busy={isSigningOut}>
          {t(isSigningOut ? 'accept.signingOut' : 'accept.signOut')}
        </Button>
        <ButtonLink to="/" variant="secondary">
          {t('accept.goHome')}
        </ButtonLink>
      </div>
    </Card>
  )
}
