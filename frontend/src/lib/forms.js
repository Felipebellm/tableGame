export const EMAIL_PATTERN = /^\S+@\S+\.\S+$/

/** Moves focus to the first field, in visual order, that has an error. */
export function focusFirstError(errors, order) {
  const first = order.find((key) => errors[key])
  if (first) {
    document.getElementById(first)?.focus()
  }
}

/** The aria-describedby value for a field with an optional hint and error. */
export function describedBy(id, { hint = false, error = false } = {}) {
  const ids = [hint && `${id}-hint`, error && `${id}-error`].filter(Boolean)
  return ids.length > 0 ? ids.join(' ') : undefined
}

/** A redirect target from the URL, or null unless it is a path inside this app. */
export function safeNextPath(value) {
  if (!value || !value.startsWith('/') || value.startsWith('//') || value.startsWith('/\\')) {
    return null
  }
  return value
}
