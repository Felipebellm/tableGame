import { useCallback, useEffect, useState } from 'react'
import { useAuth } from '../context/AuthContext'
import { useLocale } from '../i18n/LocaleContext'

/** How often a live page asks whether anything changed. */
const LIVE_INTERVAL = 10000

/**
 * GET `path` with the session token, again when the interface language changes (the server
 * translates some of what it sends, such as a rule system’s description).
 * status: loading → ready | error. `reload()` fetches again and keeps showing the old data
 * until the new data arrives; `set(data)` puts in data that an action's answer already brought.
 *
 * With `live`, an open page keeps up with other people: every few seconds while the tab is
 * visible, and when it comes back, it asks with the `revision` it has whether anything changed.
 * The server answers empty when nothing did.
 */
export function useApi(path, { live = false } = {}) {
  const { authFetch } = useAuth()
  const { locale } = useLocale()
  const [state, setState] = useState({ status: 'loading', data: null, error: null })
  const [version, setVersion] = useState(0)

  useEffect(() => {
    let cancelled = false

    authFetch(path)
      .then((data) => {
        if (!cancelled) {
          setState({ status: 'ready', data, error: null })
        }
      })
      .catch((error) => {
        if (!cancelled) {
          setState((previous) => ({
            status: previous.data ? 'ready' : 'error',
            data: previous.data,
            error,
          }))
        }
      })

    return () => {
      cancelled = true
    }
  }, [authFetch, path, version, locale])

  const reload = useCallback(() => setVersion((value) => value + 1), [])
  const set = useCallback((data) => setState({ status: 'ready', data, error: null }), [])

  const revision = live ? state.data?.revision : undefined
  useEffect(() => {
    if (!revision) {
      return undefined
    }
    let stopped = false
    let timer = null

    async function check() {
      if (stopped || document.hidden) {
        return // Coming back to the tab checks again.
      }
      try {
        const data = await authFetch(`${path}?since=${revision}`)
        if (stopped) {
          return // Something newer came in meanwhile, such as an action's own answer.
        }
        if (data) {
          set(data) // The new revision starts this over.
          return
        }
      } catch (error) {
        if (!stopped && (error?.status === 403 || error?.status === 404)) {
          setState({ status: 'error', data: null, error })
          return
        }
        // Offline or a server hiccup: try again later.
      }
      if (!stopped) {
        wait()
      }
    }
    function wait() {
      clearTimeout(timer)
      timer = setTimeout(check, LIVE_INTERVAL)
    }
    function onVisibility() {
      clearTimeout(timer)
      if (!document.hidden) {
        check()
      }
    }

    wait()
    document.addEventListener('visibilitychange', onVisibility)
    return () => {
      stopped = true
      clearTimeout(timer)
      document.removeEventListener('visibilitychange', onVisibility)
    }
  }, [authFetch, path, revision, locale, set])

  return { ...state, reload, set }
}

// Answers that rarely change during a visit (the rule systems, a system's names), kept per person,
// language and path so moving between compendium pages doesn't fetch them again. A failed request
// is dropped, so the next mount tries again.
const cache = new Map()

/** useApi for data that doesn't change during a visit: fetched once, then shared by every page. */
export function useCachedApi(path) {
  const { authFetch, user } = useAuth()
  const { locale } = useLocale()
  const key = `${user?.id}|${locale}|${path}`
  const [state, setState] = useState(() => ({ key, result: cache.get(key)?.result ?? null }))
  const [version, setVersion] = useState(0)

  useEffect(() => {
    let cancelled = false
    let entry = cache.get(key)
    if (!entry) {
      entry = { result: null, promise: authFetch(path) }
      cache.set(key, entry)
      entry.promise.then(
        (data) => {
          entry.result = { status: 'ready', data, error: null }
        },
        () => cache.delete(key),
      )
    }

    entry.promise.then(
      (data) => !cancelled && setState({ key, result: { status: 'ready', data, error: null } }),
      (error) => !cancelled && setState({ key, result: { status: 'error', data: null, error } }),
    )

    return () => {
      cancelled = true
    }
  }, [authFetch, key, path, version])

  const reload = useCallback(() => setVersion((value) => value + 1), [])
  const result = (state.key === key ? state.result : cache.get(key)?.result) ?? { status: 'loading', data: null, error: null }

  return { ...result, reload }
}
