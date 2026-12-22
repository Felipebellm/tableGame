import { useState } from 'react'
import { AnimatePresence } from 'motion/react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import AppShell from '../components/AppShell'
import ConfirmDialog from '../components/ConfirmDialog'
import { Alert, Button, ButtonLink, Card, Field, Stagger, Stamp } from '../components/ui'
import { useAuth } from '../context/AuthContext'
import { ApiError } from '../lib/api'
import { describedBy, focusFirstError } from '../lib/forms'
import { useApi } from '../lib/useApi'
import { useTitle } from '../lib/useTitle'

const FIELD_ORDER = ['settings-name', 'settings-description']

/** The game master renames the table, edits its description, or deletes it. */
export default function TableSettings() {
  const { id } = useParams()
  const table = useApi(`/tables/${id}`)
  useTitle(table.data ? `Settings: ${table.data.name}` : 'Table Settings')

  if (table.status === 'loading') {
    return (
      <AppShell busy>
        <Card glass role="status" className="text-fg-muted">
          <p className="text-body">Loading the table…</p>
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
            {table.status === 'ready' ? 'Only the Game Master Can Change This Table' : 'Settings Didn’t Load'}
          </h1>
          <p className="mt-1 text-body text-fg">
            {table.status === 'ready'
              ? 'Ask the game master if something about the table should change.'
              : missing
                ? 'This table was deleted, or you’re not seated at it.'
                : 'The server didn’t answer. Check your connection and try again.'}
          </p>
          <ButtonLink to={table.status === 'ready' ? `/tables/${id}` : '/'} variant="secondary" size="sm" className="mt-2">
            {table.status === 'ready' ? 'Back to the Table' : 'Back to Your Tables'}
          </ButtonLink>
        </Card>
      </AppShell>
    )
  }

  return (
    <AppShell>
      <Link to={`/tables/${id}`} className="mb-2 inline-block rounded-sm text-body-sm text-link underline hover:text-fg-strong">
        ← Back to the table
      </Link>
      <SettingsForms table={table.data} />
    </AppShell>
  )
}

function SettingsForms({ table }) {
  const { authFetch } = useAuth()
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

    const errors = name.trim() ? {} : { 'settings-name': 'Give the table a name.' }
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
        setFormError('The server could not save your changes. Try again in a moment.')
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
      setDeleteError('The server could not delete the table. Try again in a moment.')
    }
  }

  return (
    <Stagger className="grid gap-3">
      <Card glass aria-labelledby="settings-title" className="sm:p-4">
        <Stamp className="rotate-2">GM only</Stamp>
        <h1 id="settings-title" className="text-h1 text-fg-strong">
          Table Settings
        </h1>
        <p className="mt-0.5 max-w-prose text-body-sm text-fg-muted">
          Only you, the game master, see this page. Changes show for everyone at the table.
        </p>

        <hr className="my-2 border-line-soft" />

        <form onSubmit={handleSave} noValidate className="grid max-w-xl gap-2">
          <AnimatePresence>{formError && <Alert key="form-error">{formError}</Alert>}</AnimatePresence>

          <Field id="settings-name" label="Table name" error={fieldErrors['settings-name']}>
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
            label="Description (optional)"
            hint="What players should know: tone, schedule, house rules."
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

          <Field id="settings-system" label="Rule system" hint="The system can’t be changed once the table exists.">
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
              {isSaving ? 'Saving…' : 'Save Changes'}
            </Button>
            <ButtonLink to={`/tables/${table.id}`} variant="secondary">
              Cancel
            </ButtonLink>
          </div>
        </form>
      </Card>

      <Card aria-labelledby="delete-title">
        <h2 id="delete-title" className="text-h2 text-fg-strong">
          Delete the Table
        </h2>
        <p className="mt-0.5 max-w-prose text-body-sm text-fg">
          Removes everyone from the table and cancels its invitation links. This can’t be undone.
        </p>
        <Button variant="danger" onClick={() => setConfirmOpen(true)} className="mt-2">
          Delete Table
        </Button>
      </Card>

      <ConfirmDialog
        open={confirmOpen}
        title={`Delete ${table.name}?`}
        confirmLabel="Delete Table"
        busyLabel="Deleting…"
        busy={isDeleting}
        error={deleteError}
        onConfirm={handleDelete}
        onCancel={() => {
          setConfirmOpen(false)
          setDeleteError('')
        }}
      >
        Everyone loses their seat and the invitation links stop working. This can’t be undone.
      </ConfirmDialog>
    </Stagger>
  )
}
