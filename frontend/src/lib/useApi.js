import { useCallback, useEffect, useState } from 'react'
import { useAuth } from '../context/AuthContext'
import { useLocale } from '../i18n/LocaleContext'

/**
 * GET `path` with the session token, again when the interface language changes (the server
 * translates some of what it sends, such as a rule system’s description).
 * status: loading → ready | error. `reload()` fetches again and keeps showing the old data
 * until the new data arrives.
 */
export function useApi(path) {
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

  return { ...state, reload }
}
