import { useState } from 'react'
import { motion } from 'motion/react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import AppShell from '../components/AppShell'
import ConfirmDialog from '../components/ConfirmDialog'
import InviteForm from '../components/InviteForm'
import { Rule, Sigil } from '../components/Ornaments'
import { HitPointBar } from '../components/PlayCards'
import { Avatar, Button, ButtonLink, Card, Plaque, RoleBadge, SectionTitle, Stagger } from '../components/ui'
import { cardVariants } from '../components/styles'
import { useAuth } from '../context/AuthContext'
import { characterPath } from '../lib/characters'
import { compendiumPath } from '../lib/compendium'
import { useLocale } from '../i18n/LocaleContext'
import { ApiError } from '../lib/api'
import { formatDate } from '../lib/dates'
import { mapPath } from '../lib/maps'
import { useApi } from '../lib/useApi'
import { useTitle } from '../lib/useTitle'

/** One table: who sits at it and, for the game master, inviting and removing players. */
export default function TablePage() {
  const { id } = useParams()
  const { user, authFetch } = useAuth()
  const navigate = useNavigate()
  const { t } = useLocale()
  const table = useApi(`/tables/${id}`)
  useTitle(table.data?.name ?? t('table.titleFallback'))

  // { kind: 'leave' } or { kind: 'remove', member }
  const [confirm, setConfirm] = useState(null)
  const [confirmBusy, setConfirmBusy] = useState(false)
  const [confirmError, setConfirmError] = useState('')

  if (table.status !== 'ready') {
    return (
      <AppShell busy={table.status === 'loading'}>
        <TableUnavailable table={table} />
      </AppShell>
    )
  }

  const { name, description, system, my_role: myRole, members } = table.data
  const isMaster = myRole === 'master'

  function closeConfirm() {
    setConfirm(null)
    setConfirmError('')
  }

  async function handleConfirm() {
    const leaving = confirm.kind === 'leave'
    const memberId = leaving ? user.id : confirm.member.id

    setConfirmBusy(true)
    setConfirmError('')
    try {
      await authFetch(`/tables/${id}/members/${memberId}`, { method: 'DELETE' })
      setConfirmBusy(false)
      closeConfirm()
      if (leaving) {
        navigate('/', { replace: true })
      } else {
        table.reload()
      }
    } catch (error) {
      setConfirmBusy(false)
      setConfirmError(
        error instanceof ApiError && error.status < 500
          ? error.message
          : t('common.serverRetry'),
      )
    }
  }

  return (
    <AppShell>
      <Link to="/" className="mb-2 inline-block rounded-sm text-body-sm text-link underline hover:text-fg-strong">
        {t('table.back')}
      </Link>

      <Stagger className="grid gap-3">
        <Card glass aria-labelledby="table-title">
          <Plaque>{t(isMaster ? 'roles.master' : 'roles.player')}</Plaque>
          <div className="flex items-start gap-2 pt-1">
            <Sigil seed={id} size={64} className="relic-glow mt-0.5 hidden sm:block" />
            <div className="min-w-0 flex-1">
              <p className="rubric">{system.name}</p>
              <h1 id="table-title" className="mt-0.5 text-h1 text-relic wrap-break-word">
                {name}
              </h1>
            </div>
          </div>
          <Rule className="my-1.5" />
          {description ? (
            <p className="max-w-prose text-body whitespace-pre-line text-fg wrap-break-word">{description}</p>
          ) : (
            isMaster && (
              <p className="text-body text-fg-muted">{t('table.noDescription')}</p>
            )
          )}
          <p className="mt-1.5 text-body-sm text-fg-muted">
            {t(isMaster ? 'table.youAreMaster' : 'table.youArePlayer')}
          </p>
          <div className="mt-2 flex flex-wrap gap-1">
            <ButtonLink to={mapPath(id)} variant="secondary" size="sm">
              {t('table.map')}
            </ButtonLink>
            {isMaster && (
              <ButtonLink to={`/tables/${id}/settings`} variant="secondary" size="sm">
                {t('table.settings')}
              </ButtonLink>
            )}
            <ButtonLink to={compendiumPath(system.id)} variant="secondary" size="sm">
              {t('table.compendium')}
            </ButtonLink>
            {!isMaster && (
              <Button variant="secondary" size="sm" onClick={() => setConfirm({ kind: 'leave' })}>
                {t('table.leave')}
              </Button>
            )}
          </div>
        </Card>

        <PartyCard tableId={id} />

        <Card aria-labelledby="members-title">
          <SectionTitle id="members-title">{t('table.membersTitle')}</SectionTitle>
          <ul className="mt-1.5 divide-y divide-line-soft">
            {members.map((member) => (
              <li key={member.id} className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 py-1">
                <Avatar name={member.name} />
                <span className="min-w-0 flex-1">
                  <span title={member.name} className="block truncate text-body text-fg-strong">
                    <bdi>{member.name}</bdi>
                    {member.id === user.id && <span className="text-fg-muted"> {t('table.you')}</span>}
                  </span>
                  <span className="mt-0.5 flex flex-wrap items-center gap-x-1 gap-y-0.5">
                    <RoleBadge role={member.role} />
                    <span className="text-caption text-fg-muted tabular-nums">
                      {t('table.joined', { date: formatDate(member.joined_at) })}
                    </span>
                  </span>
                </span>
                {isMaster && member.role !== 'master' && (
                  <Button
                    variant="secondary"
                    size="sm"
                    aria-label={t('table.removeAria', { name: member.name })}
                    onClick={() => setConfirm({ kind: 'remove', member })}
                  >
                    {t('table.remove')}
                  </Button>
                )}
              </li>
            ))}
          </ul>
          {isMaster && members.length === 1 && (
            <p className="mt-1 text-body-sm text-fg-muted">{t('table.nobodyYet')}</p>
          )}
        </Card>

        {isMaster && <MasterInvites tableId={id} />}
      </Stagger>

      <ConfirmDialog
        open={confirm !== null}
        title={
          confirm?.kind === 'leave'
            ? t('table.leaveTitle', { name })
            : t('table.removeTitle', { name: confirm?.member.name })
        }
        confirmLabel={t(confirm?.kind === 'leave' ? 'table.leaveConfirm' : 'table.removeConfirm')}
        busyLabel={t(confirm?.kind === 'leave' ? 'table.leaving' : 'table.removing')}
        busy={confirmBusy}
        error={confirmError}
        onConfirm={handleConfirm}
        onCancel={closeConfirm}
      >
        {t(confirm?.kind === 'leave' ? 'table.leaveBody' : 'table.removeBody')}
      </ConfirmDialog>
    </AppShell>
  )
}

/**
 * The party: every character at the table, who plays it, its hit points and its conditions. A sheet
 * opens for its player and the game master; anyone at the table can make a character of their own.
 */
function PartyCard({ tableId }) {
  const { t } = useLocale()
  const party = useApi(`/tables/${tableId}/characters`, { live: { table: tableId } })
  const characters = party.data?.data ?? []
  const names = party.data?.names ?? {}

  return (
    <Card aria-labelledby="party-title">
      <div className="flex flex-wrap items-center justify-between gap-1">
        <SectionTitle id="party-title">{t('characters.party.title')}</SectionTitle>
        <ButtonLink to={`/tables/${tableId}/characters/new`} size="sm">
          {t('characters.party.create')}
        </ButtonLink>
      </div>

      {party.status === 'loading' && (
        <p role="status" className="mt-1 text-body text-fg-muted">
          {t('characters.party.loading')}
        </p>
      )}
      {party.status === 'error' && (
        <p role="alert" className="mt-1 text-body-sm text-danger">
          {t('characters.party.error')}{' '}
          <button type="button" onClick={party.reload} className="font-semibold underline">
            {t('common.tryAgainInline')}
          </button>
        </p>
      )}
      {party.status === 'ready' && characters.length === 0 && (
        <p className="mt-1 text-body text-fg-muted">{t('characters.party.empty')}</p>
      )}
      {characters.length > 0 && (
        <ul className="mt-1.5 grid grid-cols-1 gap-1 sm:grid-cols-2">
          {characters.map((character) => {
            const details = [
              t('characters.sheet.levelN', { level: character.level }),
              names[character.class],
              names[character.subspecies] ?? names[character.species],
            ]
              .filter(Boolean)
              .join(' · ')
            const vitals = character.vitals
            const afflictions = [
              ...(vitals?.conditions ?? []).map((key) => names[key] ?? key),
              vitals?.exhaustion > 0 && t('characters.play.exhaustionLevel', { level: vitals.exhaustion }),
            ].filter(Boolean)
            const content = (
              <>
                <Avatar name={character.name} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-body font-semibold text-fg-strong">
                    <bdi>{character.name}</bdi>
                  </span>
                  <span className="block text-caption text-fg-muted">{details}</span>
                  <span className="block truncate text-caption text-fg-muted">
                    {character.mine ? t('characters.party.yours') : t('characters.party.playedBy', { name: character.player.name })}
                  </span>
                  {vitals && (
                    <span className="mt-0.5 block">
                      <HitPointBar hitPoints={vitals.hit_points} state={vitals.state} t={t} />
                    </span>
                  )}
                  {afflictions.length > 0 && <span className="mt-0.5 block text-caption font-semibold text-fg">{afflictions.join(', ')}</span>}
                  {character.granted_level > character.level && (
                    <span className="mt-0.5 block text-caption font-semibold text-accent">
                      {t(character.can_level_up ? 'characters.party.levelReady' : 'characters.party.levelWaiting', { level: character.level + 1 })}
                    </span>
                  )}
                </span>
              </>
            )
            return (
              <li key={character.id}>
                {character.can_view ? (
                  <Link
                    to={characterPath(tableId, character.id)}
                    className="flex items-center gap-1.5 rounded-md border border-line-soft bg-sunken p-1 transition-colors duration-150 hover:border-fg-muted"
                  >
                    {content}
                  </Link>
                ) : (
                  <div className="flex items-center gap-1.5 rounded-md border border-line-soft p-1">{content}</div>
                )}
              </li>
            )
          })}
        </ul>
      )}
    </Card>
  )
}

/** Loading, missing or failed: the table can't be shown yet. */
function TableUnavailable({ table }) {
  const { t } = useLocale()
  if (table.status === 'loading') {
    return (
      <Card glass role="status" className="text-fg-muted">
        <p className="text-body">{t('table.loading')}</p>
      </Card>
    )
  }

  const missing = table.error instanceof ApiError && table.error.status === 404
  return (
    <Card glass aria-labelledby="table-problem">
      <h1 id="table-problem" className="text-h2 text-fg-strong">
        {t(missing ? 'table.missingTitle' : 'table.errorTitle')}
      </h1>
      <p className="mt-1 text-body text-fg">
        {t(missing ? 'table.missingBody' : 'common.serverDown')}
      </p>
      <div className="mt-2 flex flex-wrap gap-1">
        {!missing && (
          <Button variant="secondary" size="sm" onClick={table.reload}>
            {t('common.tryAgain')}
          </Button>
        )}
        <ButtonLink to="/" variant="secondary" size="sm">
          {t('common.backToTables')}
        </ButtonLink>
      </div>
    </Card>
  )
}

/** The game master's invite form and the invitations still waiting to be used. */
function MasterInvites({ tableId }) {
  const { authFetch } = useAuth()
  const { t } = useLocale()
  const pending = useApi(`/tables/${tableId}/invitations`)
  const [revoking, setRevoking] = useState(null)
  const [revokeError, setRevokeError] = useState('')

  async function revoke(invitation) {
    setRevoking(invitation.id)
    setRevokeError('')
    try {
      await authFetch(`/tables/${tableId}/invitations/${invitation.id}`, { method: 'DELETE' })
    } catch {
      setRevokeError(t('table.cancelError', { email: invitation.email }))
    } finally {
      setRevoking(null)
      pending.reload()
    }
  }

  const list = pending.data ?? []

  return (
    <>
      <InviteForm
        endpoint={`/tables/${tableId}/invitations`}
        title={t('table.inviteTitle')}
        description={t('table.inviteDescription')}
        onCreated={pending.reload}
      />

      {(list.length > 0 || revokeError) && (
        <motion.section variants={cardVariants} initial="hidden" animate="show" aria-labelledby="pending-title" className="card p-3">
          <SectionTitle id="pending-title">{t('table.pendingTitle')}</SectionTitle>
          <p aria-live="polite" className="text-body-sm text-danger">
            {revokeError}
          </p>
          <ul className="mt-1 divide-y divide-line-soft">
            {list.map((invitation) => (
              <li key={invitation.id} className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 py-1">
                <span className="min-w-0 flex-1">
                  <span className="block text-body text-fg wrap-break-word">{invitation.email}</span>
                  <span className="block text-caption text-fg-muted tabular-nums">
                    {t('table.validUntil', { date: formatDate(invitation.expires_at) })}
                  </span>
                </span>
                <Button
                  variant="secondary"
                  size="sm"
                  busy={revoking === invitation.id}
                  aria-label={t('table.cancelAria', { email: invitation.email })}
                  onClick={() => revoke(invitation)}
                >
                  {t(revoking === invitation.id ? 'table.cancelling' : 'table.cancelLink')}
                </Button>
              </li>
            ))}
          </ul>
        </motion.section>
      )}
    </>
  )
}
