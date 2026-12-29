import { useLayoutEffect, useMemo, useRef } from 'react'
import { motion } from 'motion/react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import AppShell from '../components/AppShell'
import { EntryRow, SpellTag } from '../components/CompendiumParts'
import { Rule } from '../components/Ornaments'
import { Button, Card, Field, Plaque, SectionTitle, Stagger } from '../components/ui'
import { useLocale } from '../i18n/LocaleContext'
import {
  EQUIPMENT_GROUPS,
  FEAT_TYPES,
  MAGIC_ITEM_TYPES,
  RARITIES,
  SECTIONS,
  byKey,
  byKeys,
  compendiumPath,
  displayName,
  equipmentGroup,
  equipmentMeta,
  featPrerequisites,
  fold,
  magicItemMeta,
  rarityName,
  ref,
  searchText,
  sectionById,
  speciesSize,
  spellLevel,
  useDistance,
  useNames,
  useSystems,
  useWeight,
} from '../lib/compendium'
import { useCachedApi } from '../lib/useApi'
import { useTitle } from '../lib/useTitle'

const SLIDE = { type: 'spring', stiffness: 500, damping: 38 }
// The filters a section has, by the name each has in the URL.
const FILTERS = { spells: ['level', 'school', 'class'], 'magic-items': ['type', 'rarity'] }

/**
 * One system's compendium: a tab per section (spells, classes, species, backgrounds, feats,
 * equipment, magic items, conditions, rules), a search by name and filters: level, school and
 * class for spells, type and rarity for magic items. The tab, the search and the filters live in
 * the URL, so Back returns to the same list and a list can be shared.
 */
export default function SystemCompendium() {
  const { systemId } = useParams()
  const { t } = useLocale()
  const [params, setParams] = useSearchParams()
  const section = sectionById(params.get('section'))
  const query = params.get('q') ?? ''
  const filterNames = FILTERS[section.id] ?? []
  const filters = Object.fromEntries(filterNames.map((name) => [name, params.get(name) ?? '']))

  const systems = useSystems()
  const system = systems.data?.find((item) => String(item.id) === systemId)
  const names = useNames(systemId)
  const list = useCachedApi(`/systems/${systemId}/entries?kind=${section.kinds.join(',')}`)

  const sectionName = t(`compendium.sections.${section.id}`)
  useTitle(system ? `${sectionName} · ${system.name}` : t('compendium.title'))

  // Search words are worked out once per list, not on every keystroke.
  const indexed = useMemo(
    () => (list.data ?? []).map((entry) => ({ entry, words: searchText({ ...entry, name: displayName(entry) }) })),
    [list.data],
  )

  const terms = fold(query).split(/\s+/).filter(Boolean)
  const filtering = terms.length > 0 || filterNames.some((name) => filters[name])
  const shown = indexed
    .filter(({ words }) => terms.every((term) => words.includes(term)))
    .map(({ entry }) => entry)
    .filter((entry) => matchesFilters(entry, filters))

  function update(changes) {
    // From the address bar, not the last render: a search typed and a filter picked in quick
    // succession must both stick.
    setParams(
      () => {
        const next = new URLSearchParams(window.location.search)
        for (const [name, value] of Object.entries(changes)) {
          if (value) {
            next.set(name, value)
          } else {
            next.delete(name)
          }
        }
        return next
      },
      { replace: true },
    )
  }

  const clearFilters = () => update(Object.fromEntries(['q', ...filterNames].map((name) => [name, ''])))
  const missing = list.status === 'error' && list.error?.status === 404

  return (
    <AppShell busy={list.status === 'loading'}>
      <Link to="/compendium" className="mb-2 inline-block rounded-sm text-body-sm text-link underline hover:text-fg-strong">
        {t('compendium.back')}
      </Link>

      {/* One minmax(0, 1fr) column, so a wide child scrolls inside its card instead of widening the page. */}
      <Stagger className="grid grid-cols-1 gap-3">
        <Card glass aria-labelledby="system-title">
          <Plaque>{t('compendium.title')}</Plaque>
          <p className="rubric pt-1">{t('compendium.title')}</p>
          <h1 id="system-title" className="mt-0.5 text-h1 text-relic wrap-break-word">
            {system?.name ?? t('compendium.title')}
          </h1>
          {system?.description && <p className="mt-1 max-w-prose text-body text-fg">{system.description}</p>}
          <Rule className="my-1.5" />

          <SectionTabs systemId={systemId} current={section.id} />

          <div className={`mt-2 grid gap-1.5 ${filterNames.length > 0 ? 'sm:grid-cols-2' : ''}`}>
            <div className={filterNames.length > 0 ? 'sm:col-span-2' : ''}>
              <Field id="compendium-search" label={t('compendium.searchLabel')} hint={t('compendium.searchHint')}>
                <input
                  id="compendium-search"
                  type="search"
                  enterKeyHint="search"
                  autoComplete="off"
                  spellCheck={false}
                  placeholder={t('compendium.searchPlaceholder')}
                  value={query}
                  onChange={(event) => update({ q: event.target.value })}
                  aria-describedby="compendium-search-hint"
                  className="field"
                />
              </Field>
            </div>
            {filterNames.length > 0 && <Filters section={section.id} names={names} filters={filters} onChange={update} />}
          </div>
        </Card>

        <Card aria-labelledby="results-title">
          <div className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-0.5">
            <SectionTitle id="results-title">{sectionName}</SectionTitle>
            {list.status === 'ready' && (
              <p aria-live="polite" className="text-body-sm text-fg-muted tabular-nums">
                {t('compendium.count', { count: shown.length })}
              </p>
            )}
          </div>

          {list.status === 'loading' && (
            <p role="status" className="mt-1.5 text-body text-fg-muted">
              {t('compendium.loading')}
            </p>
          )}

          {list.status === 'error' && (
            <div role="alert" className="mt-1.5">
              <p className="text-body text-fg">
                {missing ? t('compendium.systemMissingBody') : t('compendium.loadError')}
              </p>
              {!missing && (
                <Button variant="secondary" size="sm" onClick={list.reload} className="mt-1">
                  {t('common.tryAgain')}
                </Button>
              )}
            </div>
          )}

          {list.status === 'ready' && shown.length === 0 && (
            <div className="mt-1.5">
              <p className="text-body text-fg-muted">{filtering ? t('compendium.noMatch') : t('compendium.noContent')}</p>
              {filtering && (
                <Button variant="secondary" size="sm" onClick={clearFilters} className="mt-1">
                  {t('compendium.clear')}
                </Button>
              )}
            </div>
          )}

          {list.status === 'ready' && shown.length > 0 && (
            <SectionList section={section} systemId={systemId} entries={shown} names={names} />
          )}
        </Card>

        {system?.attribution && (
          <Card aria-labelledby="credits-title" className="p-2">
            <h2 id="credits-title" className="rubric">
              {t('compendium.credits')}
            </h2>
            <p className="mt-0.5 text-caption text-fg-muted wrap-break-word">{system.attribution}</p>
          </Card>
        )}
      </Stagger>
    </AppShell>
  )
}

function matchesFilters(entry, filters) {
  const data = entry.data ?? {}
  return (
    (!filters.level || String(data.level) === filters.level) &&
    (!filters.school || data.school?.index === filters.school) &&
    (!filters.class || (data.classes ?? []).some((item) => item.index === filters.class)) &&
    (!filters.type || data.type === filters.type) &&
    (!filters.rarity || data.rarity === filters.rarity)
  )
}

/**
 * The sections as links with one sliding highlight, like the language switch. Links, not ARIA
 * tabs: each section is its own URL. On a phone they scroll sideways, with the current one in
 * view; wider screens wrap them, so none is out of sight.
 */
function SectionTabs({ systemId, current }) {
  const { t } = useLocale()
  const nav = useRef(null)
  useLayoutEffect(() => {
    const tab = nav.current?.querySelector('[aria-current]')
    if (tab) {
      const { left, width } = tab.getBoundingClientRect()
      const box = nav.current.getBoundingClientRect()
      nav.current.scrollLeft += left + width / 2 - (box.left + box.width / 2)
    }
  }, [current])
  return (
    <nav ref={nav} aria-label={t('compendium.sectionsLabel')} className="-mx-0.5 overflow-x-auto px-0.5 pb-0.5">
      <ul className="inline-flex min-h-5.5 gap-0.5 rounded-md border border-line p-0.5 sm:flex-wrap">
        {SECTIONS.map((section) => {
          const active = section.id === current
          return (
            <li key={section.id} className="flex min-h-4">
              <Link
                to={compendiumPath(systemId, section.id)}
                aria-current={active ? 'page' : undefined}
                className={`relative flex items-center rounded-sm px-1.5 text-body-sm font-semibold whitespace-nowrap transition-colors duration-150 ${
                  active ? 'text-on-contrast' : 'text-fg-muted hover:text-fg-strong'
                }`}
              >
                {active && (
                  <motion.span layoutId="compendium-section" transition={SLIDE} className="absolute inset-0 rounded-sm bg-contrast" />
                )}
                <span className="relative">{t(`compendium.sections.${section.id}`)}</span>
              </Link>
            </li>
          )
        })}
      </ul>
    </nav>
  )
}

/** The ways players look for a spell (level, school, class) or a magic item (type, rarity). */
function Filters({ section, names, filters, onChange }) {
  const { t, locale } = useLocale()
  const options = (kind) =>
    Object.values(names)
      .filter((entry) => entry.kind === kind)
      .map((entry) => ({ value: entry.key.slice(kind.length + 1), label: entry.name }))
      .sort((a, b) => a.label.localeCompare(b.label, locale))

  const selects = {
    level: {
      label: t('compendium.spell.levelFilter'),
      any: t('compendium.anyLevel'),
      options: Array.from({ length: 10 }, (_, level) => ({ value: String(level), label: spellLevel(t, level) })),
    },
    school: { label: t('compendium.spell.school'), any: t('compendium.anySchool'), options: options('magic-school') },
    class: { label: t('compendium.spell.class'), any: t('compendium.anyClass'), options: options('class') },
    type: {
      label: t('compendium.magicItem.type'),
      any: t('compendium.magicItem.anyType'),
      options: MAGIC_ITEM_TYPES.map((type) => ({ value: type, label: t(`compendium.magicItem.groups.${type}`) })),
    },
    rarity: {
      label: t('compendium.magicItem.rarity'),
      any: t('compendium.magicItem.anyRarity'),
      options: RARITIES.map((rarity) => ({ value: rarity, label: rarityName(t, rarity) })),
    },
  }

  return (
    <>
      {FILTERS[section].map((name) => ({ name, ...selects[name] })).map((select) => (
        <Field key={select.name} id={`filter-${select.name}`} label={select.label}>
          <select
            id={`filter-${select.name}`}
            value={filters[select.name]}
            onChange={(event) => onChange({ [select.name]: event.target.value })}
            className="field"
          >
            <option value="">{select.any}</option>
            {select.options.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </Field>
      ))}
    </>
  )
}

/** The entries of one section, grouped where the section has groups (spell levels, rule kinds). */
function SectionList({ section, systemId, entries, names }) {
  const { t } = useLocale()
  const distance = useDistance()
  const weight = useWeight()

  if (section.id === 'spells') {
    const levels = [...new Set(entries.map((entry) => entry.data?.level ?? 0))].sort((a, b) => a - b)
    return (
      <div className="mt-1.5 grid gap-2">
        {levels.map((level) => (
          <Group key={level} title={level === 0 ? t('compendium.spell.cantrips') : spellLevel(t, level)}>
            {entries
              .filter((entry) => (entry.data?.level ?? 0) === level)
              .map((entry) => (
                <EntryRow
                  key={entry.key}
                  systemId={systemId}
                  entry={entry}
                  meta={[ref(names, 'magic-school', entry.data?.school)?.name, entry.fields?.casting_time, entry.fields?.range]
                    .filter(Boolean)
                    .join(' · ')}
                  badges={
                    <>
                      {entry.data?.ritual && (
                        <SpellTag short={t('compendium.spell.ritualShort')} label={t('compendium.spell.ritual')} />
                      )}
                      {entry.data?.concentration && (
                        <SpellTag
                          short={t('compendium.spell.concentrationShort')}
                          label={t('compendium.spell.concentration')}
                        />
                      )}
                    </>
                  }
                />
              ))}
          </Group>
        ))}
      </div>
    )
  }

  if (section.id === 'equipment') {
    return (
      <GroupedList
        groups={EQUIPMENT_GROUPS}
        groupOf={equipmentGroup}
        // The group titles are the categories' own names, in the reader's language.
        title={(group) => byKey(names, `equipment-category.${group}`)?.name}
        entries={entries}
        systemId={systemId}
        meta={(entry) => equipmentMeta(entry, { t, names, weight })}
      />
    )
  }

  if (section.id === 'magic-items') {
    return (
      <GroupedList
        groups={MAGIC_ITEM_TYPES}
        groupOf={(entry) => entry.data?.type}
        title={(type) => t(`compendium.magicItem.groups.${type}`)}
        entries={entries}
        systemId={systemId}
        meta={(entry) => magicItemMeta(entry, t)}
      />
    )
  }

  if (section.id === 'feats') {
    return (
      <GroupedList
        groups={FEAT_TYPES}
        groupOf={(entry) => entry.data?.type}
        title={(type) => t(`compendium.feat.groups.${type}`)}
        entries={entries}
        systemId={systemId}
        meta={(entry) => featPrerequisites(entry, t).join(' · ')}
      />
    )
  }

  if (section.id === 'rules') {
    return (
      <div className="mt-1.5 grid gap-2">
        {section.kinds
          .filter((kind) => entries.some((entry) => entry.kind === kind))
          .map((kind) => (
            <Group key={kind} title={t(`compendium.groups.${kind}`)}>
              {entries
                .filter((entry) => entry.kind === kind)
                .map((entry) => (
                  <EntryRow
                    key={entry.key}
                    systemId={systemId}
                    entry={entry}
                    name={displayName(entry)}
                    meta={kind === 'ability' ? entry.name : kind === 'skill' ? ref(names, 'ability', entry.data?.ability_score)?.name : null}
                  />
                ))}
            </Group>
          ))}
      </div>
    )
  }

  const meta = (entry) => {
    if (entry.kind === 'class') {
      return [entry.data?.hit_die && `d${entry.data.hit_die}`, entry.fields?.['primary_ability.desc']].filter(Boolean).join(' · ')
    }
    if (entry.kind === 'species') {
      return [speciesSize(entry, t), entry.data?.speed && t('compendium.species.speedValue', { speed: distance(entry.data.speed) })]
        .filter(Boolean)
        .join(' · ')
    }
    if (entry.kind === 'background') {
      // "INT, WIS, CHA · Magic Initiate": the ability scores it raises and its origin feat.
      return [
        byKeys(names, entry.data?.ability_scores)
          .map((ability) => ability.name)
          .join(', '),
        byKey(names, entry.data?.feat)?.name,
      ]
        .filter(Boolean)
        .join(' · ')
    }
    return null
  }

  return (
    <ul className={`mt-1.5 grid gap-x-2 gap-y-0.5 ${section.id === 'conditions' ? 'sm:grid-cols-3' : 'sm:grid-cols-2'}`}>
      {entries.map((entry) => (
        <EntryRow key={entry.key} systemId={systemId} entry={entry} meta={meta(entry)} />
      ))}
    </ul>
  )
}

/**
 * Entries under group titles, groups in the given order. An entry whose group isn't in the list
 * (a homebrew feat type) goes in a last group titled by its own code.
 */
function GroupedList({ groups, groupOf, title, entries, systemId, meta }) {
  const known = new Set(groups)
  const extra = [...new Set(entries.map(groupOf).filter((group) => !known.has(group)))]
  return (
    <div className="mt-1.5 grid gap-2">
      {[...groups, ...extra]
        .map((group) => ({ group, items: entries.filter((entry) => groupOf(entry) === group) }))
        .filter(({ items }) => items.length > 0)
        .map(({ group, items }) => (
          <Group key={group ?? 'other'} title={(known.has(group) && title(group)) || group || '—'}>
            {items.map((entry) => (
              <EntryRow key={entry.key} systemId={systemId} entry={entry} meta={meta(entry)} />
            ))}
          </Group>
        ))}
    </div>
  )
}

/** A titled run of rows inside the results card, such as "Level 3". */
function Group({ title, children }) {
  return (
    <section>
      <h3 className="rubric border-b border-line-soft pb-0.5">{title}</h3>
      <ul className="mt-0.5 grid gap-x-2 gap-y-0.5 sm:grid-cols-2">{children}</ul>
    </section>
  )
}
