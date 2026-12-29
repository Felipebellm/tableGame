import { useMemo, useState } from 'react'
import { AnimatePresence } from 'motion/react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import AppShell from '../components/AppShell'
import { ChoiceCard, ChoiceGrid, FieldError } from '../components/CharacterParts'
import { Alert, Button, ButtonLink, Card, Field, Plaque, SectionTitle, Stagger } from '../components/ui'
import { useAuth } from '../context/AuthContext'
import { useLocale } from '../i18n/LocaleContext'
import { ApiError } from '../lib/api'
import { characterPath, groupPicks, pickName } from '../lib/characters'
import { entryPath, fold, useNames } from '../lib/compendium'
import { useApi } from '../lib/useApi'
import { useTitle } from '../lib/useTitle'

/**
 * Choosing spells: cantrips, a Wizard's spellbook, prepared spells, a Circle of the Land's land,
 * the spells a feature lets the player pick (Mystic Arcanum, Spell Mastery), each Magic Initiate, a
 * Warlock's Book of Shadows and the species' spellcasting ability (and a High Elf's cantrip). Saved
 * as they are, even with fewer than the limits; the server checks the lists and counts again. Its
 * player may change them at any time.
 */
export default function Spells() {
  const { id, characterId } = useParams()
  const { t } = useLocale()
  const result = useApi(`/tables/${id}/characters/${characterId}/spells`)
  useTitle(t('characters.spells.title'))
  const sheetPath = characterPath(id, characterId)

  return (
    <AppShell busy={result.status === 'loading'}>
      <Link to={sheetPath} className="mb-2 inline-block rounded-sm text-body-sm text-link underline hover:text-fg-strong">
        {t('characters.levelUp.backToSheet')}
      </Link>
      {result.status === 'ready' ? (
        <SpellsForm options={result.data} tableId={id} characterId={characterId} />
      ) : (
        <Unavailable result={result} sheetPath={sheetPath} />
      )}
    </AppShell>
  )
}

function SpellsForm({ options, tableId, characterId }) {
  const { t } = useLocale()
  const { authFetch } = useAuth()
  const navigate = useNavigate()
  const names = options.names
  const schools = useNames(options.system_id)
  const limits = options.limits
  const always = useMemo(() => new Map(options.always.map((spell) => [spell.key, spell])), [options.always])
  const [query, setQuery] = useState('')
  const context = { t, names, schools, info: options.spell_info, systemId: options.system_id, query: fold(query.trim()) }

  const chosen = options.chosen
  const [cantrips, setCantrips] = useState(chosen.cantrips.filter((key) => !always.has(key)))
  const [spellbook, setSpellbook] = useState(chosen.spellbook)
  const [prepared, setPrepared] = useState(chosen.prepared.filter((key) => !always.has(key)))
  const [land, setLand] = useState(chosen.land)
  const [initiate, setInitiate] = useState(() =>
    Object.fromEntries(
      options.initiate.map((feat) => {
        const saved = chosen.initiate?.[feat.source] ?? {}
        return [feat.source, { list: feat.list ?? saved.list ?? null, ability: saved.ability ?? null, cantrips: saved.cantrips ?? [], spell: saved.spell ?? null }]
      }),
    ),
  )
  const [species, setSpecies] = useState({ ability: chosen.species?.ability ?? null, cantrip: chosen.species?.cantrip ?? null })
  const [tome, setTome] = useState(chosen.tome)
  const [picks, setPicks] = useState(() => Object.fromEntries(options.picks.map((pick) => [pick.id, chosen.picks?.[pick.id] ?? []])))
  const [errors, setErrors] = useState({})
  const [problem, setProblem] = useState('')
  const [busy, setBusy] = useState(false)

  const hasBook = limits.spellbook !== null
  // A Wizard prepares from its book: the spells in it now, and the ones found in play.
  const inBook = (key) => spellbook.includes(key) || chosen.found.includes(key)
  const preparePool = hasBook ? options.spells.filter(inBook) : options.spells
  // Always-prepared spells by the land chosen right now, for a Circle of the Land.
  const alwaysNow = useMemo(() => {
    const keys = new Map([...always].filter(([, spell]) => spell.from !== options.land?.feature))
    for (const key of (land && options.land?.options[land]) ?? []) {
      keys.set(key, { key, from: options.land.feature })
    }
    return keys
  }, [always, land, options.land])

  // The species' cantrips (with a High Elf's current pick) and spells: known, so not class picks.
  const speciesNow = useMemo(() => {
    const grant = options.species
    const known = new Map()
    for (const spell of grant?.cantrips ?? []) {
      const key = spell.trait === grant.swap?.trait ? (species.cantrip ?? grant.swap.default) : spell.key
      known.set(key, t('characters.spells.knownFrom', { from: names[spell.from]?.name ?? '' }))
    }
    for (const spell of grant?.spells ?? []) {
      known.set(spell.key, t('characters.spells.alwaysFrom', { from: names[spell.from]?.name ?? '' }))
    }
    return known
  }, [options.species, species.cantrip, names, t])
  const given = { ...lockedBy(alwaysNow, names, t), ...Object.fromEntries(speciesNow) }

  // Picked for a feature (only what's in the book, for a Wizard's): they don't count as class picks either.
  const picksNow = Object.fromEntries(options.picks.map((pick) => [pick.id, picks[pick.id].filter((key) => !given[key] && (pick.lists || inBook(key)))]))
  const picked = Object.fromEntries(
    options.picks.flatMap((pick) =>
      picksNow[pick.id].map((key) => [
        key,
        t(!pick.prepared || options.spell_info[key]?.level === 0 ? 'characters.spells.knownFrom' : 'characters.spells.alwaysFrom', { from: pickName(pick, names, t) }),
      ]),
    ),
  )
  const locked = { ...given, ...picked }
  const classPick = (key) => !locked[key]

  // A Book of Shadows holds spells the character doesn't have already, so those show as taken.
  const elsewhere = options.tome
    ? Object.fromEntries(
        [
          ...cantrips.filter(classPick),
          ...prepared.filter(classPick),
          ...alwaysNow.keys(),
          ...speciesNow.keys(),
          ...Object.keys(picked),
          ...Object.values(initiate).flatMap((feat) => [...feat.cantrips, feat.spell].filter(Boolean)),
        ].map((key) => [key, t('characters.spells.already')]),
      )
    : {}
  const tomeNow = { cantrips: tome.cantrips.filter((key) => !elsewhere[key]), rituals: tome.rituals.filter((key) => !elsewhere[key]) }

  function changeBook(next) {
    setSpellbook(next)
    // A spell taken out of the book can't stay prepared.
    setPrepared((list) => list.filter((key) => next.includes(key) || chosen.found.includes(key)))
  }

  async function save(event) {
    event.preventDefault()
    setBusy(true)
    setProblem('')
    try {
      await authFetch(`/tables/${tableId}/characters/${characterId}/spells`, {
        method: 'PUT',
        body: JSON.stringify({
          cantrips: cantrips.filter(classPick),
          prepared: prepared.filter(classPick),
          spellbook: hasBook ? spellbook : null,
          land,
          initiate,
          species,
          tome: tomeNow,
          picks: picksNow,
        }),
      })
      navigate(characterPath(tableId, characterId), { state: { spellsSaved: true } })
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

  const nothing = !limits.caster && options.initiate.length === 0 && !options.species
  // Lists to narrow down: the class's, Magic Initiate's, a High Elf's cantrips.
  const filterable = limits.caster || options.initiate.length > 0 || Boolean(options.species?.swap)

  return (
    <form onSubmit={save} noValidate>
      <Stagger className="grid grid-cols-1 gap-3">
        <Card glass aria-labelledby="spells-title">
          <Plaque>{t('characters.spells.title')}</Plaque>
          <p className="rubric pt-1">{names[options.class]?.name}</p>
          <h1 id="spells-title" className="mt-0.5 text-h1 text-relic wrap-break-word">
            {t('characters.spells.heading', { name: options.name })}
          </h1>
          <p className="mt-1 max-w-prose text-body text-fg">{t(nothing ? 'characters.spells.none' : limits.caster ? 'characters.spells.intro' : 'characters.spells.introOther')}</p>
          {filterable && (
            <div className="mt-1.5 max-w-sm">
              <Field id="spell-filter" label={t('characters.spells.filter')}>
                <input id="spell-filter" type="search" value={query} onChange={(event) => setQuery(event.target.value)} className="field" autoComplete="off" />
              </Field>
            </div>
          )}
        </Card>

        {limits.cantrips > 0 && (
          <Card aria-labelledby="cantrips-title">
            <SectionTitle id="cantrips-title">{t('characters.spells.cantrips')}</SectionTitle>
            <SpellList
              id="cantrips"
              headings={false}
              keys={options.cantrips}
              selected={cantrips.filter(classPick)}
              limit={limits.cantrips}
              locked={locked}
              onChange={setCantrips}
              error={errors.cantrips}
              context={context}
            />
          </Card>
        )}

        {hasBook && (
          <Card aria-labelledby="spellbook-title">
            <SectionTitle id="spellbook-title">{t('characters.spells.spellbook')}</SectionTitle>
            <p className="mt-0.5 max-w-prose text-body-sm text-fg-muted">
              {t('characters.spells.spellbookIntro', { size: limits.spellbook.size })}{' '}
              {Object.entries(limits.spellbook.capacity)
                .filter(([level]) => Number(level) > 1)
                .map(([level, count]) => t('characters.spells.capacity', { level, count }))
                .join(' ')}
            </p>
            <SpellList
              id="spellbook"
              keys={options.spells}
              selected={spellbook}
              limit={limits.spellbook.size}
              locked={Object.fromEntries(chosen.found.map((key) => [key, t('characters.spells.found')]))}
              onChange={changeBook}
              error={errors.spellbook}
              context={context}
            />
          </Card>
        )}

        {limits.prepared > 0 && (
          <Card aria-labelledby="prepared-title">
            <SectionTitle id="prepared-title">{t('characters.spells.prepared')}</SectionTitle>
            <p className="mt-0.5 max-w-prose text-body-sm text-fg-muted">
              {t(hasBook ? 'characters.spells.preparedFromBook' : 'characters.spells.preparedIntro', { level: limits.max_level })}
            </p>
            {hasBook && preparePool.length === 0 ? (
              <p className="mt-1 text-body text-fg-muted">{t('characters.spells.bookFirst')}</p>
            ) : (
              <SpellList
                id="prepared"
                keys={[...new Set([...preparePool, ...[...alwaysNow.keys()].filter((key) => options.spell_info[key]?.level > 0)])]}
                selected={prepared.filter(classPick)}
                limit={limits.prepared}
                locked={locked}
                onChange={setPrepared}
                error={errors.prepared}
                context={context}
              />
            )}
          </Card>
        )}

        {groupPicks(options.picks).map((group) => (
          <PicksCard
            key={group[0].from}
            group={group}
            picked={picksNow}
            given={given}
            inBook={inBook}
            onChange={(id, next) => setPicks({ ...picks, [id]: next })}
            errors={errors}
            context={context}
          />
        ))}

        {options.land && (
          <Card aria-labelledby="land-title">
            <SectionTitle id="land-title">{names[options.land.feature]?.name ?? t('characters.spells.land')}</SectionTitle>
            <p className="mt-0.5 mb-1.5 max-w-prose text-body-sm text-fg-muted">{t('characters.spells.landIntro')}</p>
            <ChoiceGrid legend={t('characters.spells.land')} error={errors.land} errorId="land-error">
              {Object.entries(options.land.options).map(([name, keys]) => (
                <ChoiceCard
                  key={name}
                  name="land"
                  value={name}
                  checked={land === name}
                  onChange={() => setLand(name)}
                  title={t(`characters.spells.lands.${name}`)}
                  meta={keys.map((key) => names[key]?.name ?? key).join(', ')}
                />
              ))}
            </ChoiceGrid>
          </Card>
        )}

        {options.tome && (
          <Card aria-labelledby="tome-title">
            <SectionTitle id="tome-title">{names[options.tome.from]?.name}</SectionTitle>
            <p className="mt-0.5 max-w-prose text-body-sm text-fg-muted">{t('characters.spells.tomeIntro')}</p>
            <SpellList
              id="tome-cantrips"
              keys={options.tome.cantrips}
              selected={tomeNow.cantrips}
              limit={options.tome.limits.cantrips}
              locked={elsewhere}
              onChange={(next) => setTome({ ...tomeNow, cantrips: next })}
              error={errors['tome.cantrips']}
              context={context}
            />
            <SpellList
              id="tome-rituals"
              keys={options.tome.rituals}
              selected={tomeNow.rituals}
              limit={options.tome.limits.rituals}
              locked={elsewhere}
              onChange={(next) => setTome({ ...tomeNow, rituals: next })}
              error={errors['tome.rituals']}
              context={context}
            />
          </Card>
        )}

        {options.invocations.length > 0 && (
          <Card aria-labelledby="invocations-title">
            <SectionTitle id="invocations-title">{t('compendium.groups.invocation')}</SectionTitle>
            <p className="mt-0.5 max-w-prose text-body-sm text-fg-muted">{t('characters.spells.invocationsIntro')}</p>
            <ul className="mt-1 grid grid-cols-1 gap-x-2 sm:grid-cols-2">
              {options.invocations.map((spell) => (
                <KnownSpell key={spell.from} spellKey={spell.key} note={t(spell.uses === 'once' ? 'characters.spells.usesOnce' : 'characters.spells.usesAtWill')} context={context} />
              ))}
            </ul>
          </Card>
        )}

        {options.initiate.map((feat) => (
          <InitiateCard
            key={feat.source}
            feat={feat}
            value={initiate[feat.source]}
            usedLists={Object.entries(initiate)
              .filter(([source]) => source !== feat.source)
              .map(([, choice]) => choice.list)}
            onChange={(next) => setInitiate((all) => ({ ...all, [feat.source]: next }))}
            lists={options.initiate_lists}
            error={errors[`initiate.${feat.source}`]}
            context={context}
          />
        ))}

        {options.species && (
          <SpeciesCard
            species={options.species}
            value={species}
            onChange={setSpecies}
            caster={limits.caster}
            error={errors.species}
            context={context}
          />
        )}

        <Card aria-labelledby="save-title">
          <SectionTitle id="save-title">{t('characters.spells.saveTitle')}</SectionTitle>
          <p className="mt-0.5 max-w-prose text-body-sm text-fg-muted">{t('characters.spells.saveHint')}</p>
          <AnimatePresence>
            {problem && (
              <div className="mt-1.5">
                <Alert>{problem}</Alert>
              </div>
            )}
          </AnimatePresence>
          <div className="mt-2 flex flex-wrap gap-1">
            {!nothing && (
              <Button type="submit" busy={busy}>
                {t(busy ? 'characters.sheet.saving' : 'characters.spells.save')}
              </Button>
            )}
            <ButtonLink to={characterPath(tableId, characterId)} variant="secondary">
              {t('common.cancel')}
            </ButtonLink>
          </div>
        </Card>
      </Stagger>
    </form>
  )
}

/** Spells always prepared, as a tag naming where they come from: { 'spell.bless': 'Life Domain Spells' }. */
function lockedBy(alwaysNow, names, t) {
  return Object.fromEntries([...alwaysNow.values()].map((spell) => [spell.key, t('characters.spells.alwaysFrom', { from: names[spell.from]?.name ?? '' })]))
}

/**
 * Spells as checkboxes, grouped by level, up to `limit`. `locked` spells show checked and can't be
 * changed, with a tag saying why. The filter in the hero narrows every list. Without `headings`,
 * a list of one level shows its level heading to screen readers only (a Cantrips card needn't
 * say "Cantrips" twice on screen).
 */
function SpellList({ id, keys, selected, limit, locked = {}, onChange, error, context, single = false, headings = true }) {
  const { t, names, query } = context
  const { locale } = useLocale()
  const visible = keys.filter((key) => !query || fold(names[key]?.name ?? key).includes(query))
  const byLevel = new Map()
  for (const key of [...visible].sort((a, b) => (names[a]?.name ?? a).localeCompare(names[b]?.name ?? b, locale))) {
    const level = context.info[key]?.level ?? 0
    byLevel.set(level, [...(byLevel.get(level) ?? []), key])
  }
  const levels = [...byLevel.keys()].sort((a, b) => a - b)
  const full = selected.length >= limit

  function toggle(key) {
    if (single) {
      onChange(selected.includes(key) ? [] : [key])
    } else {
      onChange(selected.includes(key) ? selected.filter((one) => one !== key) : [...selected, key])
    }
  }

  return (
    <fieldset className="mt-1.5" aria-describedby={error ? `${id}-error` : undefined}>
      <legend className="text-label text-fg" aria-live="polite">
        {t('characters.spells.count', { picked: selected.length, limit })}
      </legend>
      {visible.length === 0 && <p className="mt-1 text-body-sm text-fg-muted">{t('characters.spells.noMatch')}</p>}
      <div className="mt-1 grid gap-1.5">
        {levels.map((level) => (
          <section key={level} aria-labelledby={`${id}-level-${level}`}>
            <h3 id={`${id}-level-${level}`} className={`rubric mb-0.5 border-b border-line-soft pb-0.5 ${!headings && levels.length === 1 ? 'sr-only' : ''}`}>
              {level === 0 ? t('compendium.spell.cantrips') : t('compendium.spell.level', { level })}
            </h3>
            <ul className="grid grid-cols-1 gap-x-2 sm:grid-cols-2">
              {byLevel.get(level).map((key) => (
                <SpellRow
                  key={key}
                  spellKey={key}
                  checked={Boolean(locked[key]) || selected.includes(key)}
                  disabled={Boolean(locked[key]) || (!selected.includes(key) && full && !single)}
                  tag={locked[key]}
                  onToggle={() => toggle(key)}
                  name={`${id}-spell`}
                  single={single}
                  context={context}
                />
              ))}
            </ul>
          </section>
        ))}
      </div>
      <FieldError id={`${id}-error`} error={error} />
    </fieldset>
  )
}

function SpellRow({ spellKey, checked, disabled, tag, onToggle, name, single, context }) {
  const { names } = context
  const meta = spellMeta(spellKey, context, false)
  const spellName = names[spellKey]?.name ?? spellKey
  return (
    <li className="flex items-start gap-1 py-0.5">
      <label className={`flex min-w-0 flex-1 items-start gap-1 rounded-md px-0.5 ${disabled ? 'text-fg-muted' : 'cursor-pointer text-fg hover:bg-sunken'}`}>
        <input
          type={single ? 'radio' : 'checkbox'}
          name={name}
          value={spellKey}
          checked={checked}
          disabled={disabled}
          onChange={onToggle}
          className="mt-0.5 size-2 shrink-0 accent-(--tg-accent)"
        />
        <span className="min-w-0">
          <span className="block text-body">{spellName}</span>
          {(meta || tag) && (
            <span className="block text-caption text-fg-muted">
              {[meta, tag].filter(Boolean).join(' · ')}
            </span>
          )}
        </span>
      </label>
      <ReadLink spellKey={spellKey} spellName={spellName} context={context} />
    </li>
  )
}

/**
 * The spells one feature lets the player pick: a list for each of its picks (a Warlock's arcanum of
 * each level). A Wizard's come from the spellbook as it is on this page.
 */
function PicksCard({ group, picked, given, inBook, onChange, errors, context }) {
  const { t, names } = context
  const [first] = group
  const id = `pick-${first.id}`
  return (
    <Card aria-labelledby={`${id}-title`}>
      <SectionTitle id={`${id}-title`}>{pickName(first, names, t)}</SectionTitle>
      <p className="mt-0.5 max-w-prose text-body-sm text-fg-muted">{first.style ? t(`characters.spells.styles.${first.style}.intro`) : t(`characters.spells.picks.${first.id.split('-')[0]}`)}</p>
      {group.map((pick) => {
        const keys = pick.lists ? pick.options : pick.options.filter(inBook)
        return keys.length > 0 ? (
          <SpellList
            key={pick.id}
            id={`pick-${pick.id}`}
            keys={keys}
            selected={picked[pick.id]}
            limit={pick.count}
            single={pick.count === 1}
            locked={given}
            onChange={(next) => onChange(pick.id, next)}
            error={errors[`picks.${pick.id}`]}
            context={context}
          />
        ) : (
          <p key={pick.id} className="mt-1.5 text-body text-fg-muted">
            {t(pick.action ? 'characters.spells.pickBookAction' : 'characters.spells.pickBook', { level: pick.levels[0] })}
          </p>
        )
      })}
    </Card>
  )
}

/** One Magic Initiate: its list (fixed by a background, else chosen), ability, two cantrips and a spell. */
function InitiateCard({ feat, value, usedLists, onChange, lists, error, context }) {
  const { t, names } = context
  const title =
    { background: t('characters.spells.initiateBackground'), species: t('characters.spells.initiateSpecies'), invocation: t('characters.spells.initiateInvocation') }[feat.source] ??
    t('characters.spells.initiateLevel', { level: feat.source })
  const list = value.list
  const fieldId = `initiate-${feat.source}`
  return (
    <Card aria-labelledby={`${fieldId}-title`}>
      <SectionTitle id={`${fieldId}-title`}>
        {names['feat.magic-initiate']?.name} · {title}
      </SectionTitle>
      <p className="mt-0.5 max-w-prose text-body-sm text-fg-muted">{t('characters.spells.initiateIntro')}</p>

      {feat.list ? (
        <p className="mt-1 text-body text-fg">{t('characters.spells.initiateList', { list: names[`class.${feat.list}`]?.name ?? feat.list })}</p>
      ) : (
        <fieldset className="mt-1.5">
          <legend className="text-label text-fg">{t('characters.spells.chooseList')}</legend>
          <div className="mt-0.5 flex flex-wrap gap-1">
            {Object.keys(lists).map((option) => (
              <label key={option} className="flex cursor-pointer items-center gap-1 rounded-md border border-line bg-sunken px-1.5 py-1 has-checked:border-accent has-disabled:opacity-60">
                <input
                  type="radio"
                  name={`${fieldId}-list`}
                  checked={list === option}
                  disabled={usedLists.includes(option)}
                  onChange={() => onChange({ ...value, list: option, cantrips: [], spell: null })}
                  className="size-2 accent-(--tg-accent)"
                />
                <span className="text-body text-fg-strong">{names[`class.${option}`]?.name ?? option}</span>
              </label>
            ))}
          </div>
        </fieldset>
      )}

      <AbilityChoice
        name={`${fieldId}-ability`}
        legend={t('characters.spells.initiateAbility')}
        value={value.ability}
        onChange={(ability) => onChange({ ...value, ability })}
        names={names}
      />

      {list && lists[list] && (
        <>
          <SpellList
            id={`${fieldId}-cantrips`}
            keys={lists[list].cantrips}
            selected={value.cantrips}
            limit={2}
            onChange={(cantrips) => onChange({ ...value, cantrips })}
            context={context}
          />
          <SpellList
            id={`${fieldId}-spell`}
            keys={lists[list].spells}
            selected={value.spell ? [value.spell] : []}
            limit={1}
            single
            onChange={([spell]) => onChange({ ...value, spell: spell ?? null })}
            context={context}
          />
        </>
      )}
      <FieldError id={`${fieldId}-error`} error={error} />
    </Card>
  )
}

/** Intelligence, Wisdom or Charisma, as radios: the spellcasting ability for spells outside the class. */
function AbilityChoice({ name, legend, value, onChange, names }) {
  return (
    <fieldset className="mt-1.5">
      <legend className="text-label text-fg">{legend}</legend>
      <div className="mt-0.5 flex flex-wrap gap-1">
        {['int', 'wis', 'cha'].map((ability) => (
          <label key={ability} className="flex cursor-pointer items-center gap-1 rounded-md border border-line bg-sunken px-1.5 py-1 has-checked:border-accent">
            <input type="radio" name={name} checked={value === ability} onChange={() => onChange(ability)} className="size-2 accent-(--tg-accent)" />
            <span className="text-body text-fg-strong">{names[`ability.${ability}`]?.name ?? ability}</span>
          </label>
        ))}
      </div>
    </fieldset>
  )
}

/**
 * The species' spells: the ability to cast them with, what they are now (cantrips known, spells
 * always prepared and how often they're cast without a slot), a High Elf's cantrip to trade, and
 * the spells later levels bring.
 */
function SpeciesCard({ species, value, onChange, caster, error, context }) {
  const { t, names } = context
  const swap = species.swap
  const name = (key) => names[key]?.name ?? key
  const known = [
    ...species.cantrips.filter((spell) => spell.trait !== swap?.trait).map((spell) => ({ key: spell.key })),
    ...species.spells.map((spell) => ({ key: spell.key, note: t(spell.uses === 'proficiency' ? 'characters.spells.usesProficiency' : 'characters.spells.usesOnce') })),
  ]
  return (
    <Card aria-labelledby="species-title" aria-describedby={error ? 'species-error' : undefined}>
      <SectionTitle id="species-title">{name(species.lineage)}</SectionTitle>
      <p className="mt-0.5 max-w-prose text-body-sm text-fg-muted">
        {t('characters.spells.speciesIntro')}
        {caster && ` ${t('characters.spells.speciesNotCounted')}`}
      </p>

      <AbilityChoice
        name="species-ability"
        legend={t('characters.spells.speciesAbility')}
        value={value.ability}
        onChange={(ability) => onChange({ ...value, ability })}
        names={names}
      />

      {known.length > 0 && (
        <ul className="mt-1.5 grid grid-cols-1 gap-x-2 sm:grid-cols-2">
          {known.map((spell) => (
            <KnownSpell key={spell.key} spellKey={spell.key} note={spell.note} context={context} />
          ))}
        </ul>
      )}

      {swap && (
        <>
          <p className="mt-1.5 max-w-prose text-body-sm text-fg-muted">
            {t('characters.spells.speciesSwap', { default: name(swap.default), list: name(`class.${swap.list}`) })}
          </p>
          <SpellList
            id="species-cantrip"
            headings={false}
            keys={swap.options}
            selected={[value.cantrip ?? swap.default]}
            limit={1}
            single
            onChange={([cantrip]) => onChange({ ...value, cantrip: cantrip ?? swap.default })}
            context={context}
          />
        </>
      )}

      {species.upcoming.length > 0 && (
        <p className="mt-1.5 max-w-prose text-caption text-fg-muted">
          {t('characters.spells.speciesLater', {
            list: species.upcoming.map((spell) => t('characters.spells.atLevel', { name: name(spell.key), level: spell.level })).join(', '),
          })}
        </p>
      )}
      <FieldError id="species-error" error={error} />
    </Card>
  )
}

/** A spell the character has without choosing it: its name, details, a note and a link to read it. */
function KnownSpell({ spellKey, note, context }) {
  const { names } = context
  const spellName = names[spellKey]?.name ?? spellKey
  return (
    <li className="flex items-start gap-1 py-0.5">
      <span className="min-w-0 flex-1 px-0.5">
        <span className="block text-body text-fg-strong">{spellName}</span>
        <span className="block text-caption text-fg-muted">{[spellMeta(spellKey, context), note].filter(Boolean).join(' · ')}</span>
      </span>
      <ReadLink spellKey={spellKey} spellName={spellName} context={context} />
    </li>
  )
}

/** A spell's level, school, Ritual and Concentration, as one line. */
function spellMeta(spellKey, { t, schools, info }, withLevel = true) {
  const spell = info[spellKey] ?? {}
  return [
    withLevel && spell.level !== undefined && (spell.level === 0 ? t('compendium.spell.cantrip') : t('compendium.spell.level', { level: spell.level })),
    schools[`magic-school.${spell.school}`]?.name,
    spell.ritual && t('compendium.spell.ritual'),
    spell.concentration && t('compendium.spell.concentration'),
  ]
    .filter(Boolean)
    .join(' · ')
}

/** "Read": the spell's compendium page, in a new tab so the choices stay. */
function ReadLink({ spellKey, spellName, context }) {
  const { t, systemId } = context
  return (
    <a href={entryPath(systemId, spellKey)} target="_blank" rel="noopener" className="shrink-0 rounded-sm px-0.5 text-caption text-link underline hover:text-fg-strong">
      {t('characters.spells.read')}
      <span className="sr-only">
        {' '}
        {spellName} ({t('characters.new.newTab')})
      </span>
    </a>
  )
}

function Unavailable({ result, sheetPath }) {
  const { t } = useLocale()
  if (result.status === 'loading') {
    return (
      <Card glass role="status" className="text-fg-muted">
        <p className="text-body">{t('characters.spells.loading')}</p>
      </Card>
    )
  }
  const status = result.error instanceof ApiError ? result.error.status : 0
  const key = { 404: 'missing', 403: 'notYours' }[status] ?? 'error'
  return (
    <Card glass aria-labelledby="spells-problem">
      <h1 id="spells-problem" className="text-h2 text-fg-strong">
        {t(key === 'notYours' ? 'characters.spells.notYoursTitle' : key === 'missing' ? 'characters.levelUp.unavailable.missingTitle' : 'characters.sheet.errorTitle')}
      </h1>
      <p className="mt-1 text-body text-fg">
        {key === 'error' ? t('common.serverDown') : t(key === 'notYours' ? 'characters.spells.notYoursBody' : 'characters.levelUp.unavailable.missingBody')}
      </p>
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

