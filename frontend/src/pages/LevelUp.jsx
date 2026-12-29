import { useState } from 'react'
import { AnimatePresence } from 'motion/react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import AppShell from '../components/AppShell'
import ConfirmDialog from '../components/ConfirmDialog'
import { ChoiceCard, ChoiceGrid, FieldError } from '../components/CharacterParts'
import { EntryLinks } from '../components/CompendiumParts'
import { Alert, Button, ButtonLink, Card, Field, Plaque, SectionTitle, Stagger } from '../components/ui'
import { useAuth } from '../context/AuthContext'
import { useLocale } from '../i18n/LocaleContext'
import { ApiError } from '../lib/api'
import { characterPath, increaseOf, isStyleOption, modifier, resourceValue, signed, splitName } from '../lib/characters'
import { useDistance } from '../lib/compendium'
import { useApi } from '../lib/useApi'
import { useTitle } from '../lib/useTitle'

// The fields a server error can name, in the order they appear.
const FIELDS = ['hit_points', 'subclass', 'feat', 'increase', 'feat_skills', 'fighting_style']

// Feats whose own choices (Magic Initiate's spells) aren't made here yet.
const CHOICES_LATER = ['feat.magic-initiate']

/**
 * Taking the level the game master granted: what it brings, then its choices (hit points, and at
 * some levels a subclass, a feat or a fighting style). The server checks them and rolls the die.
 */
export default function LevelUp() {
  const { id, characterId } = useParams()
  const { t } = useLocale()
  const result = useApi(`/tables/${id}/characters/${characterId}/level-up`)
  useTitle(t('characters.levelUp.title'))
  const sheetPath = characterPath(id, characterId)

  return (
    <AppShell busy={result.status === 'loading'}>
      <Link to={sheetPath} className="mb-2 inline-block rounded-sm text-body-sm text-link underline hover:text-fg-strong">
        {t('characters.levelUp.backToSheet')}
      </Link>
      {result.status === 'ready' ? (
        <LevelUpForm options={result.data} tableId={id} characterId={characterId} />
      ) : (
        <Unavailable result={result} sheetPath={sheetPath} />
      )}
    </AppShell>
  )
}

function LevelUpForm({ options, tableId, characterId }) {
  const { t } = useLocale()
  const { authFetch } = useAuth()
  const navigate = useNavigate()
  const names = options.names
  const entry = (key) => key && { key, name: names[key]?.name ?? key, missing: !names[key] }
  const abilityName = (ability) => names[`ability.${ability}`]?.name ?? ability.toUpperCase()
  const context = { t, names, entry, abilityName, systemId: options.system_id }

  const [choices, setChoices] = useState({
    hit_points: null,
    subclass: options.subclass?.options.length === 1 ? options.subclass.options[0].key : null,
    feat: null,
    increase: { split: null, first: null, second: null },
    feat_skills: [],
    fighting_style: null,
  })
  const [errors, setErrors] = useState({})
  const [confirming, setConfirming] = useState(false)
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState('')
  const update = (changes) => {
    setChoices((previous) => ({ ...previous, ...changes }))
    setErrors((previous) => {
      const next = { ...previous }
      Object.keys(changes).forEach((field) => delete next[field])
      return next
    })
  }

  const feat = options.feat?.options.find((option) => option.key === choices.feat) ?? null
  const increase = feat?.increase ? increaseOf(choices.increase) : {}
  // A feature can raise Constitution too (Primal Champion).
  const ownCon = (options.changes.abilities.con?.[1] ?? options.abilities.con) + (increase.con ?? 0)
  // A magic item can add to the score, up to 20, or keep it at least so high.
  const conItems = options.hit_points.con_items
  const conAfter = modifier(Math.max(ownCon, Math.min(20, ownCon + conItems.raise), conItems.least))

  /** What's still missing, by field, so the player hears it before anything is sent. */
  function missing() {
    const found = {}
    if (!choices.hit_points) found.hit_points = t('characters.levelUp.errors.hitPoints')
    if (options.subclass && !choices.subclass) found.subclass = t('characters.levelUp.errors.subclass')
    if (options.feat && !feat) found.feat = t('characters.levelUp.errors.feat')
    if (feat?.increase) {
      const amounts = Object.values(increase).sort().reverse().join('-')
      if (!feat.increase.splits.some((split) => splitName(split) === amounts)) {
        found.increase = t('characters.levelUp.errors.increase')
      }
    }
    if (feat?.skills > 0 && choices.feat_skills.length !== feat.skills) {
      found.feat_skills = t('characters.levelUp.errors.skills', { count: feat.skills })
    }
    if (options.fighting_style && !choices.fighting_style) found.fighting_style = t('characters.levelUp.errors.fightingStyle')
    return found
  }

  function review(event) {
    event.preventDefault()
    const found = missing()
    setErrors(found)
    setProblem(Object.keys(found).length > 0 ? t('characters.levelUp.fixErrors') : '')
    if (Object.keys(found).length === 0) {
      setConfirming(true)
    }
  }

  async function take() {
    setBusy(true)
    try {
      const body = {
        hit_points: choices.hit_points,
        subclass: options.subclass ? choices.subclass : null,
        feat: options.feat ? choices.feat : null,
        increase: feat?.increase ? increase : null,
        feat_skills: feat?.skills > 0 ? choices.feat_skills : null,
        fighting_style: options.fighting_style ? choices.fighting_style : null,
      }
      const taken = await authFetch(`/tables/${tableId}/characters/${characterId}/level-up`, { method: 'POST', body: JSON.stringify(body) })
      navigate(characterPath(tableId, characterId), { state: { levelUp: taken.level_up } })
    } catch (error) {
      setBusy(false)
      setConfirming(false)
      if (error instanceof ApiError && error.status === 422) {
        const found = Object.fromEntries(FIELDS.filter((field) => error.data?.errors?.[field]).map((field) => [field, error.data.errors[field][0]]))
        setErrors(found)
        setProblem(t('characters.levelUp.fixErrors'))
      } else if (error instanceof ApiError && error.status === 409) {
        setProblem(error.message)
      } else {
        setProblem(t('common.serverRetry'))
      }
    }
  }

  return (
    <form onSubmit={review} noValidate>
      <Stagger className="grid grid-cols-1 gap-3">
        <Card glass aria-labelledby="level-up-title">
          <Plaque>{t('characters.levelUp.title')}</Plaque>
          <p className="rubric pt-1">
            {[names[options.class]?.name, names[options.current_subclass]?.name].filter(Boolean).join(' · ')}
          </p>
          <h1 id="level-up-title" className="mt-0.5 text-h1 text-relic wrap-break-word">
            {t('characters.levelUp.heading', { name: options.name, level: options.level })}
          </h1>
          <p className="mt-1 max-w-prose text-body text-fg">{t('characters.levelUp.intro')}</p>
        </Card>

        <GainsCard options={options} context={context} />

        <Card aria-labelledby="hp-title">
          <SectionTitle id="hp-title">{t('characters.levelUp.hp.title')}</SectionTitle>
          <p className="mt-0.5 mb-1.5 text-body-sm text-fg-muted">
            {t('characters.levelUp.hp.intro', { con: signed(conAfter), die: options.hit_points.die })}
          </p>
          <ChoiceGrid legend={t('characters.levelUp.hp.title')} error={errors.hit_points} errorId="hp-error">
            <ChoiceCard
              name="hit-points"
              value="fixed"
              checked={choices.hit_points === 'fixed'}
              onChange={() => update({ hit_points: 'fixed' })}
              title={t('characters.levelUp.hp.fixed', { value: options.hit_points.fixed })}
              meta={t('characters.levelUp.hp.fixedGain', { gain: Math.max(1, options.hit_points.fixed + conAfter) + options.hit_points.bonus })}
            />
            <ChoiceCard
              name="hit-points"
              value="roll"
              checked={choices.hit_points === 'roll'}
              onChange={() => update({ hit_points: 'roll' })}
              title={t('characters.levelUp.hp.roll', { die: options.hit_points.die })}
              meta={t('characters.levelUp.hp.rollGain', {
                low: Math.max(1, 1 + conAfter) + options.hit_points.bonus,
                high: Math.max(1, options.hit_points.die + conAfter) + options.hit_points.bonus,
              })}
            />
          </ChoiceGrid>
        </Card>

        {options.subclass && <SubclassCard options={options} choices={choices} update={update} error={errors.subclass} context={context} />}

        {options.feat && (
          <FeatCard options={options} feat={feat} choices={choices} update={update} errors={errors} context={context} />
        )}

        {options.fighting_style && (
          <Card aria-labelledby="style-title">
            <SectionTitle id="style-title">{t('characters.levelUp.fightingStyle')}</SectionTitle>
            <p className="mt-0.5 mb-1.5 text-body-sm text-fg-muted">
              {t('characters.levelUp.fightingStyleIntro', { feature: names[options.fighting_style.from]?.name ?? '' })}
            </p>
            <ChoiceGrid legend={t('characters.levelUp.fightingStyle')} error={errors.fighting_style} errorId="style-error">
              {options.fighting_style.options.map((key) => (
                <ChoiceCard
                  key={key}
                  name="fighting-style"
                  value={key}
                  checked={choices.fighting_style === key}
                  onChange={() => update({ fighting_style: key })}
                  title={isStyleOption(key) ? t(`characters.spells.styles.${key}.name`) : (names[key]?.name ?? key)}
                  meta={isStyleOption(key) && t(`characters.spells.styles.${key}.meta`)}
                  systemId={options.system_id}
                  // It has no page of its own: the feature's says what it gives.
                  entryKey={isStyleOption(key) ? options.fighting_style.from : key}
                />
              ))}
            </ChoiceGrid>
          </Card>
        )}

        <Card aria-labelledby="take-title">
          <SectionTitle id="take-title">{t('characters.levelUp.confirmTitle', { level: options.level })}</SectionTitle>
          <p className="mt-0.5 max-w-prose text-body-sm text-fg-muted">{t('characters.levelUp.final')}</p>
          <AnimatePresence>{problem && <div className="mt-1.5"><Alert>{problem}</Alert></div>}</AnimatePresence>
          <div className="mt-2 flex flex-wrap gap-1">
            <Button type="submit">{t('characters.levelUp.take', { level: options.level })}</Button>
            <ButtonLink to={characterPath(tableId, characterId)} variant="secondary">
              {t('common.cancel')}
            </ButtonLink>
          </div>
        </Card>
      </Stagger>

      <ConfirmDialog
        open={confirming}
        title={t('characters.levelUp.confirmTitle', { level: options.level })}
        confirmLabel={t('characters.levelUp.take', { level: options.level })}
        busyLabel={t('characters.levelUp.taking')}
        busy={busy}
        onConfirm={take}
        onCancel={() => setConfirming(false)}
      >
        {t(choices.hit_points === 'roll' ? 'characters.levelUp.confirmRoll' : 'characters.levelUp.confirmFixed', {
          die: options.hit_points.die,
        })}
      </ConfirmDialog>
    </form>
  )
}

/** What the level brings without a choice: new features, and the numbers that go up. */
function GainsCard({ options, context }) {
  const { t, names, entry, systemId } = context
  const distance = useDistance()
  const changes = options.changes
  const [before, after] = changes.resources
  const slots = (list) => Object.entries(list ?? {}).map(([level, count]) => t('characters.sheet.slotLevel', { level, count })).join(' · ') || '—'

  const speciesSpells = options.species_spells ?? []
  const rows = [
    // A lineage's spell for this level, always prepared from now on.
    speciesSpells.length > 0 && {
      label: t('characters.levelUp.speciesSpell'),
      value: <EntryLinks systemId={systemId} entries={speciesSpells.map(entry)} />,
    },
    changes.proficiency_bonus[0] !== changes.proficiency_bonus[1] && {
      label: t('characters.sheet.proficiencyBonus'),
      value: `${signed(changes.proficiency_bonus[0])} → ${signed(changes.proficiency_bonus[1])}`,
    },
    // Scores a feature raises on its own (Primal Champion, Body and Mind).
    ...Object.entries(changes.abilities).map(([ability, scores]) => ({
      label: names[`ability.${ability}`]?.name ?? ability.toUpperCase(),
      value: `${scores[0]} → ${scores[1]}`,
    })),
    ...['cantrips', 'prepared'].map(
      (field) =>
        changes.spellcasting && changes.spellcasting[field][0] !== changes.spellcasting[field][1] && {
          label: t(`characters.sheet.${field}`),
          value: `${changes.spellcasting[field][0]} → ${changes.spellcasting[field][1]}`,
        },
    ),
    changes.spellcasting &&
      slots(changes.spellcasting.slots[0]) !== slots(changes.spellcasting.slots[1]) && {
        label: t('characters.sheet.slots'),
        value: `${slots(changes.spellcasting.slots[0])} → ${slots(changes.spellcasting.slots[1])}`,
      },
    ...Object.keys(after)
      .filter((key) => JSON.stringify(before[key]) !== JSON.stringify(after[key]))
      .map((key) => ({
        label: t(`characters.resources.${key}`),
        value: before[key] === undefined ? resourceValue(key, after[key], distance) : `${resourceValue(key, before[key], distance)} → ${resourceValue(key, after[key], distance)}`,
      })),
  ].filter(Boolean)

  return (
    <Card aria-labelledby="gains-title">
      <SectionTitle id="gains-title">{t('characters.levelUp.gains', { level: options.level })}</SectionTitle>
      {options.features.length > 0 ? (
        <p className="mt-1 text-body text-fg">
          <EntryLinks systemId={systemId} entries={options.features.map((feature) => entry(feature.key))} />
        </p>
      ) : (
        !options.subclass && !options.feat && !options.fighting_style && speciesSpells.length === 0 && <p className="mt-1 text-body text-fg-muted">{t('characters.levelUp.noFeatures')}</p>
      )}
      {rows.length > 0 && (
        <dl className="mt-1.5 grid grid-cols-1 gap-x-2 gap-y-1 sm:grid-cols-[minmax(0,12rem)_minmax(0,1fr)]">
          {rows.map((row) => (
            <div key={row.label} className="contents">
              <dt className="text-label text-fg-muted">{row.label}</dt>
              <dd className="min-w-0 text-body text-fg tabular-nums">{row.value}</dd>
            </div>
          ))}
        </dl>
      )}
      {changes.spellcasting && <p className="mt-1 text-caption text-fg-muted">{t('characters.levelUp.spellsAfter')}</p>}
    </Card>
  )
}

function SubclassCard({ options, choices, update, error, context }) {
  const { t, names, entry, systemId } = context
  return (
    <Card aria-labelledby="subclass-title">
      <SectionTitle id="subclass-title">{t('characters.levelUp.subclass')}</SectionTitle>
      <p className="mt-0.5 mb-1.5 text-body-sm text-fg-muted">{t('characters.levelUp.subclassIntro')}</p>
      <ChoiceGrid legend={t('characters.levelUp.subclass')} error={error} errorId="subclass-error">
        {options.subclass.options.map((option) => (
          <ChoiceCard
            key={option.key}
            name="subclass"
            value={option.key}
            checked={choices.subclass === option.key}
            onChange={() => update({ subclass: option.key })}
            title={names[option.key]?.name ?? option.key}
            systemId={systemId}
            entryKey={option.key}
          >
            {option.features.length > 0 && (
              <span className="mt-0.5 block text-body-sm text-fg">
                {t('characters.levelUp.subclassGives')} <EntryLinks systemId={systemId} entries={option.features.map(entry)} />
              </span>
            )}
          </ChoiceCard>
        ))}
      </ChoiceGrid>
    </Card>
  )
}

/** The feat at Ability Score Improvement or Epic Boon, grouped by type, then what it asks for. */
function FeatCard({ options, feat, choices, update, errors, context }) {
  const { t, names, systemId } = context
  // In the server's order: the boons first when they're open, then general, origin, fighting style.
  const types = [...new Set(options.feat.options.map((option) => option.type))]

  function pick(option) {
    const split = option.increase ? splitName(option.increase.splits[0]) : null
    update({ feat: option.key, increase: { split, first: null, second: null }, feat_skills: [] })
  }

  return (
    <Card aria-labelledby="feat-title">
      <SectionTitle id="feat-title">{t('characters.levelUp.feat')}</SectionTitle>
      <p className="mt-0.5 mb-1.5 text-body-sm text-fg-muted">
        {t('characters.levelUp.featIntro', { asi: names['feat.ability-score-improvement']?.name ?? '' })}
      </p>
      <fieldset aria-describedby={errors.feat ? 'feat-error' : undefined}>
        <legend className="sr-only">{t('characters.levelUp.feat')}</legend>
        <div className="grid gap-2">
          {types.map((type) => (
            <section key={type} aria-labelledby={`feat-type-${type}`}>
              <h3 id={`feat-type-${type}`} className="rubric mb-1 border-b border-line-soft pb-0.5">
                {t(`compendium.feat.groups.${type}`)}
              </h3>
              <div className="grid grid-cols-1 gap-1 sm:grid-cols-2">
                {options.feat.options
                  .filter((option) => option.type === type)
                  .map((option) => (
                    <ChoiceCard
                      key={option.key}
                      name="feat"
                      value={option.key}
                      checked={choices.feat === option.key}
                      onChange={() => pick(option)}
                      title={names[option.key]?.name ?? option.key}
                      meta={option.repeatable ? t('compendium.feat.repeatable') : null}
                      systemId={systemId}
                      entryKey={option.key}
                    />
                  ))}
              </div>
            </section>
          ))}
        </div>
        <FieldError id="feat-error" error={errors.feat} />
      </fieldset>

      {feat?.increase && (
        <IncreasePicker
          rule={feat.increase}
          value={choices.increase}
          onChange={(increase) => update({ increase })}
          scores={options.abilities}
          error={errors.increase}
          context={context}
        />
      )}
      {feat?.skills > 0 && (
        <SkillPicker
          count={feat.skills}
          skills={options.skills}
          value={choices.feat_skills}
          onChange={(feat_skills) => update({ feat_skills })}
          error={errors.feat_skills}
          context={context}
        />
      )}
      {feat && CHOICES_LATER.includes(feat.key) && (
        <p className="mt-1.5 text-caption text-fg-muted">{t('characters.levelUp.featChoicesLater')}</p>
      )}
    </Card>
  )
}

/** How the feat raises scores: +2 to one or +1 to two, or a single +1, never past its cap. */
function IncreasePicker({ rule, value, onChange, scores, error, context }) {
  const { t, abilityName } = context
  const amount = value.split === '2' ? 2 : 1
  const selects = value.split === '1-1' ? ['first', 'second'] : ['first']
  const increase = increaseOf(value)

  return (
    <fieldset className="mt-2 border-t border-line-soft pt-1.5" aria-describedby={error ? 'increase-error' : undefined}>
      <legend className="text-label text-fg">{t('characters.levelUp.increase')}</legend>
      <p className="mb-1 text-caption text-fg-muted">{t('characters.levelUp.increaseHint', { max: rule.max })}</p>
      {rule.splits.length > 1 && (
        <div className="mb-1 flex flex-wrap gap-1">
          {rule.splits.map((split) => {
            const name = splitName(split)
            return (
              <label key={name} className="flex cursor-pointer items-center gap-1 rounded-md border border-line bg-sunken px-1.5 py-1 has-checked:border-accent">
                <input
                  type="radio"
                  name="increase-split"
                  checked={value.split === name}
                  onChange={() => onChange({ split: name, first: null, second: null })}
                  className="size-2 accent-(--tg-accent)"
                />
                <span className="text-body text-fg-strong">{t(`characters.levelUp.splits.${name}`)}</span>
              </label>
            )
          })}
        </div>
      )}
      <div className="grid grid-cols-1 gap-1 sm:grid-cols-2">
        {selects.map((field) => (
          <Field key={field} id={`increase-${field}`} label={t('characters.abilities.bonusTo', { amount: `+${amount}` })}>
            <select
              id={`increase-${field}`}
              value={value[field] ?? ''}
              onChange={(event) => onChange({ ...value, [field]: event.target.value || null })}
              className="field"
            >
              <option value="">{t('characters.abilities.pick')}</option>
              {rule.from.map((ability) => (
                <option
                  key={ability}
                  value={ability}
                  disabled={scores[ability] + amount > rule.max || value[field === 'first' ? 'second' : 'first'] === ability}
                >
                  {t('characters.levelUp.abilityScore', { ability: abilityName(ability), score: scores[ability] })}
                </option>
              ))}
            </select>
          </Field>
        ))}
      </div>
      {Object.keys(increase).length > 0 && (
        <p className="mt-1 text-body-sm text-fg tabular-nums">
          {Object.entries(increase)
            .map(([ability, plus]) => `${abilityName(ability)} ${scores[ability]} → ${scores[ability] + plus}`)
            .join(' · ')}
        </p>
      )}
      <FieldError id="increase-error" error={error} />
    </fieldset>
  )
}

/** Skills for a feat like Skilled: any the character isn't proficient in yet. */
function SkillPicker({ count, skills, value, onChange, error, context }) {
  const { t, names } = context
  const { locale } = useLocale()
  const sorted = [...skills].sort((a, b) => (names[a.key]?.name ?? a.key).localeCompare(names[b.key]?.name ?? b.key, locale))
  const toggle = (key) => onChange(value.includes(key) ? value.filter((skill) => skill !== key) : [...value, key])

  return (
    <fieldset className="mt-2 border-t border-line-soft pt-1.5" aria-describedby={error ? 'skills-error' : undefined}>
      <legend className="text-label text-fg">{t('characters.levelUp.featSkills', { count })}</legend>
      <p className="mb-1 text-caption text-fg-muted" aria-live="polite">
        {t('characters.levelUp.featSkillsCount', { picked: value.length, count })}
      </p>
      <div className="grid grid-cols-1 gap-0.5 sm:grid-cols-2">
        {sorted.map((skill) => (
          <label
            key={skill.key}
            className={`flex items-center gap-1 rounded-md px-1 py-0.5 ${skill.proficient ? 'text-fg-muted' : 'cursor-pointer text-fg hover:bg-sunken'}`}
          >
            <input
              type="checkbox"
              checked={skill.proficient || value.includes(skill.key)}
              disabled={skill.proficient || (!value.includes(skill.key) && value.length >= count)}
              onChange={() => toggle(skill.key)}
              className="size-2 accent-(--tg-accent)"
            />
            <span className="text-body">
              {names[skill.key]?.name ?? skill.key}
              {skill.proficient && <span className="text-caption"> {t('characters.levelUp.known')}</span>}
            </span>
          </label>
        ))}
      </div>
      <FieldError id="skills-error" error={error} />
    </fieldset>
  )
}

function Unavailable({ result, sheetPath }) {
  const { t } = useLocale()
  if (result.status === 'loading') {
    return (
      <Card glass role="status" className="text-fg-muted">
        <p className="text-body">{t('characters.levelUp.loading')}</p>
      </Card>
    )
  }
  const status = result.error instanceof ApiError ? result.error.status : 0
  const key = { 404: 'missing', 403: 'notYours', 409: 'noLevel' }[status] ?? 'error'
  return (
    <Card glass aria-labelledby="level-up-problem">
      <h1 id="level-up-problem" className="text-h2 text-fg-strong">
        {t(`characters.levelUp.unavailable.${key}Title`)}
      </h1>
      <p className="mt-1 text-body text-fg">{key === 'error' ? t('common.serverDown') : t(`characters.levelUp.unavailable.${key}Body`)}</p>
      <div className="mt-2 flex flex-wrap gap-1">
        {key === 'error' && (
          <Button variant="secondary" size="sm" onClick={result.reload}>
            {t('common.tryAgain')}
          </Button>
        )}
        <ButtonLink to={sheetPath} variant="secondary" size="sm">
          {t('characters.levelUp.backToSheetShort')}
        </ButtonLink>
      </div>
    </Card>
  )
}
