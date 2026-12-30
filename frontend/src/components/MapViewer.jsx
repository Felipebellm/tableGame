import { memo, useCallback, useEffect, useImperativeHandle, useState } from 'react'
import { useAuth } from '../context/AuthContext'
import { useLocale } from '../i18n/LocaleContext'
import { squareNumber, squares, within } from '../lib/maps'
import { usePanZoom } from '../lib/usePanZoom'
import MapToken from './MapToken'
import { Button, Spinner } from './ui'

/** Names show on every token once a square takes this many pixels of the screen; before, on the one pointed at. */
const ROOM_FOR_NAMES = 28

/**
 * A map with its grid and tokens, to move around in: drag or arrow keys to move; wheel, pinch,
 * buttons or keys to zoom. `onMove(mapId, token, to)` gets where a token was put. `ref`
 * offers `reveal(token)` and `middle()`, the square in the middle of what is in sight. Mount it with the
 * map's id as `key`, so another map starts with the whole of it in view.
 */
export default function MapViewer({ ref, tableId, map, tokens, selected, onSelect, onMove, className = '' }) {
  const { t } = useLocale()
  const image = useMapImage(tableId, map.id)
  const { view, whole, smooth, zoomIn, zoomOut, showAll, reveal, middle, frameProps } = usePanZoom(map)
  const { across, down } = squares(map)
  const [said, setSaid] = useState('')
  const side = map.width / map.squares_across
  const chosen = tokens.find((token) => token.id === selected && token.can_move)

  const show = useCallback(
    (token) => reveal({ x: (token.x + map.offset_x) * side, y: (token.y + map.offset_y) * side, width: token.squares * side, height: token.squares * side }),
    [reveal, side, map.offset_x, map.offset_y],
  )
  useImperativeHandle(ref, () => ({
    reveal: show,
    middle() {
      const spot = middle()
      return within(map, { x: Math.floor(spot.x / side - map.offset_x), y: Math.floor(spot.y / side - map.offset_y) }, 1)
    },
  }))

  // Moved by a key or a button: keep it in sight and say where it is, which a drag shows by itself.
  const moveToken = useCallback(
    (token, to, { tell = false } = {}) => {
      onMove(map.id, token, to)
      if (tell) {
        show({ ...token, ...to })
        setSaid(t('map.tokens.moved', { name: token.name, ...squareNumber(map, to) }))
      }
    },
    [onMove, show, map, t],
  )
  const step = (x, y) => moveToken(chosen, within(map, { x: chosen.x + x, y: chosen.y + y }, chosen.squares), { tell: true })

  return (
    <div className={`card relative overflow-hidden ${className}`}>
      <div
        {...frameProps}
        role="group"
        aria-label={t('map.viewer.label', { name: map.name, across, down })}
        aria-describedby="map-keys"
        aria-busy={image.status === 'loading'}
        className={`absolute inset-0 touch-none overflow-clip rounded-lg bg-sunken -outline-offset-2 select-none ${whole ? '' : 'cursor-grab active:cursor-grabbing'}`}
      >
        {view && image.status === 'ready' && (
          <div
            data-names={side * view.zoom >= ROOM_FOR_NAMES || undefined}
            className={`map-layer absolute top-0 left-0 origin-top-left ${smooth ? 'motion-safe:transition-transform motion-safe:duration-150' : ''}`}
            style={{ width: map.width, height: map.height, transform: `translate(${view.x}px, ${view.y}px) scale(${view.zoom})`, '--map-zoom': view.zoom }}
          >
            <img src={image.url} alt="" draggable={false} className="block size-full max-w-none" />
            {map.grid_visible && <Grid width={map.width} height={map.height} across={map.squares_across} right={map.offset_x} below={map.offset_y} />}
            {tokens.map((token) => (
              <MapToken key={token.id} token={token} map={map} selected={token.id === selected} onSelect={onSelect} onMove={moveToken} />
            ))}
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
      <p role="status" className="sr-only">
        {said}
      </p>

      {/* For whoever can't drag, and for small steps on a phone. */}
      {image.status === 'ready' && chosen && (
        <div role="group" aria-label={t('map.tokens.move', { name: chosen.name })} className="card popover absolute bottom-1 left-1 z-10 flex">
          <ToolButton label={t('map.tokens.left')} onClick={() => step(-1, 0)} path="M16 10 H4 M9 5 L4 10 L9 15" />
          <ToolButton label={t('map.tokens.up')} onClick={() => step(0, -1)} path="M10 16 V4 M5 9 L10 4 L15 9" />
          <ToolButton label={t('map.tokens.down')} onClick={() => step(0, 1)} path="M10 4 V16 M5 11 L10 16 L15 11" />
          <ToolButton label={t('map.tokens.right')} onClick={() => step(1, 0)} path="M4 10 H16 M11 5 L16 10 L11 15" />
        </div>
      )}

      {image.status === 'ready' && (
        <div role="group" aria-label={t('map.viewer.zoom')} className="card popover absolute right-1 bottom-1 z-10 flex">
          <ToolButton label={t('map.viewer.zoomOut')} onClick={zoomOut} unavailable={whole} path="M4 10 H16" />
          <ToolButton label={t('map.viewer.whole')} onClick={showAll} unavailable={whole} path="M3 7 V3 H7 M13 3 H17 V7 M17 13 V17 H13 M7 17 H3 V13" />
          <ToolButton label={t('map.viewer.zoomIn')} onClick={zoomIn} path="M4 10 H16 M10 4 V16" />
        </div>
      )}
    </div>
  )
}

function ToolButton({ label, path, unavailable = false, onClick }) {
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
