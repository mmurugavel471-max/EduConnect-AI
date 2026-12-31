import { Link } from 'react-router-dom'

const menuItems = [
  ['Overview', 'overview'], ['Students', 'students'], ['Teachers', 'teachers'], ['Courses', 'courses'],
  ['Batches', 'batches'], ['Enrollments', 'enrollments'], ['Attendance', 'attendance'], ['Assignments', 'assignments'],
  ['Announcements', 'announcements'], ['Reports', 'reports'], ['Settings', 'settings'],
]

function NavIcon({ name }) {
  const common = { fill: 'none', stroke: 'currentColor', strokeWidth: 1.7, strokeLinecap: 'round', strokeLinejoin: 'round' }
  const paths = {
    overview: <><rect x="3" y="3" width="7" height="7" rx="1.5" /><rect x="14" y="3" width="7" height="5" rx="1.5" /><rect x="14" y="12" width="7" height="9" rx="1.5" /><rect x="3" y="14" width="7" height="7" rx="1.5" /></>,
    students: <><path d="M16 20v-1.5a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4V20" /><circle cx="10" cy="7" r="3.5" /><path d="M20 20v-1.5a4 4 0 0 0-3-3.87M16 3.2a3.5 3.5 0 0 1 0 6.6" /></>,
    teachers: <><circle cx="12" cy="8" r="3.5" /><path d="M5 20v-1.2a7 7 0 0 1 14 0V20M17 4l1.2-1.2M19 8h2" /><path d="M9.5 8h5M10 10.5h4" /></>,
    courses: <><path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v16H6.5A2.5 2.5 0 0 1 4 16.5z" /><path d="M4 16.5A2.5 2.5 0 0 1 6.5 14H20M8 7h8M8 10h6" /></>,
    batches: <><rect x="3" y="4" width="18" height="16" rx="2" /><path d="M8 2v4M16 2v4M3 9h18M8 13h3M8 16h6" /></>,
    enrollments: <><path d="M4 5h16M4 12h16M4 19h10" /><circle cx="18" cy="19" r="3" /><path d="m16.8 19 0.8 0.8 1.7-1.8" /></>,
    attendance: <><circle cx="12" cy="12" r="9" /><path d="m8 12 2.5 2.5L16.5 9" /></>,
    assignments: <><path d="M8 4H5a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6a2 2 0 0 0-2-2h-3" /><rect x="8" y="2" width="8" height="4" rx="1" /><path d="m8 13 2.2 2.2L16 10" /></>,
    announcements: <><path d="m3 11 18-7v12L3 13zM6 14l2 7h4l-2-6M21 9v4" /></>,
    reports: <><path d="M4 20V10M10 20V4M16 20v-7M22 20H2" /></>,
    settings: <><circle cx="12" cy="12" r="3" /><path d="m19.4 15 .1.1a1.7 1.7 0 0 1-2.4 2.4l-.1-.1a1.7 1.7 0 0 0-2.9 1.2v.2a1.7 1.7 0 0 1-3.4 0v-.2a1.7 1.7 0 0 0-2.9-1.2l-.1.1a1.7 1.7 0 0 1-2.4-2.4l.1-.1a1.7 1.7 0 0 0-1.2-2.9H4a1.7 1.7 0 0 1 0-3.4h.2a1.7 1.7 0 0 0 1.2-2.9l-.1-.1a1.7 1.7 0 0 1 2.4-2.4l.1.1a1.7 1.7 0 0 0 2.9-1.2V2a1.7 1.7 0 0 1 3.4 0v.2a1.7 1.7 0 0 0 2.9 1.2l.1-.1a1.7 1.7 0 0 1 2.4 2.4l-.1.1a1.7 1.7 0 0 0 1.2 2.9h.2a1.7 1.7 0 0 1 0 3.4h-.2a1.7 1.7 0 0 0-1.2 2.9Z" /></>,
  }

  return <svg viewBox="0 0 24 24" aria-hidden="true" {...common}>{paths[name]}</svg>
}

function BrandMark() {
  return (
    <span className="admin-brand-mark" aria-hidden="true">
      <svg viewBox="0 0 36 36" fill="none">
        <path d="M18 4 3.5 11.5 18 19l14.5-7.5L18 4Z" fill="currentColor" />
        <path d="M8 15v8.2c5.8 5 14.2 5 20 0V15l-10 5.2L8 15Z" fill="currentColor" opacity=".78" />
      </svg>
    </span>
  )
}

function AdminSidebar({ activeItem, onSelect, open, onClose }) {
  return (
    <>
      {open && <button className="admin-sidebar-scrim" type="button" aria-label="Close navigation" onClick={onClose} />}
      <aside className={`admin-sidebar${open ? ' is-open' : ''}`} aria-label="Admin navigation">
        <Link className="admin-brand" to="/admin" aria-label="EduConnect AI overview" onClick={() => onSelect('Overview')}>
          <BrandMark />
          <span>EduConnect<span className="admin-brand__ai"> AI</span></span>
        </Link>

        <div className="admin-sidebar__label">WORKSPACE</div>
        <nav className="admin-menu">
          {menuItems.map(([label, icon]) => (
            <button
              className={`admin-menu__item${activeItem === label ? ' is-active' : ''}`}
              type="button"
              key={label}
              title={label}
              aria-current={activeItem === label ? 'page' : undefined}
              onClick={() => { onSelect(label); onClose() }}
            >
              <NavIcon name={icon} />
              <span>{label}</span>
              {label === 'Announcements' && <span className="admin-menu__badge">3</span>}
            </button>
          ))}
        </nav>

        <div className="admin-sidebar__bottom">
          <div className="admin-help-card">
            <span className="admin-help-card__icon" aria-hidden="true">?</span>
            <strong>Need a hand?</strong>
            <span>Visit our help center</span>
            <button type="button" onClick={() => onSelect('Help center')}>Get support <span aria-hidden="true">↗</span></button>
          </div>
          <span className="admin-sidebar__version">EDUCONNECT AI · ADMIN</span>
        </div>
      </aside>
    </>
  )
}

export default AdminSidebar
