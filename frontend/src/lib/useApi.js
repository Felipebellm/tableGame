import { useCallback, useEffect, useRef, useState } from 'react'
import { useAuth } from '../context/AuthContext'
import { useLocale } from '../i18n/LocaleContext'
import { keepCurrent } from './live'

/**
 * GET `path` with the session token, again when the interface language changes (the server
 * translates some of what it sends, such as a rule system’s description).
 * status: loading → ready | error. `reload()` fetches again and keeps showing the old data
 * until the new data arrives; `set(data)` puts in data that an action's answer already brought.
 *
 * With `live` (`{ table, character, topic }`, the character only for a page about one, the topic only
 * for a page that also shows something else), an open page keeps up with other people: see keepCurrent.
 * `path`'s answer needs a `revision` for it.
 */
export function useApi(path, { live = null } = {}) {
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
  const loaded = revision !== undefined
  const { table, character, topic } = live ?? {}
  const latest = useRef(revision)
  const keeper = useRef(null)
  useEffect(() => {
    latest.current = revision
    keeper.current?.saw(revision)
  }, [revision])
  useEffect(() => {
    if (!loaded) {
      return undefined
    }
    keeper.current = keepCurrent({
      path,
      table,
      character,
      topic,
      revision: latest.current,
      authFetch,
      onData: set,
      onGone: (error) => setState({ status: 'error', data: null, error }),
    })
    return () => {
      keeper.current.stop()
      keeper.current = null
    }
  }, [authFetch, path, table, character, topic, loaded, locale, set])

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
