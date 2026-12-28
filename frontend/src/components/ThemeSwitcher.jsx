import { useEffect, useId, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { useLocale } from '../i18n/LocaleContext'
import { useTheme } from '../theme/ThemeContext'

const SLIDE = { type: 'spring', stiffness: 500, damping: 38 }

/** Four chips in the colours of one theme, read from its CSS variables via data-theme. */
function Swatch({ themeId, className = '' }) {
  return (
    <span
      data-theme={themeId}
      aria-hidden="true"
      className={`grid shrink-0 grid-cols-2 overflow-hidden rounded-sm border border-line ${className}`}
    >
      <span className="bg-base" />
      <span className="bg-fg" />
      <span className="bg-contrast" />
      <span className="bg-accent" />
    </span>
  )
}

/**
 * Theme picker: a disclosure button and a panel of native radios.
 * Arrow keys preview themes live; Escape, Tab-out or a click outside close it.
 * `inHeader`: on phones the panel lines up with the header bar, since the button isn't at its edge.
 */
export default function ThemeSwitcher({ inHeader = false }) {
  const { theme, setTheme, themes } = useTheme()
  const { t } = useLocale()
  const [open, setOpen] = useState(false)
  const rootRef = useRef(null)
  const buttonRef = useRef(null)
  const panelId = useId()
  const current = themes.find((item) => item.id === theme)

  useEffect(() => {
    if (!open) {
      return undefined
    }
    rootRef.current?.querySelector('input:checked')?.focus()

    function handleKey(event) {
      if (event.key === 'Escape') {
        setOpen(false)
        buttonRef.current?.focus()
      }
    }
    function handlePointer(event) {
      if (!rootRef.current?.contains(event.target)) {
        setOpen(false)
      }
    }
    document.addEventListener('keydown', handleKey)
    document.addEventListener('pointerdown', handlePointer)
    return () => {
      document.removeEventListener('keydown', handleKey)
      document.removeEventListener('pointerdown', handlePointer)
    }
  }, [open])

  // Close only when focus moves to something outside the picker (Tab-out). Pressing the mouse on
  // a theme's label moves focus nowhere (relatedTarget is null); closing then would unmount the
  // panel before the click lands, so the theme would never change. Clicks outside are handled by
  // the pointerdown listener above.
  function handleBlur(event) {
    const next = event.relatedTarget
    if (next && !rootRef.current?.contains(next)) {
      setOpen(false)
    }
  }

  return (
    <div ref={rootRef} onBlur={handleBlur} className={inHeader ? 'sm:relative' : 'relative'}>
      <button
        ref={buttonRef}
        type="button"
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        onClick={() => setOpen((value) => !value)}
        className="inline-flex min-h-5.5 items-center gap-1 rounded-md border border-line bg-transparent px-1.5 text-body-sm font-semibold text-fg transition-colors duration-150 hover:bg-raised hover:text-fg-strong"
      >
        <Swatch themeId={theme} className="size-2.5" />
        {t('theme.button')}
        <span className="sr-only">: {current?.name}</span>
      </button>

      <AnimatePresence>
        {open && (
          <motion.div
            id={panelId}
            initial={{ opacity: 0, y: -6, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -6, scale: 0.98, transition: { duration: 0.12 } }}
            transition={{ duration: 0.18, ease: [0.2, 0.8, 0.2, 1] }}
            style={{ transformOrigin: 'top right' }}
            className={`${inHeader ? 'right-2 sm:right-0' : 'right-0'} card popover absolute top-full z-20 mt-1 w-38 max-w-[calc(100vw-2rem)] overscroll-contain p-1`}
          >
            <fieldset>
              <legend className="mb-1 px-1 text-label text-fg-muted">{t('theme.legend')}</legend>
              <div className="grid gap-0.5">
                {themes.map((item) => {
                  const selected = item.id === theme
                  return (
                    <label
                      key={item.id}
                      className="relative flex cursor-pointer items-center gap-1.5 rounded-md p-1 transition-colors duration-150 hover:bg-sunken has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-1 has-[:focus-visible]:outline-focus"
                    >
                      {selected && (
                        <motion.span
                          layoutId="theme-selected"
                          transition={SLIDE}
                          className="absolute inset-0 rounded-md border border-line bg-sunken"
                        />
                      )}
                      <input
                        type="radio"
                        name="theme"
                        value={item.id}
                        checked={selected}
                        onChange={() => setTheme(item.id)}
                        className="sr-only"
                      />
                      <Swatch themeId={item.id} className="relative size-4" />
                      <span className="relative min-w-0">
                        <span className="block text-body-sm font-semibold text-fg">{item.name}</span>
                        <span className="block text-caption text-fg-muted">{t(`theme.mood.${item.id}`)}</span>
                      </span>
                    </label>
                  )
                })}
              </div>
            </fieldset>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}
