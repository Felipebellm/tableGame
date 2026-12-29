import { useState } from 'react'
import { useLocale } from '../i18n/LocaleContext'
import { rerolledNote, signed } from '../lib/characters'
import { useDistance } from '../lib/compendium'
import { EntryLink } from './CompendiumParts'
import Concentration from './Concentration'
import ConfirmDialog from './ConfirmDialog'
import { Button, Card, Field, SectionTitle, Spinner } from './ui'

// The parts of the sheet that change during a session. Both its player and the game master use
// them; every press is one small action the server applies (see lib/useSheetActions.js).

const MAX_EXHAUSTION = 6

const EXHAUSTION = 'condition.exhaustion'

/** Up to this many uses show as marks to count; more, as a number with an amount to type. */
const MAX_MARKS = 6

/**
 * Hit points and what threatens them: damage, healing, death saves, the spell being concentrated
 * on, conditions, Exhaustion, and the rests that mend them.
 */
export function VitalsCard({ play, control, context }) {
  const { t, names } = context
  return (
    <Card aria-labelledby="vitals-title" aria-busy={control.busy !== null}>
      <div className="flex items-center justify-between gap-1">
        <SectionTitle id="vitals-title">{t('characters.play.title')}</SectionTitle>
        {control.busy && <Spinner className="text-fg-muted" />}
      </div>
      <div className="mt-1.5 grid grid-cols-1 gap-3 lg:grid-cols-2">
        <div>
          <HitPoints play={play} control={control} names={names} t={t} />
          <Concentration concentration={play.concentration} casting={play.casting} control={control} context={context} />
        </div>
        <Conditions play={play} control={control} context={context} />
      </div>
      <Rests play={play} control={control} context={context} />
      <Feedback control={control} names={names} t={t} />
    </Card>
  )
}

/** Spell slots and features with limited uses, each with what is left. */
export function UsesCard({ play, control, context }) {
  const { t, entry, systemId } = context
  if (play.slots.length + play.uses.length === 0) {
    return null
  }

  // When the uses come back: all or some on a Short Rest, or only on a Long one.
  const back = (short) => {
    if (short === true || short === 'all') return t('characters.play.backShort')
    return short ? t('characters.play.backSome', { count: short }) : t('characters.play.backLong')
  }
  const useRow = (use) => {
    const name = use.resource ? t(`characters.resources.${use.resource}`) : entry(use.key).name
    return (
      <CounterRow
        key={use.id}
        name={name}
        title={<EntryLink systemId={systemId} entry={{ ...entry(use.key), name }} />}
        note={back(use.short)}
        left={use.left}
        max={use.max}
        onChange={(change) => control.act('use', { use: use.id, change })}
        t={t}
      />
    )
  }
  const groups = [
    {
      id: 'slots',
      title: t('characters.sheet.slots'),
      rows: play.slots.map((slot) => (
        <CounterRow
          key={slot.level}
          name={t('characters.play.slotName', { level: slot.level })}
          title={t('characters.sheet.levelN', { level: slot.level })}
          note={back(slot.short)}
          left={slot.left}
          max={slot.max}
          onChange={(change) => control.act('slot', { level: slot.level, change })}
          t={t}
        />
      )),
    },
    { id: 'features', title: t('characters.play.features'), rows: play.uses.filter((use) => use.kind === 'feature').map(useRow) },
    { id: 'spells', title: t('characters.play.freeSpells'), rows: play.uses.filter((use) => use.kind === 'spell').map(useRow) },
  ].filter((group) => group.rows.length > 0)

  return (
    <Card aria-labelledby="uses-title" aria-busy={control.busy !== null}>
      <div className="flex items-center justify-between gap-1">
        <SectionTitle id="uses-title">{t('characters.play.usesTitle')}</SectionTitle>
        {control.busy && <Spinner className="text-fg-muted" />}
      </div>
      <div className={`mt-1.5 grid grid-cols-1 gap-x-3 gap-y-2 ${groups.length > 1 ? 'lg:grid-cols-2' : ''}`}>
        {groups.map((group) => (
          <section key={group.id} aria-labelledby={`uses-${group.id}`}>
            <h3 id={`uses-${group.id}`} className="rubric border-b border-line-soft pb-0.5">
              {group.title}
            </h3>
            <ul className="divide-y divide-line-soft">{group.rows}</ul>
          </section>
        ))}
      </div>
    </Card>
  )
}

/* ---------- hit points ---------- */

function HitPoints({ play, control, names, t }) {
  const { current, temporary } = play.hit_points
  const [amount, setAmount] = useState('')
  const [critical, setCritical] = useState(false)
  const value = Number.parseInt(amount, 10)
  const ready = Number.isInteger(value) && value >= 0
  const dead = play.state === 'dead'

  async function send(action, input = {}) {
    if (await control.act(action, { amount: value, ...input })) {
      setAmount('')
      setCritical(false)
    }
  }

  return (
    <div>
      <HitPointBar hitPoints={play.hit_points} state={play.state} t={t} large />
      {!dead && (
        <div role="group" aria-label={t('characters.play.changeHitPoints')} className="mt-1.5">
          <div className="flex flex-wrap items-end gap-1">
            <div className="w-10">
              <Field id="hp-amount" label={t('characters.play.amount')}>
                <input
                  id="hp-amount"
                  type="number"
                  inputMode="numeric"
                  min="0"
                  max="9999"
                  autoComplete="off"
                  value={amount}
                  onChange={(event) => setAmount(event.target.value)}
                  className="field tabular-nums"
                />
              </Field>
            </div>
            <Button variant="danger" size="sm" disabled={!ready || value === 0} onClick={() => send('damage', { critical: current === 0 && critical })}>
              {t('characters.play.damage')}
            </Button>
            <Button variant="secondary" size="sm" disabled={!ready || value === 0} onClick={() => send('heal')}>
              {t('characters.play.heal')}
            </Button>
            <Button variant="secondary" size="sm" disabled={!ready} onClick={() => send('temporary')}>
              {t('characters.play.setTemporary')}
            </Button>
          </div>
          {temporary > 0 && <p className="mt-0.5 text-caption text-fg-muted">{t('characters.play.temporaryHint')}</p>}
          {current === 0 && (
            <label className="mt-1 inline-flex cursor-pointer items-center gap-1 text-body-sm text-fg">
              <input type="checkbox" checked={critical} onChange={(event) => setCritical(event.target.checked)} className="size-2 accent-(--tg-accent)" />
              {t('characters.play.critical')}
            </label>
          )}
        </div>
      )}
      {play.state === 'down' && <DeathSaves saves={play.death_saves} defying={names[play.defy_death]?.name} control={control} t={t} />}
      {play.state === 'stable' && <p className="mt-1.5 max-w-prose text-body-sm text-fg">{t('characters.play.stableHint')}</p>}
      {dead && (
        <div className="mt-1.5">
          <p className="max-w-prose text-body-sm text-fg">{t('characters.play.deadHint')}</p>
          <Button variant="secondary" size="sm" className="mt-1" onClick={() => control.act('revive')}>
            {t('characters.play.revive')}
          </Button>
        </div>
      )}
    </div>
  )
}

/**
 * Hit points as numbers, a bar and a word: Bloodied at half or less, dying, stable or dead. The
 * party list uses the small one.
 */
export function HitPointBar({ hitPoints, state, t, large = false }) {
  const { current, max, temporary } = hitPoints
  const low = current * 2 <= max
  const word = state !== 'up' ? t(`characters.play.states.${state}`) : low ? t('characters.play.states.bloodied') : null
  const small = large ? 'text-body-sm' : 'text-caption'
  return (
    <span className="block">
      <span className="flex flex-wrap items-baseline gap-x-1" aria-live={large ? 'polite' : undefined}>
        <span className={`text-fg-strong tabular-nums ${large ? 'font-title text-h1' : 'text-body-sm font-semibold'}`}>
          {current}
          <span className={`text-fg-muted ${large ? 'text-h2' : 'font-normal'}`}> / {max}</span>
        </span>
        <span className={`text-fg-muted ${small}`}>{t(large ? 'characters.sheet.hitPoints' : 'characters.play.hpShort')}</span>
        {temporary > 0 && <span className={`font-semibold text-fg tabular-nums ${small}`}>{t('characters.play.temporary', { count: temporary })}</span>}
        {word && <span className={`font-semibold text-danger ${small}`}>{word}</span>}
      </span>
      <span aria-hidden="true" className={`mt-0.5 block overflow-hidden rounded-sm border border-line-soft bg-sunken ${large ? 'h-1' : 'h-0.5'}`}>
        <span
          className={`block h-full transition-[width] duration-300 motion-reduce:transition-none ${low ? 'bg-danger' : 'bg-success'}`}
          style={{ width: `${max > 0 ? (current / max) * 100 : 0}%` }}
        />
      </span>
    </span>
  )
}

/** Three successes and the character is stable, three failures and it dies. `defying`: the name of the feature that helps, if any. */
function DeathSaves({ saves, defying, control, t }) {
  const save = (outcome) => control.act('death-save', { outcome })
  return (
    <section aria-labelledby="death-saves" className="mt-1.5 rounded-md border border-danger/60 bg-danger/10 p-1.5">
      <h3 id="death-saves" className="text-label text-fg-strong">
        {t('characters.play.deathSaves')}
      </h3>
      <dl className="mt-0.5 grid grid-cols-[auto_minmax(0,1fr)] items-center gap-x-1.5 gap-y-0.5 text-body-sm text-fg">
        {['successes', 'failures'].map((kind) => (
          <div key={kind} className="contents">
            <dt>{t(`characters.play.${kind}`)}</dt>
            <dd className="flex items-center gap-1 tabular-nums">
              <Marks left={saves[kind]} max={3} tone={kind === 'failures' ? 'bg-danger border-danger' : 'bg-success border-success'} />
              {t('characters.play.of', { left: saves[kind], max: 3 })}
            </dd>
          </div>
        ))}
      </dl>
      <div className="mt-1 flex flex-wrap gap-1">
        <Button size="sm" onClick={() => save('roll')}>
          {t('characters.play.rollSave')}
        </Button>
        <Button size="sm" variant="secondary" onClick={() => save('success')}>
          {t('characters.play.success')}
        </Button>
        <Button size="sm" variant="secondary" onClick={() => save('failure')}>
          {t('characters.play.failure')}
        </Button>
        <Button size="sm" variant="secondary" onClick={() => control.act('stabilize')}>
          {t('characters.play.stabilize')}
        </Button>
      </div>
      {defying && <p className="mt-1 text-body-sm text-fg">{t('characters.play.defyDeath', { name: defying })}</p>}
      <p className="mt-1 text-caption text-fg-muted">{t('characters.play.deathHint')}</p>
    </section>
  )
}

/* ---------- conditions ---------- */

function Conditions({ play, control, context }) {
  const { t, names, entry, systemId } = context
  const { locale } = useLocale()
  const distance = useDistance()
  const [adding, setAdding] = useState('')
  const name = (key) => names[key]?.name ?? key
  const options = play.condition_options.filter((key) => !play.conditions.includes(key)).sort((a, b) => name(a).localeCompare(name(b), locale))

  async function add() {
    if (await control.act('condition', { condition: adding, on: true })) {
      setAdding('')
    }
  }

  return (
    <section aria-labelledby="conditions-title">
      <h3 id="conditions-title" className="rubric">
        {t('characters.play.conditions')}
      </h3>
      {play.conditions.length > 0 ? (
        <ul className="mt-0.5 flex flex-wrap gap-1">
          {play.conditions.map((key) => (
            <li key={key} className="flex items-stretch rounded-md border border-line bg-sunken text-body-sm">
              <span className="px-1 py-0.5">
                <EntryLink systemId={systemId} entry={entry(key)} />
              </span>
              <button
                type="button"
                onClick={() => control.act('condition', { condition: key, on: false })}
                className="min-w-4 rounded-r-md border-l border-line-soft px-1 font-semibold text-fg-muted transition-colors duration-150 hover:bg-raised hover:text-fg-strong"
              >
                <span aria-hidden="true">×</span>
                <span className="sr-only">{t('characters.play.removeCondition', { name: name(key) })}</span>
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-0.5 text-body-sm text-fg-muted">{t('characters.play.noConditions')}</p>
      )}
      <div className="mt-1 flex items-end gap-1">
        <div className="min-w-0 flex-1">
          <Field id="add-condition" label={t('characters.play.addCondition')}>
            <select id="add-condition" value={adding} onChange={(event) => setAdding(event.target.value)} className="field">
              <option value="">{t('characters.abilities.pick')}</option>
              {options.map((key) => (
                <option key={key} value={key}>
                  {name(key)}
                </option>
              ))}
            </select>
          </Field>
        </div>
        <Button size="sm" variant="secondary" disabled={!adding} onClick={add}>
          {t('characters.play.add')}
        </Button>
      </div>
      <ul className="mt-1 divide-y divide-line-soft border-t border-line-soft">
        <CounterRow
          name={name(EXHAUSTION)}
          title={<EntryLink systemId={systemId} entry={entry(EXHAUSTION)} />}
          note={
            play.exhaustion > 0 &&
            t('characters.play.exhaustionEffect', { penalty: signed(-2 * play.exhaustion), distance: distance(5 * play.exhaustion) })
          }
          left={play.exhaustion}
          max={MAX_EXHAUSTION}
          tone="bg-danger border-danger"
          onChange={(change) => control.act('exhaustion', { change })}
          t={t}
        />
        <li className="py-1">
          <label className="inline-flex cursor-pointer items-center gap-1 text-body text-fg">
            <input
              type="checkbox"
              checked={play.inspiration}
              onChange={(event) => control.act('inspiration', { on: event.target.checked })}
              className="size-2 accent-(--tg-accent)"
            />
            {t('characters.play.inspiration')}
          </label>
        </li>
      </ul>
    </section>
  )
}

/* ---------- rests ---------- */

function Rests({ play, control, context }) {
  const { t, names } = context
  const [asking, setAsking] = useState(null)
  const awake = play.state === 'up'
  const { die, left, max } = play.hit_dice
  const hurt = play.hit_points.current < play.hit_points.max
  const held = play.concentration?.spell
  const heldAfter = asking === 'long-rest' ? 'longRest' : held?.ends_on_short_rest ? 'shortRest' : 'staysOnRest'

  async function rest() {
    await control.act(asking)
    // Closed either way: an error shows on the card.
    setAsking(null)
  }

  return (
    <section aria-labelledby="rests-title" className="mt-2 border-t border-line-soft pt-1.5">
      <h3 id="rests-title" className="rubric">
        {t('characters.play.rests')}
      </h3>
      <div className="grid grid-cols-1 items-center gap-x-3 gap-y-1 lg:grid-cols-2">
        <ul>
          <CounterRow
            name={t('characters.play.hitDice')}
            title={t('characters.play.hitDiceDie', { die })}
            left={left}
            max={max}
            onChange={(change) => control.act('hit-dice', { change })}
            t={t}
          />
        </ul>
        <div className="flex flex-wrap gap-1">
          <Button size="sm" variant="secondary" disabled={!awake || !hurt || left === 0} onClick={() => control.act('roll-hit-die')}>
            {t('characters.play.rollHitDie')}
          </Button>
          <Button size="sm" variant="secondary" disabled={!awake} onClick={() => setAsking('short-rest')}>
            {t('characters.play.shortRest')}
          </Button>
          <Button size="sm" variant="secondary" disabled={!awake} onClick={() => setAsking('long-rest')}>
            {t('characters.play.longRest')}
          </Button>
        </div>
      </div>
      <ConfirmDialog
        open={asking !== null}
        variant="primary"
        title={t(asking === 'long-rest' ? 'characters.play.longRest' : 'characters.play.shortRest')}
        confirmLabel={t('characters.play.rest')}
        busyLabel={t('characters.play.resting')}
        busy={asking !== null && control.busy === asking}
        onConfirm={rest}
        onCancel={() => setAsking(null)}
      >
        <p>{t(asking === 'long-rest' ? 'characters.play.longRestBody' : 'characters.play.shortRestBody')}</p>
        {held && <p className="mt-1">{t(`characters.concentration.${heldAfter}`, { name: names[held.key]?.name ?? held.key })}</p>}
      </ConfirmDialog>
    </section>
  )
}

/** What the server rolled, or why something couldn't be done. */
function Feedback({ control, names, t }) {
  const { result, error } = control
  let message = ''
  if (result?.kind === 'hit-die') {
    message = t('characters.play.hitDieResult', { die: result.die, roll: result.roll, modifier: signed(result.modifier), count: result.gain })
  } else if (result?.kind === 'death-save') {
    const [a, b] = result.rolls
    const how = { up: result.roll === 20 ? 'twenty' : 'defied', 'two-failures': 'one' }[result.outcome] ?? result.outcome
    // A 20 or a 1 on the die counts as it is; to anything else, magic items add and Exhaustion takes.
    const changed = result.modifier !== 0 && (how === 'success' || how === 'failure')
    const outcome = t(`characters.play.${changed ? 'changedSave' : 'saveResult'}.${how}`, {
      roll: b === undefined ? a : t('characters.concentration.twoDice', { a, b, best: result.roll }),
      a,
      b,
      best: result.roll,
      modifier: signed(result.modifier),
      total: result.total,
      name: result.modifier_from.map((key) => names[key]?.name ?? '').join(', '),
    })
    message = [rerolledNote(result, names, t), outcome].filter(Boolean).join(' ')
  }
  return (
    <>
      <p role="status" className={message ? 'mt-1.5 max-w-prose rounded-md border border-accent/60 bg-accent/10 px-1 py-0.5 text-body-sm text-fg' : 'sr-only'}>
        {message}
      </p>
      {error && (
        <p role="alert" className="mt-1 text-body-sm text-danger">
          {error}
        </p>
      )}
    </>
  )
}

/* ---------- counting ---------- */

/**
 * Something that runs out: its name, what is left, and buttons to spend and get back. A pool too
 * big for marks (Lay On Hands, many Sorcery Points) also has an amount to type.
 */
function CounterRow({ name, title, note, left, max, onChange, tone, t }) {
  const [amount, setAmount] = useState('1')
  const pool = max > MAX_MARKS
  const step = pool ? Math.max(1, Number.parseInt(amount, 10) || 1) : 1
  const button =
    'inline-flex size-5.5 shrink-0 items-center justify-center rounded-md border border-line text-h3 text-fg transition-colors duration-150 hover:bg-raised hover:text-fg-strong disabled:cursor-not-allowed disabled:opacity-60'
  return (
    <li className="flex items-center gap-1 py-0.5">
      <div className="min-w-0 flex-1">
        <p className="text-body text-fg">{title}</p>
        <p className="flex flex-wrap items-center gap-x-1 text-caption text-fg-muted">
          {!pool && <Marks left={left} max={max} tone={tone} />}
          <span aria-live="polite" className="font-semibold text-fg tabular-nums">
            {t('characters.play.of', { left, max })}
          </span>
          {note && <span>{note}</span>}
        </p>
      </div>
      {pool && (
        <input
          type="number"
          inputMode="numeric"
          min="1"
          max={max}
          autoComplete="off"
          aria-label={t('characters.play.howMany', { name })}
          value={amount}
          onChange={(event) => setAmount(event.target.value)}
          className="field w-8 shrink-0 tabular-nums"
        />
      )}
      <button type="button" disabled={left === 0} onClick={() => onChange(-step)} className={button}>
        <span aria-hidden="true">−</span>
        <span className="sr-only">{t('characters.play.less', { name })}</span>
      </button>
      <button type="button" disabled={left >= max} onClick={() => onChange(step)} className={button}>
        <span aria-hidden="true">+</span>
        <span className="sr-only">{t('characters.play.more', { name })}</span>
      </button>
    </li>
  )
}

/** Small diamonds, filled for what is left. The number is always next to them. */
function Marks({ left, max, tone = 'bg-ornament border-ornament' }) {
  return (
    <span aria-hidden="true" className="inline-flex gap-0.5 px-px">
      {Array.from({ length: max }, (_, i) => (
        <span key={i} className={`size-1 rotate-45 border ${i < left ? tone : 'border-line'}`} />
      ))}
    </span>
  )
}
