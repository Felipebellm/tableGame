import { useMemo } from 'react'
import { useLocale } from '../i18n/LocaleContext'
import { useCachedApi } from './useApi'

// The compendium: a rule system's content, in the reader's language (see the entries API).

/** The compendium's tabs, in order, and the kinds of entry each one lists. */
export const SECTIONS = [
  { id: 'spells', kinds: ['spell'] },
  { id: 'classes', kinds: ['class'] },
  { id: 'species', kinds: ['species'] },
  { id: 'conditions', kinds: ['condition'] },
  { id: 'rules', kinds: ['ability', 'skill', 'damage-type', 'magic-school'] },
]

const SECTION_OF_KIND = {
  subclass: 'classes',
  feature: 'classes',
  subspecies: 'species',
  trait: 'species',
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

// Kinds whose names other entries point to: a spell's school and classes, a species' traits.
const NAME_KINDS = ['ability', 'skill', 'damage-type', 'magic-school', 'class', 'species', 'trait']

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
