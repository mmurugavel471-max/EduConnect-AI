import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../../context/useAuth.js'

function AdminNavbar({ title, onMenuToggle }) {
  const { user, logout } = useAuth()
  const navigate = useNavigate()
  const [profileOpen, setProfileOpen] = useState(false)
  const [loggingOut, setLoggingOut] = useState(false)

  async function handleLogout() {
    setLoggingOut(true)
    try {
      await logout()
    } catch {
      // AuthContext clears local user state even if the server cannot confirm logout.
    } finally {
      navigate('/login', { replace: true })
    }
  }

  const name = user?.name || 'Administrator'
  const initials = name.trim().split(/\s+/).slice(0, 2).map((part) => part[0]).join('').toUpperCase()

  return (
    <header className="admin-navbar">
      <div className="admin-navbar__left">
        <button className="admin-icon-button admin-menu-toggle" type="button" aria-label="Open navigation" onClick={onMenuToggle}>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 6h16M4 12h16M4 18h16" /></svg>
        </button>
        <div>
          <div className="admin-breadcrumb">Workspace <span>/</span> {title}</div>
          <h1 className="admin-navbar__title">{title}</h1>
        </div>
      </div>

      <div className="admin-navbar__actions">
        <label className="admin-search">
          <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10.8" cy="10.8" r="6.8" /><path d="m16 16 4.5 4.5" /></svg>
          <input type="search" aria-label="Search dashboard" placeholder="Search anything..." />
          <kbd>⌘ K</kbd>
        </label>
        <button className="admin-icon-button admin-notification" type="button" aria-label="Notifications">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M18 9a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4" /></svg>
          <span />
        </button>
        <div className="admin-profile-wrap">
          <button className="admin-profile-button" type="button" aria-expanded={profileOpen} onClick={() => setProfileOpen((open) => !open)}>
            <span className="admin-avatar">{initials || 'A'}</span>
            <span className="admin-profile-button__copy"><strong>{name}</strong><small>Administrator</small></span>
            <svg className="admin-profile-chevron" viewBox="0 0 24 24" aria-hidden="true"><path d="m7 10 5 5 5-5" /></svg>
          </button>
          {profileOpen && (
            <div className="admin-profile-menu">
              <div className="admin-profile-menu__user"><strong>{name}</strong><span>{user?.email}</span></div>
              <button type="button" onClick={handleLogout} disabled={loggingOut}>
                <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M10 17l5-5-5-5M15 12H3M13 4h5a3 3 0 0 1 3 3v10a3 3 0 0 1-3 3h-5" /></svg>
                {loggingOut ? 'Signing out…' : 'Log out'}
              </button>
            </div>
          )}
        </div>
      </div>
    </header>
  )
}

export default AdminNavbar
