import { useEffect, useState } from 'react'
import * as announcementService from '../services/announcementService.js'
import '../styles/notifications.css'

function NotificationBell() {
  const [data, setData] = useState({ notifications: [], unread_count: 0 })
  const [open, setOpen] = useState(false)
  const [error, setError] = useState('')
  async function refresh() { try { setData(await announcementService.getNotifications()); setError('') } catch { setError('Notifications are unavailable right now.') } }
  useEffect(() => { const timer = setTimeout(() => { refresh() }, 0); const interval = setInterval(refresh, 30000); return () => { clearTimeout(timer); clearInterval(interval) } }, [])
  async function read(id) { try { await announcementService.markNotificationRead(id); await refresh() } catch { setError('Could not mark notification as read.') } }
  async function readAll() { try { await announcementService.markAllNotificationsRead(); await refresh() } catch { setError('Could not mark notifications as read.') } }
  return <div className="notification-center"><button className="admin-icon-button admin-notification" type="button" aria-label={`Notifications${data.unread_count ? `, ${data.unread_count} unread` : ''}`} aria-expanded={open} onClick={() => { setOpen((value) => !value); if (!open) refresh() }}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M18 9a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4" /></svg>{data.unread_count > 0 && <span className="notification-count">{data.unread_count > 99 ? '99+' : data.unread_count}</span>}</button>
    {open && <section className="notification-popover" aria-label="Notifications"><header><div><strong>Notifications</strong><small>{data.unread_count} unread</small></div><button type="button" onClick={readAll} disabled={!data.unread_count}>Mark all read</button></header>{error && <p className="notification-error" role="alert">{error}</p>}{!data.notifications.length ? <p className="notification-empty">You’re all caught up.</p> : <ul>{data.notifications.map((item) => <li key={item.notification_id} className={item.is_read ? '' : 'is-unread'}><button type="button" onClick={() => !item.is_read && read(item.notification_id)}><strong>{item.title}</strong><span>{item.body}</span><small>{new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(String(item.notified_at).replace(' ', 'T')))}</small></button></li>)}</ul>}</section>}</div>
}
export default NotificationBell
