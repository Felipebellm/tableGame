import { useState } from 'react'
import { AnimatePresence } from 'motion/react'
import { useNavigate } from 'react-router-dom'
import AppShell from '../components/AppShell'
import { Alert, Button, ButtonLink, Card, Field, Stagger, Stamp } from '../components/ui'
import { useAuth } from '../context/AuthContext'
import { ApiError } from '../lib/api'
import { describedBy, focusFirstError } from '../lib/forms'
import { useApi } from '../lib/useApi'
import { useTitle } from '../lib/useTitle'

const FIELD_ORDER = ['table-name', 'table-description', 'table-system']

/** Start a table: name it, describe it, pick its rule system. You become its game master. */
export default function NewTable() {
  useTitle('New Table')
  const { authFetch } = useAuth()
  const navigate = useNavigate()
  const systems = useApi('/systems')

  const [name, setName] = useState('')
  const [description, setDescription] = useState('')
  const [systemId, setSystemId] = useState(null)
  const [fieldErrors, setFieldErrors] = useState({})
  const [formError, setFormError] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)

  // Until someone picks, the first system (the predefined one) is chosen.
  const selectedSystem = systemId ?? systems.data?.[0]?.id ?? null

  function validate() {
    const errors = {}
    if (!name.trim()) {
      errors['table-name'] = 'Give the table a name.'
    }
    if (!selectedSystem) {
      errors['table-system'] = 'Choose a rule system.'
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
      const table = await authFetch('/tables', {
        method: 'POST',
        body: JSON.stringify({ name: name.trim(), description, rule_system_id: selectedSystem }),
      })
      navigate(`/tables/${table.id}`)
    } catch (error) {
      setIsSubmitting(false)
      if (error instanceof ApiError && error.status === 422) {
        const server = error.data?.errors ?? {}
        const next = {
          'table-name': server.name?.[0],
          'table-description': server.description?.[0],
          'table-system': server.rule_system_id?.[0],
        }
        setFieldErrors(next)
        focusFirstError(next, FIELD_ORDER)
      } else {
        setFormError('The server could not create the table. Try again in a moment.')
      }
    }
  }

  return (
    <AppShell busy={systems.status === 'loading' || isSubmitting}>
      <Stagger>
        <Card glass aria-labelledby="new-table-title" className="sm:p-4">
          <Stamp className="-rotate-3">Session zero</Stamp>
          <h1 id="new-table-title" className="text-h1 text-fg-strong">
            New Table
          </h1>
          <p className="mt-0.5 max-w-prose text-body-sm text-fg-muted">
            Session zero starts here. You’ll be the game master; invite your players once the table exists.
          </p>

          <hr className="my-2 border-line-soft" />

          <form onSubmit={handleSubmit} noValidate className="grid max-w-xl gap-2">
            <AnimatePresence>{formError && <Alert key="form-error">{formError}</Alert>}</AnimatePresence>

            <Field id="table-name" label="Table name" error={fieldErrors['table-name']}>
              <input
                id="table-name"
                name="name"
                type="text"
                autoComplete="off"
                maxLength={80}
                placeholder="The Sunken Keep…"
                value={name}
                onChange={(event) => setName(event.target.value)}
                className="field"
                aria-invalid={Boolean(fieldErrors['table-name'])}
                aria-describedby={describedBy('table-name', { error: fieldErrors['table-name'] })}
              />
            </Field>

            <Field
              id="table-description"
              label="Description (optional)"
              hint="What players should know before session zero: tone, schedule, house rules."
              error={fieldErrors['table-description']}
            >
              <textarea
                id="table-description"
                name="description"
                rows={4}
                maxLength={2000}
                value={description}
                onChange={(event) => setDescription(event.target.value)}
                className="field resize-y"
                aria-invalid={Boolean(fieldErrors['table-description'])}
                aria-describedby={describedBy('table-description', {
                  hint: true,
                  error: fieldErrors['table-description'],
                })}
              />
            </Field>

            <SystemPicker
              systems={systems}
              selected={selectedSystem}
              onSelect={setSystemId}
              error={fieldErrors['table-system']}
            />

            <div className="mt-1 flex flex-wrap gap-1">
              <Button type="submit" busy={isSubmitting} disabled={systems.status !== 'ready'}>
                {isSubmitting ? 'Creating Table…' : 'Create Table'}
              </Button>
              <ButtonLink to="/" variant="secondary">
                Cancel
              </ButtonLink>
            </div>
          </form>
        </Card>
      </Stagger>
    </AppShell>
  )
}

/** The rule systems as radio cards. The system can't be changed once the table exists. */
function SystemPicker({ systems, selected, onSelect, error }) {
  return (
    <fieldset aria-describedby={describedBy('table-system', { hint: true, error })}>
      <legend className="mb-0.5 text-label text-fg">Rule system</legend>

      {systems.status === 'loading' && <p className="text-body-sm text-fg-muted">Loading rule systems…</p>}
      {systems.status === 'error' && (
        <p role="alert" className="text-body-sm text-danger">
          The rule systems didn’t load.{' '}
          <button type="button" onClick={systems.reload} className="font-semibold underline">
            Try again
          </button>
        </p>
      )}

      {systems.status === 'ready' && (
        <div className="grid gap-1">
          {systems.data.map((system, index) => (
            <label
              key={system.id}
              className="flex cursor-pointer gap-1.5 rounded-md border border-line bg-sunken p-1.5 transition-colors duration-150 hover:border-fg-muted has-checked:border-accent"
            >
              <input
                type="radio"
                name="rule_system_id"
                id={index === 0 ? 'table-system' : undefined}
                value={system.id}
                checked={selected === system.id}
                onChange={() => onSelect(system.id)}
                className="mt-0.5 size-2 shrink-0 accent-(--tg-accent)"
              />
              <span className="min-w-0">
                <span className="block text-body font-semibold text-fg-strong">{system.name}</span>
                {system.description && <span className="block text-body-sm text-fg">{system.description}</span>}
                {system.attribution && (
                  <span className="mt-0.5 block text-caption text-fg-muted wrap-break-word">{system.attribution}</span>
                )}
              </span>
            </label>
          ))}
        </div>
      )}

      <p id="table-system-hint" className="mt-0.5 text-caption text-fg-muted">
        More systems, and your own, arrive in the next phase. The system can’t be changed once the table exists.
      </p>
      {error && (
        <p id="table-system-error" className="mt-0.5 text-body-sm text-danger">
          {error}
        </p>
      )}
    </fieldset>
  )
}
