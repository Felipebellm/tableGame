import { motion } from 'motion/react'
import { Link } from 'react-router-dom'
import AppShell from '../components/AppShell'
import InviteForm from '../components/InviteForm'
import { Button, ButtonLink, Card, RoleBadge, Stagger, Stamp } from '../components/ui'
import { cardVariants } from '../components/styles'
import { useAuth } from '../context/AuthContext'
import { useLocale } from '../i18n/LocaleContext'
import { useApi } from '../lib/useApi'
import { useTitle } from '../lib/useTitle'

/** "Your Tables": every table you sit at, and the way to start a new one. */
export default function Home() {
  const { t } = useLocale()
  useTitle(t('home.title'))
  const { user } = useAuth()
  const tables = useApi('/tables')

  const list = tables.data ?? []
  const loading = tables.status === 'loading'

  return (
    <AppShell busy={loading}>
      <Stagger className="grid gap-3">
        <Card glass aria-labelledby="tables-title">
          {tables.status === 'ready' && (
            <Stamp className="rotate-3">{list.length === 0 ? t('home.stampEmpty') : t('home.stampCount', { count: list.length })}</Stamp>
          )}
          <h1 id="tables-title" className="text-h1 text-fg-strong">
            {t('home.title')}
          </h1>

          {loading && (
            <p role="status" className="mt-1 text-body text-fg-muted">
              {t('home.loading')}
            </p>
          )}

          {tables.status === 'error' && (
            <div role="alert" className="mt-1">
              <p className="text-body text-fg">{t('home.loadError')}</p>
              <Button variant="secondary" size="sm" onClick={tables.reload} className="mt-1">
                {t('common.tryAgain')}
              </Button>
            </div>
          )}

          {tables.status === 'ready' && (
            <>
              <p className="mt-1 max-w-prose text-body text-fg">
                {list.length === 0
                  ? t('home.welcomeEmpty', { name: <bdi>{user?.name}</bdi> })
                  : t('home.welcomeBack', { name: <bdi>{user?.name}</bdi>, count: list.length })}
              </p>
              <ButtonLink to="/tables/new" className="mt-2">
                {t('home.newTable')}
              </ButtonLink>
            </>
          )}
        </Card>

        {list.length > 0 && (
          <motion.ul variants={{ show: { transition: { staggerChildren: 0.05 } } }} className="grid gap-2 sm:grid-cols-2">
            {list.map((table) => (
              <TableCard key={table.id} table={table} />
            ))}
          </motion.ul>
        )}

        {tables.status === 'ready' && (
          <InviteForm
            title={t('home.inviteTitle')}
            description={t('home.inviteDescription')}
            variant="secondary"
          />
        )}
      </Stagger>
    </AppShell>
  )
}

function TableCard({ table }) {
  const { t } = useLocale()
  const master = table.members.find((member) => member.role === 'master')
  const players = table.members.length - 1

  return (
    <motion.li variants={cardVariants}>
      <Link
        to={`/tables/${table.id}`}
        className="card block h-full p-2 transition-colors duration-150 hover:border-line hover:bg-sunken"
      >
        <div className="flex items-start justify-between gap-1">
          <h2 className="min-w-0 text-h3 text-fg-strong wrap-break-word">{table.name}</h2>
          <RoleBadge role={table.my_role} />
        </div>
        <p className="mt-0.5 text-body-sm text-fg-muted">{table.system.name}</p>
        {table.description && <p className="mt-1 line-clamp-2 text-body-sm text-fg">{table.description}</p>}
        <p className="mt-1.5 text-caption text-fg-muted">
          <span className="tabular-nums">{t('home.players', { count: players })}</span>
          {master && table.my_role !== 'master' && (
            <>
              {' · '}
              {t('home.masterIs', { name: <bdi>{master.name}</bdi> })}
            </>
          )}
        </p>
      </Link>
    </motion.li>
  )
}
