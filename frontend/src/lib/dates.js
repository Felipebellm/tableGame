// Dates in the interface's language (the page's lang), so a sentence never mixes languages,
// e.g. "Joined 22 de dez." on an English page. When the interface gains languages, this follows.
const locale = () => document.documentElement.lang || undefined

export const formatDate = (value) => new Intl.DateTimeFormat(locale(), { dateStyle: 'medium' }).format(new Date(value))

export const formatDateTime = (value) =>
  new Intl.DateTimeFormat(locale(), { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value))
