import { Navigate } from 'react-router-dom'
import { useAuth } from '../context/useAuth.js'
import { dashboardPathForRole } from './authRouting.js'

export function AuthLoading() {
  return (
    <main className="auth-loading" role="status" aria-live="polite">
      <div className="spinner-border text-primary" aria-hidden="true" />
      <span>Checking your session…</span>
    </main>
  )
}

export function LoginRedirect({ children }) {
  const { user, loading } = useAuth()
  if (loading) return <AuthLoading />
  if (user) return <Navigate to={dashboardPathForRole(user.role)} replace />
  return children
}
