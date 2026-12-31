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
  const isTeacherPage = location.pathname === '/admin/teachers'
  const isCoursePage = location.pathname === '/admin/courses'
  const isBatchPage = location.pathname === '/admin/batches'
  const isEnrollmentPage = location.pathname === '/admin/enrollments'
  const isAttendancePage = location.pathname === '/admin/attendance'
  const isAssignmentsPage = location.pathname === '/admin/assignments'
  const isAnnouncementsPage = location.pathname === '/admin/announcements'
  const currentSection = isStudentPage ? 'Students' : isTeacherPage ? 'Teachers' : isCoursePage ? 'Courses' : isBatchPage ? 'Batches' : isEnrollmentPage ? 'Enrollments' : isAttendancePage ? 'Attendance' : isAssignmentsPage ? 'Assignments' : isAnnouncementsPage ? 'Announcements' : activeSection

  function selectSection(section) {
    setSidebarOpen(false)
    if (section === 'Overview') {
      setActiveSection('Overview')
      navigate('/admin')
    } else if (section === 'Students') {
      navigate('/admin/students')
    } else if (section === 'Teachers') {
      navigate('/admin/teachers')
    } else if (section === 'Courses') {
      navigate('/admin/courses')
    } else if (section === 'Batches') {
      navigate('/admin/batches')
    } else if (section === 'Enrollments') {
      navigate('/admin/enrollments')
    } else if (section === 'Attendance') {
      navigate('/admin/attendance')
    } else if (section === 'Assignments') {
      navigate('/admin/assignments')
    } else if (section === 'Announcements') {
      navigate('/admin/announcements')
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
