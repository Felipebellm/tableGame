import { AnimatePresence, motion } from 'motion/react'
import Gear, { SpinnerGear } from './Gear'

const PRESS = { type: 'spring', stiffness: 700, damping: 32 }

const VARIANTS = {
  primary: {
    plate: 'bg-accent-plate',
    face: 'border-accent-plate bg-accent text-on-accent hover:bg-accent-hover',
  },
  secondary: {
    plate: 'bg-raised-plate',
    face: 'border-line bg-raised text-fg hover:border-contrast hover:text-fg-strong',
  },
}

/**
 * A brass key: the face sits 3px above a darker plate and presses down onto it.
 * Only transform animates. `busy` shows a turning gear and blocks a second submit.
 */
const SIZES = {
  md: 'px-2 text-body',
  sm: 'px-1.5 text-body-sm',
}

export function Button({
  variant = 'primary',
  size = 'md',
  busy = false,
  disabled = false,
  className = '',
  children,
  ...props
}) {
  const { plate, face } = VARIANTS[variant]
  const inert = disabled || busy
  return (
    <span className={`mt-0.5 inline-flex rounded-md ${plate} ${disabled ? 'opacity-60' : ''} ${className}`}>
      <motion.button
        {...props}
        disabled={inert}
        aria-busy={busy || undefined}
        initial={false}
        animate={{ y: -3 }}
        whileHover={inert ? undefined : { y: -4 }}
        whileTap={inert ? undefined : { y: -1 }}
        transition={PRESS}
        className={`inline-flex min-h-5.5 w-full items-center justify-center gap-1 rounded-md border py-1 font-sans font-semibold whitespace-nowrap ${SIZES[size]} transition-colors duration-150 disabled:cursor-not-allowed ${face}`}
      >
        {busy && <SpinnerGear />}
        {children}
      </motion.button>
    </span>
  )
}

/**
 * Label, control, optional hint and inline error. The label is set in typewriter caps.
 * Point the control's aria-describedby at `${id}-hint` and `${id}-error` (see lib/forms.js).
 */
export function Field({ id, label, hint, error, children }) {
  return (
    <div>
      <label htmlFor={id} className="mb-0.5 block font-mono text-label text-fg-muted uppercase">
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
      <span aria-hidden="true" className="font-mono font-bold text-danger">
        !
      </span>
      <span>{children}</span>
    </motion.div>
  )
}

const plateVariants = {
  hidden: { opacity: 0, y: 12 },
  show: { opacity: 1, y: 0, transition: { duration: 0.35, ease: [0.2, 0.8, 0.2, 1] } },
}

/** A riveted plate (card). Inside a <Stagger>, plates arrive one after another. */
export function Plate({ as = 'section', className = '', children, ...props }) {
  const Component = motion[as]
  return (
    <Component variants={plateVariants} className={`plate rivets relative p-3 ${className}`} {...props}>
      {children}
    </Component>
  )
}

export function Stagger({ className = '', children }) {
  return (
    <motion.div
      initial="hidden"
      animate="show"
      variants={{ show: { transition: { staggerChildren: 0.08 } } }}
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
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -8, transition: { duration: 0.15 } }}
      transition={{ duration: 0.3, ease: [0.2, 0.8, 0.2, 1] }}
      className={className}
    >
      {children}
    </motion.div>
  )
}

/**
 * The brand: the gear mark and the name in the display face. Never translated.
 * tone="ink" is for use on a Contrast (brass) band.
 */
export function Brand({ size = 'md', tone = 'brass', busy = false }) {
  const big = size === 'lg'
  const color = tone === 'ink' ? 'text-on-contrast' : 'text-fg-strong'
  return (
    <span className="inline-flex items-center gap-1">
      <Gear busy={busy} tone={tone} size={big ? 72 : 36} />
      <span translate="no" className={`font-display ${color} ${big ? 'text-display' : 'text-h3 font-normal'}`}>
        Table&nbsp;Game
      </span>
    </span>
  )
}
