import { motion } from 'motion/react'

// Builds a gear outline centred on 0,0: trapezoid teeth, an axle hole and round windows.
// Paths are computed once per gear type at module load, never during render.
function gearPath({ teeth, outer, root, hole, windows = 0, windowRadius = 0, windowDistance = 0 }) {
  const step = (Math.PI * 2) / teeth
  const at = (r, a) => `${(r * Math.cos(a)).toFixed(2)} ${(r * Math.sin(a)).toFixed(2)}`
  let d = ''
  for (let i = 0; i < teeth; i += 1) {
    const a = i * step
    if (i === 0) d += `M${at(root, a)}`
    d += `L${at(outer, a + step * 0.12)}L${at(outer, a + step * 0.38)}L${at(root, a + step * 0.5)}`
    d += `A${root} ${root} 0 0 1 ${at(root, a + step)}`
  }
  d += 'Z'
  const circle = (cx, cy, r) =>
    `M${(cx + r).toFixed(2)} ${cy.toFixed(2)}A${r} ${r} 0 1 0 ${(cx - r).toFixed(2)} ${cy.toFixed(2)}A${r} ${r} 0 1 0 ${(cx + r).toFixed(2)} ${cy.toFixed(2)}Z`
  d += circle(0, 0, hole)
  for (let i = 0; i < windows; i += 1) {
    const a = (i / windows) * Math.PI * 2 + Math.PI / windows
    d += circle(windowDistance * Math.cos(a), windowDistance * Math.sin(a), windowRadius)
  }
  return d
}

const BIG = gearPath({ teeth: 12, outer: 46, root: 38, hole: 8, windows: 5, windowRadius: 7.5, windowDistance: 22 })
const SMALL = gearPath({ teeth: 8, outer: 46, root: 35, hole: 12 })

// One tooth of the big gear is 30deg; the small gear has 8 teeth, so it turns 12/8 as far.
const RATIO = 12 / 8

const SPRING = { type: 'spring', stiffness: 55, damping: 13 }
const SPIN = { duration: 6, ease: 'linear', repeat: Infinity }

const gStyle = { transformBox: 'fill-box', transformOrigin: 'center' }

// brass: on the page or a plate. ink: on a Contrast (brass) band.
const TONES = {
  brass: { big: 'fill-contrast stroke-contrast-dark', small: 'fill-contrast-dark stroke-contrast-dark' },
  ink: { big: 'fill-contrast-dark stroke-contrast-dark', small: 'fill-on-contrast stroke-on-contrast' },
}

/**
 * Two meshing gears. They wind into place once on mount, and turn only while `busy`
 * (a request is in flight), so nothing loops on its own. Decorative: hidden from assistive tech.
 */
export default function Gear({ size = 48, busy = false, tone = 'brass', className = '' }) {
  const colors = TONES[tone]
  return (
    <svg
      viewBox="0 0 150 110"
      width={size}
      height={(size * 110) / 150}
      aria-hidden="true"
      focusable="false"
      className={className}
    >
      <g transform="translate(55 55)">
        <motion.g
          style={gStyle}
          initial={{ rotate: -30 }}
          animate={busy ? { rotate: [0, 360] } : { rotate: 0 }}
          transition={busy ? SPIN : SPRING}
        >
          <path d={BIG} fillRule="evenodd" className={colors.big} strokeWidth="2" />
        </motion.g>
      </g>
      <g transform="translate(116 31) scale(0.62)">
        <motion.g
          style={gStyle}
          initial={{ rotate: 30 * RATIO }}
          animate={busy ? { rotate: [0, -360 * RATIO] } : { rotate: 0 }}
          transition={busy ? SPIN : SPRING}
        >
          <path d={SMALL} fillRule="evenodd" className={colors.small} strokeWidth="3" />
        </motion.g>
      </g>
    </svg>
  )
}

/** A single small gear for inline busy states, such as inside a submit button. */
export function SpinnerGear({ size = 16 }) {
  return (
    <svg viewBox="-50 -50 100 100" width={size} height={size} aria-hidden="true" focusable="false">
      <motion.g style={gStyle} animate={{ rotate: 360 }} transition={{ duration: 1.6, ease: 'linear', repeat: Infinity }}>
        <path d={SMALL} fillRule="evenodd" fill="currentColor" />
      </motion.g>
    </svg>
  )
}
