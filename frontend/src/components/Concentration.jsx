import { useState } from 'react'
import { useLocale } from '../i18n/LocaleContext'
import { rerolledNote, signed } from '../lib/characters'
import { useCachedApi } from '../lib/useApi'
import { EntryLink } from './CompendiumParts'
import { Button, Field } from './ui'

/** In the spell select, this opens the list of every spell. */
const OTHER = 'other'

const EXTENDED_SPELL = 'metamagic.extended-spell'

/**
 * The spell a character is concentrating on, inside the hit points card: taking damage asks for a
 * Constitution save right under it. One spell at a time. Casting from the Spells card starts it; any
 * spell that needs Concentration can also be started here, without spending anything. Characters
 * without spells don't see this until they hold one.
 */
export default function Concentration({ concentration, casting, control, context }) {
  const { t, names } = context
  const message = resultMessage(control.result, names, t)
  const { spell = null, blocked = null } = concentration ?? {}
  // Down or dead, the hit points say it all; only what just ended is worth a word.
  const quiet = concentration === null || blocked === 'down' || blocked === 'dead'
  if (quiet && !message) {
    return null
  }
  const dc = spell?.saves[0]

  return (
    <section aria-labelledby="concentration-title" className="mt-2 border-t border-line-soft pt-1.5">
      <h3 id="concentration-title" className="rubric">
        {t('characters.concentration.title')}
      </h3>
      <p role="status" className={message ? 'mt-1 max-w-prose rounded-md border border-accent/60 bg-accent/10 px-1 py-0.5 text-body-sm text-fg' : 'sr-only'}>
        {message || (dc && t('characters.concentration.saveTitle', { dc }))}
      </p>
      {!quiet && (
        <>
          {spell ? <Held spell={spell} control={control} context={context} /> : <p className="mt-0.5 text-body-sm text-fg-muted">{t(blocked ? 'characters.concentration.blocked' : 'characters.concentration.none')}</p>}
          {dc && <Save key={`${spell.key}-${spell.extended}`} spell={spell} save={concentration.save} control={control} t={t} names={names} />}
          {!dc && !blocked && <Start concentration={concentration} casting={casting} control={control} context={context} />}
        </>
      )}
    </section>
  )
}

/** The spell held, how long it can last, and letting it go. */
function Held({ spell, control, context }) {
  const { t, entry, names, systemId } = context
  const held = entry(spell.key)
  return (
    <div className="mt-0.5 flex items-center justify-between gap-1">
      <div className="min-w-0">
        <p className="text-body font-semibold text-fg wrap-break-word">
          <EntryLink systemId={systemId} entry={held} />
        </p>
        <p className="text-caption text-fg-muted">
          {[
            spell.level > 0 && t('characters.concentration.atLevel', { level: spell.level }),
            spell.duration && t(`characters.concentration.duration.${spell.duration.unit}`, { count: spell.duration.count }),
            spell.extended && names[EXTENDED_SPELL]?.name,
          ]
            .filter(Boolean)
            .join(' · ')}
        </p>
      </div>
      <Button size="sm" variant="secondary" aria-label={t('characters.concentration.endSpell', { name: held.name })} onClick={() => control.act('end-concentration')}>
        {t('characters.concentration.end')}
      </Button>
    </div>
  )
}

/** The save damage asks for: rolled here, or as it went at the table. */
function Save({ spell, save, control, t, names }) {
  const [advantage, setAdvantage] = useState(save.advantage !== null)
  const more = spell.saves.length - 1
  const send = (outcome) => control.act('concentration-save', { outcome, advantage })
  return (
    <div role="group" aria-labelledby="concentration-save" className="mt-1 rounded-md border border-accent/60 bg-accent/10 p-1.5">
      <h4 id="concentration-save" className="text-label text-fg-strong tabular-nums">
        {t('characters.concentration.saveTitle', { dc: spell.saves[0] })}
      </h4>
      <p className="mt-0.5 text-body-sm text-fg tabular-nums">
        {t('characters.concentration.saveBody', { name: names[spell.key]?.name ?? spell.key, modifier: signed(save.modifier) })}
      </p>
      <label className="mt-0.5 flex cursor-pointer items-center gap-1 py-0.5 text-body-sm text-fg">
        <input type="checkbox" checked={advantage} onChange={(event) => setAdvantage(event.target.checked)} className="size-2 shrink-0 accent-(--tg-accent)" />
        {save.advantage ? t('characters.concentration.advantageFrom', { name: names[save.advantage]?.name ?? '' }) : t('characters.concentration.advantage')}
      </label>
      <div className="mt-0.5 flex flex-wrap gap-1">
        <Button size="sm" onClick={() => send('roll')}>
          {t('characters.concentration.roll')}
        </Button>
        <Button size="sm" variant="secondary" onClick={() => send('success')}>
          {t('characters.concentration.kept')}
        </Button>
        <Button size="sm" variant="secondary" onClick={() => send('failure')}>
          {t('characters.concentration.lost')}
        </Button>
      </div>
      {more > 0 && <p className="mt-1 text-caption text-fg-muted">{t('characters.concentration.moreSaves', { count: more })}</p>}
    </div>
  )
}

/** Pick a spell and start concentrating: one of the character's own, or any other. */
function Start({ concentration, casting, control, context }) {
  const { t, names } = context
  const { locale } = useLocale()
  const [picked, setPicked] = useState('')
  const [other, setOther] = useState('')
  const [extended, setExtended] = useState(false)
  const held = concentration.spell?.key
  const name = (key) => names[key]?.name ?? key
  const own = concentration.options.filter((key) => key !== held).sort((a, b) => name(a).localeCompare(name(b), locale))
  const key = picked === OTHER ? other : picked

  async function start() {
    if (await control.act('concentrate', { spell: key, extended })) {
      setPicked('')
      setOther('')
      setExtended(false)
    }
  }

  return (
    <div className="mt-1 grid gap-1">
      <div className="flex items-end gap-1">
        <div className="min-w-0 flex-1">
          <Field id="concentrate-on" label={t(held ? 'characters.concentration.startAnother' : 'characters.concentration.start')}>
            <select id="concentrate-on" value={picked} onChange={(event) => setPicked(event.target.value)} className="field">
              <option value="">{t('characters.abilities.pick')}</option>
              {own.map((one) => (
                <option key={one} value={one}>
                  {name(one)}
                </option>
              ))}
              <option value={OTHER}>{t('characters.concentration.other')}</option>
            </select>
          </Field>
        </div>
        <Button size="sm" variant="secondary" disabled={!key} onClick={start}>
          {t('characters.concentration.begin')}
        </Button>
      </div>
      {picked === OTHER && <OtherSpell value={other} onChange={setOther} skip={[...concentration.options, held]} context={context} />}
      {concentration.can_extend && key && (
        <label className="flex cursor-pointer items-start gap-1 text-body-sm text-fg">
          <input type="checkbox" checked={extended} onChange={(event) => setExtended(event.target.checked)} className="mt-px size-2 shrink-0 accent-(--tg-accent)" />
          {t('characters.concentration.extend', { name: name(EXTENDED_SPELL) })}
        </label>
      )}
      {key && (held || casting[key]?.level > 0) && (
        <p className="text-caption text-fg-muted">
          {[held && t('characters.concentration.replaces', { name: name(held) }), casting[key]?.level > 0 && t('characters.concentration.startHint')].filter(Boolean).join(' ')}
        </p>
      )}
    </div>
  )
}

/** Every other spell that needs Concentration, for one cast from a scroll or an item. Loaded when asked for. */
function OtherSpell({ value, onChange, skip, context }) {
  const { t, systemId } = context
  const { locale } = useLocale()
  const list = useCachedApi(`/systems/${systemId}/entries?kind=spell`)
  if (list.status === 'error') {
    return (
      <div role="alert">
        <p className="text-body-sm text-fg">{t('compendium.loadError')}</p>
        <Button variant="secondary" size="sm" onClick={list.reload} className="mt-1">
          {t('common.tryAgain')}
        </Button>
      </div>
    )
  }
  const spells = (list.data ?? [])
    .filter((entry) => entry.data?.concentration && !skip.includes(entry.key))
    .sort((a, b) => a.name.localeCompare(b.name, locale))
  return (
    <Field id="concentrate-other" label={t('characters.concentration.otherSpell')}>
      <select id="concentrate-other" value={value} disabled={list.status === 'loading'} onChange={(event) => onChange(event.target.value)} className="field">
        <option value="">{t(list.status === 'loading' ? 'compendium.loading' : 'characters.abilities.pick')}</option>
        {spells.map((entry) => (
          <option key={entry.key} value={entry.key}>
            {entry.name}
          </option>
        ))}
      </select>
    </Field>
  )
}

/** How the save went, or why the spell ended on its own. */
function resultMessage(result, names, t) {
  if (result?.kind === 'concentration-ended') {
    return t(`characters.concentration.ended.${result.reason}`, { name: result.name })
  }
  if (result?.kind !== 'concentration-save') {
    return ''
  }
  const [a, b] = result.rolls
  const outcome = t(result.kept ? 'characters.concentration.saveKept' : 'characters.concentration.saveLost', {
    roll: b === undefined ? a : t('characters.concentration.twoDice', { a, b, best: Math.max(a, b) }),
    modifier: signed(result.modifier),
    total: result.total,
    dc: result.dc,
    name: result.name,
  })
  return [rerolledNote(result, names, t), outcome].filter(Boolean).join(' ')
}
