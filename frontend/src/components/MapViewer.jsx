import { memo, useEffect, useState } from 'react'
import { useAuth } from '../context/AuthContext'
import { useLocale } from '../i18n/LocaleContext'
import { squares } from '../lib/maps'
import { usePanZoom } from '../lib/usePanZoom'
import { Button, Spinner } from './ui'

/**
 * A map with its grid, to move around in: drag or arrow keys to move; wheel, pinch, buttons or keys
 * to zoom. Mount it with the map's id as `key`, so another map starts with the whole of it in view.
 */
export default function MapViewer({ tableId, map, className = '' }) {
  const { t } = useLocale()
  const image = useMapImage(tableId, map.id)
  const { view, whole, smooth, zoomIn, zoomOut, showAll, frameProps } = usePanZoom(map)
  const { across, down } = squares(map)

  return (
    <div className={`card relative overflow-hidden ${className}`}>
      <div
        {...frameProps}
        role="group"
        aria-label={t('map.viewer.label', { name: map.name, across, down })}
        aria-describedby="map-keys"
        aria-busy={image.status === 'loading'}
        className={`absolute inset-0 touch-none overflow-hidden rounded-lg bg-sunken -outline-offset-2 select-none ${whole ? '' : 'cursor-grab active:cursor-grabbing'}`}
      >
        {view && image.status === 'ready' && (
          <div
            className={`absolute top-0 left-0 origin-top-left ${smooth ? 'motion-safe:transition-transform motion-safe:duration-150' : ''}`}
            style={{ width: map.width, height: map.height, transform: `translate(${view.x}px, ${view.y}px) scale(${view.zoom})`, '--map-zoom': view.zoom }}
          >
            <img src={image.url} alt="" draggable={false} className="block size-full max-w-none" />
            {map.grid_visible && <Grid width={map.width} height={map.height} across={map.squares_across} right={map.offset_x} below={map.offset_y} />}
          </div>
        )}
      </div>

      {image.status === 'loading' && (
        <p role="status" className="pointer-events-none absolute inset-0 flex items-center justify-center gap-1 text-body text-fg-muted">
          <Spinner />
          {t('map.viewer.loading')}
        </p>
      )}
      {image.status === 'error' && (
        <div role="alert" className="absolute inset-0 flex flex-col items-center justify-center gap-1 p-2 text-center text-body text-fg">
          <p>{t('map.viewer.error')}</p>
          <Button variant="secondary" size="sm" onClick={image.retry}>
            {t('common.tryAgain')}
          </Button>
        </div>
      )}
      <p id="map-keys" className="sr-only">
        {t('map.viewer.keys')}
      </p>

      {image.status === 'ready' && (
        <div role="group" aria-label={t('map.viewer.zoom')} className="card popover absolute right-1 bottom-1 flex">
          <ZoomButton label={t('map.viewer.zoomOut')} onClick={zoomOut} unavailable={whole} path="M4 10 H16" />
          <ZoomButton label={t('map.viewer.whole')} onClick={showAll} unavailable={whole} path="M3 7 V3 H7 M13 3 H17 V7 M17 13 V17 H13 M7 17 H3 V13" />
          <ZoomButton label={t('map.viewer.zoomIn')} onClick={zoomIn} path="M4 10 H16 M10 4 V16" />
        </div>
      )}
    </div>
  )
}

function ZoomButton({ label, path, unavailable = false, onClick }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      // Not `disabled`: the button would drop the focus the moment a press reaches the whole map.
      aria-disabled={unavailable}
      onClick={onClick}
      className="flex size-5.5 items-center justify-center rounded-md text-fg transition-colors duration-150 hover:bg-sunken hover:text-fg-strong aria-disabled:cursor-default aria-disabled:text-fg-muted aria-disabled:opacity-60"
    >
      <svg
        aria-hidden="true"
        focusable="false"
        viewBox="0 0 20 20"
        width="20"
        height="20"
        className="fill-none stroke-current"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d={path} />
      </svg>
    </button>
  )
}

/**
 * The squares. Every line is drawn twice, a wider one in the theme's ground colour under a thin one
 * in its text colour, so it shows on dark and on light pictures. Lines keep their width at any zoom.
 */
const Grid = memo(function Grid({ width, height, across, right, below }) {
  const side = width / across
  let lines = ''
  for (let n = 0; (n + right) * side <= width; n += 1) {
    lines += `M${((n + right) * side).toFixed(2)} 0V${height}`
  }
  for (let n = 0; (n + below) * side <= height; n += 1) {
    lines += `M0 ${((n + below) * side).toFixed(2)}H${width}`
  }
  return (
    <svg aria-hidden="true" focusable="false" viewBox={`0 0 ${width} ${height}`} className="pointer-events-none absolute inset-0 size-full fill-none">
      <path d={lines} className="stroke-base/45" style={{ strokeWidth: 'calc(2.5px / var(--map-zoom))' }} />
      <path d={lines} className="stroke-fg/60" style={{ strokeWidth: 'calc(1px / var(--map-zoom))' }} />
    </svg>
  )
})

/** The picture, fetched with the session's token, which an <img> can't send. status: loading → ready | error. */
function useMapImage(tableId, mapId) {
  const { authFetch } = useAuth()
  const [state, setState] = useState({ status: 'loading', url: null })
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    const leaving = new AbortController()
    let url = null
    authFetch(`/tables/${tableId}/maps/${mapId}/image`, { as: 'blob', signal: leaving.signal })
      .then((image) => {
        if (!leaving.signal.aborted) {
          url = URL.createObjectURL(image)
          setState({ status: 'ready', url })
        }
      })
      .catch(() => {
        if (!leaving.signal.aborted) {
          setState({ status: 'error', url: null })
        }
      })
    return () => {
      leaving.abort()
      if (url) {
        URL.revokeObjectURL(url)
      }
    }
  }, [authFetch, tableId, mapId, attempt])

  function retry() {
    setState({ status: 'loading', url: null })
    setAttempt((value) => value + 1)
  }

  return { ...state, retry }
}
