import { useState } from 'react'

/** Ways to cast that have run out; a Ritual or a cantrip never does. */
export const isSpent = (way) => way.left === 0

/**
 * Casting for one Spells card: what each spell can be cast with, and `press`, for a Cast button.
 * With a single way to cast it and nothing to lose, pressing casts at once; otherwise a dialog
 * asks first. `group` is the list the last spell was cast from: its message shows right there.
 */
export function useCasting(play, control) {
  const [choosing, setChoosing] = useState(null)
  const [group, setGroup] = useState(null)
  const held = play.concentration?.spell ?? null
  const blocked = Boolean(play.concentration?.blocked)

  async function send(from, spell, way, extended) {
    setGroup(from)
    // From here on, an error is about this spell, not one tried before.
    setChoosing((now) => now && { ...now, tried: true })
    if (await control.act('cast', { spell, way: way.way, level: way.level, use: way.use, extended })) {
      setChoosing(null)
    }
  }

  function press(from, spell) {
    const { ways } = play.casting[spell]
    const [only] = ways
    const extendable = play.concentration?.can_extend && ways.some((way) => way.concentration)
    if (ways.length === 1 && !(held && only.breaks) && !extendable) {
      send(from, spell, only, false)
    } else {
      setChoosing({ from, spell, extended: false, index: Math.max(0, ways.findIndex((way) => !isSpent(way))) })
    }
  }

  return { casting: play.casting, uses: play.uses, canExtend: Boolean(play.concentration?.can_extend), held, blocked, control, group, choosing, setChoosing, press, send }
}

/** What was just cast, with what, and what it did to the character's Concentration. */
export function castMessage(result, t) {
  if (result?.kind !== 'cast') {
    return ''
  }
  return [
    t(`characters.casting.done.${result.way}`, { name: result.name, level: result.level }),
    result.concentration && t('characters.casting.started'),
    result.ended && t('characters.casting.ended', { name: result.ended }),
  ]
    .filter(Boolean)
    .join(' ')
}
