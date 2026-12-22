import { useId, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { useAuth } from '../context/AuthContext'
import { useLocale } from '../i18n/LocaleContext'
import { ApiError } from '../lib/api'
import { formatDateTime } from '../lib/dates'
import { EMAIL_PATTERN, describedBy } from '../lib/forms'
import { Button, Card, Field } from './ui'

/**
 * Invite someone by email and get a one-time link to send them. Without props it makes an
 * account invitation; pass a table's `endpoint` to invite a player to that table.
 */
export default function InviteForm({
  endpoint = '/invitations',
  title,
  description,
  variant = 'primary',
  onCreated,
}) {
  const { authFetch } = useAuth()
  const { t } = useLocale()
  const titleId = useId()
  const inputId = useId()

  const [email, setEmail] = useState('')
  const [error, setError] = useState('')
  const [result, setResult] = useState(null)
  const [copyState, setCopyState] = useState('idle') // idle | copied | failed
  const [isSubmitting, setIsSubmitting] = useState(false)

  async function handleSubmit(event) {
    event.preventDefault()
    setError('')
    setResult(null)
    setCopyState('idle')

    if (!EMAIL_PATTERN.test(email)) {
      setError(t('common.emailInvalid'))
      document.getElementById(inputId)?.focus()
      return
    }

    setIsSubmitting(true)
    try {
      const data = await authFetch(endpoint, {
        method: 'POST',
        body: JSON.stringify({ email }),
      })
      setResult(data)
      setEmail('')
      onCreated?.(data)
    } catch (err) {
      if (err instanceof ApiError && err.status === 422) {
        setError(err.data?.errors?.email?.[0] ?? t('common.emailInvalid'))
      } else {
        setError(t('inviteForm.serverError'))
      }
      document.getElementById(inputId)?.focus()
    } finally {
      setIsSubmitting(false)
    }
  }

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(result.url)
      setCopyState('copied')
    } catch {
      setCopyState('failed')
    }
  }

  return (
    <Card aria-labelledby={titleId}>
      <h2 id={titleId} className="text-h2 text-fg-strong">
        {title ?? t('inviteForm.title')}
      </h2>
      <p className="mt-0.5 max-w-prose text-body-sm text-fg-muted">{description ?? t('inviteForm.description')}</p>

      <form onSubmit={handleSubmit} noValidate className="mt-2 grid max-w-md gap-1.5">
        <Field id={inputId} label={t('inviteForm.emailLabel')} error={error}>
            <input
              id={inputId}
              name="invite-email"
              type="email"
              inputMode="email"
              autoComplete="off"
              autoCapitalize="none"
              spellCheck={false}
              placeholder={t('inviteForm.emailPlaceholder')}
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              className="field"
              aria-invalid={Boolean(error)}
              aria-describedby={describedBy(inputId, { error })}
            />
        </Field>
        <Button type="submit" variant={variant} busy={isSubmitting} className="justify-self-start">
          {t(isSubmitting ? 'inviteForm.submitting' : 'inviteForm.submit')}
        </Button>
      </form>

      <AnimatePresence>
        {result && (
          <motion.div
            key={result.url}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 8 }}
            transition={{ duration: 0.25 }}
            className="mt-2 rounded-md border border-line-soft bg-sunken p-1.5"
          >
            <p className="text-body-sm text-fg">
              {t('inviteForm.linkFor', { email: <span className="font-semibold wrap-break-word">{result.email}</span> })}
            </p>
            <p className="text-caption text-fg-muted tabular-nums">
              {t('inviteForm.validUntil', { date: formatDateTime(result.expires_at) })}
            </p>
            {result.has_account !== undefined && (
              <p className="text-caption text-fg-muted">
                {t(result.has_account ? 'inviteForm.hasAccount' : 'inviteForm.noAccount')}
              </p>
            )}
            <div className="mt-1 flex flex-col gap-1 sm:flex-row">
              <label htmlFor={`${inputId}-link`} className="sr-only">
                {t('inviteForm.linkLabel')}
              </label>
              <input
                id={`${inputId}-link`}
                readOnly
                value={result.url}
                onFocus={(event) => event.target.select()}
                className="field min-w-0 flex-1 font-mono"
              />
              <Button variant="secondary" onClick={handleCopy} className="sm:w-15">
                <AnimatePresence mode="wait" initial={false}>
                  <motion.span
                    key={copyState === 'copied' ? 'copied' : 'copy'}
                    initial={{ opacity: 0, y: 4 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -4 }}
                    transition={{ duration: 0.12 }}
                  >
                    {t(copyState === 'copied' ? 'inviteForm.copied' : 'inviteForm.copy')}
                  </motion.span>
                </AnimatePresence>
              </Button>
            </div>
            <p aria-live="polite" className="mt-0.5 text-caption text-fg-muted">
              {copyState === 'copied' && t('inviteForm.copiedStatus')}
              {copyState === 'failed' && t('inviteForm.copyFailed')}
            </p>
          </motion.div>
        )}
      </AnimatePresence>
    </Card>
  )
}
