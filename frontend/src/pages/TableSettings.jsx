import { useState } from 'react'
import { AnimatePresence } from 'motion/react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import AppShell from '../components/AppShell'
import ConfirmDialog from '../components/ConfirmDialog'
import { Alert, Button, ButtonLink, Card, Field, Stagger, Stamp } from '../components/ui'
import { useAuth } from '../context/AuthContext'
import { useLocale } from '../i18n/LocaleContext'
import { ApiError } from '../lib/api'
import { describedBy, focusFirstError } from '../lib/forms'
import { useApi } from '../lib/useApi'
import { useTitle } from '../lib/useTitle'

const FIELD_ORDER = ['settings-name', 'settings-description']

/** The game master renames the table, edits its description, or deletes it. */
export default function TableSettings() {
  const { id } = useParams()
  const { t } = useLocale()
  const table = useApi(`/tables/${id}`)
  useTitle(table.data ? t('settings.titleWithName', { name: table.data.name }) : t('settings.title'))

  if (table.status === 'loading') {
    return (
      <AppShell busy>
        <Card glass role="status" className="text-fg-muted">
          <p className="text-body">{t('table.loading')}</p>
        </Card>
      </AppShell>
    )
  }

  if (table.status === 'error' || table.data.my_role !== 'master') {
    const missing = table.error instanceof ApiError && table.error.status === 404
    return (
      <AppShell>
        <Card glass aria-labelledby="settings-problem">
          <h1 id="settings-problem" className="text-h2 text-fg-strong">
            {t(table.status === 'ready' ? 'settings.notMasterTitle' : 'settings.loadErrorTitle')}
          </h1>
          <p className="mt-1 text-body text-fg">
            {t(
              table.status === 'ready'
                ? 'settings.notMasterBody'
                : missing
                  ? 'settings.missingBody'
                  : 'common.serverDown',
            )}
          </p>
          <ButtonLink to={table.status === 'ready' ? `/tables/${id}` : '/'} variant="secondary" size="sm" className="mt-2">
            {t(table.status === 'ready' ? 'settings.backToTable' : 'common.backToTables')}
          </ButtonLink>
        </Card>
      </AppShell>
    )
  }

  return (
    <AppShell>
      <Link to={`/tables/${id}`} className="mb-2 inline-block rounded-sm text-body-sm text-link underline hover:text-fg-strong">
        {t('settings.back')}
      </Link>
      <SettingsForms table={table.data} />
    </AppShell>
  )
}

function SettingsForms({ table }) {
  const { authFetch } = useAuth()
  const { t } = useLocale()
  const navigate = useNavigate()

  const [name, setName] = useState(table.name)
  const [description, setDescription] = useState(table.description ?? '')
  const [fieldErrors, setFieldErrors] = useState({})
  const [formError, setFormError] = useState('')
  const [isSaving, setIsSaving] = useState(false)

  const [confirmOpen, setConfirmOpen] = useState(false)
  const [isDeleting, setIsDeleting] = useState(false)
  const [deleteError, setDeleteError] = useState('')

  async function handleSave(event) {
    event.preventDefault()
    setFormError('')

    const errors = name.trim() ? {} : { 'settings-name': t('newTable.nameRequired') }
    setFieldErrors(errors)
    if (Object.keys(errors).length > 0) {
      focusFirstError(errors, FIELD_ORDER)
      return
    }

    setIsSaving(true)
    try {
      await authFetch(`/tables/${table.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ name: name.trim(), description }),
      })
      navigate(`/tables/${table.id}`)
    } catch (error) {
      setIsSaving(false)
      if (error instanceof ApiError && error.status === 422) {
        const server = error.data?.errors ?? {}
        const next = {
          'settings-name': server.name?.[0],
          'settings-description': server.description?.[0],
        }
        setFieldErrors(next)
        focusFirstError(next, FIELD_ORDER)
      } else {
        setFormError(t('settings.saveError'))
      }
    }
  }

  async function handleDelete() {
    setIsDeleting(true)
    setDeleteError('')
    try {
      await authFetch(`/tables/${table.id}`, { method: 'DELETE' })
      navigate('/', { replace: true })
    } catch {
      setIsDeleting(false)
      setDeleteError(t('settings.deleteError'))
    }
  }

  return (
    <Stagger className="grid gap-3">
      <Card glass aria-labelledby="settings-title" className="sm:p-4">
        <Stamp className="rotate-2">{t('settings.stamp')}</Stamp>
        <h1 id="settings-title" className="text-h1 text-fg-strong">
          {t('settings.title')}
        </h1>
        <p className="mt-0.5 max-w-prose text-body-sm text-fg-muted">
          {t('settings.intro')}
        </p>

        <hr className="my-2 border-line-soft" />

        <form onSubmit={handleSave} noValidate className="grid max-w-xl gap-2">
          <AnimatePresence>{formError && <Alert key="form-error">{formError}</Alert>}</AnimatePresence>

          <Field id="settings-name" label={t('newTable.nameLabel')} error={fieldErrors['settings-name']}>
            <input
              id="settings-name"
              name="name"
              type="text"
              autoComplete="off"
              maxLength={80}
              value={name}
              onChange={(event) => setName(event.target.value)}
              className="field"
              aria-invalid={Boolean(fieldErrors['settings-name'])}
              aria-describedby={describedBy('settings-name', { error: fieldErrors['settings-name'] })}
            />
          </Field>

          <Field
            id="settings-description"
            label={t('newTable.descriptionLabel')}
            hint={t('settings.descriptionHint')}
            error={fieldErrors['settings-description']}
          >
            <textarea
              id="settings-description"
              name="description"
              rows={5}
              maxLength={2000}
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              className="field resize-y"
              aria-invalid={Boolean(fieldErrors['settings-description'])}
              aria-describedby={describedBy('settings-description', {
                hint: true,
                error: fieldErrors['settings-description'],
              })}
            />
          </Field>

          <Field id="settings-system" label={t('newTable.systemLabel')} hint={t('settings.systemHint')}>
            <input
              id="settings-system"
              type="text"
              readOnly
              value={table.system.name}
              className="field"
              aria-describedby="settings-system-hint"
            />
          </Field>

          <div className="mt-1 flex flex-wrap gap-1">
            <Button type="submit" busy={isSaving}>
              {t(isSaving ? 'settings.saving' : 'settings.save')}
            </Button>
            <ButtonLink to={`/tables/${table.id}`} variant="secondary">
              {t('common.cancel')}
            </ButtonLink>
          </div>
        </form>
      </Card>

      <Card aria-labelledby="delete-title">
        <h2 id="delete-title" className="text-h2 text-fg-strong">
          {t('settings.deleteTitle')}
        </h2>
        <p className="mt-0.5 max-w-prose text-body-sm text-fg">
          {t('settings.deleteBody')}
        </p>
        <Button variant="danger" onClick={() => setConfirmOpen(true)} className="mt-2">
          {t('settings.deleteButton')}
        </Button>
      </Card>

      <ConfirmDialog
        open={confirmOpen}
        title={t('settings.confirmTitle', { name: table.name })}
        confirmLabel={t('settings.deleteButton')}
        busyLabel={t('settings.deleting')}
        busy={isDeleting}
        error={deleteError}
        onConfirm={handleDelete}
        onCancel={() => {
          setConfirmOpen(false)
          setDeleteError('')
        }}
      >
        {t('settings.confirmBody')}
      </ConfirmDialog>
    </Stagger>
  )
}
