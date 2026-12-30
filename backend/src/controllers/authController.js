import bcrypt from 'bcrypt'
import jwt from 'jsonwebtoken'
import pool from '../config/db.js'

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const BCRYPT_ROUNDS = 12
const SESSION_DURATION_MS = 60 * 60 * 1000

export async function login(request, response) {
  const { email, password } = request.body ?? {}

  if (email === undefined || email === null || email === '' || password === undefined || password === null || password === '') {
    return response.status(400).json({ success: false, message: 'Email and password are required.' })
  }
  if (typeof email !== 'string' || typeof password !== 'string') {
    return response.status(400).json({ success: false, message: 'Email and password must be strings.' })
  }

  const normalizedEmail = email.trim().toLowerCase()
  if (!normalizedEmail) {
    return response.status(400).json({ success: false, message: 'Email and password are required.' })
  }

  try {
    const [users] = await pool.execute(
      'SELECT id, name, email, role, password_hash FROM users WHERE email = ? LIMIT 1',
      [normalizedEmail],
    )
    const user = users[0]
    const passwordMatches = user ? await bcrypt.compare(password, user.password_hash) : false

    if (!user || !passwordMatches) {
      return response.status(401).json({ success: false, message: 'Invalid email or password.' })
    }

    const jwtSecret = process.env.JWT_SECRET
    if (!jwtSecret) {
      console.error('Login failed because JWT_SECRET is not configured.')
      return response.status(500).json({ success: false, message: 'Unable to log in right now.' })
    }

    const token = jwt.sign({ id: user.id, role: user.role }, jwtSecret, { expiresIn: '1h' })
    response.cookie('authToken', token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      maxAge: SESSION_DURATION_MS,
    })

    return response.status(200).json({
      success: true,
      message: 'Login successful.',
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
      },
    })
  } catch (error) {
    console.error('User login failed.')
    return response.status(500).json({ success: false, message: 'Unable to log in right now.' })
  }
}

export async function currentUser(request, response) {
  try {
    const [users] = await pool.execute(
      'SELECT id, name, email, role FROM users WHERE id = ? LIMIT 1',
      [request.auth.id],
    )
    const user = users[0]

    if (!user) {
      return response.status(404).json({ success: false, message: 'User not found.' })
    }

    return response.status(200).json({ success: true, user })
  } catch {
    console.error('Could not retrieve the authenticated user.')
    return response.status(500).json({ success: false, message: 'Unable to retrieve user right now.' })
  }
}

export function logout(_request, response) {
  response.clearCookie('authToken', {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
  })

  return response.status(200).json({ success: true, message: 'Logout successful.' })
}

export async function register(request, response) {
  const { name, email, phone, password, role } = request.body ?? {}

  if ([name, email, phone, password, role].some((value) => value === undefined || value === null || value === '')) {
    return response.status(400).json({ success: false, message: 'Name, email, phone, password, and role are required.' })
  }

  if ([name, email, phone, password, role].some((value) => typeof value !== 'string')) {
    return response.status(400).json({ success: false, message: 'All signup fields must be strings.' })
  }

  const normalizedName = name.trim()
  const normalizedEmail = email.trim().toLowerCase()
  const normalizedPhone = phone.trim()
  const normalizedRole = role.trim().toLowerCase()

  if (!normalizedName || normalizedName.length > 100) {
    return response.status(400).json({ success: false, message: 'Name must be between 1 and 100 characters.' })
  }
  if (normalizedEmail.length > 150 || !EMAIL_PATTERN.test(normalizedEmail)) {
    return response.status(400).json({ success: false, message: 'A valid email address is required.' })
  }
  if (!normalizedPhone || normalizedPhone.length > 20) {
    return response.status(400).json({ success: false, message: 'Phone must be between 1 and 20 characters.' })
  }
  if (password.length < 8) {
    return response.status(400).json({ success: false, message: 'Password must be at least 8 characters long.' })
  }
  if (!['teacher', 'student'].includes(normalizedRole)) {
    return response.status(400).json({ success: false, message: 'Role must be either teacher or student.' })
  }

  try {
    const [existingUsers] = await pool.execute(
      'SELECT id FROM users WHERE email = ? LIMIT 1',
      [normalizedEmail],
    )
    if (existingUsers.length > 0) {
      return response.status(409).json({ success: false, message: 'An account with this email already exists.' })
    }

    const passwordHash = await bcrypt.hash(password, BCRYPT_ROUNDS)
    const [result] = await pool.execute(
      'INSERT INTO users (name, email, phone, password_hash, role) VALUES (?, ?, ?, ?, ?)',
      [normalizedName, normalizedEmail, normalizedPhone, passwordHash, normalizedRole],
    )

    return response.status(201).json({
      success: true,
      message: 'User registered successfully.',
      user: {
        id: result.insertId,
        name: normalizedName,
        email: normalizedEmail,
        phone: normalizedPhone,
        role: normalizedRole,
      },
    })
  } catch (error) {
    if (error.code === 'ER_DUP_ENTRY') {
      return response.status(409).json({ success: false, message: 'An account with this email already exists.' })
    }
    console.error('User registration failed.')
    return response.status(500).json({ success: false, message: 'Unable to register user right now.' })
  }
}
