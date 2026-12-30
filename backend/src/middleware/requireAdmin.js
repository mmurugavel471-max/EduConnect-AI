import pool from '../config/db.js'

export async function requireAdmin(request, response, next) {
  try {
    const [users] = await pool.execute(
      'SELECT role FROM users WHERE id = ? LIMIT 1',
      [request.auth.id],
    )
    const user = users[0]

    if (!user) {
      return response.status(401).json({ success: false, message: 'Authentication required.' })
    }
    if (user.role !== 'admin') {
      return response.status(403).json({ success: false, message: 'Admin access required.' })
    }

    request.auth.role = user.role
    return next()
  } catch {
    console.error('Could not verify admin access.')
    return response.status(500).json({ success: false, message: 'Unable to verify access right now.' })
  }
}
