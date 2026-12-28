import { useState } from 'react'
import { AnimatePresence } from 'motion/react'
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom'
import AppShell from '../components/AppShell'
import { ChoiceCard, ChoiceGrid, FieldError } from '../components/CharacterParts'
import { Alert, Button, ButtonLink, Card, Plaque, SectionTitle, Stagger } from '../components/ui'
import { useAuth } from '../context/AuthContext'
import { useLocale } from '../i18n/LocaleContext'
import { ApiError } from '../lib/api'
import { characterPath, invocationTargets, settleInvocations } from '../lib/characters'
import { entryPath } from '../lib/compendium'
import { useApi } from '../lib/useApi'
import { useTitle } from '../lib/useTitle'

/**
 * The choices inside class features and species traits: fighting style, weapon mastery, Expertise,
 * a Warlock's Eldritch Invocations, a Sorcerer's Metamagic, a Divine or Primal Order, a Human's or
 * Elf's skill and feat, languages and tools. Saved as they are, even with some still open; the
 * server checks them again. Its player may change them at any time. A new character comes here right
 * after its creation.
 */
export default function Choices() {
  const { id, characterId } = useParams()
  const { t } = useLocale()
  const result = useApi(`/tables/${id}/characters/${characterId}/choices`)
  useTitle(t('characters.choices.title'))
  const sheetPath = characterPath(id, characterId)

  return (
    <AppShell busy={result.status === 'loading'}>
      <Link to={sheetPath} className="mb-2 inline-block rounded-sm text-body-sm text-link underline hover:text-fg-strong">
        {t('characters.levelUp.backToSheet')}
      </Link>
      {result.status === 'ready' ? (
        <ChoicesForm options={result.data} sheetPath={sheetPath} />
      ) : (
        <Unavailable result={result} sheetPath={sheetPath} />
      )}
    </AppShell>
  )
}

function ChoicesForm({ options, sheetPath }) {
  const { t } = useLocale()
  const { authFetch } = useAuth()
  const navigate = useNavigate()
  const isNew = Boolean(useLocation().state?.created)
  const [choices, setChoices] = useState(options.chosen)
  const [errors, setErrors] = useState({})
  const [problem, setProblem] = useState('')
  const [busy, setBusy] = useState(false)
  const update = (changes) => setChoices((current) => ({ ...current, ...changes }))

  const names = options.names
  const name = (key) => names[key]?.name ?? key
  const context = { t, names, systemId: options.system_id }

  // Skills known without this page, and with what's picked on it: Expertise needs proficiency.
  const known = options.skills.filter((skill) => skill.known).map((skill) => skill.key)
  const feat = options.species_feat?.options.find((option) => option.key === choices.species_feat?.key)
  const featSkills = feat?.skills > 0 ? (choices.species_feat.skills ?? []) : []
  const proficient = [...known, choices.species_skill, ...featSkills].filter(Boolean)
  const expertiseFrom = options.expertise ? proficient.filter((key) => !options.expertise.only || options.expertise.only.includes(key)) : []
  const expertise = choices.expertise.filter((key) => expertiseFrom.includes(key))

  // What the species' choices use up, which an invocation's feat can't repeat.
  const taken = { feat: choices.species_feat?.key, skills: [...known, choices.species_skill, ...featSkills].filter(Boolean) }
  const invocations = options.invocations ? settleInvocations(choices.invocations, options.invocations, taken) : []

  // The role that knows one more cantrip loses it when the player changes to the other.
  const losesCantrip = ['thaumaturge', 'magician'].includes(options.chosen.order) && choices.order !== options.chosen.order

  function chooseSpeciesSkill(skill) {
    update({
      species_skill: skill,
      // The feat can't teach the same skill.
      species_feat: choices.species_feat && { ...choices.species_feat, skills: (choices.species_feat.skills ?? []).filter((key) => key !== skill) },
    })
  }

  async function save(event) {
    event.preventDefault()
    setBusy(true)
    setProblem('')
    setErrors({})
    try {
      await authFetch(`${sheetPath}/choices`, { method: 'PUT', body: JSON.stringify({ ...choices, expertise, invocations }) })
      navigate(sheetPath, { replace: isNew, state: { choicesSaved: true } })
    } catch (error) {
      setBusy(false)
      if (error instanceof ApiError && error.status === 422) {
        setErrors(Object.fromEntries(Object.entries(error.data?.errors ?? {}).map(([field, messages]) => [field, messages[0]])))
        setProblem(t('characters.levelUp.fixErrors'))
      } else {
        setProblem(t('common.serverRetry'))
      }
    }
  }

  return (
    <form onSubmit={save} noValidate>
      <Stagger className="grid grid-cols-1 gap-3">
        <Card glass aria-labelledby="choices-title">
          <Plaque>{t('characters.choices.title')}</Plaque>
          <p className="rubric pt-1">{name(options.class)}</p>
          <h1 id="choices-title" className="mt-0.5 text-h1 text-relic wrap-break-word">
            {t('characters.choices.heading', { name: options.name })}
          </h1>
          <p className="mt-1 max-w-prose text-body text-fg">{t(isNew ? 'characters.choices.introNew' : 'characters.choices.intro')}</p>
        </Card>

        {options.order && (
          <SourceCard id="order" from={options.order.from} intro={t('characters.choices.orderIntro')} context={context}>
            <ChoiceGrid legend={name(options.order.from)} error={errors.order} errorId="order-error">
              {options.order.options.map((role) => (
                <ChoiceCard
                  key={role}
                  name="order"
                  value={role}
                  checked={choices.order === role}
                  onChange={() => update({ order: role })}
                  title={t(`characters.choices.orders.${role}.name`)}
                  meta={t(`characters.choices.orders.${role}.gives`)}
                />
              ))}
            </ChoiceGrid>
            {losesCantrip && (
              <p role="status" className="mt-1 max-w-prose text-body-sm text-fg-muted">
                {t('characters.choices.losesCantrip')}
              </p>
            )}
          </SourceCard>
        )}

        {options.fighting_style && (
          <SourceCard id="style" from={options.fighting_style.from} intro={t('characters.choices.styleIntro')} context={context}>
            <ChoiceGrid legend={name(options.fighting_style.from)} error={errors.fighting_style} errorId="style-error">
              {options.fighting_style.options.map((key) => (
                <ChoiceCard
                  key={key}
                  name="fighting-style"
                  value={key}
                  checked={choices.fighting_style === key}
                  onChange={() => update({ fighting_style: key })}
                  title={name(key)}
                  systemId={options.system_id}
                  entryKey={key}
                />
              ))}
            </ChoiceGrid>
          </SourceCard>
        )}

        {options.mastery && (
          <SourceCard id="mastery" from={options.mastery.from} intro={t('characters.choices.masteryIntro')} context={context}>
            <PickList
              id="mastery"
              legend={name(options.mastery.from)}
              items={options.mastery.options.map((weapon) => ({ key: weapon.key, meta: name(weapon.mastery), read: weapon.mastery }))}
              selected={choices.mastery}
              limit={options.mastery.count}
              onChange={(mastery) => update({ mastery })}
              error={errors.mastery}
              context={context}
            />
          </SourceCard>
        )}

        {options.invocations && (
          <SourceCard id="invocations" from={options.invocations.from} intro={t('characters.choices.invocationsIntro')} context={context}>
            <Invocations
              rules={options.invocations}
              picked={invocations}
              taken={taken}
              skills={options.skills.map((skill) => skill.key)}
              onChange={(next) => update({ invocations: next })}
              error={errors.invocations}
              context={context}
            />
          </SourceCard>
        )}

        {options.metamagic && (
          <SourceCard id="metamagic" from={options.metamagic.from} intro={t('characters.choices.metamagicIntro')} context={context}>
            <PickList
              id="metamagic"
              legend={name(options.metamagic.from)}
              items={options.metamagic.options.map((one) => ({
                key: one.key,
                note: t('compendium.units.sorceryPoints', { count: one.cost }),
                meta: one.summary,
                read: one.key,
              }))}
              selected={choices.metamagic}
              limit={options.metamagic.count}
              onChange={(metamagic) => update({ metamagic })}
              error={errors.metamagic}
              context={context}
            />
          </SourceCard>
        )}

        {options.species_skill && (
          <SourceCard id="species-skill" from={options.species_skill.from} intro={t('characters.choices.speciesSkillIntro')} context={context}>
            <PickList
              id="species-skill"
              legend={name(options.species_skill.from)}
              items={options.species_skill.options.map((key) => ({ key }))}
              selected={[choices.species_skill].filter(Boolean)}
              limit={1}
              single
              onChange={([skill]) => chooseSpeciesSkill(skill ?? null)}
              error={errors.species_skill}
              context={context}
            />
          </SourceCard>
        )}

        {options.species_feat && (
          <SourceCard id="species-feat" from={options.species_feat.from} intro={t('characters.choices.speciesFeatIntro')} context={context}>
            <ChoiceGrid legend={name(options.species_feat.from)} error={errors.species_feat} errorId="species-feat-error">
              {options.species_feat.options.map((option) => (
                <ChoiceCard
                  key={option.key}
                  name="species-feat"
                  value={option.key}
                  checked={choices.species_feat?.key === option.key}
                  onChange={() => update({ species_feat: { key: option.key, skills: [] } })}
                  title={name(option.key)}
                  meta={option.key === 'feat.magic-initiate' ? t('characters.choices.initiateNext') : null}
                  systemId={options.system_id}
                  entryKey={option.key}
                />
              ))}
            </ChoiceGrid>
            {feat?.skills > 0 && (
              <PickList
                id="feat-skills"
                legend={t('characters.choices.featSkills', { feat: name(feat.key) })}
                showLegend
                items={options.skills.filter((skill) => !skill.known && skill.key !== choices.species_skill).map((skill) => ({ key: skill.key }))}
                selected={featSkills}
                limit={feat.skills}
                onChange={(skills) => update({ species_feat: { key: feat.key, skills } })}
                context={context}
              />
            )}
          </SourceCard>
        )}

        {options.expertise && (
          <SourceCard id="expertise" from={options.expertise.from} intro={t('characters.choices.expertiseIntro')} context={context}>
            <PickList
              id="expertise"
              legend={name(options.expertise.from)}
              items={expertiseFrom.map((key) => ({ key }))}
              selected={expertise}
              limit={options.expertise.count}
              onChange={(next) => update({ expertise: next })}
              error={errors.expertise}
              context={context}
            />
          </SourceCard>
        )}

        {Object.entries(options.tools).map(([source, tools]) => (
          <Card key={source} aria-labelledby={`tools-${source}-title`}>
            <SectionTitle id={`tools-${source}-title`}>{t('characters.choices.tools', { from: name(options[source]) })}</SectionTitle>
            <p className="mt-0.5 max-w-prose text-body-sm text-fg-muted">{t(`characters.choices.toolsIntro.${source}`)}</p>
            <PickList
              id={`tools-${source}`}
              legend={t('characters.choices.tools', { from: name(options[source]) })}
              items={tools.options.map((key) => ({ key }))}
              selected={choices.tools[source] ?? []}
              limit={tools.count}
              onChange={(next) => update({ tools: { ...choices.tools, [source]: next } })}
              error={errors[`tools.${source}`]}
              context={context}
            />
          </Card>
        ))}

        <Card aria-labelledby="languages-title">
          <SectionTitle id="languages-title">{t('characters.choices.languages')}</SectionTitle>
          <p className="mt-0.5 max-w-prose text-body-sm text-fg-muted">
            {t('characters.choices.languagesIntro', { known: options.languages.known.map(name).join(', '), count: options.languages.count })}
          </p>
          <PickList
            id="languages"
            legend={t('characters.choices.standardLanguages')}
            showLegend={Boolean(options.extra_languages)}
            items={options.languages.options.map((key) => ({ key }))}
            selected={choices.languages}
            limit={options.languages.count}
            onChange={(languages) => update({ languages, extra_languages: choices.extra_languages.filter((key) => !languages.includes(key)) })}
            error={errors.languages}
            context={context}
          />
          {options.extra_languages && (
            <PickList
              id="extra-languages"
              legend={t('characters.choices.extraLanguages', { from: name(options.extra_languages.from) })}
              showLegend
              items={options.extra_languages.options.filter((key) => !choices.languages.includes(key)).map((key) => ({ key }))}
              selected={choices.extra_languages}
              limit={options.extra_languages.count}
              onChange={(extra_languages) => update({ extra_languages })}
              error={errors.extra_languages}
              context={context}
            />
          )}
        </Card>

        <Card aria-labelledby="save-title">
          <SectionTitle id="save-title">{t('characters.choices.saveTitle')}</SectionTitle>
          <p className="mt-0.5 max-w-prose text-body-sm text-fg-muted">{t('characters.choices.saveHint')}</p>
          <AnimatePresence>
            {problem && (
              <div className="mt-1.5">
                <Alert>{problem}</Alert>
              </div>
            )}
          </AnimatePresence>
          <div className="mt-2 flex flex-wrap gap-1">
            <Button type="submit" busy={busy}>
              {t(busy ? 'characters.sheet.saving' : 'characters.choices.save')}
            </Button>
            <ButtonLink to={sheetPath} variant="secondary">
              {t(isNew ? 'characters.choices.later' : 'common.cancel')}
            </ButtonLink>
          </div>
        </Card>
      </Stagger>
    </form>
  )
}

/** A choice's card, titled with the feature or trait it comes from, with a link to read it. */
function SourceCard({ id, from, intro, context, children }) {
  const { t, names, systemId } = context
  return (
    <Card aria-labelledby={`${id}-title`}>
      <SectionTitle id={`${id}-title`}>{names[from]?.name ?? from}</SectionTitle>
      <p className="mt-0.5 mb-1.5 max-w-prose text-body-sm text-fg-muted">
        {intro} <ReadLink entryKey={from} name={names[from]?.name ?? from} systemId={systemId} label={t('characters.new.readMore')} />
      </p>
      {children}
    </Card>
  )
}

/**
 * Eldritch Invocations as rows with what each does. One that needs another waits for it; one about
 * a cantrip or an Origin feat opens those below it when picked, and each of them counts as one
 * invocation.
 */
function Invocations({ rules, picked, taken, skills, onChange, error, context }) {
  const { t, names, systemId } = context
  const { locale } = useLocale()
  const name = (key) => names[key]?.name ?? key
  const byName = (a, b) => name(a.key).localeCompare(name(b.key), locale)
  const full = picked.length >= rules.count
  const change = (next) => onChange(settleInvocations(next, rules, taken))
  const laterLevels = [...new Set(rules.later.map((one) => one.level))]

  function toggle(option, targets) {
    if (picked.some((one) => one.key === option.key)) {
      change(picked.filter((one) => one.key !== option.key))
    } else {
      // With only one cantrip that fits, there's nothing to ask.
      change([...picked, { key: option.key, target: targets.length === 1 ? targets[0].key : null, skills: [] }])
    }
  }

  function toggleTarget(key, target) {
    const mine = picked.filter((one) => one.key === key)
    const others = picked.filter((one) => one.key !== key)
    if (mine.some((one) => one.target === target)) {
      const left = mine.filter((one) => one.target !== target)
      change([...others, ...(left.length > 0 ? left : [{ key, target: null, skills: [] }])])
    } else {
      change([...others, ...mine.filter((one) => one.target), { key, target, skills: [] }])
    }
  }

  return (
    <fieldset className="mt-1.5" aria-describedby={error ? 'invocations-count invocations-error' : 'invocations-count'}>
      <legend className="sr-only">{name(rules.from)}</legend>
      <p id="invocations-count" className="text-label text-fg" aria-live="polite">
        {t('characters.choices.count', { count: picked.length, limit: rules.count })}
      </p>
      <ul className="mt-0.5 grid grid-cols-1 gap-y-0.5">
        {[...rules.options].sort(byName).map((option) => {
          const mine = picked.filter((one) => one.key === option.key)
          const checked = mine.length > 0
          const targets = invocationTargets(option, rules, picked, taken)
          const waits =
            (option.requires && !picked.some((one) => one.key === option.requires) && t('characters.choices.needs', { name: name(option.requires) })) ||
            (option.target && targets.length === 0 && t('characters.choices.needsCantrip'))
          const disabled = !checked && (full || Boolean(waits))
          return (
            <li key={option.key} className="py-0.5">
              <div className="flex items-start gap-1">
                <label className={`flex min-w-0 flex-1 items-start gap-1 rounded-md px-0.5 ${disabled ? 'text-fg-muted' : 'cursor-pointer text-fg hover:bg-sunken'}`}>
                  <input
                    type="checkbox"
                    name="invocations-pick"
                    value={option.key}
                    checked={checked}
                    disabled={disabled}
                    onChange={() => toggle(option, targets)}
                    className="mt-0.5 size-2 shrink-0 accent-(--tg-accent)"
                  />
                  <span className="min-w-0">
                    <span className="block text-body">{name(option.key)}</span>
                    <span className="block text-caption text-fg-muted">{[option.summary, waits].filter(Boolean).join(' ')}</span>
                  </span>
                </label>
                <ReadLink entryKey={option.key} name={name(option.key)} systemId={systemId} label={t('characters.spells.read')} />
              </div>
              {checked && option.key === 'invocation.pact-of-the-tome' && <p className="mt-0.5 ml-3.5 text-caption text-fg">{t('characters.choices.tomeNext')}</p>}
              {checked && option.target && (
                <InvocationTargets
                  option={option}
                  targets={[...targets].sort(byName)}
                  mine={mine}
                  full={full}
                  onToggle={(target) => toggleTarget(option.key, target)}
                  context={context}
                >
                  {mine
                    .map((one) => ({ one, feat: rules.feats.find((feat) => feat.key === one.target) }))
                    .filter(({ feat }) => feat?.skills > 0)
                    .map(({ one, feat }) => (
                      <PickList
                        key={feat.key}
                        id="invocation-skills"
                        legend={t('characters.choices.featSkills', { feat: name(feat.key) })}
                        showLegend
                        items={skills.filter((key) => !taken.skills.includes(key)).map((key) => ({ key }))}
                        selected={one.skills}
                        limit={feat.skills}
                        onChange={(next) => change(picked.map((other) => (other === one ? { ...one, skills: next } : other)))}
                        context={context}
                      />
                    ))}
                </InvocationTargets>
              )}
            </li>
          )
        })}
      </ul>
      {rules.later.length > 0 && (
        <div className="mt-1.5 border-t border-line-soft pt-1.5">
          <h3 className="rubric">{t('characters.choices.laterTitle')}</h3>
          <dl className="mt-0.5 grid grid-cols-[auto_minmax(0,1fr)] gap-x-2 gap-y-0.5 text-caption text-fg-muted">
            {laterLevels.map((level) => (
              <div key={level} className="contents">
                <dt className="font-semibold whitespace-nowrap">{t('characters.sheet.levelN', { level })}</dt>
                <dd>
                  {rules.later
                    .filter((one) => one.level === level)
                    .map((one) => name(one.key))
                    .join(', ')}
                </dd>
              </div>
            ))}
          </dl>
        </div>
      )}
      <FieldError id="invocations-error" error={error} />
    </fieldset>
  )
}

/** The cantrips or Origin feats an invocation is about, as tiles under its row. */
function InvocationTargets({ option, targets, mine, full, onToggle, context, children }) {
  const { t, names } = context
  const feats = option.target === 'origin-feat'
  // A pick still without its cantrip or feat takes the first one ticked; another is one more pick.
  const open = mine.some((one) => !one.target)
  return (
    <fieldset className="mt-0.5 ml-3.5 border-l border-line-soft pl-1.5">
      <legend className="float-left w-full text-label text-fg">{t(feats ? 'characters.choices.whichFeat' : 'characters.choices.whichCantrip')}</legend>
      <p className="clear-both text-caption text-fg-muted">{t('characters.choices.eachCounts')}</p>
      <div className="mt-0.5 flex flex-wrap gap-1">
        {targets.map((target) => {
          const checked = mine.some((one) => one.target === target.key)
          const disabled = !checked && full && !open
          return (
            <label
              key={target.key}
              className={`flex items-center gap-1 rounded-md border border-line bg-sunken px-1.5 py-1 has-checked:border-accent ${disabled ? 'opacity-60' : 'cursor-pointer'}`}
            >
              <input
                type="checkbox"
                name={`${option.key}-target`}
                value={target.key}
                checked={checked}
                disabled={disabled}
                onChange={() => onToggle(target.key)}
                className="size-2 accent-(--tg-accent)"
              />
              <span className="text-body text-fg-strong">{names[target.key]?.name ?? target.key}</span>
            </label>
          )
        })}
      </div>
      {mine.some((one) => one.target === 'feat.magic-initiate') && <p className="mt-0.5 text-caption text-fg">{t('characters.choices.initiateNext')}</p>}
      {children}
    </fieldset>
  )
}

/**
 * Entries as checkboxes (radios when `single`), up to `limit`, sorted by name. An item is
 * { key, note?, meta?, read? }: `note` is a short line under the name, `meta` a muted one and `read`
 * an entry to open in a new tab.
 */
function PickList({ id, legend, showLegend = false, items, selected, limit, single = false, onChange, error, context }) {
  const { t, names, systemId } = context
  const { locale } = useLocale()
  const name = (key) => names[key]?.name ?? key
  const sorted = [...items].sort((a, b) => name(a.key).localeCompare(name(b.key), locale))
  const full = selected.length >= limit

  function toggle(key) {
    if (single) {
      onChange([key])
    } else {
      onChange(selected.includes(key) ? selected.filter((one) => one !== key) : [...selected, key])
    }
  }

  return (
    <fieldset className="mt-1.5" aria-describedby={error ? `${id}-count ${id}-error` : `${id}-count`}>
      <legend className={showLegend ? 'text-label text-fg' : 'sr-only'}>{legend}</legend>
      <p id={`${id}-count`} className={showLegend ? 'text-body-sm text-fg-muted' : 'text-label text-fg'} aria-live="polite">
        {t('characters.choices.count', { count: selected.length, limit })}
      </p>
      <ul className="mt-0.5 grid grid-cols-1 gap-x-2 sm:grid-cols-2">
        {sorted.map((item) => {
          const checked = selected.includes(item.key)
          const disabled = !checked && full && !single
          return (
            <li key={item.key} className="flex items-start gap-1 py-0.5">
              <label className={`flex min-w-0 flex-1 items-start gap-1 rounded-md px-0.5 ${disabled ? 'text-fg-muted' : 'cursor-pointer text-fg hover:bg-sunken'}`}>
                <input
                  type={single ? 'radio' : 'checkbox'}
                  name={`${id}-pick`}
                  value={item.key}
                  checked={checked}
                  disabled={disabled}
                  onChange={() => toggle(item.key)}
                  className="mt-0.5 size-2 shrink-0 accent-(--tg-accent)"
                />
                <span className="min-w-0">
                  <span className="block text-body">{name(item.key)}</span>
                  {item.note && <span className="block text-caption font-semibold">{item.note}</span>}
                  {item.meta && <span className="block text-caption text-fg-muted">{item.meta}</span>}
                </span>
              </label>
              {item.read && <ReadLink entryKey={item.read} name={name(item.read)} systemId={systemId} label={t('characters.spells.read')} />}
            </li>
          )
        })}
      </ul>
      <FieldError id={`${id}-error`} error={error} />
    </fieldset>
  )
}

/** An entry's compendium page, in a new tab so the choices stay. */
function ReadLink({ entryKey, name, systemId, label }) {
  const { t } = useLocale()
  return (
    <a href={entryPath(systemId, entryKey)} target="_blank" rel="noopener" className="shrink-0 whitespace-nowrap rounded-sm text-caption text-link underline hover:text-fg-strong">
      {label}
      <span className="sr-only">
        {' '}
        {name} ({t('characters.new.newTab')})
      </span>
    </a>
  )
}

function Unavailable({ result, sheetPath }) {
  const { t } = useLocale()
  if (result.status === 'loading') {
    return (
      <Card glass role="status" className="text-fg-muted">
        <p className="text-body">{t('characters.choices.loading')}</p>
      </Card>
    )
  }
  const status = result.error instanceof ApiError ? result.error.status : 0
  const [title, body] = {
    404: ['characters.levelUp.unavailable.missingTitle', 'characters.levelUp.unavailable.missingBody'],
    403: ['characters.choices.notYoursTitle', 'characters.choices.notYoursBody'],
  }[status] ?? ['characters.sheet.errorTitle', 'common.serverDown']
  return (
    <Card glass aria-labelledby="choices-problem">
      <h1 id="choices-problem" className="text-h2 text-fg-strong">
        {t(title)}
      </h1>
      <p className="mt-1 text-body text-fg">{t(body)}</p>
      <div className="mt-2 flex flex-wrap gap-1">
        {status !== 404 && status !== 403 && (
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
