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

async function build(sourceDir) {
  const load = (file) => loadSource(file, sourceDir)
  const [
    abilities, skills, damageTypes, schools, languages, conditions, species, subspecies, traits, classes, subclasses, features, levels, spells,
    backgrounds, feats, equipment, categories, weaponProperties, masteries, proficiencies,
  ] = await Promise.all(
    [
      'Ability-Scores', 'Skills', 'Damage-Types', 'Magic-Schools', 'Languages', 'Conditions', 'Species', 'Subspecies', 'Traits', 'Classes', 'Subclasses', 'Features', 'Levels', 'Spells',
      'Backgrounds', 'Feats', 'Equipment', 'Equipment-Categories', 'Weapon-Properties', 'Weapon-Mastery-Properties', 'Proficiencies',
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
      // A category only magic items use (rings, wands) has nothing to list yet.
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
