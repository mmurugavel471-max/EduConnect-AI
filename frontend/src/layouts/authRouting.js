const dashboardByRole = {
  admin: '/admin',
  teacher: '/teacher',
  student: '/student',
}

export function dashboardPathForRole(role) {
  return dashboardByRole[String(role || '').toLowerCase()] || '/login'
}
