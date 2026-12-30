const iconMarkup = {
  students: <><circle cx="9" cy="8" r="3" /><path d="M3.5 20v-1.4a5.5 5.5 0 0 1 11 0V20M16 5.5a3 3 0 0 1 0 5.8M17 14a5 5 0 0 1 3.5 4.8V20" /></>,
  teachers: <><circle cx="12" cy="8" r="3.5" /><path d="M5 20v-1.2a7 7 0 0 1 14 0V20M17 4l1-1M19 8h2" /></>,
  courses: <><path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v16H6.5A2.5 2.5 0 0 1 4 16.5z" /><path d="M4 16.5A2.5 2.5 0 0 1 6.5 14H20M8 7h8M8 10h6" /></>,
  batches: <><rect x="3" y="4" width="18" height="16" rx="3" /><path d="M8 2v4M16 2v4M3 9h18M8 13h3M8 16h6" /></>,
}

function StatCard({ label, value, change, icon, tone }) {
  return (
    <article className="admin-stat-card">
      <div className={`admin-stat-card__icon is-${tone}`}>
        <svg viewBox="0 0 24 24" aria-hidden="true">{iconMarkup[icon]}</svg>
      </div>
      <div className="admin-stat-card__label">{label}</div>
      <div className="admin-stat-card__value-row">
        <strong className="admin-stat-card__value">{value}</strong>
        <span className="admin-stat-card__change"><span aria-hidden="true">↗</span> {change}</span>
      </div>
      <div className="admin-stat-card__period">Compared with last month</div>
    </article>
  )
}

export default StatCard
