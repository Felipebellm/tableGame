import { AnimatePresence, motion } from 'motion/react'

const EASE = [0.2, 0.8, 0.2, 1]

const VARIANTS = {
  primary: 'border-accent bg-accent text-on-accent hover:border-accent-hover hover:bg-accent-hover',
  secondary: 'border-line bg-transparent text-fg hover:bg-raised hover:text-fg-strong',
}

const SIZES = {
  md: 'px-2 text-body',
  sm: 'px-1.5 text-body-sm',
}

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
 * Flat button. Primary is the one main action on a screen.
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
      className={`inline-flex min-h-5.5 items-center justify-center gap-1 rounded-md border py-1 font-sans font-semibold whitespace-nowrap ${SIZES[size]} transition-colors duration-150 disabled:cursor-not-allowed ${disabled ? 'opacity-60' : ''} ${VARIANTS[variant]} ${className}`}
    >
      {busy && <Spinner />}
      {children}
    </motion.button>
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

const cardVariants = {
  hidden: { opacity: 0, y: 8 },
  show: { opacity: 1, y: 0, transition: { duration: 0.3, ease: EASE } },
}

/** A flat card. Inside a <Stagger>, cards arrive one after another. */
export function Card({ as = 'section', className = '', children, ...props }) {
  const Component = motion[as]
  return (
    <Component variants={cardVariants} className={`card p-3 ${className}`} {...props}>
      {children}
    </Component>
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

/** The brand: the name set in the serif. Never translated. */
export function Brand() {
  return (
    <span translate="no" className="font-serif text-h3 text-fg-strong">
      Table&nbsp;Game
    </span>
  )
}
