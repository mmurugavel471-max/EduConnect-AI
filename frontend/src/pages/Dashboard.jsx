import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../context/useAuth.js'
import NotificationBell from '../components/NotificationBell.jsx'
import * as announcementService from '../services/announcementService.js'
import '../styles/auth-shell.css'
import '../styles/announcements.css'

function Dashboard({ role }) {
  const { user, logout } = useAuth()
  const navigate = useNavigate()
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [announcements, setAnnouncements] = useState([])
  const [announcementError, setAnnouncementError] = useState('')
  useEffect(() => {
    let active = true
    async function refresh() {
      try { const response = await announcementService.getVisibleAnnouncements({ limit: 20 }); if (active) { setAnnouncements(response.announcements || []); setAnnouncementError('') } }
      catch (requestError) { if (active) setAnnouncementError(requestError.response?.data?.message || 'Announcements are unavailable right now.') }
    }
    const timer = setTimeout(refresh, 0)
    const interval = setInterval(refresh, 30000)
    return () => { active = false; clearTimeout(timer); clearInterval(interval) }
  }, [])

  async function handleLogout() {
    setSubmitting(true)
    setError('')
    try { await logout() }
    catch (requestError) { setError(requestError.response?.data?.message || 'You were signed out locally, but the server could not confirm logout.') }
    finally { navigate('/login', { replace: true }) }
  }

  return <main className="dashboard-shell portal-shell">
    <header className="portal-topbar"><div><p className="dashboard-eyebrow">EDUCONNECT AI</p><h1>{role} dashboard</h1><p>Welcome, {user?.name}.</p></div><div className="portal-topbar__actions"><a className="btn btn-outline-primary" href={`/${role.toLowerCase()}/assignments`}>Assignments</a><NotificationBell /><button className="btn btn-outline-secondary" type="button" onClick={handleLogout} disabled={submitting}>{submitting ? 'Signing out…' : 'Log out'}</button></div></header>
    {error && <p className="alert alert-warning" role="status">{error}</p>}
    <section className="portal-announcements"><header><div><span>INSTITUTE UPDATES</span><h2>Announcements</h2></div><span>{announcements.length} recent</span></header>{announcementError && <p className="announcement-error" role="alert">{announcementError}</p>}{!announcements.length && !announcementError ? <div className="announcement-empty">No announcements yet.</div> : <div className="portal-announcement-list">{announcements.map((item) => <article key={item.id}><div><strong>{item.title}</strong><small>{item.created_by_name} · {new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(String(item.published_at).replace(' ', 'T')))}</small></div><p>{item.body}</p></article>)}</div>}</section>
  </main>
}

export default Dashboard
