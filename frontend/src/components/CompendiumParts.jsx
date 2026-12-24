import { Fragment } from 'react'
import { Link } from 'react-router-dom'
import { useLocale } from '../i18n/LocaleContext'
import { entryPath, inOtherLanguage, langTag } from '../lib/compendium'

// Small pieces the compendium pages share.

/**
 * A short language code ("EN") on an entry whose text isn't in the interface language yet.
 * Nothing when it is.
 */
export function LanguageBadge({ entryLocale }) {
  const { locale, locales, t } = useLocale()
  if (!inOtherLanguage(entryLocale, locale)) {
    return null
  }
  const language = locales.find((item) => item.id === langTag(entryLocale))
  return (
    <span
      title={t('compendium.notTranslated')}
      className="shrink-0 rounded-sm border border-line px-0.5 text-caption font-semibold whitespace-nowrap text-fg-muted"
    >
      <span aria-hidden="true">{language?.short ?? entryLocale}</span>
      <span className="sr-only">{t('compendium.notTranslated')}</span>
    </span>
  )
}

/**
 * Says when the text isn't in the reader's language yet, or is a machine translation nobody has
 * reviewed. Nothing for reviewed and original text.
 */
export function TranslationNotice({ entry }) {
  const { locale, t } = useLocale()
  let message = null
  if (inOtherLanguage(entry.locale, locale)) {
    message = t('compendium.notTranslatedNotice', {
      language: t(`compendium.languageNames.${langTag(entry.locale)}`),
    })
  } else if (entry.status === 'draft') {
    message = t('compendium.draftNotice')
  }
  if (!message) {
    return null
  }
  return (
    <p className="mt-1.5 flex max-w-prose items-start gap-1 rounded-md border border-line-soft bg-sunken px-1 py-0.5 text-body-sm text-fg-muted">
      <span aria-hidden="true" className="mt-[0.45em] size-0.5 shrink-0 rotate-45 bg-ornament" />
      <span>{message}</span>
    </p>
  )
}

/**
 * Label and value pairs, such as a spell's casting time and range. Rows without a value are
 * left out, so callers can list every stat a kind may have.
 */
export function StatList({ items, className = '' }) {
  const rows = items.filter(
    (item) => item && item.value !== null && item.value !== undefined && item.value !== '' && item.value !== false,
  )
  if (rows.length === 0) {
    return null
  }
  return (
    <dl className={`grid gap-x-2 gap-y-1 grid-cols-1 sm:grid-cols-[minmax(0,14rem)_minmax(0,1fr)] ${className}`}>
      {rows.map((row) => (
        <div key={row.label} className="contents">
          <dt className="text-label text-fg-muted sm:pt-px">{row.label}</dt>
          <dd className="min-w-0 text-body text-fg wrap-break-word">{row.value}</dd>
        </div>
      ))}
    </dl>
  )
}

/** A link to another entry, by name. */
export function EntryLink({ systemId, entry }) {
  if (entry.missing) {
    return <span>{entry.name}</span>
  }
  return (
    <Link to={entryPath(systemId, entry.key)} className="rounded-sm text-link underline hover:text-fg-strong">
      {entry.name}
    </Link>
  )
}

/** Links to several entries, separated by commas; null when there are none. */
export function EntryLinks({ systemId, entries }) {
  if (!entries || entries.length === 0) {
    return null
  }
  return entries.map((entry, index) => (
    <Fragment key={entry.key}>
      {index > 0 && ', '}
      <EntryLink systemId={systemId} entry={entry} />
    </Fragment>
  ))
}

/**
 * One row in a compendium list: the entry's name as a link, a line of details under it and the
 * language badge. `badges` sit after the name (a spell's ritual and concentration marks).
 */
export function EntryRow({ systemId, entry, name, meta, badges }) {
  return (
    <li>
      <Link
        to={entryPath(systemId, entry.key)}
        className="flex items-start gap-1 rounded-md px-1 py-0.5 transition-colors duration-150 hover:bg-sunken"
      >
        <span className="min-w-0 flex-1">
          <span lang={langTag(entry.locale)} className="block text-body font-semibold text-fg-strong">
            {name ?? entry.name}
          </span>
          {meta && <span className="block text-caption text-fg-muted">{meta}</span>}
        </span>
        {badges}
        <LanguageBadge entryLocale={entry.locale} />
      </Link>
    </li>
  )
}

/** A spell's ritual or concentration mark: a letter, with the full word as a tooltip and for screen readers. */
export function SpellTag({ short, label }) {
  return (
    <span
      title={label}
      className="flex size-2.5 shrink-0 items-center justify-center rounded-sm border border-ornament/60 text-caption font-semibold text-ornament"
    >
      <span aria-hidden="true">{short}</span>
      <span className="sr-only">{label}</span>
    </span>
  )
}
