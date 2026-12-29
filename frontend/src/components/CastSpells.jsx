import { castMessage, isSpent } from '../lib/useCasting'
import { EntryLink, SpellTag } from './CompendiumParts'
import ConfirmDialog from './ConfirmDialog'

// Casting from the sheet's Spells card. Each spell is a chip with a Cast button; the server spends
// the slot or use and starts the Concentration the spell needs (see lib/useCasting.js).

const SORCERY_POINTS = 'feature.sorcerer-font-of-magic'

const EXTENDED_SPELL = 'metamagic.extended-spell'

/**
 * Spells as chips. `id` names the list, for the message after a cast. With `note`, each spell has
 * a line of its own and a remark next to it (how often it can be cast without a slot).
 */
export function SpellChips({ id, keys, cast, context, note }) {
  const { t } = context
  const here = cast.group === id
  const message = here ? castMessage(cast.control.result, t) : ''
  return (
    <>
      <ul className={note ? 'grid gap-1' : 'flex flex-wrap gap-1'}>
        {keys.map((key) => (
          <li key={key} className="flex max-w-full flex-wrap items-center gap-x-1 gap-y-0.5">
            <SpellChip spell={key} onCast={() => cast.press(id, key)} cast={cast} context={context} />
            {note && <span className="text-body-sm text-fg-muted">{note(key)}</span>}
          </li>
        ))}
      </ul>
      {message && <p className="mt-1 max-w-prose rounded-md border border-accent/60 bg-accent/10 px-1 py-0.5 text-body-sm text-fg">{message}</p>}
      {here && cast.control.error && cast.choosing === null && (
        <p role="alert" className="mt-1 text-body-sm text-danger">
          {cast.control.error}
        </p>
      )}
    </>
  )
}

/** A spell's name, its Ritual and Concentration marks, and Cast when casting it changes anything here. */
function SpellChip({ spell, onCast, cast, context }) {
  const { t, entry, systemId } = context
  const { ritual, concentration, ways = [] } = cast.casting[spell] ?? {}
  const one = entry(spell)
  return (
    <span className={`flex min-h-5.5 min-w-0 items-stretch rounded-md border bg-sunken text-body-sm ${cast.held?.key === spell ? 'border-accent' : 'border-line-soft'}`}>
      <span className="flex min-w-0 items-center gap-0.5 px-1 py-0.5 wrap-break-word">
        <span className="min-w-0">
          <EntryLink systemId={systemId} entry={one} />
        </span>
        {ritual && <SpellTag short={t('compendium.spell.ritualShort')} label={t('compendium.spell.ritual')} />}
        {concentration && <SpellTag short={t('compendium.spell.concentrationShort')} label={t('compendium.spell.concentration')} />}
      </span>
      {ways.length > 0 && (
        <button
          type="button"
          aria-label={t('characters.casting.castName', { name: one.name })}
          disabled={cast.blocked || ways.every(isSpent)}
          onClick={onCast}
          className="shrink-0 rounded-r-md border-l border-line-soft px-1 font-semibold text-fg transition-colors duration-150 hover:bg-raised hover:text-fg-strong disabled:cursor-not-allowed disabled:opacity-60"
        >
          {t('characters.casting.cast')}
        </button>
      )}
    </span>
  )
}

/** Which slot, use or Ritual to cast with, and what the casting starts and ends. */
export function CastDialog({ cast, context }) {
  const { t, names } = context
  const { choosing, setChoosing, control, held } = cast
  const ways = choosing ? (cast.casting[choosing.spell]?.ways ?? []) : []
  const way = ways[choosing?.index]
  const name = (key) => names[key]?.name ?? key

  return (
    <ConfirmDialog
      open={choosing !== null}
      variant="primary"
      title={choosing && t('characters.casting.castName', { name: name(choosing.spell) })}
      confirmLabel={t('characters.casting.cast')}
      busyLabel={t('characters.casting.busy')}
      busy={choosing !== null && control.busy === 'cast'}
      error={choosing?.tried ? control.error : ''}
      onConfirm={() => way && cast.send(choosing.from, choosing.spell, way, choosing.extended)}
      onCancel={() => setChoosing(null)}
    >
      {way && (
        <>
          {(ways.length > 1 || way.way !== 'free') && (
            <fieldset>
              <legend className="text-label text-fg">{t('characters.casting.how')}</legend>
              <div className="mt-0.5 grid gap-0.5">
                {ways.map((one, index) => (
                  <label
                    key={`${one.way}-${one.level ?? one.use ?? ''}`}
                    className="flex min-h-5.5 cursor-pointer items-center gap-1 rounded-md border border-line bg-sunken px-1 py-0.5 text-body has-checked:border-accent has-disabled:cursor-not-allowed has-disabled:opacity-60"
                  >
                    <input
                      type="radio"
                      name="cast-way"
                      checked={index === choosing.index}
                      disabled={isSpent(one)}
                      onChange={() => setChoosing({ ...choosing, index })}
                      className="size-2 shrink-0 accent-(--tg-accent)"
                    />
                    <span className="min-w-0 flex-1 text-fg-strong">{wayName(one, t, name)}</span>
                    <span className="text-right text-body-sm text-fg-muted tabular-nums">
                      {one.max !== undefined && t('characters.casting.left', { left: one.left, max: one.max })}
                      {one.way === 'ritual' && t('characters.casting.ritualNote')}
                    </span>
                  </label>
                ))}
              </div>
            </fieldset>
          )}
          <p aria-live="polite" className="mt-1 text-body-sm text-fg">
            {consequence(cast.casting[choosing.spell], way, held?.key === choosing.spell ? null : held && name(held.key), t)}
          </p>
          {way.concentration && <ExtendedSpell cast={cast} t={t} name={name} />}
        </>
      )}
    </ConfirmDialog>
  )
}

/** A Sorcerer's Extended Spell, for the spells they concentrate on. */
function ExtendedSpell({ cast, t, name }) {
  const { choosing, setChoosing } = cast
  const points = cast.uses.find((use) => use.id === SORCERY_POINTS)
  if (!cast.canExtend || !points) {
    return null
  }
  return (
    <label className="mt-1 flex cursor-pointer items-start gap-1 text-body-sm text-fg has-disabled:cursor-not-allowed has-disabled:opacity-60">
      <input
        type="checkbox"
        checked={choosing.extended}
        disabled={points.left === 0}
        onChange={(event) => setChoosing({ ...choosing, extended: event.target.checked })}
        className="mt-px size-2 shrink-0 accent-(--tg-accent)"
      />
      {t('characters.casting.extend', { name: name(EXTENDED_SPELL), left: points.left })}
    </label>
  )
}

function wayName(way, t, name) {
  switch (way.way) {
    case 'slot':
      return t('characters.casting.slot', { level: way.level })
    case 'use':
      return way.feature ? name(way.feature) : t('characters.casting.noSlot')
    case 'ritual':
      return t('characters.casting.ritual')
    default:
      return t('characters.casting.free')
  }
}

/** What casting it this way does to the character's Concentration; `held` is the name of another spell held. */
function consequence(spell, way, held, t) {
  if (way.concentration) {
    return held ? t('characters.casting.startsEnds', { name: held }) : t('characters.casting.starts')
  }
  return [spell.concentration && t('characters.casting.noConcentration'), held && way.breaks && t('characters.casting.slowEnds', { name: held })].filter(Boolean).join(' ')
}
