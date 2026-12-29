#!/usr/bin/env node
/*
 * Converts the 5e-bits SRD 5.2.1 (2024) data, English and Brazilian Portuguese, into Fantasia 5E's
 * content files (backend/database/content/fantasia-5e, format in its README.md).
 *
 *   node scripts/content/convert-5e-bits.mjs            download the pinned version and convert
 *   node scripts/content/convert-5e-bits.mjs --source <dir>   use local copies: <dir>/en and
 *                                                       <dir>/pt-BR holding 5e-SRD-*.json files
 *
 * The source is pinned to one commit so its later changes never reach us by surprise. To move to a
 * newer version, change SOURCE.commit, run this again and review the diff.
 *
 * How a record is split. The Portuguese files mirror the English ones: same records, same shape,
 * words translated. So every string that differs between the two, or that is prose by its field
 * name, is text; the rest (dice, codes, numbers) is language-neutral data.
 *   - name, description, summary -> the entry's name, body, summary
 *   - every other text string    -> `fields`, keyed by its path in the record ("dc.dc_type")
 *   - data keeps the record minus its prose; references keep only their `index`, plus, in the
 *     records that mix kinds (classes, backgrounds, feats, equipment), the `key` of the entry they
 *     point at: a starting-gear list holds items and whole categories side by side
 *
 * Re-running is safe for review work: a Portuguese text marked "reviewed" in the existing files is
 * kept as it is. Drafts and the English are regenerated from the source.
 */
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const SOURCE = {
  repository: 'https://github.com/5e-bits/5e-srd-api',
  commit: '4a936a9047ac73354d57c36c0e0d2dbfc47c8d25',
  date: '2026-12-19',
  folder: 'packages/5e-database/src/2024',
}

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..')
const OUT = path.join(ROOT, 'backend', 'database', 'content', 'fantasia-5e')

// Fields that are always words, whatever their value. Their English is also left out of `data`.
const PROSE = new Set(['name', 'desc', 'description', 'summary', 'material', 'higher_level', 'full_name'])
// Bookkeeping in the source, not content.
const DROP = new Set(['url', 'updated_at'])

const warnings = []
const warn = (message) => warnings.push(message)

/* ---------- reading ---------- */

async function loadSource(file, sourceDir) {
  const read = async (language) => {
    if (sourceDir) {
      return JSON.parse(await readFile(path.join(sourceDir, language, `5e-SRD-${file}.json`), 'utf8'))
    }
    const url = `https://raw.githubusercontent.com/5e-bits/5e-srd-api/${SOURCE.commit}/${SOURCE.folder}/${language}/5e-SRD-${file}.json`
    const response = await fetch(url)
    if (!response.ok) {
      throw new Error(`${url}: HTTP ${response.status}`)
    }
    return response.json()
  }
  const [en, pt] = await Promise.all([read('en'), read('pt-BR')])
  return { en, pt: new Map(pt.map((record) => [record.index, record])) }
}

/* ---------- splitting a record into data and text ---------- */

const isObject = (value) => value !== null && typeof value === 'object' && !Array.isArray(value)
// Any nested object with an index points at another record (top-level indexes are removed first).
const isReference = (value) => isObject(value) && typeof value.index === 'string'

/** Short, single-line strings that also work as codes (sizes, casting times) stay in data too. */
const isCodeLike = (key, value) => !PROSE.has(key) && value.length <= 40 && !value.includes('\n')

/**
 * Walks an English value next to its Portuguese twin. Returns the language-neutral data and fills
 * `text.en` / `text.pt` with every translatable string, keyed by path.
 */
function split(en, pt, at, text) {
  if (typeof en === 'string') {
    if (en.startsWith('/api/')) {
      return undefined
    }
    const key = at.at(-1)
    const translated = typeof pt === 'string' && pt !== en
    if (!translated && !PROSE.has(key)) {
      return en
    }
    const where = at.join('.')
    text.en[where] = en
    if (typeof pt === 'string') {
      text.pt[where] = pt
    } else {
      text.missing.push(where)
    }
    return isCodeLike(key, en) ? en : undefined
  }

  if (Array.isArray(en)) {
    const ptList = Array.isArray(pt) ? pt : []
    if (Array.isArray(pt) && pt.length !== en.length) {
      text.missing.push(`${at.join('.')} (list lengths differ)`)
    }
    const list = en.map((item, index) => split(item, ptList[index], [...at, index], text))
    return list.every((item) => item === undefined) ? undefined : list.map((item) => item ?? null)
  }

  if (isObject(en)) {
    const ptObject = isObject(pt) ? pt : {}
    // A reference to another record: keep only what identifies it. Its name is that record's own.
    const reference = isReference(en)
    const out = reference ? { index: en.index } : {}
    for (const [key, value] of Object.entries(en)) {
      if (DROP.has(key) || (reference && (key === 'index' || key === 'name'))) {
        continue
      }
      const converted = split(value, ptObject[key], [...at, key], text)
      if (converted !== undefined) {
        out[key] = converted
      }
    }
    return Object.keys(out).length ? out : undefined
  }

  return en
}

/* ---------- references as entry keys ---------- */

// The entry kind behind each kind of source URL (/api/2024/<type>/<index>).
const URL_KINDS = {
  'ability-scores': 'ability',
  skills: 'skill',
  'damage-types': 'damage-type',
  'magic-schools': 'magic-school',
  conditions: 'condition',
  classes: 'class',
  subclasses: 'subclass',
  species: 'species',
  spells: 'spell',
  feats: 'feat',
  backgrounds: 'background',
  equipment: 'equipment',
  'equipment-categories': 'equipment-category',
  'weapon-properties': 'weapon-property',
  'weapon-mastery-properties': 'weapon-mastery',
}

/**
 * The key of the entry a source URL points at, or null. A proficiency is not an entry: it stands
 * for the skill, tool, category or saving throw it names, so it resolves to that.
 */
function keyForUrl(url, proficiencies) {
  const [, , , type, index] = url.split('/')
  if (type === 'proficiencies') {
    if (index.startsWith('saving-throw-')) return `ability.${index.slice('saving-throw-'.length)}`
    const target = proficiencies.get(index)?.reference?.url
    return target ? keyForUrl(target, proficiencies) : null
  }
  return URL_KINDS[type] ? `${URL_KINDS[type]}.${index}` : null
}

/** A copy of a source value where every reference also carries the key of what it points at. */
function withKeys(value, keyOf) {
  if (Array.isArray(value)) return value.map((item) => withKeys(item, keyOf))
  if (!isObject(value)) return value
  const out = {}
  for (const [field, item] of Object.entries(value)) out[field] = withKeys(item, keyOf)
  if (typeof value.index === 'string' && typeof value.url === 'string') {
    const key = keyOf(value.url)
    if (key) out.key = key
  }
  return out
}

/** Drops (and reports) keys that point at an entry the content doesn't have, such as a magic item. */
function checkKeys(groups) {
  const known = new Set(Object.values(groups).flat().map((item) => item.entry.key))
  const walk = (value, owner) => {
    if (Array.isArray(value)) return value.forEach((item) => walk(item, owner))
    if (!isObject(value)) return
    if (typeof value.key === 'string' && !known.has(value.key)) {
      warn(`${owner}: points at ${value.key}, which is not imported; kept as a name only`)
      delete value.key
    }
    Object.values(value).forEach((item) => walk(item, owner))
  }
  for (const items of Object.values(groups)) {
    for (const { entry } of items) walk(entry.data, entry.key)
  }
}

/** Markdown from the source's line-per-paragraph text, with "A | B" lines made into tables. */
function toMarkdown(source) {
  if (typeof source !== 'string' || source.trim() === '') {
    return null
  }
  const lines = source.replace(/\r\n/g, '\n').split('\n').map((line) => line.trim()).filter(Boolean)
  const blocks = []
  let table = null
  for (const line of lines) {
    if (line.includes(' | ') || line.startsWith('|')) {
      const cells = line.replace(/^\||\|$/g, '').split('|').map((cell) => cell.trim())
      const row = `| ${cells.join(' | ')} |`
      if (!table) {
        table = [row, `| ${cells.map(() => '---').join(' | ')} |`]
        blocks.push(table)
      } else {
        table.push(row)
      }
      continue
    }
    table = null
    blocks.push(line)
  }
  return blocks.map((block) => (Array.isArray(block) ? block.join('\n') : block)).join('\n\n')
}

/**
 * One source record as an entry plus its English and Portuguese text.
 * `extra` adds language-neutral data the record doesn't carry itself (class level tables).
 * `keyOf`, when given, adds to each reference the key of the entry it points at (see withKeys).
 */
function convert(record, ptRecord, { kind, key, parent = null, sort = 0, omit = [], extra = {}, keyOf = null }) {
  const text = { en: {}, pt: {}, missing: [] }
  const body = {}
  for (const [field, value] of Object.entries(record)) {
    if (!['index', 'url', 'updated_at', 'name', 'description', 'summary', ...omit].includes(field)) {
      body[field] = keyOf ? withKeys(value, keyOf) : value
    }
  }
  const ptBody = ptRecord ?? {}
  const data = { ...(split(body, ptBody, [], text) ?? {}), ...extra }

  const entry = { key, kind }
  if (parent) entry.parent = parent
  if (sort) entry.sort = sort
  if (Object.keys(data).length) entry.data = data

  const words = (source, fields) => {
    const out = { name: source.name }
    if (source.summary) out.summary = source.summary
    const markdown = toMarkdown(source.description)
    if (markdown) out.body = markdown
    if (Object.keys(fields).length) out.fields = fields
    return out
  }

  const en = words(record, text.en)
  let pt = null
  if (!ptRecord || typeof ptRecord.name !== 'string') {
    warn(`${key}: no Portuguese record`)
  } else {
    // A field the translation lacks shows in English rather than not at all.
    const fields = { ...text.en, ...text.pt }
    pt = { ...words({ ...ptRecord, description: ptRecord.description || record.description }, fields), status: 'draft' }
    if (record.description && !ptRecord.description) {
      warn(`${key}: Portuguese has no description; shown in English`)
    }
    for (const where of text.missing) {
      warn(`${key}: "${where}" has no Portuguese; shown in English`)
    }
  }
  return { entry, en, pt }
}

/* ---------- the groups ---------- */

const byIndex = (list) => new Map(list.map((record) => [record.index, record]))
const levelNumber = (value, levels) =>
  typeof value === 'number' ? value : (levels.get(value?.index)?.level ?? 0)

/** A level-table row without its words: the number, bonuses, class counters and feature keys. */
function levelRow(level) {
  const row = { level: level.level }
  if (level.prof_bonus !== undefined) row.prof_bonus = level.prof_bonus
  if (level.features?.length) row.features = level.features.map((feature) => `feature.${feature.index}`)
  for (const field of ['class_specific', 'subclass_specific', 'spellcasting']) {
    if (level[field] !== undefined) row[field] = level[field]
  }
  return row
}

/*
 * The source says which category an item is in twice, on the item and in the category's list, and
 * the two disagree for a few items (Longsword is missing from Martial Melee Weapons' list, Disguise
 * Kit from Tools' own). An item is taken to be in every category either side names, except for
 * the mistakes below, which the SRD 5.2.1 tables settle.
 */
const CATEGORY_FIXES = {
  // SRD 5.2.1 Armor table: Hide Armor is Medium Armor. The item says Light; the list is right.
  'hide-armor': { remove: ['light-armor'] },
}

/** Gives each English equipment record every category it belongs to (see CATEGORY_FIXES). */
function mergeCategories(items, categories) {
  const byItem = new Map()
  for (const category of categories) {
    for (const item of category.equipment ?? []) {
      if (!byItem.has(item.index)) byItem.set(item.index, [])
      byItem.get(item.index).push(category)
    }
  }
  for (const item of items) {
    const remove = CATEGORY_FIXES[item.index]?.remove ?? []
    const own = (item.equipment_categories ?? []).filter((category) => !remove.includes(category.index))
    for (const category of byItem.get(item.index) ?? []) {
      if (!remove.includes(category.index) && !own.some((ref) => ref.index === category.index)) {
        own.push({ index: category.index, name: category.name, url: category.url })
      }
    }
    item.equipment_categories = own
  }
}

/* ---------- magic items ---------- */

const MAGIC_ITEM_TYPES = {
  Armor: 'armor', Potion: 'potion', Ring: 'ring', Rod: 'rod', Scroll: 'scroll', Staff: 'staff', Wand: 'wand', Weapon: 'weapon',
  'Wondrous Item': 'wondrous',
}

const RARITIES = {
  Common: 'common', Uncommon: 'uncommon', Rare: 'rare', 'Very Rare': 'very-rare', Legendary: 'legendary', Artifact: 'artifact',
  'Rarity Varies': 'varies',
}

// "Weapon (Any Melee Weapon)": the equipment categories a type line's words stand for.
const BASE_CATEGORIES = {
  'Any Ammunition': ['ammunition'],
  'Any Simple or Martial': ['weapons'],
  'Any Melee Weapon': ['melee-weapons'],
  'Any Light, Medium, or Heavy': ['light-armor', 'medium-armor', 'heavy-armor'],
  'Any Medium or Heavy, Except Hide Armor': ['medium-armor', 'heavy-armor'],
}
const BASE_EXCEPT = { 'Any Medium or Heavy, Except Hide Armor': ['equipment.hide-armor'] }

// Items that work as a weapon without their type line saying so. Every staff is a Quarterstaff.
const BASE_FIXES = { 'rod-of-lordly-might': ['equipment.mace'] }

/*
 * Items that are really several, each with a rarity of its own. In `table` ones the versions are
 * the rows of the item's table (name first, rarity last); in `paragraphs` ones each has a
 * paragraph that starts with "Agility (Very Rare).", and `tail` is the line where text about all
 * of them starts again. Items with +1, +2 and +3 versions come already split from the source.
 */
const MAGIC_ITEM_VERSIONS = {
  'belt-of-giant-strength': { from: 'table' },
  'potion-of-giant-strength': { from: 'table' },
  'potions-of-healing': { from: 'table' },
  'ioun-stone': { from: 'paragraphs' },
  'feather-token': { from: 'paragraphs', tail: 'Feather Tokens' },
}

/*
 * The numbers a magic item changes for as long as it is worn, held or attuned to, read from its
 * text (SRD 5.2.1), so the character sheet can count them:
 *   ac, saves, checks, spell_attack, spell_dc   added
 *   ac_unarmored                                added with no armor and no shield
 *   ac_base                                     Armor Class without armor, plus Dexterity
 *   set                                         an ability score, unless it is already higher
 *   raise                                       added to an ability score, up to 20
 *   trained, unburdened                         armor anyone can wear; armor with no Strength
 *                                               requirement and no Disadvantage on Stealth
 *   attack                                      how a weapon differs from the one it's made from
 * A weapon's or armor's own bonus is `bonus`. What lasts a while (a potion) or depends on the
 * situation (a flaming blade) is left to the table.
 */
const MAGIC_ITEM_EFFECTS = {
  'amulet-of-health': { set: { con: 19 } },
  'belt-of-dwarvenkind': { raise: { con: 2 } },
  'belt-of-giant-strength-hill': { set: { str: 21 } },
  'belt-of-giant-strength-frost-or-stone': { set: { str: 23 } },
  'belt-of-giant-strength-fire': { set: { str: 25 } },
  'belt-of-giant-strength-cloud': { set: { str: 27 } },
  'belt-of-giant-strength-storm': { set: { str: 29 } },
  'bracers-of-defense': { ac_unarmored: 2 },
  'cloak-of-protection': { ac: 1, saves: 1 },
  'dwarven-thrower': { attack: { throw_range: { normal: 20, long: 60 } } },
  'elven-chain': { trained: true },
  'energy-bow': { attack: { damage_type: 'damage-type.force', ammunition: false } },
  'gauntlets-of-ogre-power': { set: { str: 19 } },
  'headband-of-intellect': { set: { int: 19 } },
  'ioun-stone-agility': { raise: { dex: 2 } },
  'ioun-stone-fortitude': { raise: { con: 2 } },
  'ioun-stone-insight': { raise: { wis: 2 } },
  'ioun-stone-intellect': { raise: { int: 2 } },
  'ioun-stone-leadership': { raise: { cha: 2 } },
  'ioun-stone-protection': { ac: 1 },
  'ioun-stone-strength': { raise: { str: 2 } },
  'luck-blade': { saves: 1 },
  'mithral-armor': { unburdened: true },
  'ring-of-protection': { ac: 1, saves: 1 },
  'robe-of-stars': { saves: 1 },
  'robe-of-the-archmagi': { ac_base: 15, spell_attack: 2, spell_dc: 2 },
  'scarab-of-protection': { ac: 1 },
  'staff-of-power': { ac: 2, saves: 2, spell_attack: 2 },
  'staff-of-the-magi': { spell_attack: 2 },
  'staff-of-the-woodlands': { spell_attack: 2 },
  'stone-of-good-luck-luckstone': { saves: 1, checks: 1 },
  'sun-blade': { attack: { damage_type: 'damage-type.radiant', finesse: true, trained: ['equipment.shortsword'] } },
  'talisman-of-pure-good': { spell_attack: 2 },
  'talisman-of-ultimate-evil': { spell_attack: 2 },
  'thunderous-greatclub': { set: { str: 20 } },
  'wand-of-the-war-mage-1': { spell_attack: 1 },
  'wand-of-the-war-mage-2': { spell_attack: 2 },
  'wand-of-the-war-mage-3': { spell_attack: 3 },
}

const slug = (text) => text.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
const RARITY_WORDS = Object.keys(RARITIES).join('|')
const VERSION_START = new RegExp(`^(.+?) \\((${RARITY_WORDS})\\)\\. `)

/** The versions of an item that is really several (see MAGIC_ITEM_VERSIONS), in both languages. */
function magicItemVersions(record, ptRecord) {
  const rule = MAGIC_ITEM_VERSIONS[record.index]
  if (!rule) return [{ record, ptRecord }]
  const version = (name, ptName, rarity, lines, ptLines) => ({
    record: { ...record, index: slug(name), name, rarity: { name: rarity }, desc: lines },
    ptRecord: { ...ptRecord, name: ptName, desc: ptLines },
  })

  if (rule.from === 'table') {
    const cells = (line) => line.replace(/^\||\|$/g, '').split('|').map((cell) => cell.trim())
    return record.desc.flatMap((line, at) => {
      const row = cells(line)
      return line.startsWith('|') && RARITIES[row.at(-1)]
        ? [version(row[0], cells(ptRecord.desc[at])[0], row.at(-1), record.desc, ptRecord.desc)]
        : []
    })
  }

  const starts = record.desc.flatMap((line, at) => (VERSION_START.test(line) ? [at] : []))
  const tail = rule.tail ? record.desc.indexOf(rule.tail) : record.desc.length
  return starts.map((start, order) => {
    const [, name, rarity] = record.desc[start].match(VERSION_START)
    const ptName = ptRecord.desc[start].slice(0, ptRecord.desc[start].indexOf(' ('))
    const pick = (lines) => [...lines.slice(0, starts[0]), ...lines.slice(start, starts[order + 1] ?? tail), ...lines.slice(tail)]
    return version(`${record.name} (${name})`, `${ptRecord.name} (${ptName})`, rarity, pick(record.desc), pick(ptRecord.desc))
  })
}

/**
 * Markdown from a magic item's lines: "• a • b" run together becomes a list, bold loses its
 * italics, and the tables' own "|---|---|" lines go (toMarkdown writes them).
 */
const magicItemText = (lines) =>
  toMarkdown(
    lines
      .join('\n')
      .replace(/^\|(-{3,}\|)+$/gm, '')
      .replace(/\s*•\s*/g, '\n- ')
      .replace(/\*\*_(.+?)_\*\*/g, '**$1**'),
  )

/**
 * Magic items: type, rarity, Attunement, the equipment each is made from ("any melee weapon"), its
 * own bonus and what it changes on the sheet. One entry per item a character can own: an item
 * with +1, +2 and +3 versions is three, and the record that only presents them is left out.
 */
function magicItems(source, equipment) {
  const inCategory = (category) =>
    equipment.en.filter((item) => item.equipment_categories.some((ref) => ref.index === category)).map((item) => `equipment.${item.index}`)
  const named = new Map(equipment.en.map((item) => [item.name, `equipment.${item.index}`]))
  const presenter = new Map(source.en.flatMap((record) => record.variants.map((variant) => [variant.index, record])))
  const inBrackets = (line) => line.match(/\((.+)\)$/)?.[1] ?? null

  const items = source.en
    .filter((record) => record.variants.length === 0)
    .flatMap((record) => magicItemVersions(record, source.pt.get(record.index)))
    .map(({ record, ptRecord }) => {
      const key = `magic-item.${record.index}`
      const parent = presenter.get(record.index)
      // "Weapon (Any Ammunition)". A version's line may name its rarity instead; the presenter's doesn't.
      const typeLine = (parent ?? record).desc[0]
      const ptTypeLine = (parent ? source.pt.get(parent.index) : ptRecord).desc[0]
      const type = MAGIC_ITEM_TYPES[typeLine.replace(/ \(.*$/, '')]
      const rarity = RARITIES[record.rarity.name.replace(/ \(.*$/, '')]
      if (!type || !rarity) warn(`${key}: unknown type or rarity ("${typeLine}", "${record.rarity.name}")`)

      const base = inBrackets(typeLine)
      const except = BASE_EXCEPT[base] ?? []
      const bases = (
        BASE_FIXES[record.index] ??
        (type === 'staff' ? ['equipment.quarterstaff'] : null) ??
        BASE_CATEGORIES[base]?.flatMap(inCategory) ??
        base?.split(/, or |, | or /).map((name) => named.get(name) ?? warn(`${key}: no equipment called "${name}"`)) ??
        []
      ).filter((item) => item && !except.includes(item))

      // The version's own rarity ("Rare (+2)") may follow the type line.
      const from = new RegExp(`^(${RARITY_WORDS}) \\(.+\\)$`).test(record.desc[1]) ? 2 : 1
      const text = record.desc.slice(from).join(' ')
      const bonus =
        (parent && base ? record.name.match(/\+(\d)$/) : null) ??
        text.match(/\+(\d) bonus to attack rolls and damage rolls made with (?:this|it)/) ??
        (type === 'armor' ? text.match(/\+(\d) bonus to Armor Class(?! against)/) : null)
      const effects = MAGIC_ITEM_EFFECTS[record.index]
      for (const value of Object.values(effects ?? {}).flatMap((effect) => (isObject(effect) ? Object.values(effect) : [effect]))) {
        if (typeof value === 'number' && !new RegExp(`\\b${value}\\b`).test(text)) warn(`${key}: its text doesn't say ${value}`)
      }

      const data = { type, rarity }
      if (record.attunement) data.attunement = true
      if (bases.length) data.bases = bases
      if (bonus) data.bonus = Number(bonus[1])
      // Nothing but its bonus: "Longsword +1" says it all.
      if (parent && base) data.plain = true
      if (effects) data.effects = effects

      const words = (name, lines, line, limit) => {
        const fields = {}
        if (inBrackets(line)) fields.base = inBrackets(line)
        if (limit) fields.attunement = limit
        return { name, body: magicItemText(lines.slice(from)), ...(Object.keys(fields).length ? { fields } : {}) }
      }
      return {
        entry: { key, kind: 'magic-item', data },
        en: words(record.name.replace(/, \+/, ' +'), record.desc, typeLine, record['limited-to']),
        pt: { ...words(ptRecord.name, ptRecord.desc, ptTypeLine, ptRecord['limited-to']), status: 'draft' },
      }
    })

  const known = new Set(items.map(({ entry }) => entry.key.slice('magic-item.'.length)))
  for (const index of Object.keys(MAGIC_ITEM_EFFECTS)) {
    if (!known.has(index)) warn(`magic item effects for "${index}", which doesn't exist`)
  }
  return items
}

/* ---------- building ---------- */

async function build(sourceDir) {
  const load = (file) => loadSource(file, sourceDir)
  const [
    abilities, skills, damageTypes, schools, languages, conditions, species, subspecies, traits, classes, subclasses, features, levels, spells,
    backgrounds, feats, equipment, categories, weaponProperties, masteries, proficiencies, magic,
  ] = await Promise.all(
    [
      'Ability-Scores', 'Skills', 'Damage-Types', 'Magic-Schools', 'Languages', 'Conditions', 'Species', 'Subspecies', 'Traits', 'Classes', 'Subclasses', 'Features', 'Levels', 'Spells',
      'Backgrounds', 'Feats', 'Equipment', 'Equipment-Categories', 'Weapon-Properties', 'Weapon-Mastery-Properties', 'Proficiencies', 'Magic-Items',
    ].map(load),
  )

  mergeCategories(equipment.en, categories.en)
  mergeCategories([...equipment.pt.values()], [...categories.pt.values()])
  const proficienciesByIndex = byIndex(proficiencies.en)
  const keyOf = (url) => keyForUrl(url, proficienciesByIndex)

  const simple = (source, kind, options = {}) =>
    source.en.map((record) => convert(record, source.pt.get(record.index), { kind, key: `${kind}.${record.index}`, ...options }))

  // A language's note (Primordial's dialects) is its description; most have none.
  const noteAsDescription = ({ note, ...record }) => (note ? { ...record, description: note } : record)
  const withNotes = (source) => ({
    en: source.en.map(noteAsDescription),
    pt: new Map([...source.pt].map(([index, record]) => [index, noteAsDescription(record)])),
  })

  // What each category, weapon property and mastery applies to, so its page can list the items.
  const itemsWhere = (match) => equipment.en.filter(match).map((item) => `equipment.${item.index}`)
  const hasRef = (list, index) => (list ?? []).some((ref) => ref.index === index)
  const listing = (source, kind, match) =>
    source.en
      .map((record) => ({ record, items: itemsWhere((item) => match(item, record.index)) }))
      // A category only magic items use (rings, wands) has no equipment to list; they have their own section.
      .filter(({ items }) => items.length)
      .map(({ record, items }) =>
        convert(record, source.pt.get(record.index), { kind, key: `${kind}.${record.index}`, omit: ['equipment'], extra: { items } }),
      )

  const levelsByIndex = byIndex(levels.en)
  const levelTable = (match) =>
    levels.en.filter(match).sort((a, b) => a.level - b.level).map(levelRow)

  return {
    reference: [
      ...simple(abilities, 'ability'),
      ...simple(skills, 'skill'),
      ...simple(damageTypes, 'damage-type'),
      ...simple(schools, 'magic-school'),
      ...simple(withNotes(languages), 'language'),
    ],
    conditions: simple(conditions, 'condition'),
    species: [
      ...simple(species, 'species'),
      ...subspecies.en.map((record) =>
        convert(record, subspecies.pt.get(record.index), {
          kind: 'subspecies',
          key: `subspecies.${record.index}`,
          parent: `species.${record.species.index}`,
        }),
      ),
      // Traits can belong to several species, so they stay top-level and list their owners in data.
      ...simple(traits, 'trait'),
    ],
    classes: [
      ...classes.en.map((record) =>
        convert(record, classes.pt.get(record.index), {
          kind: 'class',
          key: `class.${record.index}`,
          omit: ['class_levels', 'spells'],
          // Proficiencies and starting gear mix kinds too, and character creation reads them.
          keyOf,
          extra: { levels: levelTable((level) => level.class?.index === record.index && !level.subclass) },
        }),
      ),
      ...subclasses.en.map((record) => {
        const rows = levelTable((level) => level.subclass?.index === record.index)
        return convert(record, subclasses.pt.get(record.index), {
          kind: 'subclass',
          key: `subclass.${record.index}`,
          parent: `class.${record.class.index}`,
          // Its features are entries of their own (Features), listed under it.
          omit: ['features', 'subclass_levels'],
          extra: rows.length ? { levels: rows } : {},
        })
      }),
      ...features.en.map((record) =>
        convert(record, features.pt.get(record.index), {
          kind: 'feature',
          key: `feature.${record.index}`,
          parent: record.subclass ? `subclass.${record.subclass.index}` : `class.${record.class.index}`,
          sort: levelNumber(record.level, levelsByIndex),
          omit: ['level'],
          extra: { level: levelNumber(record.level, levelsByIndex) },
        }),
      ),
    ],
    spells: simple(spells, 'spell'),
    backgrounds: simple(backgrounds, 'background', { keyOf }),
    feats: simple(feats, 'feat', { keyOf }),
    equipment: [
      ...simple(equipment, 'equipment', { keyOf }),
      ...listing(categories, 'equipment-category', (item, index) => hasRef(item.equipment_categories, index)),
      ...listing(weaponProperties, 'weapon-property', (item, index) => hasRef(item.properties, index)),
      ...listing(masteries, 'weapon-mastery', (item, index) => item.mastery?.index === index),
    ],
    'magic-items': magicItems(magic, equipment),
  }
}

/* ---------- writing ---------- */

const json = (value) => `${JSON.stringify(value, null, 2)}\n`

async function readExisting(file) {
  return existsSync(file) ? JSON.parse(await readFile(file, 'utf8')) : {}
}

async function write(groups) {
  for (const dir of ['entries', 'text/en', 'text/pt_BR']) {
    await mkdir(path.join(OUT, dir), { recursive: true })
  }

  const totals = { entries: 0, en: 0, pt: 0, keptReviewed: 0 }
  for (const [group, items] of Object.entries(groups)) {
    const ptFile = path.join(OUT, 'text', 'pt_BR', `${group}.json`)
    const existingPt = await readExisting(ptFile)
    const en = {}
    const pt = {}
    for (const { entry, en: english, pt: portuguese } of items) {
      en[entry.key] = english
      if (existingPt[entry.key]?.status === 'reviewed') {
        pt[entry.key] = existingPt[entry.key]
        totals.keptReviewed++
      } else if (portuguese) {
        pt[entry.key] = portuguese
      }
    }
    await writeFile(path.join(OUT, 'entries', `${group}.json`), json(items.map((item) => item.entry)))
    await writeFile(path.join(OUT, 'text', 'en', `${group}.json`), json(en))
    await writeFile(ptFile, json(pt))
    totals.entries += items.length
    totals.en += Object.keys(en).length
    totals.pt += Object.keys(pt).length
    console.log(`${group.padEnd(11)} ${String(items.length).padStart(4)} entries, ${String(Object.keys(pt).length).padStart(4)} in Portuguese`)
  }

  await writeFile(path.join(OUT, 'SOURCE.md'), sourceNotice())
  return totals
}

function sourceNotice() {
  return `# Source of this content

Generated by \`scripts/content/convert-5e-bits.mjs\`. Don't edit \`entries/\` or \`text/en/\` by
hand: run the converter again. Portuguese texts may be edited; set \`"status": "reviewed"\` once
checked, and the converter will keep them.

- Rules text: System Reference Document 5.2.1 by Wizards of the Coast LLC, CC-BY-4.0
  (https://www.dndbeyond.com/srd). The credit is shown on the Fantasia 5E system.
- Data and the Portuguese translation: 5e-bits, ${SOURCE.repository}, folder
  \`${SOURCE.folder}\`, commit \`${SOURCE.commit}\` (${SOURCE.date}). MIT License, see
  LICENSE-5e-bits.md.
- Eldritch Invocations (\`invocations.json\`) and Metamagic options (\`metamagic.json\`) aren't in the
  5e-bits data. Their English is taken from the official SRD 5.2.1 PDF; their Portuguese was
  translated for this project with the same terms, also a draft. The converter leaves those files
  alone: edit them by hand.
- The Portuguese was machine-translated upstream and has not been reviewed by a native speaker
  (5e-bits pull requests #1567 to #1571). Every Portuguese text starts as \`draft\`.
- Distances: the English uses feet; the Portuguese text uses metres. \`data\` keeps the English
  numbers (feet).
`
}

async function writeLicence(sourceDir) {
  const file = path.join(OUT, 'LICENSE-5e-bits.md')
  if (sourceDir) {
    if (!existsSync(file)) warn('LICENSE-5e-bits.md not written: run once without --source to fetch it')
    return
  }
  const url = `https://raw.githubusercontent.com/5e-bits/5e-srd-api/${SOURCE.commit}/packages/5e-database/LICENSE.md`
  const response = await fetch(url)
  if (!response.ok) throw new Error(`${url}: HTTP ${response.status}`)
  await writeFile(file, await response.text())
}

/* ---------- main ---------- */

const sourceFlag = process.argv.indexOf('--source')
const sourceDir = sourceFlag > -1 ? path.resolve(process.argv[sourceFlag + 1] ?? '') : null

const groups = await build(sourceDir)
checkKeys(groups)
const totals = await write(groups)
await writeLicence(sourceDir)

console.log(`\n${totals.entries} entries, ${totals.en} English texts, ${totals.pt} Portuguese (${totals.keptReviewed} reviewed kept).`)
if (warnings.length) {
  console.log(`${warnings.length} warning(s):`)
  for (const message of warnings.slice(0, 40)) console.log(`  - ${message}`)
  if (warnings.length > 40) console.log(`  ... and ${warnings.length - 40} more`)
}
console.log(`Written to ${path.relative(ROOT, OUT)}. Next: php artisan system:import fantasia-5e`)
