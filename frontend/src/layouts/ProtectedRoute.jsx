import { Navigate, useLocation } from 'react-router-dom'
import { useAuth } from '../context/useAuth.js'
import { AuthLoading } from './RouteViews.jsx'
import { dashboardPathForRole } from './authRouting.js'

function ProtectedRoute({ allowedRoles, children }) {
  const { user, loading } = useAuth()
  const location = useLocation()

  if (loading) return <AuthLoading />
  if (!user) return <Navigate to="/login" replace state={{ from: location }} />

  const role = String(user.role || '').toLowerCase()
  if (!allowedRoles.includes(role)) {
    return <Navigate to={dashboardPathForRole(role)} replace />
  }

  return children
}

export default ProtectedRoute
