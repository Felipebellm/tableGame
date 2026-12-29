import { Link, useParams } from 'react-router-dom'
import AppShell from '../components/AppShell'
import { EntryLink, EntryLinks, EntryRow, StatList, TranslationNotice } from '../components/CompendiumParts'
import Markdown from '../components/Markdown'
import { Rule } from '../components/Ornaments'
import { Button, ButtonLink, Card, Plaque, SectionTitle, Stagger } from '../components/ui'
import { useLocale } from '../i18n/LocaleContext'
import { ApiError } from '../lib/api'
import {
  armorClass,
  byKey,
  byKeys,
  compendiumPath,
  displayName,
  entryPath,
  equipmentGroup,
  featPrerequisites,
  kindLabel,
  langTag,
  price,
  rarityName,
  ref,
  refs,
  sectionOf,
  speciesSize,
  spellLevel,
  useDistance,
  useNames,
  useSystems,
  useWeight,
} from '../lib/compendium'
import { useApi } from '../lib/useApi'
import { useTitle } from '../lib/useTitle'

/** Up to this many kinds of weapon or armor a magic item can be are listed one by one. */
const MAX_BASES = 8

/**
 * One compendium entry: its stats, its rules text and what hangs off it (a class's level table
 * and subclasses, a species' traits). Names it points to come from the shared name lookup.
 */
export default function CompendiumEntry() {
  const { systemId, key } = useParams()
  const { t } = useLocale()
  const result = useApi(`/systems/${systemId}/entries/${encodeURIComponent(key)}`)
  const names = useNames(systemId)
  const systems = useSystems()
  const distance = useDistance()
  const weight = useWeight()
  const entry = result.data
  useTitle(entry ? displayName(entry) : t('compendium.title'))

  if (result.status !== 'ready') {
    return (
      <AppShell busy={result.status === 'loading'}>
        <EntryUnavailable result={result} systemId={systemId} />
      </AppShell>
    )
  }

  const system = systems.data?.find((item) => String(item.id) === systemId)
  const section = sectionOf(entry.kind)
  const back = entry.parent
    ? { to: entryPath(systemId, entry.parent.key), name: entry.parent.name }
    : { to: compendiumPath(systemId, section), name: t(`compendium.sections.${section}`) }

  const context = { t, names, systemId, distance, weight }
  const stats = statsFor(entry, context)
  const lang = langTag(entry.locale)
  const higherLevel = entry.kind === 'spell' ? entry.fields?.['higher_level'] : null
  const hasDetails = stats.some((item) => item.value) || entry.body || higherLevel

  return (
    <AppShell>
      <Link to={back.to} className="mb-2 inline-block rounded-sm text-body-sm text-link underline hover:text-fg-strong">
        {t('compendium.backTo', { name: back.name })}
      </Link>

      {/* One minmax(0, 1fr) column: the level table scrolls inside its card instead of widening the page. */}
      <Stagger className="grid grid-cols-1 gap-3">
        <Card glass aria-labelledby="entry-title">
          <Plaque>{kindLabel(t, entry.kind)}</Plaque>
          <p className="rubric pt-1">{rubricFor(entry, context) || system?.name}</p>
          <h1 id="entry-title" lang={lang} className="mt-0.5 text-h1 text-relic wrap-break-word">
            {displayName(entry)}
          </h1>
          <TranslationNotice entry={entry} />
        </Card>

        {hasDetails && (
          <Card as="div">
            <StatList items={stats} />
            {stats.some((item) => item.value) && (entry.body || higherLevel) && <Rule className="my-2" />}
            {entry.body && <Markdown lang={lang} text={entry.body} className="text-body text-fg" />}
            {higherLevel && (
              <div className="mt-2">
                <h2 className="text-h3 text-fg-strong">{t('compendium.spell.higherLevel')}</h2>
                <Markdown lang={lang} text={higherLevel} className="mt-0.5 text-body text-fg" />
              </div>
            )}
          </Card>
        )}

        <KindSections entry={entry} context={context} />
      </Stagger>
    </AppShell>
  )
}

/** The line above the title: a spell's level and school, an ability's abbreviation, a feature's level. */
function rubricFor(entry, { t, names }) {
  const data = entry.data ?? {}
  switch (entry.kind) {
    case 'spell':
      return [spellLevel(t, data.level ?? 0), ref(names, 'magic-school', data.school)?.name].filter(Boolean).join(' · ')
    case 'ability':
      return entry.name
    case 'feature':
    case 'trait':
      return data.level ? t('compendium.class.levelN', { level: data.level }) : null
    case 'feat':
      return data.type ? t(`compendium.feat.types.${data.type}`) : null
    case 'magic-item':
      return [t(`compendium.magicItem.types.${data.type}`), rarityName(t, data.rarity)].join(' · ')
    case 'equipment': {
      // The item's list group ("Martial Melee Weapons"), named as its category.
      const category = byKey(names, `equipment-category.${equipmentGroup(entry)}`)
      return category?.missing ? null : category?.name
    }
    default:
      return null
  }
}

/** Fields whose path matches, in order: "proficiency_choices.0.desc", "proficiency_choices.1.desc". */
const fieldList = (fields, pattern) =>
  Object.keys(fields ?? {})
    .filter((path) => pattern.test(path))
    .sort((a, b) => a.localeCompare(b, 'en', { numeric: true }))
    .map((path) => fields[path])

/** The label and value pairs for an entry's kind. Values may be links to other entries. */
function statsFor(entry, { t, names, systemId, distance, weight }) {
  const data = entry.data ?? {}
  const fields = entry.fields ?? {}
  const link = (target) => target && <EntryLink systemId={systemId} entry={target} />
  const links = (targets) => (targets.length > 0 ? <EntryLinks systemId={systemId} entries={targets} /> : null)

  switch (entry.kind) {
    case 'spell': {
      const area = data.area_of_effect
      const damageType = ref(names, 'damage-type', data.damage?.damage_type)
      const slots = data.damage?.damage_at_slot_level ?? {}
      const dice = slots[data.level] ?? Object.values(slots)[0] ?? data.damage?.damage_at_character_level?.['1']
      return [
        {
          label: t('compendium.spell.castingTime'),
          value: [fields.casting_time, data.ritual && t('compendium.spell.ritual')].filter(Boolean).join(' · '),
        },
        { label: t('compendium.spell.range'), value: fields.range },
        {
          label: t('compendium.spell.area'),
          value: area && t(`compendium.spell.shapes.${area.type}`, { size: distance(area.size) }),
        },
        {
          label: t('compendium.spell.components'),
          value: [(data.components ?? []).join(', '), fields.material && `(${fields.material})`].filter(Boolean).join(' '),
        },
        {
          label: t('compendium.spell.duration'),
          value: [data.concentration && t('compendium.spell.concentration'), fields.duration].filter(Boolean).join(' · '),
        },
        {
          label: t('compendium.spell.damage'),
          value: damageType && (
            <>
              {dice && <span className="tabular-nums">{dice} </span>}({link(damageType)})
            </>
          ),
        },
        { label: t('compendium.spell.save'), value: link(ref(names, 'ability', data.dc?.dc_type)) },
        { label: t('compendium.spell.attack'), value: data.attack_type && t(`compendium.spell.${data.attack_type}`) },
        { label: t('compendium.spell.classes'), value: links(refs(names, 'class', data.classes)) },
      ]
    }
    case 'class': {
      const prerequisites = (data.multi_classing?.prerequisites ?? [])
        .map((item) => {
          const ability = ref(names, 'ability', item.ability_score)
          return ability && t('compendium.class.multiclassValue', { ability: ability.name, score: item.minimum_score })
        })
        .filter(Boolean)
      return [
        { label: t('compendium.class.hitDie'), value: data.hit_die && `d${data.hit_die}` },
        { label: t('compendium.class.primaryAbility'), value: fields['primary_ability.desc'] },
        { label: t('compendium.class.savingThrows'), value: links(refs(names, 'ability', data.saving_throws)) },
        { label: t('compendium.class.skills'), value: fieldList(fields, /^proficiency_choices\.\d+\.desc$/).join(' ') },
        { label: t('compendium.class.equipment'), value: fieldList(fields, /^starting_equipment_options\.\d+\.desc$/).join(' ') },
        {
          label: t('compendium.class.spellcastingAbility'),
          value: link(ref(names, 'ability', data.spellcasting?.spellcasting_ability)),
        },
        { label: t('compendium.class.multiclass'), value: prerequisites.join(', ') },
      ]
    }
    case 'subclass':
      return [{ label: t('compendium.feature.class'), value: link(ref(names, 'class', data.class)) }]
    case 'feature':
      return [
        { label: t('compendium.feature.level'), value: data.level },
        { label: t('compendium.feature.class'), value: link(ref(names, 'class', data.class)) },
        { label: t('compendium.feature.subclass'), value: entry.parent?.kind === 'subclass' && link(entry.parent) },
      ]
    case 'invocation':
      return [{ label: t('compendium.feature.prerequisite'), value: fields.prerequisite }]
    case 'metamagic':
      return [{ label: t('compendium.feature.cost'), value: data.cost && t('compendium.units.sorceryPoints', { count: data.cost }) }]
    case 'species':
      return [
        { label: t('compendium.species.type'), value: fields.type },
        { label: t('compendium.species.size'), value: speciesSize(entry, t) },
        { label: t('compendium.species.speed'), value: data.speed && distance(data.speed) },
      ]
    case 'subspecies':
      return [{ label: t('compendium.kinds.damage-type'), value: link(ref(names, 'damage-type', data.damage_type)) }]
    case 'trait':
      return [{ label: t('compendium.trait.species'), value: links(refs(names, 'species', data.species)) }]
    case 'ability':
      return [{ label: t('compendium.ability.skills'), value: links(refs(names, 'skill', data.skills)) }]
    case 'skill':
      return [{ label: t('compendium.skill.ability'), value: link(ref(names, 'ability', data.ability_score)) }]
    case 'background': {
      const proficiencies = byKeys(names, data.proficiencies)
      const skills = proficiencies.filter((target) => target.key.startsWith('skill.'))
      const tools = proficiencies.filter((target) => !target.key.startsWith('skill.'))
      const feat = byKey(names, data.feat)
      const choices = fieldList(fields, /^proficiency_choices\.\d+\.desc$/)
      return [
        { label: t('compendium.background.abilityScores'), value: links(byKeys(names, data.ability_scores)) },
        {
          label: t('compendium.background.feat'),
          value: feat && (
            <>
              {link(feat)}
              {fields['feat.note'] && ` (${fields['feat.note']})`}
            </>
          ),
        },
        { label: t('compendium.background.skills'), value: links(skills) },
        {
          label: t('compendium.background.tools'),
          // A fixed tool, or a choice ("Choose one kind of Gaming Set"), or both.
          value: (tools.length > 0 || choices.length > 0) && (
            <>
              {links(tools)}
              {tools.length > 0 && choices.length > 0 && '; '}
              {choices.join(' ')}
            </>
          ),
        },
        { label: t('compendium.background.equipment'), value: fieldList(fields, /^equipment_options\.\d+\.desc$/).join(' ') },
      ]
    }
    case 'feat':
      return [
        { label: t('compendium.feat.type'), value: data.type && t(`compendium.feat.types.${data.type}`) },
        { label: t('compendium.feat.prerequisite'), value: featPrerequisites(entry, t).join('; ') },
        { label: t('compendium.feat.repeatable'), value: fields.repeatable },
      ]
    case 'magic-item': {
      const type = t(`compendium.magicItem.types.${data.type}`)
      const bases = data.bases ?? []
      return [
        // As the rules write it: "Weapon (Any Melee Weapon)".
        { label: t('compendium.magicItem.type'), value: fields.base ? `${type} (${fields.base})` : type },
        { label: t('compendium.magicItem.rarity'), value: rarityName(t, data.rarity) },
        {
          label: t('compendium.magicItem.attunement'),
          value:
            data.attunement &&
            (fields.attunement ? t('compendium.magicItem.attunementBy', { who: fields.attunement }) : t('compendium.magicItem.attunementNeeded')),
        },
        {
          label: t('compendium.magicItem.bonus'),
          value: data.bonus && t(data.type === 'armor' ? 'compendium.magicItem.armorBonus' : 'compendium.magicItem.weaponBonus', { n: data.bonus }),
        },
        // "Any Simple or Martial" says it better than 38 links.
        { label: t('compendium.magicItem.countsAs'), value: bases.length <= MAX_BASES && links(byKeys(names, bases)) },
      ]
    }
    case 'equipment':
      return equipmentStats(entry, { t, names, link, links, distance, weight })
    default:
      return []
  }
}

/** An item's stats: what every item has (category, price, weight), then weapon, armor, tool and pack details. */
function equipmentStats(entry, { t, names, link, links, distance, weight }) {
  const data = entry.data ?? {}
  const fields = entry.fields ?? {}
  const damage = (value) =>
    value && (
      <>
        <span className="tabular-nums">{value.damage_dice}</span> {link(byKey(names, value.damage_type))}
      </>
    )
  const span = (range) => range?.long && `${distance(range.normal)} / ${distance(range.long)}`
  // The broad categories (Weapons, Armor) only repeat the specific one (Martial Melee Weapons).
  const categories = byKeys(names, data.equipment_categories).filter(
    (category, _, all) => !(all.length > 1 && ['equipment-category.weapons', 'equipment-category.armor', 'equipment-category.tools'].includes(category.key)),
  )
  const uses = (data.utilize ?? [])
    .map((use, index) => {
      const name = fields[`utilize.${index}.name`]
      return name && (use.dc?.dc_value ? t('compendium.equipment.useDc', { use: name, dc: use.dc.dc_value }) : name)
    })
    .filter(Boolean)
  const contents = (data.contents ?? []).map((item) => {
    const target = byKey(names, item.item)
    return target && { ...target, name: item.quantity > 1 ? t('compendium.equipment.times', { name: target.name, n: item.quantity }) : target.name }
  })

  return [
    { label: t('compendium.equipment.category'), value: links(categories) },
    { label: t('compendium.equipment.cost'), value: price(t, data.cost) },
    { label: t('compendium.equipment.weight'), value: weight(data.weight) },
    { label: t('compendium.equipment.quantity'), value: data.quantity > 1 && data.quantity },
    { label: t('compendium.equipment.damage'), value: damage(data.damage) },
    { label: t('compendium.equipment.twoHanded'), value: damage(data.two_handed_damage) },
    { label: t('compendium.equipment.range'), value: span(data.range) },
    { label: t('compendium.equipment.thrown'), value: span(data.throw_range) },
    { label: t('compendium.equipment.properties'), value: links(byKeys(names, data.properties)) },
    { label: t('compendium.equipment.mastery'), value: link(byKey(names, data.mastery)) },
    { label: t('compendium.equipment.ammunition'), value: link(byKey(names, data.ammunition)) },
    { label: t('compendium.equipment.notes'), value: fieldList(fields, /^notes\.\d+$/).join(' ') },
    { label: t('compendium.equipment.armorClass'), value: armorClass(t, entry) },
    { label: t('compendium.equipment.strength'), value: data.str_minimum > 0 && t('compendium.equipment.strengthValue', { n: data.str_minimum }) },
    { label: t('compendium.equipment.stealth'), value: data.stealth_disadvantage && t('compendium.equipment.disadvantage') },
    { label: t('compendium.equipment.don'), value: [fields.don_time, fields.doff_time].filter(Boolean).join(' / ') },
    { label: t('compendium.equipment.ability'), value: link(byKey(names, data.ability)) },
    { label: t('compendium.equipment.utilize'), value: uses.join('; ') },
    { label: t('compendium.equipment.craft'), value: links(byKeys(names, data.craft)) },
    { label: t('compendium.equipment.contents'), value: links(contents.filter(Boolean)) },
    { label: t('compendium.equipment.storage'), value: link(byKey(names, data.storage)) },
  ]
}

/** What hangs off an entry, in its own cards: level tables, spellcasting rules, traits, subclasses. */
function KindSections({ entry, context }) {
  const { t, names, systemId } = context
  const { locale } = useLocale()
  const data = entry.data ?? {}
  const children = entry.children ?? []
  const ofKind = (kind) => children.filter((child) => child.kind === kind)

  switch (entry.kind) {
    case 'class':
      return (
        <>
          {data.levels?.length > 0 && <LevelTable entry={entry} systemId={systemId} />}
          <SpellcastingRules entry={entry} />
          <EntryList id="subclasses" title={t('compendium.class.subclasses')} entries={ofKind('subclass')} systemId={systemId} />
        </>
      )
    case 'subclass':
      return <FeaturesByLevel entry={entry} systemId={systemId} />
    case 'species':
      return (
        <>
          <EntryList id="traits" title={t('compendium.species.traits')} entries={refs(names, 'trait', data.traits)} systemId={systemId} />
          <EntryList id="subspecies" title={t('compendium.species.subspecies')} entries={ofKind('subspecies')} systemId={systemId} />
        </>
      )
    case 'subspecies':
      return <EntryList id="traits" title={t('compendium.species.traits')} entries={refs(names, 'trait', data.traits)} systemId={systemId} />
    case 'equipment-category':
    case 'weapon-property':
    case 'weapon-mastery':
      // The items in the category, or the weapons with the property.
      return (
        <EntryList
          id="items"
          title={t(entry.kind === 'equipment-category' ? 'compendium.equipment.items' : 'compendium.equipment.weapons')}
          entries={byKeys(names, data.items).sort((a, b) => a.name.localeCompare(b.name, locale))}
          systemId={systemId}
        />
      )
    case 'feature':
      // Eldritch Invocations and Metamagic list their options.
      return ['invocation', 'metamagic'].map((kind) => (
        <EntryList key={kind} id={kind} title={t(`compendium.groups.${kind}`)} entries={ofKind(kind)} systemId={systemId} />
      ))
    default:
      // Anything else that has children (a homebrew system's own kinds) lists them plainly.
      return <EntryList id="children" title={t('compendium.class.features')} entries={children} systemId={systemId} />
  }
}

/** A solid card listing entries as rows, under a section title. Nothing when the list is empty. */
function EntryList({ id, title, entries, systemId }) {
  if (entries.length === 0) {
    return null
  }
  return (
    <Card aria-labelledby={`${id}-title`}>
      <SectionTitle id={`${id}-title`}>{title}</SectionTitle>
      <ul className="mt-1 grid gap-x-2 gap-y-0.5 sm:grid-cols-2">
        {entries.map((child) => (
          <EntryRow key={child.key} systemId={systemId} entry={child} meta={child.summary} />
        ))}
      </ul>
    </Card>
  )
}

/** A subclass's features, grouped under the class level that grants them. */
function FeaturesByLevel({ entry, systemId }) {
  const { t } = useLocale()
  const children = Object.fromEntries((entry.children ?? []).map((child) => [child.key, child]))
  const levels = (entry.data?.levels ?? []).filter((level) => level.features?.length > 0)
  if (levels.length === 0) {
    return null
  }
  return (
    <Card aria-labelledby="features-title">
      <SectionTitle id="features-title">{t('compendium.class.featureList')}</SectionTitle>
      <div className="mt-1 grid gap-1.5">
        {levels.map((level) => (
          <section key={level.level}>
            <h3 className="rubric border-b border-line-soft pb-0.5">{t('compendium.class.levelN', { level: level.level })}</h3>
            <ul className="mt-0.5 grid gap-x-2 gap-y-0.5 sm:grid-cols-2">
              {level.features.map((key) => (
                <EntryRow key={key} systemId={systemId} entry={children[key] ?? { key, name: key }} />
              ))}
            </ul>
          </section>
        ))}
      </div>
    </Card>
  )
}

/** A class's spellcasting rules ("Cantrips", "Spell Slots", ...) from its spellcasting fields. */
function SpellcastingRules({ entry }) {
  const { t } = useLocale()
  const fields = entry.fields ?? {}
  const parts = []
  for (const path of Object.keys(fields).sort((a, b) => a.localeCompare(b, 'en', { numeric: true }))) {
    const match = path.match(/^spellcasting\.info\.(\d+)\.(name|desc\.\d+)$/)
    if (match) {
      const part = (parts[Number(match[1])] ??= { name: '', paragraphs: [] })
      if (match[2] === 'name') {
        part.name = fields[path]
      } else {
        part.paragraphs.push(fields[path])
      }
    }
  }
  const shown = parts.filter(Boolean)
  if (shown.length === 0) {
    return null
  }
  const lang = langTag(entry.locale)
  return (
    <Card aria-labelledby="spellcasting-title">
      <SectionTitle id="spellcasting-title">{t('compendium.class.spellcasting')}</SectionTitle>
      <div lang={lang} className="mt-1 grid grid-cols-1 gap-2">
        {shown.map((part, index) => (
          <section key={index}>
            {part.name && <h3 className="text-h3 text-fg-strong">{part.name}</h3>}
            <Markdown text={part.paragraphs.join('\n\n')} className="mt-0.5 text-body text-fg" />
          </section>
        ))}
      </div>
    </Card>
  )
}

/**
 * The class table: level, proficiency bonus, features (linked), the class's own columns (rages,
 * sneak attack, ...) and, for casters, cantrips, prepared spells and slots per spell level. Scrolls
 * sideways on small screens with the level column pinned.
 */
function LevelTable({ entry, systemId }) {
  const { t } = useLocale()
  const distance = useDistance()
  const levels = entry.data.levels
  const features = Object.fromEntries((entry.children ?? []).map((child) => [child.key, child]))
  const specific = [...new Set(levels.flatMap((level) => Object.keys(level.class_specific ?? {})))]
  const spell = (level, name) => level.spellcasting?.[name] ?? 0
  const cantrips = levels.some((level) => spell(level, 'cantrips_known') > 0)
  const prepared = levels.some((level) => spell(level, 'prepared_spells') > 0)
  const slots = [1, 2, 3, 4, 5, 6, 7, 8, 9].filter((n) => levels.some((level) => spell(level, `spell_slots_level_${n}`) > 0))
  const twoRows = slots.length > 0
  const dash = '—'

  const format = (name, value) => {
    if (value && typeof value === 'object') {
      return value.dice_count ? `${value.dice_count}d${value.dice_value}` : dash
    }
    if (!value || value === '0') {
      return dash
    }
    if (name.endsWith('_die')) {
      return `d${value}`
    }
    if (name === 'rage_damage_bonus') {
      return `+${value}`
    }
    if (name === 'unarmored_movement_bonus') {
      return `+${distance(value)}`
    }
    return value
  }

  const head = 'px-1 py-0.5 text-left align-bottom text-caption font-semibold text-fg-strong'
  const cell = 'px-1 py-0.5 align-top'
  const pinned = 'sticky left-0 z-[1] bg-raised'

  return (
    <Card aria-labelledby="levels-title">
      <SectionTitle id="levels-title">{t('compendium.class.table', { name: entry.name })}</SectionTitle>
      <div className="mt-1 overflow-x-auto rounded-md border border-line-soft">
        <table aria-labelledby="levels-title" className="w-full border-collapse text-body-sm tabular-nums">
          <thead className="border-b border-line-soft">
            <tr>
              <th scope="col" rowSpan={twoRows ? 2 : 1} className={`${head} ${pinned}`}>
                {t('compendium.class.level')}
              </th>
              <th scope="col" rowSpan={twoRows ? 2 : 1} className={head}>
                {t('compendium.class.profBonus')}
              </th>
              <th scope="col" rowSpan={twoRows ? 2 : 1} className={`${head} min-w-48`}>
                {t('compendium.class.features')}
              </th>
              {specific.map((name) => (
                <th key={name} scope="col" rowSpan={twoRows ? 2 : 1} className={head}>
                  {t(`compendium.class.columns.${name}`)}
                </th>
              ))}
              {cantrips && (
                <th scope="col" rowSpan={twoRows ? 2 : 1} className={head}>
                  {t('compendium.class.cantrips')}
                </th>
              )}
              {prepared && (
                <th scope="col" rowSpan={twoRows ? 2 : 1} className={head}>
                  {t('compendium.class.prepared')}
                </th>
              )}
              {twoRows && (
                <th scope="colgroup" colSpan={slots.length} className={`${head} border-b border-line-soft text-center`}>
                  {t('compendium.class.slots')}
                </th>
              )}
            </tr>
            {twoRows && (
              <tr>
                {slots.map((n) => (
                  <th key={n} scope="col" className={`${head} text-center`}>
                    {n}
                  </th>
                ))}
              </tr>
            )}
          </thead>
          <tbody className="divide-y divide-line-soft">
            {levels.map((level) => (
              <tr key={level.level}>
                <th scope="row" className={`${cell} ${pinned} text-left font-semibold text-fg-strong`}>
                  {level.level}
                </th>
                <td className={cell}>{level.prof_bonus ? `+${level.prof_bonus}` : dash}</td>
                <td className={cell}>
                  {(level.features ?? []).length > 0 ? (
                    <EntryLinks
                      systemId={systemId}
                      entries={level.features.map((key) => features[key] ?? { key, name: key, missing: true })}
                    />
                  ) : (
                    dash
                  )}
                </td>
                {specific.map((name) => (
                  <td key={name} className={cell}>
                    {format(name, level.class_specific?.[name])}
                  </td>
                ))}
                {cantrips && <td className={cell}>{spell(level, 'cantrips_known') || dash}</td>}
                {prepared && <td className={cell}>{spell(level, 'prepared_spells') || dash}</td>}
                {slots.map((n) => (
                  <td key={n} className={`${cell} text-center`}>
                    {spell(level, `spell_slots_level_${n}`) || dash}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Card>
  )
}

function EntryUnavailable({ result, systemId }) {
  const { t } = useLocale()
  if (result.status === 'loading') {
    return (
      <Card glass role="status" className="text-fg-muted">
        <p className="text-body">{t('compendium.loading')}</p>
      </Card>
    )
  }

  const missing = result.error instanceof ApiError && result.error.status === 404
  return (
    <Card glass aria-labelledby="entry-problem">
      <h1 id="entry-problem" className="text-h2 text-fg-strong">
        {t(missing ? 'compendium.missingTitle' : 'compendium.errorTitle')}
      </h1>
      <p className="mt-1 text-body text-fg">{t(missing ? 'compendium.missingBody' : 'common.serverDown')}</p>
      <div className="mt-2 flex flex-wrap gap-1">
        {!missing && (
          <Button variant="secondary" size="sm" onClick={result.reload}>
            {t('common.tryAgain')}
          </Button>
        )}
        <ButtonLink to={compendiumPath(systemId)} variant="secondary" size="sm">
          {t('compendium.back')}
        </ButtonLink>
      </div>
    </Card>
  )
}
