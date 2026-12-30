import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../context/useAuth.js'
import '../styles/auth-shell.css'

function Dashboard({ role }) {
  const { user, logout } = useAuth()
  const navigate = useNavigate()
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)

  async function handleLogout() {
    setSubmitting(true)
    setError('')
    try {
      await logout()
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'You were signed out locally, but the server could not confirm logout.')
    } finally {
      navigate('/login', { replace: true })
    }
  }

  return (
    <main className="dashboard-shell">
      <section className="dashboard-card">
        <p className="dashboard-eyebrow">EDUCONNECT AI</p>
        <h1>{role} dashboard</h1>
        <p>Welcome, {user?.name}.</p>
        {error && <p className="alert alert-warning" role="status">{error}</p>}
        <button className="btn btn-primary" type="button" onClick={handleLogout} disabled={submitting}>
          {submitting ? 'Signing out…' : 'Log out'}
        </button>
      </section>
    </main>
  )
}

export default Dashboard
