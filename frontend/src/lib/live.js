import { API_URL } from './api'

/** Asks this often whether anything changed while the live service isn't there to say so… */
const ASK_ALONE = 10000
/** …and this often while it is, in case it missed something. */
const ASK_WITH_LIVE = 60000
/** The service says something every 20 s. Quiet for longer than this, the connection is dead. */
const LONGEST_SILENCE = 45000
/** Seconds before a ticket ends when it is no longer worth using again. */
const TICKET_MARGIN = 60
const FIRST_RETRY = 2000
const LAST_RETRY = 60000

/**
 * Keeps an open page up to date with what other people do at its table.
 *
 * The live service (the `live` folder) says the moment something changes; the page then asks the API
 * for it with the `revision` it has, and the answer is empty when it is already current. Without the
 * service, or until it is back, the page asks by itself every few seconds. A hidden tab does
 * neither, and catches up when it is shown again.
 *
 * `character` narrows it to one character's changes, and `topic` makes it about something other than
 * characters, such as the map; `onData` gets what changed, `onGone` the error
 * when the page's subject is no longer there for this person. Returns `saw(revision)`, for data that
 * came in another way, and `stop()`.
 */
export function keepCurrent({ path, table, character = null, topic = null, revision, authFetch, onData, onGone }) {
  let current = revision
  let stopped = false
  let asking = false
  let again = false
  let live = false
  let timer = null

  async function ask() {
    clearTimeout(timer)
    if (stopped || document.hidden) {
      return
    }
    if (asking) {
      again = true // The answer on its way may be from before this change.
      return
    }
    asking = true
    again = false
    const had = current
    try {
      const data = await authFetch(`${path}?since=${had}`)
      // Unless something newer came in meanwhile, such as an action's own answer.
      if (!stopped && data && current === had) {
        current = data.revision
        onData(data)
      }
    } catch (error) {
      if (!stopped && (error?.status === 403 || error?.status === 404)) {
        stop()
        onGone(error)
      }
      // Offline or a server hiccup: try again later.
    } finally {
      asking = false
    }
    if (again) {
      ask()
    } else {
      wait()
    }
  }

  function wait() {
    clearTimeout(timer)
    if (!stopped) {
      timer = setTimeout(ask, live ? ASK_WITH_LIVE : ASK_ALONE)
    }
  }

  /** A change names a topic, a character, or neither when it is about the whole table. */
  function concerns(change) {
    if (change.topic !== undefined) {
      return change.topic === topic
    }
    if (change.character === undefined) {
      return true
    }
    return topic === null && (character === null || String(change.character) === String(character))
  }

  const connection = connect({
    table,
    authFetch,
    onReady() {
      live = true
      ask() // Something may have changed before it was listening.
    },
    onLost() {
      if (live) {
        live = false
        if (!asking) {
          wait()
        }
      }
    },
    onChange(change) {
      if (concerns(change) && (change.revision === undefined || change.revision !== current)) {
        ask()
      }
    },
  })

  function onVisibility() {
    if (document.hidden) {
      clearTimeout(timer)
      connection.close()
      live = false
    } else {
      connection.open()
      ask()
    }
  }

  function stop() {
    stopped = true
    clearTimeout(timer)
    connection.close()
    document.removeEventListener('visibilitychange', onVisibility)
  }

  document.addEventListener('visibilitychange', onVisibility)
  if (!document.hidden) {
    connection.open()
  }
  wait()

  return {
    saw(value) {
      current = value
    },
    stop,
  }
}

/**
 * One stream of a table's changes, opened with a ticket from the API and opened again whenever it
 * ends: tickets last some minutes, the service restarts, networks drop.
 */
function connect({ table, authFetch, onReady, onLost, onChange }) {
  let source = null
  let timer = null
  let ticket = null
  let ticketEnds = 0
  let failures = 0
  let greeted = false
  let attempt = 0 // Closing, or opening again, makes whatever an older attempt was waiting for void.

  async function open() {
    close()
    const mine = attempt
    if (!ticket || Date.now() > ticketEnds) {
      try {
        const given = await authFetch(`/tables/${table}/live`)
        ticket = given?.ticket ?? null
        ticketEnds = Date.now() + ((given?.expires_in ?? 0) - TICKET_MARGIN) * 1000
      } catch (error) {
        if (mine === attempt && ![401, 403, 404].includes(error?.status)) {
          retry()
        }
        return
      }
      if (mine !== attempt || !ticket) {
        return // Closed meanwhile, or the live service is turned off.
      }
    }

    source = new EventSource(`${API_URL}/live?ticket=${encodeURIComponent(ticket)}`)
    greeted = false
    listenFor(LONGEST_SILENCE)
    source.addEventListener('ready', () => {
      greeted = true
      failures = 0
      listenFor(LONGEST_SILENCE)
      onReady()
    })
    source.addEventListener('beat', () => listenFor(LONGEST_SILENCE))
    source.addEventListener('changed', (event) => {
      listenFor(LONGEST_SILENCE)
      onChange(JSON.parse(event.data))
    })
    // The browser would try again by itself, but with the same ticket.
    source.onerror = retry
  }

  function listenFor(time) {
    clearTimeout(timer)
    timer = setTimeout(retry, time)
  }

  function retry() {
    close()
    onLost()
    if (!greeted) {
      ticket = null // It may be what was refused.
    }
    // Longer each time, and not all pages at the same moment after a restart.
    const delay = Math.min(FIRST_RETRY * 2 ** failures, LAST_RETRY) * (0.5 + Math.random() / 2)
    failures += 1
    timer = setTimeout(open, delay)
  }

  function close() {
    attempt += 1
    clearTimeout(timer)
    source?.close()
    source = null
  }

  return { open, close }
}
