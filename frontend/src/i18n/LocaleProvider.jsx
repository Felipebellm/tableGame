import { useCallback, useEffect, useMemo, useState } from 'react'
import { LocaleContext, translate } from './LocaleContext'
import { DICTIONARIES, FALLBACK, LOCALES, LOCALE_STORAGE_KEY, isLocale, readInitialLocale } from './locales'

export default function LocaleProvider({ children }) {
  const [locale, setLocaleState] = useState(readInitialLocale)

  // <html lang> drives screen-reader pronunciation, hyphenation, the dates in lib/dates.js and the
  // Accept-Language header in lib/api.js, so the server answers in the same language.
  useEffect(() => {
    document.documentElement.lang = locale
  }, [locale])

  // Another tab changed the language: follow it.
  useEffect(() => {
    function handleStorage(event) {
      if (event.key === LOCALE_STORAGE_KEY && isLocale(event.newValue)) {
        setLocaleState(event.newValue)
      }
    }
    window.addEventListener('storage', handleStorage)
    return () => window.removeEventListener('storage', handleStorage)
  }, [])

  const setLocale = useCallback((next) => {
    if (!isLocale(next)) {
      return
    }
    // Set it now, not after the render, so a request the switch triggers already asks for it.
    document.documentElement.lang = next
    setLocaleState(next)
    try {
      localStorage.setItem(LOCALE_STORAGE_KEY, next)
    } catch {
      // Storage can be blocked; the language still applies for this visit.
    }
  }, [])

  const value = useMemo(() => {
    const dictionary = { messages: DICTIONARIES[locale], fallback: FALLBACK, locale }
    return {
      locale,
      setLocale,
      locales: LOCALES,
      t: (key, vars) => translate(dictionary, key, vars),
    }
  }, [locale, setLocale])

  return <LocaleContext.Provider value={value}>{children}</LocaleContext.Provider>
}
