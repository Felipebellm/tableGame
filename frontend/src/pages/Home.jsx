import { useNavigate } from 'react-router-dom'
import InviteForm from '../components/InviteForm'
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
    <div className="min-h-screen bg-canvas-subtle">
      <header className="border-b border-border bg-canvas px-3 py-2">
        <div className="mx-auto flex max-w-5xl items-center justify-between">
          <span className="font-semibold text-fg">Table Game</span>

          <div className="flex items-center gap-2">
            <div className="flex items-center gap-1">
              <span className="flex h-4 w-4 items-center justify-center rounded-full bg-accent text-sm font-medium text-white">
                {initial}
              </span>
              <span className="text-sm text-fg">{user?.name}</span>
            </div>

            <button
              type="button"
              onClick={handleLogout}
              className="rounded border border-border bg-canvas px-2 py-1 text-sm font-medium text-fg shadow-sm hover:bg-canvas-subtle hover:shadow-btn-hover"
            >
              Log out
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-3 py-4">
        <div className="rounded border border-border bg-canvas p-4">
          <h1 className="text-xl font-semibold text-fg">Welcome, {user?.name}</h1>
          <p className="mt-1 text-fg-muted">
            This is a placeholder home screen. Tables, characters, and maps are
            coming in a later step.
          </p>
        </div>

        <div className="mt-3">
          <InviteForm />
        </div>
      </main>
    </div>
  )
}
