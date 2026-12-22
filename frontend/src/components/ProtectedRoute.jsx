import { Navigate, useLocation } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { useLocale } from '../i18n/LocaleContext'
import Logo from './Logo'

export default function ProtectedRoute({ children }) {
  const { isAuthenticated, isLoading } = useAuth()
  const location = useLocation()
  const { t } = useLocale()

  if (isLoading) {
    return (
      <div role="status" className="flex min-h-dvh flex-col items-center justify-center gap-1.5 text-fg-muted">
        <Logo size={64} rolling className="logo-glow" />
        <p className="text-body-sm">{t('common.loading')}</p>
      </div>
    )
  }

  if (!isAuthenticated) {
    // Come back to this page after signing in.
    const here = location.pathname + location.search
    return <Navigate to={here === '/' ? '/login' : `/login?${new URLSearchParams({ next: here })}`} replace />
  }

  return children
}
