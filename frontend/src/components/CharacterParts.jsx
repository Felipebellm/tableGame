import { useLocale } from '../i18n/LocaleContext'
import { entryPath } from '../lib/compendium'

// Pieces shared by character creation and levelling up.

/** One option as a radio card, with a link to its compendium entry (in a new tab). */
export function ChoiceCard({ name, value, checked, onChange, title, lang, meta, systemId, entryKey, children }) {
  const { t } = useLocale()
  return (
    <label className="flex cursor-pointer gap-1.5 rounded-md border border-line bg-sunken p-1.5 transition-colors duration-150 hover:border-fg-muted has-checked:border-accent">
      <input type="radio" name={name} value={value} checked={checked} onChange={onChange} className="mt-0.5 size-2 shrink-0 accent-(--tg-accent)" />
      <span className="min-w-0 flex-1">
        <span lang={lang} className="block text-body font-semibold text-fg-strong">
          {title}
        </span>
        {meta && <span className="block text-body-sm text-fg">{meta}</span>}
        {children}
        {entryKey && (
          <a
            href={entryPath(systemId, entryKey)}
            target="_blank"
            rel="noopener"
            className="mt-0.5 inline-block rounded-sm text-caption text-link underline hover:text-fg-strong"
          >
            {t('characters.new.readMore')}
            <span className="sr-only"> ({t('characters.new.newTab')})</span>
          </a>
        )}
      </span>
    </label>
  )
}

/** Radio cards in a grid, with their error below. */
export function ChoiceGrid({ legend, error, errorId, children }) {
  return (
    <fieldset aria-describedby={error ? errorId : undefined}>
      <legend className="sr-only">{legend}</legend>
      <div className="grid grid-cols-1 gap-1 sm:grid-cols-2">{children}</div>
      <FieldError id={errorId} error={error} />
    </fieldset>
  )
}

export function FieldError({ id, error }) {
  return error ? (
    <p id={id} role="alert" className="mt-1 text-body-sm text-danger">
      {error}
    </p>
  ) : null
}
