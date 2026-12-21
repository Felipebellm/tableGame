import { useCallback, useEffect, useMemo, useState } from 'react'
import { ThemeContext } from './ThemeContext'
import { DEFAULT_THEME, THEME_STORAGE_KEY, THEMES, isThemeId } from './themes'

function readStoredTheme() {
  try {
    const stored = localStorage.getItem(THEME_STORAGE_KEY)
    return isThemeId(stored) ? stored : DEFAULT_THEME
  } catch {
    return DEFAULT_THEME
  }
}

function applyTheme(id) {
  const root = document.documentElement
  root.dataset.theme = id
  // The browser chrome (mobile address bar) follows the page base colour.
  const base = getComputedStyle(root).getPropertyValue('--tg-base').trim()
  const meta = document.querySelector('meta[name="theme-color"]')
  if (meta && base) {
    meta.setAttribute('content', base)
  }
}

export default function ThemeProvider({ children }) {
  const [theme, setThemeState] = useState(readStoredTheme)

  useEffect(() => {
    applyTheme(theme)
  }, [theme])

  // Another tab changed the theme: follow it.
  useEffect(() => {
    function handleStorage(event) {
      if (event.key === THEME_STORAGE_KEY && isThemeId(event.newValue)) {
        setThemeState(event.newValue)
      }
    }
    window.addEventListener('storage', handleStorage)
    return () => window.removeEventListener('storage', handleStorage)
  }, [])

  const setTheme = useCallback((id) => {
    if (!isThemeId(id)) {
      return
    }
    setThemeState(id)
    try {
      localStorage.setItem(THEME_STORAGE_KEY, id)
    } catch {
      // Storage can be blocked; the theme still applies for this visit.
    }
  }, [])

  const value = useMemo(() => ({ theme, setTheme, themes: THEMES }), [theme, setTheme])

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>
}
