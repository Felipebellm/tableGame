import { useId, useState } from 'react'
import { AnimatePresence } from 'motion/react'
import { useAuth } from '../context/AuthContext'
import { useLocale } from '../i18n/LocaleContext'
import { ApiError } from '../lib/api'
import { describedBy } from '../lib/forms'
import { TOKEN_COLORS, TOKEN_SIZES } from '../lib/maps'
import { Alert, Button, Card, Field, SectionTitle } from './ui'

const NEW_TOKEN = { name: '', color: 'red', size: 'medium', hidden: false }

/**
 * The game master's tokens on one map: put the party there, make creatures, change or remove them.
 * `middle()` gives the square in the middle of what they are looking at, where new ones appear.
 * Mount it with the map's id as `key`.
 */
export function MapTokensCard({ tableId, map, characters, selected, onPick, middle, onChanged }) {
  const { authFetch } = useAuth()
  const { t } = useLocale()
  const [adding, setAdding] = useState(false)
  const [busy, setBusy] = useState(null)
  const [error, setError] = useState('')
  const [said, setSaid] = useState('')
  const missing = characters.filter((character) => !map.tokens.some((token) => token.character_id === character.id))

  /** Do one thing and show the answer. `what` is the button that waits. Returns the page, or null when it failed. */
  async function act(what, method, path, body) {
    setBusy(what)
    setError('')
    setSaid('')
    try {
      const page = await authFetch(`/tables/${tableId}/maps/${map.id}/tokens${path}`, { method, body: body && JSON.stringify(body) })
      onChanged(page)
      return page
    } catch (problem) {
      setError(problem instanceof ApiError && problem.status === 422 ? problem.message : t('common.serverRetry'))
      return null
    } finally {
      setBusy(null)
    }
  }

  const addParty = (what, ids) => act(what, 'POST', '', { characters: ids, ...middle() })

  async function add(values) {
    const page = await act('add', 'POST', '', { ...values, ...middle() })
    const added = page?.maps.find((candidate) => candidate.id === map.id)?.tokens.at(-1)
    if (added) {
      setSaid(t('map.tokens.added', { name: added.name }))
    }
  }

  return (
    <Card aria-labelledby="tokens-title">
      <SectionTitle id="tokens-title">{t('map.tokens.title')}</SectionTitle>
      <p className="mt-0.5 text-body-sm text-fg-muted">{t(map.tokens.length > 0 ? 'map.tokens.howToMaster' : 'map.tokens.none')}</p>
      <div className="mt-1.5 grid gap-1.5">
        <AnimatePresence>{error && <Alert key="error">{error}</Alert>}</AnimatePresence>

        {missing.length > 0 && (
          <div role="group" aria-labelledby="tokens-missing">
            <h3 id="tokens-missing" className="text-label text-fg">
              {t('map.tokens.missing')}
            </h3>
            <div className="mt-0.5 flex flex-wrap gap-1">
              {missing.length > 1 && (
                <Button size="sm" variant="secondary" busy={busy === 'everyone'} disabled={busy !== null} onClick={() => addParty('everyone', missing.map((character) => character.id))}>
                  {t('map.tokens.addEveryone')}
                </Button>
              )}
              {missing.map((character) => (
                <Button
                  key={character.id}
                  size="sm"
                  variant="secondary"
                  className="max-w-full"
                  busy={busy === character.id}
                  disabled={busy !== null}
                  onClick={() => addParty(character.id, [character.id])}
                >
                  <span className="truncate">{t('map.tokens.addCharacter', { name: <bdi>{character.name}</bdi> })}</span>
                </Button>
              ))}
            </div>
          </div>
        )}

        {map.tokens.length > 0 && (
          <ul className="grid max-h-60 gap-0.5 overflow-y-auto">
            {map.tokens.map((token) => (
              <li key={token.id}>
                <button
                  type="button"
                  aria-expanded={token.id === selected}
                  onClick={() => onPick(token.id === selected ? null : token)}
                  className="flex min-h-5.5 w-full items-center gap-1 rounded-md border border-line-soft bg-sunken px-1 text-left transition-colors duration-150 hover:border-fg-muted aria-expanded:border-accent"
                >
                  <span
                    aria-hidden="true"
                    className={`size-2 shrink-0 rounded-full border border-fg-muted ${token.character_id ? 'bg-contrast' : ''}`}
                    style={{ backgroundColor: token.color ? `var(--token-${token.color})` : undefined }}
                  />
                  <span className="min-w-0 flex-1 truncate text-body-sm font-semibold text-fg-strong">
                    <bdi>{token.name}</bdi>
                  </span>
                  {token.hidden && <span className="text-caption text-fg-muted">{t('map.tokens.hidden')}</span>}
                </button>
                {token.id === selected && (
                  <EditToken
                    key={token.id}
                    token={token}
                    busy={busy}
                    onSave={(values) => act('save', 'PATCH', `/${token.id}`, values)}
                    onHide={() => act('hide', 'PATCH', `/${token.id}`, { hidden: !token.hidden })}
                    onRemove={async () => (await act('remove', 'DELETE', `/${token.id}`)) && onPick(null)}
                  />
                )}
              </li>
            ))}
          </ul>
        )}

        {adding ? (
          <NewToken busy={busy} onAdd={add} onClose={() => setAdding(false)} />
        ) : (
          <Button size="sm" variant="secondary" className="justify-self-start" onClick={() => setAdding(true)}>
            {t('map.tokens.add')}
          </Button>
        )}
        <p role="status" className="text-caption text-fg-muted empty:hidden">
          {said}
        </p>
      </div>
    </Card>
  )
}

/** Its values stay after adding, for the next goblin. */
function NewToken({ busy, onAdd, onClose }) {
  const { t } = useLocale()
  const [values, setValues] = useState(NEW_TOKEN)
  const [error, setError] = useState(null)
  const set = (part) => {
    setValues((all) => ({ ...all, ...part }))
    setError(null)
  }

  function submit(event) {
    event.preventDefault()
    if (!values.name.trim()) {
      setError(t('map.tokens.nameRequired'))
      document.getElementById('new-token-name').focus()
      return
    }
    onAdd({ ...values, name: values.name.trim() })
  }

  return (
    <form onSubmit={submit} noValidate className="grid gap-1.5 rounded-md border border-line-soft p-1.5">
      <NameField id="new-token-name" value={values.name} onChange={(name) => set({ name })} hint={t('map.tokens.nameHint')} error={error} autoFocus />
      <ColorField value={values.color} onChange={(color) => set({ color })} />
      <SizeField id="new-token-size" value={values.size} onChange={(size) => set({ size })} />
      <label className="flex cursor-pointer items-center gap-1 py-0.5 text-body-sm text-fg">
        <input type="checkbox" checked={values.hidden} onChange={(event) => set({ hidden: event.target.checked })} className="size-2 shrink-0 accent-(--tg-accent)" />
        {t('map.tokens.startHidden')}
      </label>
      <div className="flex flex-wrap gap-1">
        <Button type="submit" size="sm" variant="secondary" busy={busy === 'add'} disabled={busy !== null}>
          {t('map.tokens.submit')}
        </Button>
        <Button type="button" size="sm" variant="secondary" onClick={onClose}>
          {t('map.tokens.done')}
        </Button>
      </div>
    </form>
  )
}

function EditToken({ token, busy, onSave, onHide, onRemove }) {
  const { t } = useLocale()
  const creature = token.character_id === null
  const saved = creature ? { name: token.name, color: token.color, size: token.size } : { size: token.size }
  const [values, setValues] = useState(saved)
  const [error, setError] = useState(null)
  const changed = Object.keys(saved).some((key) => saved[key] !== values[key])
  const set = (part) => {
    setValues((all) => ({ ...all, ...part }))
    setError(null)
  }

  function submit(event) {
    event.preventDefault()
    if (creature && !values.name.trim()) {
      setError(t('map.tokens.nameRequired'))
      document.getElementById('token-name').focus()
      return
    }
    const ready = creature ? { ...values, name: values.name.trim() } : values
    setValues(ready)
    onSave(ready)
  }

  return (
    <form onSubmit={submit} noValidate aria-label={t('map.tokens.edit', { name: token.name })} className="grid gap-1.5 px-1 pt-1 pb-1.5">
      {creature && (
        <>
          <NameField id="token-name" value={values.name} onChange={(name) => set({ name })} error={error} />
          <ColorField value={values.color} onChange={(color) => set({ color })} />
        </>
      )}
      <SizeField id="token-size" value={values.size} onChange={(size) => set({ size })} />
      <div className="flex flex-wrap gap-1">
        <Button type="submit" size="sm" variant="secondary" busy={busy === 'save'} disabled={!changed || busy !== null}>
          {t('map.tokens.save')}
        </Button>
        {creature && (
          <Button type="button" size="sm" variant="secondary" busy={busy === 'hide'} disabled={busy !== null} onClick={onHide}>
            {t(token.hidden ? 'map.tokens.reveal' : 'map.tokens.hide')}
          </Button>
        )}
        <Button type="button" size="sm" variant="danger" busy={busy === 'remove'} disabled={busy !== null} onClick={onRemove}>
          {t('map.tokens.remove')}
        </Button>
      </div>
    </form>
  )
}

function NameField({ id, value, onChange, hint, error, autoFocus = false }) {
  const { t } = useLocale()
  return (
    <Field id={id} label={t('map.name')} hint={hint} error={error}>
      <input
        id={id}
        type="text"
        autoComplete="off"
        maxLength={40}
        value={value}
        autoFocus={autoFocus}
        onChange={(event) => onChange(event.target.value)}
        className="field"
        aria-invalid={Boolean(error)}
        aria-describedby={describedBy(id, { hint: Boolean(hint), error })}
      />
    </Field>
  )
}

function ColorField({ value, onChange }) {
  const { t } = useLocale()
  const group = useId()
  return (
    <fieldset>
      <legend className="mb-0.5 text-label text-fg">{t('map.tokens.color')}</legend>
      <div className="grid grid-cols-8">
        {TOKEN_COLORS.map((color) => (
          <label key={color} title={t(`map.tokens.colors.${color}`)} className="flex h-4.5 cursor-pointer items-center justify-center">
            <input type="radio" name={group} checked={value === color} onChange={() => onChange(color)} aria-label={t(`map.tokens.colors.${color}`)} className="peer sr-only" />
            <span
              className="flex size-3 items-center justify-center rounded-full border border-fg-muted text-caption leading-none font-bold text-transparent outline-offset-2 peer-checked:text-(--token-ink) peer-checked:outline-2 peer-checked:outline-fg peer-focus-visible:outline-2 peer-focus-visible:outline-focus"
              style={{ backgroundColor: `var(--token-${color})` }}
            >
              ✓
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  )
}

function SizeField({ id, value, onChange }) {
  const { t } = useLocale()
  return (
    <Field id={id} label={t('map.tokens.size')}>
      <select id={id} value={value} onChange={(event) => onChange(event.target.value)} className="field cursor-pointer">
        {TOKEN_SIZES.map((size) => (
          <option key={size} value={size}>
            {t(`map.tokens.sizes.${size}`)}
          </option>
        ))}
      </select>
    </Field>
  )
}
