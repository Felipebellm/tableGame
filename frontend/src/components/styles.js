// Shared class strings and motion variants for ui.jsx. Kept out of the component file so
// fast refresh keeps working there.

export const EASE = [0.2, 0.8, 0.2, 1]

const VARIANTS = {
  primary: 'border-accent bg-accent text-on-accent hover:border-accent-hover hover:bg-accent-hover',
  secondary: 'border-line bg-transparent text-fg hover:bg-raised hover:text-fg-strong',
  danger: 'border-danger/70 bg-transparent text-danger hover:bg-danger/10',
}

const SIZES = {
  md: 'px-2 text-body',
  sm: 'px-1.5 text-body-sm',
}

/** The classes of a button. Primary is the one main action; danger is for actions that delete. */
export function buttonClasses({ variant = 'primary', size = 'md', className = '' } = {}) {
  return `inline-flex min-h-5.5 items-center justify-center gap-1 rounded-md border py-1 font-sans font-semibold whitespace-nowrap ${SIZES[size]} transition-colors duration-150 ${VARIANTS[variant]} ${className}`
}

/** A card fading and lifting in. Inside a <Stagger>, cards arrive one after another. */
export const cardVariants = {
  hidden: { opacity: 0, y: 8 },
  show: { opacity: 1, y: 0, transition: { duration: 0.3, ease: EASE } },
}
