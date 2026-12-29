import { useMemo } from 'react'
import { useLocale } from '../i18n/LocaleContext'
import { useCachedApi } from './useApi'

// The compendium: a rule system's content, in the reader's language (see the entries API).

/** The compendium's tabs, in order, and the kinds of entry each one lists. */
export const SECTIONS = [
  { id: 'spells', kinds: ['spell'] },
  { id: 'classes', kinds: ['class'] },
  { id: 'species', kinds: ['species'] },
  { id: 'backgrounds', kinds: ['background'] },
  { id: 'feats', kinds: ['feat'] },
  { id: 'equipment', kinds: ['equipment'] },
  { id: 'magic-items', kinds: ['magic-item'] },
  { id: 'conditions', kinds: ['condition'] },
  { id: 'rules', kinds: ['ability', 'skill', 'damage-type', 'magic-school', 'weapon-property', 'weapon-mastery', 'language'] },
]

const SECTION_OF_KIND = {
  subclass: 'classes',
  feature: 'classes',
  invocation: 'classes',
  metamagic: 'classes',
  subspecies: 'species',
  trait: 'species',
  'equipment-category': 'equipment',
  ...Object.fromEntries(SECTIONS.flatMap((section) => section.kinds.map((kind) => [kind, section.id]))),
}

/** The tab an entry belongs to, so its page can link back to the right list. */
export const sectionOf = (kind) => SECTION_OF_KIND[kind] ?? 'rules'

export const sectionById = (id) => SECTIONS.find((section) => section.id === id) ?? SECTIONS[0]

export const compendiumPath = (systemId, section) =>
  `/compendium/${systemId}${section && section !== SECTIONS[0].id ? `?section=${section}` : ''}`

export const entryPath = (systemId, key) => `/compendium/${systemId}/${encodeURIComponent(key)}`

/** The rule systems the reader can open, with their names and licence credits. */
export const useSystems = () => useCachedApi('/systems')

// Kinds whose names other entries point to: a spell's school and classes, a species' traits, a
// background's feat and gear, a weapon's properties.
const NAME_KINDS = [
  'ability',
  'skill',
  'damage-type',
  'magic-school',
  'class',
  'species',
  'trait',
  'feat',
  'equipment',
  'equipment-category',
  'weapon-property',
  'weapon-mastery',
]

/**
 * Names of the entries other entries point to, in the reader's language: { 'magic-school.evocation':
 * { key, name, ... } }. One small request per system and language, shared by every page.
 */
export function useNames(systemId) {
  const result = useCachedApi(`/systems/${systemId}/entries?kind=${NAME_KINDS.join(',')}&brief=1`)
  const names = useMemo(
    () => Object.fromEntries((result.data ?? []).map((entry) => [entry.key, entry])),
    [result.data],
  )
  return names
}

/**
 * An entry's data points to others by index: { index: 'evocation' }. `ref(names, 'magic-school',
 * value)` gives the entry it points to ({ key, name }), or a stand-in with the index as its name
 * when that entry isn't loaded (yet).
 */
export function ref(names, kind, value) {
  const index = value?.index
  if (!index) {
    return null
  }
  const key = `${kind}.${index}`
  return names[key] ?? { key, name: index.replaceAll('-', ' '), missing: true }
}

export const refs = (names, kind, values) => (values ?? []).map((value) => ref(names, kind, value)).filter(Boolean)

/**
 * The entry an entry key points to ('equipment.robe'), or a stand-in named after it. Data that
 * mixes kinds (a background's gear: items and whole categories) carries the key itself, either
 * as a string or as a reference's `key`.
 */
export function byKey(names, value) {
  const key = typeof value === 'string' ? value : value?.key
  if (!key) {
    return null
  }
  return names[key] ?? { key, name: key.slice(key.indexOf('.') + 1).replaceAll('-', ' '), missing: true }
}

export const byKeys = (names, values) => (values ?? []).map((value) => byKey(names, value)).filter(Boolean)

/** The API's locale (pt_BR) as a page language tag (pt-BR), for lang attributes. */
export const langTag = (entryLocale) => entryLocale?.replace('_', '-')

/** An ability's display name: its full name ("Strength") when the data has one, not "STR". */
export const displayName = (entry) => (entry.kind === 'ability' ? (entry.fields?.full_name ?? entry.name) : entry.name)

/**
 * True when the text came back in another language than the interface's: an entry not yet
 * translated. The API writes locales with an underscore (pt_BR), the interface with a hyphen.
 */
export const inOtherLanguage = (entryLocale, locale) => Boolean(entryLocale) && langTag(entryLocale) !== locale

/** For search: lower case, without accents, so "acido" finds "Ácido". */
export const fold = (text) =>
  (text ?? '')
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()

/**
 * The words a search matches for an entry: its name, and its key read as English words, so a
 * Portuguese reader who types "fireball" still finds "Bola de Fogo".
 */
export const searchText = (entry) => fold(`${entry.name} ${entry.key.split('.').slice(1).join(' ').replaceAll('-', ' ')}`)

/**
 * A distance the data gives in feet, in the reader's units: feet in English, metres in Portuguese
 * (1.5 m per 5 ft, the SRD's Portuguese convention, so it matches the translated text).
 */
export function useDistance() {
  const { locale, t } = useLocale()
  return (feet) => {
    if (feet === null || feet === undefined || feet === '') {
      return ''
    }
    if (locale === 'pt-BR') {
      const metres = Math.round(Number(feet) * 0.3 * 10) / 10
      return t('compendium.units.metres', { n: new Intl.NumberFormat(locale).format(metres) })
    }
    return t('compendium.units.feet', { n: new Intl.NumberFormat(locale).format(Number(feet)) })
  }
}

/**
 * A weight the data gives in pounds, in the reader's units: pounds in English, kilograms in
 * Portuguese (half a kilogram per pound, the SRD's Portuguese convention).
 */
export function useWeight() {
  const { locale, t } = useLocale()
  return (pounds) => {
    if (pounds === null || pounds === undefined || pounds === '' || Number(pounds) === 0) {
      return ''
    }
    const format = (n) => new Intl.NumberFormat(locale, { maximumFractionDigits: 2 }).format(n)
    return locale === 'pt-BR'
      ? t('compendium.units.kilograms', { n: format(Number(pounds) * 0.5) })
      : t('compendium.units.pounds', { n: format(Number(pounds)) })
  }
}

/** "15 GP", "15 po": a price from the data ({ quantity, unit }). */
export function price(t, cost) {
  if (!cost?.unit) {
    return ''
  }
  const label = t(`compendium.units.coins.${cost.unit}`, { n: cost.quantity })
  return label.startsWith('compendium.') ? `${cost.quantity} ${cost.unit}` : label
}

/**
 * The equipment list's groups, in order, as category indexes. An item sits in the first group it
 * belongs to: a holy symbol amulet under Holy Symbols, not under Adventuring Gear.
 */
export const EQUIPMENT_GROUPS = [
  'simple-melee-weapons',
  'simple-ranged-weapons',
  'martial-melee-weapons',
  'martial-ranged-weapons',
  'light-armor',
  'medium-armor',
  'heavy-armor',
  'shields',
  'ammunition',
  'equipment-packs',
  'arcane-foci',
  'druidic-foci',
  'holy-symbols',
  'artisans-tools',
  'gaming-sets',
  'musical-instruments',
  'other-tools',
  'adventuring-gear',
]

const categoriesOf = (entry) => (entry.data?.equipment_categories ?? []).map((category) => category.index)

export function equipmentGroup(entry) {
  const categories = categoriesOf(entry)
  return EQUIPMENT_GROUPS.find((group) => categories.includes(group)) ?? 'adventuring-gear'
}

/** "16", "11 + Dex modifier", "12 + Dex modifier (max 2)", or "+2" for a shield. */
export function armorClass(t, entry) {
  const ac = entry.data?.armor_class
  if (!ac) {
    return ''
  }
  if (categoriesOf(entry).includes('shields')) {
    return t('compendium.equipment.acBonus', { n: ac.base })
  }
  if (!ac.dex_bonus) {
    return String(ac.base)
  }
  return ac.max_bonus
    ? t('compendium.equipment.acDexMax', { base: ac.base, max: ac.max_bonus })
    : t('compendium.equipment.acDex', { base: ac.base })
}

/**
 * One line about an item for lists: a weapon's damage, an armor's AC, otherwise its weight; then
 * its price. "1d8 Slashing · 15 GP", "AC 16 · 75 GP", "5 lb. · 2 GP".
 */
export function equipmentMeta(entry, { t, names, weight }) {
  const data = entry.data ?? {}
  const first = data.damage
    ? [data.damage.damage_dice, byKey(names, data.damage.damage_type)?.name].filter(Boolean).join(' ')
    : data.armor_class
      ? t('compendium.equipment.acShort', { ac: armorClass(t, entry) })
      : weight(data.weight)
  return [first, price(t, data.cost)].filter(Boolean).join(' · ')
}

/** Magic item types and rarities, in the order the rules list them. */
export const MAGIC_ITEM_TYPES = ['armor', 'potion', 'ring', 'rod', 'scroll', 'staff', 'wand', 'weapon', 'wondrous']
export const RARITIES = ['common', 'uncommon', 'rare', 'very-rare', 'legendary', 'artifact', 'varies']

/** "Rare", "Very Rare". */
export const rarityName = (t, rarity) => t(`compendium.magicItem.rarities.${rarity}`)

/** One line about a magic item for lists: "Rare · Attunement". */
export const magicItemMeta = (entry, t) =>
  [rarityName(t, entry.data?.rarity), entry.data?.attunement && t('compendium.magicItem.attunement')].filter(Boolean).join(' · ')

/** Feat types in the order the rules present them. */
export const FEAT_TYPES = ['origin', 'general', 'fighting-style', 'epic-boon']

/** What a feat asks for: "Level 4+", "Strength or Dexterity 13+", "Fighting Style feature". */
export function featPrerequisites(entry, t) {
  const data = entry.data ?? {}
  const fields = entry.fields ?? {}
  return [
    data.prerequisites?.minimum_level && t('compendium.feat.minLevel', { level: data.prerequisites.minimum_level }),
    fields['prerequisite_options.desc'],
    fields['prerequisites.feature_named'] && t('compendium.feat.feature', { feature: fields['prerequisites.feature_named'] }),
  ].filter(Boolean)
}

/** "Spell", "Class Feature": a kind's name. A kind the interface doesn't know (homebrew) shows as is. */
export function kindLabel(t, kind) {
  const label = t(`compendium.kinds.${kind}`)
  return label.startsWith('compendium.') ? kind : label
}

/** "Cantrip" or "Level 3": a spell's level. */
export const spellLevel = (t, level) => (level === 0 ? t('compendium.spell.cantrip') : t('compendium.spell.level', { level }))

/** "Medium", or "Small or Medium" for species that let the player choose. */
export function speciesSize(entry, t) {
  const fields = entry.fields ?? {}
  if (fields.size) {
    return fields.size
  }
  const options = Object.keys(fields)
    .filter((key) => /^size_options\.from\.options\.\d+\.size$/.test(key))
    .sort()
    .map((key) => fields[key])
  if (options.length === 2) {
    return t('compendium.or', { a: options[0], b: options[1] })
  }
  return options.join(', ')
}
