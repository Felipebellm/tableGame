import { AnimatePresence, motion } from 'motion/react'
import { Link } from 'react-router-dom'
import { useLocale } from '../i18n/LocaleContext'
import Logo from './Logo'
import { FrameCorners, RelicArch, RoleCrest } from './Ornaments'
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
 * A card. `glass` makes it the screen's one hero panel: glass with a gilded top edge, a double
 * frame and corner ornaments. Without it the card is solid, for content. Inside a <Stagger>,
 * cards arrive one after another.
 */
export function Card({ as = 'section', glass = false, className = '', children, ...props }) {
  const Component = motion[as]
  const surface = glass ? 'glass lit-edge frame rounded-lg' : 'card'
  return (
    <Component variants={cardVariants} className={`relative p-3 ${surface} ${className}`} {...props}>
      {glass && <FrameCorners />}
      {children}
    </Component>
  )
}

/**
 * The nameplate: one per screen, centred on the hero panel's top edge. It repeats something the
 * page already says, so it is hidden from assistive tech.
 */
export function Plaque({ children }) {
  return (
    <p aria-hidden="true" className="plaque absolute -top-1.5 left-1/2 z-10 max-w-[calc(100%-5rem)] -translate-x-1/2">
      <span className="truncate">{children}</span>
    </p>
  )
}

/** A section heading inside a solid card, marked with a small gilded diamond. */
export function SectionTitle({ id, className = '', children }) {
  return (
    <h2 id={id} className={`flex items-start gap-1 text-h2 text-fg-strong ${className}`}>
      <span aria-hidden="true" className="mt-[0.42em] size-1 shrink-0 rotate-45 bg-ornament" />
      <span className="min-w-0">{children}</span>
    </h2>
  )
}

/** A person's initial on a round token with a gilded ring. Decorative: always show the name next to it. */
export function Avatar({ name, className = '' }) {
  return (
    <span
      aria-hidden="true"
      className={`token flex size-4 shrink-0 items-center justify-center rounded-full bg-contrast font-title text-body-sm font-bold text-on-contrast ${className}`}
    >
      {name?.trim().charAt(0).toUpperCase() || '?'}
    </span>
  )
}

/** Someone's role at a table, behind its crest: a crown for the game master, a shield for players. */
export function RoleBadge({ role }) {
  const { t } = useLocale()
  const master = role === 'master'
  return (
    <span
      className={`inline-flex shrink-0 items-center gap-0.5 rounded-sm border px-0.5 py-px text-caption font-semibold whitespace-nowrap ${
        master ? 'border-ornament/70 text-fg-strong' : 'border-line text-fg-muted'
      }`}
    >
      <RoleCrest role={role} className={master ? 'text-ornament' : ''} />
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
 * size="lg" stacks them on the signed-out screens: the die is a relic in a gilded arch, with a
 * neon glow. `rolling` spins the die.
 */
export function Brand({ size = 'sm', rolling = false }) {
  const lg = size === 'lg'
  return (
    <span className={`inline-flex items-center ${lg ? 'flex-col gap-1.5' : 'gap-1'}`}>
      {lg ? (
        <span className="relative flex h-[8.5rem] w-[7.5rem] items-end justify-center pb-1">
          <RelicArch className="inset-0 size-full relic-glow" />
          <Logo size={88} rolling={rolling} className="logo-glow" />
        </span>
      ) : (
        <Logo size={32} rolling={rolling} />
      )}
      <span
        translate="no"
        className={`font-display text-fg-strong uppercase ${lg ? 'logo-glow text-brand-lg' : 'text-brand'}`}
      >
        Table&nbsp;Game
      </span>
    </span>
  )
}
