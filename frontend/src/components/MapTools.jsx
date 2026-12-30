import { useId, useState } from 'react'
import { AnimatePresence } from 'motion/react'
import { useAuth } from '../context/AuthContext'
import { useLocale } from '../i18n/LocaleContext'
import { ApiError } from '../lib/api'
import { describedBy, focusFirstError } from '../lib/forms'
import { FEWEST_SQUARES, ImageProblem, MOST_SQUARES, READY_MADE, USUAL_SQUARES, isSquareCount, prepareImage, readFileName, squares } from '../lib/maps'
import ConfirmDialog from './ConfirmDialog'
import { Alert, Button, Card, Field, SectionTitle } from './ui'

/** The game master's maps: pick one to work on, or add one. */
export function MapsCard({ tableId, maps, current, onPick, onChanged }) {
  const { t } = useLocale()
  const [adding, setAdding] = useState(false)
  const first = maps.length === 0

  function added(page) {
    setAdding(false)
    onChanged(page)
    onPick(page.maps.at(-1).id)
  }

  return (
    <Card aria-labelledby="maps-title">
      <SectionTitle id="maps-title">{t('map.list.title')}</SectionTitle>
      {!first && (
        <ul className="mt-1.5 grid gap-1">
          {maps.map((map) => (
            <li key={map.id}>
              <button
                type="button"
                aria-pressed={map.id === current?.id}
                onClick={() => onPick(map.id)}
                className="w-full rounded-md border border-line-soft bg-sunken px-1.5 py-1 text-left transition-colors duration-150 hover:border-fg-muted aria-pressed:border-accent"
              >
                <span className="block truncate text-body font-semibold text-fg-strong">
                  <bdi>{map.name}</bdi>
                </span>
                <span className="block text-caption text-fg-muted">{t('map.list.squares', squares(map))}</span>
                {map.shown && <span className="block text-caption font-semibold text-success">{t('map.list.shown')}</span>}
              </button>
            </li>
          ))}
        </ul>
      )}
      {first || adding ? (
        <>
          <ReadyMadeMaps tableId={tableId} onAdded={added} />
          <h3 className="mt-2 border-t border-line-soft pt-1.5 text-body font-semibold text-fg-strong">{t('map.ready.own')}</h3>
          <AddMap tableId={tableId} first={first} onAdded={added} onCancel={() => setAdding(false)} />
        </>
      ) : (
        <Button variant="secondary" size="sm" className="mt-1.5" onClick={() => setAdding(true)}>
          {t('map.list.add')}
        </Button>
      )}
    </Card>
  )
}

/** The maps that come with the app: one press adds a copy to the table. */
function ReadyMadeMaps({ tableId, onAdded }) {
  const { authFetch } = useAuth()
  const { t } = useLocale()
  const [adding, setAdding] = useState(null)
  const [error, setError] = useState('')

  async function add(key) {
    setAdding(key)
    setError('')
    try {
      onAdded(await authFetch(`/tables/${tableId}/maps/ready-made`, { method: 'POST', body: JSON.stringify({ ready_made: key, name: t(`map.ready.names.${key}`) }) }))
    } catch (problem) {
      setError(problem instanceof ApiError && problem.status === 422 ? problem.message : t('common.serverRetry'))
    }
    setAdding(null)
  }

  return (
    <section aria-labelledby="ready-maps" className="mt-1.5">
      <h3 id="ready-maps" className="text-body font-semibold text-fg-strong">
        {t('map.ready.title')}
      </h3>
      <p className="mt-0.5 text-caption text-fg-muted">{t('map.ready.hint')}</p>
      <div className="mt-1 empty:hidden">
        <AnimatePresence>{error && <Alert key="ready-error">{error}</Alert>}</AnimatePresence>
      </div>
      <ul className="mt-1 grid grid-cols-2 gap-1 sm:grid-cols-[repeat(auto-fit,minmax(16ch,1fr))]">
        {READY_MADE.map(({ key, preview, across, down }) => (
          <li key={key}>
            <button
              type="button"
              disabled={adding !== null}
              aria-busy={adding === key}
              onClick={() => add(key)}
              className="flex h-full w-full flex-col overflow-hidden rounded-md border border-line-soft bg-sunken text-left transition-colors duration-150 hover:border-accent disabled:cursor-default disabled:opacity-60 aria-busy:border-accent aria-busy:opacity-100"
            >
              <img src={preview} alt="" width="480" height={Math.round((480 * down) / across)} className="aspect-3/2 w-full object-cover" />
              <span className="block px-1 py-0.5">
                <span className="block text-body-sm font-semibold text-fg-strong">{t(`map.ready.names.${key}`)}</span>
                <span className="block text-caption text-fg-muted">{adding === key ? t('map.add.adding') : t('map.list.squares', { across, down })}</span>
              </span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  )
}

const ADD_ORDER = ['map-image', 'map-name', 'map-squares']

function AddMap({ tableId, first, onAdded, onCancel }) {
  const { authFetch } = useAuth()
  const { t } = useLocale()
  const [file, setFile] = useState(null)
  const [name, setName] = useState('')
  const [across, setAcross] = useState(String(USUAL_SQUARES))
  const [errors, setErrors] = useState({})
  const [formError, setFormError] = useState('')
  const [busy, setBusy] = useState(false)

  function choose(chosen) {
    setFile(chosen)
    setErrors({})
    if (chosen) {
      const said = readFileName(chosen.name)
      setName((value) => (value.trim() ? value : said.name))
      if (said.squares) {
        setAcross(String(said.squares))
      }
    }
  }

  function refuse(next) {
    setErrors(next)
    focusFirstError(next, ADD_ORDER)
  }

  async function add(event) {
    event.preventDefault()
    setFormError('')
    const missing = {
      ...(!file && { 'map-image': t('map.add.imageRequired') }),
      ...(!name.trim() && { 'map-name': t('map.nameRequired') }),
      ...(!isSquareCount(across) && { 'map-squares': t('map.squaresRequired') }),
    }
    refuse(missing)
    if (Object.keys(missing).length > 0) {
      return
    }

    setBusy(true)
    try {
      const image = await prepareImage(file)
      const body = new FormData()
      body.append('image', image, image.type === 'image/webp' ? 'map.webp' : 'map.jpg')
      body.append('name', name.trim())
      body.append('squares_across', across)
      onAdded(await authFetch(`/tables/${tableId}/maps`, { method: 'POST', body }))
    } catch (error) {
      setBusy(false)
      const status = error instanceof ApiError ? error.status : null
      if (error instanceof ImageProblem && error.reason === 'unreadable') {
        refuse({ 'map-image': t('map.add.unreadable') })
      } else if (error instanceof ImageProblem || status === 413) {
        refuse({ 'map-image': t('map.add.tooBig') })
      } else if (status === 422) {
        const said = error.data?.errors ?? {}
        refuse({ 'map-image': said.image?.[0], 'map-name': said.name?.[0], 'map-squares': said.squares_across?.[0] })
      } else {
        setFormError(t('common.serverRetry'))
      }
    }
  }

  return (
    <form onSubmit={add} noValidate className="mt-1.5 grid gap-1.5">
      <AnimatePresence>{formError && <Alert key="form-error">{formError}</Alert>}</AnimatePresence>
      <Field id="map-image" label={t('map.add.image')} hint={t('map.add.imageHint')} error={errors['map-image']}>
        <input
          id="map-image"
          type="file"
          accept="image/*"
          onChange={(event) => choose(event.target.files[0] ?? null)}
          className="field cursor-pointer file:mr-1 file:cursor-pointer file:border-0 file:bg-transparent file:font-semibold file:text-link"
          aria-invalid={Boolean(errors['map-image'])}
          aria-describedby={describedBy('map-image', { hint: true, error: errors['map-image'] })}
        />
      </Field>
      <NameField id="map-name" value={name} onChange={setName} error={errors['map-name']} />
      <SquaresField id="map-squares" value={across} onChange={setAcross} hint={t('map.add.squaresHint')} error={errors['map-squares']} />
      <div className="flex flex-wrap gap-1">
        <Button type="submit" size="sm" variant={first ? 'primary' : 'secondary'} busy={busy}>
          {t(busy ? 'map.add.adding' : 'map.add.submit')}
        </Button>
        {!first && (
          <Button type="button" variant="secondary" size="sm" onClick={onCancel} disabled={busy}>
            {t('common.cancel')}
          </Button>
        )}
      </div>
    </form>
  )
}

function NameField({ id, value, onChange, error }) {
  const { t } = useLocale()
  return (
    <Field id={id} label={t('map.name')} hint={t('map.nameHint')} error={error}>
      <input
        id={id}
        type="text"
        autoComplete="off"
        maxLength={80}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className="field"
        aria-invalid={Boolean(error)}
        aria-describedby={describedBy(id, { hint: true, error })}
      />
    </Field>
  )
}

function SquaresField({ id, value, onChange, hint, error }) {
  const { t } = useLocale()
  return (
    <Field id={id} label={t('map.squares')} hint={hint} error={error}>
      <input
        id={id}
        type="number"
        inputMode="decimal"
        min={FEWEST_SQUARES}
        max={MOST_SQUARES}
        step="any"
        autoComplete="off"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className="field tabular-nums"
        aria-invalid={Boolean(error)}
        aria-describedby={describedBy(id, { hint: Boolean(hint), error })}
      />
    </Field>
  )
}

const EDIT_ORDER = ['edit-name', 'edit-squares']

/** What the settings card can change, as its inputs hold it. */
const settingsOf = (map) => ({
  name: map.name,
  squares_across: String(map.squares_across),
  offset_x: map.offset_x,
  offset_y: map.offset_y,
  grid_visible: map.grid_visible,
})

/**
 * One map's name and grid. What is changed here shows on the map at once, for the game master only,
 * and is saved with the button: `draft` is the unsaved part, held by the page. Mount it with the
 * map's id as `key`.
 */
export function MapSettings({ tableId, map, draft, onDraft, onChanged }) {
  const { authFetch } = useAuth()
  const { t } = useLocale()
  const [errors, setErrors] = useState({})
  const [formError, setFormError] = useState('')
  const [busy, setBusy] = useState(false)
  const [asking, setAsking] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [deleteError, setDeleteError] = useState('')
  const values = draft ?? settingsOf(map)

  function set(part) {
    onDraft({ ...values, ...part })
    setErrors({})
  }

  async function save(event) {
    event.preventDefault()
    setFormError('')
    const wrong = {
      ...(!values.name.trim() && { 'edit-name': t('map.nameRequired') }),
      ...(!isSquareCount(values.squares_across) && { 'edit-squares': t('map.squaresRequired') }),
    }
    setErrors(wrong)
    if (Object.keys(wrong).length > 0) {
      focusFirstError(wrong, EDIT_ORDER)
      return
    }
    setBusy(true)
    try {
      const page = await authFetch(`/tables/${tableId}/maps/${map.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ ...values, name: values.name.trim(), squares_across: Number(values.squares_across) }),
      })
      onChanged(page)
      onDraft(null)
    } catch (error) {
      setFormError(error instanceof ApiError && error.status < 500 ? error.message : t('common.serverRetry'))
    }
    setBusy(false)
  }

  function undo() {
    onDraft(null)
    setErrors({})
    setFormError('')
  }

  async function remove() {
    setDeleting(true)
    setDeleteError('')
    try {
      onChanged(await authFetch(`/tables/${tableId}/maps/${map.id}`, { method: 'DELETE' }))
    } catch {
      setDeleting(false)
      setDeleteError(t('common.serverRetry'))
    }
  }

  return (
    <Card aria-labelledby="map-settings-title">
      <SectionTitle id="map-settings-title">{t('map.edit.title')}</SectionTitle>
      <form onSubmit={save} noValidate className="mt-1.5 grid gap-1.5">
        <AnimatePresence>{formError && <Alert key="form-error">{formError}</Alert>}</AnimatePresence>
        <NameField id="edit-name" value={values.name} onChange={(name) => set({ name })} error={errors['edit-name']} />
        <SquaresField id="edit-squares" value={values.squares_across} onChange={(across) => set({ squares_across: across })} error={errors['edit-squares']} />
        <Shift label={t('map.edit.right')} value={values.offset_x} onChange={(part) => set({ offset_x: part })} />
        <Shift label={t('map.edit.down')} value={values.offset_y} onChange={(part) => set({ offset_y: part })} />
        <label className="flex cursor-pointer items-center gap-1 py-0.5 text-body-sm text-fg">
          <input
            type="checkbox"
            checked={values.grid_visible}
            onChange={(event) => set({ grid_visible: event.target.checked })}
            className="size-2 shrink-0 accent-(--tg-accent)"
          />
          {t('map.edit.showGrid')}
        </label>
        <div className="flex flex-wrap gap-1">
          <Button type="submit" size="sm" variant="secondary" busy={busy} disabled={!draft}>
            {t(busy ? 'map.edit.saving' : 'map.edit.save')}
          </Button>
          {draft && (
            <Button type="button" size="sm" variant="secondary" disabled={busy} onClick={undo}>
              {t('map.edit.undo')}
            </Button>
          )}
        </div>
        <p role="status" className="text-caption text-fg-muted empty:hidden">
          {draft && t(map.shown ? 'map.edit.unsavedShown' : 'map.edit.unsaved')}
        </p>
      </form>

      <Button variant="danger" size="sm" className="mt-2" onClick={() => setAsking(true)}>
        {t('map.edit.delete')}
      </Button>
      <ConfirmDialog
        open={asking}
        title={t('map.edit.deleteTitle', { name: map.name })}
        confirmLabel={t('map.edit.delete')}
        busyLabel={t('map.edit.deleting')}
        busy={deleting}
        error={deleteError}
        onConfirm={remove}
        onCancel={() => {
          setAsking(false)
          setDeleteError('')
        }}
      >
        {t(map.shown ? 'map.edit.deleteShown' : 'map.edit.deleteBody')}
      </ConfirmDialog>
    </Card>
  )
}

/** Where the first full square starts, from 0 to 99% of a square. */
function Shift({ label, value, onChange }) {
  const id = useId()
  const percent = Math.round(value * 100)
  return (
    <div>
      <div className="flex items-baseline justify-between gap-1">
        <label htmlFor={id} className="text-label text-fg">
          {label}
        </label>
        <output htmlFor={id} className="text-caption text-fg-muted tabular-nums">
          {percent}%
        </output>
      </div>
      <input
        id={id}
        type="range"
        min="0"
        max="99"
        value={percent}
        aria-valuetext={`${percent}%`}
        onChange={(event) => onChange(Number(event.target.value) / 100)}
        className="mt-0.5 h-3 w-full cursor-pointer accent-(--tg-accent)"
      />
    </div>
  )
}
