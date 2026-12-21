import { useNavigate } from 'react-router-dom'
import InviteForm from '../components/InviteForm'
import ThemeSwitcher from '../components/ThemeSwitcher'
import { Brand, Button, Card, Page, Stagger, Stamp } from '../components/ui'
import { useAuth } from '../context/AuthContext'

export default function Home() {
  const { user, logout } = useAuth()
  const navigate = useNavigate()

  async function handleLogout() {
    await logout()
    navigate('/login', { replace: true })
  }

  const initial = user?.name?.charAt(0)?.toUpperCase() ?? '?'

  return (
    <div className="min-h-dvh">
      <a
        href="#main"
        className="sr-only rounded-md bg-accent px-2 py-1 font-semibold text-on-accent focus:not-sr-only focus:absolute focus:top-1 focus:left-1 focus:z-30"
      >
        Skip to Content
      </a>

      {/* Glass bar, not sticky: it never slides over the glass hero card (one glass layer at a time). */}
      <header className="glass relative z-10 border-x-0 border-t-0">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-x-2 gap-y-1 px-2 py-1.5">
          <Brand />

          <div className="flex items-center gap-1.5">
            <ThemeSwitcher />
            <div className="flex min-w-0 items-center gap-1">
              <span
                aria-hidden="true"
                className="flex size-4 shrink-0 items-center justify-center rounded-full bg-contrast text-body-sm font-semibold text-on-contrast"
              >
                {initial}
              </span>
              <span title={user?.name} className="hidden max-w-24 truncate text-body-sm text-fg sm:inline">
                {user?.name}
              </span>
            </div>
            <Button variant="secondary" size="sm" onClick={handleLogout}>
              Log Out
            </Button>
          </div>
        </div>
      </header>

      <Page>
        <main id="main" tabIndex={-1} className="mx-auto max-w-3xl px-2 py-4">
          <Stagger className="grid gap-3">
            <Card glass aria-labelledby="welcome-title">
              <Stamp className="rotate-3">Session zero</Stamp>
              <h1 id="welcome-title" className="text-h1 text-fg-strong wrap-break-word">
                Welcome, <bdi>{user?.name}</bdi>
              </h1>
              <p className="mt-1 max-w-prose text-body text-fg">
                Tables, characters and maps arrive in the next phases. For now, invite your players so
                their accounts are ready on game night.
              </p>
            </Card>

            <InviteForm />
          </Stagger>
        </main>
      </Page>
    </div>
  )
}
