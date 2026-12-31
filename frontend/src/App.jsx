import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { AuthProvider } from './context/AuthContext.jsx'
import { useAuth } from './context/useAuth.js'
import ProtectedRoute from './layouts/ProtectedRoute.jsx'
import { dashboardPathForRole } from './layouts/authRouting.js'
import { AuthLoading, LoginRedirect } from './layouts/RouteViews.jsx'
import AdminLayout from './layouts/AdminLayout.jsx'
import AdminDashboard from './pages/admin/AdminDashboard.jsx'
import Students from './pages/admin/Students.jsx'
import Teachers from './pages/admin/Teachers.jsx'
import Courses from './pages/admin/Courses.jsx'
import Batches from './pages/admin/Batches.jsx'
import Enrollments from './pages/admin/Enrollments.jsx'
import Attendance from './pages/admin/Attendance.jsx'
import Assignments from './pages/admin/Assignments.jsx'
import Announcements from './pages/admin/Announcements.jsx'
import StudentAssignments from './pages/student/Assignments.jsx'
import AssignmentDetails from './pages/student/AssignmentDetails.jsx'
import TeacherAssignments from './pages/teacher/Assignments.jsx'
import AssignmentSubmissions from './pages/teacher/AssignmentSubmissions.jsx'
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
            <Route path="teachers" element={<Teachers />} />
            <Route path="courses" element={<Courses />} />
            <Route path="batches" element={<Batches />} />
            <Route path="enrollments" element={<Enrollments />} />
            <Route path="attendance" element={<Attendance />} />
            <Route path="assignments" element={<Assignments />} />
            <Route path="announcements" element={<Announcements />} />
          </Route>
          <Route path="/teacher" element={<ProtectedRoute allowedRoles={['teacher']}><Dashboard role="Teacher" /></ProtectedRoute>} />
          <Route path="/teacher/assignments" element={<ProtectedRoute allowedRoles={['teacher']}><TeacherAssignments /></ProtectedRoute>} />
          <Route path="/teacher/assignments/:id/submissions" element={<ProtectedRoute allowedRoles={['teacher']}><AssignmentSubmissions /></ProtectedRoute>} />
          <Route path="/student" element={<ProtectedRoute allowedRoles={['student']}><Dashboard role="Student" /></ProtectedRoute>} />
          <Route path="/student/assignments" element={<ProtectedRoute allowedRoles={['student']}><StudentAssignments /></ProtectedRoute>} />
          <Route path="/student/assignments/:id" element={<ProtectedRoute allowedRoles={['student']}><AssignmentDetails /></ProtectedRoute>} />
          <Route path="*" element={<HomeRedirect />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  )
}

export default App
