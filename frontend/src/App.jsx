import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { AuthProvider } from './context/AuthContext.jsx'
import { useAuth } from './context/useAuth.js'
import ProtectedRoute from './layouts/ProtectedRoute.jsx'
import { dashboardPathForRole } from './layouts/authRouting.js'
import { AuthLoading, LoginRedirect } from './layouts/RouteViews.jsx'
import AdminLayout from './layouts/AdminLayout.jsx'
import AdminDashboard from './pages/admin/AdminDashboard.jsx'
import Students from './pages/admin/Students.jsx'
import Dashboard from './pages/Dashboard.jsx'
import Login from './pages/auth/Login.jsx'
import Signup from './pages/auth/Signup.jsx'

function HomeRedirect() {
  const { user, loading } = useAuth()
  if (loading) return <AuthLoading />
  return <Navigate to={user ? dashboardPathForRole(user.role) : '/login'} replace />
}

function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/" element={<HomeRedirect />} />
          <Route path="/login" element={<LoginRedirect><Login /></LoginRedirect>} />
          <Route path="/signup" element={<LoginRedirect><Signup /></LoginRedirect>} />
          <Route path="/admin" element={<ProtectedRoute allowedRoles={['admin']}><AdminLayout /></ProtectedRoute>}>
            <Route index element={<AdminDashboard />} />
            <Route path="students" element={<Students />} />
          </Route>
          <Route path="/teacher" element={<ProtectedRoute allowedRoles={['teacher']}><Dashboard role="Teacher" /></ProtectedRoute>} />
          <Route path="/student" element={<ProtectedRoute allowedRoles={['student']}><Dashboard role="Student" /></ProtectedRoute>} />
          <Route path="*" element={<HomeRedirect />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  )
}

export default App
