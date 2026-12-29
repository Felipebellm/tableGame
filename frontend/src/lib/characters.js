import { byKey, byKeys, price } from './compendium'

// Character creation by the Fantasia 5E (SRD 5.2.1) rules: the numbers the wizard needs to guide
// the player. The server checks every choice again and works out the sheet itself.

export const ABILITIES = ['str', 'dex', 'con', 'int', 'wis', 'cha']

export const METHODS = ['standard', 'point-buy', 'roll']

export const STANDARD_ARRAY = [15, 14, 13, 12, 10, 8]

/** What each score costs in a point buy, and the points there are to spend. */
export const POINT_BUY_COST = { 8: 0, 9: 1, 10: 2, 11: 3, 12: 4, 13: 5, 14: 7, 15: 9 }
export const POINT_BUY_BUDGET = 27

export const MAX_SCORE = 20

export const modifier = (score) => Math.floor((score - 10) / 2)

/** "+2", "−1", "+0": a bonus as the rules write it, with a real minus sign. */
export const signed = (n) => (n < 0 ? `\u2212${Math.abs(n)}` : `+${n}`)

export const pointsSpent = (base) =>
  ABILITIES.reduce((total, ability) => total + (POINT_BUY_COST[base[ability]] ?? 0), 0)

/** Entry keys from a list of references that carry them ({ index, key }). */
export const keysOf = (references, prefix = '') =>
  (references ?? []).map((reference) => reference?.key).filter((key) => typeof key === 'string' && key.startsWith(prefix))

/** The class's skill choice: { choose, from: [skill keys] }, or null. */
export function skillChoice(classEntry) {
  for (const choice of classEntry?.data?.proficiency_choices ?? []) {
    const from = keysOf((choice.from?.options ?? []).map((option) => option.item))
    if (from.length > 0 && from.every((key) => key.startsWith('skill.'))) {
      return { choose: Number(choice.choose), from }
    }
  }
  return null
}

export const backgroundSkills = (background) => keysOf(background?.data?.proficiencies, 'skill.')

/** The abilities a background can raise, as indexes: ['int', 'wis', 'cha']. */
export const backgroundAbilities = (background) => (background?.data?.ability_scores ?? []).map((ability) => ability.index)

/** The starting-gear options of a class or background (A, B, C), each as its list of gear. */
export function gearOptions(entry) {
  const choice = entry?.kind === 'background' ? entry?.data?.equipment_options?.[0] : entry?.data?.starting_equipment_options?.[0]
  return (choice?.from?.options ?? []).map(flatten)
}

/** One option's gear: { type: 'item', key, count } | { type: 'money', amount, unit } | { type: 'choice', from, count }. */
function flatten(option) {
  switch (option?.option_type) {
    case 'multiple':
      return (option.items ?? []).flatMap(flatten)
    case 'counted_reference':
      return option.of?.key?.startsWith('equipment-category.')
        ? [{ type: 'choice', from: [option.of.key], count: option.count ?? 1 }]
        : [{ type: 'item', key: option.of?.key, count: option.count ?? 1 }]
    case 'money':
      return [{ type: 'money', amount: option.count ?? 0, unit: option.unit ?? 'gp' }]
    case 'choice':
      return [{ type: 'choice', from: choiceKeys(option.choice), count: option.choice?.choose ?? 1 }]
    default:
      return []
  }
}

function choiceKeys(choice) {
  const from = choice?.from ?? {}
  if (from.equipment_category?.key) {
    return [from.equipment_category.key]
  }
  return (from.options ?? []).flatMap((option) =>
    option.option_type === 'choice' ? choiceKeys(option.choice) : [option.item?.key ?? option.of?.key].filter(Boolean),
  )
}

/** The letter of a starting-gear option: A, B, C. */
export const optionLetter = (index) => String.fromCharCode(65 + index)

/**
 * The background increase as the player set it up: pattern '2-1' with `plus2` and `plus1`, or
 * '1-1-1'. Returns { ability: bonus } for the abilities it raises.
 */
export function bonusOf({ pattern, plus2, plus1 }, abilities) {
  if (pattern === '1-1-1') {
    return Object.fromEntries(abilities.map((ability) => [ability, 1]))
  }
  const bonus = {}
  if (plus2) bonus[plus2] = 2
  if (plus1 && plus1 !== plus2) bonus[plus1] = 1
  return bonus
}

/** Coins, from the most to the least valuable, in Copper Pieces. */
export const COINS = { pp: 1000, gp: 100, ep: 50, sp: 10, cp: 1 }

export const characterPath = (tableId, characterId) => `/tables/${tableId}/characters/${characterId}`

/** One piece of gear as words: "8 × Javelin", "15 GP", "one of: Artisan's Tools". */
export function gearText(item, { t, names }) {
  if (item.type === 'money') {
    return price(t, { quantity: item.amount, unit: item.unit })
  }
  if (item.type === 'choice') {
    return t('characters.gear.choice', {
      options: byKeys(names, item.from)
        .map((target) => target.name)
        .join(t('characters.gear.or')),
    })
  }
  const name = byKey(names, item.key)?.name ?? item.key
  return item.count > 1 ? t('characters.gear.count', { count: item.count, name }) : name
}

export const levelUpPath = (tableId, characterId) => `${characterPath(tableId, characterId)}/level-up`

/**
 * A class resource as the class table writes it: "d8" for a die, "5d6" for Sneak Attack, "+3"
 * for a bonus, a distance for Unarmored Movement, a plain count for the rest.
 */
export function resourceValue(key, value, distance) {
  if (key === 'sneak_attack') {
    return `${value.dice_count}d${value.dice_value}`
  }
  if (key.endsWith('_die')) {
    return `d${value}`
  }
  if (key === 'unarmored_movement_bonus') {
    return `+${distance(value)}`
  }
  if (key === 'rage_damage_bonus') {
    return signed(value)
  }
  return String(value)
}

/** For a d20 rolled by the server: that a Halfling's Luck rolled a 1 again, or nothing. */
export const rerolledNote = (result, names, t) => (result.rerolled ? t('characters.play.rerolled', { name: names[result.rerolled]?.name ?? result.rerolled }) : '')

/** Ways a feat's increase can split: [[2], [1, 1]] → '2' and '1-1'. */
export const splitName = (split) => split.join('-')

/**
 * A feat's increase as the player set it up: { split: '2' | '1-1' | '1', first, second } →
 * { ability: amount }.
 */
export function increaseOf({ split, first, second }) {
  const increase = {}
  if (split === '2' && first) increase[first] = 2
  if (split === '1' && first) increase[first] = 1
  if (split === '1-1') {
    if (first) increase[first] = 1
    if (second && second !== first) increase[second] = 1
  }
  return increase
}

export const spellsPath = (tableId, characterId) => `${characterPath(tableId, characterId)}/spells`

const TOME = 'invocation.pact-of-the-tome'

/**
 * The invocations picked, brought in line with each other and the rest of the page: gone when the
 * invocation they need is, asking for a cantrip or feat again when theirs no longer fits. `rules`
 * is the options' invocations; `taken` says what the page's other choices use up
 * ({ feat, skills }). Each pick is { key, target, skills }.
 */
export function settleInvocations(picked, rules, taken) {
  const rule = (key) => rules.options.find((option) => option.key === key)
  let list = picked.filter((one) => rule(one.key))
  // Taking out one can take out another that needs it, so go again until nothing changes.
  for (let before = -1; before !== list.length; ) {
    before = list.length
    list = list.filter((one) => !rule(one.key).requires || list.some((other) => other.key === rule(one.key).requires))
  }
  const seen = new Set()
  return list
    .map((one) => {
      const targets = invocationTargets(rule(one.key), rules, list, taken).map((option) => option.key)
      const target = targets.includes(one.target) ? one.target : null
      return { key: one.key, target, skills: target ? (one.skills ?? []).filter((skill) => !taken.skills.includes(skill)) : [] }
    })
    .filter((one) => {
      const same = `${one.key} ${one.target}`
      const first = !seen.has(same)
      seen.add(same)
      return first
    })
}

/** What an invocation can be about: the known cantrips it can improve, or Origin feats. */
export function invocationTargets(rule, rules, picked, taken) {
  if (rule.target === 'origin-feat') {
    return rules.feats.filter((feat) => feat.repeatable || feat.key !== taken.feat)
  }
  const tome = picked.some((one) => one.key === TOME)
  return rule.target ? rules.cantrips.filter((cantrip) => cantrip.targets.includes(rule.target) && (tome || !cantrip.tome)) : []
}

export const choicesPath = (tableId, characterId) => `${characterPath(tableId, characterId)}/choices`
