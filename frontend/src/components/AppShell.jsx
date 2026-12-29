import { Link, NavLink, useNavigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { useLocale } from '../i18n/LocaleContext'
import LangToggle from './LangToggle'
import { BookGlyph } from './Ornaments'
import ThemeSwitcher from './ThemeSwitcher'
import { Avatar, Brand, Button, Page } from './ui'

/**
 * Frame for the signed-in screens: a glass header bar (brand, theme, account) with a gilded
 * bottom line, and the page column. `busy` rolls the die in the header while the page loads; `wide`
 * lets the column take the whole window, for a map.
 */
export default function AppShell({ busy = false, wide = false, children }) {
  const { user, logout } = useAuth()
  const navigate = useNavigate()
  const { t } = useLocale()

  async function handleLogout() {
    await logout()
    navigate('/login', { replace: true })
  }

  return (
    <div className="min-h-dvh">
      <a
        href="#main"
        className="sr-only rounded-md bg-accent px-2 py-1 font-semibold text-on-accent focus:not-sr-only focus:absolute focus:top-1 focus:left-1 focus:z-30"
      >
        {t('shell.skip')}
      </a>

      {/* Glass bar, not sticky: it never slides over the glass hero card (one glass layer at a time). */}
      <header className="glass relative z-10 border-0">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-x-2 gap-y-1 px-2 py-1.5">
          <Link to="/" className="rounded-md">
            <Brand rolling={busy} />
          </Link>

          <div className="flex items-center gap-0.5 sm:gap-1.5">
            {/* Below sm only the tome shows; the name stays for screen readers and as a tooltip. */}
            <NavLink
              to="/compendium"
              title={t('compendium.nav')}
              className="inline-flex min-h-5.5 min-w-5.5 items-center justify-center gap-0.5 rounded-md px-0.5 text-body-sm font-semibold text-fg-muted transition-colors duration-150 hover:text-fg-strong aria-[current=page]:text-ornament"
            >
              <BookGlyph size={20} />
              <span className="sr-only sm:not-sr-only">{t('compendium.nav')}</span>
            </NavLink>
            <LangToggle />
            <ThemeSwitcher inHeader />
            <div className="hidden min-w-0 items-center gap-1 sm:flex">
              <Avatar name={user?.name} />
              <span title={user?.name} className="max-w-24 truncate text-body-sm text-fg">
                {user?.name}
              </span>
            </div>
            <Button variant="secondary" size="sm" onClick={handleLogout}>
              {t('shell.logout')}
            </Button>
          </div>
        </div>
        {/* A gilded line under the bar, brightest in the middle. */}
        <span aria-hidden="true" className="absolute inset-x-0 bottom-0 h-px bg-linear-to-r from-transparent via-ornament/60 to-transparent" />
      </header>

      <Page>
        <main id="main" tabIndex={-1} className={`mx-auto px-2 ${wide ? 'max-w-[120rem] py-3' : 'max-w-3xl py-4'}`}>
          {children}
        </main>
      </Page>
    </div>
  )
}
