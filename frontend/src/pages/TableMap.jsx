import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import AppShell from '../components/AppShell'
import { MapSettings, MapsCard } from '../components/MapTools'
import MapViewer from '../components/MapViewer'
import { Button, ButtonLink, Card, Plaque, Stagger } from '../components/ui'
import { useAuth } from '../context/AuthContext'
import { useLocale } from '../i18n/LocaleContext'
import { ApiError } from '../lib/api'
import { isSquareCount } from '../lib/maps'
import { useApi } from '../lib/useApi'
import { useTitle } from '../lib/useTitle'

const VIEWER_HEIGHT = 'h-[60dvh] min-h-40 lg:h-[calc(100dvh-17.5rem)]'

/**
 * The table's map. Players see the one the game master is showing, and it changes by itself when they
 * show another. The game master also prepares maps here, which only they see until they show them.
 */
export default function TableMap() {
  const { id } = useParams()
  const { t } = useLocale()
  const page = useApi(`/tables/${id}/maps`, { live: { table: id, topic: 'map' } })
  useTitle(page.data ? t('map.titleWithName', { name: page.data.table.name }) : t('map.title'))

  if (page.status !== 'ready') {
    return (
      <AppShell busy={page.status === 'loading'}>
        <MapUnavailable page={page} />
      </AppShell>
    )
  }

  return (
    <AppShell wide={page.data.maps.length > 0}>
      <Link to={`/tables/${id}`} className="mb-2 inline-block rounded-sm text-body-sm text-link underline hover:text-fg-strong">
        {t('map.back', { name: page.data.table.name })}
      </Link>
      {page.data.my_role === 'master' ? (
        <Workshop tableId={id} page={page.data} onChanged={page.set} />
      ) : (
        <PlayersMap tableId={id} page={page.data} />
      )}
    </AppShell>
  )
}

function PlayersMap({ tableId, page }) {
  const { t } = useLocale()
  const map = page.maps[0]
  return (
    <Stagger className="grid gap-3">
      <Heading page={page} map={map}>
        {!map && t('map.nothingShown')}
      </Heading>
      {map && <MapViewer key={map.id} tableId={tableId} map={map} className={VIEWER_HEIGHT} />}
    </Stagger>
  )
}

/** The game master's side: the map they are working on, beside its settings and the list of all. */
function Workshop({ tableId, page, onChanged }) {
  const { authFetch } = useAuth()
  const { t } = useLocale()
  const [picked, setPicked] = useState(null)
  const [draft, setDraft] = useState(null) // { map, values }: settings changed but not saved
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const shown = page.maps.find((map) => map.shown)
  const map = page.maps.find((candidate) => candidate.id === picked) ?? shown ?? page.maps[0]
  const unsaved = draft && draft.map === map?.id ? draft.values : null

  function pick(id) {
    setPicked(id)
    setError('')
  }

  async function show(value) {
    setBusy(true)
    pick(map.id) // It stays on screen, even once it is no longer the one being shown.
    try {
      onChanged(await authFetch(`/tables/${tableId}/maps/${map.id}`, { method: 'PATCH', body: JSON.stringify({ shown: value }) }))
    } catch {
      setError(t('common.serverRetry'))
    }
    setBusy(false)
  }

  function status() {
    if (!map) {
      return t('map.noneYet')
    }
    if (map.shown) {
      return t('map.playersSeeThis')
    }
    return shown ? t('map.playersSeeOther', { name: <bdi>{shown.name}</bdi> }) : t('map.onlyYou')
  }

  return (
    <Stagger className={`grid items-start gap-3 ${map ? 'lg:grid-cols-[minmax(0,1fr)_22rem]' : ''}`}>
      <Heading
        page={page}
        map={map}
        error={error}
        action={
          map && (
            <Button variant={map.shown ? 'secondary' : 'primary'} busy={busy} onClick={() => show(!map.shown)}>
              {t(map.shown ? 'map.hide' : 'map.show')}
            </Button>
          )
        }
      >
        {status()}
      </Heading>
      {map && <MapViewer key={map.id} tableId={tableId} map={preview(map, unsaved)} className={VIEWER_HEIGHT} />}
      <div className="grid gap-3">
        {map && (
          <MapSettings
            key={map.id}
            tableId={tableId}
            map={map}
            draft={unsaved}
            onDraft={(values) => setDraft(values && { map: map.id, values })}
            onChanged={onChanged}
          />
        )}
        <MapsCard tableId={tableId} maps={page.maps} current={map} onPick={pick} onChanged={onChanged} />
      </div>
    </Stagger>
  )
}

/** The map as it will look once saved. A number of squares that can't be saved leaves the grid as it is. */
function preview(map, values) {
  if (!values) {
    return map
  }
  return {
    ...map,
    squares_across: isSquareCount(values.squares_across) ? Number(values.squares_across) : map.squares_across,
    offset_x: values.offset_x,
    offset_y: values.offset_y,
    grid_visible: values.grid_visible,
  }
}

/** The screen's hero panel, kept low: the map is what matters here. */
function Heading({ page, map, action, error, children }) {
  const { t } = useLocale()
  return (
    <Card glass aria-labelledby="map-title" className="col-span-full">
      <Plaque>{t(page.my_role === 'master' ? 'roles.master' : 'roles.player')}</Plaque>
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
        <div className="min-w-0">
          <h1 id="map-title" className="text-h2 text-relic wrap-break-word">
            {map?.name ?? t('map.title')}
          </h1>
          <p role="status" className="mt-0.5 text-body-sm text-fg-muted empty:hidden">
            {children}
          </p>
        </div>
        {action}
      </div>
      {error && (
        <p role="alert" className="mt-1 text-body-sm text-danger">
          {error}
        </p>
      )}
    </Card>
  )
}

/** Loading, missing or failed: there is nothing to show yet. */
function MapUnavailable({ page }) {
  const { t } = useLocale()
  if (page.status === 'loading') {
    return (
      <Card glass role="status" className="text-fg-muted">
        <p className="text-body">{t('map.loading')}</p>
      </Card>
    )
  }
  const missing = page.error instanceof ApiError && page.error.status === 404
  return (
    <Card glass aria-labelledby="map-problem">
      <h1 id="map-problem" className="text-h2 text-fg-strong">
        {t(missing ? 'table.missingTitle' : 'map.errorTitle')}
      </h1>
      <p className="mt-1 text-body text-fg">{t(missing ? 'table.missingBody' : 'common.serverDown')}</p>
      <div className="mt-2 flex flex-wrap gap-1">
        {!missing && <Button onClick={page.reload}>{t('common.tryAgain')}</Button>}
        <ButtonLink to="/" variant="secondary">
          {t('common.backToTables')}
        </ButtonLink>
      </div>
    </Card>
  )
}
