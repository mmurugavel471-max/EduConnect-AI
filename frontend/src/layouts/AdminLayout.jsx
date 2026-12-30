import { useState } from 'react'
import { Outlet, useLocation, useNavigate } from 'react-router-dom'
import AdminNavbar from '../components/admin/AdminNavbar.jsx'
import AdminSidebar from '../components/admin/AdminSidebar.jsx'
import '../styles/admin-dashboard.css'

function AdminLayout({ children }) {
  const [activeSection, setActiveSection] = useState('Overview')
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const location = useLocation()
  const navigate = useNavigate()
  const isStudentPage = location.pathname === '/admin/students'
  const currentSection = isStudentPage ? 'Students' : activeSection

  function selectSection(section) {
    setSidebarOpen(false)
    if (section === 'Overview') {
      setActiveSection('Overview')
      navigate('/admin')
    } else if (section === 'Students') {
      navigate('/admin/students')
    } else {
      setActiveSection(section)
    }
  }

  return (
    <div className="admin-app">
      <AdminSidebar
        activeItem={currentSection}
        onSelect={selectSection}
        open={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
      />
      <div className="admin-workspace">
        <AdminNavbar title={currentSection} onMenuToggle={() => setSidebarOpen((open) => !open)} />
        <main className="admin-content" id="main-content">
          {children || (location.pathname === '/admin' && activeSection !== 'Overview' ? (
            <section className="admin-placeholder-panel">
              <span className="admin-demo-label">ADMIN WORKSPACE</span>
              <h2>{activeSection}</h2>
              <p>This workspace section is ready for a future module.</p>
            </section>
          ) : <Outlet />)}
        </main>
      </div>
    </div>
  )
}

export default AdminLayout
