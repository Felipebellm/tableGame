import { useId } from 'react'
import { motion } from 'motion/react'

/*
 * The TableGame mark: a twenty-sided die in Synthwave colours. The front face carries a striped
 * sunset sun; the other faces share one pink-to-violet gradient, shaded as if lit from above.
 * Colours are the fixed brand variables in index.css (--brand-*), the same in every theme.
 * public/favicon.svg is a static copy of this drawing; keep the two in step.
 */

// Outer hexagon (pointy top) and the front face, in a 100 x 100 box.
const T = [50, 4]
const UR = [89.8, 27]
const LR = [89.8, 73]
const B = [50, 96]
const LL = [10.2, 73]
const UL = [10.2, 27]
const A = [50, 26]
const L = [27, 65]
const R = [73, 65]

const pts = (...points) => points.map((p) => p.join(',')).join(' ')

// The nine faces around the front one, with a light (white) or shadow (black) wash.
const FACES = [
  { points: pts(T, UL, A), wash: 'white', amount: 0.22 },
  { points: pts(T, A, UR), wash: 'white', amount: 0.1 },
  { points: pts(UL, L, A), wash: 'white', amount: 0.04 },
  { points: pts(A, R, UR), wash: 'black', amount: 0.12 },
  { points: pts(L, B, R), wash: 'black', amount: 0.2 },
  { points: pts(UL, LL, L), wash: 'black', amount: 0.1 },
  { points: pts(LL, B, L), wash: 'black', amount: 0.3 },
  { points: pts(UR, R, LR), wash: 'black', amount: 0.28 },
  { points: pts(R, B, LR), wash: 'black', amount: 0.42 },
]
const FRONT = pts(A, L, R)
const HEX = pts(T, UR, LR, B, LL, UL)

// Sun stripes: gaps that thicken toward the bottom of the front face.
const STRIPES = [
  { y: 46, h: 1.6 },
  { y: 51.5, h: 2.2 },
  { y: 56.5, h: 2.8 },
  { y: 61, h: 3.2 },
]

// Rolling also fades and scales the die in: a page that opens already busy starts from `initial`.
const ROLL = {
  rotate: 360,
  scale: 1,
  opacity: 1,
  transition: { rotate: { duration: 0.9, ease: 'linear', repeat: Infinity }, default: { duration: 0.25 } },
}
const REST = { rotate: 0, scale: 1, opacity: 1, transition: { type: 'spring', stiffness: 140, damping: 16 } }

/** Decorative: the brand name is always written next to it. `rolling` spins it while work runs. */
export default function Logo({ size = 40, rolling = false, className = '' }) {
  const id = useId().replace(/[^a-zA-Z0-9-]/g, '')
  const body = `${id}-body`
  const sun = `${id}-sun`
  const stripes = `${id}-stripes`

  return (
    <svg
      viewBox="0 0 100 100"
      width={size}
      height={size}
      aria-hidden="true"
      focusable="false"
      className={`shrink-0 overflow-visible ${className}`}
    >
      <defs>
        <linearGradient id={body} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" style={{ stopColor: 'var(--brand-pink)' }} />
          <stop offset="0.55" style={{ stopColor: 'var(--brand-violet)' }} />
          <stop offset="1" style={{ stopColor: 'var(--brand-deep)' }} />
        </linearGradient>
        <linearGradient id={sun} x1="0" y1="0.3" x2="0" y2="1">
          <stop offset="0" style={{ stopColor: 'var(--brand-light)' }} />
          <stop offset="1" style={{ stopColor: 'var(--brand-pink)' }} />
        </linearGradient>
        <mask id={stripes}>
          <rect width="100" height="100" fill="white" />
          {STRIPES.map((stripe) => (
            <rect key={stripe.y} x="0" y={stripe.y} width="100" height={stripe.h} fill="black" />
          ))}
        </mask>
      </defs>

      <motion.g
        style={{ transformBox: 'fill-box', transformOrigin: 'center' }}
        initial={{ rotate: -120, scale: 0.7, opacity: 0 }}
        animate={rolling ? ROLL : REST}
      >
        <polygon points={HEX} fill={`url(#${body})`} />
        {FACES.map((face) => (
          <polygon key={face.points} points={face.points} fill={face.wash} fillOpacity={face.amount} />
        ))}
        <polygon points={FRONT} style={{ fill: 'var(--brand-deep)' }} />
        <polygon points={FRONT} fill={`url(#${sun})`} mask={`url(#${stripes})`} />

        <g fill="none" strokeLinejoin="round" style={{ stroke: 'var(--brand-lavender)' }} strokeOpacity="0.75" strokeWidth="1.4">
          {FACES.map((face) => (
            <polygon key={face.points} points={face.points} />
          ))}
        </g>
        <polygon points={FRONT} fill="none" strokeLinejoin="round" strokeWidth="1.8" style={{ stroke: 'var(--brand-light)' }} />
        <polygon points={HEX} fill="none" strokeLinejoin="round" strokeWidth="2.6" style={{ stroke: 'var(--brand-cyan)' }} />
      </motion.g>
    </svg>
  )
}
