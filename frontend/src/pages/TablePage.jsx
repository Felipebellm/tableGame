import { useState } from 'react'
import { motion } from 'motion/react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import AppShell from '../components/AppShell'
import ConfirmDialog from '../components/ConfirmDialog'
import InviteForm from '../components/InviteForm'
import { Avatar, Button, ButtonLink, Card, RoleBadge, Stagger, Stamp } from '../components/ui'
import { cardVariants } from '../components/styles'
import { useAuth } from '../context/AuthContext'
import { ApiError } from '../lib/api'
import { formatDate } from '../lib/dates'
import { useApi } from '../lib/useApi'
import { useTitle } from '../lib/useTitle'

/** One table: who sits at it and, for the game master, inviting and removing players. */
export default function TablePage() {
  const { id } = useParams()
  const { user, authFetch } = useAuth()
  const navigate = useNavigate()
  const table = useApi(`/tables/${id}`)
  useTitle(table.data?.name ?? 'Table')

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
          : 'The server didn’t answer. Try again in a moment.',
      )
    }
  }

  return (
    <AppShell>
      <Link to="/" className="mb-2 inline-block rounded-sm text-body-sm text-link underline hover:text-fg-strong">
        ← Your tables
      </Link>

      <Stagger className="grid gap-3">
        <Card glass aria-labelledby="table-title">
          <Stamp className="-rotate-2">{isMaster ? 'Game master' : 'Player'}</Stamp>
          <p className="text-label text-fg-muted">{system.name}</p>
          <h1 id="table-title" className="mt-0.5 text-h1 text-fg-strong wrap-break-word">
            {name}
          </h1>
          {description ? (
            <p className="mt-1 max-w-prose text-body whitespace-pre-line text-fg wrap-break-word">{description}</p>
          ) : (
            isMaster && (
              <p className="mt-1 text-body text-fg-muted">No description yet. Add one in the settings.</p>
            )
          )}
          <p className="mt-1.5 text-body-sm text-fg-muted">
            You’re {isMaster ? 'the game master' : 'a player'} here. Characters, maps and sessions arrive in the
            next phases.
          </p>
          <div className="mt-2 flex flex-wrap gap-1">
            {isMaster ? (
              <ButtonLink to={`/tables/${id}/settings`} variant="secondary" size="sm">
                Table Settings
              </ButtonLink>
            ) : (
              <Button variant="secondary" size="sm" onClick={() => setConfirm({ kind: 'leave' })}>
                Leave Table
              </Button>
            )}
          </div>
        </Card>

        <Card aria-labelledby="members-title">
          <h2 id="members-title" className="text-h2 text-fg-strong">
            At the Table
          </h2>
          <ul className="mt-1.5 divide-y divide-line-soft">
            {members.map((member) => (
              <li key={member.id} className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 py-1">
                <Avatar name={member.name} />
                <span className="min-w-0 flex-1">
                  <span title={member.name} className="block truncate text-body text-fg-strong">
                    <bdi>{member.name}</bdi>
                    {member.id === user.id && <span className="text-fg-muted"> (you)</span>}
                  </span>
                  <span className="block text-caption text-fg-muted tabular-nums">
                    Joined {formatDate(member.joined_at)}
                  </span>
                </span>
                <RoleBadge role={member.role} />
                {isMaster && member.role !== 'master' && (
                  <Button
                    variant="secondary"
                    size="sm"
                    aria-label={`Remove ${member.name}`}
                    onClick={() => setConfirm({ kind: 'remove', member })}
                  >
                    Remove
                  </Button>
                )}
              </li>
            ))}
          </ul>
          {isMaster && members.length === 1 && (
            <p className="mt-1 text-body-sm text-fg-muted">Nobody else yet. Invite your players below.</p>
          )}
        </Card>

        {isMaster && <MasterInvites tableId={id} />}
      </Stagger>

      <ConfirmDialog
        open={confirm !== null}
        title={confirm?.kind === 'leave' ? `Leave ${name}?` : `Remove ${confirm?.member.name}?`}
        confirmLabel={confirm?.kind === 'leave' ? 'Leave Table' : 'Remove Player'}
        busyLabel={confirm?.kind === 'leave' ? 'Leaving…' : 'Removing…'}
        busy={confirmBusy}
        error={confirmError}
        onConfirm={handleConfirm}
        onCancel={closeConfirm}
      >
        {confirm?.kind === 'leave'
          ? 'You lose your seat at this table. The game master can invite you again.'
          : 'They lose their seat at this table. You can invite them again later.'}
      </ConfirmDialog>
    </AppShell>
  )
}

/** Loading, missing or failed: the table can't be shown yet. */
function TableUnavailable({ table }) {
  if (table.status === 'loading') {
    return (
      <Card glass role="status" className="text-fg-muted">
        <p className="text-body">Loading the table…</p>
      </Card>
    )
  }

  const missing = table.error instanceof ApiError && table.error.status === 404
  return (
    <Card glass aria-labelledby="table-problem">
      <h1 id="table-problem" className="text-h2 text-fg-strong">
        {missing ? 'This Table Isn’t Available' : 'The Table Didn’t Load'}
      </h1>
      <p className="mt-1 text-body text-fg">
        {missing
          ? 'It was deleted, or you’re not seated at it.'
          : 'The server didn’t answer. Check your connection and try again.'}
      </p>
      <div className="mt-2 flex flex-wrap gap-1">
        {!missing && (
          <Button variant="secondary" size="sm" onClick={table.reload}>
            Try Again
          </Button>
        )}
        <ButtonLink to="/" variant="secondary" size="sm">
          Back to Your Tables
        </ButtonLink>
      </div>
    </Card>
  )
}

/** The game master's invite form and the invitations still waiting to be used. */
function MasterInvites({ tableId }) {
  const { authFetch } = useAuth()
  const pending = useApi(`/tables/${tableId}/invitations`)
  const [revoking, setRevoking] = useState(null)
  const [revokeError, setRevokeError] = useState('')

  async function revoke(invitation) {
    setRevoking(invitation.id)
    setRevokeError('')
    try {
      await authFetch(`/tables/${tableId}/invitations/${invitation.id}`, { method: 'DELETE' })
    } catch {
      setRevokeError(`The invitation for ${invitation.email} couldn’t be cancelled. Try again.`)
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
        title="Invite a Player"
        description="Enter their email to get a one-time link, valid for 7 days. Send it yourself: it works whether or not they have an account yet."
        onCreated={pending.reload}
      />

      {(list.length > 0 || revokeError) && (
        <motion.section variants={cardVariants} initial="hidden" animate="show" aria-labelledby="pending-title" className="card p-3">
          <h2 id="pending-title" className="text-h2 text-fg-strong">
            Waiting to Join
          </h2>
          <p aria-live="polite" className="text-body-sm text-danger">
            {revokeError}
          </p>
          <ul className="mt-1 divide-y divide-line-soft">
            {list.map((invitation) => (
              <li key={invitation.id} className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 py-1">
                <span className="min-w-0 flex-1">
                  <span className="block text-body text-fg wrap-break-word">{invitation.email}</span>
                  <span className="block text-caption text-fg-muted tabular-nums">
                    Link valid until {formatDate(invitation.expires_at)}
                  </span>
                </span>
                <Button
                  variant="secondary"
                  size="sm"
                  busy={revoking === invitation.id}
                  aria-label={`Cancel the invitation for ${invitation.email}`}
                  onClick={() => revoke(invitation)}
                >
                  {revoking === invitation.id ? 'Cancelling…' : 'Cancel Link'}
                </Button>
              </li>
            ))}
          </ul>
        </motion.section>
      )}
    </>
  )
}
