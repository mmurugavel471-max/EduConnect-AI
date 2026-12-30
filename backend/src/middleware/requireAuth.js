import jwt from 'jsonwebtoken'

export function requireAuth(request, response, next) {
  const token = request.cookies?.authToken
  const jwtSecret = process.env.JWT_SECRET

  if (!token || !jwtSecret) {
    return response.status(401).json({ success: false, message: 'Authentication required.' })
  }

  try {
    const payload = jwt.verify(token, jwtSecret)
    if (!payload || typeof payload !== 'object' || payload.id === undefined || typeof payload.role !== 'string') {
      return response.status(401).json({ success: false, message: 'Authentication required.' })
    }

    request.auth = { id: payload.id, role: payload.role }
    return next()
  } catch {
    return response.status(401).json({ success: false, message: 'Authentication required.' })
  }
}
