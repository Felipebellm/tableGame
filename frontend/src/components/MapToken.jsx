import { memo, useRef, useState } from 'react'
import { useLocale } from '../i18n/LocaleContext'
import { squareNumber, tokenMark, within } from '../lib/maps'

/** A finger or mouse that moved less than this many pixels was a press, not a drag. */
const PRESS = 5
const ARROWS = { ArrowLeft: { x: -1, y: 0 }, ArrowRight: { x: 1, y: 0 }, ArrowUp: { x: 0, y: -1 }, ArrowDown: { x: 0, y: 1 } }

/**
 * Something standing on the map. Whoever may move it drags it, or uses the arrow keys while it has
 * the focus; it lands on a square. Pressing it selects it. It is drawn in the picture's own pixels
 * and grows with it, but its ring and name keep their size on the screen (`--map-zoom`).
 */
const MapToken = memo(function MapToken({ token, map, selected, onSelect, onMove }) {
  const { t } = useLocale()
  const [drag, setDrag] = useState(null) // Where it is being held, in squares.
  const held = useRef(null)
  const dragged = useRef(false)

  const side = map.width / map.squares_across
  const size = token.squares * side
  const at = drag ?? token
  const place = (spot) => ({ width: size, height: size, transform: `translate(${(spot.x + map.offset_x) * side}px, ${(spot.y + map.offset_y) * side}px)` })
  const landing = drag && within(map, drag, token.squares)

  function onPointerDown(event) {
    if (held.current || (event.pointerType === 'mouse' && event.button !== 0)) {
      return
    }
    event.stopPropagation() // The map stays where it is.
    const element = event.currentTarget
    element.setPointerCapture(event.pointerId)
    // Screen pixels per square, as it is drawn right now.
    const square = (element.getBoundingClientRect().width / element.offsetWidth) * side
    held.current = { pointer: event.pointerId, left: event.clientX, top: event.clientY, square, from: { x: token.x, y: token.y } }
    dragged.current = false
  }

  function onPointerMove(event) {
    const start = held.current
    if (start?.pointer !== event.pointerId) {
      return
    }
    const by = { x: event.clientX - start.left, y: event.clientY - start.top }
    if (dragged.current || Math.hypot(by.x, by.y) >= PRESS) {
      dragged.current = true
      setDrag({ x: start.from.x + by.x / start.square, y: start.from.y + by.y / start.square })
    }
  }

  function letGo(event, drop) {
    if (held.current?.pointer !== event.pointerId) {
      return
    }
    held.current = null
    if (drag && drop) {
      onMove(token, landing)
    }
    setDrag(null)
  }

  function onKeyDown(event) {
    if (event.ctrlKey || event.metaKey || event.altKey) {
      return
    }
    if (event.key === 'Escape') {
      if (held.current) {
        held.current = null
        setDrag(null)
      } else if (selected) {
        onSelect(null)
      }
    } else if (ARROWS[event.key] && !held.current) {
      event.preventDefault()
      const step = ARROWS[event.key]
      onMove(token, within(map, { x: token.x + step.x, y: token.y + step.y }, token.squares), { tell: true })
    }
  }

  const word = token.state && token.state !== 'up' ? t(`characters.play.states.${token.state}`) : null
  const hitPoints = token.hit_points
  const label = [
    token.name,
    token.mine && t('map.tokens.yours'),
    token.hidden && t('map.tokens.hidden'),
    t('map.tokens.at', squareNumber(map, token)),
    hitPoints && t('map.tokens.hitPoints', hitPoints),
    word,
  ]
    .filter(Boolean)
    .join(', ')

  const Piece = token.can_move ? 'button' : 'div'
  const handlers = token.can_move
    ? {
        type: 'button',
        'aria-pressed': selected,
        onClick: () => !dragged.current && onSelect(selected ? null : token.id),
        onPointerDown,
        onPointerMove,
        onPointerUp: (event) => letGo(event, true),
        onPointerCancel: (event) => letGo(event, false),
        onKeyDown,
      }
    : { role: 'img' }

  return (
    <>
      {landing && <div aria-hidden="true" className="map-landing pointer-events-none absolute top-0 left-0" style={place(landing)} />}
      <Piece
        {...handlers}
        aria-label={label}
        data-token={token.id}
        className={`map-token group/token absolute top-0 left-0 touch-none ${token.can_move ? 'cursor-grab active:cursor-grabbing' : ''} ${
          drag ? '' : 'motion-safe:transition-transform motion-safe:duration-200'
        }`}
        // Small ones over large ones, a player's own over the others, and the one in hand over all.
        style={{ ...place(at), zIndex: drag || selected ? 9 : token.mine ? 6 : 5 - token.squares }}
      >
        <span
          className={`map-token-disc absolute flex items-center justify-center rounded-full font-title leading-none font-bold ${token.size === 'tiny' ? 'inset-[24%]' : 'inset-[7%]'} ${
            token.character_id ? 'bg-contrast text-on-contrast' : 'text-(--token-ink)'
          } ${token.hidden ? 'opacity-60' : ''} ${token.state === 'dead' ? 'grayscale' : ''}`}
          data-ring={selected ? 'selected' : token.mine ? 'mine' : token.character_id ? 'character' : 'creature'}
          style={{ backgroundColor: token.color ? `var(--token-${token.color})` : undefined, fontSize: size * (token.size === 'tiny' ? 0.26 : 0.4) }}
        >
          {tokenMark(token.name)}
        </span>
        {hitPoints && (
          <span className="absolute inset-x-[12%] bottom-0 h-[13%] overflow-hidden rounded-full bg-sunken outline-1 outline-base">
            <span
              className={`block h-full transition-[width] duration-300 motion-reduce:transition-none ${hitPoints.current * 2 <= hitPoints.max ? 'bg-danger' : 'bg-success'}`}
              style={{ width: `${hitPoints.max > 0 ? (hitPoints.current / hitPoints.max) * 100 : 0}%` }}
            />
          </span>
        )}
        <span className="map-token-name" data-open={selected || undefined}>
          <bdi className="truncate">{token.name}</bdi>
          {hitPoints && (
            <span className="shrink-0 font-normal tabular-nums">
              {hitPoints.current}/{hitPoints.max}
            </span>
          )}
          {word && <span className="shrink-0 text-danger">{word}</span>}
          {token.hidden && <span className="shrink-0 font-normal italic">{t('map.tokens.hidden')}</span>}
        </span>
      </Piece>
    </>
  )
})

export default MapToken
