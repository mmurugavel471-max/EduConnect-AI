import { useState } from 'react'
import StatCard from '../../components/admin/StatCard.jsx'
import { adminDashboardDemo } from '../../data/adminDashboardDemo.js'

function EnrollmentChart() {
  const max = Math.max(...adminDashboardDemo.enrollment.map((item) => item.value))
  return (
    <div className="admin-chart-wrap">
      <div className="admin-chart-legend"><span className="admin-chart-legend__dot" /> New enrollments</div>
      <svg className="admin-enrollment-chart" viewBox="0 0 620 240" role="img" aria-label="Sample monthly student enrollments from January to December">
        {[40, 82, 124, 166, 208].map((y) => <line className="admin-chart-gridline" key={y} x1="34" x2="610" y1={y} y2={y} />)}
        {[120, 90, 60, 30, 0].map((value, index) => <text className="admin-chart-axis-label" key={value} x="0" y={44 + index * 42}>{value}</text>)}
        {adminDashboardDemo.enrollment.map((item, index) => {
          const height = (item.value / max) * 148
          const x = 44 + index * 47
          return (
            <g key={item.month}>
              <rect className={`admin-chart-bar${index === adminDashboardDemo.enrollment.length - 1 ? ' is-current' : ''}`} x={x} y={208 - height} width="27" height={height} rx="6" />
              <text className="admin-chart-month" x={x + 13.5} y="230" textAnchor="middle">{item.month}</text>
            </g>
          )
        })}
      </svg>
    </div>
  )
}

function AttendanceChart() {
  const { present, absent, late } = adminDashboardDemo.attendance
  const circumference = 2 * Math.PI * 43
  const presentLength = circumference * present / 100
  const absentLength = circumference * absent / 100
  const lateLength = circumference * late / 100
  return (
    <div className="admin-attendance-chart">
      <div className="admin-attendance-ring">
        <svg viewBox="0 0 112 112" role="img" aria-label={`Sample attendance overview: ${present}% present, ${absent}% absent, ${late}% late`}>
          <circle className="admin-attendance-ring__track" cx="56" cy="56" r="43" />
          <circle className="admin-attendance-ring__present" cx="56" cy="56" r="43" strokeDasharray={`${presentLength} ${circumference - presentLength}`} />
          <circle className="admin-attendance-ring__absent" cx="56" cy="56" r="43" strokeDasharray={`${absentLength} ${circumference - absentLength}`} strokeDashoffset={-presentLength} />
          <circle className="admin-attendance-ring__late" cx="56" cy="56" r="43" strokeDasharray={`${lateLength} ${circumference - lateLength}`} strokeDashoffset={-(presentLength + absentLength)} />
        </svg>
        <div className="admin-attendance-ring__center"><strong>{present}%</strong><span>Present</span></div>
      </div>
      <div className="admin-attendance-legend">
        <div><span className="admin-legend-dot is-present" /><span>Present</span><strong>{present}%</strong></div>
        <div><span className="admin-legend-dot is-absent" /><span>Absent</span><strong>{absent}%</strong></div>
        <div><span className="admin-legend-dot is-late" /><span>Late</span><strong>{late}%</strong></div>
      </div>
    </div>
  )
}

function RecentActivity() {
  return (
    <div className="admin-activity-list">
      {adminDashboardDemo.activity.map((item) => (
        <div className="admin-activity-row" key={`${item.title}-${item.time}`}>
          <span className={`admin-person-avatar is-${item.tone}`}>{item.initials}</span>
          <div className="admin-activity-row__copy"><p><strong>{item.title}</strong> {item.detail}</p><span>{item.time}</span></div>
          <button className="admin-more-button" type="button" aria-label={`More activity options for ${item.title}`}>•••</button>
        </div>
      ))}
    </div>
  )
}

function UpcomingClasses() {
  return (
    <div className="admin-class-list">
      {adminDashboardDemo.classes.map((item) => (
        <article className="admin-class-row" key={item.subject}>
          <span className={`admin-class-row__marker is-${item.tone}`} />
          <div className="admin-class-row__copy"><strong>{item.subject}</strong><span>{item.group}</span><small>Instructor · {item.teacher}</small></div>
          <time>{item.time}</time>
        </article>
      ))}
    </div>
  )
}

function AdminDashboard({ activeSection = 'Overview' }) {
  const [period, setPeriod] = useState('This year')
  const todayLabel = new Intl.DateTimeFormat('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' }).format(new Date())

  if (activeSection !== 'Overview') {
    return (
      <section className="admin-placeholder-panel">
        <span className="admin-demo-label">ADMIN WORKSPACE</span>
        <h2>{activeSection}</h2>
        <p>This section is ready for its next module. Overview metrics below are sample UI data only.</p>
      </section>
    )
  }

  return (
    <div className="admin-dashboard">
      <div className="admin-welcome-row">
        <div>
          <p className="admin-dashboard-eyebrow">{todayLabel}</p>
          <h2>Here’s what’s happening today.</h2>
        </div>
        <span className="admin-demo-label"><span /> SAMPLE DASHBOARD DATA</span>
      </div>

      <section className="admin-stats-grid" aria-label="Sample education statistics">
        {adminDashboardDemo.stats.map((stat) => <StatCard key={stat.label} {...stat} />)}
      </section>

      <section className="admin-charts-grid" aria-label="Sample charts">
        <article className="admin-panel admin-enrollment-panel">
          <div className="admin-panel__heading">
            <div><h3>Student enrollment</h3><p>Enrollment activity throughout the year</p></div>
            <select aria-label="Enrollment chart period" value={period} onChange={(event) => setPeriod(event.target.value)}>
              <option>This year</option><option>Last year</option>
            </select>
          </div>
          <EnrollmentChart />
        </article>
        <article className="admin-panel admin-attendance-panel">
          <div className="admin-panel__heading"><div><h3>Attendance overview</h3><p>Today’s sample attendance</p></div><button className="admin-more-button" type="button" aria-label="Attendance chart options">•••</button></div>
          <AttendanceChart />
        </article>
      </section>

      <section className="admin-lower-grid">
        <article className="admin-panel admin-activity-panel">
          <div className="admin-panel__heading"><div><h3>Recent activity</h3><p>Latest updates from your institute</p></div><button className="admin-view-all" type="button">View all <span aria-hidden="true">→</span></button></div>
          <RecentActivity />
        </article>
        <article className="admin-panel admin-classes-panel">
          <div className="admin-panel__heading"><div><h3>Upcoming classes</h3><p>Today’s teaching schedule</p></div><button className="admin-view-all" type="button">View calendar <span aria-hidden="true">→</span></button></div>
          <UpcomingClasses />
        </article>
      </section>

      <footer className="admin-demo-footer">Dashboard preview uses sample values for demonstration and is not connected to live institute records.</footer>
    </div>
  )
}

export default AdminDashboard
