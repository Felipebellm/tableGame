import en from './messages/en.json'
import ptBR from './messages/pt-BR.json'

// Same approach as the portfolio's useLocale: one dictionary per language, the browser's language
// picks the first one, and a choice made with the toggle is saved and always wins.
// Keep the ids, the storage key and the detection in step with the boot script in index.html.
export const DICTIONARIES = { en, 'pt-BR': ptBR }
export const FALLBACK = en

export const LOCALES = [
  { id: 'en', short: 'EN', name: 'English' },
  { id: 'pt-BR', short: 'PT-BR', name: 'Português (Brasil)' },
]

export const LOCALE_STORAGE_KEY = 'tablegame.locale'

export const isLocale = (value) => Object.hasOwn(DICTIONARIES, value ?? '')

/** Portuguese of any region (pt-BR, pt-PT, pt) gets Brazilian Portuguese; everything else English. */
export function detectLocale() {
  const primary = navigator.languages?.[0] || navigator.language || ''
  return primary.toLowerCase().startsWith('pt') ? 'pt-BR' : 'en'
}

export function readInitialLocale() {
  try {
    const saved = localStorage.getItem(LOCALE_STORAGE_KEY)
    if (isLocale(saved)) {
      return saved
    }
  } catch {
    // Storage can be blocked: fall back to the browser's language.
  }
  return detectLocale()
}
