import { motion } from 'motion/react'
import { Link } from 'react-router-dom'
import AppShell from '../components/AppShell'
import { BookGlyph, Rule } from '../components/Ornaments'
import { Button, Card, Plaque, Stagger } from '../components/ui'
import { cardVariants } from '../components/styles'
import { useLocale } from '../i18n/LocaleContext'
import { compendiumPath, useSystems } from '../lib/compendium'
import { useTitle } from '../lib/useTitle'

/** The compendium's front page: the rule systems the reader can open. */
export default function Compendium() {
  const { t } = useLocale()
  useTitle(t('compendium.title'))
  const systems = useSystems()
  const list = systems.data ?? []

  return (
    <AppShell busy={systems.status === 'loading'}>
      <Stagger className="grid gap-3">
        <Card glass aria-labelledby="compendium-title">
          <Plaque>{t('compendium.plaque')}</Plaque>
          <h1 id="compendium-title" className="text-h1 text-relic">
            {t('compendium.title')}
          </h1>
          <Rule className="my-1.5 max-w-xs" />
          <p className="max-w-prose text-body text-fg">{t('compendium.intro')}</p>

          {systems.status === 'loading' && (
            <p role="status" className="mt-1 text-body-sm text-fg-muted">
              {t('compendium.systemsLoading')}
            </p>
          )}
          {systems.status === 'error' && (
            <div role="alert" className="mt-1">
              <p className="text-body text-fg">{t('compendium.systemsError')}</p>
              <Button variant="secondary" size="sm" onClick={systems.reload} className="mt-1">
                {t('common.tryAgain')}
              </Button>
            </div>
          )}
        </Card>

        {list.length > 0 && (
          <motion.ul variants={{ show: { transition: { staggerChildren: 0.05 } } }} className="grid gap-2 sm:grid-cols-2">
            {list.map((system) => (
              <motion.li key={system.id} variants={cardVariants}>
                <Link
                  to={compendiumPath(system.id)}
                  className="card flex h-full gap-1.5 p-2 transition-colors duration-150 hover:border-ornament/60 hover:bg-sunken"
                >
                  <span className="mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-md border border-ornament/50 text-ornament">
                    <BookGlyph size={24} />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block font-title text-h3 font-bold text-fg-strong wrap-break-word">{system.name}</span>
                    {system.description && (
                      <span className="mt-0.5 block text-body-sm text-fg">{system.description}</span>
                    )}
                  </span>
                </Link>
              </motion.li>
            ))}
          </motion.ul>
        )}
      </Stagger>
    </AppShell>
  )
}
