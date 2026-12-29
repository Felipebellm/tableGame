import { useMemo, useState } from 'react'
import { useLocale } from '../i18n/LocaleContext'
import { COINS, itemName, signed } from '../lib/characters'
import {
  EQUIPMENT_GROUPS,
  MAGIC_ITEM_TYPES,
  byKey,
  byKeys,
  equipmentGroup,
  equipmentMeta,
  fold,
  magicItemMeta,
  rarityName,
  searchText,
  useDistance,
  useNames,
  useWeight,
} from '../lib/compendium'
import { useCachedApi } from '../lib/useApi'
import { EntryLink } from './CompendiumParts'
import ConfirmDialog from './ConfirmDialog'
import { Button, Card, Field, SectionTitle, Spinner } from './ui'

// What the character carries and fights with. Its player and the game master both change it; every
// press is one small action the server applies (see lib/useSheetActions.js).

/** Rulebook items listed at a time in the Add Items panel. */
const PAGE = 8

const MAGIC = [1, 2, 3]

/** The Kind filter's values for magic items: all of them, or one type ("magic-weapon"). */
const ALL_MAGIC = 'magic'
const magicGroup = (type) => `${ALL_MAGIC}-${type}`

/** Magic items made to be used up: the last one goes without asking. */
const CONSUMABLE = ['potion', 'scroll']

const TEXT_BUTTON = 'min-h-3 rounded-sm font-semibold text-link underline hover:text-fg-strong'

const STEP_BUTTON =
  'inline-flex size-5.5 shrink-0 items-center justify-center rounded-md border border-line text-h3 text-fg transition-colors duration-150 hover:bg-raised hover:text-fg-strong'

const toInt = (text, fallback) => {
  const value = Number.parseInt(text, 10)
  return Number.isInteger(value) ? value : fallback
}

function ItemLink({ item, context }) {
  const { entry, systemId } = context
  const name = itemName(item, entry)
  return item.key ? <EntryLink systemId={systemId} entry={{ ...entry(item.key), name }} /> : name
}

/* ---------- attacks ---------- */

/** An attack with each equipped weapon, and an Unarmed Strike: what to roll, and how far it goes. */
export function AttacksCard({ attacks, items, context }) {
  const { t, names, entry, systemId } = context
  const distance = useDistance()

  // "1d8+3", or a plain number when no die is rolled (1 + Strength).
  const roll = ({ dice, modifier }) => (dice === '1' ? String(Math.max(0, 1 + modifier)) : `${dice}${modifier === 0 ? '' : signed(modifier)}`)
  const details = (attack) =>
    [
      attack.reach && t('characters.attacks.reach', { distance: distance(attack.reach) }),
      attack.range && t(attack.reach ? 'characters.attacks.thrown' : 'characters.attacks.range', { normal: distance(attack.range.normal), long: distance(attack.range.long) }),
      attack.ammunition && t('characters.attacks.ammunition', { name: entry(attack.ammunition.key).name, left: attack.ammunition.left }),
    ].filter(Boolean)

  return (
    <Card aria-labelledby="attacks-title">
      <SectionTitle id="attacks-title">{t('characters.attacks.title')}</SectionTitle>
      <ul className="mt-1 divide-y divide-line-soft">
        {attacks.map((attack) => (
          <li key={attack.item ?? 'unarmed'} className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-0.5 py-1">
            <div className="min-w-0 basis-full sm:flex-1 sm:basis-0">
              <p className="text-body text-fg">
                {attack.key ? <ItemLink item={items.find((item) => item.id === attack.item)} context={context} /> : t('characters.attacks.unarmed')}
              </p>
              <p className="text-caption text-fg-muted">
                {details(attack).join(' · ')}
                {attack.mastery && (
                  <>
                    {' · '}
                    <EntryLink systemId={systemId} entry={entry(attack.mastery)} />
                  </>
                )}
              </p>
              {attack.notes.map((note) => (
                <p key={note} className="text-caption font-semibold text-fg">
                  {t(`characters.attacks.notes.${note}`)}
                </p>
              ))}
            </div>
            <p className="text-body-sm text-fg-muted">
              <span className="text-body font-semibold text-fg-strong tabular-nums">{signed(attack.bonus)}</span> {t('characters.attacks.toHit')}
            </p>
            <p className="text-body-sm text-fg-muted sm:min-w-20 sm:text-right">
              <span className="text-body font-semibold text-fg-strong tabular-nums">{roll(attack.damage)}</span> {names[attack.damage.type]?.name}
              {attack.two_handed && <span className="block text-caption tabular-nums">{t('characters.attacks.twoHanded', { damage: roll(attack.two_handed) })}</span>}
            </p>
          </li>
        ))}
      </ul>
    </Card>
  )
}

/* ---------- inventory ---------- */

/** Coins, weight, the starting gear still to choose, and every item, with ways to add more. */
export function InventoryCard({ inventory, control, context }) {
  const { t, entry } = context
  const { locale } = useLocale()
  const [panel, setPanel] = useState(null)
  const [editing, setEditing] = useState(null)
  const [removing, setRemoving] = useState(null)
  const [done, setDone] = useState('')

  async function act(action, input, message = '') {
    setDone('')
    const sent = await control.act(action, input)
    if (sent) {
      setDone(message)
    }
    return sent
  }
  const nameOf = (item) => itemName(item, entry)

  async function remove() {
    if (await act('remove', { item: removing.id }, t('characters.inventory.removed', { name: nameOf(removing) }))) {
      setEditing(null)
    }
    // Closed either way: an error shows on the card.
    setRemoving(null)
  }

  // The last one of a magic item, or with a name, note or bonus of its own, isn't thrown away by a slip.
  function change(item, amount) {
    if (item.count + amount > 0) {
      act('count', { item: item.id, change: amount })
    } else if (item.name || item.note || item.bonus > 0 || (item.magic && !CONSUMABLE.includes(item.magic.type))) {
      setRemoving(item)
    } else {
      act('count', { item: item.id, change: amount }, t('characters.inventory.removed', { name: nameOf(item) }))
    }
  }

  const items = [...inventory.items].sort((a, b) => nameOf(a).localeCompare(nameOf(b), locale))
  const groups = [
    { id: 'equipment', title: t('characters.inventory.weaponsAndArmor'), items: items.filter((item) => item.slot) },
    { id: 'gear', title: t('characters.inventory.gear'), items: items.filter((item) => !item.slot) },
  ].filter((group) => group.items.length > 0)
  const toggle = (name) => setPanel((open) => (open === name ? null : name))

  return (
    <Card aria-labelledby="inventory-title" aria-busy={control.busy !== null}>
      <div className="flex items-center justify-between gap-1">
        <SectionTitle id="inventory-title">{t('characters.inventory.title')}</SectionTitle>
        {control.busy && <Spinner className="text-fg-muted" />}
      </div>

      <div className="mt-1.5 grid grid-cols-1 gap-x-3 gap-y-2 lg:grid-cols-2">
        <Coins coins={inventory.coins} act={act} t={t} />
        <div className="grid grid-cols-1 content-start gap-1.5">
          <Weight weight={inventory.weight} t={t} />
          {items.some((item) => item.magic?.attunement) && <Attunement attunement={inventory.attunement} t={t} />}
          {inventory.choices.map((choice) => (
            <StartingChoice key={`${choice.index}-${choice.options[0]}`} choice={choice} act={act} context={context} />
          ))}
        </div>
      </div>

      <div className="mt-2 flex flex-wrap gap-1 border-t border-line-soft pt-1.5">
        <Button size="sm" variant="secondary" aria-expanded={panel === 'rules'} aria-controls="inventory-panel" onClick={() => toggle('rules')}>
          {t('characters.inventory.addItems')}
        </Button>
        <Button size="sm" variant="secondary" aria-expanded={panel === 'write'} aria-controls="inventory-panel" onClick={() => toggle('write')}>
          {t('characters.inventory.writeIn')}
        </Button>
      </div>
      <div id="inventory-panel">
        {panel === 'rules' && <AddItems coins={inventory.coins} act={act} context={context} />}
        {panel === 'write' && (
          <div className="mt-1.5 rounded-md border border-line-soft bg-sunken p-1.5">
            <p className="mb-1 max-w-prose text-body-sm text-fg-muted">{t('characters.inventory.writeInHint')}</p>
            <ItemForm
              id="new-item"
              busy={control.busy === 'write'}
              submitLabel={t('characters.inventory.add')}
              onSubmit={async (values) => (await act('write', values, t('characters.inventory.added', { name: values.name, count: values.count }))) && setPanel(null)}
              onCancel={() => setPanel(null)}
              t={t}
            />
          </div>
        )}
      </div>

      <p role="status" className={done ? 'mt-1.5 max-w-prose rounded-md border border-accent/60 bg-accent/10 px-1 py-0.5 text-body-sm text-fg' : 'sr-only'}>
        {done}
      </p>
      {control.error && (
        <p role="alert" className="mt-1 text-body-sm text-danger">
          {control.error}
        </p>
      )}

      {groups.length === 0 ? (
        <p className="mt-1.5 text-body text-fg-muted">{t('characters.inventory.empty')}</p>
      ) : (
        <div className="mt-1.5 grid grid-cols-1 gap-x-3 gap-y-2 lg:grid-cols-2">
          {groups.map((group) => (
            <section key={group.id} aria-labelledby={`inventory-${group.id}`}>
              <h3 id={`inventory-${group.id}`} className="rubric border-b border-line-soft pb-0.5">
                {group.title}
              </h3>
              <ul className="divide-y divide-line-soft">
                {group.items.map((item) => (
                  <ItemRow
                    key={item.id}
                    item={item}
                    name={nameOf(item)}
                    editing={editing === item.id}
                    onEdit={() => setEditing((open) => (open === item.id ? null : item.id))}
                    onChange={(amount) => change(item, amount)}
                    onRemove={() => setRemoving(item)}
                    busy={control.busy === 'edit'}
                    act={act}
                    context={context}
                  />
                ))}
              </ul>
            </section>
          ))}
        </div>
      )}

      <ConfirmDialog
        open={removing !== null}
        title={t('characters.inventory.removeTitle', { name: removing ? nameOf(removing) : '' })}
        confirmLabel={t('characters.inventory.remove')}
        busyLabel={t('characters.inventory.removing')}
        busy={control.busy === 'remove'}
        onConfirm={remove}
        onCancel={() => setRemoving(null)}
      >
        <p>{t('characters.inventory.removeBody')}</p>
      </ConfirmDialog>
    </Card>
  )
}

function Coins({ coins, act, t }) {
  const [amount, setAmount] = useState('')
  const [coin, setCoin] = useState('gp')
  const value = toInt(amount, 0)

  async function change(direction) {
    if (await act('coins', { coin, change: direction * value })) {
      setAmount('')
    }
  }

  return (
    <section aria-labelledby="coins-title">
      <h3 id="coins-title" className="rubric">
        {t('characters.inventory.coins')}
      </h3>
      <dl aria-live="polite" className="mt-0.5 grid grid-cols-5 gap-0.5">
        {Object.keys(COINS).map((key) => (
          <div key={key} className="flex min-w-0 flex-col rounded-md border border-line-soft bg-sunken px-0.5 py-0.5 text-center">
            <dt className="order-2 text-caption font-semibold text-fg-muted">
              <abbr title={t(`characters.inventory.coinNames.${key}`)} className="no-underline">
                {t(`characters.inventory.coinShort.${key}`)}
              </abbr>
            </dt>
            <dd className={`order-1 text-body font-semibold wrap-break-word tabular-nums ${coins[key] > 0 ? 'text-fg-strong' : 'text-fg-muted'}`}>{coins[key]}</dd>
          </div>
        ))}
      </dl>
      <div role="group" aria-label={t('characters.inventory.changeCoins')} className="mt-1 flex flex-wrap items-end gap-1">
        <div className="w-10">
          <Field id="coin-amount" label={t('characters.play.amount')}>
            <input
              id="coin-amount"
              type="number"
              inputMode="numeric"
              min="1"
              autoComplete="off"
              value={amount}
              onChange={(event) => setAmount(event.target.value)}
              className="field tabular-nums"
            />
          </Field>
        </div>
        <div className="min-w-12 flex-1">
          <Field id="coin-kind" label={t('characters.inventory.coinKind')}>
            <select id="coin-kind" value={coin} onChange={(event) => setCoin(event.target.value)} className="field">
              {Object.keys(COINS).map((key) => (
                <option key={key} value={key}>
                  {t(`characters.inventory.coinNames.${key}`)}
                </option>
              ))}
            </select>
          </Field>
        </div>
        <div className="flex gap-1">
          <Button size="sm" variant="secondary" disabled={value <= 0} onClick={() => change(1)}>
            {t('characters.inventory.receive')}
          </Button>
          <Button size="sm" variant="secondary" disabled={value <= 0} onClick={() => change(-1)}>
            {t('characters.inventory.spend')}
          </Button>
        </div>
      </div>
    </section>
  )
}

/** What it all weighs against what the character can carry. Over the limit it warns, nothing more. */
function Weight({ weight: { total, limit }, t }) {
  const weight = useWeight()
  const distance = useDistance()
  const over = total > limit
  return (
    <section aria-labelledby="weight-title">
      <h3 id="weight-title" className="rubric">
        {t('characters.inventory.weight')}
      </h3>
      <p className="mt-0.5 text-body text-fg tabular-nums">{t('characters.inventory.weightOf', { total: weight(total) || '0', limit: weight(limit) })}</p>
      <span aria-hidden="true" className="mt-0.5 block h-0.5 overflow-hidden rounded-sm border border-line-soft bg-sunken">
        <span className={`block h-full ${over ? 'bg-danger' : 'bg-ornament'}`} style={{ width: `${limit > 0 ? Math.min(100, (total / limit) * 100) : 100}%` }} />
      </span>
      {over && <p className="mt-0.5 text-body-sm font-semibold text-danger">{t('characters.inventory.overweight', { distance: distance(5) })}</p>}
    </section>
  )
}

/** How many magic items the character is attuned to, of the few it can be. */
function Attunement({ attunement: { used, max }, t }) {
  return (
    <section aria-labelledby="attunement-title">
      <h3 id="attunement-title" className="rubric">
        {t('compendium.magicItem.attunement')}
      </h3>
      <p aria-live="polite" className="mt-0.5 text-body text-fg tabular-nums">
        {t('characters.inventory.attunedOf', { used, max })}
      </p>
      <p className="text-caption text-fg-muted">{t('characters.inventory.attunedHint')}</p>
    </section>
  )
}

/** Starting gear that names a kind of item ("a Gaming Set"): which one it is. */
function StartingChoice({ choice, act, context }) {
  const { t, entry } = context
  const { locale } = useLocale()
  const [key, setKey] = useState(choice.suggested ?? '')
  const id = `starting-choice-${choice.index}`
  const options = choice.options.map(entry).sort((a, b) => a.name.localeCompare(b.name, locale))
  return (
    <div className="flex items-end gap-1 rounded-md border border-accent/60 bg-accent/10 p-1">
      <div className="min-w-0 flex-1">
        <Field id={id} label={t('characters.inventory.startingChoice', { count: choice.count })}>
          <select id={id} value={key} onChange={(event) => setKey(event.target.value)} className="field">
            <option value="">{t('characters.abilities.pick')}</option>
            {options.map((option) => (
              <option key={option.key} value={option.key}>
                {option.name}
              </option>
            ))}
          </select>
        </Field>
      </div>
      <Button
        size="sm"
        variant="secondary"
        disabled={!key}
        onClick={() => act('choose', { choice: choice.index, key }, t('characters.inventory.added', { name: entry(key).name, count: 1 }))}
      >
        {t('characters.inventory.take')}
      </Button>
    </div>
  )
}

function ItemRow({ item, name, editing, onEdit, onChange, onRemove, busy, act, context }) {
  const { t, entry } = context
  const weight = useWeight()
  const { magic } = item
  const about = [
    // With a name of its own, the row also says what it is.
    item.key && item.name && itemName({ ...item, name: null }, entry),
    magic && rarityName(t, magic.rarity),
    magic?.attunement && entry(item.key).attunement && t('characters.inventory.attunementBy', { who: entry(item.key).attunement }),
    item.note,
  ].filter(Boolean)
  return (
    <li className="py-0.5">
      <div className="flex items-center gap-1">
        <div className="min-w-0 flex-1">
          <p className="text-body text-fg wrap-break-word">
            <ItemLink item={item} context={context} />
          </p>
          {about.length > 0 && <p className="text-caption text-fg wrap-break-word">{about.join(' · ')}</p>}
          <div className="flex flex-wrap items-center gap-x-1.5 text-caption text-fg-muted">
            {item.slot && (
              <label className="inline-flex min-h-3 cursor-pointer items-center gap-0.5 text-fg">
                <input
                  type="checkbox"
                  checked={item.equipped}
                  onChange={(event) => act('equip', { item: item.id, on: event.target.checked })}
                  className="size-2 accent-(--tg-accent)"
                />
                {t('characters.inventory.equipped')}
                <span className="sr-only">: {name}</span>
              </label>
            )}
            {magic?.attunement && (
              <label className="inline-flex min-h-3 cursor-pointer items-center gap-0.5 text-fg">
                <input
                  type="checkbox"
                  checked={magic.attuned}
                  onChange={(event) => act('attune', { item: item.id, on: event.target.checked })}
                  className="size-2 accent-(--tg-accent)"
                />
                {t('characters.inventory.attuned')}
                <span className="sr-only">: {name}</span>
              </label>
            )}
            {item.weight > 0 && <span className="tabular-nums">{weight(item.weight)}</span>}
            <button type="button" aria-expanded={editing} onClick={onEdit} className={TEXT_BUTTON}>
              {t('characters.inventory.edit')}
              <span className="sr-only">: {name}</span>
            </button>
            {item.pack && (
              <button type="button" onClick={() => act('unpack', { item: item.id }, t('characters.inventory.unpacked', { name }))} className={TEXT_BUTTON}>
                {t('characters.inventory.unpack')}
                <span className="sr-only">: {name}</span>
              </button>
            )}
          </div>
        </div>
        <button type="button" onClick={() => onChange(-1)} className={STEP_BUTTON}>
          <span aria-hidden="true">−</span>
          <span className="sr-only">{t('characters.play.less', { name })}</span>
        </button>
        <span aria-live="polite" className="min-w-3 text-center text-body font-semibold text-fg-strong tabular-nums">
          {item.count}
        </span>
        <button type="button" onClick={() => onChange(1)} className={STEP_BUTTON}>
          <span aria-hidden="true">+</span>
          <span className="sr-only">{t('characters.play.more', { name })}</span>
        </button>
      </div>
      {editing && (
        <div className="mt-0.5 mb-1 rounded-md border border-line-soft bg-sunken p-1.5">
          <ItemForm
            id={`item-${item.id}`}
            item={item}
            baseName={item.key ? itemName({ ...item, name: null, bonus: 0 }, entry) : null}
            busy={busy}
            submitLabel={t('characters.sheet.save')}
            onSubmit={async (values) => (await act('edit', { item: item.id, ...values }, t('characters.inventory.saved'))) && onEdit()}
            onCancel={onEdit}
            onRemove={onRemove}
            t={t}
          />
        </div>
      )}
    </li>
  )
}

/**
 * An item's own details. A rulebook item can have a name, a note and, for weapons and armor, a
 * magic bonus (unless its rules already give it one); one written in by hand needs its name and
 * can have a weight.
 */
function ItemForm({ id, item, baseName = null, busy, submitLabel, onSubmit, onCancel, onRemove, t }) {
  const { locale } = useLocale()
  const written = baseName === null
  const canHaveBonus = item?.slot && !item.magic?.own_bonus
  // The interface shows kilograms in Portuguese; the rules count in pounds.
  const perPound = locale === 'pt-BR' ? 0.5 : 1
  const [draft, setDraft] = useState({
    name: item?.name ?? '',
    count: String(item?.count ?? 1),
    weight: item?.unit_weight ? String(item.unit_weight * perPound) : '',
    bonus: String(item?.bonus ?? 0),
    note: item?.note ?? '',
  })
  const [error, setError] = useState('')
  const set = (field) => (event) => setDraft((values) => ({ ...values, [field]: event.target.value }))

  function submit(event) {
    event.preventDefault()
    if (written && !draft.name.trim()) {
      setError(t('characters.inventory.nameRequired'))
      document.getElementById(`${id}-name`)?.focus()
      return
    }
    setError('')
    const count = Math.max(1, toInt(draft.count, 1))
    onSubmit({
      name: draft.name.trim() || null,
      note: draft.note.trim() || null,
      ...(written && { weight: (Number.parseFloat(draft.weight.replace(',', '.')) || 0) / perPound }),
      ...(canHaveBonus && { bonus: Number(draft.bonus) }),
      // Someone else may have used one meanwhile: only sent when changed here.
      ...(count !== item?.count && { count }),
    })
  }

  return (
    <form onSubmit={submit} noValidate className="grid grid-cols-1 gap-1 sm:grid-cols-2">
      <div className="sm:col-span-2">
        <Field id={`${id}-name`} label={t('characters.inventory.name')} error={error} hint={written ? undefined : t('characters.inventory.nameHint')}>
          <input
            id={`${id}-name`}
            type="text"
            maxLength={80}
            autoComplete="off"
            placeholder={baseName ?? undefined}
            value={draft.name}
            onChange={set('name')}
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? `${id}-name-error` : written ? undefined : `${id}-name-hint`}
            className="field"
          />
        </Field>
      </div>
      <Field id={`${id}-count`} label={t('characters.inventory.count')}>
        <input id={`${id}-count`} type="number" inputMode="numeric" min="1" max="9999" autoComplete="off" value={draft.count} onChange={set('count')} className="field tabular-nums" />
      </Field>
      {written && (
        <Field id={`${id}-weight`} label={t('characters.inventory.weightEach')}>
          <input id={`${id}-weight`} type="text" inputMode="decimal" autoComplete="off" value={draft.weight} onChange={set('weight')} className="field tabular-nums" />
        </Field>
      )}
      {canHaveBonus && (
        <Field id={`${id}-bonus`} label={t('characters.inventory.magic')}>
          <select id={`${id}-bonus`} value={draft.bonus} onChange={set('bonus')} className="field">
            <option value="0">{t('characters.inventory.noMagic')}</option>
            {MAGIC.map((bonus) => (
              <option key={bonus} value={bonus}>
                +{bonus}
              </option>
            ))}
          </select>
        </Field>
      )}
      <div className="sm:col-span-2">
        <Field id={`${id}-note`} label={t('characters.inventory.note')}>
          <textarea id={`${id}-note`} rows={2} maxLength={500} value={draft.note} onChange={set('note')} className="field" />
        </Field>
      </div>
      <div className="flex flex-wrap gap-1 sm:col-span-2">
        <Button type="submit" size="sm" busy={busy}>
          {submitLabel}
        </Button>
        <Button size="sm" variant="secondary" type="button" onClick={onCancel}>
          {t('common.cancel')}
        </Button>
        {onRemove && (
          <Button size="sm" variant="danger" type="button" className="ml-auto" onClick={onRemove}>
            {t('characters.inventory.remove')}
          </Button>
        )}
      </div>
    </form>
  )
}

/* ---------- adding from the rules ---------- */

/**
 * Search the rules' equipment and magic items. Equipment is bought with the character's coins or
 * added for free; a magic item is found or given, and one that can be several weapons or armors
 * asks which.
 */
function AddItems({ coins, act, context }) {
  const { t, systemId } = context
  const names = useNames(systemId)
  const weight = useWeight()
  const list = useCachedApi(`/systems/${systemId}/entries?kind=equipment,magic-item`)
  const [query, setQuery] = useState('')
  const [group, setGroup] = useState('')
  const [amount, setAmount] = useState('1')
  const [limit, setLimit] = useState(PAGE)

  // Equipment first, then magic items.
  const indexed = useMemo(
    () =>
      (list.data ?? [])
        .map((entry) => ({ entry, words: searchText(entry), groups: isMagic(entry) ? [ALL_MAGIC, magicGroup(entry.data.type)] : [equipmentGroup(entry)] }))
        .sort((a, b) => isMagic(a.entry) - isMagic(b.entry)),
    [list.data],
  )
  const terms = fold(query).split(/\s+/).filter(Boolean)
  const found = indexed.filter((one) => (!group || one.groups.includes(group)) && terms.every((term) => one.words.includes(term))).map((one) => one.entry)
  const count = Math.min(9999, Math.max(1, toInt(amount, 1)))
  const purse = Object.entries(COINS).reduce((sum, [coin, value]) => sum + coins[coin] * value, 0)
  const price = ({ data }) => (data.cost?.quantity ?? 0) * (COINS[data.cost?.unit] ?? 0) * count
  const search = (setter) => (event) => {
    setter(event.target.value)
    setLimit(PAGE)
  }
  const add = (entry, pay) => {
    const pieces = count * (entry.data.quantity ?? 1)
    return act('add', { key: entry.key, count, pay }, t(pay ? 'characters.inventory.bought' : 'characters.inventory.added', { name: entry.name, count: pieces }))
  }

  return (
    <div className="mt-1.5 rounded-md border border-line-soft bg-sunken p-1.5">
      <div className="grid grid-cols-1 gap-1 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_5rem]">
        <Field id="item-search" label={t('characters.inventory.search')}>
          <input
            id="item-search"
            type="search"
            enterKeyHint="search"
            autoComplete="off"
            spellCheck={false}
            value={query}
            onChange={search(setQuery)}
            className="field"
          />
        </Field>
        <Field id="item-group" label={t('characters.inventory.kind')}>
          <select id="item-group" value={group} onChange={search(setGroup)} className="field">
            <option value="">{t('characters.inventory.allKinds')}</option>
            <optgroup label={t('compendium.sections.equipment')}>
              {EQUIPMENT_GROUPS.map((key) => (
                <option key={key} value={key}>
                  {byKey(names, `equipment-category.${key}`)?.name}
                </option>
              ))}
            </optgroup>
            <optgroup label={t('compendium.sections.magic-items')}>
              <option value={ALL_MAGIC}>{t('characters.inventory.allMagic')}</option>
              {MAGIC_ITEM_TYPES.map((type) => (
                <option key={type} value={magicGroup(type)}>
                  {t(`compendium.magicItem.groups.${type}`)}
                </option>
              ))}
            </optgroup>
          </select>
        </Field>
        <Field id="item-amount" label={t('characters.inventory.count')}>
          <input
            id="item-amount"
            type="number"
            inputMode="numeric"
            min="1"
            max="9999"
            autoComplete="off"
            value={amount}
            onChange={(event) => setAmount(event.target.value)}
            className="field tabular-nums"
          />
        </Field>
      </div>

      {list.status === 'loading' && (
        <p role="status" className="mt-1 text-body-sm text-fg-muted">
          {t('compendium.loading')}
        </p>
      )}
      {list.status === 'error' && (
        <div role="alert" className="mt-1">
          <p className="text-body-sm text-fg">{t('compendium.loadError')}</p>
          <Button variant="secondary" size="sm" onClick={list.reload} className="mt-1">
            {t('common.tryAgain')}
          </Button>
        </div>
      )}
      {list.status === 'ready' && (
        <>
          <p aria-live="polite" className="mt-1 text-caption text-fg-muted tabular-nums">
            {found.length === 0 ? t('compendium.noMatch') : t('characters.inventory.found', { count: found.length })}
          </p>
          <ul className="divide-y divide-line-soft">
            {found.slice(0, limit).map((entry) => {
              if (isMagic(entry)) {
                return <MagicItemRow key={entry.key} entry={entry} names={names} count={count} act={act} t={t} systemId={systemId} />
              }
              const affordable = price(entry) <= purse
              return (
                <li key={entry.key} className="flex flex-wrap items-center justify-end gap-x-1 gap-y-0.5 py-0.5">
                  <div className="min-w-0 basis-full sm:flex-1 sm:basis-0">
                    <p className="text-body text-fg">
                      <EntryLink systemId={systemId} entry={entry} />
                    </p>
                    <p className="text-caption text-fg-muted">
                      {[
                        equipmentMeta(entry, { t, names, weight }),
                        entry.data.quantity > 1 && t('characters.inventory.bundle', { count: entry.data.quantity }),
                        !affordable && t('characters.inventory.tooExpensive'),
                      ]
                        .filter(Boolean)
                        .join(' · ')}
                    </p>
                  </div>
                  <Button size="sm" variant="secondary" disabled={!affordable} aria-label={`${t('characters.inventory.buy')}: ${entry.name}`} onClick={() => add(entry, true)}>
                    {t('characters.inventory.buy')}
                  </Button>
                  <Button size="sm" variant="secondary" aria-label={`${t('characters.inventory.addFree')}: ${entry.name}`} onClick={() => add(entry, false)}>
                    {t('characters.inventory.addFree')}
                  </Button>
                </li>
              )
            })}
          </ul>
          {found.length > limit && (
            <Button size="sm" variant="secondary" className="mt-1" onClick={() => setLimit((value) => value + 3 * PAGE)}>
              {t('characters.inventory.showMore', { count: found.length - limit })}
            </Button>
          )}
        </>
      )}
    </div>
  )
}

const isMagic = (entry) => entry.kind === 'magic-item'

/** A magic item to add: "Flame Tongue", made from the weapon picked in the row. */
function MagicItemRow({ entry, names, count, act, systemId, t }) {
  const { locale } = useLocale()
  const bases = byKeys(names, entry.data.bases ?? []).sort((a, b) => a.name.localeCompare(b.name, locale))
  const [picked, setPicked] = useState('')
  const base = bases.length > 1 ? picked : null
  // The name it will have in the inventory: "Longsword +2".
  const name = itemName(
    { key: entry.key, base, name: null, bonus: entry.data.bonus ?? 0, magic: { plain: entry.data.plain, own_bonus: Boolean(entry.data.bonus), choices: bases.length } },
    (key) => (key === entry.key ? entry : byKey(names, key)),
  )
  return (
    <li className="flex flex-wrap items-center justify-end gap-x-1 gap-y-0.5 py-0.5">
      <div className="min-w-0 basis-full sm:flex-1 sm:basis-0">
        <p className="text-body text-fg">
          <EntryLink systemId={systemId} entry={entry} />
        </p>
        <p className="text-caption text-fg-muted">
          {t(`compendium.magicItem.types.${entry.data.type}`)} · {magicItemMeta(entry, t)}
        </p>
      </div>
      {bases.length > 1 && (
        <select
          aria-label={`${t('characters.inventory.madeFrom')}: ${entry.name}`}
          value={picked}
          onChange={(event) => setPicked(event.target.value)}
          className="field min-w-0 flex-1 sm:max-w-24"
        >
          <option value="">{t('characters.inventory.madeFrom')}</option>
          {bases.map((option) => (
            <option key={option.key} value={option.key}>
              {option.name}
            </option>
          ))}
        </select>
      )}
      <Button
        size="sm"
        variant="secondary"
        disabled={base === ''}
        aria-label={`${t('characters.inventory.add')}: ${entry.name}`}
        onClick={() => act('add', { key: entry.key, base, count }, t('characters.inventory.added', { name, count }))}
      >
        {t('characters.inventory.add')}
      </Button>
    </li>
  )
}
