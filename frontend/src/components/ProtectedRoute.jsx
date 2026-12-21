import { Navigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import Gear from './Gear'

export default function ProtectedRoute({ children }) {
  const { isAuthenticated, isLoading } = useAuth()

  if (isLoading) {
    return (
      <div role="status" className="flex min-h-dvh flex-col items-center justify-center gap-1.5">
        <Gear busy size={72} />
        <p className="font-mono text-label text-fg-muted uppercase">Loading…</p>
      </div>
    )
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" replace />
  }

  return children
}
