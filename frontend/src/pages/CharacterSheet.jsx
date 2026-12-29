import { useState } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom'
import AppShell from '../components/AppShell'
import { CastDialog, SpellChips } from '../components/CastSpells'
import ConfirmDialog from '../components/ConfirmDialog'
import { EntryLink, EntryLinks } from '../components/CompendiumParts'
import { Rule } from '../components/Ornaments'
import { AttacksCard, InventoryCard } from '../components/InventoryCards'
import { UsesCard, VitalsCard } from '../components/PlayCards'
import { Button, ButtonLink, Card, Field, Plaque, SectionTitle, Spinner, Stagger } from '../components/ui'
import { useAuth } from '../context/AuthContext'
import { useLocale } from '../i18n/LocaleContext'
import { ApiError } from '../lib/api'
import { choicesPath, groupPicks, isStyleOption, itemName, levelUpPath, pickName, resourceValue, signed, spellsPath } from '../lib/characters'
import { useDistance } from '../lib/compendium'
import { describedBy } from '../lib/forms'
import { useApi, useCachedApi } from '../lib/useApi'
import { castMessage, useCasting } from '../lib/useCasting'
import { useSheetActions } from '../lib/useSheetActions'
import { useTitle } from '../lib/useTitle'

/**
 * A character sheet: what the character is, its six abilities, the numbers used in play and
 * where each comes from. Its player can rename or delete it and take the levels the game master
 * grants; the game master reads it and grants levels. Both change what happens in play (hit points,
 * slots, conditions) and what the character carries, and the page keeps up with what the other one
 * does.
 */
export default function CharacterSheet() {
  const { id, characterId } = useParams()
  const { t } = useLocale()
  const result = useApi(`/tables/${id}/characters/${characterId}`, { live: { table: id, character: characterId } })
  useTitle(result.data?.name ?? t('characters.sheet.title'))

  return (
    <AppShell busy={result.status === 'loading'}>
      <Link to={`/tables/${id}`} className="mb-2 inline-block rounded-sm text-body-sm text-link underline hover:text-fg-strong">
        {t('characters.backToTableShort')}
      </Link>
      {result.status === 'ready' ? (
        <Sheet character={result.data} tableId={id} onChange={result.reload} onData={result.set} />
      ) : (
        <SheetUnavailable result={result} tableId={id} />
      )}
    </AppShell>
  )
}

function Sheet({ character, tableId, onChange, onData }) {
  const { t } = useLocale()
  const control = useSheetActions(tableId, character.id, onData)
  const sheet = character.sheet
  const names = sheet.names
  // { key, name } for the shared compendium links.
  const entry = (key) => key && { key, name: names[key]?.name ?? key, attunement: names[key]?.attunement, missing: !names[key] }
  const systemId = character.system_id
  const context = { t, names, entry, systemId }

  const className = names[sheet.class]?.name
  const identity = [
    t('characters.sheet.levelN', { level: sheet.level }),
    sheet.subclass ? t('characters.sheet.classWithSubclass', { class: className, subclass: names[sheet.subclass]?.name ?? '' }) : className,
    // A lineage's name already says its species ("Elven Lineage: High Elf").
    (sheet.subspecies && names[sheet.subspecies]?.name) || names[sheet.species]?.name,
  ]
    .filter(Boolean)
    .join(' · ')

  // The ones that run out are counted with the slots, above; a 0 is one still to come.
  const counted = sheet.play.uses.map((use) => use.resource)
  const resources = Object.entries(sheet.resources ?? {}).filter(([key, value]) => value !== 0 && !counted.includes(key))

  const choices = sheet.choices && <ChoicesCard character={character} tableId={tableId} choices={sheet.choices} context={context} />

  return (
    <Stagger className="grid grid-cols-1 gap-3">
      <Card glass aria-labelledby="character-title">
        <Plaque>{t('characters.sheet.title')}</Plaque>
        <p className="rubric pt-1">{identity}</p>
        <h1 id="character-title" className="mt-0.5 text-h1 text-relic wrap-break-word">
          {character.name}
        </h1>
        <p className="mt-1 text-body-sm text-fg-muted">
          {t('characters.sheet.byline', { background: names[sheet.background]?.name ?? '', player: character.player.name })}
        </p>
        {!character.can_edit && (
          <p className="mt-1.5 flex max-w-prose items-start gap-1 rounded-md border border-line-soft bg-sunken px-1 py-0.5 text-body-sm text-fg-muted">
            <span aria-hidden="true" className="mt-[0.45em] size-0.5 shrink-0 rotate-45 bg-ornament" />
            <span>{t('characters.sheet.readOnly')}</span>
          </p>
        )}
        <JustLeveled />
        <LevelStatus character={character} tableId={tableId} onChange={onChange} />
        {character.can_edit && <OwnerActions character={character} tableId={tableId} onChange={onChange} />}
      </Card>

      {/* Up here while something is missing, among the details once it's all chosen. */}
      {!sheet.choices?.complete && choices}

      <VitalsCard play={sheet.play} control={control.play} context={context} />
      <UsesCard play={sheet.play} control={control.play} context={context} />
      <AttacksCard attacks={sheet.attacks} items={sheet.inventory.items} context={context} />

      <Card aria-labelledby="abilities-title">
        <SectionTitle id="abilities-title">{t('characters.sheet.abilities')}</SectionTitle>
        <ul className="mt-1.5 grid grid-cols-2 gap-1 sm:grid-cols-3 lg:grid-cols-6">
          {sheet.abilities.map((ability) => (
            <li key={ability.key} className="rounded-md border border-line-soft bg-sunken p-1 text-center">
              <span className="block text-caption font-semibold tracking-wider text-fg-muted uppercase">
                <abbr title={names[ability.key]?.name} className="no-underline">
                  {names[ability.key]?.short ?? ability.index.toUpperCase()}
                </abbr>
              </span>
              <span className="block font-title text-h1 text-fg-strong tabular-nums">{signed(ability.modifier)}</span>
              <span className="block text-body-sm text-fg tabular-nums">{ability.score}</span>
              <span className="mt-0.5 block text-caption text-fg-muted tabular-nums">
                {t('characters.sheet.saveBonus', { bonus: signed(ability.save) })}
                {ability.save_proficient && <ProficientMark label={t('characters.sheet.proficient')} />}
              </span>
            </li>
          ))}
        </ul>
        <AbilityItems sheet={sheet} context={context} />
        {sheet.abilities_rolled && <RolledNote rolls={sheet.abilities_rolled} t={t} />}
      </Card>

      <CombatCard sheet={sheet} context={context} />
      {resources.length > 0 && <ResourcesCard resources={resources} t={t} />}

      <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
        <SkillsCard sheet={sheet} names={names} t={t} />
        <div className="grid grid-cols-1 content-start gap-3">
          {sheet.spellcasting && <SpellcastingCard spellcasting={sheet.spellcasting} context={context} />}
          <ProficienciesCard sheet={sheet} context={context} />
        </div>
      </div>

      {sheet.spells && <SpellsCard character={character} tableId={tableId} control={control.spells} context={context} onChange={onChange} />}
      {sheet.choices?.complete && choices}
      <InventoryCard inventory={sheet.inventory} control={control.inventory} context={context} />
      <FeaturesCard sheet={sheet} context={context} />
      {sheet.levels?.length > 0 && <LevelsCard sheet={sheet} context={context} />}
    </Stagger>
  )
}

/** Right after a level is taken (what it gave), or spells or choices are saved, read out once. */
function JustLeveled() {
  const { t } = useLocale()
  const state = useLocation().state
  const taken = state?.levelUp
  if (state?.spellsSaved || state?.choicesSaved) {
    return (
      <p role="status" className="mt-1.5 flex max-w-prose items-start gap-1 rounded-md border border-accent/60 bg-accent/10 px-1 py-0.5 text-body-sm text-fg">
        <span aria-hidden="true" className="mt-[0.45em] size-0.5 shrink-0 rotate-45 bg-accent" />
        <span>{t(state.spellsSaved ? 'characters.sheet.spellsSaved' : 'characters.sheet.choicesSaved')}</span>
      </p>
    )
  }
  if (!taken) {
    return null
  }
  const { method, value, gain } = taken.hit_points
  return (
    <p role="status" className="mt-1.5 flex max-w-prose items-start gap-1 rounded-md border border-accent/60 bg-accent/10 px-1 py-0.5 text-body-sm text-fg">
      <span aria-hidden="true" className="mt-[0.45em] size-0.5 shrink-0 rotate-45 bg-accent" />
      <span>
        {t('characters.sheet.leveled', { level: taken.level })}{' '}
        {t(method === 'roll' ? 'characters.sheet.leveledRoll' : 'characters.sheet.leveledFixed', { value, gain })}
      </span>
    </p>
  )
}

/**
 * Levels: the player sees one waiting and takes it; the game master grants the next one, sees
 * what's still waiting and can take back a level not yet taken.
 */
function LevelStatus({ character, tableId, onChange }) {
  const { t } = useLocale()
  const { authFetch } = useAuth()
  const [busy, setBusy] = useState(null)
  const [error, setError] = useState('')
  const waiting = character.granted_level - character.level
  const showWaiting = waiting > 0 && !character.can_level_up
  if (!character.can_level_up && !character.can_grant && !showWaiting) {
    return null
  }

  async function send(method) {
    setBusy(method)
    setError('')
    try {
      await authFetch(`/tables/${tableId}/characters/${character.id}/grant`, { method })
      onChange()
    } catch (problem) {
      setError(problem instanceof ApiError && problem.status !== 500 ? problem.message : t('common.serverRetry'))
    } finally {
      setBusy(null)
    }
  }

  return (
    <div className="mt-1.5 grid gap-1">
      {character.can_level_up && (
        <p className="text-body-sm text-fg">{t('characters.sheet.levelReady', { count: waiting, level: character.granted_level })}</p>
      )}
      {showWaiting && (
        <p className="text-body-sm text-fg-muted">
          {t('characters.sheet.levelWaiting', { count: waiting, level: character.granted_level, player: character.player.name })}
        </p>
      )}
      <div className="flex flex-wrap gap-1">
        {character.can_level_up && (
          <ButtonLink to={levelUpPath(tableId, character.id)} size="sm">
            {t('characters.sheet.levelUp', { level: character.level + 1 })}
          </ButtonLink>
        )}
        {character.can_grant && (
          <Button variant={character.can_level_up ? 'secondary' : 'primary'} size="sm" busy={busy === 'POST'} disabled={busy !== null} onClick={() => send('POST')}>
            {t('characters.sheet.grant', { level: character.granted_level + 1 })}
          </Button>
        )}
        {character.can_take_back && (
          <Button variant="secondary" size="sm" busy={busy === 'DELETE'} disabled={busy !== null} onClick={() => send('DELETE')}>
            {t('characters.sheet.takeBack', { level: character.granted_level })}
          </Button>
        )}
      </div>
      {error && (
        <p role="alert" className="text-body-sm text-danger">
          {error}
        </p>
      )}
    </div>
  )
}

/** Sneak Attack, Rage Damage, Weapon Masteries and the like, from the class table at this level. */
function ResourcesCard({ resources, t }) {
  const distance = useDistance()
  return (
    <Card aria-labelledby="resources-title">
      <SectionTitle id="resources-title">{t('characters.sheet.resources')}</SectionTitle>
      <dl className="mt-1.5 grid grid-cols-2 gap-1 sm:grid-cols-4">
        {resources.map(([key, value]) => (
          <div key={key} className="flex flex-col rounded-md border border-line-soft bg-sunken p-1 text-center">
            <dt className="order-2 text-caption font-semibold text-fg-muted">{t(`characters.resources.${key}`)}</dt>
            <dd className="order-1 font-title text-h2 text-fg-strong tabular-nums">{resourceValue(key, value, distance)}</dd>
          </div>
        ))}
      </dl>
    </Card>
  )
}

/** Each level after the first: its hit points (fixed or the roll, for the game master to see) and choices. */
function LevelsCard({ sheet, context }) {
  const { t, names, entry, systemId } = context
  const abilityName = (ability) => names[`ability.${ability}`]?.name ?? ability.toUpperCase()
  return (
    <Card aria-labelledby="levels-title">
      <SectionTitle id="levels-title">{t('characters.sheet.history')}</SectionTitle>
      <ol className="mt-1.5 divide-y divide-line-soft">
        {sheet.levels.map((step) => {
          const hp = step.hit_points
          const style = isStyleOption(step.fighting_style) ? step.fighting_style : null
          const picked = [step.subclass, step.feat, ...(step.skills ?? []), !style && step.fighting_style].filter(Boolean).map(entry)
          const plus = (increase) => Object.entries(increase ?? {}).map(([ability, amount]) => `${abilityName(ability)} +${amount}`)
          const increase = plus(step.increase)
          return (
            <li key={step.level} className="grid gap-x-2 gap-y-0.5 py-1 sm:grid-cols-[minmax(0,6rem)_minmax(0,1fr)]">
              <span className="text-label text-fg-strong">{t('characters.sheet.levelN', { level: step.level })}</span>
              <span className="min-w-0 text-body text-fg">
                <span className="tabular-nums">
                  {t(hp.method === 'roll' ? 'characters.sheet.historyRoll' : 'characters.sheet.historyFixed', {
                    value: hp.value,
                    gain: hp.gain,
                    die: sheet.hit_dice.die,
                  })}
                </span>
                {picked.length > 0 && (
                  <span className="block">
                    <EntryLinks systemId={systemId} entries={picked} />
                    {increase.length > 0 && <span className="text-fg-muted"> ({increase.join(', ')})</span>}
                  </span>
                )}
                {style && <span className="block">{t(`characters.spells.styles.${style}.name`)}</span>}
                {step.raised && (
                  <span className="block">
                    <EntryLinks systemId={systemId} entries={[entry(step.raised.key)]} />
                    <span className="text-fg-muted"> ({plus(step.raised.increase).join(', ')})</span>
                  </span>
                )}
              </span>
            </li>
          )
        })}
      </ol>
    </Card>
  )
}

/**
 * What was chosen inside the class features and species traits, and what's still open. Its player
 * opens the Choices page from here. Languages and tools show with the proficiencies.
 */
function ChoicesCard({ character, tableId, choices, context }) {
  const { t, names, entry, systemId } = context
  const missing = choices.missing
  const parts = [
    missing.order && names[choices.from.order]?.name,
    missing.fighting_style && t('characters.sheet.choicesMissing.fighting_style'),
    missing.mastery > 0 && t('characters.sheet.choicesMissing.mastery', { count: missing.mastery }),
    missing.invocations > 0 && t('characters.sheet.choicesMissing.invocations', { count: missing.invocations }),
    ...missing.invocation_targets.map((key) => t('characters.sheet.choicesMissing.target', { name: names[key]?.name ?? key })),
    missing.metamagic > 0 && t('characters.sheet.choicesMissing.metamagic', { count: missing.metamagic }),
    missing.species_skill && t('characters.sheet.choicesMissing.trait', { trait: names[choices.from.species_skill]?.name ?? '' }),
    missing.species_feat && t('characters.sheet.choicesMissing.trait', { trait: names[choices.from.species_feat]?.name ?? '' }),
    missing.expertise > 0 && t('characters.sheet.choicesMissing.expertise', { count: missing.expertise }),
    missing.tools > 0 && t('characters.sheet.choicesMissing.tools', { count: missing.tools }),
    missing.languages > 0 && t('characters.sheet.choicesMissing.languages', { count: missing.languages }),
  ].filter(Boolean)
  const links = (keys) => <EntryLinks systemId={systemId} entries={keys.map(entry)} />
  const rows = [
    choices.order && { label: names[choices.from.order]?.name, value: t(`characters.choices.orders.${choices.order}.name`) },
    choices.fighting_style && { label: t('characters.levelUp.fightingStyle'), value: links([choices.fighting_style]) },
    choices.mastery.length > 0 && {
      label: t('characters.sheet.mastery'),
      value: (
        <ul className="grid gap-0.5">
          {choices.mastery.map((weapon) => (
            <li key={weapon.key}>
              {links([weapon.key])}
              {weapon.mastery && <> · {links([weapon.mastery])}</>}
            </li>
          ))}
        </ul>
      ),
    },
    choices.invocations.length > 0 && {
      label: names[choices.from.invocations]?.name,
      value: (
        <ul className="grid gap-0.5">
          {choices.invocations.map((one) => (
            <li key={`${one.key}-${one.target}`}>
              {links([one.key])}
              {one.target && <> · {links([one.target])}</>}
              {one.skills?.length > 0 && <> ({links(one.skills)})</>}
            </li>
          ))}
        </ul>
      ),
    },
    choices.metamagic.length > 0 && {
      label: names[choices.from.metamagic]?.name,
      value: (
        <ul className="grid gap-0.5">
          {choices.metamagic.map((one) => (
            <li key={one.key}>
              {links([one.key])} <span className="text-fg-muted">· {t('compendium.units.sorceryPoints', { count: one.cost })}</span>
            </li>
          ))}
        </ul>
      ),
    },
    choices.species_skill && { label: names[choices.from.species_skill]?.name, value: links([choices.species_skill]) },
    choices.species_feat && {
      label: names[choices.from.species_feat]?.name,
      value: (
        <>
          {links([choices.species_feat.key])}
          {choices.species_feat.skills.length > 0 && <> ({links(choices.species_feat.skills)})</>}
        </>
      ),
    },
    choices.expertise.length > 0 && { label: t('characters.sheet.expertise'), value: links(choices.expertise) },
  ].filter(Boolean)
  // With nothing to show or do, there's no card: a game master reading a sheet without such choices.
  if (!character.can_edit && parts.length === 0 && rows.length === 0) {
    return null
  }

  return (
    <Card aria-labelledby="choices-title">
      <div className="flex flex-wrap items-center justify-between gap-1">
        <SectionTitle id="choices-title">{t('characters.sheet.choices')}</SectionTitle>
        {character.can_edit && (
          <ButtonLink to={choicesPath(tableId, character.id)} size="sm" variant={choices.complete ? 'secondary' : 'primary'}>
            {t(choices.complete ? 'characters.sheet.changeChoices' : 'characters.sheet.makeChoices')}
          </ButtonLink>
        )}
      </div>
      {parts.length > 0 && (
        <p className="mt-1 max-w-prose text-body-sm text-fg">
          {t(character.can_edit ? 'characters.sheet.spellsToChoose' : 'characters.sheet.spellsToChooseOther', { list: parts.join(', ') })}
        </p>
      )}
      {rows.length > 0 ? (
        <dl className="mt-1.5 grid grid-cols-1 gap-x-2 gap-y-1 sm:grid-cols-[minmax(0,10rem)_minmax(0,1fr)]">
          {rows.map((row) => (
            <div key={row.label} className="contents">
              <dt className="text-label text-fg-muted">{row.label}</dt>
              <dd className="min-w-0 text-body text-fg">{row.value}</dd>
            </div>
          ))}
        </dl>
      ) : (
        parts.length === 0 && <p className="mt-1 text-body-sm text-fg-muted">{t('characters.sheet.choicesElsewhere')}</p>
      )}
    </Card>
  )
}

/**
 * The spells: cantrips, prepared by level, always prepared, a Wizard's spellbook, the land and
 * each Magic Initiate. The player and the game master cast them from here. Its player opens the
 * Spells page from here too; the game master adds spells the character found in play to a spellbook.
 */
function SpellsCard({ character, tableId, control, context, onChange }) {
  const { t, names } = context
  const { spells, play, armor_notes: armorNotes } = character.sheet
  const cast = useCasting(play, control)
  const chips = (id, keys, note) => <SpellChips id={id} keys={keys} note={note} cast={cast} context={context} />
  const missing = spells.missing
  const parts = [
    missing.cantrips > 0 && t('characters.sheet.spellsMissing.cantrips', { count: missing.cantrips }),
    missing.prepared > 0 && t('characters.sheet.spellsMissing.prepared', { count: missing.prepared }),
    missing.spellbook > 0 && t('characters.sheet.spellsMissing.spellbook', { count: missing.spellbook }),
    missing.land && t('characters.sheet.spellsMissing.land'),
    missing.initiate && t('characters.sheet.spellsMissing.initiate', { feat: names['feat.magic-initiate']?.name ?? '' }),
    missing.tome && t('characters.sheet.spellsMissing.tome', { name: names[spells.tome.from]?.name ?? '' }),
    ...groupPicks(spells.picks.filter((pick) => missing.picks.includes(pick.id))).map(([pick]) => t('characters.sheet.spellsMissing.tome', { name: pickName(pick, names, t) })),
    missing.species && t('characters.sheet.spellsMissing.species', { trait: names[spells.species.trait]?.name ?? '' }),
  ].filter(Boolean)
  const byLevel = (keys) => {
    const groups = new Map()
    for (const key of keys) {
      const level = spells.levels[key] ?? 0
      groups.set(level, [...(groups.get(level) ?? []), key])
    }
    return [...groups.entries()].sort(([a], [b]) => a - b)
  }
  const rows = [
    spells.cantrips.length > 0 && { id: 'cantrips', label: t('characters.sheet.cantrips'), keys: spells.cantrips },
    ...byLevel(spells.prepared).map(([level, keys]) => ({ id: `level-${level}`, label: t('characters.sheet.preparedLevel', { level }), keys })),
    spells.always.length > 0 && { id: 'always', label: t('characters.sheet.alwaysPrepared'), keys: spells.always.map((spell) => spell.key) },
  ].filter(Boolean)
  const invocationUses = Object.fromEntries(spells.invocations.map((spell) => [spell.key, spell.uses]))

  return (
    <Card aria-labelledby="spells-title" aria-busy={control.busy !== null}>
      <div className="flex flex-wrap items-center justify-between gap-1">
        <SectionTitle id="spells-title">{t('characters.sheet.spells')}</SectionTitle>
        <div className="flex items-center gap-1">
          {control.busy && <Spinner className="text-fg-muted" />}
          {character.can_edit && (
            <ButtonLink to={spellsPath(tableId, character.id)} size="sm" variant={spells.complete ? 'secondary' : 'primary'}>
              {t(spells.complete ? 'characters.sheet.changeSpells' : 'characters.sheet.chooseSpells')}
            </ButtonLink>
          )}
        </div>
      </div>
      <p role="status" className="sr-only">
        {castMessage(control.result, t)}
      </p>
      {play.slots.length > 0 && (
        <p className="mt-0.5 text-body-sm text-fg-muted tabular-nums">
          {t('characters.casting.slotsLeft')}{' '}
          {play.slots.map((slot) => t('characters.casting.slotsLevel', { level: slot.level, left: slot.left, max: slot.max })).join(' · ')}
        </p>
      )}
      {cast.blocked && <p className="mt-0.5 text-body-sm text-danger">{t('characters.casting.blocked')}</p>}
      {armorNotes.includes('untrained') && <p className="mt-0.5 max-w-prose text-body-sm text-danger">{t('characters.sheet.armorNotes.untrained')}</p>}
      {parts.length > 0 && (
        <p className="mt-1 max-w-prose text-body-sm text-fg">
          {t(character.can_edit ? 'characters.sheet.spellsToChoose' : 'characters.sheet.spellsToChooseOther', { list: parts.join(', ') })}
        </p>
      )}

      {rows.length > 0 && (
        <dl className="mt-1.5 grid grid-cols-1 gap-x-2 gap-y-1 sm:grid-cols-[minmax(0,10rem)_minmax(0,1fr)]">
          {rows.map((row) => (
            <div key={row.label} className="contents">
              <dt className="text-label text-fg-muted sm:pt-1">{row.label}</dt>
              <dd className="min-w-0">{chips(row.id, row.keys)}</dd>
            </div>
          ))}
        </dl>
      )}
      {spells.always.length > 0 && (
        <p className="mt-1 text-caption text-fg-muted">
          {t('characters.sheet.alwaysFrom', {
            from: [...new Set(spells.always.map((spell) => names[spell.from]?.name).filter(Boolean))].join(', '),
          })}
          {spells.land && ` · ${t(`characters.spells.lands.${spells.land}`)}`}
        </p>
      )}

      {groupPicks(spells.picks.filter((pick) => pick.spells.length > 0)).map((group) => (
        <PickedSpells key={group[0].from} group={group} spells={spells} chips={chips} context={context} />
      ))}

      {spells.spellbook !== null && (
        <Spellbook character={character} tableId={tableId} spells={spells} chips={chips} casting={play.casting} context={context} onChange={onChange} />
      )}

      {spells.tome && spells.tome.cantrips.length + spells.tome.rituals.length > 0 && (
        <section aria-labelledby="tome-title" className="mt-2 border-t border-line-soft pt-1.5">
          <h3 id="tome-title" className="rubric">
            {names[spells.tome.from]?.name}
          </h3>
          <div className="mt-0.5">{chips('tome', [...spells.tome.cantrips, ...spells.tome.rituals])}</div>
        </section>
      )}

      {spells.invocations.length > 0 && (
        <section aria-labelledby="invocation-spells" className="mt-2 border-t border-line-soft pt-1.5">
          <h3 id="invocation-spells" className="rubric">
            {t('compendium.groups.invocation')}
          </h3>
          <div className="mt-0.5">
            {chips('invocations', Object.keys(invocationUses), (key) => t(invocationUses[key] === 'once' ? 'characters.spells.usesOnce' : 'characters.spells.usesAtWill'))}
          </div>
        </section>
      )}

      {spells.initiate.map((feat) => (
        <section key={feat.source} aria-labelledby={`initiate-${feat.source}`} className="mt-2 border-t border-line-soft pt-1.5">
          <h3 id={`initiate-${feat.source}`} className="rubric">
            {names['feat.magic-initiate']?.name}
            {feat.list && ` (${names[`class.${feat.list}`]?.name ?? feat.list})`}
          </h3>
          {feat.ability ? (
            <p className="mt-0.5 text-body-sm text-fg-muted tabular-nums">
              {t('characters.sheet.initiateNumbers', {
                ability: names[`ability.${feat.ability}`]?.name ?? feat.ability,
                dc: feat.save_dc,
                attack: signed(feat.attack_bonus),
              })}
            </p>
          ) : null}
          {feat.cantrips.length + (feat.spell ? 1 : 0) > 0 && (
            <div className="mt-0.5">{chips(`initiate-${feat.source}`, [...feat.cantrips, feat.spell].filter(Boolean))}</div>
          )}
        </section>
      ))}

      {spells.species && <SpeciesSpells species={spells.species} chips={chips} context={context} />}
      <CastDialog cast={cast} context={context} />
    </Card>
  )
}

/** The spells picked for one feature, like a Warlock's Mystic Arcanum, and how each is cast without a slot. */
function PickedSpells({ group, spells, chips, context }) {
  const { t, names } = context
  const [first] = group
  const id = `pick-${first.id}`
  const note = {
    once: () => t('characters.spells.usesOnce'),
    rest: () => t('characters.spells.usesRest'),
    'at-will': (key) => t('characters.spells.usesAtLevel', { level: spells.levels[key] }),
  }[first.cast]
  return (
    <section aria-labelledby={id} className="mt-2 border-t border-line-soft pt-1.5">
      <h3 id={id} className="rubric">
        {pickName(first, names, t)}
      </h3>
      <div className="mt-0.5">
        {chips(
          id,
          group.flatMap((pick) => pick.spells),
          note,
        )}
      </div>
    </section>
  )
}

/**
 * The species' spells: cast with their own ability, cantrips known, spells always prepared with
 * how often each is cast without a slot, and what later levels bring.
 */
function SpeciesSpells({ species, chips, context }) {
  const { t, names } = context
  const uses = Object.fromEntries(species.spells.map((spell) => [spell.key, spell.uses]))
  return (
    <section aria-labelledby="species-spells" className="mt-2 border-t border-line-soft pt-1.5">
      <h3 id="species-spells" className="rubric">
        {names[species.lineage]?.name}
      </h3>
      {species.ability && (
        <p className="mt-0.5 text-body-sm text-fg-muted tabular-nums">
          {t('characters.sheet.initiateNumbers', {
            ability: names[`ability.${species.ability}`]?.name ?? species.ability,
            dc: species.save_dc,
            attack: signed(species.attack_bonus),
          })}
        </p>
      )}
      {species.cantrips.length + species.spells.length > 0 && (
        <dl className="mt-1 grid grid-cols-1 gap-x-2 gap-y-1 sm:grid-cols-[minmax(0,10rem)_minmax(0,1fr)]">
          {species.cantrips.length > 0 && (
            <div className="contents">
              <dt className="text-label text-fg-muted sm:pt-1">{t('characters.sheet.cantrips')}</dt>
              <dd className="min-w-0">{chips('species-cantrips', species.cantrips)}</dd>
            </div>
          )}
          {species.spells.length > 0 && (
            <div className="contents">
              <dt className="text-label text-fg-muted sm:pt-1">{t('characters.sheet.alwaysPrepared')}</dt>
              <dd className="min-w-0">{chips('species', Object.keys(uses), (key) => t('characters.sheet.speciesUses', { count: uses[key] }))}</dd>
            </div>
          )}
        </dl>
      )}
      {species.upcoming.length > 0 && (
        <p className="mt-1 text-caption text-fg-muted">
          {t('characters.spells.speciesLater', {
            list: species.upcoming.map((spell) => t('characters.spells.atLevel', { name: names[spell.key]?.name ?? spell.key, level: spell.level })).join(', '),
          })}
        </p>
      )}
    </section>
  )
}

/** A Wizard's spellbook, with the spells found in play; the game master adds and removes those. */
function Spellbook({ character, tableId, spells, chips, casting, context, onChange }) {
  const { t, entry, systemId } = context
  const { authFetch } = useAuth()
  const [adding, setAdding] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const learned = spells.spellbook.filter((key) => !spells.found.includes(key))
  // Prepared ones are cast from the list above.
  const rituals = spells.spellbook.filter((key) => casting[key]?.ways.length === 1 && casting[key].ways[0].way === 'ritual')

  async function send(method, path, body) {
    setBusy(true)
    setError('')
    try {
      await authFetch(`/tables/${tableId}/characters/${character.id}/spellbook${path}`, { method, body: body && JSON.stringify(body) })
      setAdding('')
      onChange()
    } catch (problem) {
      setError(problem instanceof ApiError && problem.status === 422 ? (problem.data?.errors?.spell?.[0] ?? problem.message) : t('common.serverRetry'))
    } finally {
      setBusy(false)
    }
  }

  return (
    <section aria-labelledby="spellbook-title" className="mt-2 border-t border-line-soft pt-1.5">
      <h3 id="spellbook-title" className="rubric">
        {t('characters.sheet.spellbook', { count: spells.spellbook.length })}
      </h3>
      {spells.spellbook.length === 0 ? (
        <p className="mt-0.5 text-body text-fg-muted">{t('characters.sheet.spellbookEmpty')}</p>
      ) : (
        <p className="mt-0.5 text-body text-fg">
          <EntryLinks systemId={systemId} entries={learned.map(entry)} />
        </p>
      )}
      {spells.found.length > 0 && (
        <ul className="mt-1 grid gap-0.5">
          {spells.found.map((key) => (
            <li key={key} className="flex flex-wrap items-baseline gap-1 text-body">
              <EntryLink systemId={systemId} entry={entry(key)} />
              <span className="text-caption text-fg-muted">{t('characters.spells.found')}</span>
              {character.is_game_master && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => send('DELETE', `/${encodeURIComponent(key)}`)}
                  className="rounded-sm text-caption text-link underline hover:text-fg-strong disabled:opacity-60"
                >
                  {t('characters.sheet.removeFound')}
                  <span className="sr-only"> {entry(key)?.name}</span>
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
      {rituals.length > 0 && (
        <div className="mt-1">
          <p className="mb-0.5 text-body-sm text-fg-muted">{t('characters.casting.bookRituals')}</p>
          {chips('book', rituals)}
        </div>
      )}
      {character.is_game_master && (
        <FoundSpellForm
          systemId={systemId}
          maxLevel={spells.limits.max_level}
          inBook={spells.spellbook}
          value={adding}
          onChange={setAdding}
          busy={busy}
          onAdd={() => send('POST', '', { spell: adding })}
        />
      )}
      {error && (
        <p role="alert" className="mt-1 text-body-sm text-danger">
          {error}
        </p>
      )}
    </section>
  )
}

/** The game master's form: a Wizard spell the character could cast, not yet in the book. */
function FoundSpellForm({ systemId, maxLevel, inBook, value, onChange, busy, onAdd }) {
  const { t, locale } = useLocale()
  const list = useCachedApi(`/systems/${systemId}/entries?kind=spell`)
  const options = (list.data ?? [])
    .filter((spell) => spell.data?.level >= 1 && spell.data.level <= maxLevel)
    .filter((spell) => (spell.data.classes ?? []).some((one) => one.index === 'wizard') && !inBook.includes(spell.key))
    .sort((a, b) => a.data.level - b.data.level || a.name.localeCompare(b.name, locale))
  return (
    <div className="mt-1.5 flex flex-wrap items-end gap-1">
      <div className="min-w-0 flex-1 sm:max-w-sm">
        <Field id="found-spell" label={t('characters.sheet.addFound')}>
          <select id="found-spell" value={value} onChange={(event) => onChange(event.target.value)} className="field">
            <option value="">{t('characters.abilities.pick')}</option>
            {options.map((spell) => (
              <option key={spell.key} value={spell.key}>
                {t('characters.sheet.foundOption', { name: spell.name, level: spell.data.level })}
              </option>
            ))}
          </select>
        </Field>
      </div>
      <Button size="sm" variant="secondary" disabled={!value || busy} busy={busy} onClick={onAdd}>
        {t('characters.sheet.addFoundButton')}
      </Button>
    </div>
  )
}

function ProficientMark({ label }) {
  return (
    <span title={label} className="ml-0.5 inline-block size-0.75 rotate-45 bg-ornament align-middle">
      <span className="sr-only">{label}</span>
    </span>
  )
}

/** The magic items behind the scores, saves and checks above, so a 19 doesn't come out of nowhere. */
function AbilityItems({ sheet, context }) {
  const { t, names, entry, systemId } = context
  const notes = [
    ...sheet.abilities
      .filter((ability) => ability.item)
      .map((ability) => ({
        key: ability.item,
        text: t('characters.sheet.itemScore', { ability: names[ability.key]?.name ?? '', from: ability.natural, to: ability.score }),
      })),
    ...sheet.save_items.map((key) => ({ key, text: t('characters.sheet.itemSaves') })),
    ...sheet.check_items.map((key) => ({ key, text: t('characters.sheet.itemChecks') })),
  ]
  if (notes.length === 0) {
    return null
  }
  return (
    <ul className="mt-1 grid gap-0.5 text-body-sm text-fg">
      {notes.map((note) => (
        <li key={note.key + note.text} className="flex items-start gap-1">
          <span aria-hidden="true" className="mt-[0.5em] size-0.5 shrink-0 rotate-45 bg-ornament" />
          <span>
            <EntryLink systemId={systemId} entry={entry(note.key)} />: {note.text}
          </span>
        </li>
      ))}
    </ul>
  )
}

/** The dice behind rolled scores, so the game master can see them and how often they were rolled. */
function RolledNote({ rolls, t }) {
  return (
    <p className="mt-1.5 text-caption text-fg-muted tabular-nums">
      {t('characters.sheet.rolled', { count: rolls.count })}{' '}
      {rolls.sets.map((set) => `${set.total} (${set.dice.join(', ')})`).join(' · ')}
    </p>
  )
}

/** The numbers used every round: Armor Class, initiative, speed and the like. */
function CombatCard({ sheet, context }) {
  const { t, entry, systemId } = context
  const distance = useDistance()
  const ac = sheet.armor_class
  // Armor too heavy for the character's Strength shows on the Speed tile.
  const armorNotes = [
    ...sheet.armor_notes.filter((note) => note !== 'strength').map((note) => ({ key: note, text: t(`characters.sheet.armorNotes.${note}`) })),
    // Features that only add to the Speed without this armor or shield.
    ...sheet.speed_lost.map((key) => ({ key, text: t('characters.sheet.speedLost', { name: entry(key).name }) })),
  ]
  // By the name the player gave it, if any.
  const worn = (key) => {
    const item = key && sheet.inventory.items.find((one) => one.equipped && one.key === key)
    return item && { ...entry(key), name: itemName(item, entry) }
  }
  const acSource = [
    ...(ac.from === 'armor' ? [worn(ac.armor)] : ac.from === 'unarmored' ? [] : [entry(ac.from)]),
    worn(ac.shield),
    // A Ring of Protection and the like.
    ...ac.items.map(entry),
  ].filter(Boolean)

  const stats = [
    {
      label: t('characters.sheet.armorClass'),
      value: ac.value,
      note: acSource.length > 0 ? <EntryLinks systemId={systemId} entries={acSource} /> : t('characters.sheet.unarmored'),
    },
    { label: t('characters.sheet.initiative'), value: signed(sheet.initiative) },
    {
      label: t('characters.sheet.speed'),
      value: distance(sheet.speed),
      note: <SpeedNote sheet={sheet} distance={distance} context={context} />,
    },
    { label: t('characters.sheet.proficiencyBonus'), value: signed(sheet.proficiency_bonus) },
    { label: t('characters.sheet.passivePerception'), value: sheet.passive_perception },
    { label: t('characters.sheet.size'), value: sheet.size_name ?? sheet.size },
  ]

  return (
    <Card aria-labelledby="combat-title">
      <SectionTitle id="combat-title">{t('characters.sheet.combat')}</SectionTitle>
      <dl className="mt-1.5 grid grid-cols-2 gap-1 sm:grid-cols-3">
        {stats.map((stat) => (
          <div key={stat.label} className="flex flex-col rounded-md border border-line-soft bg-sunken p-1 text-center">
            <dt className="order-2 text-caption font-semibold text-fg-muted">{stat.label}</dt>
            <dd className="order-1 font-title text-h2 text-fg-strong tabular-nums">{stat.value}</dd>
            {stat.note && <dd className="order-3 text-caption text-fg-muted">{stat.note}</dd>}
          </div>
        ))}
      </dl>
      {armorNotes.length > 0 && (
        <ul className="mt-1 grid gap-0.5 text-body-sm text-fg">
          {armorNotes.map((note) => (
            <li key={note.key} className="flex items-start gap-1">
              <span aria-hidden="true" className="mt-[0.5em] size-0.5 shrink-0 rotate-45 bg-ornament" />
              {note.text}
            </li>
          ))}
        </ul>
      )}
    </Card>
  )
}

/** Under the Speed: Climb and Swim Speeds, what raised it, and armor that is too heavy. */
function SpeedNote({ sheet, distance, context }) {
  const { t, entry, systemId } = context
  const special = Object.entries(sheet.special_speeds).filter(([, feet]) => feet !== null)
  return (
    <>
      {special.map(([kind, feet]) => (
        <span key={kind} className="block text-fg">
          {t(`characters.sheet.specialSpeed.${kind}`, { distance: distance(feet) })}
        </span>
      ))}
      {sheet.speed_bonuses.map(({ key, feet }) => (
        <span key={key} className="block">
          <EntryLinks systemId={systemId} entries={[entry(key)]} /> +{distance(feet)}
        </span>
      ))}
      {sheet.speed_penalty > 0 && <span className="block">{t('characters.sheet.slowed', { distance: distance(sheet.speed_penalty) })}</span>}
    </>
  )
}

function SkillsCard({ sheet, names, t }) {
  const { locale } = useLocale()
  const skills = [...sheet.skills].sort((a, b) => (names[a.key]?.name ?? a.key).localeCompare(names[b.key]?.name ?? b.key, locale))
  const short = (ability) => names[`ability.${ability}`]?.short ?? ability.toUpperCase()
  return (
    <Card aria-labelledby="skills-title">
      <SectionTitle id="skills-title">{t('characters.sheet.skills')}</SectionTitle>
      <ul className="mt-1.5 divide-y divide-line-soft">
        {skills.map((skill) => (
          <li key={skill.key} className="flex items-baseline gap-1 py-0.5">
            <span className="w-3 shrink-0 text-right font-semibold text-fg-strong tabular-nums">{signed(skill.modifier)}</span>
            <span className={`min-w-0 flex-1 text-body ${skill.proficient ? 'font-semibold text-fg-strong' : 'text-fg'}`}>
              {names[skill.key]?.name ?? skill.key}
              {skill.proficient && <ProficientMark label={t('characters.sheet.proficient')} />}
              {skill.expertise && <span className="ml-0.5 text-caption font-normal text-fg-muted">{t('characters.sheet.expertise')}</span>}
            </span>
            <span className="text-caption text-fg-muted">{short(skill.ability)}</span>
          </li>
        ))}
      </ul>
    </Card>
  )
}

function SpellcastingCard({ spellcasting, context }) {
  const { t, entry, systemId } = context
  const rows = [
    { label: t('characters.sheet.spellAbility'), value: <EntryLink systemId={systemId} entry={entry(`ability.${spellcasting.ability}`)} /> },
    { label: t('characters.sheet.spellSave'), value: spellcasting.save_dc },
    { label: t('characters.sheet.spellAttack'), value: signed(spellcasting.attack_bonus) },
    { label: t('characters.sheet.spellItems'), value: spellcasting.items.length > 0 ? <EntryLinks systemId={systemId} entries={spellcasting.items.map(entry)} /> : null },
    { label: t('characters.sheet.cantrips'), value: spellcasting.cantrips || null },
    { label: t('characters.sheet.prepared'), value: spellcasting.prepared || null },
  ].filter((row) => row.value !== null)
  return (
    <Card aria-labelledby="spellcasting-title">
      <SectionTitle id="spellcasting-title">{t('characters.sheet.spellcasting')}</SectionTitle>
      <dl className="mt-1.5 grid grid-cols-1 gap-x-2 gap-y-1 sm:grid-cols-[minmax(0,12rem)_minmax(0,1fr)]">
        {rows.map((row) => (
          <div key={row.label} className="contents">
            <dt className="text-label text-fg-muted">{row.label}</dt>
            <dd className="min-w-0 text-body text-fg tabular-nums">{row.value}</dd>
          </div>
        ))}
      </dl>
    </Card>
  )
}

/** Armor, weapons and tools the character is trained with, and the languages it knows. */
function ProficienciesCard({ sheet, context }) {
  const { t, entry, systemId } = context
  const lists = { ...sheet.proficiencies, languages: sheet.languages }
  const groups = ['armor', 'weapons', 'tools', 'languages'].filter((group) => lists[group]?.length > 0)
  return (
    <Card aria-labelledby="proficiencies-title">
      <SectionTitle id="proficiencies-title">{t('characters.sheet.proficiencies')}</SectionTitle>
      {groups.length === 0 ? (
        <p className="mt-1 text-body text-fg-muted">{t('characters.sheet.noProficiencies')}</p>
      ) : (
        <dl className="mt-1.5 grid grid-cols-1 gap-x-2 gap-y-1 sm:grid-cols-[minmax(0,8rem)_minmax(0,1fr)]">
          {groups.map((group) => (
            <div key={group} className="contents">
              <dt className="text-label text-fg-muted">{t(`characters.sheet.proficiencyGroups.${group}`)}</dt>
              <dd className="min-w-0 text-body text-fg">
                <EntryLinks systemId={systemId} entries={lists[group].map(entry)} />
              </dd>
            </div>
          ))}
        </dl>
      )}
    </Card>
  )
}

/** Class and subclass features, species traits and feats, linked to the compendium. */
function FeaturesCard({ sheet, context }) {
  const { t, entry, systemId } = context
  const sources = ['class', 'subclass', 'species', 'subspecies', 'background', 'invocation', 'metamagic', 'feat'].filter((from) => sheet.features.some((feature) => feature.from === from))
  const sourceName = { class: sheet.class, subclass: sheet.subclass, species: sheet.species, subspecies: sheet.subspecies, background: sheet.background }
  return (
    <Card aria-labelledby="features-title">
      <SectionTitle id="features-title">{t('characters.sheet.features')}</SectionTitle>
      <div className="mt-1.5 grid grid-cols-1 gap-2 sm:grid-cols-2">
        {sources.map((from) => (
          <section key={from} aria-labelledby={`features-${from}`}>
            <h3 id={`features-${from}`} className="rubric border-b border-line-soft pb-0.5">
              {t(`characters.sheet.featureSources.${from}`, { name: entry(sourceName[from])?.name ?? '' })}
            </h3>
            <ul className="mt-0.5 grid gap-0.5">
              {sheet.features
                .filter((feature) => feature.from === from)
                .map((feature) => (
                  <li key={`${feature.key}-${feature.level}`} className="flex items-baseline justify-between gap-1 text-body">
                    <EntryLink systemId={systemId} entry={entry(feature.key)} />
                    {feature.level > 1 && (
                      <span className="shrink-0 text-caption text-fg-muted tabular-nums">{t('characters.sheet.levelN', { level: feature.level })}</span>
                    )}
                  </li>
                ))}
            </ul>
          </section>
        ))}
      </div>
    </Card>
  )
}

/** Rename and delete, for the character's player. */
function OwnerActions({ character, tableId, onChange }) {
  const { t } = useLocale()
  const { authFetch } = useAuth()
  const navigate = useNavigate()
  const [renaming, setRenaming] = useState(false)
  const [name, setName] = useState(character.name)
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const [confirm, setConfirm] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [deleteError, setDeleteError] = useState('')
  const path = `/tables/${tableId}/characters/${character.id}`

  async function rename(event) {
    event.preventDefault()
    if (!name.trim()) {
      setError(t('characters.sheet.nameRequired'))
      return
    }
    setSaving(true)
    setError('')
    try {
      await authFetch(path, { method: 'PATCH', body: JSON.stringify({ name: name.trim() }) })
      setRenaming(false)
      onChange()
    } catch (problem) {
      setError(problem instanceof ApiError && problem.status === 422 ? (problem.data?.errors?.name?.[0] ?? problem.message) : t('common.serverRetry'))
    } finally {
      setSaving(false)
    }
  }

  async function remove() {
    setDeleting(true)
    setDeleteError('')
    try {
      await authFetch(path, { method: 'DELETE' })
      navigate(`/tables/${tableId}`, { replace: true })
    } catch {
      setDeleting(false)
      setDeleteError(t('common.serverRetry'))
    }
  }

  return (
    <>
      <Rule className="my-1.5" />
      {renaming ? (
        <form onSubmit={rename} noValidate className="grid max-w-md gap-1">
          <Field id="rename" label={t('characters.sheet.nameLabel')} error={error}>
            <input
              id="rename"
              type="text"
              maxLength={80}
              autoComplete="off"
              value={name}
              onChange={(event) => setName(event.target.value)}
              className="field"
              aria-invalid={Boolean(error)}
              aria-describedby={describedBy('rename', { error })}
            />
          </Field>
          <div className="flex flex-wrap gap-1">
            <Button type="submit" size="sm" busy={saving}>
              {t(saving ? 'characters.sheet.saving' : 'characters.sheet.save')}
            </Button>
            <Button type="button" variant="secondary" size="sm" onClick={() => { setRenaming(false); setName(character.name); setError('') }}>
              {t('common.cancel')}
            </Button>
          </div>
        </form>
      ) : (
        <div className="flex flex-wrap gap-1">
          <Button variant="secondary" size="sm" onClick={() => setRenaming(true)}>
            {t('characters.sheet.rename')}
          </Button>
          <Button variant="danger" size="sm" onClick={() => setConfirm(true)}>
            {t('characters.sheet.delete')}
          </Button>
        </div>
      )}
      <ConfirmDialog
        open={confirm}
        title={t('characters.sheet.deleteTitle', { name: character.name })}
        confirmLabel={t('characters.sheet.deleteConfirm')}
        busyLabel={t('characters.sheet.deleting')}
        busy={deleting}
        error={deleteError}
        onConfirm={remove}
        onCancel={() => { setConfirm(false); setDeleteError('') }}
      >
        {t('characters.sheet.deleteBody')}
      </ConfirmDialog>
    </>
  )
}

function SheetUnavailable({ result, tableId }) {
  const { t } = useLocale()
  if (result.status === 'loading') {
    return (
      <Card glass role="status" className="text-fg-muted">
        <p className="text-body">{t('characters.sheet.loading')}</p>
      </Card>
    )
  }
  const status = result.error instanceof ApiError ? result.error.status : 0
  const key = status === 404 ? 'missing' : status === 403 ? 'private' : 'error'
  return (
    <Card glass aria-labelledby="sheet-problem">
      <h1 id="sheet-problem" className="text-h2 text-fg-strong">
        {t(`characters.sheet.${key}Title`)}
      </h1>
      <p className="mt-1 text-body text-fg">{key === 'error' ? t('common.serverDown') : t(`characters.sheet.${key}Body`)}</p>
      <div className="mt-2 flex flex-wrap gap-1">
        {key === 'error' && (
          <Button variant="secondary" size="sm" onClick={result.reload}>
            {t('common.tryAgain')}
          </Button>
        )}
        <ButtonLink to={`/tables/${tableId}`} variant="secondary" size="sm">
          {t('characters.backToTableShort')}
        </ButtonLink>
      </div>
    </Card>
  )
}

