import { Fragment, createContext, createElement, isValidElement, useContext } from 'react'

export const LocaleContext = createContext(null)

/** { locale, setLocale, locales, t } for the interface language. */
export function useLocale() {
  const context = useContext(LocaleContext)
  if (!context) {
    throw new Error('useLocale must be used within a LocaleProvider')
  }
  return context
}

const lookup = (messages, key) => key.split('.').reduce((node, part) => node?.[part], messages)

/**
 * The message at `key` ("table.joined"), with {name} placeholders filled from `vars`.
 * - A message that is an object picks its plural form from vars.count: zero (when given), one, other.
 * - A var that is a React element (a <bdi>, a <Link>) makes the result an array of nodes, for JSX.
 *   Plain strings and numbers give back a plain string, safe for aria-label and titles.
 * A key missing from the current language falls back to English, then to the key itself.
 */
export function translate({ messages, fallback, locale }, key, vars) {
  let message = lookup(messages, key) ?? lookup(fallback, key)

  if (message && typeof message === 'object' && vars?.count !== undefined) {
    const form = vars.count === 0 && message.zero ? 'zero' : new Intl.PluralRules(locale).select(vars.count)
    message = message[form] ?? message.other
  }

  if (typeof message !== 'string') {
    if (import.meta.env.DEV) {
      console.warn(`Missing message: ${key}`)
    }
    return key
  }
  if (!vars) {
    return message
  }

  // Split "Welcome, {name}." into ["Welcome, ", "name", "."]: odd indexes are placeholder names.
  const parts = message.split(/\{(\w+)\}/)
  const fill = (name) => vars[name] ?? `{${name}}`
  const rich = parts.some((part, index) => index % 2 === 1 && isValidElement(vars[part]))

  if (!rich) {
    return parts.map((part, index) => (index % 2 === 1 ? String(fill(part)) : part)).join('')
  }
  return parts.map((part, index) => (index % 2 === 1 ? createElement(Fragment, { key: index }, fill(part)) : part))
}
