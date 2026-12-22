import { AnimatePresence, motion } from 'motion/react'
import { Link } from 'react-router-dom'
import { useLocale } from '../i18n/LocaleContext'
import Logo from './Logo'
import { EASE, buttonClasses, cardVariants } from './styles'

/** A small ring that turns while work is in progress. Decorative: pair it with text. */
export function Spinner({ size = 16, className = '' }) {
  return (
    <motion.svg
      aria-hidden="true"
      focusable="false"
      width={size}
      height={size}
      viewBox="0 0 16 16"
      className={`shrink-0 ${className}`}
      animate={{ rotate: 360 }}
      transition={{ duration: 0.9, ease: 'linear', repeat: Infinity }}
    >
      <circle cx="8" cy="8" r="6.5" fill="none" stroke="currentColor" strokeOpacity="0.25" strokeWidth="2" />
      <path d="M8 1.5a6.5 6.5 0 0 1 6.5 6.5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
    </motion.svg>
  )
}

/**
 * Flat button. Primary is the one main action on a screen; danger is for actions that delete.
 * `busy` shows a spinner, sets aria-busy and blocks a second submit.
 */
export function Button({
  variant = 'primary',
  size = 'md',
  busy = false,
  disabled = false,
  className = '',
  children,
  ...props
}) {
  const inert = disabled || busy
  return (
    <motion.button
      {...props}
      disabled={inert}
      aria-busy={busy || undefined}
      whileTap={inert ? undefined : { scale: 0.98 }}
      transition={{ duration: 0.1 }}
      className={buttonClasses({
        variant,
        size,
        className: `disabled:cursor-not-allowed ${disabled ? 'opacity-60' : ''} ${className}`,
      })}
    >
      {busy && <Spinner />}
      {children}
    </motion.button>
  )
}

/** A link that looks like a button: for navigation, such as "New Table" or "Settings". */
export function ButtonLink({ to, variant = 'primary', size = 'md', className = '', children, ...props }) {
  return (
    <Link to={to} className={buttonClasses({ variant, size, className })} {...props}>
      {children}
    </Link>
  )
}

/**
 * Label, control, optional hint and inline error.
 * Point the control's aria-describedby at `${id}-hint` and `${id}-error` (see lib/forms.js).
 */
export function Field({ id, label, hint, error, children }) {
  return (
    <div>
      <label htmlFor={id} className="mb-0.5 block text-label text-fg">
        {label}
      </label>
      {children}
      {hint && (
        <p id={`${id}-hint`} className="mt-0.5 text-caption text-fg-muted">
          {hint}
        </p>
      )}
      <AnimatePresence initial={false}>
        {error && (
          <motion.p
            key={error}
            id={`${id}-error`}
            initial={{ opacity: 0, y: -4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.18 }}
            className="mt-0.5 text-body-sm text-danger"
          >
            {error}
          </motion.p>
        )}
      </AnimatePresence>
    </div>
  )
}

/** Form-level error. Mount it inside <AnimatePresence> so it fades out as well as in. */
export function Alert({ children }) {
  return (
    <motion.div
      role="alert"
      initial={{ opacity: 0, y: -6 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -6 }}
      transition={{ duration: 0.2 }}
      className="flex items-start gap-1 rounded-md border border-danger/60 bg-danger/10 px-1.5 py-1 text-body-sm text-fg"
    >
      <span aria-hidden="true" className="font-bold text-danger">
        !
      </span>
      <span>{children}</span>
    </motion.div>
  )
}

/**
 * A card. `glass` makes it the screen's one hero pane (Dark Glass with a lit top edge); without it
 * the card is solid, for content. Inside a <Stagger>, cards arrive one after another.
 */
export function Card({ as = 'section', glass = false, className = '', children, ...props }) {
  const Component = motion[as]
  const surface = glass ? 'glass lit-edge rounded-lg' : 'card'
  return (
    <Component variants={cardVariants} className={`relative p-3 ${surface} ${className}`} {...props}>
      {children}
    </Component>
  )
}

/**
 * The grunge stamp: one per screen, on the hero card's top edge. It repeats something the page
 * already says, so it is hidden from assistive tech. Pass a different rotation on each screen.
 */
export function Stamp({ className = '', children }) {
  return (
    <p aria-hidden="true" className={`stamp absolute -top-1.5 right-2 bg-base text-accent ${className}`}>
      {children}
    </p>
  )
}

/** A person's initial in a circle. Decorative: always show the name next to it. */
export function Avatar({ name, className = '' }) {
  return (
    <span
      aria-hidden="true"
      className={`flex size-4 shrink-0 items-center justify-center rounded-full bg-contrast text-body-sm font-semibold text-on-contrast ${className}`}
    >
      {name?.trim().charAt(0).toUpperCase() || '?'}
    </span>
  )
}

/** Someone's role at a table. The game master's badge carries the accent edge. */
export function RoleBadge({ role }) {
  const { t } = useLocale()
  const master = role === 'master'
  return (
    <span
      className={`inline-flex shrink-0 items-center rounded-full border px-1 text-caption font-semibold whitespace-nowrap ${
        master ? 'border-accent text-fg-strong' : 'border-line text-fg-muted'
      }`}
    >
      {t(master ? 'roles.master' : 'roles.player')}
    </span>
  )
}

export function Stagger({ className = '', children }) {
  return (
    <motion.div
      initial="hidden"
      animate="show"
      variants={{ show: { transition: { staggerChildren: 0.06 } } }}
      className={className}
    >
      {children}
    </motion.div>
  )
}

/** Route wrapper: each page fades and lifts in, and fades out on the way to the next. */
export function Page({ className = '', children }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, transition: { duration: 0.12 } }}
      transition={{ duration: 0.25, ease: EASE }}
      className={className}
    >
      {children}
    </motion.div>
  )
}

/**
 * The brand: the d20 mark and the name in the Synthwave display face. Never translated.
 * size="lg" stacks them with a neon glow (signed-out screens); `rolling` spins the die.
 */
export function Brand({ size = 'sm', rolling = false }) {
  const lg = size === 'lg'
  return (
    <span className={`inline-flex items-center ${lg ? 'flex-col gap-1.5' : 'gap-1'}`}>
      <Logo size={lg ? 96 : 32} rolling={rolling} className={lg ? 'logo-glow' : ''} />
      <span
        translate="no"
        className={`font-display text-fg-strong uppercase ${lg ? 'logo-glow text-brand-lg' : 'text-brand'}`}
      >
        Table&nbsp;Game
      </span>
    </span>
  )
}
