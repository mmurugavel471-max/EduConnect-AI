import pool from '../config/db.js'

export function requireRole(...roles) {
  const allowed = new Set(roles.map((role) => role.toLowerCase()))
  return async (request, response, next) => {
    try {
      const [users] = await pool.execute('SELECT role FROM users WHERE id=? LIMIT 1', [request.auth.id])
      const role = String(users[0]?.role || '').toLowerCase()
      if (!users.length) return response.status(401).json({ success: false, message: 'Authentication required.' })
      if (!allowed.has(role)) return response.status(403).json({ success: false, message: 'Access denied.' })
      request.auth.role = role
      return next()
    } catch {
      console.error('Could not verify role access.')
      return response.status(500).json({ success: false, message: 'Unable to verify access right now.' })
    }
  }
}
