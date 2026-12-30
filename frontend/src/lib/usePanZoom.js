import { useCallback, useEffect, useEffectEvent, useRef, useState } from 'react'

/** Zooms at least this far in, in screen pixels per image pixel, and four times past the whole picture. */
const CLOSEST = 3
const STEP = 1.4
const NUDGE = 80
/** What is brought into sight stops this many pixels from the edge. */
const EDGE = 24
/** A wheel that zoomed less than this many milliseconds ago isn't asking to scroll the page. */
const WHEEL_REST = 400

/** The whole picture in the middle of the frame. */
function fit(frame, picture) {
  const zoom = Math.min(frame.width / picture.width, frame.height / picture.height)
  return { zoom, x: (frame.width - picture.width * zoom) / 2, y: (frame.height - picture.height * zoom) / 2 }
}

/** Along one side: no gap at the edges, or centred when the picture is shorter than the frame. */
function settle(at, picture, frame) {
  return picture <= frame ? (frame - picture) / 2 : Math.min(0, Math.max(frame - picture, at))
}

/**
 * `view` zoomed `factor` times around `point`, then moved `by`, kept inside the frame. A view is null
 * while it is the whole picture.
 */
function change(view, frame, picture, { factor = 1, point, by = { x: 0, y: 0 } }) {
  const whole = fit(frame, picture)
  const from = view ?? whole
  const zoom = Math.min(Math.max(from.zoom * factor, whole.zoom), Math.max(CLOSEST, whole.zoom * 4))
  if (zoom <= whole.zoom * 1.001) {
    return null
  }
  const { x, y } = point ?? { x: frame.width / 2, y: frame.height / 2 }
  const grown = zoom / from.zoom
  return {
    zoom,
    x: settle(x - (x - from.x) * grown + by.x, picture.width * zoom, frame.width),
    y: settle(y - (y - from.y) * grown + by.y, picture.height * zoom, frame.height),
  }
}

/**
 * Moving and zooming a picture inside a frame, with the mouse, fingers or keys. Spread `frameProps`
 * on the element that frames it. `view` says where the picture's top left corner is and how many
 * screen pixels one of its pixels takes; it is null until the frame has been measured. `smooth` is
 * true after a step (a button or key), false while something is being dragged.
 */
export function usePanZoom({ width, height }) {
  const frameRef = useRef(null)
  const pointers = useRef(new Map())
  const lastWheel = useRef(0)
  // `view` stays null while the whole picture shows, so it still fits when the frame changes size.
  const [{ frame, view, smooth }, setState] = useState({ frame: null, view: null, smooth: false })

  useEffect(() => {
    const observer = new ResizeObserver(([entry]) => {
      const next = { width: entry.contentRect.width, height: entry.contentRect.height }
      if (next.width > 0 && next.height > 0) {
        setState((state) => ({ frame: next, view: state.view && change(state.view, next, { width, height }, {}), smooth: false }))
      }
    })
    observer.observe(frameRef.current)
    return () => observer.disconnect()
  }, [width, height])

  const move = useCallback(
    (step, smoothly = false) =>
      setState((state) => (state.frame ? { ...state, view: change(state.view, state.frame, { width, height }, step), smooth: smoothly } : state)),
    [width, height],
  )

  const zoomIn = () => move({ factor: STEP }, true)
  const zoomOut = () => move({ factor: 1 / STEP }, true)
  const showAll = () => setState((state) => ({ ...state, view: null, smooth: true }))

  /** Move just enough to see this part of the picture, given in its own pixels. */
  const reveal = useCallback(
    (part) =>
      setState((state) => {
        if (!state.view) {
          return state // All of it is in sight.
        }
        const { zoom, x, y } = state.view
        const into = (at, size, room) => Math.max(0, EDGE - at) || Math.min(0, room - EDGE - at - size)
        const by = { x: into(x + part.x * zoom, part.width * zoom, state.frame.width), y: into(y + part.y * zoom, part.height * zoom, state.frame.height) }
        return by.x === 0 && by.y === 0 ? state : { ...state, view: change(state.view, state.frame, { width, height }, { by }), smooth: true }
      }),
    [width, height],
  )

  /** The spot of the picture in the middle of the frame, in its own pixels. */
  function middle() {
    if (!frame || !view) {
      return { x: width / 2, y: height / 2 }
    }
    return { x: (frame.width / 2 - view.x) / view.zoom, y: (frame.height / 2 - view.y) / view.zoom }
  }

  function place(event) {
    const box = frameRef.current.getBoundingClientRect()
    return { x: event.clientX - box.left, y: event.clientY - box.top }
  }

  // Added by hand below: React's own wheel listener can't keep the page from scrolling.
  const onWheel = useEffectEvent((event) => {
    const now = performance.now()
    // On the whole picture there is nothing left to zoom out of, so the wheel scrolls the page, unless
    // it is still the turn that zoomed out. A trackpad pinch arrives with Ctrl and never means scrolling.
    if (!event.ctrlKey && view === null && event.deltaY > 0 && now - lastWheel.current > WHEEL_REST) {
      return
    }
    event.preventDefault()
    lastWheel.current = now
    const pixels = event.deltaY * (event.deltaMode === WheelEvent.DOM_DELTA_LINE ? 33 : 1)
    move({ factor: Math.exp(-pixels * (event.ctrlKey ? 0.01 : 0.002)), point: place(event) })
  })
  useEffect(() => {
    const element = frameRef.current
    const listen = (event) => onWheel(event)
    element.addEventListener('wheel', listen, { passive: false })
    return () => element.removeEventListener('wheel', listen)
  }, [])

  function onPointerDown(event) {
    if (event.pointerType === 'mouse' && event.button !== 0) {
      return
    }
    event.currentTarget.setPointerCapture(event.pointerId)
    pointers.current.set(event.pointerId, place(event))
  }

  function onPointerMove(event) {
    const before = pointers.current.get(event.pointerId)
    if (!before) {
      return
    }
    const now = place(event)
    const other = [...pointers.current].find(([id]) => id !== event.pointerId)?.[1]
    pointers.current.set(event.pointerId, now)
    if (!other) {
      move({ by: { x: now.x - before.x, y: now.y - before.y } })
      return
    }
    // Two fingers: the spot between them stays between them.
    const spread = (finger) => Math.max(1, Math.hypot(finger.x - other.x, finger.y - other.y))
    move({
      factor: spread(now) / spread(before),
      point: { x: (before.x + other.x) / 2, y: (before.y + other.y) / 2 },
      by: { x: (now.x - before.x) / 2, y: (now.y - before.y) / 2 },
    })
  }

  const onPointerEnd = (event) => pointers.current.delete(event.pointerId)

  function onKeyDown(event) {
    if (event.target !== event.currentTarget || event.ctrlKey || event.metaKey || event.altKey) {
      return
    }
    const arrows = {
      ArrowLeft: { x: NUDGE, y: 0 },
      ArrowRight: { x: -NUDGE, y: 0 },
      ArrowUp: { x: 0, y: NUDGE },
      ArrowDown: { x: 0, y: -NUDGE },
    }
    if (event.key === '+' || event.key === '=') {
      zoomIn()
    } else if (event.key === '-') {
      zoomOut()
    } else if (event.key === '0') {
      showAll()
    } else if (arrows[event.key] && view) {
      move({ by: arrows[event.key] }, true)
    } else {
      return // On the whole picture the arrows scroll the page, as anywhere else.
    }
    event.preventDefault()
  }

  return {
    view: frame && (view ?? fit(frame, { width, height })),
    whole: view === null,
    smooth,
    zoomIn,
    zoomOut,
    showAll,
    reveal,
    middle,
    frameProps: {
      ref: frameRef,
      tabIndex: 0,
      onPointerDown,
      onPointerMove,
      onPointerUp: onPointerEnd,
      onPointerCancel: onPointerEnd,
      onKeyDown,
    },
  }
}
