import { motion } from 'motion/react'
import { useLocale } from '../i18n/LocaleContext'

const SLIDE = { type: 'spring', stiffness: 500, damping: 38 }

/**
 * EN | PT-BR, the portfolio's language switch: two toggle buttons in one group, the current one
 * marked by a single highlight that slides between them. Each label is written in its own
 * language (lang), and the title gives the full name.
 */
export default function LangToggle() {
  const { locale, setLocale, locales, t } = useLocale()

  return (
    <div role="group" aria-label={t('lang.group')} className="inline-flex min-h-5.5 rounded-md border border-line p-0.5">
      {locales.map((item) => {
        const active = item.id === locale
        return (
          <button
            key={item.id}
            type="button"
            lang={item.id}
            title={item.name}
            aria-pressed={active}
            onClick={() => setLocale(item.id)}
            className={`relative rounded-sm px-1 text-caption font-semibold whitespace-nowrap transition-colors duration-150 ${
              active ? 'text-on-contrast' : 'text-fg-muted hover:text-fg-strong'
            }`}
          >
            {active && (
              <motion.span layoutId="locale-selected" transition={SLIDE} className="absolute inset-0 rounded-sm bg-contrast" />
            )}
            <span className="relative">{item.short}</span>
          </button>
        )
      })}
    </div>
  )
}
