import { useId } from 'react'
import { motion, useReducedMotion } from 'motion/react'

/*
 * Future Medieval ornaments for the app layer: frame corners, the die divider, role crests,
 * the compendium's tome, the relic arch and table sigils. All decorative (aria-hidden); the page text says the same
 * thing. Colours come from theme tokens through Tailwind classes, never a hex value.
 */

// One corner bracket in a 48 x 48 box (1 unit = 1px), drawn for the top-left corner and mirrored
// for the others. The outer arms run long so the draw-in reads when a card opens; the inner
// bracket and the diamond stay small.
const CORNER_LINES = ['M1 44 V1 H44', 'M5.5 13 V5.5 H13']
const CORNER_DRAW = [
  { duration: 0.9, delay: 0.15 },
  { duration: 0.6, delay: 0.3 },
]
const CORNERS = [
  'top-0 left-0',
  'top-0 right-0 -scale-x-100',
  'bottom-0 left-0 -scale-y-100',
  'bottom-0 right-0 -scale-100',
]

/** Gilded brackets on the four corners of a framed panel. The parent must be positioned. */
export function FrameCorners() {
  const reduce = useReducedMotion()
  return CORNERS.map((place) => (
    <svg
      key={place}
      aria-hidden="true"
      focusable="false"
      viewBox="0 0 48 48"
      className={`pointer-events-none absolute size-6 overflow-visible stroke-ornament ${place}`}
      fill="none"
    >
      {CORNER_LINES.map((d, index) => (
        <motion.path
          key={d}
          d={d}
          strokeWidth={index === 0 ? 1.5 : 1}
          strokeLinecap="square"
          initial={reduce ? false : { pathLength: 0 }}
          animate={{ pathLength: 1 }}
          transition={{ ...CORNER_DRAW[index], ease: 'easeOut' }}
        />
      ))}
      <path d="M9 6 L12 9 L9 12 L6 9 Z" className="fill-ornament" stroke="none" />
      <circle cx="1" cy="47" r="1.25" className="fill-ornament" stroke="none" />
      <circle cx="47" cy="1" r="1.25" className="fill-ornament" stroke="none" />
    </svg>
  ))
}

/** A small d20 glyph: the brand die reduced to its outline, for dividers and empty states. */
export function DieGlyph({ size = 14, className = '' }) {
  return (
    <svg
      aria-hidden="true"
      focusable="false"
      viewBox="0 0 20 20"
      width={size}
      height={size}
      className={`shrink-0 fill-none stroke-ornament ${className}`}
      strokeWidth="1.2"
      strokeLinejoin="round"
    >
      <path d="M10 1 L17.8 5.5 V14.5 L10 19 L2.2 14.5 V5.5 Z" />
      <path d="M10 5.5 L14.5 13 H5.5 Z M10 1 V5.5 M17.8 5.5 L14.5 13 M2.2 5.5 L5.5 13 M10 19 L14.5 13 M10 19 L5.5 13" />
    </svg>
  )
}

/** Divider between parts of a panel: two gilded lines fading out from a die in the middle. */
export function Rule({ className = 'my-2' }) {
  return (
    <div aria-hidden="true" className={`flex items-center gap-1 ${className}`}>
      <span className="h-px flex-1 bg-linear-to-r from-transparent to-ornament/50" />
      <DieGlyph size={14} />
      <span className="h-px flex-1 bg-linear-to-l from-transparent to-ornament/50" />
    </div>
  )
}

/** The master's crown and the player's shield, shown in front of the role name. */
export function RoleCrest({ role, className = '' }) {
  return (
    <svg
      aria-hidden="true"
      focusable="false"
      viewBox="0 0 14 14"
      className={`size-1.5 shrink-0 ${className}`}
      fill="currentColor"
    >
      {role === 'master' ? (
        <path d="M1.5 4 L4.4 6.6 L7 2 L9.6 6.6 L12.5 4 L11.5 10 H2.5 Z M2.5 11.2 H11.5 V12.5 H2.5 Z" />
      ) : (
        <path d="M7 1 L12.5 3 V7 C12.5 10 10.2 12 7 13.2 C3.8 12 1.5 10 1.5 7 V3 Z M7 3 V11.4 C9 10.5 10.8 9.2 10.8 7 V4.2 Z" fillRule="evenodd" />
      )}
    </svg>
  )
}

/**
 * An open tome with a ribbon: the compendium's mark, in the nav link and on its system tiles.
 * Drawn as a line in the current text colour, so it follows the link's hover colour.
 */
export function BookGlyph({ size = 16, className = '' }) {
  return (
    <svg
      aria-hidden="true"
      focusable="false"
      viewBox="0 0 20 20"
      width={size}
      height={size}
      className={`shrink-0 fill-none stroke-current ${className}`}
      strokeWidth="1.4"
      strokeLinejoin="round"
      strokeLinecap="round"
    >
      <path d="M10 5.5 C8 4 5 3.6 2 4.2 V15.6 C5 15 8 15.4 10 16.8 C12 15.4 15 15 18 15.6 V4.2 C15 3.6 12 4 10 5.5 Z M10 5.5 V16.8" />
      <path d="M13.5 4.4 V9.5 L14.8 8.4 L16.1 9.5 V4.2" />
    </svg>
  )
}

/**
 * The relic shrine: a pointed arch with a double gilded line, drawn behind the die on the
 * signed-out screens. It fades out toward the bottom.
 */
export function RelicArch({ className = '' }) {
  const fade = useId()
  return (
    <svg
      aria-hidden="true"
      focusable="false"
      viewBox="0 0 160 200"
      className={`pointer-events-none absolute fill-none stroke-ornament ${className}`}
    >
      <defs>
        <linearGradient id={`${fade}-g`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#fff" stopOpacity="1" />
          <stop offset="0.65" stopColor="#fff" stopOpacity="0.6" />
          <stop offset="1" stopColor="#fff" stopOpacity="0" />
        </linearGradient>
        <mask id={`${fade}-m`}>
          <rect width="160" height="200" fill={`url(#${fade}-g)`} />
        </mask>
      </defs>
      <g mask={`url(#${fade}-m)`}>
        <path d="M8 200 V96 C8 56 36 22 80 4 C124 22 152 56 152 96 V200" strokeWidth="1.5" strokeOpacity="0.7" />
        <path d="M16 200 V98 C16 62 41 32 80 15 C119 32 144 62 144 98 V200" strokeWidth="1" strokeOpacity="0.4" />
        <path d="M80 4 V-6 M75 -1 H85" strokeWidth="1.5" strokeOpacity="0.7" />
      </g>
    </svg>
  )
}

// ---------------------------------------------------------------- Sigils

// The shield in a 48 x 56 box, and the divisions of its field.
const SHIELD = 'M4 4 H44 V27 C44 42 35 50 24 54 C13 50 4 42 4 27 Z'
const DIVISIONS = [
  null,
  'M24 0 H48 V56 H24 Z', // per pale
  'M0 0 L48 56 H0 Z', // per bend
  'M0 0 H48 V16 H0 Z', // chief
  'M0 56 L24 32 L48 56 Z', // chevron
]

// The charge in the middle, drawn as a gilded line. One motif per table.
const CHARGES = [
  // sword
  <g key="sword">
    <path d="M24 12 L26.2 15.5 V33 H21.8 V15.5 Z" />
    <path d="M17 33.5 H31 M24 34 V40" />
    <circle cx="24" cy="42" r="1.8" />
  </g>,
  // key
  <g key="key">
    <circle cx="24" cy="18" r="5" />
    <path d="M24 23 V41 M24 35 H28.5 M24 39 H27.5" />
  </g>,
  // sun
  <g key="sun">
    <circle cx="24" cy="27" r="5.5" />
    <path d="M24 16 V13 M24 38 V41 M13 27 H10 M35 27 H38 M16.2 19.2 L14.1 17.1 M31.8 34.8 L33.9 36.9 M31.8 19.2 L33.9 17.1 M16.2 34.8 L14.1 36.9" />
  </g>,
  // moon
  <path key="moon" d="M29 15.5 A11.5 11.5 0 1 0 29 38.5 A9 9 0 1 1 29 15.5 Z" />,
  // tower
  <path key="tower" d="M17 41 V22 H19.5 V18.5 H22.5 V22 H25.5 V18.5 H28.5 V22 H31 V41 Z M22 41 V35 A2 2 0 0 1 26 35 V41" />,
  // star
  <path key="star" d="M24 15 L33 31 H15 Z M24 39 L15 23 H33 Z" />,
]

// The sigil follows the table's id, not its name, so renaming a table keeps its sigil. Ids are
// consecutive numbers: the charge cycles with the id, so tables made one after another never
// share a charge, and a mixed hash of the id picks the division.
function toNumber(seed) {
  const number = Number(seed)
  if (Number.isSafeInteger(number) && number >= 0) return number
  let h = 2166136261
  for (const char of String(seed)) {
    h ^= char.codePointAt(0)
    h = Math.imul(h, 16777619)
  }
  return h >>> 0
}

function mix(value) {
  let h = value >>> 0
  h ^= h >>> 16
  h = Math.imul(h, 0x85ebca6b)
  h ^= h >>> 13
  h = Math.imul(h, 0xc2b2ae35)
  h ^= h >>> 16
  return h >>> 0
}

/** A table's heraldic sigil: a shield whose division and charge come from the table's id. */
export function Sigil({ seed, size = 48, className = '' }) {
  const clip = useId()
  const n = toNumber(seed)
  const charge = CHARGES[n % CHARGES.length]
  const division = DIVISIONS[mix(n) % DIVISIONS.length]

  return (
    <svg
      aria-hidden="true"
      focusable="false"
      viewBox="0 0 48 56"
      width={size}
      height={(size * 56) / 48}
      className={`shrink-0 ${className}`}
    >
      <defs>
        <clipPath id={clip}>
          <path d={SHIELD} />
        </clipPath>
      </defs>
      <path d={SHIELD} className="fill-contrast" />
      {division && <path d={division} clipPath={`url(#${clip})`} className="fill-base" fillOpacity="0.7" />}
      <g className="fill-none stroke-ornament" strokeWidth="1.6" strokeLinejoin="round" strokeLinecap="round">
        {charge}
      </g>
      <path d={SHIELD} className="fill-none stroke-ornament" strokeWidth="1.5" />
      <path d="M8 8 H40 V27 C40 39 33 46 24 49.6 C15 46 8 39 8 27 Z" className="fill-none stroke-ornament" strokeOpacity="0.35" strokeWidth="0.75" />
    </svg>
  )
}
