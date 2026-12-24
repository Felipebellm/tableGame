import { useEffect, useMemo, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import AppShell from '../components/AppShell'
import { Rule } from '../components/Ornaments'
import { Alert, Button, ButtonLink, Card, Field, Plaque, SectionTitle, Stagger } from '../components/ui'
import { useAuth } from '../context/AuthContext'
import { useLocale } from '../i18n/LocaleContext'
import { ApiError } from '../lib/api'
import {
  ABILITIES,
  MAX_SCORE,
  POINT_BUY_BUDGET,
  POINT_BUY_COST,
  STANDARD_ARRAY,
  backgroundAbilities,
  backgroundSkills,
  bonusOf,
  characterPath,
  gearOptions,
  gearText,
  modifier,
  optionLetter,
  pointsSpent,
  signed,
  skillChoice,
} from '../lib/characters'
import { byKey, byKeys, displayName, entryPath, langTag, speciesSize, useDistance, useNames } from '../lib/compendium'
import { describedBy } from '../lib/forms'
import { useApi, useCachedApi } from '../lib/useApi'
import { useTitle } from '../lib/useTitle'

const STEPS = ['class', 'species', 'background', 'abilities', 'skills', 'equipment', 'review']

// Which step shows each field the server can reject.
const FIELD_STEP = {
  class: 'class',
  species: 'species',
  subspecies: 'species',
  size: 'species',
  background: 'background',
  ability_method: 'abilities',
  abilities: 'abilities',
  background_bonus: 'abilities',
  skills: 'skills',
  class_equipment: 'equipment',
  background_equipment: 'equipment',
  name: 'review',
}

const EMPTY_DRAFT = {
  class: null,
  species: null,
  subspecies: null,
  size: null,
  background: null,
  method: 'standard',
  // Standard array and rolled scores: ability -> index into the pool of values, so two equal
  // rolls stay two separate choices.
  assign: { standard: {}, roll: {} },
  points: Object.fromEntries(ABILITIES.map((ability) => [ability, 8])),
  roll: null,
  bonus: { pattern: '2-1', plus2: null, plus1: null },
  skills: [],
  classGear: null,
  backgroundGear: null,
  name: '',
}

/** A new level 1 character at a table, one choice per step. */
export default function NewCharacter() {
  const { id } = useParams()
  const { t } = useLocale()
  const table = useApi(`/tables/${id}`)
  useTitle(t('characters.new.title'))

  return (
    <AppShell busy={table.status === 'loading'}>
      <Link to={`/tables/${id}`} className="mb-2 inline-block rounded-sm text-body-sm text-link underline hover:text-fg-strong">
        {t('characters.backToTable', { name: table.data?.name ?? t('table.titleFallback') })}
      </Link>
      {table.status === 'ready' ? (
        <Wizard table={table.data} />
      ) : (
        <Card glass role={table.status === 'loading' ? 'status' : 'alert'}>
          <p className="text-body text-fg">{t(table.status === 'loading' ? 'table.loading' : 'characters.tableError')}</p>
        </Card>
      )}
    </AppShell>
  )
}

/** The draft survives a trip to the compendium and back (this browser tab only). */
function useDraft(tableId) {
  const storageKey = `tablegame.characterDraft.${tableId}`
  const [draft, setDraft] = useState(() => {
    try {
      return { ...EMPTY_DRAFT, ...JSON.parse(window.sessionStorage.getItem(storageKey) ?? '{}') }
    } catch {
      return EMPTY_DRAFT
    }
  })
  useEffect(() => {
    window.sessionStorage.setItem(storageKey, JSON.stringify(draft))
  }, [draft, storageKey])
  const clear = () => window.sessionStorage.removeItem(storageKey)
  return [draft, setDraft, clear]
}

function Wizard({ table }) {
  const { t } = useLocale()
  const { authFetch } = useAuth()
  const navigate = useNavigate()
  const systemId = table.system.id
  const names = useNames(systemId)
  const classes = useCachedApi(`/systems/${systemId}/entries?kind=class`)
  const species = useCachedApi(`/systems/${systemId}/entries?kind=species`)
  const backgrounds = useCachedApi(`/systems/${systemId}/entries?kind=background`)
  const abilityList = useCachedApi(`/systems/${systemId}/entries?kind=ability`)
  const [draft, setDraft, clearDraft] = useDraft(table.id)
  const [step, setStep] = useState(0)
  const [errors, setErrors] = useState({})
  const [formError, setFormError] = useState('')
  const [submitting, setSubmitting] = useState(false)

  const find = (list, key) => list.data?.find((entry) => entry.key === key) ?? null
  const classEntry = find(classes, draft.class)
  const speciesEntry = find(species, draft.species)
  const backgroundEntry = find(backgrounds, draft.background)
  // Full ability names ("Strength"); the shared lookup only has the short ones.
  const abilityNames = useMemo(
    () => Object.fromEntries((abilityList.data ?? []).map((entry) => [entry.key.slice('ability.'.length), { full: displayName(entry), short: entry.name }])),
    [abilityList.data],
  )

  const base = baseScores(draft)
  const bonus = bonusOf(draft.bonus, backgroundAbilities(backgroundEntry))
  const choice = skillChoice(classEntry)
  const update = (changes) => setDraft((previous) => ({ ...previous, ...changes }))
  const context = { t, names, draft, update, base, bonus, abilityNames, classEntry, speciesEntry, backgroundEntry, choice, systemId, errors }

  const done = {
    class: Boolean(classEntry),
    species: Boolean(speciesEntry) && (!speciesSizes(speciesEntry).length || Boolean(draft.size)) && ((speciesEntry?.data?.subspecies ?? []).length === 0 || Boolean(draft.subspecies)),
    background: Boolean(backgroundEntry),
    abilities: abilitiesReady(draft, base, bonus, backgroundEntry),
    skills: !choice || draft.skills.length === choice.choose,
    equipment:
      (gearOptions(classEntry).length === 0 || draft.classGear !== null) &&
      (gearOptions(backgroundEntry).length === 0 || draft.backgroundGear !== null),
    review: draft.name.trim().length > 0,
  }
  const current = STEPS[step]
  // A step can be opened once every step before it is done.
  const reachable = (index) => STEPS.slice(0, index).every((name) => done[name])

  function go(index) {
    setStep(index)
    setFormError('')
    window.scrollTo({ top: 0 })
  }

  async function submit() {
    setSubmitting(true)
    setFormError('')
    setErrors({})
    try {
      const character = await authFetch(`/tables/${table.id}/characters`, {
        method: 'POST',
        body: JSON.stringify({
          name: draft.name.trim(),
          class: draft.class,
          species: draft.species,
          subspecies: draft.subspecies,
          size: draft.size,
          background: draft.background,
          ability_method: draft.method,
          abilities: base,
          background_bonus: bonus,
          skills: draft.skills,
          class_equipment: draft.classGear,
          background_equipment: draft.backgroundGear,
        }),
      })
      clearDraft()
      navigate(characterPath(table.id, character.id), { replace: true })
    } catch (error) {
      setSubmitting(false)
      if (error instanceof ApiError && error.status === 422 && error.data?.errors) {
        const server = Object.fromEntries(Object.entries(error.data.errors).map(([field, messages]) => [field, messages[0]]))
        setErrors(server)
        // Back to the first step with a problem.
        const first = STEPS.findIndex((name) => Object.keys(server).some((field) => FIELD_STEP[field] === name))
        if (first >= 0 && first !== step) {
          go(first)
        }
        setFormError(t('characters.new.fixErrors'))
      } else {
        setFormError(error instanceof ApiError && error.status < 500 ? error.message : t('common.serverRetry'))
      }
    }
  }

  const loading = [classes, species, backgrounds].some((list) => list.status === 'loading')
  const failed = [classes, species, backgrounds].find((list) => list.status === 'error')

  return (
    <Stagger className="grid grid-cols-1 gap-3">
      <Card glass aria-labelledby="new-character-title">
        <Plaque>{table.name}</Plaque>
        <p className="rubric pt-1">{t('characters.new.rubric')}</p>
        <h1 id="new-character-title" className="mt-0.5 text-h1 text-relic">
          {t('characters.new.title')}
        </h1>
        <p className="mt-0.5 max-w-prose text-body-sm text-fg-muted">{t('characters.new.intro')}</p>
        <Rule className="my-1.5" />
        <StepList step={step} done={done} reachable={reachable} onGo={go} />
        <p className="mt-1 text-body-sm text-fg-muted">
          {[classEntry?.name, speciesEntry?.name, backgroundEntry?.name].filter(Boolean).join(' · ') || t('characters.new.nothingYet')}
        </p>
      </Card>

      <Card aria-labelledby="step-title">
        <SectionTitle id="step-title">{t(`characters.steps.${current}`)}</SectionTitle>
        <p className="mt-0.5 max-w-prose text-body-sm text-fg-muted">{t(`characters.stepIntro.${current}`)}</p>

        <div className="mt-2">
          {loading && (
            <p role="status" className="text-body text-fg-muted">
              {t('compendium.loading')}
            </p>
          )}
          {failed && (
            <div role="alert">
              <p className="text-body text-fg">{t('compendium.loadError')}</p>
              <Button variant="secondary" size="sm" onClick={failed.reload} className="mt-1">
                {t('common.tryAgain')}
              </Button>
            </div>
          )}
          {!loading && !failed && (
            <>
              {current === 'class' && <ClassStep classes={classes.data} {...context} />}
              {current === 'species' && <SpeciesStep list={species.data} {...context} />}
              {current === 'background' && <BackgroundStep list={backgrounds.data} {...context} />}
              {current === 'abilities' && <AbilitiesStep tableId={table.id} {...context} />}
              {current === 'skills' && <SkillsStep {...context} />}
              {current === 'equipment' && <EquipmentStep {...context} />}
              {current === 'review' && <ReviewStep {...context} />}
            </>
          )}
        </div>

        <div className="mt-2">
          <AnimatePresence>{formError && <Alert key="form-error">{formError}</Alert>}</AnimatePresence>
        </div>

        <div className="mt-2 flex flex-wrap gap-1 border-t border-line-soft pt-2">
          {step > 0 && (
            <Button variant="secondary" onClick={() => go(step - 1)}>
              {t('characters.new.back')}
            </Button>
          )}
          {current !== 'review' ? (
            <Button onClick={() => go(step + 1)} disabled={!done[current]}>
              {t('characters.new.next')}
            </Button>
          ) : (
            <Button onClick={submit} busy={submitting} disabled={!STEPS.every((name) => done[name])}>
              {t(submitting ? 'characters.new.creating' : 'characters.new.create')}
            </Button>
          )}
          <ButtonLink to={`/tables/${table.id}`} variant="secondary">
            {t('common.cancel')}
          </ButtonLink>
        </div>
      </Card>
    </Stagger>
  )
}

/** The steps as a numbered list: done steps and the next open one can be clicked. */
function StepList({ step, done, reachable, onGo }) {
  const { t } = useLocale()
  return (
    <nav aria-label={t('characters.new.stepsLabel')} className="-mx-0.5 overflow-x-auto px-0.5 pb-0.5">
      <ol className="flex min-w-max gap-0.5">
        {STEPS.map((name, index) => {
          const active = index === step
          const open = reachable(index)
          return (
            <li key={name}>
              <button
                type="button"
                disabled={!open}
                onClick={() => onGo(index)}
                aria-current={active ? 'step' : undefined}
                className={`relative flex min-h-5.5 items-center gap-0.5 rounded-sm px-1 text-body-sm font-semibold whitespace-nowrap transition-colors duration-150 disabled:cursor-not-allowed disabled:opacity-50 ${
                  active ? 'text-on-contrast' : 'text-fg-muted hover:text-fg-strong'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="character-step"
                    transition={{ type: 'spring', stiffness: 500, damping: 38 }}
                    className="absolute inset-0 rounded-sm bg-contrast"
                  />
                )}
                <span className="relative tabular-nums">{index + 1}.</span>
                <span className="relative">{t(`characters.steps.${name}`)}</span>
                {done[name] && !active && (
                  <span aria-hidden="true" className="relative text-ornament">
                    ✓
                  </span>
                )}
              </button>
            </li>
          )
        })}
      </ol>
    </nav>
  )
}

/* ---------- the steps ---------- */

/** A radio choice as a card: name, details, a link to the compendium entry. */
function ChoiceCard({ name, value, checked, onChange, title, lang, meta, systemId, entryKey, children }) {
  const { t } = useLocale()
  return (
    <label className="flex cursor-pointer gap-1.5 rounded-md border border-line bg-sunken p-1.5 transition-colors duration-150 hover:border-fg-muted has-checked:border-accent">
      <input type="radio" name={name} value={value} checked={checked} onChange={onChange} className="mt-0.5 size-2 shrink-0 accent-(--tg-accent)" />
      <span className="min-w-0 flex-1">
        <span lang={lang} className="block text-body font-semibold text-fg-strong">
          {title}
        </span>
        {meta && <span className="block text-body-sm text-fg">{meta}</span>}
        {children}
        {entryKey && (
          <a
            href={entryPath(systemId, entryKey)}
            target="_blank"
            rel="noopener"
            className="mt-0.5 inline-block rounded-sm text-caption text-link underline hover:text-fg-strong"
          >
            {t('characters.new.readMore')}
            <span className="sr-only"> ({t('characters.new.newTab')})</span>
          </a>
        )}
      </span>
    </label>
  )
}

function ChoiceGrid({ legend, error, errorId, children }) {
  return (
    <fieldset aria-describedby={error ? errorId : undefined}>
      <legend className="sr-only">{legend}</legend>
      <div className="grid grid-cols-1 gap-1 sm:grid-cols-2">{children}</div>
      <FieldError id={errorId} error={error} />
    </fieldset>
  )
}

function FieldError({ id, error }) {
  return error ? (
    <p id={id} role="alert" className="mt-1 text-body-sm text-danger">
      {error}
    </p>
  ) : null
}

function ClassStep({ classes, draft, update, systemId, t, errors }) {
  return (
    <ChoiceGrid legend={t('characters.steps.class')} error={errors.class} errorId="class-error">
      {classes.map((entry) => (
        <ChoiceCard
          key={entry.key}
          name="class"
          value={entry.key}
          checked={draft.class === entry.key}
          // A new class has its own skills and gear.
          onChange={() => update({ class: entry.key, skills: [], classGear: null })}
          title={entry.name}
          lang={langTag(entry.locale)}
          meta={[entry.data?.hit_die && t('characters.new.hitDie', { die: entry.data.hit_die }), entry.fields?.['primary_ability.desc']]
            .filter(Boolean)
            .join(' · ')}
          systemId={systemId}
          entryKey={entry.key}
        />
      ))}
    </ChoiceGrid>
  )
}

const speciesSizes = (entry) => (entry?.data?.size_options?.from?.options ?? []).map((option) => option.size)

function SpeciesStep({ list, draft, update, systemId, t, errors, speciesEntry }) {
  const distance = useDistance()
  return (
    <div className="grid grid-cols-1 gap-2">
      <ChoiceGrid legend={t('characters.steps.species')} error={errors.species} errorId="species-error">
        {list.map((entry) => (
          <ChoiceCard
            key={entry.key}
            name="species"
            value={entry.key}
            checked={draft.species === entry.key}
            onChange={() =>
              update({
                species: entry.key,
                subspecies: null,
                size: speciesSizes(entry).length ? null : (entry.data?.size ?? null),
              })
            }
            title={entry.name}
            lang={langTag(entry.locale)}
            meta={[speciesSize(entry, t), entry.data?.speed && t('compendium.species.speedValue', { speed: distance(entry.data.speed) })]
              .filter(Boolean)
              .join(' · ')}
            systemId={systemId}
            entryKey={entry.key}
          />
        ))}
      </ChoiceGrid>
      {speciesEntry && (speciesEntry.data?.subspecies ?? []).length > 0 && (
        <LineageField speciesEntry={speciesEntry} draft={draft} update={update} systemId={systemId} error={errors.subspecies} />
      )}
      {speciesEntry && speciesSizes(speciesEntry).length > 0 && (
        <fieldset aria-describedby={errors.size ? 'size-error' : undefined}>
          <legend className="mb-0.5 text-label text-fg">{t('characters.new.size')}</legend>
          <div className="flex flex-wrap gap-1">
            {speciesSizes(speciesEntry).map((size, index) => (
              <label key={size} className="flex cursor-pointer items-center gap-1 rounded-md border border-line bg-sunken px-1.5 py-1 has-checked:border-accent">
                <input
                  type="radio"
                  name="size"
                  value={size}
                  checked={draft.size === size}
                  onChange={() => update({ size })}
                  className="size-2 accent-(--tg-accent)"
                />
                <span className="text-body text-fg-strong">{speciesEntry.fields?.[`size_options.from.options.${index}.size`] ?? size}</span>
              </label>
            ))}
          </div>
          <FieldError id="size-error" error={errors.size} />
        </fieldset>
      )}
    </div>
  )
}

/** A species' lineages (a dragonborn's ancestry, an elf's lineage), listed from its children. */
function LineageField({ speciesEntry, draft, update, systemId, error }) {
  const { t, locale } = useLocale()
  const lineages = useCachedApi(`/systems/${systemId}/entries?parent=${encodeURIComponent(speciesEntry.key)}`)
  const options = (lineages.data ?? [])
    .filter((entry) => entry.kind === 'subspecies')
    .sort((a, b) => a.name.localeCompare(b.name, locale))
  return (
    <Field id="lineage" label={t('characters.new.lineage', { species: speciesEntry.name })} error={error}>
      <select
        id="lineage"
        value={draft.subspecies ?? ''}
        onChange={(event) => update({ subspecies: event.target.value || null })}
        className="field"
        aria-invalid={Boolean(error)}
        aria-describedby={describedBy('lineage', { error })}
      >
        <option value="">{lineages.status === 'loading' ? t('compendium.loading') : t('characters.new.chooseLineage')}</option>
        {options.map((entry) => (
          <option key={entry.key} value={entry.key}>
            {entry.name}
          </option>
        ))}
      </select>
    </Field>
  )
}

function BackgroundStep({ list, draft, update, systemId, t, names, errors }) {
  return (
    <ChoiceGrid legend={t('characters.steps.background')} error={errors.background} errorId="background-error">
      {list.map((entry) => (
        <ChoiceCard
          key={entry.key}
          name="background"
          value={entry.key}
          checked={draft.background === entry.key}
          onChange={() =>
            update({
              background: entry.key,
              bonus: { pattern: '2-1', plus2: null, plus1: null },
              backgroundGear: null,
              // A skill the background now gives can't also be a class pick.
              skills: draft.skills.filter((skill) => !backgroundSkills(entry).includes(skill)),
            })
          }
          title={entry.name}
          lang={langTag(entry.locale)}
          meta={byKeys(names, entry.data?.ability_scores)
            .map((ability) => ability.name)
            .join(', ')}
          systemId={systemId}
          entryKey={entry.key}
        >
          <span className="block text-caption text-fg-muted">
            {[byKey(names, entry.data?.feat)?.name, byKeys(names, backgroundSkills(entry)).map((skill) => skill.name).join(', ')]
              .filter(Boolean)
              .join(' · ')}
          </span>
        </ChoiceCard>
      ))}
    </ChoiceGrid>
  )
}

/** The base scores the draft sets, by method; null for an ability not set yet. */
function baseScores(draft) {
  if (draft.method === 'point-buy') {
    return { ...draft.points }
  }
  const pool = draft.method === 'roll' ? (draft.roll?.sets ?? []).map((set) => set.total) : STANDARD_ARRAY
  const assign = draft.assign[draft.method] ?? {}
  return Object.fromEntries(ABILITIES.map((ability) => [ability, assign[ability] === undefined ? null : (pool[assign[ability]] ?? null)]))
}

function abilitiesReady(draft, base, bonus, background) {
  if (ABILITIES.some((ability) => base[ability] === null)) return false
  if (draft.method === 'point-buy' && pointsSpent(base) > POINT_BUY_BUDGET) return false
  const values = Object.values(bonus).sort((a, b) => b - a).join(',')
  if (!background || !['2,1', '1,1,1'].includes(values)) return false
  return ABILITIES.every((ability) => base[ability] + (bonus[ability] ?? 0) <= MAX_SCORE)
}

function AbilitiesStep({ tableId, draft, update, base, bonus, abilityNames, backgroundEntry, t, errors }) {
  const { authFetch } = useAuth()
  const [rolling, setRolling] = useState(false)
  const [rollError, setRollError] = useState('')

  async function roll() {
    setRolling(true)
    setRollError('')
    try {
      const result = await authFetch(`/tables/${tableId}/characters/rolls`, { method: 'POST' })
      update({ roll: result, assign: { ...draft.assign, roll: {} } })
    } catch {
      setRollError(t('common.serverRetry'))
    } finally {
      setRolling(false)
    }
  }

  const label = (ability) => abilityNames[ability]?.full ?? ability.toUpperCase()

  return (
    <div className="grid grid-cols-1 gap-2">
      <fieldset>
        <legend className="mb-0.5 text-label text-fg">{t('characters.abilities.method')}</legend>
        <div className="grid grid-cols-1 gap-1 sm:grid-cols-3">
          {['standard', 'point-buy', 'roll'].map((method) => (
            <label key={method} className="flex cursor-pointer gap-1 rounded-md border border-line bg-sunken p-1.5 has-checked:border-accent">
              <input
                type="radio"
                name="ability-method"
                value={method}
                checked={draft.method === method}
                onChange={() => update({ method })}
                className="mt-0.5 size-2 shrink-0 accent-(--tg-accent)"
              />
              <span>
                <span className="block text-body font-semibold text-fg-strong">{t(`characters.abilities.methods.${method}`)}</span>
                <span className="block text-caption text-fg-muted">{t(`characters.abilities.methodHints.${method}`)}</span>
              </span>
            </label>
          ))}
        </div>
      </fieldset>

      {draft.method === 'point-buy' && (
        <PointBuy points={draft.points} onChange={(points) => update({ points })} label={label} />
      )}
      {draft.method === 'standard' && (
        <Assign pool={STANDARD_ARRAY} assign={draft.assign.standard} onChange={(next) => update({ assign: { ...draft.assign, standard: next } })} label={label} />
      )}
      {draft.method === 'roll' && (
        <div className="grid grid-cols-1 gap-1.5">
          <div className="flex flex-wrap items-center gap-1">
            <Button variant="secondary" onClick={roll} busy={rolling}>
              {t(draft.roll ? 'characters.abilities.reroll' : 'characters.abilities.roll')}
            </Button>
            {draft.roll && (
              <p className="text-body-sm text-fg-muted">{t('characters.abilities.rollCount', { count: draft.roll.count })}</p>
            )}
            <p aria-live="polite" className="text-body-sm text-danger">
              {rollError}
            </p>
          </div>
          {draft.roll && (
            <>
              <ul aria-label={t('characters.abilities.rolled')} className="flex flex-wrap gap-1">
                {draft.roll.sets.map((set, index) => (
                  <li key={index} className="rounded-md border border-line-soft bg-sunken px-1 py-0.5 text-center">
                    <span className="block font-title text-h3 text-fg-strong tabular-nums">{set.total}</span>
                    <span className="block text-caption text-fg-muted tabular-nums">
                      {set.dice.slice(0, 3).join(' + ')} <s className="opacity-70">{set.dice[3]}</s>
                    </span>
                  </li>
                ))}
              </ul>
              <Assign
                pool={draft.roll.sets.map((set) => set.total)}
                assign={draft.assign.roll}
                onChange={(next) => update({ assign: { ...draft.assign, roll: next } })}
                label={label}
              />
            </>
          )}
        </div>
      )}
      <FieldError id="abilities-error" error={errors.abilities} />

      <BonusPicker background={backgroundEntry} value={draft.bonus} onChange={(value) => update({ bonus: value })} label={label} t={t} />
      <FieldError id="bonus-error" error={errors.background_bonus} />

      <ScoreTable base={base} bonus={bonus} label={label} t={t} />
    </div>
  )
}

/** Standard array or rolled scores: each value of the pool goes to one ability. */
function Assign({ pool, assign, onChange, label }) {
  const { t } = useLocale()
  const used = new Set(Object.values(assign))
  return (
    <div className="grid grid-cols-2 gap-1 sm:grid-cols-3">
      {ABILITIES.map((ability) => (
        <Field key={ability} id={`assign-${ability}`} label={label(ability)}>
          <select
            id={`assign-${ability}`}
            value={assign[ability] ?? ''}
            onChange={(event) => {
              const next = { ...assign }
              if (event.target.value === '') {
                delete next[ability]
              } else {
                next[ability] = Number(event.target.value)
              }
              onChange(next)
            }}
            className="field tabular-nums"
          >
            <option value="">{t('characters.abilities.pick')}</option>
            {pool.map((value, index) => (
              <option key={index} value={index} disabled={used.has(index) && assign[ability] !== index}>
                {value}
              </option>
            ))}
          </select>
        </Field>
      ))}
    </div>
  )
}

/** Point buy: each score from 8 to 15, 27 points to spend. */
function PointBuy({ points, onChange, label }) {
  const { t } = useLocale()
  const left = POINT_BUY_BUDGET - pointsSpent(points)
  const set = (ability, value) => onChange({ ...points, [ability]: value })
  return (
    <div>
      <p aria-live="polite" className={`text-body-sm font-semibold tabular-nums ${left < 0 ? 'text-danger' : 'text-fg-strong'}`}>
        {t('characters.abilities.pointsLeft', { left, budget: POINT_BUY_BUDGET })}
      </p>
      <div className="mt-1 grid grid-cols-1 gap-1 sm:grid-cols-2 lg:grid-cols-3">
        {ABILITIES.map((ability) => {
          const value = points[ability]
          const nextCost = (POINT_BUY_COST[value + 1] ?? Infinity) - POINT_BUY_COST[value]
          return (
            <div key={ability} className="flex items-center justify-between gap-1 rounded-md border border-line-soft bg-sunken px-1 py-0.5">
              <span className="text-body text-fg-strong">{label(ability)}</span>
              <span className="flex items-center gap-0.5">
                <Button
                  variant="secondary"
                  size="sm"
                  aria-label={t('characters.abilities.lower', { ability: label(ability) })}
                  disabled={value <= 8}
                  onClick={() => set(ability, value - 1)}
                >
                  −
                </Button>
                <output aria-label={label(ability)} className="w-3 text-center font-title text-h3 text-fg-strong tabular-nums">
                  {value}
                </output>
                <Button
                  variant="secondary"
                  size="sm"
                  aria-label={t('characters.abilities.raise', { ability: label(ability) })}
                  disabled={value >= 15 || nextCost > left}
                  onClick={() => set(ability, value + 1)}
                >
                  +
                </Button>
              </span>
            </div>
          )
        })}
      </div>
    </div>
  )
}

/** The background's increase: +2 and +1 to two of its abilities, or +1 to all three. */
function BonusPicker({ background, value, onChange, label, t }) {
  const abilities = backgroundAbilities(background)
  if (abilities.length === 0) {
    return null
  }
  return (
    <fieldset>
      <legend className="mb-0.5 text-label text-fg">{t('characters.abilities.bonus', { background: background.name })}</legend>
      <p className="mb-1 text-caption text-fg-muted">{t('characters.abilities.bonusHint', { abilities: abilities.map(label).join(', ') })}</p>
      <div className="flex flex-wrap gap-1">
        {['2-1', '1-1-1'].map((pattern) => (
          <label key={pattern} className="flex cursor-pointer items-center gap-1 rounded-md border border-line bg-sunken px-1.5 py-1 has-checked:border-accent">
            <input
              type="radio"
              name="bonus-pattern"
              checked={value.pattern === pattern}
              onChange={() => onChange({ ...value, pattern })}
              className="size-2 accent-(--tg-accent)"
            />
            <span className="text-body text-fg-strong">{t(`characters.abilities.patterns.${pattern}`)}</span>
          </label>
        ))}
      </div>
      {value.pattern === '2-1' && (
        <div className="mt-1 grid grid-cols-1 gap-1 sm:grid-cols-2">
          {[
            ['plus2', '+2'],
            ['plus1', '+1'],
          ].map(([field, amount]) => (
            <Field key={field} id={`bonus-${field}`} label={t('characters.abilities.bonusTo', { amount })}>
              <select
                id={`bonus-${field}`}
                value={value[field] ?? ''}
                onChange={(event) => onChange({ ...value, [field]: event.target.value || null })}
                className="field"
              >
                <option value="">{t('characters.abilities.pick')}</option>
                {abilities.map((ability) => (
                  <option key={ability} value={ability} disabled={value[field === 'plus2' ? 'plus1' : 'plus2'] === ability}>
                    {label(ability)}
                  </option>
                ))}
              </select>
            </Field>
          ))}
        </div>
      )}
    </fieldset>
  )
}

/** Base + background = score, and its modifier, for every ability. */
function ScoreTable({ base, bonus, label, t }) {
  return (
    <div className="overflow-x-auto rounded-md border border-line-soft">
      <table className="w-full border-collapse text-body-sm tabular-nums">
        <caption className="sr-only">{t('characters.abilities.tableCaption')}</caption>
        <thead className="border-b border-line-soft">
          <tr className="text-left text-caption font-semibold text-fg-strong">
            <th scope="col" className="px-1 py-0.5">{t('characters.abilities.ability')}</th>
            <th scope="col" className="px-1 py-0.5">{t('characters.abilities.base')}</th>
            <th scope="col" className="px-1 py-0.5">{t('characters.abilities.bonusColumn')}</th>
            <th scope="col" className="px-1 py-0.5">{t('characters.abilities.score')}</th>
            <th scope="col" className="px-1 py-0.5">{t('characters.abilities.modifier')}</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-line-soft">
          {ABILITIES.map((ability) => {
            const score = base[ability] === null ? null : base[ability] + (bonus[ability] ?? 0)
            return (
              <tr key={ability}>
                <th scope="row" className="px-1 py-0.5 text-left font-semibold text-fg-strong">{label(ability)}</th>
                <td className="px-1 py-0.5">{base[ability] ?? '—'}</td>
                <td className="px-1 py-0.5">{bonus[ability] ? `+${bonus[ability]}` : '—'}</td>
                <td className={`px-1 py-0.5 font-semibold ${score > MAX_SCORE ? 'text-danger' : 'text-fg-strong'}`}>{score ?? '—'}</td>
                <td className="px-1 py-0.5">{score === null ? '—' : signed(modifier(score))}</td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}

function SkillsStep({ draft, update, choice, names, backgroundEntry, classEntry, t, errors }) {
  const { locale } = useLocale()
  if (!choice) {
    return <p className="text-body text-fg-muted">{t('characters.skills.none')}</p>
  }
  const fixed = backgroundSkills(backgroundEntry)
  const options = byKeys(names, choice.from).sort((a, b) => a.name.localeCompare(b.name, locale))
  const full = draft.skills.length >= choice.choose
  const toggle = (key) =>
    update({ skills: draft.skills.includes(key) ? draft.skills.filter((skill) => skill !== key) : [...draft.skills, key] })

  return (
    <fieldset aria-describedby={errors.skills ? 'skills-error' : 'skills-count'}>
      <legend className="sr-only">{t('characters.steps.skills')}</legend>
      <p id="skills-count" aria-live="polite" className="text-body-sm font-semibold text-fg-strong tabular-nums">
        {t('characters.skills.count', { picked: draft.skills.length, choose: choice.choose, class: classEntry.name })}
      </p>
      <ul className="mt-1 grid grid-cols-1 gap-0.5 sm:grid-cols-2">
        {options.map((skill) => {
          const fromBackground = fixed.includes(skill.key)
          const checked = fromBackground || draft.skills.includes(skill.key)
          return (
            <li key={skill.key}>
              <label className={`flex min-h-5.5 items-center gap-1 rounded-md px-1 ${fromBackground ? 'cursor-not-allowed' : 'cursor-pointer hover:bg-sunken'}`}>
                <input
                  type="checkbox"
                  checked={checked}
                  disabled={fromBackground || (!checked && full)}
                  onChange={() => toggle(skill.key)}
                  className="size-2 accent-(--tg-accent)"
                />
                <span className="text-body text-fg-strong">{skill.name}</span>
                {fromBackground && <span className="text-caption text-fg-muted">{t('characters.skills.fromBackground')}</span>}
              </label>
            </li>
          )
        })}
      </ul>
      {fixed.length > 0 && (
        <p className="mt-1 text-caption text-fg-muted">
          {t('characters.skills.backgroundGives', {
            background: backgroundEntry.name,
            skills: byKeys(names, fixed)
              .map((skill) => skill.name)
              .join(', '),
          })}
        </p>
      )}
      <FieldError id="skills-error" error={errors.skills} />
    </fieldset>
  )
}

function GearChoice({ name, title, entry, value, onChange, error, context }) {
  const options = gearOptions(entry)
  if (options.length === 0) {
    return null
  }
  return (
    <fieldset aria-describedby={error ? `${name}-error` : undefined}>
      <legend className="mb-0.5 text-label text-fg">{title}</legend>
      <div className="grid grid-cols-1 gap-1">
        {options.map((items, index) => (
          <label key={index} className="flex cursor-pointer gap-1.5 rounded-md border border-line bg-sunken p-1.5 hover:border-fg-muted has-checked:border-accent">
            <input type="radio" name={name} checked={value === index} onChange={() => onChange(index)} className="mt-0.5 size-2 shrink-0 accent-(--tg-accent)" />
            <span className="min-w-0">
              <span className="block text-body font-semibold text-fg-strong">{context.t('characters.gear.option', { letter: optionLetter(index) })}</span>
              <span className="block text-body-sm text-fg">{items.map((item) => gearText(item, context)).join(', ')}</span>
            </span>
          </label>
        ))}
      </div>
      <FieldError id={`${name}-error`} error={error} />
    </fieldset>
  )
}

function EquipmentStep(context) {
  const { draft, update, classEntry, backgroundEntry, t, errors } = context
  return (
    <div className="grid grid-cols-1 gap-2">
      <GearChoice
        name="class-gear"
        title={t('characters.gear.from', { source: classEntry.name })}
        entry={classEntry}
        value={draft.classGear}
        onChange={(classGear) => update({ classGear })}
        error={errors.class_equipment}
        context={context}
      />
      <GearChoice
        name="background-gear"
        title={t('characters.gear.from', { source: backgroundEntry.name })}
        entry={backgroundEntry}
        value={draft.backgroundGear}
        onChange={(backgroundGear) => update({ backgroundGear })}
        error={errors.background_equipment}
        context={context}
      />
      <p className="text-caption text-fg-muted">{t('characters.gear.later')}</p>
    </div>
  )
}

function ReviewStep({ draft, update, base, bonus, abilityNames, classEntry, speciesEntry, backgroundEntry, names, t, errors }) {
  const lineage = draft.subspecies ? byKey(names, draft.subspecies) : null
  const rows = [
    [t('characters.steps.class'), classEntry?.name],
    [t('characters.steps.species'), [speciesEntry?.name, lineage && !lineage.missing ? lineage.name : null].filter(Boolean).join(' · ')],
    [t('characters.steps.background'), backgroundEntry?.name],
    [
      t('characters.steps.abilities'),
      ABILITIES.map((ability) => {
        const score = (base[ability] ?? 0) + (bonus[ability] ?? 0)
        return `${abilityNames[ability]?.short ?? ability.toUpperCase()} ${score} (${signed(modifier(score))})`
      }).join(' · '),
    ],
    [
      t('characters.steps.skills'),
      byKeys(names, [...backgroundSkills(backgroundEntry), ...draft.skills])
        .map((skill) => skill.name)
        .join(', '),
    ],
  ]
  return (
    <div className="grid grid-cols-1 gap-2">
      <Field id="character-name" label={t('characters.new.name')} error={errors.name}>
        <input
          id="character-name"
          type="text"
          autoComplete="off"
          maxLength={80}
          value={draft.name}
          onChange={(event) => update({ name: event.target.value })}
          placeholder={t('characters.new.namePlaceholder')}
          className="field"
          aria-invalid={Boolean(errors.name)}
          aria-describedby={describedBy('character-name', { error: errors.name })}
        />
      </Field>
      <dl className="grid grid-cols-1 gap-x-2 gap-y-1 sm:grid-cols-[minmax(0,12rem)_minmax(0,1fr)]">
        {rows.map(([label, value]) => (
          <div key={label} className="contents">
            <dt className="text-label text-fg-muted">{label}</dt>
            <dd className="min-w-0 text-body text-fg wrap-break-word">{value || '—'}</dd>
          </div>
        ))}
      </dl>
      <p className="text-caption text-fg-muted">{t('characters.new.reviewHint')}</p>
    </div>
  )
}
